import { getJson } from "./cache";
import type { PoolRow } from "./gecko-terminal";

const GOPLUS: Record<string, string> = { eth: "1", bsc: "56", base: "8453", arbitrum: "42161", polygon_pos: "137", avax: "43114" };

export interface Security { holders: number | null; top10: number | null; creator: number | null; lpLocked: number | null; flags: string[]; critical: boolean }
export interface Alpha extends PoolRow {
  score: number; coverage: number; parts: Record<string, number>; risk: number | null; risks: string[];
  category: string; security: Security | null; exitUsd: number | null;
}

const n = (v: unknown) => (v == null || v === "" ? null : Number(v));
const pct = (v: number | null) => (v == null ? null : v * 100);

export async function security(net: string, address: string): Promise<Security | null> {
  const id = GOPLUS[net];
  if (!id) return null;
  const res = await getJson<{ result?: Record<string, any> }>(
    `https://api.gopluslabs.io/api/v1/token_security/${id}?contract_addresses=${address}`,
  ).catch(() => null);
  const t = res?.result?.[address.toLowerCase()];
  if (!t) return null;
  const flags: string[] = [];
  const bad = (k: string, label: string) => t[k] === "1" && flags.push(label);
  bad("is_honeypot", "Honeypot");
  bad("cannot_sell_all", "Tidak bisa jual semua");
  bad("owner_change_balance", "Owner bisa ubah saldo");
  const critical = flags.length > 0 || Number(t.sell_tax) > 0.3;
  bad("is_mintable", "Supply bisa di-mint");
  bad("transfer_pausable", "Transfer bisa dihentikan");
  bad("hidden_owner", "Owner tersembunyi");
  if (t.is_open_source === "0") flags.push("Kontrak tidak terverifikasi");
  if (Number(t.sell_tax) > 0.1) flags.push(`Pajak jual ${(Number(t.sell_tax) * 100).toFixed(0)}%`);
  // Holder kontrak (pool, locker) dan alamat burn tidak dihitung sebagai konsentrasi.
  const top = (t.holders as any[] | undefined)?.filter((h) => !h.is_contract && !h.is_locked && !/^0x0{36}(0000|dead)$/i.test(h.address));
  const lp = t.lp_holders as any[] | undefined;
  return {
    holders: n(t.holder_count),
    top10: top ? top.slice(0, 10).reduce((s, h) => s + Number(h.percent) * 100, 0) : null,
    creator: pct(n(t.creator_percent)),
    lpLocked: lp?.length ? lp.filter((h) => h.is_locked).reduce((s, h) => s + Number(h.percent) * 100, 0) : null,
    flags,
    critical,
  };
}

/** Persentil dalam kelompok umur yang sama: ambang adaptif, bukan angka universal. */
const rank = (v: number, all: number[]) => (all.length < 2 ? 50 : (all.filter((x) => x < v).length / (all.length - 1)) * 100);
const cohort = (p: PoolRow) => { const h = p.createdAt ? (Date.now() - p.createdAt) / 3.6e6 : Infinity; return h < 24 ? 0 : h < 168 ? 1 : 2; };

const metrics = {
  buyers: (p: PoolRow) => p.buyers24h ?? 0,
  breadth: (p: PoolRow) => (p.buyers24h ?? 0) / Math.max(p.sellers24h ?? 0, 1),
  pressure: (p: PoolRow) => p.buys24h / Math.max(p.buys24h + p.sells24h, 1),
  depth: (p: PoolRow) => (p.liquidity ?? 0) / Math.max(p.mcap ?? p.fdv ?? Infinity, 1),
};

export function baseScore(pools: PoolRow[]) {
  return pools.map((p) => {
    const peers = pools.filter((q) => cohort(q) === cohort(p));
    const r = (f: (x: PoolRow) => number) => rank(f(p), peers.map(f));
    // Volume/likuiditas ekstrem adalah indikasi wash trading, jadi tidak diberi nilai lebih.
    const turn = (p.vol24h ?? 0) / Math.max(p.liquidity ?? 0, 1);
    const parts: Record<string, number> = {
      onchain: (r(metrics.breadth) + r(metrics.pressure)) / 2,
      growth: r(metrics.buyers),
      liquidity: (r(metrics.depth) + (turn > 20 ? 0 : Math.min(100, turn * 25))) / 2,
    };
    if (p.mcap && p.fdv) parts.tokenomics = Math.min(100, (p.mcap / p.fdv) * 100);
    return { p, parts, turn };
  });
}

const WEIGHT: Record<string, number> = { onchain: 20, growth: 15, liquidity: 15, tokenomics: 15 };

export function finalize({ p, parts, turn }: ReturnType<typeof baseScore>[number], sec: Security | null): Alpha {
  const coverage = Object.keys(parts).reduce((s, k) => s + WEIGHT[k], 0);
  const score = Math.round(Object.entries(parts).reduce((s, [k, v]) => s + v * WEIGHT[k], 0) / coverage);
  const risks = [...(sec?.flags ?? [])];
  let risk = sec ? sec.flags.length * 12 : 0;
  const add = (cond: boolean, pts: number, label: string) => { if (cond) { risk += pts; risks.push(label); } };
  add((p.liquidity ?? 0) < 30_000, 20, "Likuiditas < $30K");
  add(turn > 20, 25, "Volume > 20× likuiditas (indikasi wash trading)");
  add((sec?.top10 ?? 0) > 40, 20, "Top 10 holder > 40%");
  add((sec?.creator ?? 0) > 10, 15, "Creator memegang > 10%");
  if (sec?.critical) risk = 100;
  risk = Math.min(100, risk);
  const category =
    risk >= 50 ? "Risiko tinggi" :
    !sec ? "Belum terverifikasi" :
    parts.onchain >= 70 ? "Akumulasi (proxy)" :
    score >= 65 ? "High potential" :
    cohort(p) < 2 ? "Early discovery" : "Pantau";
  return { ...p, parts, score, coverage, risks, risk: sec || risk ? risk : null, category, security: sec, exitUsd: p.liquidity ? p.liquidity * 0.005 : null };
}
