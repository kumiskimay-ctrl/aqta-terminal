/**
 * Faktor tambahan untuk mesin teknikal di luar indikator harga: kekuatan tren (ADX), konfirmasi volume,
 * volatilitas terjepit, divergensi RSI, dan posisi pasar derivatif (funding, open interest, trader besar).
 * Fungsi murni dan deterministik; semua masukan berasal dari data pasar nyata.
 */
export interface HLC { h: number; l: number; c: number }

/** ADX Wilder (0–100): kekuatan tren tanpa melihat arah. */
export function adx(k: HLC[], p = 14): number | null {
  if (k.length < p * 2 + 1) return null;
  let tr = 0, pdm = 0, ndm = 0;
  for (let i = 1; i <= p; i++) {
    const up = k[i].h - k[i - 1].h, dn = k[i - 1].l - k[i].l;
    tr += Math.max(k[i].h - k[i].l, Math.abs(k[i].h - k[i - 1].c), Math.abs(k[i].l - k[i - 1].c));
    pdm += up > dn && up > 0 ? up : 0;
    ndm += dn > up && dn > 0 ? dn : 0;
  }
  const dxs: number[] = [];
  const dx = () => {
    const pdi = tr ? (100 * pdm) / tr : 0, ndi = tr ? (100 * ndm) / tr : 0;
    return pdi + ndi ? (100 * Math.abs(pdi - ndi)) / (pdi + ndi) : 0;
  };
  dxs.push(dx());
  for (let i = p + 1; i < k.length; i++) {
    const up = k[i].h - k[i - 1].h, dn = k[i - 1].l - k[i].l;
    const t = Math.max(k[i].h - k[i].l, Math.abs(k[i].h - k[i - 1].c), Math.abs(k[i].l - k[i - 1].c));
    tr = tr - tr / p + t;
    pdm = pdm - pdm / p + (up > dn && up > 0 ? up : 0);
    ndm = ndm - ndm / p + (dn > up && dn > 0 ? dn : 0);
    dxs.push(dx());
  }
  if (dxs.length < p) return null;
  let a = dxs.slice(0, p).reduce((s, x) => s + x, 0) / p;
  for (let i = p; i < dxs.length; i++) a = (a * (p - 1) + dxs[i]) / p;
  return a;
}

/** Volume candle terakhir dibanding rata-rata n candle sebelumnya (1 = normal). */
export function relVolume(v: number[], n = 20): number | null {
  if (v.length < n + 1) return null;
  const avg = v.slice(-n - 1, -1).reduce((s, x) => s + x, 0) / n;
  return avg > 0 ? v[v.length - 1] / avg : null;
}

/** Lebar Bollinger (20, 2σ) kini dan persentilnya terhadap 120 candle terakhir; persentil rendah = volatilitas terjepit. */
export function squeeze(c: number[], p = 20, look = 120): { width: number; pct: number } | null {
  if (c.length < p + 30) return null;
  const widths: number[] = [];
  for (let i = Math.max(p, c.length - look); i <= c.length; i++) {
    const w = c.slice(i - p, i);
    const m = w.reduce((s, x) => s + x, 0) / p;
    const sd = Math.sqrt(w.reduce((s, x) => s + (x - m) ** 2, 0) / p);
    widths.push(m ? (4 * sd) / m : 0);
  }
  const cur = widths[widths.length - 1];
  return { width: cur, pct: widths.filter((x) => x <= cur).length / widths.length };
}

/** Divergensi RSI pada dua swing terakhir. +1 bullish (harga lower low, RSI higher low), −1 bearish. */
export function rsiDivergence(
  highs: { i: number; p: number }[], lows: { i: number; p: number }[], rsi: number[], n: number,
): { dir: 1 | -1; text: string } | null {
  const recent = (i: number) => n - i <= 25;
  if (lows.length >= 2) {
    const a = lows[lows.length - 2], b = lows[lows.length - 1];
    if (recent(b.i) && b.p < a.p && rsi[b.i] > rsi[a.i] + 3) return { dir: 1, text: "Divergensi bullish: harga lower low tetapi RSI higher low" };
  }
  if (highs.length >= 2) {
    const a = highs[highs.length - 2], b = highs[highs.length - 1];
    if (recent(b.i) && b.p > a.p && rsi[b.i] < rsi[a.i] - 3) return { dir: -1, text: "Divergensi bearish: harga higher high tetapi RSI lower high" };
  }
  return null;
}

export interface ExtraFactor { name: string; vote: number; text: string }
export interface DerivInput {
  fundingPct: number | null;
  /** perubahan open interest 24 jam (%) */
  oiChange24hPct: number | null;
  /** perubahan harga 24 jam (%) */
  priceChange24hPct: number | null;
  /** rasio posisi long/short trader teratas (>1 = lebih banyak long) */
  topLsRatio: number | null;
}

/** Suara setiap faktor derivatif (−1..+1; positif = mendukung LONG). Hanya faktor yang datanya ada. */
export function derivFactors(d: DerivInput): ExtraFactor[] {
  const out: ExtraFactor[] = [];
  if (d.fundingPct != null) {
    const f = d.fundingPct;
    const v = f > 0.05 ? -1 : f > 0.025 ? -0.5 : f < -0.05 ? 1 : f < -0.025 ? 0.5 : 0;
    out.push({ name: "Funding", vote: v, text: v === 0 ? `Funding ${f.toFixed(4)}%: wajar, tidak ada kepadatan posisi.` : v < 0 ? `Funding ${f.toFixed(4)}%: posisi long padat, rawan dilikuidasi.` : `Funding ${f.toFixed(4)}%: posisi short padat, rawan short squeeze.` });
  }
  if (d.oiChange24hPct != null && d.priceChange24hPct != null) {
    const o = d.oiChange24hPct, p = d.priceChange24hPct;
    if (Math.abs(o) >= 3 && Math.abs(p) >= 1) {
      const up = p > 0, oiUp = o > 0;
      const v = up && oiUp ? 0.75 : up && !oiUp ? -0.25 : !up && oiUp ? -0.75 : 0.25;
      const t = up && oiUp ? "harga naik dengan open interest naik: uang baru masuk mendukung kenaikan" : up ? "harga naik tetapi open interest turun: kenaikan didorong penutupan posisi short, kurang tahan lama" : oiUp ? "harga turun dengan open interest naik: posisi short baru menekan harga" : "harga turun dengan open interest turun: posisi dilepas, tekanan jual mulai habis";
      out.push({ name: "Open interest", vote: v, text: `OI ${o > 0 ? "+" : ""}${o.toFixed(1)}% dan harga ${p > 0 ? "+" : ""}${p.toFixed(1)}% dalam 24 jam: ${t}.` });
    } else out.push({ name: "Open interest", vote: 0, text: "Open interest dan harga 24 jam relatif datar: tidak ada sinyal tambahan." });
  }
  if (d.topLsRatio != null && Number.isFinite(d.topLsRatio)) {
    const r = d.topLsRatio;
    const v = r >= 1.3 ? 0.5 : r <= 0.77 ? -0.5 : 0;
    out.push({ name: "Trader besar", vote: v, text: v === 0 ? `Rasio long/short trader teratas ${r.toFixed(2)}: seimbang.` : v > 0 ? `Rasio long/short trader teratas ${r.toFixed(2)}: pemain besar cenderung long.` : `Rasio long/short trader teratas ${r.toFixed(2)}: pemain besar cenderung short.` });
  }
  return out;
}

/** Total kontribusi derivatif ke skor akhir (skala −1..+1 seperti skor teknikal), dibatasi ±0,15 agar tidak mengalahkan struktur harga. */
export const derivScore = (f: ExtraFactor[]) => Math.max(-0.15, Math.min(0.15, f.reduce((s, x) => s + x.vote, 0) * 0.05));
