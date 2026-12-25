/**
 * Mesin Outlook, Sinyal, dan Trade Plan. Murni (tanpa jaringan) dan sama untuk saham dan kripto.
 * Masukan: candle harian. Keluaran: arah (outlook), sinyal, dan rencana (zona masuk, stop, target)
 * untuk tiga gaya: harian, swing, jangka panjang. Semua level berbasis ATR dan struktur harga,
 * jadi menyesuaikan volatilitas tiap aset. Ini alat bantu keputusan, bukan saran investasi.
 */
export interface Bar { t: number; o: number; h: number; l: number; c: number; v: number }
export type Style = "harian" | "swing" | "panjang";
export const STYLES: Style[] = ["harian", "swing", "panjang"];
export const STYLE_INFO: Record<Style, { label: string; horizon: string; desc: string }> = {
  harian: { label: "Harian", horizon: "1 sampai 3 hari", desc: "Cepat masuk dan keluar. Stop ketat, target dekat." },
  swing: { label: "Swing", horizon: "1 sampai 4 minggu", desc: "Mengikuti satu gelombang naik atau turun. Seimbang antara risiko dan hasil." },
  panjang: { label: "Jangka panjang", horizon: "3 sampai 12 bulan", desc: "Mengumpulkan bertahap, stop longgar, target jauh." },
};

/** group: kelompok bukti (Teknikal, Fundamental, Arus & pelaku, Struktur & risiko, Pasar, Derivatif) untuk komposisi skor. */
export interface Tilt { key: string; label: string; score: number; weight: number; note: string; group?: string }
export interface Factor { key: string; label: string; score: number; weight: number; note: string; group?: string }
export interface Note { tone: "warn" | "good" | "info"; text: string; group: string }
/** Pembulatan level ke fraksi harga yang berlaku (saham IDX). floor = ke bawah, ceil = ke atas. */
export type Rounder = (x: number, mode: "floor" | "ceil") => number;
/** Penahan sinyal beli: tanda bahaya non-teknikal. styles = gaya yang terkena. */
export interface Veto { text: string; styles: Style[] }
export interface MixPart { group: string; share: number; score: number }
export type SignalId = "beli" | "beli-kecil" | "tunggu" | "hindari" | "jual";
export interface Levels {
  dir: "long" | "short";
  /** true bila harga sekarang sudah di zona masuk; false berarti zona adalah level pantau (tunggu harga datang) */
  ready: boolean;
  entryLo: number; entryHi: number; entryMid: number;
  stop: number; t1: number; t2: number;
  rr1: number; rr2: number;
  riskPct: number; gain1Pct: number; gain2Pct: number;
  quality: "Bagus" | "Cukup" | "Kurang";
  horizon: string;
}
export interface Plan {
  price: number; atr: number; atrPct: number; bars: number; limited: boolean; approx: boolean;
  score: number; bias: "Naik" | "Turun" | "Sideways"; confidence: "Rendah" | "Sedang" | "Tinggi";
  headline: string;
  signal: { id: SignalId; label: string; why: string };
  factors: Factor[];
  support: number[]; resistance: number[];
  rsi: number | null; ema20: number | null; ema50: number | null; ema200: number | null;
  plans: Record<Style, Levels>;
  scenarios: Record<Style, { base: string; bull: string; bear: string }>;
  /** Sorotan di luar angka skor: peringatan, hal baik, dan konteks khusus. */
  notes: Note[];
  /** Komposisi skor per gaya: porsi bobot dan arah tiap kelompok bukti. */
  mix: Record<Style, MixPart[]>;
  /** Nilai transaksi harian (Rp atau US$) bila diketahui; dasar batas ukuran posisi. */
  liquidity: number | null;
}

const clamp = (x: number, a = -1, b = 1) => Math.min(b, Math.max(a, x));
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

export function ema(v: number[], n: number): number | null {
  if (v.length < n) return null;
  const k = 2 / (n + 1);
  let e = mean(v.slice(0, n));
  for (let i = n; i < v.length; i++) e = v[i] * k + e * (1 - k);
  return e;
}
export function rsi(c: number[], n = 14): number | null {
  if (c.length < n + 1) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = c[i] - c[i - 1]; if (d >= 0) g += d; else l -= d; }
  g /= n; l /= n;
  for (let i = n + 1; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}
export function atr(b: Bar[], n = 14, approx = false): number {
  if (b.length < 2) return 0;
  const tr: number[] = [];
  for (let i = 1; i < b.length; i++) {
    const pc = b[i - 1].c;
    tr.push(approx ? Math.abs(b[i].c - pc) * 1.25 : Math.max(b[i].h - b[i].l, Math.abs(b[i].h - pc), Math.abs(b[i].l - pc)));
  }
  const use = tr.slice(-Math.max(n * 2, n));
  let a = mean(use.slice(0, n));
  for (let i = n; i < use.length; i++) a = (a * (n - 1) + use[i]) / n;
  return a;
}

/** Level support dan resistance dari pivot (puncak dan lembah lokal) yang digabung bila berdekatan. */
export function levels(b: Bar[], price: number, a: number): { support: number[]; resistance: number[] } {
  const w = 3, from = Math.max(w, b.length - 180);
  const piv: number[] = [];
  for (let i = from; i < b.length - w; i++) {
    const hi = b[i].h, lo = b[i].l;
    if (b.slice(i - w, i + w + 1).every((x) => x.h <= hi)) piv.push(hi);
    if (b.slice(i - w, i + w + 1).every((x) => x.l >= lo)) piv.push(lo);
  }
  piv.sort((x, y) => x - y);
  const cl: number[] = [];
  for (const p of piv) { const last = cl[cl.length - 1]; if (last != null && Math.abs(p - last) < 0.5 * a) cl[cl.length - 1] = (last + p) / 2; else cl.push(p); }
  const sup = cl.filter((x) => x < price - 0.2 * a).sort((x, y) => y - x).slice(0, 3);
  const res = cl.filter((x) => x > price + 0.2 * a).sort((x, y) => x - y).slice(0, 3);
  return { support: sup, resistance: res };
}

/**
 * Bobot tiap bukti menurut gaya. Harian menimbang teknikal dan arus uang; jangka panjang menimbang fundamental
 * (pertumbuhan, kualitas, valuasi) paling besar. Kunci yang tidak tercantum berbobot 1.
 */
const W: Record<Style, Record<string, number>> = {
  harian: { tren: 0.7, momentum: 1.5, struktur: 1.2, volume: 1.4, jenuh: 1.2, arus: 1.6, asing: 1, pemegang: 0.4, relatif: 0.8, valuasi: 0.2, growth: 0.2, kualitas: 0.3, risiko: 0.6, pemilik: 0.3, funding: 1.4, oi: 1.2, taker: 1.4, sentimen: 0.8, relbtc: 0.8, pasar: 1 },
  swing: { tren: 1, momentum: 1, struktur: 1, volume: 1, jenuh: 1, arus: 1, asing: 1, pemegang: 1, relatif: 1, valuasi: 0.8, growth: 0.9, kualitas: 0.8, risiko: 0.8, pemilik: 0.8, funding: 1, oi: 1, taker: 1, sentimen: 1, relbtc: 1, pasar: 1 },
  panjang: { tren: 1.6, momentum: 0.6, struktur: 0.8, volume: 0.6, jenuh: 0.6, arus: 0.6, asing: 0.8, pemegang: 1.2, relatif: 0.8, valuasi: 2, growth: 2.4, kualitas: 2.2, risiko: 1, pemilik: 1.4, funding: 0.3, oi: 0.3, taker: 0.2, sentimen: 1.2, relbtc: 1, pasar: 1 },
};
const CFG: Record<Style, { kStop: number; m1: number; m2: number }> = {
  harian: { kStop: 0.6, m1: 1.0, m2: 1.8 },
  swing: { kStop: 1.0, m1: 2.0, m2: 3.5 },
  panjang: { kStop: 2.5, m1: 5, m2: 9 },
};

function factorsOf(b: Bar[], a: number, approx: boolean): Factor[] {
  const c = b.map((x) => x.c), p = c[c.length - 1], n = c.length;
  const out: Factor[] = [];
  const e20 = ema(c, 20), e50 = ema(c, 50), e200 = ema(c, 200);
  const parts: number[] = [];
  const notes: string[] = [];
  if (e20 != null) { parts.push(p > e20 ? 1 : -1); notes.push(p > e20 ? "di atas EMA20" : "di bawah EMA20"); }
  if (e50 != null) { parts.push(p > e50 ? 1 : -1); notes.push(p > e50 ? "di atas EMA50" : "di bawah EMA50"); }
  if (e200 != null) { parts.push(p > e200 ? 1 : -1); notes.push(p > e200 ? "di atas EMA200" : "di bawah EMA200"); }
  if (e20 != null && e50 != null) { parts.push(e20 > e50 ? 1 : -1); notes.push(e20 > e50 ? "EMA20 di atas EMA50" : "EMA20 di bawah EMA50"); }
  if (parts.length) out.push({ key: "tren", label: "Tren", score: mean(parts), weight: 3, note: `Harga ${notes.join(", ")}.` });
  if (n > 21) {
    const roc = (p / c[n - 21] - 1) * 100, atrPct = (a / p) * 100;
    const r = rsi(c);
    const m = 0.65 * Math.tanh(roc / Math.max(atrPct * 4, 0.5)) + 0.35 * (r == null ? 0 : clamp((r - 50) / 20));
    out.push({ key: "momentum", label: "Momentum", score: clamp(m), weight: 2, note: `Harga ${roc >= 0 ? "naik" : "turun"} ${Math.abs(roc).toFixed(1)}% dalam 20 hari${r == null ? "" : `, RSI ${r.toFixed(0)}`}.` });
    if (r != null) {
      const s = r > 75 ? -clamp((r - 75) / 15) : r < 25 ? clamp((25 - r) / 15) : 0;
      out.push({ key: "jenuh", label: "Jenuh beli atau jual", score: s, weight: 1, note: r > 75 ? "Sudah jenuh beli: rawan koreksi, jangan mengejar." : r < 25 ? "Sudah jenuh jual: peluang pantulan." : "Belum jenuh, ruang gerak masih ada." });
    }
  }
  if (n >= 20) {
    const w = b.slice(-20), hi = Math.max(...w.map((x) => x.h)), lo = Math.min(...w.map((x) => x.l));
    const loc = hi > lo ? clamp(((p - lo) / (hi - lo)) * 2 - 1) : 0;
    const prevHi = Math.max(...b.slice(-21, -1).map((x) => x.h)), prevLo = Math.min(...b.slice(-21, -1).map((x) => x.l));
    const brk = p > prevHi ? 1 : p < prevLo ? -1 : 0;
    out.push({ key: "struktur", label: "Posisi di rentang 20 hari", score: clamp(0.6 * loc + 0.4 * brk), weight: 1.5, note: brk > 0 ? "Menembus puncak 20 hari (breakout)." : brk < 0 ? "Menembus bawah 20 hari (breakdown)." : loc > 0.4 ? "Dekat puncak rentang." : loc < -0.4 ? "Dekat dasar rentang." : "Di tengah rentang." });
  }
  if (!approx && n >= 25) {
    const v5 = mean(b.slice(-5).map((x) => x.v)), v20 = mean(b.slice(-20).map((x) => x.v));
    const ret5 = p / b[n - 6].c - 1;
    if (v20 > 0 && v5 > 0) {
      const s = Math.tanh(Math.log(v5 / v20) * 2) * Math.sign(ret5);
      out.push({ key: "volume", label: "Volume", score: clamp(s), weight: 1, note: `Volume 5 hari ${v5 >= v20 ? "lebih besar" : "lebih kecil"} ${Math.abs((v5 / v20 - 1) * 100).toFixed(0)}% dari rata-rata 20 hari, ${ret5 >= 0 ? "saat harga naik" : "saat harga turun"}.` });
    }
  }
  return out.map((x) => ({ ...x, group: "Teknikal" }));
}

const fmtP = (x: number) => (x >= 100 ? Math.round(x).toLocaleString("id-ID") : x >= 1 ? x.toFixed(2) : x.toPrecision(3));

function levelsFor(style: Style, dir: "long" | "short", ready: boolean, p: number, a: number, sup: number[], res: number[], b: Bar[], e200: number | null, round?: Rounder): Levels {
  const { kStop, m1, m2 } = CFG[style];
  const sgn = dir === "long" ? 1 : -1;
  const near = dir === "long" ? sup[0] : res[0];
  let lo: number, hi: number;
  if (ready) { lo = dir === "long" ? p - 0.8 * a : p; hi = dir === "long" ? p : p + 0.8 * a; }
  else if (near != null && Math.abs(near - p) <= 3.5 * a) { lo = near - 0.25 * a; hi = near + 0.25 * a; }
  else { lo = dir === "long" ? p - 1.6 * a : p + 1.0 * a; hi = dir === "long" ? p - 1.0 * a : p + 1.6 * a; }
  if (round) { lo = round(lo, "floor"); hi = round(hi, "ceil"); }
  const mid = (lo + hi) / 2;
  let stop = dir === "long" ? lo - kStop * a : hi + kStop * a;
  const recent = b.slice(-(style === "harian" ? 5 : 15));
  if (style !== "panjang" && recent.length) {
    const sl = dir === "long" ? Math.min(...recent.map((x) => x.l)) - 0.2 * a : Math.max(...recent.map((x) => x.h)) + 0.2 * a;
    if (dir === "long" ? sl < lo && sl > stop : sl > hi && sl < stop) stop = sl;
  }
  if (style === "panjang" && e200 != null && dir === "long" && e200 < lo && e200 - 0.5 * a > stop) stop = e200 - 0.5 * a;
  let t1 = mid + sgn * m1 * a, t2 = mid + sgn * m2 * a;
  const wall = (dir === "long" ? res : sup).find((x) => (dir === "long" ? x > hi + 0.5 * a && x < t1 : x < lo - 0.5 * a && x > t1));
  if (wall != null) { const r = Math.abs(wall - mid) / Math.abs(mid - stop); if (r >= 1) t1 = wall - sgn * 0.1 * a; }
  if (dir === "long" ? t2 <= t1 : t2 >= t1) t2 = t1 + sgn * 1.2 * a;
  if (round) {
    // pembulatan konservatif: stop menjauh dari masuk, target mendekat
    stop = round(stop, dir === "long" ? "floor" : "ceil"); t1 = round(t1, dir === "long" ? "floor" : "ceil"); t2 = round(t2, dir === "long" ? "floor" : "ceil");
    if (dir === "long" ? t2 <= t1 : t2 >= t1) t2 = round(t1 + sgn * 1.2 * a, dir === "long" ? "floor" : "ceil");
  }
  const risk = Math.abs(mid - stop) || 1e-9;
  const rr1 = Math.abs(t1 - mid) / risk, rr2 = Math.abs(t2 - mid) / risk;
  return {
    dir, ready, entryLo: lo, entryHi: hi, entryMid: mid, stop, t1, t2, rr1, rr2,
    riskPct: (risk / mid) * 100, gain1Pct: (Math.abs(t1 - mid) / mid) * 100, gain2Pct: (Math.abs(t2 - mid) / mid) * 100,
    quality: rr1 >= 1.8 ? "Bagus" : rr1 >= 1.2 ? "Cukup" : "Kurang", horizon: STYLE_INFO[style].horizon,
  };
}

const weighted = (f: Factor[], tilts: Tilt[], style: Style) => [...f, ...tilts].map((x) => ({ ...x, weight: x.weight * (W[style][x.key] ?? 1) }));

function scoreOf(f: Factor[], tilts: Tilt[], style: Style): number {
  const all = weighted(f, tilts, style);
  const sw = all.reduce((s, x) => s + x.weight, 0);
  return sw ? (all.reduce((s, x) => s + x.score * x.weight, 0) / sw) * 100 : 0;
}

function mixOf(f: Factor[], tilts: Tilt[], style: Style): MixPart[] {
  const all = weighted(f, tilts, style), tw = all.reduce((s, x) => s + x.weight, 0) || 1;
  const by = new Map<string, { w: number; sc: number }>();
  for (const x of all) { const g = x.group ?? "Lainnya"; const e = by.get(g) ?? { w: 0, sc: 0 }; e.w += x.weight; e.sc += x.score * x.weight; by.set(g, e); }
  return [...by].map(([group, e]) => ({ group, share: e.w / tw, score: e.w ? e.sc / e.w : 0 })).sort((a, b) => b.share - a.share);
}

/** Catatan teknikal khusus: kompresi volatilitas dan harga terlalu jauh dari rata-rata. Bukan bagian skor. */
function technicalNotes(b: Bar[], a: number, e20: number | null): Note[] {
  const out: Note[] = [];
  const p = b[b.length - 1].c;
  if (b.length >= 80) {
    const rng = b.map((x, i) => (i === 0 ? 0 : Math.max(x.h - x.l, Math.abs(x.h - b[i - 1].c), Math.abs(x.l - b[i - 1].c)) / x.c));
    const recent = mean(rng.slice(-8)), hist = rng.slice(-120, -8).sort((x, y) => x - y);
    if (hist.length > 40 && recent <= hist[Math.floor(hist.length * 0.15)]) out.push({ tone: "info", group: "Teknikal", text: "Volatilitas sedang mengerut (gerak harian paling sempit dalam beberapa bulan). Pergerakan besar biasanya menyusul, tetapi arahnya belum pasti: tunggu harga menembus rentang sebelum masuk." });
  }
  if (e20 != null && a > 0 && (p - e20) / a > 3) out.push({ tone: "warn", group: "Teknikal", text: `Harga sudah ${(((p - e20) / e20) * 100).toFixed(1)}% di atas rata-rata 20 hari (lebih dari 3 kali gerak harian). Rawan koreksi: lebih aman menunggu pullback daripada mengejar.` });
  if (e20 != null && a > 0 && (e20 - p) / a > 3) out.push({ tone: "info", group: "Teknikal", text: `Harga ${(((e20 - p) / e20) * 100).toFixed(1)}% di bawah rata-rata 20 hari. Penurunan sudah ekstrem; pantulan teknis mungkin, tetapi jangan menangkap pisau jatuh tanpa konfirmasi.` });
  return out;
}

export interface BuildOpts {
  canShort?: boolean; tilts?: Tilt[]; approx?: boolean; unit?: string;
  notes?: Note[]; vetoes?: Veto[]; round?: Rounder; liquidity?: number | null;
}

export function buildPlan(bars: Bar[], opts: BuildOpts = {}): Plan | null {
  const b = bars.filter((x) => Number.isFinite(x.c) && x.c > 0);
  if (b.length < 30) return null;
  const approx = !!opts.approx, tilts = opts.tilts ?? [];
  const p = b[b.length - 1].c, a = Math.max(atr(b, 14, approx), p * 0.002);
  const f = factorsOf(b, a, approx);
  const lv = levels(b, p, a);
  const e20 = ema(b.map((x) => x.c), 20), e50 = ema(b.map((x) => x.c), 50), e200 = ema(b.map((x) => x.c), 200);
  const r = rsi(b.map((x) => x.c));
  const scores: Record<Style, number> = { harian: scoreOf(f, tilts, "harian"), swing: scoreOf(f, tilts, "swing"), panjang: scoreOf(f, tilts, "panjang") };
  const score = scores.swing;
  const all = [...f, ...tilts];
  const agree = all.filter((x) => Math.abs(x.score) >= 0.15 && Math.sign(x.score) === Math.sign(score)).length / Math.max(1, all.filter((x) => Math.abs(x.score) >= 0.15).length);
  const limited = b.length < 120;
  let confidence: Plan["confidence"] = Math.abs(score) >= 35 && agree >= 0.75 ? "Tinggi" : Math.abs(score) >= 15 && agree >= 0.6 ? "Sedang" : "Rendah";
  if (b.length < 60) confidence = "Rendah";
  if ((opts.vetoes?.length ?? 0) > 0 && confidence === "Tinggi") confidence = "Sedang";
  const bias: Plan["bias"] = score >= 15 ? "Naik" : score <= -15 ? "Turun" : "Sideways";

  const plans = {} as Record<Style, Levels>;
  const scen = {} as Plan["scenarios"];
  let sig: Plan["signal"];
  const overheated = r != null && r > 78;
  const vetoFor = (st: Style) => (opts.vetoes ?? []).find((v) => v.styles.includes(st))?.text ?? null;
  const mkSignal = (s: number, st: Style = "swing"): Plan["signal"] => {
    const base = mkRaw(s);
    const veto = vetoFor(st);
    if (veto && (base.id === "beli" || base.id === "beli-kecil")) return { id: "tunggu", label: "Tunggu", why: `Teknikal condong naik, tetapi ada tanda bahaya yang menahan: ${veto}` };
    return base;
  };
  const mkRaw = (s: number): Plan["signal"] => {
    if (s >= 35) return overheated ? { id: "beli-kecil", label: "Beli kecil", why: "Tren kuat, tetapi harga sudah jenuh beli. Cicil kecil atau tunggu koreksi ke zona masuk." } : { id: "beli", label: "Beli", why: "Tren, momentum, dan struktur harga sama-sama mendukung kenaikan." };
    if (s >= 15) return { id: "beli-kecil", label: "Beli kecil", why: "Condong naik tetapi belum semua faktor sejalan. Masuk bertahap dengan ukuran kecil." };
    if (s > -15) return { id: "tunggu", label: "Tunggu", why: "Belum ada arah yang jelas. Lebih baik menunggu harga menyentuh zona pantau atau menembus level kunci." };
    if (s > -35 || !opts.canShort) return { id: "hindari", label: opts.canShort ? "Hindari beli" : "Hindari", why: "Tekanan turun masih dominan. Jangan beli sebelum ada tanda berbalik." };
    return { id: "jual", label: "Jual / short", why: "Tren turun kuat dengan momentum lemah. Hindari beli; pelaku berpengalaman bisa mencari peluang jual." };
  };
  sig = mkSignal(score, "swing");
  for (const st of STYLES) {
    const s = scores[st], sg = mkSignal(s, st);
    const short = !!opts.canShort && sg.id === "jual";
    const ready = sg.id === "beli" || sg.id === "beli-kecil" || short;
    const lvl = levelsFor(st, short ? "short" : "long", ready, p, a, lv.support, lv.resistance, b, e200, opts.round);
    plans[st] = lvl;
    const L = (x: number) => fmtP(x);
    const s1 = lv.resistance[0], d1 = lv.support[0];
    scen[st] = lvl.dir === "long"
      ? {
          base: ready ? `Masuk di ${L(lvl.entryLo)} sampai ${L(lvl.entryHi)}, stop ${L(lvl.stop)}. Ambil sebagian untung di ${L(lvl.t1)}, sisanya ke ${L(lvl.t2)}.` : `Belum waktunya masuk. Pantau zona ${L(lvl.entryLo)} sampai ${L(lvl.entryHi)}; bila harga turun ke sana dan bertahan, rencana ini aktif.`,
          bull: s1 != null ? `Jika harga bertahan di atas ${L(s1)}, hambatan terdekat terlewati dan peluang menuju ${L(lvl.t2)} terbuka.` : `Jika harga terus naik tanpa hambatan berarti, tahan sampai target ${L(lvl.t2)} dan geser stop ke atas.`,
          bear: `Jika harga turun di bawah ${L(lvl.stop)}, rencana batal. Keluar tanpa menunggu, jangan menambah posisi.`,
        }
      : {
          base: `Jual pada ${L(lvl.entryLo)} sampai ${L(lvl.entryHi)}, stop ${L(lvl.stop)}. Ambil untung di ${L(lvl.t1)} lalu ${L(lvl.t2)}.`,
          bull: `Jika harga naik di atas ${L(lvl.stop)}, rencana jual batal. Tutup posisi.`,
          bear: d1 != null ? `Jika harga jatuh di bawah ${L(d1)}, penurunan berlanjut menuju ${L(lvl.t2)}.` : `Jika tekanan turun berlanjut, target berikutnya ${L(lvl.t2)}.`,
        };
  }
  const top = [...f, ...tilts].sort((x, y) => Math.abs(y.score * y.weight) - Math.abs(x.score * x.weight)).slice(0, 2).map((x) => x.note.replace(/\.$/, ""));
  const headline = `${bias === "Naik" ? "Condong naik" : bias === "Turun" ? "Condong turun" : "Bergerak menyamping"} dengan keyakinan ${confidence.toLowerCase()}. ${top.join(". ")}.`;
  return {
    price: p, atr: a, atrPct: (a / p) * 100, bars: b.length, limited, approx,
    score: Math.round(score), bias, confidence, headline, signal: sig,
    notes: [...(opts.notes ?? []), ...technicalNotes(b, a, e20)],
    mix: { harian: mixOf(f, tilts, "harian"), swing: mixOf(f, tilts, "swing"), panjang: mixOf(f, tilts, "panjang") },
    liquidity: opts.liquidity ?? null,
    factors: [...f, ...tilts], support: lv.support, resistance: lv.resistance, rsi: r, ema20: e20, ema50: e50, ema200: e200, plans, scenarios: scen,
  };
}

/** Ukuran posisi dari modal dan batas risiko. lot = isi satu lot (saham IDX 100 lembar, kripto 1 unit atau pecahan). */
export function positionSize(modal: number, riskPct: number, entry: number, stop: number, lot = 1, fee = 0.002): { qty: number; cost: number; maxLoss: number; capped: boolean } | null {
  if (!(modal > 0 && riskPct > 0 && entry > 0 && stop > 0) || entry === stop) return null;
  const perUnit = Math.abs(entry - stop) + entry * fee;
  const byRisk = Math.floor((modal * (riskPct / 100)) / perUnit / lot) * lot;
  const byCash = Math.floor(modal / (entry * (1 + fee)) / lot) * lot;
  const qty = Math.max(0, Math.min(byRisk, byCash));
  return { qty, cost: qty * entry * (1 + fee), maxLoss: qty * perUnit, capped: byCash < byRisk };
}
