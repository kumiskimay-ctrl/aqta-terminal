import type { WhaleEvent, WhalePosition } from "@/server/whales";

export type Tone = "up" | "down" | "warn" | "flat";
export type Confidence = "Tinggi" | "Sedang" | "Rendah";
export interface Conclusion {
  tone: Tone;
  title: string;
  text: string;
}
export interface CoinBias {
  coin: string;
  bias: "beli" | "jual" | "campuran";
  bull: number;
  bear: number;
  ratio: number;
  n: number;
  addresses: number;
  confidence: Confidence;
  reasons: string[];
  top: WhaleEvent[];
}
export interface WhaleAnalysis {
  windowH: number;
  total: number;
  directionalN: number;
  noiseN: number;
  flowBull: number;
  flowBear: number;
  bias: "beli" | "jual" | "campuran" | "kurang-data";
  confidence: Confidence;
  conclusions: Conclusion[];
  coins: CoinBias[];
  stable: { cexIn: number; cexOut: number; mint: number; burn: number };
  unknown: { n: number; usd: number };
  roundTrips: { pairs: number; usd: number };
  skew: { coin: string; long: number; short: number }[];
  nearLiq: { coin: string; side: "long" | "short"; usd: number; dist: number; leverage: number | null }[];
}

const STABLE = new Set(["USDT", "USDC", "DAI", "USDE", "FDUSD", "PYUSD", "USD1", "TUSD", "USDS"]);
const MIN = 60_000;
const usd = (n: number) => (n < 1000 ? `$${Math.round(n)}` : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`);

interface Cls {
  dir: -1 | 0 | 1;
  w: number;
  why: string;
}

/** Arah dan bobot satu event. Bobot lebih kecil untuk sinyal tidak langsung (arus bursa on-chain, posisi dikurangi). */
function classify(e: WhaleEvent): Cls {
  const stable = STABLE.has(e.coin.toUpperCase());
  if (e.kind === "position") {
    const long = e.side === "long";
    if (e.action === "reduce" || e.action === "close") return { dir: long ? -1 : 1, w: e.action === "close" ? 0.7 : 0.5, why: `${long ? "long" : "short"} ${e.action === "close" ? "ditutup" : "dikurangi"}` };
    return { dir: long ? 1 : -1, w: 1, why: `${long ? "long" : "short"} ${e.action === "flip" ? "dibalik" : e.action === "add" ? "ditambah" : "dibuka"}` };
  }
  if (e.kind === "trade") return { dir: e.side === "buy" ? 1 : e.side === "sell" ? -1 : 0, w: 1, why: e.side === "buy" ? "beli market order" : "jual market order" };
  if (e.flow === "cex_out") return stable ? { dir: -1, w: 0.3, why: "stablecoin keluar bursa" } : { dir: 1, w: 0.7, why: "keluar dari bursa" };
  if (e.flow === "cex_in") return stable ? { dir: 1, w: 0.4, why: "stablecoin masuk bursa" } : { dir: -1, w: 0.7, why: "masuk ke bursa" };
  if (e.flow === "mint") return { dir: 1, w: 0.5, why: "mint" };
  if (e.flow === "burn") return { dir: -1, w: 0.5, why: "burn" };
  return { dir: 0, w: 0, why: "transfer tanpa arah" };
}

function confidence(n: number, addrs: number, dom: number): Confidence {
  let s = n >= 6 ? 2 : n >= 3 ? 1 : 0;
  if (addrs >= 3) s += 1;
  if (dom > 0.6) s -= 1;
  return s >= 3 ? "Tinggi" : s >= 1 ? "Sedang" : "Rendah";
}

export function analyzeWhales(all: WhaleEvent[], positions: WhalePosition[], windowH: number, now = Date.now()): WhaleAnalysis {
  const events = all.filter((e) => now - e.t <= windowH * 3600_000);

  // Transfer bolak-balik: nilai sama, alamat tertukar, waktu berdekatan. Bukan akumulasi atau distribusi.
  const trips = new Set<string>();
  let tripUsd = 0;
  const tx = events.filter((e) => e.kind === "onchain" && e.from && e.to);
  for (const a of tx) {
    if (trips.has(a.id)) continue;
    const b = tx.find((x) => x.id !== a.id && !trips.has(x.id) && x.coin === a.coin && x.from === a.to && x.to === a.from && Math.abs(x.usd - a.usd) / a.usd < 0.003 && Math.abs(x.t - a.t) < 15 * MIN);
    if (b) {
      trips.add(a.id);
      trips.add(b.id);
      tripUsd += a.usd;
    }
  }

  const stable = { cexIn: 0, cexOut: 0, mint: 0, burn: 0 };
  const unknown = { n: 0, usd: 0 };
  const byCoin = new Map<string, { e: WhaleEvent; c: Cls }[]>();
  let flowBull = 0;
  let flowBear = 0;
  let wBull = 0;
  let wBear = 0;
  let directionalN = 0;
  const addr = new Map<string, number>();

  for (const e of events) {
    if (trips.has(e.id)) continue;
    const c = classify(e);
    const isStable = STABLE.has(e.coin.toUpperCase());
    if (isStable) {
      if (e.flow === "cex_in") stable.cexIn += e.usd;
      else if (e.flow === "cex_out") stable.cexOut += e.usd;
      else if (e.flow === "mint") stable.mint += e.usd;
      else if (e.flow === "burn") stable.burn += e.usd;
    }
    if (c.dir === 0) {
      unknown.n++;
      unknown.usd += e.usd;
      continue;
    }
    if (isStable) continue; // stablecoin dianalisis terpisah, tidak masuk bias harga
    directionalN++;
    if (c.dir > 0) {
      flowBull += e.usd;
      wBull += e.usd * c.w;
    } else {
      flowBear += e.usd;
      wBear += e.usd * c.w;
    }
    const k = e.address ?? e.from ?? e.venue;
    addr.set(k, (addr.get(k) ?? 0) + e.usd);
    byCoin.set(e.coin.toUpperCase(), [...(byCoin.get(e.coin.toUpperCase()) ?? []), { e, c }]);
  }

  const posBy = new Map<string, { long: number; short: number }>();
  for (const p of positions) {
    const x = posBy.get(p.coin.toUpperCase()) ?? { long: 0, short: 0 };
    x[p.side] += p.usd;
    posBy.set(p.coin.toUpperCase(), x);
  }

  const coins: CoinBias[] = [];
  for (const [coin, list] of byCoin) {
    let bull = 0, bear = 0, wb = 0, wr = 0;
    const addrs = new Map<string, number>();
    const venues = new Map<string, number>();
    let onchain = 0;
    for (const { e, c } of list) {
      if (c.dir > 0) { bull += e.usd; wb += e.usd * c.w; } else { bear += e.usd; wr += e.usd * c.w; }
      const k = e.address ?? e.from ?? e.venue;
      addrs.set(k, (addrs.get(k) ?? 0) + e.usd);
      venues.set(e.venue, (venues.get(e.venue) ?? 0) + 1);
      if (e.kind === "onchain") onchain += e.usd;
    }
    const tot = bull + bear;
    const ratio = wb + wr ? (wb - wr) / (wb + wr) : 0;
    const bias = ratio >= 0.3 ? "beli" : ratio <= -0.3 ? "jual" : "campuran";
    const dom = Math.max(...addrs.values()) / tot;
    const conf = confidence(list.length, addrs.size, dom);
    const reasons: string[] = [`${list.length} event searah dari ${addrs.size} dompet atau sumber: beli/long ${usd(bull)}, jual/short ${usd(bear)}.`];
    reasons.push(`Sumber: ${[...venues.entries()].map(([v, n]) => `${v} (${n})`).join(", ")}.`);
    if (bias === "campuran" && Math.min(bull, bear) / tot >= 0.3) reasons.push("Dua sisi sama-sama aktif, mungkin hedging atau arbitrase, bukan keyakinan satu arah.");
    if (dom > 0.6 && addrs.size > 1) reasons.push(`Satu dompet menyumbang ${(dom * 100).toFixed(0)}% nilai, jadi sinyal ini bisa hanya mewakili satu pelaku.`);
    if (onchain / tot >= 0.5) reasons.push(`${((onchain / tot) * 100).toFixed(0)}% nilainya arus bursa on-chain, yang bobotnya lebih kecil karena tidak langsung berarti beli atau jual.`);
    const pb = posBy.get(coin);
    if (pb && pb.long + pb.short >= 2e6) reasons.push(`Posisi terbuka whale Hyperliquid: long ${usd(pb.long)} vs short ${usd(pb.short)}.`);
    // klaster: tiga event searah atau lebih dalam 10 menit
    const sorted = [...list].sort((x, y) => x.e.t - y.e.t);
    for (const dir of [1, -1]) {
      const d = sorted.filter((x) => x.c.dir === dir);
      for (let i = 0; i + 2 < d.length; i++) {
        if (d[i + 2].e.t - d[i].e.t <= 10 * MIN) {
          reasons.push(`Klaster: ${d.filter((x) => x.e.t >= d[i].e.t && x.e.t <= d[i].e.t + 10 * MIN).length} event ${dir > 0 ? "beli" : "jual"} dalam 10 menit, tanda tekanan yang beruntun.`);
          break;
        }
      }
    }
    coins.push({ coin, bias, bull, bear, ratio, n: list.length, addresses: addrs.size, confidence: conf, reasons, top: [...list].sort((x, y) => y.e.usd * y.c.w - x.e.usd * x.c.w).slice(0, 3).map((x) => x.e) });
  }
  coins.sort((a, b) => b.bull + b.bear - (a.bull + a.bear));

  const total = flowBull + flowBear;
  const ratio = wBull + wBear ? (wBull - wBear) / (wBull + wBear) : 0;
  const enough = directionalN >= 3 && total >= 3e6;
  const bias: WhaleAnalysis["bias"] = !enough ? "kurang-data" : ratio >= 0.25 ? "beli" : ratio <= -0.25 ? "jual" : "campuran";
  const topAddr = total ? Math.max(0, ...addr.values()) / total : 0;
  const conf = confidence(directionalN, addr.size, topAddr);

  const skew = [...posBy.entries()].map(([coin, v]) => ({ coin, ...v })).sort((a, b) => b.long + b.short - (a.long + a.short)).slice(0, 4);
  const nearLiq = positions
    .filter((p) => p.liq != null && p.mark != null && p.usd >= 1e6)
    .map((p) => ({ coin: p.coin.toUpperCase(), side: p.side, usd: p.usd, dist: p.side === "long" ? (p.mark! - p.liq!) / p.mark! : (p.liq! - p.mark!) / p.mark!, leverage: p.leverage }))
    .filter((p) => p.dist >= 0 && p.dist <= 0.05)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 3);

  const C: Conclusion[] = [];
  if (!events.length) C.push({ tone: "flat", title: "Belum ada event", text: `Tidak ada event whale dalam ${windowH} jam terakhir.` });
  else {
    if (!enough)
      C.push({
        tone: "flat",
        title: "Belum cukup data searah",
        text: `Dalam ${windowH} jam ${directionalN === 0 ? "tidak ada event" : `hanya ${directionalN} event`} yang arahnya jelas${directionalN ? ` (total ${usd(total)})` : ""}. ${unknown.n ? `${unknown.n} transfer lain (${usd(unknown.usd)}) tidak punya arah yang bisa dipastikan,` : ""} jadi belum bisa disimpulkan apakah whale sedang beli atau jual.`.replace(/\s+/g, " "),
      });
    else {
      const buyPct = Math.round((flowBull / total) * 100);
      C.push({
        tone: bias === "beli" ? "up" : bias === "jual" ? "down" : "flat",
        title: bias === "beli" ? "Whale condong beli" : bias === "jual" ? "Whale condong jual" : "Arah whale campuran",
        text: `Dari ${directionalN} event searah (${usd(total)}), ${buyPct}% bernilai beli atau long dan ${100 - buyPct}% jual atau short. Keyakinan ${conf.toLowerCase()}: ${addr.size} dompet atau sumber terlibat${topAddr > 0.6 ? `, tetapi satu pelaku menyumbang ${(topAddr * 100).toFixed(0)}% nilai` : ""}.`,
      });
      for (const c of coins.filter((x) => x.n >= 2).slice(0, 2))
        C.push({ tone: c.bias === "beli" ? "up" : c.bias === "jual" ? "down" : "flat", title: `${c.coin}: ${c.bias === "campuran" ? "arah campuran" : `condong ${c.bias}`} (keyakinan ${c.confidence.toLowerCase()})`, text: c.reasons.slice(0, 2).join(" ") });
    }
    if (trips.size)
      C.push({ tone: "flat", title: "Transfer bolak-balik tidak dihitung", text: `${trips.size / 2} pasang transfer bernilai sama dengan arah berlawanan dalam waktu berdekatan (${usd(tripUsd)} per sisi). Pola ini lazim pada pemindahan antar-dompet milik pihak yang sama, bukan akumulasi atau distribusi, jadi diabaikan.` });
    const sNet = stable.cexIn + stable.mint - stable.cexOut - stable.burn;
    if (stable.cexIn + stable.cexOut + stable.mint + stable.burn >= 5e6)
      C.push({ tone: Math.abs(sNet) < 5e6 ? "flat" : sNet > 0 ? "up" : "down", title: `Likuiditas stablecoin ${Math.abs(sNet) < 5e6 ? "relatif datar" : sNet > 0 ? "bertambah" : "berkurang"}`, text: `Masuk bursa ${usd(stable.cexIn)}, keluar bursa ${usd(stable.cexOut)}, mint ${usd(stable.mint)}, burn ${usd(stable.burn)}. Stablecoin yang masuk bursa menambah daya beli potensial, tetapi bukan jaminan akan dipakai membeli.` });
    const big = skew[0];
    if (big && big.long + big.short >= 1e7) {
      const share = big.long / (big.long + big.short);
      if (share >= 0.65 || share <= 0.35)
        C.push({ tone: "warn", title: `Posisi ${big.coin} condong ${share >= 0.65 ? "long" : "short"}`, text: `Whale Hyperliquid memegang ${usd(big.long)} long dan ${usd(big.short)} short di ${big.coin} (${Math.round(Math.max(share, 1 - share) * 100)}% satu sisi). Posisi yang terlalu seragam rawan ${share >= 0.65 ? "long squeeze bila harga turun" : "short squeeze bila harga naik"}.` });
    }
    if (nearLiq.length)
      C.push({ tone: "warn", title: "Posisi dekat likuidasi", text: nearLiq.map((p) => `${p.coin} ${p.side} ${usd(p.usd)} (${(p.dist * 100).toFixed(1)}% dari harga likuidasi${p.leverage ? `, leverage ${p.leverage.toFixed(0)}×` : ""})`).join("; ") + ". Gerakan harga kecil bisa memicu likuidasi paksa." });
  }

  return { windowH, total: events.length, directionalN, noiseN: trips.size + unknown.n, flowBull, flowBear, bias, confidence: conf, conclusions: C, coins, stable, unknown, roundTrips: { pairs: trips.size / 2, usd: tripUsd }, skew, nearLiq };
}
