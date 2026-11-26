/** Indikator teknikal sederhana untuk Supercharts. Semua hasil sejajar dengan input (null = belum cukup data). */

export type Num = number | null;

export function sma(v: number[], n: number): Num[] {
  const out: Num[] = [];
  let sum = 0;
  v.forEach((x, i) => {
    sum += x;
    if (i >= n) sum -= v[i - n];
    out.push(i >= n - 1 ? sum / n : null);
  });
  return out;
}

export function ema(v: number[], n: number): Num[] {
  const k = 2 / (n + 1);
  const out: Num[] = [];
  let prev: number | null = null;
  v.forEach((x, i) => {
    if (i < n - 1) return out.push(null);
    if (prev == null) prev = v.slice(0, n).reduce((a, b) => a + b, 0) / n;
    else prev = x * k + prev * (1 - k);
    out.push(prev);
  });
  return out;
}

export function bollinger(v: number[], n = 20, mult = 2) {
  const mid = sma(v, n);
  const up: Num[] = [];
  const lo: Num[] = [];
  v.forEach((_, i) => {
    const m = mid[i];
    if (m == null) {
      up.push(null);
      lo.push(null);
      return;
    }
    let s = 0;
    for (let j = i - n + 1; j <= i; j++) s += (v[j] - m) ** 2;
    const sd = Math.sqrt(s / n);
    up.push(m + mult * sd);
    lo.push(m - mult * sd);
  });
  return { mid, up, lo };
}

/** VWAP yang direset tiap hari (WIB). */
export function vwap(bars: { time: number; high: number; low: number; close: number; volume: number }[], offsetSec: number): Num[] {
  let day = -1;
  let pv = 0;
  let vol = 0;
  return bars.map((b) => {
    const d = Math.floor((b.time + offsetSec) / 86400);
    if (d !== day) {
      day = d;
      pv = 0;
      vol = 0;
    }
    const tp = (b.high + b.low + b.close) / 3;
    const qty = b.volume / (tp || 1);
    pv += tp * qty;
    vol += qty;
    return vol ? pv / vol : null;
  });
}

export function rsi(v: number[], n = 14): Num[] {
  const out: Num[] = [null];
  let g = 0;
  let l = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1];
    const up = Math.max(d, 0);
    const dn = Math.max(-d, 0);
    if (i <= n) {
      g += up / n;
      l += dn / n;
      out.push(i === n ? 100 - 100 / (1 + g / (l || 1e-12)) : null);
    } else {
      g = (g * (n - 1) + up) / n;
      l = (l * (n - 1) + dn) / n;
      out.push(100 - 100 / (1 + g / (l || 1e-12)));
    }
  }
  return out;
}

export function macd(v: number[], fast = 12, slow = 26, sig = 9) {
  const f = ema(v, fast);
  const s = ema(v, slow);
  const line: Num[] = v.map((_, i) => (f[i] != null && s[i] != null ? f[i]! - s[i]! : null));
  const start = line.findIndex((x) => x != null);
  const sigRaw = start < 0 ? [] : ema(line.slice(start) as number[], sig);
  const signal: Num[] = line.map((_, i) => (i < start ? null : (sigRaw[i - start] ?? null)));
  const hist: Num[] = line.map((x, i) => (x != null && signal[i] != null ? x - signal[i]! : null));
  return { line, signal, hist };
}

export function heikinAshi<T extends { time: number; open: number; high: number; low: number; close: number }>(bars: T[]): T[] {
  const out: T[] = [];
  bars.forEach((b, i) => {
    const close = (b.open + b.high + b.low + b.close) / 4;
    const open = i === 0 ? (b.open + b.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({ ...b, open, close, high: Math.max(b.high, open, close), low: Math.min(b.low, open, close) });
  });
  return out;
}

/** Delta per bar → candle kumulatif (CVD). Bar tanpa data mengulang nilai terakhir. */
export function cumCandles(times: number[], delta: (number | null)[]) {
  let acc = 0;
  let any = false;
  const out: ({ time: number; open: number; high: number; low: number; close: number } | null)[] = [];
  times.forEach((time, i) => {
    const d = delta[i];
    if (d == null && !any) return out.push(null);
    any = true;
    const open = acc;
    acc += d ?? 0;
    out.push({ time, open, close: acc, high: Math.max(open, acc), low: Math.min(open, acc) });
  });
  return out;
}
