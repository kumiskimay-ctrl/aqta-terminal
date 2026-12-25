/**
 * Intelijen terhubung: uji apakah suatu lapisan data (on-chain, derivatif, likuiditas, ...) MEMIMPIN target (return harga
 * atau lapisan lain) dengan cara yang bertahan di data yang belum pernah dilihat.
 *
 * Prosedur (semua causal, tanpa data masa depan):
 *  1. Prediktor = z-score bergulir (jendela zWindow, hanya data ≤ t). Target = jumlah innovasi t+lag … t+lag+h−1 (lag ≥ 1).
 *  2. Waktu dibagi: PENEMUAN (awal, 60%) | CELAH | KONFIRMASI (akhir, 40%). Return penemuan tidak pernah menyentuh konfirmasi.
 *  3. Statistik = korelasi peringkat (Spearman, via peringkat persentil). p-value dari uji permutasi geser sirkular
 *     (mempertahankan autokorelasi prediktor, aman untuk return yang tumpang-tindih).
 *  4. Koreksi banyak uji: Benjamini–Hochberg (q=0,10) pada penemuan per target; hanya yang lolos diuji SATU KALI di konfirmasi,
 *     dengan ambang Bonferroni (0,05 / jumlah kandidat) dan tanda yang sama.
 *  5. "Terkonfirmasi" ≠ "layak trading": aturan harian sederhana dihitung bersih biaya di konfirmasi sebagai pemeriksaan ekonomi.
 */
import { mean, rng, std } from "./math";

export interface Layer {
  id: string;
  label: string;
  layer: string;
  /** deret harian selaras dengan t; null bila tidak ada data */
  x: (number | null)[];
  source: string;
}
export interface Target {
  id: string;
  label: string;
  /** innovasi harian (mis. log-return), selaras dengan t */
  y: (number | null)[];
  /** id lapisan yang dikecualikan (mis. target = ΔOI tidak boleh diprediksi oleh ΔOI sendiri) */
  exclude?: string[];
}
export interface ConnectOpts {
  lags: number[];
  horizons: number[];
  zWindow: number;
  discoveryFrac: number;
  fdrQ: number;
  alpha: number;
  perms: number;
  minN: number;
  costBps: number;
  ppy: number;
  seed: number;
}
export const DEFAULT_OPTS: ConnectOpts = { lags: [1, 2, 3, 5], horizons: [1, 3, 7], zWindow: 180, discoveryFrac: 0.6, fdrQ: 0.1, alpha: 0.05, perms: 499, minN: 120, costBps: 5, ppy: 365, seed: 4242 };

export type LinkStatus = "terkonfirmasi" | "tidak-terkonfirmasi" | "tidak-lolos-penemuan" | "data-kurang";
export interface Cond {
  /** P(target naik | z > 2) pada konfirmasi, sampel ditipiskan tiap h hari */
  pUp: number;
  n: number;
  ci: [number, number];
  baseUp: number;
  meanFwd: number;
  baseFwd: number;
}
export interface Link {
  target: string;
  layer: string;
  label: string;
  lag: number;
  h: number;
  disc: { ic: number; p: number; n: number };
  hold: { ic: number; p: number; n: number } | null;
  status: LinkStatus;
  cond: Cond | null;
  rule: { sharpe: number; cagr: number; bars: number } | null;
}
export interface ConnectStudy {
  opts: ConnectOpts;
  tests: number;
  families: { target: string; tests: number; candidates: number; confirmed: number }[];
  links: Link[];
  split: { discovery: [number, number]; confirm: [number, number] };
  coverage: { id: string; label: string; layer: string; source: string; days: number; first: number; last: number }[];
  notes: string[];
}

/** peringkat persentil (0..1), rata-rata untuk seri. NaN dipertahankan. */
export function pctRank(x: number[]): number[] {
  const idx = x.map((v, i) => [v, i] as const).filter(([v]) => Number.isFinite(v)).sort((a, b) => a[0] - b[0]);
  const out = new Array(x.length).fill(NaN);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[idx[k][1]] = r / (idx.length + 1);
    i = j + 1;
  }
  return out;
}

/** z-score bergulir causal (jendela w, termasuk bar t). Butuh ≥ w/2 observasi valid. */
export function causalZ(x: (number | null)[], w: number): number[] {
  const out = new Array(x.length).fill(NaN);
  for (let t = 0; t < x.length; t++) {
    const seg: number[] = [];
    for (let k = Math.max(0, t - w + 1); k <= t; k++) {
      const v = x[k];
      if (v != null && Number.isFinite(v)) seg.push(v);
    }
    if (x[t] == null || seg.length < Math.max(30, w / 2)) continue;
    const s = std(seg);
    if (s > 0) out[t] = ((x[t] as number) - mean(seg)) / s;
  }
  return out;
}

export function forwardSum(y: (number | null)[], lag: number, h: number): number[] {
  const out = new Array(y.length).fill(NaN);
  for (let t = 0; t < y.length; t++) {
    let s = 0;
    let ok = true;
    for (let j = lag; j < lag + h; j++) {
      const v = y[t + j];
      if (v == null || !Number.isFinite(v)) (ok = false);
      else s += v;
      if (!ok) break;
    }
    if (ok && t + lag + h - 1 < y.length) out[t] = s;
  }
  return out;
}

function pearsonShift(rz: number[], ry: number[], lo: number, hi: number, shift: number): { r: number; n: number } {
  const L = hi - lo;
  let n = 0;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (let i = lo; i < hi; i++) {
    const j = lo + ((i - lo + shift) % L);
    const a = rz[j];
    const b = ry[i];
    if (a !== a || b !== b) continue;
    n++;
    sx += a;
    sy += b;
    sxx += a * a;
    syy += b * b;
    sxy += a * b;
  }
  if (n < 3) return { r: 0, n };
  const cov = sxy - (sx * sy) / n;
  const vx = sxx - (sx * sx) / n;
  const vy = syy - (sy * sy) / n;
  return { r: vx > 0 && vy > 0 ? cov / Math.sqrt(vx * vy) : 0, n };
}

export function permTest(rz: number[], ry: number[], lo: number, hi: number, minShift: number, perms: number, R: { uni: () => number }): { ic: number; p: number; n: number } {
  const obs = pearsonShift(rz, ry, lo, hi, 0);
  const L = hi - lo;
  if (obs.n < 30 || L < 2 * minShift + 10) return { ic: obs.r, p: 1, n: obs.n };
  let ge = 0;
  for (let s = 0; s < perms; s++) {
    const sh = minShift + Math.floor(R.uni() * (L - 2 * minShift));
    if (Math.abs(pearsonShift(rz, ry, lo, hi, sh).r) >= Math.abs(obs.r)) ge++;
  }
  return { ic: obs.r, p: (1 + ge) / (1 + perms), n: obs.n };
}

export function wilson(k: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 1];
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const m = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - m), Math.min(1, c + m)];
}

/** Benjamini–Hochberg: indeks yang lolos pada tingkat q. */
export function benjaminiHochberg(p: number[], q: number): Set<number> {
  const o = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  let k = -1;
  o.forEach(([v], i) => {
    if (v <= (q * (i + 1)) / o.length) k = i;
  });
  return new Set(o.slice(0, k + 1).map(([, i]) => i));
}

export function connectedStudy(t: number[], targets: Target[], layers: Layer[], over: Partial<ConnectOpts> = {}): ConnectStudy {
  const o: ConnectOpts = { ...DEFAULT_OPTS, ...over };
  const T = t.length;
  const gap = Math.max(...o.lags) + Math.max(...o.horizons);
  const split = Math.floor(T * o.discoveryFrac);
  const notes: string[] = [];
  const R = rng(o.seed);
  const links: Link[] = [];
  const families: ConnectStudy["families"] = [];
  const zs = layers.map((l) => causalZ(l.x, o.zWindow));
  const coverage = layers.map((l, i) => {
    const idx = zs[i].map((v, k) => (Number.isFinite(v) ? k : -1)).filter((k) => k >= 0);
    return { id: l.id, label: l.label, layer: l.layer, source: l.source, days: idx.length, first: idx.length ? t[idx[0]] : 0, last: idx.length ? t[idx[idx.length - 1]] : 0 };
  });
  let tests = 0;
  const ruleOf = (z: number[], fwdDay: (number | null)[], lag: number, sign: number, lo: number, hi: number) => {
    // posisi = sign × clip(z/2, −1, 1) pada bar t, diterapkan ke innovasi hari t+lag; biaya pada |Δposisi|
    const r: number[] = [];
    let prev = 0;
    for (let k = lo; k < hi; k++) {
      const zz = z[k];
      const y = fwdDay[k + lag];
      if (!Number.isFinite(zz) || y == null || !Number.isFinite(y)) continue;
      const pos = sign * Math.max(-1, Math.min(1, zz / 2));
      r.push(pos * y - (o.costBps / 1e4) * Math.abs(pos - prev));
      prev = pos;
    }
    if (r.length < 60) return null;
    const s = std(r);
    const eq = r.reduce((a, x) => a * (1 + x), 1);
    return { sharpe: s > 0 ? (mean(r) / s) * Math.sqrt(o.ppy) : 0, cagr: eq > 0 ? eq ** (o.ppy / r.length) - 1 : -1, bars: r.length };
  };

  for (const tg of targets) {
    const ryByKey = new Map<string, number[]>();
    const rows: { li: number; lag: number; h: number; disc: { ic: number; p: number; n: number } }[] = [];
    for (let li = 0; li < layers.length; li++) {
      if (tg.exclude?.includes(layers[li].id)) continue;
      const rz = pctRank(zs[li].map((v, k) => (k < split - gap ? v : NaN)));
      for (const lag of o.lags)
        for (const h of o.horizons) {
          const key = `${lag}|${h}`;
          if (!ryByKey.has(key)) ryByKey.set(key, forwardSum(tg.y, lag, h));
          const fy = ryByKey.get(key) as number[];
          const ry = pctRank(fy.map((v, k) => (k < split - gap ? v : NaN)));
          const res = permTest(rz, ry, 0, split - gap, Math.max(30, o.zWindow / 6), o.perms, R);
          tests++;
          rows.push({ li, lag, h, disc: res });
        }
    }
    const valid = rows.map((r) => (r.disc.n >= o.minN ? r.disc.p : 1));
    const keep = benjaminiHochberg(valid, o.fdrQ);
    const cands = rows.map((r, i) => ({ r, i })).filter(({ r, i }) => keep.has(i) && r.disc.n >= o.minN);
    const aHold = o.alpha / Math.max(cands.length, 1);
    let confirmed = 0;
    rows.forEach((row, i) => {
      const L = layers[row.li];
      const base: Omit<Link, "status" | "hold" | "cond" | "rule"> = { target: tg.id, layer: L.id, label: L.label, lag: row.lag, h: row.h, disc: row.disc };
      if (row.disc.n < o.minN) return void links.push({ ...base, status: "data-kurang", hold: null, cond: null, rule: null });
      if (!keep.has(i)) return void links.push({ ...base, status: "tidak-lolos-penemuan", hold: null, cond: null, rule: null });
      const z = zs[row.li];
      const fy = ryByKey.get(`${row.lag}|${row.h}`) as number[];
      const rzH = pctRank(z.map((v, k) => (k >= split ? v : NaN)));
      const ryH = pctRank(fy.map((v, k) => (k >= split ? v : NaN)));
      const hold = permTest(rzH, ryH, split, T, Math.max(30, o.zWindow / 6), o.perms, R);
      const ok = hold.n >= Math.floor(o.minN / 2) && Math.sign(hold.ic) === Math.sign(row.disc.ic) && hold.p <= aHold;
      if (ok) confirmed++;
      // probabilitas bersyarat (z>2 atau z<−2 searah tanda IC), ditipiskan tiap h hari
      let k1 = 0;
      let nn = 0;
      let sumF = 0;
      let allUp = 0;
      let allN = 0;
      let allF = 0;
      for (let k = split; k < T; k += row.h) {
        const f = fy[k];
        if (!Number.isFinite(f)) continue;
        allN++;
        allF += f;
        if (f > 0) allUp++;
        const zz = z[k];
        if (Number.isFinite(zz) && zz * Math.sign(row.disc.ic) > 2) {
          nn++;
          sumF += f;
          if (f > 0) k1++;
        }
      }
      const cond: Cond | null = nn >= 8 ? { pUp: k1 / nn, n: nn, ci: wilson(k1, nn), baseUp: allN ? allUp / allN : 0, meanFwd: sumF / nn, baseFwd: allN ? allF / allN : 0 } : null;
      links.push({ ...base, hold, status: ok ? "terkonfirmasi" : "tidak-terkonfirmasi", cond, rule: ruleOf(z, tg.y, row.lag, Math.sign(row.disc.ic), split, T) });
    });
    families.push({ target: tg.id, tests: rows.length, candidates: cands.length, confirmed });
  }
  if (T < 600) notes.push(`Histori hanya ${T} hari: daya uji rendah; "tidak terkonfirmasi" belum berarti "tidak ada hubungan".`);
  notes.push(`Total ${tests} uji (lapisan × lag × horizon × target). Koreksi: BH q=${o.fdrQ} di penemuan; Bonferroni ${o.alpha}/kandidat di konfirmasi (diuji sekali).`);
  return { opts: o, tests, families, links, split: { discovery: [t[0] ?? 0, t[Math.max(0, split - gap - 1)] ?? 0], confirm: [t[split] ?? 0, t[T - 1] ?? 0] }, coverage, notes };
}
