/**
 * Definisi metrik fundamental yang diminta dari screener, dengan beberapa kemungkinan nama kolom per metrik
 * (nama kolom screener tidak resmi dan bisa berubah). Kolom yang ditolak sumber dibuang otomatis (lihat server/idxFundamentals).
 */
export const FUND_CANDIDATES = {
  revenue: ["total_revenue_ttm", "total_revenue", "total_revenue_fy"],
  grossProfit: ["gross_profit_ttm", "gross_profit", "gross_profit_fy"],
  ebit: ["operating_income_ttm", "operating_income", "operating_income_fy"],
  ebitda: ["ebitda_ttm", "EBITDA"],
  netIncome: ["net_income_ttm", "net_income", "net_income_fy"],
  cfo: ["cash_f_operating_activities_ttm", "cash_f_operating_activities", "cash_f_operating_activities_fy"],
  fcf: ["free_cash_flow_ttm", "free_cash_flow", "free_cash_flow_fy"],
  totalAssets: ["total_assets_fq", "total_assets", "total_assets_fy"],
  totalLiabilities: ["total_liabilities_fq", "total_liabilities", "total_liabilities_fy"],
  currentAssets: ["total_current_assets_fq", "total_current_assets"],
  currentLiabilities: ["total_current_liabilities_fq", "total_current_liabilities"],
  debt: ["total_debt_fq", "total_debt", "total_debt_fy"],
  cash: ["cash_n_short_term_invest_fq", "cash_n_short_term_invest", "cash_n_short_term_invest_fy"],
  equity: ["total_equity_fq", "stockholders_equity", "stockholders_equity_fy"],
  retainedEarnings: ["retained_earnings_fq", "retained_earnings"],
  roe: ["return_on_equity_fq", "return_on_equity"],
  roa: ["return_on_assets_fq", "return_on_assets"],
  grossMargin: ["gross_margin_ttm", "gross_margin"],
  opMargin: ["operating_margin_ttm", "operating_margin"],
  netMargin: ["net_margin_ttm", "net_margin"],
  debtToEquity: ["debt_to_equity_fq", "debt_to_equity"],
  currentRatio: ["current_ratio_fq", "current_ratio"],
  eps: ["earnings_per_share_basic_ttm", "earnings_per_share_diluted_ttm"],
  bvps: ["book_value_per_share_fq"],
  shares: ["total_shares_outstanding_fundamental", "total_shares_outstanding"],
  epsGrowth: ["earnings_per_share_diluted_yoy_growth_ttm", "earnings_per_share_basic_yoy_growth_ttm"],
  revGrowth: ["total_revenue_yoy_growth_ttm", "revenue_yoy_growth_ttm"],
} as const;
export type FundKey = keyof typeof FUND_CANDIDATES;

/** Kolom pendamping untuk pemeriksaan mata uang laporan. */
export const CURRENCY_COLUMN = "fundamental_currency_code";

export type Fund = Partial<Record<FundKey, number>>;

export interface FundResult {
  values: Fund;
  /** kolom yang dipakai per metrik */
  used: Partial<Record<FundKey, string>>;
  missing: FundKey[];
  currency: string | null;
  /** apakah angka bisa dipakai (mata uang IDR atau tidak diketahui tapi masuk akal) */
  usable: boolean;
  warnings: string[];
}

export const FUND_LABEL: Record<FundKey, string> = {
  revenue: "Pendapatan (TTM)",
  grossProfit: "Laba kotor (TTM)",
  ebit: "Laba usaha / EBIT (TTM)",
  ebitda: "EBITDA (TTM)",
  netIncome: "Laba bersih (TTM)",
  cfo: "Arus kas operasi (TTM)",
  fcf: "Arus kas bebas (TTM)",
  totalAssets: "Total aset",
  totalLiabilities: "Total liabilitas",
  currentAssets: "Aset lancar",
  currentLiabilities: "Liabilitas jangka pendek",
  debt: "Total utang",
  cash: "Kas & investasi jangka pendek",
  equity: "Total ekuitas",
  retainedEarnings: "Saldo laba",
  roe: "ROE (%)",
  roa: "ROA (%)",
  grossMargin: "Margin kotor (%)",
  opMargin: "Margin usaha (%)",
  netMargin: "Margin bersih (%)",
  debtToEquity: "Utang/ekuitas (%/×)",
  currentRatio: "Rasio lancar (×)",
  eps: "EPS (Rp, TTM)",
  bvps: "BVPS (Rp)",
  shares: "Saham beredar",
  epsGrowth: "Pertumbuhan EPS YoY (%)",
  revGrowth: "Pertumbuhan pendapatan YoY (%)",
};
/** Metrik bernilai Rupiah (bukan rasio). */
export const MONEY_KEYS: FundKey[] = ["revenue", "grossProfit", "ebit", "ebitda", "netIncome", "cfo", "fcf", "totalAssets", "totalLiabilities", "currentAssets", "currentLiabilities", "debt", "cash", "equity", "retainedEarnings"];

/** Pilih nilai pertama yang ada per metrik dari baris hasil screener. */
export function pickFundamentals(columns: string[], row: (string | number | null)[], currencyCol: string | null): FundResult {
  const idx = new Map(columns.map((c, i) => [c, i]));
  const values: Fund = {};
  const used: FundResult["used"] = {};
  const missing: FundKey[] = [];
  for (const key of Object.keys(FUND_CANDIDATES) as FundKey[]) {
    let got = false;
    for (const col of FUND_CANDIDATES[key]) {
      const i = idx.get(col);
      const v = i == null ? null : row[i];
      if (typeof v === "number" && Number.isFinite(v)) {
        values[key] = v;
        used[key] = col;
        got = true;
        break;
      }
    }
    if (!got) missing.push(key);
  }
  const ci = currencyCol ? idx.get(currencyCol) : undefined;
  const cur = ci != null && typeof row[ci] === "string" ? (row[ci] as string) : null;
  const warnings: string[] = [];
  let usable = true;
  if (cur && cur !== "IDR") {
    usable = false;
    warnings.push(`Laporan keuangan dalam ${cur}, bukan IDR; angka fundamental tidak dipakai agar tidak tercampur dengan harga Rupiah.`);
  }
  if (!cur) warnings.push("Mata uang laporan tidak dikonfirmasi oleh sumber; diasumsikan IDR (periksa kewajaran angka).");
  return { values, used, missing, currency: cur, usable, warnings };
}
