import type { BuzzItem } from "@/app/api/buzz/route";
import type { MarketRow } from "@/lib/types";

export type BuzzRow = BuzzItem & { coins: string[] };

/** Halaman konverter harga (mis. "1 XRP to SANTA TRUMP ... Live Exchange Rate") bukan berita; dibuang dari analisis. */
const SPAM = /live exchange rate|price prediction|\bconverter\b/i;
export const isSpam = (r: { title: string; source: string }) => SPAM.test(r.title) || /^bleap$/i.test(r.source);

const POS = /\b(surge[sd]?|soar(s|ed)?|jump(s|ed)?|rall(y|ies|ied)|record|bought|buys?|accumulat\w*|approv\w*|launch\w*|partner\w*|adopt\w*|breakout|gains?|rises?|rose|bullish|inflows?|will list)\b/i;
const NEG = /\b(crash\w*|plunge[sd]?|dump\w*|hack\w*|exploit\w*|drain\w*|sold|sued?|lawsuit|bans?|banned|probe|fraud|delay\w*|reject\w*|liquidat\w*|warns?|collapse\w*|bearish|outflows?|scam|rug)\b/i;
const itemScore = (t: string) => (POS.test(t) ? 1 : 0) - (NEG.test(t) ? 1 : 0);

export type Tone = "up" | "down" | "warn" | "flat";
export interface TickerStat {
  symbol: string;
  n6: number;
  n24: number;
  nAll: number;
  sentiment: "positif" | "negatif" | "netral";
  people: string[];
  tags: string[];
  price: number | null;
  ch24: number | null;
  signal: { tone: Tone; text: string };
}
export interface BuzzAnalysis {
  total: number;
  hiddenSpam: number;
  n6: number;
  hot: TickerStat[];
  people: { name: string; n: number; tickers: string[] }[];
  flagged: { row: BuzzRow; tag: string }[];
  summary: string[];
}

const H = 3600_000;

export function analyzeBuzz(all: BuzzRow[], market: Map<string, MarketRow>, now = Date.now()): BuzzAnalysis {
  const rows = all.filter((r) => !isSpam(r));
  const n6 = rows.filter((r) => now - r.at <= 6 * H).length;

  const acc = new Map<string, { n6: number; n24: number; nAll: number; score: number; people: Set<string>; tags: Set<string> }>();
  for (const r of rows) {
    const age = now - r.at;
    const s = itemScore(r.title);
    for (const sym of r.coins) {
      const a = acc.get(sym) ?? { n6: 0, n24: 0, nAll: 0, score: 0, people: new Set<string>(), tags: new Set<string>() };
      a.nAll++;
      if (age <= 24 * H) a.n24++;
      if (age <= 6 * H) a.n6++;
      a.score += s;
      r.people.forEach((p) => a.people.add(p));
      r.tags.forEach((t) => a.tags.add(t));
      acc.set(sym, a);
    }
  }

  const hot: TickerStat[] = [...acc.entries()]
    .map(([symbol, a]) => {
      const m = market.get(symbol);
      const ch24 = m?.ch24h ?? null;
      const accelerating = a.n6 >= 2 && a.n6 * 4 >= a.n24 * 1.5;
      let signal: { tone: Tone; text: string };
      if (a.tags.has("Hack")) signal = { tone: "warn", text: "Ada berita peretasan atau exploit. Periksa dulu sebelum masuk." };
      else if (ch24 != null && ch24 >= 8) signal = { tone: "warn", text: `Harga sudah naik ${ch24.toFixed(1)}% dalam 24 jam, rawan telat masuk.` };
      else if (ch24 != null && ch24 <= -8) signal = { tone: "down", text: `Harga turun ${Math.abs(ch24).toFixed(1)}% dalam 24 jam. Cek apakah beritanya negatif.` };
      else if (a.tags.has("Listing")) signal = { tone: "up", text: "Ada kabar listing, volatilitas biasanya naik." };
      else if (accelerating && ch24 != null && Math.abs(ch24) < 3) signal = { tone: "up", text: "Pembahasan meningkat tapi harga belum bereaksi." };
      else if (ch24 == null) signal = { tone: "flat", text: "Data harga tidak tersedia (di luar top 300)." };
      else signal = { tone: "flat", text: "Pembahasan stabil, belum ada pemicu jelas." };
      return {
        symbol,
        n6: a.n6,
        n24: a.n24,
        nAll: a.nAll,
        sentiment: a.score > 0 ? ("positif" as const) : a.score < 0 ? ("negatif" as const) : ("netral" as const),
        people: [...a.people],
        tags: [...a.tags],
        price: m?.price ?? null,
        ch24,
        signal,
      };
    })
    .sort((x, y) => y.n6 * 3 + y.n24 * 2 + y.nAll - (x.n6 * 3 + x.n24 * 2 + x.nAll))
    .slice(0, 8);

  const pc = new Map<string, { n: number; t: Map<string, number> }>();
  for (const r of rows)
    for (const p of r.people) {
      const e = pc.get(p) ?? { n: 0, t: new Map<string, number>() };
      e.n++;
      r.coins.forEach((c) => e.t.set(c, (e.t.get(c) ?? 0) + 1));
      pc.set(p, e);
    }
  const people = [...pc.entries()]
    .map(([name, e]) => ({ name, n: e.n, tickers: [...e.t.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);

  const PRIORITY = ["Hack", "Listing", "ETF", "Whale"];
  const flagged = rows
    .map((row) => ({ row, tag: PRIORITY.find((t) => row.tags.includes(t)) }))
    .filter((x): x is { row: BuzzRow; tag: string } => !!x.tag)
    .sort((a, b) => PRIORITY.indexOf(a.tag) - PRIORITY.indexOf(b.tag) || b.row.at - a.row.at)
    .slice(0, 5);

  const pos = rows.filter((r) => itemScore(r.title) > 0).length;
  const neg = rows.filter((r) => itemScore(r.title) < 0).length;
  const summary: string[] = [];
  if (!rows.length) summary.push("Belum ada berita relevan untuk dianalisis.");
  else {
    summary.push(`${rows.length} berita relevan, ${n6} di antaranya muncul dalam 6 jam terakhir.`);
    if (hot[0]) summary.push(`$${hot[0].symbol} paling sering disebut (${hot[0].n24} kali dalam 24 jam${hot[0].people.length ? `, dikaitkan dengan ${hot[0].people.slice(0, 2).join(" dan ")}` : ""}).`);
    if (people[0]) summary.push(`Tokoh paling aktif: ${people[0].name} (${people[0].n} berita).`);
    summary.push(pos === neg ? "Nada pemberitaan seimbang." : pos > neg ? `Nada pemberitaan condong positif (${pos} positif, ${neg} negatif).` : `Nada pemberitaan condong negatif (${neg} negatif, ${pos} positif).`);
  }
  return { total: rows.length, hiddenSpam: all.length - rows.length, n6, hot, people, flagged, summary };
}
