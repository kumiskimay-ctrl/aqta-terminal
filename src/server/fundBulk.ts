import { cached } from "./cache";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { CURRENCY_COLUMN, FUND_CANDIDATES, pickFundamentals, type FundKey } from "@/lib/stocks/fundamentals";
import { badColumnFrom } from "./idxFundamentals";

/** Fundamental ringkas untuk semua saham IDX sekaligus (satu panggilan screener), dipakai papan sinyal jangka panjang. */
const KEYS: FundKey[] = ["revenue", "netIncome", "cfo", "fcf", "roe", "netMargin", "debtToEquity", "revGrowth", "epsGrowth"];
export type FundLite = Partial<Record<FundKey, number>>;
export interface FundBulk { rows: Record<string, FundLite>; count: number }

export function loadFundBulk() {
  return cached("fundbulk:v1", sinceClose(), async (): Promise<FundBulk> => {
    let cols = [...new Set([...KEYS.flatMap((k) => FUND_CANDIDATES[k]), CURRENCY_COLUMN])] as string[];
    for (let attempt = 0; attempt < 25; attempt++) {
      const res = await fetch(process.env.IDX_SCAN_URL || "https://scanner.tradingview.com/indonesia/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          columns: ["name", ...cols],
          filter: [{ left: "exchange", operation: "equal", right: "IDX" }, { left: "type", operation: "equal", right: "stock" }],
          sort: { sortBy: "market_cap_basic", sortOrder: "desc" },
          range: [0, 700],
          markets: ["indonesia"],
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        const bad = res.status === 400 ? badColumnFrom(await res.text().catch(() => ""), cols) : null;
        if (!bad) throw new Error(`screener fundamental menjawab ${res.status}`);
        cols = cols.filter((c) => c !== bad); // kolom yang ditolak sumber dibuang, sisanya tetap dipakai
        continue;
      }
      const body = (await res.json()) as { data?: { d: (string | number | null)[] }[] };
      const hasCur = cols.includes(CURRENCY_COLUMN);
      const rows: Record<string, FundLite> = {};
      for (const { d } of body.data ?? []) {
        const code = String(d[0] ?? "");
        if (!/^[A-Z]{4}$/.test(code)) continue;
        const r = pickFundamentals(cols, d.slice(1), hasCur ? CURRENCY_COLUMN : null);
        if (!r.usable) continue; // laporan bukan Rupiah: jangan dicampur dengan harga Rupiah
        const v: FundLite = {};
        for (const k of KEYS) if (r.values[k] != null) v[k] = r.values[k];
        if (Object.keys(v).length) rows[code] = v;
      }
      const count = Object.keys(rows).length;
      if (!count) throw new Error("screener fundamental tidak mengembalikan data");
      return { rows, count };
    }
    throw new Error("terlalu banyak kolom fundamental ditolak sumber");
  });
}
