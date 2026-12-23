/**
 * Prediksi arah saham (horizon 10 hari bursa) = penggabungan deterministik dari:
 *  (1) skor teknikal harga/volume yang dihitung ulang di SETIAP hari historis (tanpa look-ahead),
 *  (2) penilaian delapan dimensi (valuasi, kualitas, arus dana, kepemilikan, pertumbuhan, bukti statistik, ...).
 * Validitas: untuk kondisi teknikal yang sama, dihitung seberapa sering saham INI benar-benar naik 10 hari kemudian
 * (sampel tidak tumpang tindih, interval Wilson 95%) dibanding frekuensi dasarnya. Arah hanya diberikan bila
 * kedua sumber searah DAN riwayat tidak membantahnya; selain itu hasilnya "Netral / belum terbukti".
 * Ini estimasi probabilistik, bukan jaminan dan bukan nasihat investasi.
 */
import { wilson } from "./winRateLab";

export const H = 10;
export interface PxLite { c: number[]; vol: number[] }
export type Dir = "Naik" | "Turun" | "Netral";
export interface Evidence { n: number; up: number; rate: number; lo: number; hi: number; avgRet: number | null }
export interface Prediction {
  dir: Dir; horizon: number; confidence: "Tinggi" | "Sedang" | "Rendah" | "Tidak ada";
  combined: number | null; tech: { score: number; reasons: string[] } | null; fund: { score: number; coverage: number } | null;
  hist: { bucket: "positif" | "negatif" | "netral"; cond: Evidence; base: Evidence; edge: number; significant: boolean } | null;
  range: { low: number; high: number } | null; // kisaran ±1σ harga setelah horizon
  agree: { name: string; score: number }[]; disagree: { name: string; score: number }[];
  why: string[]; caveats: string[]; invalidation: string[];
}
const ok = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const clamp = (x: number, a = -2, b = 2) => Math.max(a, Math.min(b, x));
function smaAt(c: number[], n: number, i: number) { if (i < n - 1) return NaN; let s = 0; for (let j = i - n + 1; j <= i; j++) s += c[j]; return s / n; }
function rsiAt(c: number[], i: number, n = 14) { if (i < n) return NaN; let g = 0, l = 0; for (let j = i - n + 1; j <= i; j++) { const d = c[j] - c[j - 1]; if (d > 0) g += d; else l -= d; } return l === 0 ? 100 : 100 - 100 / (1 + g / l); }

/** Skor teknikal -2..+2 pada hari i, hanya dari data ≤ i. */
export function techScore(p: PxLite, i: number): { score: number; reasons: string[] } | null {
  if (i < 210) return null; const c = p.c, px = c[i];
  const s50 = smaAt(c, 50, i), s200 = smaAt(c, 200, i); if (!ok(s50) || !ok(s200)) return null;
  const r: string[] = []; const parts: number[] = [];
  const reg = px > s50 && s50 > s200 ? (px > s50 * 1.05 ? 2 : 1) : px < s50 && s50 < s200 ? (px < s50 * 0.95 ? -2 : -1) : 0;
  parts.push(reg); r.push(reg >= 1 ? "Harga di atas SMA50 dan SMA200 (tren naik)" : reg <= -1 ? "Harga di bawah SMA50 dan SMA200 (tren turun)" : "Tren campuran / menyamping");
  const m20 = px / c[i - 20] - 1; parts.push(m20 > 0.08 ? 1 : m20 > 0.02 ? 0.5 : m20 < -0.08 ? -1 : m20 < -0.02 ? -0.5 : 0); r.push(`Return 20 hari ${(m20 * 100).toFixed(1)}%`);
  const m5 = px / c[i - 5] - 1; parts.push(m5 > 0.03 ? 0.5 : m5 < -0.03 ? -0.5 : 0);
  const rs = rsiAt(c, i); if (ok(rs)) { if (rs > 75) { parts.push(-0.75); r.push(`RSI ${rs.toFixed(0)}: jenuh beli`); } else if (rs < 28) { parts.push(0.75); r.push(`RSI ${rs.toFixed(0)}: jenuh jual`); } else if (rs >= 55) parts.push(0.25); else if (rs <= 45) parts.push(-0.25); }
  // arus volume 20 hari: volume hari naik vs turun
  let up = 0, dn = 0; for (let j = i - 19; j <= i; j++) { const d = c[j] - c[j - 1]; if (d > 0) up += p.vol[j]; else if (d < 0) dn += p.vol[j]; }
  if (up + dn > 0) { const nv = (up - dn) / (up + dn); parts.push(nv > 0.15 ? 0.75 : nv < -0.15 ? -0.75 : 0); r.push(`Volume hari naik ${nv >= 0 ? "mendominasi" : "kalah dari"} hari turun (${(nv * 100).toFixed(0)}%)`); }
  const sc = clamp(parts.reduce((a, b) => a + b, 0) / 2.2); // skala ke ±2
  return { score: sc, reasons: r };
}
const bucketOf = (s: number): "positif" | "negatif" | "netral" => (s >= 0.6 ? "positif" : s <= -0.6 ? "negatif" : "netral");
const evid = (rets: number[]): Evidence => { const n = rets.length, up = rets.filter((x) => x > 0).length, w = wilson(up, n); return { n, up, rate: n ? up / n : NaN, lo: w.lo, hi: w.hi, avgRet: n ? rets.reduce((a, b) => a + b, 0) / n : null }; };

/** Walk-forward: tiap hari historis → bucket teknikal → return H hari berikutnya; sampel diambil berjarak ≥H hari (tidak tumpang tindih). */
export function historyEvidence(p: PxLite, bucket: "positif" | "negatif" | "netral") {
  const c = p.c; const cond: number[] = [], base: number[] = []; let lastC = -1e9, lastB = -1e9;
  for (let i = 210; i + H < c.length; i++) {
    const t = techScore(p, i); if (!t) continue; const f = c[i + H] / c[i] - 1;
    if (i - lastB >= H) { base.push(f); lastB = i; }
    if (bucketOf(t.score) === bucket && i - lastC >= H) { cond.push(f); lastC = i; }
  }
  return { cond: evid(cond), base: evid(base) };
}

export interface FundInput { score: number | null; coverage: number; dims: { name: string; score: number | null }[]; vol60: number | null; price: number | null; support: number | null; resistance: number | null; sma200: number | null }
export function predict(p: PxLite | null, f: FundInput | null): Prediction {
  const caveats: string[] = ["Estimasi probabilistik, bukan jaminan dan bukan nasihat investasi.", "Berbasis data harian; berita mendadak dan aksi korporasi tidak bisa diprediksi."];
  const tech = p && p.c.length > H + 220 ? techScore(p, p.c.length - 1) : null;
  if (!p || p.c.length <= H + 220) caveats.push("Riwayat harga kurang dari ±1 tahun: validasi historis tidak bisa dihitung.");
  const fund = f && f.score != null && f.coverage >= 0.45 ? { score: f.score, coverage: f.coverage } : null;
  if (f && !fund) caveats.push(`Cakupan data penilaian fundamental/arus hanya ${Math.round(f.coverage * 100)}%, tidak dipakai.`);
  let hist: Prediction["hist"] = null;
  if (p && tech) {
    const b = bucketOf(tech.score); const e = historyEvidence(p, b);
    const edge = e.cond.rate - e.base.rate;
    const dirSign = b === "positif" ? 1 : b === "negatif" ? -1 : 0;
    // signifikan bila interval Wilson kondisi tidak mencakup frekuensi dasar searah sinyal, dan sampel cukup
    const sig = e.cond.n >= 15 && ((dirSign > 0 && e.cond.lo > e.base.rate) || (dirSign < 0 && e.cond.hi < e.base.rate));
    hist = { bucket: b, cond: e.cond, base: e.base, edge, significant: sig };
    if (e.cond.n < 15) caveats.push(`Kondisi teknikal serupa baru terjadi ${e.cond.n}× (non-overlap) pada riwayat saham ini: bukti historis tipis.`);
  }
  const comps: number[] = []; const wts: number[] = [];
  if (tech) { comps.push(tech.score); wts.push(1); }
  if (fund) { comps.push(fund.score); wts.push(0.8); }
  const combined = comps.length ? comps.reduce((a, c, i) => a + c * wts[i], 0) / wts.reduce((a, b) => a + b, 0) : null;
  const sameSign = tech && fund ? Math.sign(tech.score) === Math.sign(fund.score) && Math.abs(tech.score) >= 0.4 && Math.abs(fund.score) >= 0.25 : false;
  let dir: Dir = "Netral"; let conf: Prediction["confidence"] = "Tidak ada";
  if (combined != null && Math.abs(combined) >= 0.45) {
    const sgn = combined > 0 ? 1 : -1;
    const histAgainst = hist ? (sgn > 0 ? hist.cond.n >= 15 && hist.cond.rate < hist.base.rate - 0.05 : hist.cond.n >= 15 && hist.cond.rate > hist.base.rate + 0.05) : false;
    const techAgrees = !tech || Math.sign(tech.score) === sgn || Math.abs(tech.score) < 0.3;
    if (!histAgainst && techAgrees && (!fund || Math.sign(fund.score) === sgn || Math.abs(fund.score) < 0.25)) {
      dir = sgn > 0 ? "Naik" : "Turun";
      conf = sameSign && hist?.significant ? "Tinggi" : sameSign || hist?.significant ? "Sedang" : "Rendah";
    } else if (histAgainst) caveats.push("Riwayat saham ini justru membantah arah gabungan (kondisi serupa sebelumnya lebih sering berlawanan), jadi arah tidak diberikan.");
    else caveats.push("Sumber sinyal saling bertentangan, jadi arah tidak diberikan.");
  }
  const agree: Prediction["agree"] = [], disagree: Prediction["disagree"] = [];
  const sg = dir === "Naik" ? 1 : dir === "Turun" ? -1 : 0;
  const items = [...(tech ? [{ name: "Teknikal harga & volume", score: tech.score }] : []), ...(f ? f.dims.filter((d) => d.score != null).map((d) => ({ name: d.name, score: d.score as number })) : [])];
  if (sg) for (const it of items) { if (Math.abs(it.score) < 0.25) continue; (Math.sign(it.score) === sg ? agree : disagree).push(it); }
  const why: string[] = [];
  if (tech) why.push(...tech.reasons.slice(0, 3));
  if (hist && hist.cond.n >= 15) why.push(`Pada kondisi teknikal "${hist.bucket}" seperti sekarang, saham ini naik ${(hist.cond.rate * 100).toFixed(0)}% dari ${hist.cond.n} kejadian (frekuensi dasar ${(hist.base.rate * 100).toFixed(0)}%; rentang 95% ${(hist.cond.lo * 100).toFixed(0)}–${(hist.cond.hi * 100).toFixed(0)}%).`);
  let range: Prediction["range"] = null;
  if (f && ok(f.vol60) && ok(f.price)) { const sd = f.vol60 * Math.sqrt(H / 245); range = { low: f.price * (1 - sd), high: f.price * (1 + sd) }; }
  const inv: string[] = [];
  if (f?.support != null) inv.push(`Penutupan di bawah support ${f.support.toFixed(0)} membatalkan skenario naik.`);
  if (f?.resistance != null) inv.push(`Gagal tembus resistance ${f.resistance.toFixed(0)} melemahkan skenario naik; tembus dengan volume besar memperkuatnya.`);
  if (f?.sma200 != null) inv.push(`Posisi terhadap SMA200 (${f.sma200.toFixed(0)}) menentukan apakah tren besar bertahan.`);
  inv.push("Laporan keuangan atau keterbukaan informasi baru dapat membalik prediksi ini.");
  return { dir, horizon: H, confidence: conf, combined, tech, fund, hist, range, agree, disagree, why, caveats, invalidation: inv };
}
