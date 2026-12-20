import type { BuzzItem } from "@/app/api/buzz/route";
import type { MarketRow } from "@/lib/types";

export type BuzzRow = BuzzItem & { coins: string[] };
export type Tone = "up" | "down" | "warn" | "flat";
export type Tier = "utama" | "promosi" | "pr" | "lain";
export type Verdict = "alpha-pompom" | "pompom" | "waspada" | "keamanan" | "listing" | "alpha" | "bergerak" | "tertekan" | "biasa";
export type Confidence = "Tinggi" | "Sedang" | "Rendah";

const H = 3600_000;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* ---------- Deteksi koin yang benar-benar disebut ---------- */

/** Nama koin yang juga kata Inggris biasa: tidak boleh dicocokkan lewat nama saja. */
const COMMON = new Set(["rain", "cash", "safe", "gold", "moon", "pump", "sun", "light", "world", "time", "fire", "wave", "hold", "bank", "coin", "token", "chain", "game", "play", "power", "smart", "stable", "true", "real", "open", "free", "fast", "magic", "pearl", "orbit", "swap", "bridge", "energy", "storm", "flow"]);
/** Ticker yang sama dengan nama tokoh: berita politik tidak boleh dihitung sebagai bukti token. */
const PERSONISH = new Set(["TRUMP", "ELON", "MELANIA", "CZ", "SUN", "MUSK"]);
const CONTEXT = /\b(token|coin|memecoin|meme coin|airdrop|price|market cap|crypto)\b|\$/i;

export function detectCoins(title: string, cashtags: string[], cat: { base: string; name: string }[]): string[] {
  const out = new Set(cashtags);
  const letters = title.replace(/[^A-Za-z]/g, "");
  const upper = letters ? letters.replace(/[^A-Z]/g, "").length / letters.length : 0;
  if (upper <= 0.6) {
    for (const a of cat) {
      const base = a.base.toUpperCase();
      if (out.has(base)) continue;
      const byTicker = base.length >= 3 && new RegExp(`(^|[^A-Za-z0-9])${esc(base)}([^A-Za-z0-9]|$)`).test(title);
      const byName = a.name.length >= 4 && !COMMON.has(a.name.toLowerCase()) && new RegExp(`\\b${esc(a.name)}\\b`, "i").test(title);
      if (!byTicker && !byName) continue;
      if (PERSONISH.has(base) && !CONTEXT.test(title)) continue;
      out.add(base);
    }
  }
  return [...out].slice(0, 6);
}

/* ---------- Penilaian per judul ---------- */

/** Halaman konverter harga bukan berita; dibuang dari analisis. Judul "price prediction" sengaja dipertahankan karena justru sinyal promosi. */
const SPAM = /live exchange rate|\bconverter\b/i;
export const isSpam = (r: { title: string; source: string }) => SPAM.test(r.title) || /^bleap$/i.test(r.source);

const MAIN = /(reuters|bloomberg|wall street journal|wsj|financial times|ft\.com|cnbc|coindesk|the block|theblock|decrypt|cointelegraph|cryptoslate|forbes|fortune|bbc|associated press|axios|barron|marketwatch|yahoo|techcrunch|cnn|nikkei)/i;
const PROMO = /(coinpedia|cryptopolitan|coinspeaker|blockchain reporter|crypto news flash|cryptodaily|crypto daily|bitcoinsistemi|the crypto basic|coincentral|cryptopotato|crypto potato|zycrypto|u\.today|newsbtc|bitcoinist|coingape|medium|substack|youtube|reddit|benzinga)/i;
const PR = /(globenewswire|prnewswire|accesswire|einpresswire|openpr|businesswire|newsfile|chainwire|press release|sponsored|advertorial)/i;
export const tierOf = (source: string, title: string): Tier => (PR.test(source) || /\b(press release|sponsored)\b/i.test(title) ? "pr" : MAIN.test(source) ? "utama" : PROMO.test(source) ? "promosi" : "lain");

const STRONG = /\b(\d{2,4}x|to the moon|moon(?:ing|shot)?|parabolic|explod\w+|skyrocket\w*|next (?:bitcoin|solana|pepe|doge(?:coin)?|shib\w*)|hidden gems?|gems?|pre-?sale|last chance|before it'?s too late|don'?t miss|buy now|get in early|early (?:entry|investors?|buyers?)|guaranteed|millionaires?|life-?changing|(?:ready|set|poised|about|primed) to (?:explode|pump|moon|soar|surge|skyrocket|rally|break ?out)|massive (?:rally|pump|breakout|gains?))\b/gi;
const MED = /\b(surg\w+|soar\w*|rall(?:y|ies|ied)|jump\w*|spik\w+|break ?out|whales? (?:are )?(?:buying|accumulat\w+|loading)|accumulat\w+|fomo|trending|viral|momentum|top (?:pick|gainers?)|best (?:crypto|coins?|altcoins?|memecoins?) to buy|bullish|airdrop|price prediction|could (?:hit|reach|soar|surge|rally)|all-time high)\b/gi;

export function hypeOf(title: string): { score: number; terms: string[] } {
  const strong = title.match(STRONG) ?? [];
  const med = title.match(MED) ?? [];
  let score = strong.length * 2 + Math.min(med.length, 3);
  if ((title.match(/\b[A-Z]{4,}\b/g) ?? []).length >= 3) score += 1;
  if (/!/.test(title)) score += 1;
  if (/[🚀💎🔥💰]/u.test(title)) score += 2;
  return { score, terms: [...new Set([...strong, ...med].map((t) => t.toLowerCase()))] };
}

const HACK = /\b(hack(?:ed|ers?|s)?|exploit(?:ed|s)?|drain(?:ed|s)?|stolen|breach(?:ed)?|rug ?pull(?:ed)?|depeg(?:ged|s)?)\b/i;
const HYPO = /\b(can|could|may|might|how|why|guide|tips|prevent|protect|avoid|what)\b/i;
const EXCH = /\b(binance|coinbase|upbit|bithumb|okx|bybit|kraken|robinhood|kucoin|gate\.?io|bitget|mexc)\b/i;
const LIST = /\b(will list|to list|lists|listing|listed|adds?|supports?)\b/i;
const POS = /\b(surge[sd]?|soar(?:s|ed)?|jump(?:s|ed)?|rall(?:y|ies|ied)|record|bought|buys?|accumulat\w*|approv\w*|launch\w*|partner\w*|adopt\w*|breakout|gains?|rises?|rose|bullish|inflows?)\b/i;
const NEG = /\b(crash\w*|plunge[sd]?|dump\w*|hack\w*|exploit\w*|drain\w*|sold|sued?|lawsuit|bans?|banned|probe|fraud|delay\w*|reject\w*|liquidat\w*|warns?|collapse\w*|bearish|outflows?|scam|rug|bankrupt\w*)\b/i;

interface Ev {
  row: BuzzRow;
  tier: Tier;
  hype: number;
  terms: string[];
  incident: boolean;
  listing: boolean;
  sent: number;
}
const evOf = (row: BuzzRow): Ev => {
  const h = hypeOf(row.title);
  return {
    row,
    tier: tierOf(row.source, row.title),
    hype: h.score,
    terms: h.terms,
    incident: HACK.test(row.title) && !HYPO.test(row.title),
    listing: (EXCH.test(row.title) && LIST.test(row.title)) || /\bwill list\b/i.test(row.title),
    sent: (POS.test(row.title) ? 1 : 0) - (NEG.test(row.title) ? 1 : 0),
  };
};

/* ---------- Hasil analisis ---------- */

export interface Evidence {
  title: string;
  url: string;
  source: string;
  at: number;
  tier: Tier;
  hype: number;
  terms: string[];
}
export interface TickerStat {
  symbol: string;
  n6: number;
  n24: number;
  nAll: number;
  sources: number;
  sourcesMain: number;
  sourcesPromo: number;
  burst: number | null;
  sentiment: "positif" | "negatif" | "netral";
  people: string[];
  rank: number | null;
  mcap: number | null;
  volume: number | null;
  turnover: number | null;
  price: number | null;
  ch1h: number | null;
  ch24: number | null;
  ch7d: number | null;
  inTop: boolean;
  pump: number;
  verdict: Verdict;
  label: string;
  tone: Tone;
  confidence: Confidence;
  reasons: string[];
  check: string;
  evidence: Evidence[];
}
export interface Conclusion {
  tone: Tone;
  title: string;
  text: string;
}
export interface BuzzAnalysis {
  total: number;
  hiddenSpam: number;
  n6: number;
  hot: TickerStat[];
  alerts: TickerStat[];
  conclusions: Conclusion[];
  people: { name: string; n: number; tickers: string[] }[];
  flagged: { row: BuzzRow; tag: string; tier: Tier }[];
}

const LABEL: Record<Verdict, [string, Tone]> = {
  "alpha-pompom": ["Alpha sedang dipompom", "down"],
  pompom: ["Indikasi pompom", "down"],
  waspada: ["Waspada: bahasa promosi", "warn"],
  keamanan: ["Risiko keamanan", "down"],
  listing: ["Katalis listing", "up"],
  alpha: ["Kandidat alpha awal", "up"],
  bergerak: ["Sudah bergerak", "warn"],
  tertekan: ["Tertekan", "down"],
  biasa: ["Pembahasan biasa", "flat"],
};
const CHECK: Record<Verdict, string> = {
  "alpha-pompom": "Cek: kontrak dan distribusi holder, likuiditas pool, siapa yang membayar promosi, dan apakah media utama ikut memberitakan. Jangan masuk hanya karena ramai.",
  pompom: "Cek: apakah harga naik sebelum berita muncul, volume asli di bursa besar, dan konsentrasi holder. Ritel sering menjadi pembeli terakhir.",
  waspada: "Cek: apakah ada sumber lain yang kredibel sebelum mengambil keputusan.",
  keamanan: "Cek: pengumuman resmi proyek dan status dana. Hindari interaksi kontrak sampai ada kepastian.",
  listing: "Cek: pengumuman resmi bursa, waktu pembukaan perdagangan, dan apakah harga sudah mendahului kabarnya.",
  alpha: "Cek: fundamental, likuiditas, dan apakah volume ikut naik sebelum ikut serta.",
  bergerak: "Cek: penyebab gerakan harga dan apakah masih ada ruang sebelum mengejar.",
  tertekan: "Cek: apakah beritanya negatif atau hanya koreksi pasar.",
  biasa: "Belum ada pemicu yang jelas.",
};

const usd = (n: number | null) => (n == null ? "–" : n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n).toLocaleString("en-US")}`);
const sgn = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;

export function analyzeBuzz(all: BuzzRow[], market: Map<string, MarketRow>, now = Date.now()): BuzzAnalysis {
  const rows = all.filter((r) => !isSpam(r));
  const evs = rows.map(evOf);
  const n6 = rows.filter((r) => now - r.at <= 6 * H).length;
  const spanH = rows.length ? Math.min(72, (now - Math.min(...rows.map((r) => r.at))) / H) : 0;

  const by = new Map<string, Ev[]>();
  for (const e of evs) for (const c of e.row.coins) by.set(c, [...(by.get(c) ?? []), e]);

  const stats: TickerStat[] = [];
  for (const [symbol, list] of by) {
    const n = list.length;
    const c6 = list.filter((e) => now - e.row.at <= 6 * H).length;
    const c24 = list.filter((e) => now - e.row.at <= 24 * H).length;
    const names = (t: Tier[]) => new Set(list.filter((e) => t.includes(e.tier)).map((e) => e.row.source.toLowerCase()));
    const sources = new Set(list.map((e) => e.row.source.toLowerCase())).size;
    const sourcesMain = names(["utama"]).size;
    const sourcesPromo = names(["promosi", "pr"]).size;
    const promoN = list.filter((e) => e.tier === "promosi" || e.tier === "pr").length;
    const prN = list.filter((e) => e.tier === "pr").length;
    const hypeList = list.filter((e) => e.hype >= 2);
    const hypeTerms = [...new Set(hypeList.flatMap((e) => e.terms))];
    const baseline = (n - c6) / Math.max(6, spanH - 6);
    const burst = n >= 3 ? Math.min(10, c6 / 6 / Math.max(baseline, 0.1)) : null;
    const m = market.get(symbol);
    const rank = m?.rank ?? null;
    const ch1h = m?.ch1h ?? null;
    const ch24 = m?.ch24h ?? null;
    const ch7d = m?.ch7d ?? null;
    const turnover = m?.mcap && m.volume ? m.volume / m.mcap : null;
    const score = list.reduce((a, e) => a + e.sent, 0);
    const incident = list.filter((e) => e.incident);
    const listing = list.filter((e) => e.listing);

    // Skor pompom 0-100: bahasa promosi, kualitas sumber, lonjakan, ukuran koin, dan reaksi harga.
    let pump = 0;
    pump += (hypeList.reduce((a, e) => a + (e.tier === "utama" ? 0.5 : 1), 0) / n) * 32;
    pump += (promoN / n) * 22;
    pump += burst != null && c6 >= 3 && burst >= 3 ? 15 : burst != null && c6 >= 2 && burst >= 2 ? 8 : 0;
    pump += !m ? 14 : rank != null && rank > 100 ? 8 : rank != null && rank > 50 ? 3 : rank != null && rank <= 20 ? -15 : 0;
    pump += ch24 != null && ch24 >= 15 ? 10 : ch24 != null && ch24 >= 8 ? 5 : 0;
    pump += ch1h != null && ch1h >= 3 ? 4 : 0;
    pump += turnover != null && turnover >= 0.5 && (ch24 ?? 0) >= 8 ? 6 : 0;
    pump += sourcesMain === 0 && n >= 3 ? 8 : 0;
    pump -= sourcesMain >= 2 ? 12 : 0;
    pump = Math.max(0, Math.min(100, Math.round(pump)));
    if (n < 2) pump = Math.min(pump, 35);

    const smallish = !m || (rank ?? 999) > 50;
    const attention = c24 >= 3 || (burst != null && burst >= 3 && c6 >= 2);
    const early = ch24 == null || ch24 < 15;
    const sentiment = score > 0 ? ("positif" as const) : score < 0 ? ("negatif" as const) : ("netral" as const);

    let verdict: Verdict = "biasa";
    if (incident.length) verdict = "keamanan";
    else if (pump >= 40 && smallish && attention && early) verdict = "alpha-pompom";
    else if (pump >= 60) verdict = "pompom";
    else if (pump >= 40) verdict = "waspada";
    else if (listing.length) verdict = "listing";
    else if (smallish && attention && early && sourcesMain >= 1 && sentiment !== "negatif") verdict = "alpha";
    else if (ch24 != null && ch24 >= 8) verdict = "bergerak";
    else if (ch24 != null && ch24 <= -8) verdict = "tertekan";

    // Alasan: setiap klaim disertai angka yang bisa dicek.
    const reasons: string[] = [];
    reasons.push(`${n} berita dari ${sources} sumber: ${sourcesMain} media utama, ${sourcesPromo} sumber yang sering memuat promosi atau prediksi harga${prN ? `, ${prN} siaran pers atau konten berbayar` : ""}.`);
    if (hypeList.length) reasons.push(`${hypeList.length} dari ${n} judul memakai bahasa ajakan atau hype (${hypeTerms.slice(0, 4).join(", ")}).`);
    else reasons.push("Tidak ada judul dengan bahasa promosi yang mencolok.");
    if (burst != null && c6 >= 2) reasons.push(`Sebutan ${c6} kali dalam 6 jam, sekitar ${burst.toFixed(1)}× laju normalnya.`);
    if (!m) reasons.push("Tidak masuk top 300 CoinGecko. Likuiditas biasanya tipis, sehingga harga mudah digerakkan.");
    else reasons.push(`Peringkat #${rank ?? "?"}, market cap ${usd(m.mcap)}.`);
    if (ch24 != null) {
      const move = ch24 >= 15 ? "Harga sudah naik jauh, risiko masuk di pucuk tinggi." : ch24 >= 8 ? "Harga sudah bergerak, berita mungkin sudah tercermin." : Math.abs(ch24) < 3 && burst != null && burst >= 2 ? "Harga belum bereaksi terhadap lonjakan berita." : "";
      reasons.push(`Harga ${sgn(ch24)} dalam 24 jam${ch1h != null ? `, ${sgn(ch1h)} dalam 1 jam` : ""}. ${move}`.trim());
    }
    if (turnover != null) reasons.push(`Volume 24 jam setara ${(turnover * 100).toFixed(0)}% market cap${turnover >= 0.5 ? " (sangat aktif, perlu dicek apakah organik)" : ""}.`);
    if (sourcesMain >= 2) reasons.push(`${sourcesMain} media utama ikut memberitakan, ini menambah kredibilitas.`);
    else if (sourcesMain === 0) reasons.push("Belum ada media utama yang memberitakan, jadi klaimnya belum terkonfirmasi.");
    if (incident.length) reasons.unshift(`Berita insiden keamanan: ${incident[0].row.title}`);

    const strength = [hypeList.length >= 3, sourcesPromo >= 2, burst != null && burst >= 3, !!m].filter(Boolean).length;
    let confidence: Confidence;
    if (verdict === "pompom" || verdict === "alpha-pompom" || verdict === "waspada") confidence = strength >= 3 ? "Tinggi" : strength === 2 ? "Sedang" : "Rendah";
    else if (verdict === "keamanan") confidence = sourcesMain >= 1 && sources >= 2 ? "Tinggi" : sources >= 2 ? "Sedang" : "Rendah";
    else confidence = sources >= 3 && sourcesMain >= 2 ? "Tinggi" : sources >= 2 ? "Sedang" : "Rendah";

    stats.push({
      symbol, n6: c6, n24: c24, nAll: n, sources, sourcesMain, sourcesPromo, burst, sentiment,
      people: [...new Set(list.flatMap((e) => e.row.people))],
      rank, mcap: m?.mcap ?? null, volume: m?.volume ?? null, turnover, price: m?.price ?? null, ch1h, ch24, ch7d, inTop: !!m,
      pump, verdict, label: LABEL[verdict][0], tone: LABEL[verdict][1], confidence, reasons, check: CHECK[verdict],
      evidence: [...list].sort((a, b) => b.hype - a.hype || b.row.at - a.row.at).slice(0, 4).map((e) => ({ title: e.row.title, url: e.row.url, source: e.row.source, at: e.row.at, tier: e.tier, hype: e.hype, terms: e.terms })),
    });
  }

  const W: Record<Verdict, number> = { "alpha-pompom": 60, pompom: 50, keamanan: 45, waspada: 30, listing: 20, alpha: 20, bergerak: 8, tertekan: 8, biasa: 0 };
  const rankScore = (t: TickerStat) => W[t.verdict] + t.n6 * 3 + t.n24 * 2 + t.nAll;
  const sorted = stats.sort((a, b) => rankScore(b) - rankScore(a));
  const hot = sorted.slice(0, 10);
  const alerts = sorted.filter((t) => ["alpha-pompom", "pompom", "waspada", "keamanan"].includes(t.verdict)).slice(0, 4);
  const alphas = sorted.filter((t) => t.verdict === "alpha").slice(0, 3);
  const listings = sorted.filter((t) => t.verdict === "listing").slice(0, 3);

  const cnt = (t: Tier) => evs.filter((e) => e.tier === t).length;
  const pct = (x: number) => (rows.length ? Math.round((x / rows.length) * 100) : 0);
  const pos = evs.filter((e) => e.sent > 0).length;
  const neg = evs.filter((e) => e.sent < 0).length;
  const noCoinPeople = rows.filter((r) => r.people.length && !r.coins.length).length;

  const conclusions: Conclusion[] = [];
  if (!rows.length) conclusions.push({ tone: "flat", title: "Belum ada data", text: "Belum ada berita relevan untuk dianalisis." });
  else {
    conclusions.push({
      tone: "flat",
      title: "Gambaran umum",
      text: `${rows.length} berita relevan dalam ${Math.round(spanH)} jam terakhir, ${n6} di antaranya muncul 6 jam terakhir. ${pct(cnt("utama"))}% dari media utama, ${pct(cnt("promosi") + cnt("pr"))}% dari sumber yang sering memuat promosi. Nada pemberitaan ${pos === neg ? "seimbang" : pos > neg ? "condong positif" : "condong negatif"} (${pos} positif, ${neg} negatif).`,
    });
    const pumps = alerts.filter((t) => t.verdict !== "keamanan");
    if (pumps.length)
      for (const t of pumps.slice(0, 2))
        conclusions.push({ tone: t.tone, title: `${t.label}: $${t.symbol}`, text: `Skor pompom ${t.pump}/100, keyakinan ${t.confidence}. ${t.reasons.filter((r) => !r.startsWith("Berita insiden")).slice(0, 3).join(" ")}` });
    else conclusions.push({ tone: "up", title: "Tidak ada pola pompom yang kuat", text: `Dari ${stats.length} ticker yang diperiksa, tidak ada yang menggabungkan bahasa promosi, sumber berfrekuensi promosi, dan lonjakan sebutan sekaligus.` });
    for (const t of alerts.filter((x) => x.verdict === "keamanan").slice(0, 1)) conclusions.push({ tone: "down", title: `Risiko keamanan: $${t.symbol}`, text: `${t.reasons[0].replace("Berita insiden keamanan: ", "Berita: ").replace(/[.!?]+$/, "")}. Keyakinan ${t.confidence.toLowerCase()}, ${t.sources} sumber.` });
    if (alphas.length) conclusions.push({ tone: "up", title: `Kandidat alpha awal: ${alphas.map((t) => "$" + t.symbol).join(", ")}`, text: `Koin berkapitalisasi kecil atau menengah dengan perhatian yang naik, didukung media utama, tanpa pola promosi, dan harganya belum melonjak. ${alphas[0].reasons.slice(0, 3).join(" ")}` });
    else conclusions.push({ tone: "flat", title: "Belum ada kandidat alpha awal", text: "Tidak ada koin kecil atau menengah dengan perhatian naik yang sekaligus didukung media utama dan bebas pola promosi." });
    if (listings.length) conclusions.push({ tone: "up", title: `Katalis listing: ${listings.map((t) => "$" + t.symbol).join(", ")}`, text: "Ada judul yang menyebut bursa besar dan kata listing. Cek pengumuman resmi bursa, karena harga sering sudah bergerak lebih dulu." });
    if (noCoinPeople >= 5) conclusions.push({ tone: "flat", title: "Berita tokoh tanpa koin", text: `${noCoinPeople} berita tentang tokoh tidak menyebut koin tertentu (umumnya politik atau umum), jadi tidak dihitung sebagai bukti untuk koin mana pun.` });
  }

  const pc = new Map<string, { n: number; t: Map<string, number> }>();
  for (const r of rows)
    for (const p of r.people) {
      const e = pc.get(p) ?? { n: 0, t: new Map<string, number>() };
      e.n++;
      r.coins.forEach((c) => e.t.set(c, (e.t.get(c) ?? 0) + 1));
      pc.set(p, e);
    }
  const people = [...pc.entries()].map(([name, e]) => ({ name, n: e.n, tickers: [...e.t.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => c) })).sort((a, b) => b.n - a.n).slice(0, 5);

  const PRIORITY = ["Hack", "Listing", "ETF", "Whale"];
  const flagged = evs
    .map((e) => ({ row: e.row, tier: e.tier, tag: e.incident ? "Hack" : e.listing ? "Listing" : /\betf\b/i.test(e.row.title) ? "ETF" : /\bwhale/i.test(e.row.title) ? "Whale" : "" }))
    .filter((x) => x.tag)
    .sort((a, b) => PRIORITY.indexOf(a.tag) - PRIORITY.indexOf(b.tag) || b.row.at - a.row.at)
    .slice(0, 5);

  return { total: rows.length, hiddenSpam: all.length - rows.length, n6, hot, alerts, conclusions, people, flagged };
}
