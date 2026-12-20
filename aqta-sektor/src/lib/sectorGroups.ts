import type { CategoryRow } from "@/app/api/categories/route";

/** Kelompok ringkas untuk ratusan sektor CoinGecko. Urutan aturan menentukan: yang cocok lebih dulu menang. */
const RULES: [RegExp, string][] = [
  [/stablecoin|usd[- ]?(backed|pegged)|\bgold[- ]backed/i, "Stablecoin"],
  [/\brwa\b|real world|tokeniz|treasury|private credit/i, "Aset riil (RWA)"],
  [/privacy|\bzk\b.*privacy|meme|\bdog|\bcat\b|pump\.fun|\bfrog/i, "Privasi dan meme"],
  [/\bai\b|artificial|agent|gaming|\bgame|nft|metaverse|play[- ]to|\bsocial/i, "AI, game, dan NFT"],
  [/defi|decentralized finance|yield|oracle|depin|perp|\bdex\b|lending|staking|liquid|derivativ|bridge|cross[- ]chain|data/i, "DeFi dan infrastruktur"],
  [/layer|\bl[0-3]\b|\bpow\b|\bpos\b|proof of|smart contract|\bzk\b|zero knowledge|rollup|native|ecosystem|\bevm\b|modular|parachain|cosmos|polkadot/i, "Platform dan layer"],
  [/exchange|\bcex\b|launch|binance|coinbase|alpha|\bido\b|\bipo\b|listing|spotlight/i, "Bursa dan peluncuran"],
  [/\busa\b|\bus\b|china|\bsec\b|world liberty|trump|government|regulat|compliant|\betf\b|made in|\bfund|portfolio|\bvc\b|capital/i, "Politik dan regulasi"],
];

export const OTHER = "Lainnya";
export const groupOf = (name: string): string => RULES.find(([re]) => re.test(name))?.[1] ?? OTHER;

/** Buang sektor kosong dan kategori kembar (perubahan sama persis, market cap nyaris sama dengan yang lebih besar). */
export function cleanRows(rows: CategoryRow[]): { rows: CategoryRow[]; dropped: number } {
  const valid = rows.filter((r) => r.name && r.mcap != null && r.mcap > 0).sort((a, b) => (b.mcap ?? 0) - (a.mcap ?? 0));
  const kept: CategoryRow[] = [];
  for (const r of valid) {
    const twin = kept.some((k) => r.ch24h != null && k.ch24h != null && Math.abs(k.ch24h - r.ch24h) < 0.005 && (r.mcap ?? 0) / (k.mcap ?? 1) > 0.95);
    if (!twin) kept.push(r);
  }
  return { rows: kept, dropped: rows.length - kept.length };
}

export interface SectorGroup {
  name: string;
  rows: CategoryRow[];
  /** Rata-rata perubahan 24 jam, tertimbang market cap */
  change: number | null;
  lead: CategoryRow;
}

export function buildGroups(rows: CategoryRow[]): SectorGroup[] {
  const by = new Map<string, CategoryRow[]>();
  for (const r of rows) {
    const g = groupOf(r.name);
    by.set(g, [...(by.get(g) ?? []), r]);
  }
  const out: SectorGroup[] = [];
  for (const [name, list] of by) {
    const sorted = [...list].sort((a, b) => (b.mcap ?? 0) - (a.mcap ?? 0));
    const withCh = sorted.filter((r) => r.ch24h != null);
    const w = withCh.reduce((s, r) => s + (r.mcap ?? 0), 0);
    const change = w ? withCh.reduce((s, r) => s + (r.ch24h ?? 0) * (r.mcap ?? 0), 0) / w : null;
    out.push({ name, rows: sorted, change, lead: sorted[0] });
  }
  // Kelompok "Lainnya" selalu terakhir; sisanya dari yang terbesar.
  return out.sort((a, b) => (a.name === OTHER ? 1 : b.name === OTHER ? -1 : (b.lead.mcap ?? 0) - (a.lead.mcap ?? 0)));
}
