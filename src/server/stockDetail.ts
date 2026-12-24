import type { IdxRow } from "@/app/api/idx/route";
import { autoForensics, autoValuation, DEFAULT_ASSUMPTIONS, peerRanks, type Assumptions } from "@/lib/stocks/auto";
import { peerMultiples, sectorStats } from "@/lib/stocks/market";
import { computeQuant, sma } from "@/lib/stocks/quant";
import { loadFundamentals, FUND_DIAG } from "./idxFundamentals";
import { loadIdx } from "./idxData";
import { loadBars } from "./stockHistory";

const num = (v: string | undefined, d: number) => { const x = Number(v); return v && Number.isFinite(x) ? x / 100 : d; };
export const assumptions = (): Assumptions => ({ ...DEFAULT_ASSUMPTIONS, riskFree: num(process.env.ID_RISK_FREE, DEFAULT_ASSUMPTIONS.riskFree), erp: num(process.env.ID_ERP, DEFAULT_ASSUMPTIONS.erp) });

const BENCH = process.env.IDX_BENCH_SYMBOL || "^JKSE";
const msg = (e: unknown) => (e instanceof Error ? e.message : "gagal");

/** Semua data satu saham yang disediakan sistem: harga, kuantitatif, fundamental, valuasi, forensik, peringkat sektor. */
export async function loadDetail(codeIn: string, opts: { series?: boolean } = {}) {
  const code = codeIn.trim().toUpperCase();
  const idx = await loadIdx();
  const rows: IdxRow[] = idx.value;
  const row = rows.find((r) => r.code === code);
  if (!row) return null;
  const [bars, bench, fund] = await Promise.allSettled([loadBars(`${code}.JK`), loadBars(BENCH), loadFundamentals(code)]);

  const errors: Record<string, string> = {};
  let quant = null as ReturnType<typeof computeQuant>;
  let series: { t: number; c: number; s50: number | null; s200: number | null }[] | null = null;
  if (bars.status === "fulfilled") {
    const b = bars.value.value;
    quant = computeQuant(b, bench.status === "fulfilled" ? bench.value.value : null);
    if (!quant) errors.quant = "Riwayat harga terlalu pendek (kurang dari 30 hari) untuk analisis kuantitatif.";
    if (opts.series && quant) {
      const n = Math.min(260, b.close.length);
      series = Array.from({ length: n }, (_, k) => {
        const i = b.close.length - n + k;
        const upto = b.close.slice(0, i + 1);
        return { t: b.t[i], c: b.close[i], s50: sma(upto, 50), s200: sma(upto, 200) };
      });
    }
  } else errors.quant = `Riwayat harga tidak bisa dimuat (${msg(bars.reason)}).`;
  if (bench.status === "rejected") errors.bench = `Data IHSG tidak bisa dimuat (${msg(bench.reason)}).`;

  let fundRes = null as null | Awaited<ReturnType<typeof loadFundamentals>>["value"];
  let fundAt: number | null = null;
  if (fund.status === "fulfilled") { fundRes = fund.value.value; fundAt = fund.value.at; } else errors.fund = `Fundamental tidak bisa dimuat (${msg(fund.reason)}).`;

  const st = sectorStats(rows).find((s) => s.sector === row.sector) ?? null;
  const peer = peerMultiples(rows, code);
  const usable = fundRes?.result.usable ? fundRes.result.values : null;
  const valuation = row.price && row.price > 0 ? autoValuation({ price: row.price, mcap: row.mcap, pe: row.pe, pb: row.pb, sector: row.sector, sectorPe: peer.pe ?? st?.pe ?? null, sectorPb: peer.pb ?? st?.pb ?? null, peerN: peer.pe != null || peer.pb != null ? peer.n : 0, peerCodes: peer.codes, beta: quant?.beta ?? null, fund: usable ?? {} }, assumptions()) : null;
  const forensics = autoForensics(usable ?? {}, row.mcap, row.sector);
  return {
    code,
    row,
    at: idx.at,
    quant,
    series,
    fund: fundRes ? { ...fundRes.result, at: fundAt } : null,
    valuation,
    forensics,
    peers: peerRanks(code, rows),
    sectorMedian: st ? { pe: st.pe, pb: st.pb, count: st.count } : null,
    errors,
    diag: { rejectedColumns: fundRes?.rejected ?? FUND_DIAG().rejected },
  };
}
