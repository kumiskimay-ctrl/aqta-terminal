import { cached, getJson } from "./cache";
import { analyzeCoin, type Analysis } from "./analysis";
import { scanAll } from "./scanner";
import { whaleSnapshot } from "./whales";
import { GET as newsGet } from "@/app/api/news/route";
import type { NewsResponse } from "@/lib/news";

/** Ringkasan AI: menggabungkan teknikal, derivatif, whale, dan berita menjadi kesimpulan otomatis (berbasis aturan). */

export interface BriefPick {
  coin: string;
  decision: "LONG" | "SHORT";
  confidence: number | null;
  validity: string;
  price: number;
  sl: number | null;
  tp1: number | null;
  signals: string[];
  conclusion: string;
}
export interface BriefData {
  at: number;
  stale: boolean;
  market: { regime: string; summary: string; btc: Analysis | null; eth: Analysis | null; fng: { value: number; label: string } | null };
  picks: BriefPick[];
  accumulation: { coin: string; netUsd: number; events: number }[];
  distribution: { coin: string; netUsd: number; events: number }[];
  movers: { coin: string; kind: "Potensi pump" | "Potensi dump" | "Breakout" | "Breakdown" | "Reversal naik" | "Reversal turun"; detail: string }[];
  whaleNotes: string[];
  news: { bullish: number; bearish: number; total: number; headlines: { title: string; url: string; source: string; at: number }[] };
  risks: string[];
  sources: Record<string, boolean>;
  disclaimer: string;
}

const BULL = /\b(surge|rally|soar|jump|record high|all-time high|ath|approval|approves|inflow|adopt|bullish|gains?|breakout|upgrade|partnership)\b/i;
const BEAR = /\b(crash|plunge|hack|hacked|exploit|lawsuit|sues|ban|bans|sell-?off|outflow|bearish|drops?|slump|liquidat\w*|collapse|fraud|probe)\b/i;

async function compute(): Promise<BriefData> {
  const sources: Record<string, boolean> = {};
  const [btcR, ethR, scanR, fngR, newsR] = await Promise.allSettled([
    analyzeCoin("BTC"),
    analyzeCoin("ETH"),
    scanAll(),
    getJson<{ data: { value: string; value_classification: string }[] }>("https://api.alternative.me/fng/?limit=1"),
    newsGet().then((r) => r.json() as Promise<NewsResponse>),
  ]);
  const btc = btcR.status === "fulfilled" ? btcR.value : null;
  const eth = ethR.status === "fulfilled" ? ethR.value : null;
  const scan = scanR.status === "fulfilled" ? scanR.value : null;
  const fng = fngR.status === "fulfilled" ? { value: Number(fngR.value.data[0].value), label: fngR.value.data[0].value_classification } : null;
  const news = newsR.status === "fulfilled" ? newsR.value : null;
  Object.assign(sources, { teknikal: !!btc, scanner: !!scan, fearGreed: !!fng, berita: !!news });

  // Kondisi pasar
  const lead = btc ? btc.score : null;
  const regime =
    lead === null ? "Tidak diketahui" : lead >= 0.35 ? "Risk-on (tren naik)" : lead <= -0.35 ? "Risk-off (tren turun)" : "Netral / sideways";
  const parts: string[] = [];
  if (btc) parts.push(`BTC bias ${btc.decision} (skor ${btc.score}, validitas ${btc.validity.toLowerCase()})`);
  if (eth) parts.push(`ETH bias ${eth.decision} (skor ${eth.score})`);
  if (fng) parts.push(`Fear & Greed ${fng.value} (${fng.label})`);
  const summary = parts.length ? parts.join("; ") + "." : "Data pasar belum tersedia.";

  // Whale
  const accum = new Map<string, { net: number; n: number }>();
  const whaleNotes: string[] = [];
  try {
    sources.whale = true;
    const snap = whaleSnapshot();
    const since = Date.now() - 6 * 3600 * 1000;
    for (const e of snap.events) {
      if (e.t < since) continue;
      const signed = e.side === "buy" || e.side === "long" ? e.usd : e.side === "sell" || e.side === "short" ? -e.usd : 0;
      if (!signed) continue;
      const a = accum.get(e.coin.toUpperCase()) ?? { net: 0, n: 0 };
      a.net += signed;
      a.n++;
      accum.set(e.coin.toUpperCase(), a);
    }
    const longs = snap.positions.filter((p) => p.side === "long").reduce((s, p) => s + p.usd, 0);
    const shorts = snap.positions.filter((p) => p.side === "short").reduce((s, p) => s + p.usd, 0);
    if (longs + shorts > 0) whaleNotes.push(`Posisi whale Hyperliquid: long $${(longs / 1e6).toFixed(0)}M vs short $${(shorts / 1e6).toFixed(0)}M (${((longs / (longs + shorts)) * 100).toFixed(0)}% long).`);
    const big = snap.events.filter((e) => e.t >= since).sort((a, b) => b.usd - a.usd).slice(0, 3);
    for (const e of big) whaleNotes.push(`${e.title} (${e.venue}, $${(e.usd / 1e6).toFixed(1)}M)`);
    if (snap.warming) whaleNotes.push("Pemantau whale baru mulai; data akan bertambah dalam beberapa menit.");
  } catch {
    sources.whale = false;
  }
  const rank = [...accum.entries()].map(([coin, v]) => ({ coin, netUsd: v.net, events: v.n }));
  const accumulation = rank.filter((r) => r.netUsd > 0).sort((a, b) => b.netUsd - a.netUsd).slice(0, 5);
  const distribution = rank.filter((r) => r.netUsd < 0).sort((a, b) => a.netUsd - b.netUsd).slice(0, 5);

  // Peluang LONG/SHORT terbaik: analisis penuh untuk kandidat scanner
  const picks: BriefPick[] = [];
  const movers: BriefData["movers"] = [];
  if (scan) {
    for (const o of scan.opportunities) {
      const s = o.signals.join(" ");
      if (/Breakout/.test(s)) movers.push({ coin: o.coin, kind: "Breakout", detail: o.signals.join(" · ") });
      else if (/Breakdown/.test(s)) movers.push({ coin: o.coin, kind: "Breakdown", detail: o.signals.join(" · ") });
      else if (/Sweep low/.test(s)) movers.push({ coin: o.coin, kind: "Reversal naik", detail: o.signals.join(" · ") });
      else if (/Sweep high/.test(s)) movers.push({ coin: o.coin, kind: "Reversal turun", detail: o.signals.join(" · ") });
      else if (o.spike >= 2 && (o.ch24h ?? 0) > 0) movers.push({ coin: o.coin, kind: "Potensi pump", detail: o.signals.join(" · ") });
      else if (o.spike >= 2 && (o.ch24h ?? 0) < 0) movers.push({ coin: o.coin, kind: "Potensi dump", detail: o.signals.join(" · ") });
    }
    const cands = scan.opportunities.filter((o) => o.bias !== "-").slice(0, 6);
    const done = await Promise.allSettled(cands.map((o) => analyzeCoin(o.coin)));
    done.forEach((r, i) => {
      if (r.status !== "fulfilled" || r.value.decision === "WAIT" || !r.value.levels) return;
      const a = r.value;
      picks.push({
        coin: a.coin,
        decision: a.decision as "LONG" | "SHORT",
        confidence: a.confidence,
        validity: a.validity,
        price: a.price,
        sl: a.levels?.sl ?? null,
        tp1: a.levels?.tp[0] ?? null,
        signals: cands[i].signals,
        conclusion: a.conclusion,
      });
    });
    picks.sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0));
  }

  // Sentimen berita (kasar, berbasis kata kunci judul 12 jam terakhir)
  let bullish = 0;
  let bearish = 0;
  const headlines: BriefData["news"]["headlines"] = [];
  if (news) {
    const since = Date.now() - 12 * 3600 * 1000;
    const recent = news.items.filter((n) => n.at >= since && /bitcoin|btc|ethereum|eth|crypto|etf|solana|binance|stablecoin|token|coin/i.test(n.title));
    for (const n of recent) {
      const b = BULL.test(n.title);
      const r = BEAR.test(n.title);
      if (b && !r) bullish++;
      else if (r && !b) bearish++;
    }
    for (const n of recent.slice(0, 6)) headlines.push({ title: n.title, url: n.url, source: n.source, at: n.at });
  }

  // Risiko
  const risks: string[] = [];
  if (fng && fng.value >= 75) risks.push("Fear & Greed sangat tinggi: pasar euforia, rawan koreksi tajam.");
  if (fng && fng.value <= 25) risks.push("Fear & Greed sangat rendah: volatilitas tinggi, pantulan dan breakdown sama-sama mungkin.");
  if (btc && eth && Math.sign(btc.score) !== Math.sign(eth.score) && Math.abs(btc.score) > 0.2 && Math.abs(eth.score) > 0.2) risks.push("BTC dan ETH berbeda arah: pasar belum searah.");
  if (btc?.warnings.length) risks.push(...btc.warnings.map((w) => `BTC: ${w}`));
  if (scan) {
    const hot = scan.markets.filter((m) => m.fundingPct !== null && Math.abs(m.fundingPct) >= 0.08).slice(0, 3);
    for (const m of hot) risks.push(`${m.coin}: funding ${m.fundingPct!.toFixed(3)}% per 8 jam, posisi ${m.fundingPct! > 0 ? "long" : "short"} padat.`);
  }
  if (!Object.values(sources).every(Boolean)) risks.push(`Sebagian sumber gagal (${Object.entries(sources).filter(([, v]) => !v).map(([k]) => k).join(", ")}); ringkasan ini tidak lengkap.`);
  if (!risks.length) risks.push("Tidak ada peringatan khusus saat ini. Tetap gunakan stop loss.");

  return {
    at: Date.now(),
    stale: false,
    market: { regime, summary, btc, eth, fng },
    picks,
    accumulation,
    distribution,
    movers: movers.slice(0, 8),
    whaleNotes,
    news: { bullish, bearish, total: headlines.length ? bullish + bearish : 0, headlines },
    risks,
    sources,
    disclaimer:
      "Ringkasan otomatis berbasis aturan dari data publik. 'Akumulasi/distribusi' hanya arus trade besar dan posisi whale yang terdeteksi terminal, bukan bukti smart money. Sentimen berita memakai kata kunci judul (kasar). Bukan nasihat keuangan.",
  };
}

export async function brief(): Promise<BriefData> {
  const r = await cached("analyst:brief", 120_000, compute);
  return { ...r.value, at: r.at, stale: r.stale };
}
