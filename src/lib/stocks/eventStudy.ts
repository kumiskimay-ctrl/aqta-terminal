/**
 * Event study dan pencari analog historis (murni, deterministik). Peristiwa hanya yang dapat dideteksi dari harga dan volume berhistori;
 * peristiwa keterbukaan informasi, laba, dan perubahan kepemilikan belum punya histori panjang sehingga belum diuji.
 * Benchmark = rata-rata return seluruh saham universe pada jendela yang sama (bukan IHSG). Placebo = tanggal acak pada saham yang sama.
 */
import { normCdf, type Panel } from "./factorLab";

export const EVENT_HORIZONS = [1, 5, 20, 60, 120];
export interface EventDef { id: string; name: string; rule: string; test: (P: Panel, k: number, i: number) => boolean }
const ret = (P: Panel, k: number, i: number, n: number) => P.adj[k][i] / P.adj[k][i - n] - 1;
const avgVol = (P: Panel, k: number, i: number, n: number) => { let s = 0; for (let j = i - n; j < i; j++) { const v = P.vol[k][j]; if (!Number.isFinite(v)) return NaN; s += v; } return s / n; };
export const EVENTS: EventDef[] = [
  { id: "volspike", name: "Lonjakan volume", rule: "Volume hari itu ≥ 3× rata-rata 60 hari sebelumnya dan harga naik", test: (P, k, i) => i > 60 && P.vol[k][i] >= 3 * avgVol(P, k, i, 60) && ret(P, k, i, 1) > 0.01 },
  { id: "high52", name: "Tembus tertinggi 52 minggu", rule: "Penutupan lebih tinggi dari semua penutupan 252 hari sebelumnya", test: (P, k, i) => { if (i < 253) return false; let m = -Infinity; for (let j = i - 252; j < i; j++) { const x = P.adj[k][j]; if (!Number.isFinite(x)) return false; m = Math.max(m, x); } return P.adj[k][i] > m; } },
  { id: "low52", name: "Tembus terendah 52 minggu", rule: "Penutupan lebih rendah dari semua penutupan 252 hari sebelumnya", test: (P, k, i) => { if (i < 253) return false; let m = Infinity; for (let j = i - 252; j < i; j++) { const x = P.adj[k][j]; if (!Number.isFinite(x)) return false; m = Math.min(m, x); } return P.adj[k][i] < m; } },
  { id: "drop7", name: "Turun tajam sehari", rule: "Return 1 hari ≤ −7%", test: (P, k, i) => i > 1 && ret(P, k, i, 1) <= -0.07 },
  { id: "rally7", name: "Naik tajam sehari", rule: "Return 1 hari ≥ +7%", test: (P, k, i) => i > 1 && ret(P, k, i, 1) >= 0.07 },
];
export interface HStat { h: number; n: number; mean: number; median: number; excessMean: number; hit: number; sd: number; t: number; ciLo: number; ciHi: number; pPlacebo: number; pAdj: number; significant: boolean }
export interface EventResult { id: string; name: string; rule: string; n: number; stocks: number; first: number; last: number; stats: HStat[] }

function rng(seed: number) { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const sdv = (a: number[]) => { if (a.length < 2) return NaN; const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); };
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN; };

/** Return maju saham k dari i selama h hari, dikurangi rata-rata universe pada jendela sama. */
function excessAt(P: Panel, bench: Map<string, number>, k: number, i: number, h: number): { r: number; ex: number } | null {
  const r = P.adj[k][i + h] / P.adj[k][i] - 1;
  if (!Number.isFinite(r)) return null;
  const key = `${i}:${h}`;
  let b = bench.get(key);
  if (b === undefined) {
    const a: number[] = [];
    for (let q = 0; q < P.codes.length; q++) { const x = P.adj[q][i + h] / P.adj[q][i] - 1; if (Number.isFinite(x)) a.push(x); }
    b = mean(a); bench.set(key, b);
  }
  return { r, ex: r - b };
}

export function runEventStudy(P: Panel, o: { cooldown?: number; placebo?: number; seed?: number } = {}): EventResult[] {
  const cool = o.cooldown ?? 21, nPl = o.placebo ?? 200, n = P.dates.length;
  const bench = new Map<string, number>();
  const tests = EVENTS.length * EVENT_HORIZONS.length;
  return EVENTS.map((E) => {
    const ev: [number, number][] = [];
    for (let k = 0; k < P.codes.length; k++) {
      let last = -1e9;
      for (let i = 253; i < n - 1; i++) {
        if (i - last < cool) continue;
        if (E.test(P, k, i)) { ev.push([k, i]); last = i; }
      }
    }
    const rnd = rng(o.seed ?? 20260101);
    const stats: HStat[] = EVENT_HORIZONS.map((h) => {
      const obs = ev.map(([k, i]) => (i + h < n ? excessAt(P, bench, k, i, h) : null)).filter((x): x is { r: number; ex: number } => !!x);
      const rs = obs.map((x) => x.r), ex = obs.map((x) => x.ex);
      const m = mean(rs), s = sdv(rs), se = s / Math.sqrt(rs.length);
      // placebo: tanggal acak pada saham yang sama (jumlah sama), return maju rata-rata h hari
      let ge = 0, le = 0, done = 0;
      if (obs.length >= 10) {
        for (let d = 0; d < nPl; d++) {
          const pr: number[] = [];
          // Peristiwa pada tanggal yang sama (mis. hari anjlok pasar) berbagi satu tanggal acak, supaya plasebo meniru penumpukan itu dan p tidak terlalu optimistis.
          const redraw = new Map<number, number>();
          for (const [k, i0] of ev) {
            let i = redraw.get(i0);
            if (i === undefined) { i = 253 + Math.floor(rnd() * Math.max(1, n - 1 - h - 253)); redraw.set(i0, i); }
            const r = P.adj[k][i + h] / P.adj[k][i] - 1; if (Number.isFinite(r)) pr.push(r);
          }
          if (!pr.length) continue;
          done++; const pm = mean(pr); if (pm >= m) ge++; if (pm <= m) le++;
        }
      }
      const pPl = done ? Math.min(1, 2 * Math.min((ge + 1) / (done + 1), (le + 1) / (done + 1))) : NaN;
      const pAdj = Number.isFinite(pPl) ? Math.min(1, pPl * tests) : NaN;
      return { h, n: rs.length, mean: m, median: median(rs), excessMean: mean(ex), hit: rs.length ? rs.filter((x) => x > 0).length / rs.length : NaN, sd: s, t: se > 0 ? m / se : NaN, ciLo: m - 1.96 * se, ciHi: m + 1.96 * se, pPlacebo: pPl, pAdj, significant: Number.isFinite(pAdj) && pAdj < 0.05 && obs.length >= 30 };
    });
    return { id: E.id, name: E.name, rule: E.rule, n: ev.length, stocks: new Set(ev.map((e) => e[0])).size, first: ev.length ? P.dates[Math.min(...ev.map((e) => e[1]))] : 0, last: ev.length ? P.dates[Math.max(...ev.map((e) => e[1]))] : 0, stats };
  });
}

/* ---------- pencari analog ---------- */
export interface Feat { ret21: number; ret63: number; vol60: number; dd252: number; vr: number }
export const FEAT_NAMES: Record<keyof Feat, string> = { ret21: "Return 1 bulan", ret63: "Return 3 bulan", vol60: "Volatilitas 60 hari", dd252: "Jarak dari puncak 1 tahun", vr: "Volume 20h / 60h" };
export function features(a: number[], v: number[], i: number): Feat | null {
  if (i < 252) return null;
  const r = (n: number) => a[i] / a[i - n] - 1;
  const rets: number[] = [];
  for (let j = i - 59; j <= i; j++) rets.push(a[j] / a[j - 1] - 1);
  let hi = -Infinity; for (let j = i - 251; j <= i; j++) hi = Math.max(hi, a[j]);
  const av = (n: number) => { let s = 0; for (let j = i - n + 1; j <= i; j++) s += v[j]; return s / n; };
  const f: Feat = { ret21: r(21), ret63: r(63), vol60: sdv(rets) * Math.sqrt(245), dd252: a[i] / hi - 1, vr: av(60) > 0 ? av(20) / av(60) : NaN };
  return Object.values(f).every(Number.isFinite) ? f : null;
}
export interface Analog { code: string; date: number; sim: number; f20: number | null; f60: number | null; feat: Feat }
export interface AnalogResult {
  code: string; asOf: number; now: Feat; pool: number; used: number;
  dist: { h: number; n: number; mean: number; median: number; p10: number; p90: number; hit: number; baseMean: number; baseHit: number }[];
  top: Analog[]; limits: string[];
}
const q = (s: number[], p: number) => { if (!s.length) return NaN; const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); };

/** Bandingkan kondisi `target` sekarang dengan kondisi serupa di seluruh universe pada masa lalu. Tetangga dari saham target dikecualikan 126 hari terakhir. */
export function findAnalogs(P: Panel, target: { code: string; adj: number[]; vol: number[]; dates?: number[] }, o: { k?: number; excludeSelfRecent?: number } = {}): AnalogResult | null {
  const K = o.k ?? 30;
  const iT = target.adj.length - 1;
  const now = features(target.adj, target.vol.map((x) => (Number.isFinite(x) ? x : 0)), iT);
  if (!now) return null;
  const rows: { k: number; i: number; f: Feat }[] = [];
  for (let k = 0; k < P.codes.length; k++) {
    const vol = P.vol[k].map((x) => (Number.isFinite(x) ? x : 0));
    for (let i = 252; i < P.dates.length - 20; i += 5) {
      if (P.codes[k] === target.code && i > P.dates.length - 1 - (o.excludeSelfRecent ?? 126)) continue;
      const f = features(P.adj[k], vol, i);
      if (f) rows.push({ k, i, f });
    }
  }
  if (rows.length < 100) return null;
  const keys = Object.keys(now) as (keyof Feat)[];
  const mu = Object.fromEntries(keys.map((c) => [c, mean(rows.map((r) => r.f[c]))])) as Record<keyof Feat, number>;
  const sd = Object.fromEntries(keys.map((c) => [c, sdv(rows.map((r) => r.f[c])) || 1])) as Record<keyof Feat, number>;
  const dist = (f: Feat) => Math.sqrt(keys.reduce((s, c) => s + ((f[c] - now[c]) / sd[c]) ** 2, 0));
  const sorted = rows.map((r) => ({ ...r, d: dist(r.f) })).sort((a, b) => a.d - b.d);
  const picked: typeof sorted = [];
  for (const r of sorted) {
    if (picked.some((p) => p.k === r.k && Math.abs(p.i - r.i) < 20)) continue; // hindari tetangga yang tumpang tindih
    picked.push(r);
    if (picked.length >= K) break;
  }
  const fwd = (k: number, i: number, h: number) => { const x = P.adj[k][i + h] / P.adj[k][i] - 1; return Number.isFinite(x) ? x : null; };
  const out: AnalogResult["dist"] = [20, 60].map((h) => {
    const rs = picked.map((p) => fwd(p.k, p.i, h)).filter((x): x is number => x != null).sort((a, b) => a - b);
    const base: number[] = [];
    for (const r of rows) { const x = fwd(r.k, r.i, h); if (x != null) base.push(x); }
    return { h, n: rs.length, mean: mean(rs), median: q(rs, 0.5), p10: q(rs, 0.1), p90: q(rs, 0.9), hit: rs.length ? rs.filter((x) => x > 0).length / rs.length : NaN, baseMean: mean(base), baseHit: base.length ? base.filter((x) => x > 0).length / base.length : NaN };
  });
  const maxD = picked[picked.length - 1]?.d || 1;
  return {
    code: target.code, asOf: target.dates?.[iT] ?? 0, now, pool: rows.length, used: picked.length, dist: out,
    top: picked.slice(0, 12).map((p) => ({ code: P.codes[p.k], date: P.dates[p.i], sim: Math.max(0, 1 - p.d / (maxD * 1.5)), f20: fwd(p.k, p.i, 20), f60: fwd(p.k, p.i, 60), feat: p.f })),
    limits: ["Kemiripan hanya dari 5 ciri harga dan volume; tidak mencakup fundamental, berita, atau kondisi pasar saat itu.", "Tetangga diambil dari universe 150 saham terbesar saat ini (bias survivorship) dan antar tetangga dijarakkan ≥20 hari.", "Distribusi hasil bukan prediksi; pola historis tidak pasti terulang. Bandingkan dengan 'semua kondisi' (baseline) untuk melihat apakah ada perbedaan."],
  };
}
export { normCdf };
