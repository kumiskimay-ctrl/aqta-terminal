import { normCdf } from "./math";

/** Ukuran kualitas probabilitas: probabilitas yang jujur harus menang dari tebakan dasar di data yang tidak dipakai untuk menyusunnya. */
export function brier(p: number[], y: number[]): number {
  return p.reduce((s, v, i) => s + (v - y[i]) ** 2, 0) / Math.max(1, p.length);
}
export function logLoss(p: number[], y: number[]): number {
  const e = 1e-9;
  return -p.reduce((s, v, i) => s + (y[i] ? Math.log(Math.max(e, v)) : Math.log(Math.max(e, 1 - v))), 0) / Math.max(1, p.length);
}
/** Expected calibration error dengan bin berisi sampel sama banyak. */
export function ece(p: number[], y: number[], bins = 5): number {
  const idx = p.map((_, i) => i).sort((a, b) => p[a] - p[b]);
  const n = idx.length;
  if (n < bins * 3) return NaN;
  let e = 0;
  for (let b = 0; b < bins; b++) {
    const seg = idx.slice(Math.floor((b * n) / bins), Math.floor(((b + 1) * n) / bins));
    if (!seg.length) continue;
    const pm = seg.reduce((s, i) => s + p[i], 0) / seg.length, ym = seg.reduce((s, i) => s + y[i], 0) / seg.length;
    e += (seg.length / n) * Math.abs(pm - ym);
  }
  return e;
}
/** Brier skill score terhadap tebakan dasar konstan: > 0 berarti probabilitas lebih baik daripada tebakan dasar. */
export function brierSkill(p: number[], y: number[], base: number): { brier: number; brierBase: number; skill: number } {
  const b = brier(p, y), b0 = brier(new Array(y.length).fill(base), y);
  return { brier: b, brierBase: b0, skill: b0 > 0 ? 1 - b / b0 : 0 };
}

/**
 * Inferensi Bayes normal-normal untuk rata-rata return per sinyal (expectancy). Prior: rata-rata 0 (tidak ada edge) dengan simpangan priorSd.
 * Posterior menyusutkan estimasi ke 0 sesuai kekuatan data; keluaran P(edge > 0) adalah peluang posterior, bukan p-value.
 */
export function posteriorEdge(meanObs: number, se: number, priorSd: number): { postMean: number; postSd: number; pPositive: number; shrink: number } {
  const s2 = Math.max(1e-18, se * se), t2 = Math.max(1e-18, priorSd * priorSd);
  const shrink = t2 / (t2 + s2);
  const postMean = shrink * meanObs, postSd = Math.sqrt((s2 * t2) / (s2 + t2));
  return { postMean, postSd, pPositive: normCdf(postMean / postSd), shrink };
}

/** Jumlah faktor independen efektif = (Σλ)² / Σλ² dari nilai eigen matriks korelasi (rasio partisipasi). Identitas → k; semua kembar → 1. */
export function effectiveFactors(C: number[][]): number {
  const k = C.length;
  if (!k) return 0;
  const A = C.map((r) => [...r]);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < k - 1; p++) for (let q = p + 1; q < k; q++) off += A[p][q] ** 2;
    if (off < 1e-14) break;
    for (let p = 0; p < k - 1; p++) for (let q = p + 1; q < k; q++) {
      if (Math.abs(A[p][q]) < 1e-14) continue;
      const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let r = 0; r < k; r++) { const rp = A[r][p], rq = A[r][q]; A[r][p] = c * rp - s * rq; A[r][q] = s * rp + c * rq; }
      for (let r = 0; r < k; r++) { const pr = A[p][r], qr = A[q][r]; A[p][r] = c * pr - s * qr; A[q][r] = s * pr + c * qr; }
    }
  }
  const ev = A.map((r, i) => Math.max(0, r[i]));
  const s1 = ev.reduce((a, v) => a + v, 0), s2 = ev.reduce((a, v) => a + v * v, 0);
  return s2 > 0 ? (s1 * s1) / s2 : 0;
}
