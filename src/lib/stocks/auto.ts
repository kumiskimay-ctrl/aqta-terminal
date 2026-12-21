/**
 * Valuasi dan forensik otomatis dari data yang disediakan sistem (fundamental screener + harga + sektor).
 * Semua asumsi yang dipilih sistem ditulis eksplisit di `assumptions` agar bisa diperiksa dan diubah.
 */
import { altman, type Year } from "./forensics";
import type { Fund } from "./fundamentals";
import { dcf, fairByPbv, fairByPer, reverseDcf, scenarios, upside, validateDcf, type DcfInput } from "./valuation";

export interface Assumptions {
  riskFree: number; // desimal
  erp: number;
  costDebt: number;
  tax: number;
  terminalGrowth: number;
  years: number;
  defaultGrowth: number;
  growthCap: number;
}
export const DEFAULT_ASSUMPTIONS: Assumptions = { riskFree: 0.065, erp: 0.06, costDebt: 0.09, tax: 0.22, terminalGrowth: 0.04, years: 5, defaultGrowth: 0.05, growthCap: 0.15 };

const ok = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
export interface Method { name: string; fair: number | null; upside: number | null; how: string; skipped?: string }

export interface AutoValuation {
  price: number;
  sector: string | null;
  isFinancial: boolean;
  assumptions: { name: string; value: string; why: string }[];
  inputs: { shares: number | null; fcf0: number | null; fcfSource: string; netDebt: number | null; growth: number; wacc: number; coe: number; beta: number };
  methods: Method[];
  dcf: { perShare: number; terminalShare: number; ev: number } | null;
  reverse: { growth: number | null; note: string } | null;
  scenarios: { name: string; growth: number; wacc: number; terminalGrowth: number; perShare: number; upside: number | null }[];
  summary: { low: number; mid: number; high: number; upsideMid: number | null; n: number } | null;
  notes: string[];
}

export interface ValInput {
  price: number;
  mcap: number | null;
  pe: number | null;
  pb: number | null;
  sector: string | null;
  sectorPe: number | null;
  sectorPb: number | null;
  beta: number | null;
  fund: Fund;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export function autoValuation(i: ValInput, a: Assumptions = DEFAULT_ASSUMPTIONS): AutoValuation {
  const f = i.fund;
  const notes: string[] = [];
  const isFinancial = /financ|bank|insur|keuangan/i.test(i.sector ?? "");
  const beta = i.beta != null && Number.isFinite(i.beta) ? clamp(i.beta, 0.5, 2) : 1;
  if (i.beta == null) notes.push("Beta tidak tersedia; dipakai 1,0 (pasar).");
  const coe = a.riskFree + beta * a.erp;
  const shares = ok(f.shares) && f.shares > 0 ? f.shares : i.mcap && i.price > 0 ? i.mcap / i.price : null;
  const debt = f.debt ?? null;
  const cash = f.cash ?? null;
  const netDebt = debt != null && cash != null ? debt - cash : debt != null ? debt : null;
  // WACC: bobot pasar ekuitas, utang buku; jika data utang tidak ada, pakai biaya ekuitas saja.
  let wacc = coe;
  if (i.mcap && debt != null && debt >= 0) {
    const e = i.mcap;
    wacc = (e / (e + debt)) * coe + (debt / (e + debt)) * a.costDebt * (1 - a.tax);
  }
  wacc = clamp(wacc, 0.09, 0.18);
  // Pertumbuhan: rata-rata pertumbuhan EPS dan pendapatan (jika ada), dibatasi 0..growthCap.
  const gs = [f.epsGrowth, f.revGrowth].filter(ok).map((x) => x / 100);
  const growthRaw = gs.length ? gs.reduce((p, q) => p + q, 0) / gs.length : null;
  const growth = growthRaw == null ? a.defaultGrowth : clamp(growthRaw, 0, a.growthCap);
  if (growthRaw == null) notes.push(`Data pertumbuhan tidak tersedia; dipakai asumsi sistem ${(a.defaultGrowth * 100).toFixed(0)}% per tahun.`);
  else if (growthRaw !== growth) notes.push(`Pertumbuhan historis ${(growthRaw * 100).toFixed(1)}% dibatasi ke ${(growth * 100).toFixed(1)}% (batas 0–${(a.growthCap * 100).toFixed(0)}%).`);

  const methods: Method[] = [];
  const push = (name: string, fair: number | null, how: string, skipped?: string) => methods.push({ name, fair: fair != null && Number.isFinite(fair) && fair > 0 ? fair : null, upside: fair != null && fair > 0 ? upside(fair, i.price) : null, how, skipped });

  // DCF (tidak untuk bank/asuransi: arus kas bebas tidak bermakna).
  let dcfRes: AutoValuation["dcf"] = null;
  let reverse: AutoValuation["reverse"] = null;
  let sc: AutoValuation["scenarios"] = [];
  let fcf0: number | null = null;
  let fcfSource = "";
  if (ok(f.fcf) && f.fcf > 0) { fcf0 = f.fcf; fcfSource = "arus kas bebas TTM"; }
  else if (ok(f.netIncome) && f.netIncome > 0) { fcf0 = f.netIncome * 0.7; fcfSource = "70% laba bersih TTM (FCF nol/negatif atau tidak tersedia; asumsi sistem)"; }
  if (isFinancial) push("DCF", null, "", "Tidak dipakai untuk bank/asuransi: arus kas bebas tidak bermakna; dipakai PBV dan PBV wajar (ROE).");
  else if (fcf0 == null || shares == null || netDebt == null) push("DCF", null, "", "Data FCF/laba, utang atau saham tidak lengkap dari sumber.");
  else {
    const base: DcfInput = { fcf0, growth, years: a.years, terminalGrowth: a.terminalGrowth, wacc, netDebt, shares };
    if (validateDcf(base)) push("DCF", null, "", validateDcf(base)!);
    else {
      const d = dcf(base);
      dcfRes = { perShare: d.perShare, terminalShare: d.terminalShare, ev: d.ev };
      push("DCF", d.perShare, `FCF dasar ${fcfSource}, pertumbuhan ${(growth * 100).toFixed(1)}%/thn selama ${a.years} thn, WACC ${(wacc * 100).toFixed(1)}%, terminal ${(a.terminalGrowth * 100).toFixed(1)}%`);
      reverse = reverseDcf({ fcf0, years: a.years, terminalGrowth: a.terminalGrowth, wacc, netDebt, shares }, i.price);
      sc = scenarios(base, [
        { name: "Bear", growth: growth - 0.05, wacc: wacc + 0.02, terminalGrowth: Math.max(0, a.terminalGrowth - 0.01) },
        { name: "Base", growth, wacc, terminalGrowth: a.terminalGrowth },
        { name: "Bull", growth: growth + 0.05, wacc: Math.max(a.terminalGrowth + 0.005, wacc - 0.01), terminalGrowth: a.terminalGrowth + 0.005 },
      ], i.price);
    }
  }

  // Multiple relatif terhadap median sektor.
  const eps = ok(f.eps) ? f.eps : i.pe && i.pe > 0 ? i.price / i.pe : null;
  const bvps = ok(f.bvps) ? f.bvps : i.pb && i.pb > 0 ? i.price / i.pb : null;
  if (eps != null && eps > 0 && i.sectorPe) push("PER sektor", fairByPer(eps, i.sectorPe), `EPS ${eps.toFixed(1)} × median PER sektor ${i.sectorPe.toFixed(1)}×`);
  else push("PER sektor", null, "", "EPS negatif/tidak tersedia atau median sektor tidak ada.");
  if (bvps != null && bvps > 0 && i.sectorPb) push("PBV sektor", fairByPbv(bvps, i.sectorPb), `BVPS ${bvps.toFixed(1)} × median PBV sektor ${i.sectorPb.toFixed(2)}×`);
  else push("PBV sektor", null, "", "BVPS tidak tersedia atau median sektor tidak ada.");
  // PBV wajar Gordon: (ROE − g) / (COE − g)
  if (ok(f.roe) && bvps != null && bvps > 0) {
    const roe = f.roe / 100;
    const g = Math.min(a.terminalGrowth, coe - 0.01);
    const j = (roe - g) / (coe - g);
    if (j > 0) push("PBV wajar (ROE)", bvps * j, `BVPS × (ROE ${(roe * 100).toFixed(1)}% − g ${(g * 100).toFixed(1)}%) / (COE ${(coe * 100).toFixed(1)}% − g)`);
    else push("PBV wajar (ROE)", null, "", "ROE di bawah pertumbuhan jangka panjang: PBV wajar tidak positif.");
  } else push("PBV wajar (ROE)", null, "", "ROE atau BVPS tidak tersedia.");

  const fairs = methods.map((m) => m.fair).filter(ok).sort((p, q) => p - q);
  const summary = fairs.length ? { low: fairs[0], mid: fairs.length % 2 ? fairs[(fairs.length - 1) / 2] : (fairs[fairs.length / 2 - 1] + fairs[fairs.length / 2]) / 2, high: fairs[fairs.length - 1], upsideMid: null as number | null, n: fairs.length } : null;
  if (summary) summary.upsideMid = upside(summary.mid, i.price);
  if (summary && summary.n < 2) notes.push("Hanya satu metode yang bisa dihitung; kisaran nilai wajar kurang kokoh.");

  return {
    price: i.price,
    sector: i.sector,
    isFinancial,
    assumptions: [
      { name: "Suku bunga bebas risiko", value: `${(a.riskFree * 100).toFixed(1)}%`, why: "asumsi sistem (kira-kira yield SBN 10 tahun); ubah lewat env ID_RISK_FREE" },
      { name: "Premi risiko ekuitas", value: `${(a.erp * 100).toFixed(1)}%`, why: "asumsi sistem; ubah lewat env ID_ERP" },
      { name: "Beta", value: beta.toFixed(2), why: i.beta == null ? "tidak ada data; default 1,0" : "dihitung dari return harian 1 tahun vs IHSG, dibatasi 0,5–2,0" },
      { name: "Biaya ekuitas", value: `${(coe * 100).toFixed(1)}%`, why: "bebas risiko + beta × premi risiko" },
      { name: "WACC", value: `${(wacc * 100).toFixed(1)}%`, why: "bobot ekuitas (market cap) dan utang (buku), biaya utang 9%, pajak 22%; dibatasi 9–18%" },
      { name: "Pertumbuhan FCF", value: `${(growth * 100).toFixed(1)}%/thn`, why: growthRaw == null ? "asumsi sistem" : "rata-rata pertumbuhan EPS dan pendapatan YoY, dibatasi" },
      { name: "Pertumbuhan terminal", value: `${(a.terminalGrowth * 100).toFixed(1)}%`, why: "asumsi sistem (kira-kira pertumbuhan nominal jangka panjang)" },
    ],
    inputs: { shares, fcf0, fcfSource, netDebt, growth, wacc, coe, beta },
    methods,
    dcf: dcfRes,
    reverse,
    scenarios: sc,
    summary,
    notes,
  };
}

// ───────────── Forensik satu periode ─────────────
export interface AutoCheck { name: string; value: string; level: "ok" | "warn" | "bad" | "na"; note: string }
export interface AutoForensics { checks: AutoCheck[]; altman: { z2: number; zone: string } | null; piotroski: { score: number; of: number; signals: { name: string; pass: boolean }[] } | null; notes: string[] }

export function autoForensics(fund: Fund, mcap: number | null, sector: string | null): AutoForensics {
  const f = fund;
  const checks: AutoCheck[] = [];
  const notes: string[] = [];
  const financial = /financ|bank|insur|keuangan/i.test(sector ?? "");
  if (financial) notes.push("Emiten keuangan: Altman Z, rasio lancar dan arus kas operasi tidak sebanding dengan perusahaan non-keuangan; baca dengan hati-hati.");
  const add = (name: string, value: string, level: AutoCheck["level"], note: string) => checks.push({ name, value, level, note });

  if (ok(f.cfo) && ok(f.netIncome) && f.netIncome > 0) {
    const r = f.cfo / f.netIncome;
    add("Arus kas operasi ÷ laba bersih", `${r.toFixed(2)}×`, r >= 1 ? "ok" : r >= 0.6 ? "warn" : "bad", r >= 1 ? "laba didukung kas" : "laba belum sepenuhnya menjadi kas");
  } else add("Arus kas operasi ÷ laba bersih", "–", "na", "laba bersih nol/negatif atau data tidak tersedia");
  if (ok(f.netIncome) && ok(f.cfo) && ok(f.totalAssets) && f.totalAssets > 0) {
    const ac = (f.netIncome - f.cfo) / f.totalAssets;
    add("Akrual ÷ total aset", `${(ac * 100).toFixed(1)}%`, ac <= 0.05 ? "ok" : ac <= 0.1 ? "warn" : "bad", "positif besar = laba didorong akrual");
  }
  if (ok(f.debtToEquity)) {
    const d = f.debtToEquity > 20 ? f.debtToEquity / 100 : f.debtToEquity; // sumber bisa memakai % atau ×
    add("Utang ÷ ekuitas", `${d.toFixed(2)}×`, d <= 1 ? "ok" : d <= 2 ? "warn" : "bad", "makin tinggi makin rentan terhadap bunga dan likuiditas");
  } else if (ok(f.debt) && ok(f.equity) && f.equity > 0) {
    const d = f.debt / f.equity;
    add("Utang ÷ ekuitas", `${d.toFixed(2)}×`, d <= 1 ? "ok" : d <= 2 ? "warn" : "bad", "makin tinggi makin rentan terhadap bunga dan likuiditas");
  }
  const cr = ok(f.currentRatio) ? f.currentRatio : ok(f.currentAssets) && ok(f.currentLiabilities) && f.currentLiabilities > 0 ? f.currentAssets / f.currentLiabilities : null;
  if (cr != null) add("Rasio lancar", `${cr.toFixed(2)}×`, cr >= 1.5 ? "ok" : cr >= 1 ? "warn" : "bad", "di bawah 1× berarti kewajiban jangka pendek melebihi aset lancar");
  if (ok(f.debt) && ok(f.cash) && ok(f.ebitda) && f.ebitda > 0) {
    const r = (f.debt - f.cash) / f.ebitda;
    add("Utang bersih ÷ EBITDA", `${r.toFixed(2)}×`, r <= 2 ? "ok" : r <= 4 ? "warn" : "bad", "waktu (tahun) EBITDA untuk melunasi utang bersih; negatif = kas melebihi utang");
  }
  if (ok(f.roe)) add("ROE", `${f.roe.toFixed(1)}%`, f.roe >= 12 ? "ok" : f.roe >= 5 ? "warn" : "bad", "profitabilitas atas modal pemegang saham");
  if (ok(f.netMargin)) add("Margin bersih", `${f.netMargin.toFixed(1)}%`, f.netMargin >= 8 ? "ok" : f.netMargin >= 2 ? "warn" : "bad", "");

  let alt: AutoForensics["altman"] = null;
  if (!financial && [f.currentAssets, f.currentLiabilities, f.totalAssets, f.retainedEarnings, f.ebit, f.equity, f.totalLiabilities].every(ok) && f.totalAssets! > 0 && f.totalLiabilities! > 0) {
    const y = { currentAssets: f.currentAssets!, currentLiabilities: f.currentLiabilities!, totalAssets: f.totalAssets!, retainedEarnings: f.retainedEarnings!, ebit: f.ebit!, equity: f.equity!, totalLiabilities: f.totalLiabilities!, sales: f.revenue ?? NaN } as unknown as Year;
    const a = altman(y);
    alt = { z2: a.zPrime2, zone: a.zone2 };
    add("Altman Z″", a.zPrime2.toFixed(2), a.zone2 === "Aman" ? "ok" : a.zone2 === "Abu-abu" ? "warn" : "bad", `zona ${a.zone2} (>2,6 aman; 1,1–2,6 abu-abu; <1,1 distress)`);
  } else add("Altman Z″", "–", "na", financial ? "tidak berlaku untuk keuangan" : "butuh aset/liabilitas lancar, saldo laba, EBIT, ekuitas: sebagian tidak tersedia dari sumber");

  // Piotroski parsial: hanya sinyal yang butuh satu periode.
  const sig: { name: string; pass: boolean }[] = [];
  if (ok(f.roa)) sig.push({ name: "ROA positif", pass: f.roa > 0 });
  if (ok(f.cfo)) sig.push({ name: "Arus kas operasi positif", pass: f.cfo > 0 });
  if (ok(f.cfo) && ok(f.netIncome)) sig.push({ name: "Arus kas operasi > laba bersih", pass: f.cfo > f.netIncome });
  const pio = sig.length ? { score: sig.filter((s) => s.pass).length, of: sig.length, signals: sig } : null;
  notes.push("Beneish M-Score dan Piotroski penuh membutuhkan dua tahun laporan; sumber otomatis hanya memberi periode terbaru, jadi ditampilkan versi satu periode. Mode lanjutan (isi manual) tersedia di bawah.");
  return { checks, altman: alt, piotroski: pio, notes };
}

// ───────────── Peringkat dalam sektor ─────────────
export interface PeerRank { metric: string; value: number | null; pctile: number | null; note: string }
interface PeerRow { code: string; sector: string | null; pe: number | null; pb: number | null; dy: number | null; m3: number | null; y1: number | null; mcap: number | null; value: number | null }

/** Persentil 0–100 (100 = terbaik) di antara emiten sektor yang sama. Nilai PER/PBV nol/negatif dikecualikan. */
export function peerRanks(code: string, rows: PeerRow[]): { n: number; ranks: PeerRank[] } {
  const me = rows.find((r) => r.code === code);
  if (!me || !me.sector) return { n: 0, ranks: [] };
  const peers = rows.filter((r) => r.sector === me.sector);
  const rank = (metric: string, get: (r: PeerRow) => number | null, lowerBetter: boolean, positiveOnly: boolean, note: string): PeerRank => {
    const v = get(me);
    const vals = peers.map(get).filter((x): x is number => x != null && Number.isFinite(x) && (!positiveOnly || x > 0));
    if (v == null || !Number.isFinite(v) || (positiveOnly && v <= 0) || vals.length < 3) return { metric, value: v ?? null, pctile: null, note };
    const worse = vals.filter((x) => (lowerBetter ? x > v : x < v)).length;
    const same = vals.filter((x) => x === v).length;
    return { metric, value: v, pctile: Math.round(((worse + (same - 1) / 2) / (vals.length - 1)) * 100), note };
  };
  return {
    n: peers.length,
    ranks: [
      rank("PER", (r) => r.pe, true, true, "lebih murah = persentil lebih tinggi"),
      rank("PBV", (r) => r.pb, true, true, "lebih murah = persentil lebih tinggi"),
      rank("Dividen yield", (r) => r.dy, false, false, "lebih tinggi lebih baik"),
      rank("Return 3 bulan", (r) => r.m3, false, false, "lebih tinggi lebih baik"),
      rank("Return 1 tahun", (r) => r.y1, false, false, "lebih tinggi lebih baik"),
      rank("Market cap", (r) => r.mcap, false, false, "ukuran relatif di sektor"),
      rank("Nilai transaksi", (r) => r.value, false, false, "likuiditas relatif di sektor"),
    ],
  };
}
