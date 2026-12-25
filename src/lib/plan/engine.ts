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
  harian: { label: "Harian", horizon: "1 sampai 3 hari", desc: "Cepat masuk dan keluar. Membaca rata-rata cepat (EMA5/10), momentum 3 hari, dan RSI 7. Stop ketat, target dekat." },
  swing: { label: "Swing", horizon: "1 sampai 4 minggu", desc: "Mengikuti satu gelombang naik atau turun. Membaca EMA20/50/200, momentum 20 hari, dan rentang 20 hari." },
  panjang: { label: "Jangka panjang", horizon: "3 sampai 12 bulan", desc: "Mengumpulkan bertahap. Membaca EMA50/200, momentum 3 sampai 12 bulan, RSI mingguan, dan rentang 250 hari; fundamental paling berbobot. Stop longgar, target jauh." },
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
/** Pandangan lengkap untuk satu gaya: tiap gaya punya faktor teknikal, skor, sinyal, dan keyakinan sendiri. */
export interface StyleView {
  score: number; bias: "Naik" | "Turun" | "Sideways"; confidence: "Rendah" | "Sedang" | "Tinggi";
  headline: string; signal: { id: SignalId; label: string; why: string };
  factors: Factor[];
}
export interface Plan {
  price: number; atr: number; atrPct: number; bars: number; limited: boolean; approx: boolean;
  score: number; bias: "Naik" | "Turun" | "Sideways"; confidence: "Rendah" | "Sedang" | "Tinggi";
  headline: string;
  signal: { id: SignalId; label: string; why: string };
  factors: Factor[];
  /** Pandangan per gaya (harian, swing, jangka panjang). Kolom di atas (score, bias, signal, dst) adalah milik swing. */
  byStyle: Record<Style, StyleView>;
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
export function levels(b: Bar[], price: number, a: number, w = 3, span = 180): { support: number[]; resistance: number[] } {
  const from = Math.max(w, b.length - span);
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
  harian: { tren: 0.7, momentum: 1.5, struktur: 1.2, volume: 1.4, jenuh: 1.2, arus: 1.6, asing: 1, pemegang: 0.4, relatif: 0.8, valuasi: 0.2, growth: 0.2, kualitas: 0.3, risiko: 0.6, pemilik: 0.3, funding: 1.4, oi: 1.2, taker: 1.4, sentimen: 0.8, relbtc: 0.8, pasar: 1, dividen: 0.1, ukuran: 0.1, dilusi: 0.2, rel1y: 0.2 },
  swing: { tren: 1, momentum: 1, struktur: 1, volume: 1, jenuh: 1, arus: 1, asing: 1, pemegang: 1, relatif: 1, valuasi: 0.8, growth: 0.9, kualitas: 0.8, risiko: 0.8, pemilik: 0.8, funding: 1, oi: 1, taker: 1, sentimen: 1, relbtc: 1, pasar: 1, dividen: 0.5, ukuran: 0.4, dilusi: 0.6, rel1y: 0.6 },
  panjang: { tren: 1.6, momentum: 0.6, struktur: 0.8, volume: 0.6, jenuh: 0.6, arus: 0.6, asing: 0.8, pemegang: 1.2, relatif: 0.8, valuasi: 2, growth: 2.4, kualitas: 2.2, risiko: 1, pemilik: 1.4, funding: 0.3, oi: 0.3, taker: 0.2, sentimen: 1.2, relbtc: 1, pasar: 1, dividen: 1.2, ukuran: 1.8, dilusi: 1.6, rel1y: 1.4 },
};
const CFG: Record<Style, { kStop: number; m1: number; m2: number }> = {
  harian: { kStop: 0.5, m1: 1.3, m2: 2.2 },
  swing: { kStop: 1.0, m1: 2.0, m2: 3.5 },
  panjang: { kStop: 2.5, m1: 5, m2: 9 },
};

function techSwing(b: Bar[], a: number, approx: boolean): Factor[] {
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

const grp = (f: Factor[]): Factor[] => f.map((x) => ({ ...x, group: "Teknikal" }));
const rng = (b: Bar[], n: number) => ({ hi: Math.max(...b.slice(-n).map((x) => x.h)), lo: Math.min(...b.slice(-n).map((x) => x.l)) });

/** Teknikal untuk gaya harian (1 sampai 3 hari): rata-rata cepat, momentum 3 hari, RSI(7), rentang 8 hari. */
function techShort(b: Bar[], a: number, approx: boolean): Factor[] {
  const c = b.map((x) => x.c), p = c[c.length - 1], n = c.length;
  const out: Factor[] = [];
  const e5 = ema(c, 5), e10 = ema(c, 10), e20 = ema(c, 20);
  const parts: number[] = [], notes: string[] = [];
  for (const [e, name] of [[e5, "EMA5"], [e10, "EMA10"], [e20, "EMA20"]] as const) if (e != null) { parts.push(p > e ? 1 : -1); notes.push(`${p > e ? "di atas" : "di bawah"} ${name}`); }
  if (e5 != null && e10 != null) { parts.push(e5 > e10 ? 1 : -1); notes.push(e5 > e10 ? "EMA5 di atas EMA10" : "EMA5 di bawah EMA10"); }
  if (parts.length) out.push({ key: "tren", label: "Tren jangka pendek", score: mean(parts), weight: 3, note: `Harga ${notes.join(", ")}.` });
  if (n > 8) {
    const roc = (p / c[n - 4] - 1) * 100, atrPct = (a / p) * 100, r = rsi(c, 7);
    const m = 0.65 * Math.tanh(roc / Math.max(atrPct * 1.5, 0.5)) + 0.35 * (r == null ? 0 : clamp((r - 50) / 25));
    out.push({ key: "momentum", label: "Momentum 3 hari", score: clamp(m), weight: 2, note: `Harga ${roc >= 0 ? "naik" : "turun"} ${Math.abs(roc).toFixed(1)}% dalam 3 hari${r == null ? "" : `, RSI(7) ${r.toFixed(0)}`}.` });
    if (r != null) {
      const sc = r > 85 ? -clamp((r - 85) / 10) : r < 15 ? clamp((15 - r) / 10) : 0;
      out.push({ key: "jenuh", label: "Jenuh beli atau jual (cepat)", score: sc, weight: 1, note: r > 85 ? "Naik terlalu cepat dalam beberapa hari: rawan pantulan turun, jangan mengejar." : r < 15 ? "Turun terlalu cepat: peluang pantulan jangka pendek." : "Belum jenuh dalam hitungan hari." });
    }
  }
  if (n >= 12) {
    const { hi, lo } = rng(b, 8), loc = hi > lo ? clamp(((p - lo) / (hi - lo)) * 2 - 1) : 0;
    const prev = b.slice(-11, -1), brk = p > Math.max(...prev.map((x) => x.h)) ? 1 : p < Math.min(...prev.map((x) => x.l)) ? -1 : 0;
    out.push({ key: "struktur", label: "Posisi di rentang 8 hari", score: clamp(0.6 * loc + 0.4 * brk), weight: 1.5, note: brk > 0 ? "Menembus puncak 10 hari." : brk < 0 ? "Menembus bawah 10 hari." : loc > 0.4 ? "Dekat puncak rentang 8 hari." : loc < -0.4 ? "Dekat dasar rentang 8 hari." : "Di tengah rentang 8 hari." });
  }
  if (!approx && n >= 25) {
    const v3 = mean(b.slice(-3).map((x) => x.v)), v20 = mean(b.slice(-20).map((x) => x.v)), ret = p / c[n - 4] - 1;
    if (v20 > 0 && v3 > 0) out.push({ key: "volume", label: "Volume 3 hari", score: clamp(Math.tanh(Math.log(v3 / v20) * 2) * Math.sign(ret)), weight: 1, note: `Volume 3 hari ${v3 >= v20 ? "lebih besar" : "lebih kecil"} ${Math.abs((v3 / v20 - 1) * 100).toFixed(0)}% dari rata-rata 20 hari, ${ret >= 0 ? "saat harga naik" : "saat harga turun"}.` });
  }
  return grp(out);
}

/** Teknikal untuk jangka panjang (3 sampai 12 bulan): EMA50/200 dan arah EMA200, momentum 90 sampai 250 hari, RSI mingguan, rentang 250 hari. */
function techLong(b: Bar[], a: number, approx: boolean): Factor[] {
  const c = b.map((x) => x.c), p = c[c.length - 1], n = c.length;
  const out: Factor[] = [];
  const e50 = ema(c, 50), e100 = ema(c, 100), e200 = ema(c, 200);
  const parts: number[] = [], notes: string[] = [];
  for (const [e, name] of [[e50, "EMA50"], [e100, "EMA100"], [e200, "EMA200"]] as const) if (e != null) { parts.push(p > e ? 1 : -1); notes.push(`${p > e ? "di atas" : "di bawah"} ${name}`); }
  const slow = e200 ?? e100;
  if (e50 != null && slow != null) { parts.push(e50 > slow ? 1 : -1); notes.push(e50 > slow ? `EMA50 di atas ${e200 != null ? "EMA200" : "EMA100"}` : `EMA50 di bawah ${e200 != null ? "EMA200" : "EMA100"}`); }
  if (e200 != null && n >= 225) { const before = ema(c.slice(0, n - 20), 200); if (before != null) { parts.push(e200 > before ? 1 : -1); notes.push(e200 > before ? "EMA200 menanjak" : "EMA200 menurun"); } }
  if (parts.length) out.push({ key: "tren", label: "Tren jangka panjang", score: mean(parts), weight: 3, note: `Harga ${notes.join(", ")}.` });
  const hs = [90, 180, 250].filter((h) => n > h + 1);
  if (hs.length) {
    const atrPct = (a / p) * 100;
    const rocs = hs.map((h) => (p / c[n - 1 - h] - 1) * 100);
    const m = mean(hs.map((h, i) => Math.tanh(rocs[i] / Math.max(atrPct * Math.sqrt(h) * 1.2, 5))));
    out.push({ key: "momentum", label: "Momentum berbulan-bulan", score: clamp(m), weight: 2, note: `Harga ${hs.map((h, i) => `${rocs[i] >= 0 ? "naik" : "turun"} ${Math.abs(rocs[i]).toFixed(0)}% dalam ${h} hari`).join(", ")}.` });
  }
  const wc = c.filter((_, i) => (n - 1 - i) % 5 === 0), wr = wc.length >= 16 ? rsi(wc, 14) : null;
  if (wr != null) {
    const sc = wr > 75 ? -clamp((wr - 75) / 15) : wr < 30 ? clamp((30 - wr) / 15) : 0;
    out.push({ key: "jenuh", label: "Jenuh beli atau jual (mingguan)", score: sc, weight: 1, note: wr > 75 ? `RSI mingguan ${wr.toFixed(0)}: sudah panas untuk hitungan bulan, rawan koreksi besar.` : wr < 30 ? `RSI mingguan ${wr.toFixed(0)}: sudah sangat tertekan, peluang pemulihan bertahap bila tren membaik.` : `RSI mingguan ${wr.toFixed(0)}: belum ekstrem.` });
  }
  if (n >= 60) {
    const L = Math.min(n, 250), { hi, lo } = rng(b, L), loc = hi > lo ? clamp(((p - lo) / (hi - lo)) * 2 - 1) : 0;
    const prev = b.slice(-L, -1), brk = p > Math.max(...prev.map((x) => x.h)) ? 1 : p < Math.min(...prev.map((x) => x.l)) ? -1 : 0;
    const dd = (p / hi - 1) * 100;
    out.push({ key: "struktur", label: `Posisi di rentang ${L} hari`, score: clamp(0.6 * loc + 0.4 * brk), weight: 1.5, note: brk > 0 ? `Menembus puncak ${L} hari: tren besar menguat.` : brk < 0 ? `Menembus dasar ${L} hari: tren besar melemah.` : `${dd <= -0.5 ? `Sekitar ${Math.abs(dd).toFixed(0)}% di bawah puncak ${L} hari. ` : ""}${loc > 0.4 ? "Di bagian atas rentang." : loc < -0.4 ? "Di bagian bawah rentang." : "Di tengah rentang."}` });
  }
  if (!approx && n >= 70) {
    const v20 = mean(b.slice(-20).map((x) => x.v)), v60 = mean(b.slice(-60).map((x) => x.v)), ret = p / c[n - 21] - 1;
    if (v60 > 0 && v20 > 0) out.push({ key: "volume", label: "Minat pasar (volume 20 vs 60 hari)", score: clamp(Math.tanh(Math.log(v20 / v60) * 2) * Math.sign(ret)), weight: 1, note: `Volume 20 hari ${v20 >= v60 ? "lebih besar" : "lebih kecil"} ${Math.abs((v20 / v60 - 1) * 100).toFixed(0)}% dari rata-rata 60 hari, ${ret >= 0 ? "saat harga naik" : "saat harga turun"}.` });
  }
  return grp(out);
}

function factorsOf(b: Bar[], a: number, approx: boolean, style: Style): Factor[] {
  return style === "harian" ? techShort(b, a, approx) : style === "panjang" ? techLong(b, a, approx) : techSwing(b, a, approx);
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
  // target jangka panjang tidak dijepit ke resistance terdekat (horizon berbulan-bulan, resistance lama sering terlewati); untuk gaya pendek tetap dipakai
  const wall = style === "panjang" ? undefined : (dir === "long" ? res : sup).find((x) => (dir === "long" ? x > hi + 0.5 * a && x < t1 : x < lo - 0.5 * a && x > t1));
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
  const closes = b.map((x) => x.c);
  const p = closes[closes.length - 1], a = Math.max(atr(b, 14, approx), p * 0.002);
  const fBy = { harian: factorsOf(b, a, approx, "harian"), swing: factorsOf(b, a, approx, "swing"), panjang: factorsOf(b, a, approx, "panjang") } as Record<Style, Factor[]>;
  // support dan resistance dengan jendela sesuai gaya: dekat untuk harian, bulanan untuk swing, berbulan-bulan untuk jangka panjang
  const lvBy = { harian: levels(b, p, a, 2, 40), swing: levels(b, p, a), panjang: levels(b, p, a, 7, 400) } as Record<Style, ReturnType<typeof levels>>;
  const e20 = ema(closes, 20), e50 = ema(closes, 50), e200 = ema(closes, 200);
  const r = rsi(closes);
  const weeklyRsi = (() => { const wc = closes.filter((_, i) => (closes.length - 1 - i) % 5 === 0); return wc.length >= 16 ? rsi(wc, 14) : null; })();
  const hot: Record<Style, boolean> = { harian: (rsi(closes, 7) ?? 0) > 85, swing: (r ?? 0) > 78, panjang: (weeklyRsi ?? r ?? 0) > 75 };
  const limited = b.length < 120;
  const scores = { harian: scoreOf(fBy.harian, tilts, "harian"), swing: scoreOf(fBy.swing, tilts, "swing"), panjang: scoreOf(fBy.panjang, tilts, "panjang") } as Record<Style, number>;
  const vetoFor = (st: Style) => (opts.vetoes ?? []).find((v) => v.styles.includes(st))?.text ?? null;

  const confOf = (st: Style): Plan["confidence"] => {
    const sc = scores[st], strong = [...fBy[st], ...tilts].filter((x) => Math.abs(x.score) >= 0.15);
    const agree = strong.filter((x) => Math.sign(x.score) === Math.sign(sc)).length / Math.max(1, strong.length);
    let c: Plan["confidence"] = Math.abs(sc) >= 35 && agree >= 0.75 ? "Tinggi" : Math.abs(sc) >= 15 && agree >= 0.6 ? "Sedang" : "Rendah";
    if (b.length < 60) c = "Rendah";
    if (st === "panjang" && b.length < 200 && c === "Tinggi") c = "Sedang"; // tanpa EMA200 dan riwayat setahun, jangka panjang tidak boleh terlalu yakin
    if (vetoFor(st) && c === "Tinggi") c = "Sedang";
    return c;
  };
  const TXT: Record<Style, Record<"beli" | "kecil" | "panas" | "tunggu" | "hindari" | "jual", string>> = {
    harian: { beli: "Tren pendek, momentum 3 hari, dan struktur harga sejalan naik. Masuk di zona dan patuhi stop ketat.", kecil: "Condong naik dalam beberapa hari ke depan, tetapi belum semua faktor sejalan. Ukuran kecil, stop ketat.", panas: "Naik cepat dan sudah jenuh beli dalam hitungan hari. Tunggu pullback ke zona masuk, jangan mengejar.", tunggu: "Belum ada arah jelas untuk 1 sampai 3 hari ke depan. Tunggu harga menyentuh zona pantau atau menembus level kunci.", hindari: "Tekanan turun jangka pendek masih dominan. Jangan beli sebelum ada tanda berbalik.", jual: "Tren pendek turun kuat dengan momentum lemah. Hindari beli; pelaku berpengalaman bisa mencari peluang jual." },
    swing: { beli: "Tren, momentum, dan struktur harga sama-sama mendukung kenaikan.", kecil: "Condong naik tetapi belum semua faktor sejalan. Masuk bertahap dengan ukuran kecil.", panas: "Tren kuat, tetapi harga sudah jenuh beli. Cicil kecil atau tunggu koreksi ke zona masuk.", tunggu: "Belum ada arah yang jelas. Lebih baik menunggu harga menyentuh zona pantau atau menembus level kunci.", hindari: "Tekanan turun masih dominan. Jangan beli sebelum ada tanda berbalik.", jual: "Tren turun kuat dengan momentum lemah. Hindari beli; pelaku berpengalaman bisa mencari peluang jual." },
    panjang: { beli: "Tren besar dan fundamental sama-sama mendukung. Kumpulkan bertahap (cicil), jangan sekaligus, dan tinjau tiap laporan keuangan.", kecil: "Gambaran jangka panjang condong baik tetapi belum semua faktor sejalan. Cicil kecil-kecil dan evaluasi tiap laporan keuangan.", panas: "Tren besar kuat, tetapi harga sudah panas dalam hitungan mingguan. Cicil sangat kecil atau tunggu koreksi sebelum menambah.", tunggu: "Belum ada alasan cukup kuat untuk menahan berbulan-bulan. Tunggu tren besar membaik atau laporan keuangan berikutnya.", hindari: "Tren besar atau fundamental masih melemah. Jangan menampung dulu; pantau level untuk melihat tanda pembalikan.", jual: "Tren besar turun kuat. Hindari menampung; pelaku berpengalaman bisa mencari peluang jual." },
  };
  const mkRaw = (sc: number, st: Style): Plan["signal"] => {
    const t = TXT[st];
    if (sc >= 35) return hot[st] ? { id: "beli-kecil", label: "Beli kecil", why: t.panas } : { id: "beli", label: "Beli", why: t.beli };
    if (sc >= 15) return { id: "beli-kecil", label: "Beli kecil", why: t.kecil };
    if (sc > -15) return { id: "tunggu", label: "Tunggu", why: t.tunggu };
    if (sc > -35 || !opts.canShort) return { id: "hindari", label: opts.canShort ? "Hindari beli" : "Hindari", why: t.hindari };
    return { id: "jual", label: "Jual / short", why: t.jual };
  };
  const mkSignal = (sc: number, st: Style): Plan["signal"] => {
    const base = mkRaw(sc, st), veto = vetoFor(st);
    if (veto && (base.id === "beli" || base.id === "beli-kecil")) return { id: "tunggu", label: "Tunggu", why: `Teknikal condong naik, tetapi ada tanda bahaya yang menahan: ${veto}` };
    return base;
  };

  const plans = {} as Record<Style, Levels>;
  const scen = {} as Plan["scenarios"];
  const byStyle = {} as Record<Style, StyleView>;
  for (const st of STYLES) {
    const sc = scores[st], lv = lvBy[st];
    let sg = mkSignal(sc, st);
    let short = !!opts.canShort && sg.id === "jual";
    let ready = sg.id === "beli" || sg.id === "beli-kecil" || short;
    let lvl = levelsFor(st, short ? "short" : "long", ready, p, a, lv.support, lv.resistance, b, e200, opts.round);
    // sinyal masuk hanya bila untung banding rugi sepadan untuk gaya ini
    if (ready && lvl.rr1 < 1.2) {
      sg = { id: "tunggu", label: "Tunggu", why: `Arah ${short ? "condong turun" : "condong naik"}, tetapi untung banding rugi hanya 1 : ${lvl.rr1.toFixed(1)} untuk gaya ${STYLE_INFO[st].label.toLowerCase()}: belum sepadan. Tunggu harga lebih dekat ke level kunci.` };
      short = false; ready = false;
      lvl = levelsFor(st, "long", false, p, a, lv.support, lv.resistance, b, e200, opts.round);
    }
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
    const bias: StyleView["bias"] = sc >= 15 ? "Naik" : sc <= -15 ? "Turun" : "Sideways";
    const confidence = confOf(st);
    const top = weighted(fBy[st], tilts, st).sort((x, y) => Math.abs(y.score * y.weight) - Math.abs(x.score * x.weight)).slice(0, 2).map((x) => x.note.replace(/\.$/, ""));
    byStyle[st] = {
      score: Math.round(sc), bias, confidence, signal: sg, factors: [...fBy[st], ...tilts],
      headline: `${bias === "Naik" ? "Condong naik" : bias === "Turun" ? "Condong turun" : "Bergerak menyamping"} untuk ${STYLE_INFO[st].horizon}, keyakinan ${confidence.toLowerCase()}. ${top.join(". ")}.`,
    };
  }
  const sw = byStyle.swing;
  return {
    price: p, atr: a, atrPct: (a / p) * 100, bars: b.length, limited, approx,
    score: sw.score, bias: sw.bias, confidence: sw.confidence, headline: sw.headline, signal: sw.signal, byStyle,
    notes: [...(opts.notes ?? []), ...technicalNotes(b, a, e20)],
    mix: { harian: mixOf(fBy.harian, tilts, "harian"), swing: mixOf(fBy.swing, tilts, "swing"), panjang: mixOf(fBy.panjang, tilts, "panjang") },
    liquidity: opts.liquidity ?? null,
    factors: [...fBy.swing, ...tilts], support: lvBy.swing.support, resistance: lvBy.swing.resistance, rsi: r, ema20: e20, ema50: e50, ema200: e200, plans, scenarios: scen,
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
