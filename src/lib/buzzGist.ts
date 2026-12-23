/** Parser murni hasil LLM untuk "inti" berita buzz. */
export function parseGists(text: string, ids: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const m = /\[[\s\S]*\]/.exec(text);
  if (!m) return out;
  try {
    for (const r of JSON.parse(m[0]) as { id?: unknown; inti?: unknown }[]) {
      if (typeof r?.id === "string" && ids.includes(r.id) && typeof r.inti === "string") {
        const t = r.inti.replace(/\s+/g, " ").trim().slice(0, 160);
        if (t.length >= 8) out.set(r.id, t);
      }
    }
  } catch { /* JSON rusak: tidak ada hasil */ }
  return out;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', ndash: "–", mdash: "—" };
const unent = (t: string) =>
  t.replace(/&#(x?)([0-9a-f]+);/gi, (_, hex: string, code: string) => { try { return String.fromCodePoint(parseInt(code, hex ? 16 : 10)); } catch { return ""; } })
    .replace(/&([a-z]+);/gi, (m, n: string) => ENT[n.toLowerCase()] ?? m);
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Kutipan dari deskripsi feed: bersihkan HTML/escape, buang boilerplate "The post ... appeared first on", ambil 1–2 kalimat (maks ~150 huruf). Null bila hanya mengulang judul. */
export function cleanSnippet(raw: string, title: string): string | null {
  let t = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  t = unent(t).replace(/<[^>]+>/g, " ");
  t = unent(t).replace(/<[^>]+>/g, " ");
  t = t.replace(/\s+/g, " ").trim();
  t = t.replace(/\s*The post .{0,200}? appeared first on .{0,80}$/i, "").replace(/\s*(Read more|Continue reading|Baca juga)\b.*$/i, "").trim();
  if (t.length < 45) return null;
  const nt = norm(title), ns = norm(t);
  if (!ns || ns === nt || ns.startsWith(nt) && ns.length - nt.length < 40 || nt.startsWith(ns)) return null;
  const parts = t.split(/(?<=[.!?])\s+/);
  let out = "";
  for (const p of parts) {
    if (out && (out + " " + p).length > 150) break;
    out = out ? `${out} ${p}` : p;
    if (out.length >= 90) break;
  }
  if (out.length > 150) out = out.slice(0, 150).replace(/\s+\S*$/, "") + "…";
  return norm(out) === nt ? null : out;
}

const TOPICS: [RegExp, string][] = [
  [/\b(oil|crude|brent)\b/i, "minyak"], [/\biran\b/i, "Iran"], [/\b(strikes?|attacks?|war|missiles?|military)\b/i, "konflik"],
  [/\b(sec|lawsuit|court|regulat\w*|ban|bill|senate|congress)\b/i, "regulasi/hukum"], [/\betfs?\b/i, "ETF"],
  [/\b(fed|fomc|rate cuts?|interest rates?|inflation|cpi)\b/i, "Fed/suku bunga"], [/\btariffs?\b/i, "tarif"],
  [/\b(hack(ed|s|ers?)?|exploit(ed|s)?|drain(ed)?|stolen)\b/i, "peretasan"], [/\b(will list|lists?|listing|listed)\b/i, "listing"],
  [/\b(whales?|withdraw\w*|inflows?|outflows?)\b/i, "arus whale"], [/\bAI\b|\b(anthropic|openai|artificial intelligence)\b/i, "AI"],
  [/\bquantum\b/i, "komputasi kuantum"], [/\b(bitcoin|btc)\b/i, "Bitcoin"], [/\b(ethereum|ether|eth)\b/i, "Ethereum"],
  [/\b(solana|sol)\b/i, "Solana"], [/\b(stablecoins?|usdt|usdc|tether)\b/i, "stablecoin"], [/\b(treasury|reserves?)\b/i, "cadangan"],
  [/\b(airdrop|token unlock|unlock)\b/i, "airdrop/unlock"], [/\b(memecoins?|meme coins?|doge|pepe|shib|bonk)\b/i, "memecoin"],
  [/\b(price|surge|rall(y|ies)|plunge|drop|crash|soar)\w*\b/i, "pergerakan harga"], [/\b(election|trump|white house)\b/i, "politik AS"],
];

/** Label topik gratis dari kata kunci judul ("Seputar: minyak, Iran"). Hanya menyebut topik, bukan menyimpulkan dampak. Null bila tak ada yang cocok. */
export function topicLabel(title: string): string | null {
  const hits: string[] = [];
  for (const [re, name] of TOPICS) if (re.test(title) && !hits.includes(name)) hits.push(name);
  return hits.length ? `Seputar: ${hits.slice(0, 3).join(", ")}` : null;
}
