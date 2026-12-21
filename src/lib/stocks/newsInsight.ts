/** Sentimen dan saham terkait dari judul berita, berbasis kata kunci (bukan AI). Fungsi murni. */
export type Sentiment = "positif" | "netral" | "negatif";

const POSITIVE = /\b(menguat|penguatan|naik|kenaikan|melonjak|melesat|tumbuh|meningkat|rekor|dividen|buyback|ekspansi|optimis\w*|pulih\w*|positif|surplus|rebound|cuan|dukung\w*)\b/gi;
const NEGATIVE = /\b(melemah|pelemahan|turun|penurunan|anjlok|merosot|ambles|rontok|rugi|kerugian|suspensi|disuspensi|pailit|gagal bayar|tekan\w*|koreksi|negatif|defisit|phk|delisting|waspada)\b/gi;

export function headlineSentiment(title: string): { label: Sentiment; positive: string[]; negative: string[] } {
  const positive = (title.match(POSITIVE) ?? []).map((w) => w.toLowerCase());
  const negative = (title.match(NEGATIVE) ?? []).map((w) => w.toLowerCase());
  const n = positive.length - negative.length;
  return { label: n > 0 ? "positif" : n < 0 ? "negatif" : "netral", positive, negative };
}

/** Sebutan populer yang tidak sama dengan nama resmi emiten. */
const ALIASES: [string, RegExp][] = [
  ["BBCA", /\bBCA\b/],
  ["BBRI", /\bBRI\b/],
  ["BBNI", /\bBNI\b/],
  ["BMRI", /\bBank Mandiri\b/i],
  ["BBTN", /\bBTN\b/],
  ["BRIS", /\b(BSI|Bank Syariah Indonesia)\b/],
  ["TLKM", /\bTelkom\b/i],
  ["GOTO", /\bGoTo\b/],
  ["ANTM", /\bAntam\b/i],
];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Kode yang tertulis di judul, plus emiten yang disebut lewat nama (minimal dua kata) atau sebutan populer. */
export function mentionedStocks(title: string, tickers: string[], stocks: [string, string][]): string[] {
  const out = new Set(tickers);
  const known = new Set(stocks.map(([c]) => c));
  for (const [code, re] of ALIASES) if (known.has(code) && re.test(title)) out.add(code);
  for (const [code, raw] of stocks) {
    // Nama di daftar kadang terpotong dengan sisa "Tbk" ("... T", "... Tb").
    const name = raw.replace(/\s+(Tbk|Tb|T)$/, "").trim();
    if (name.includes(" ") && new RegExp(`\\b${escape(name)}\\b`, "i").test(title)) out.add(code);
  }
  return [...out].slice(0, 6);
}
