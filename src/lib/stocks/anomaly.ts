/**
 * Deteksi anomali laporan keuangan kuartalan (pelengkap Beneish/Altman yang butuh dua tahun penuh).
 * Murni dan deterministik. Anomali = pola yang layak ditelusuri, bukan bukti manipulasi.
 */
import type { LineId, QRow } from "./quarterly";

export type ALevel = "warn" | "bad";
export interface Anomaly { id: string; name: string; level: ALevel; text: string; plain: string }
export interface AnomalyResult { limited: boolean; quarters: number; checked: number; skipped: string[]; items: Anomaly[]; verdict: "Bersih" | "Perlu dicermati" | "Banyak tanda" | "Data kurang" }

const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** Skor robust (median dan MAD): tahan terhadap satu-dua pencilan di riwayat. */
export function robustZ(history: number[], x: number): number | null {
  if (history.length < 4) return null;
  const m = median(history);
  const mad = median(history.map((h) => Math.abs(h - m)));
  if (mad === 0) return null;
  return (0.6745 * (x - m)) / mad;
}
const pct = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(0)}%`;

export function detectAnomalies(rowsIn: QRow[]): AnomalyResult {
  const rows = [...rowsIn].sort((a, b) => a.date.localeCompare(b.date));
  const n = rows.length;
  const items: Anomaly[] = [];
  const skipped: string[] = [];
  let checked = 0;
  const col = (k: LineId) => rows.map((r) => (num(r.v[k]) ? (r.v[k] as number) : null));
  const yoy = (k: LineId) => { const c = col(k); return c.map((x, i) => (i >= 4 && num(x) && num(c[i - 4]) && c[i - 4]! > 0 ? x / c[i - 4]! - 1 : null)); };
  const ttm = (k: LineId, end: number) => { const c = col(k).slice(end - 3, end + 1); return end >= 3 && c.every(num) ? (c as number[]).reduce((s, x) => s + x, 0) : null; };
  const add = (a: Anomaly) => items.push(a);
  const last = n - 1;

  // 1. Lonjakan pertumbuhan tahunan dibanding riwayatnya sendiri
  for (const [k, label] of [["rev", "pendapatan"], ["gp", "laba kotor"], ["ni", "laba bersih"]] as [LineId, string][]) {
    const g = yoy(k);
    const cur = g[last];
    const hist = g.slice(0, last).filter(num) as number[];
    const z = num(cur) ? robustZ(hist, cur) : null;
    if (z == null) {
      // Riwayat terlalu pendek untuk uji statistik: pakai batas tetap pada pertumbuhan tahunan, atau perubahan kuartal bila tahunan tidak ada.
      const c = col(k);
      const qoq = num(c[last]) && num(c[last - 1]) && (c[last - 1] as number) > 0 ? (c[last] as number) / (c[last - 1] as number) - 1 : null;
      const x = num(cur) ? cur : qoq;
      if (x == null) { skipped.push(`Lonjakan ${label}`); continue; }
      checked++;
      if (x >= (num(cur) ? 3 : 2) || x <= -0.5) add({ id: `jump-${k}`, name: `Lonjakan ${label}`, level: "warn", text: `${num(cur) ? "Pertumbuhan tahunan" : "Perubahan dari kuartal sebelumnya"} ${label} ${pct(x)}. Riwayat terlalu pendek untuk uji statistik, jadi dipakai batas tetap.`, plain: `Perubahan ${label} kali ini sangat besar. Cari tahu penyebabnya (akuisisi, penjualan aset, kejadian satu kali) sebelum menganggapnya tren.` });
      continue;
    }
    if (!num(cur)) { skipped.push(`Lonjakan ${label}`); continue; }
    checked++;
    if (Math.abs(z) >= 3.5) add({ id: `jump-${k}`, name: `Lonjakan ${label}`, level: "warn", text: `Pertumbuhan tahunan ${label} ${pct(cur)}, jauh di luar kebiasaannya (skor ${z.toFixed(1)}).`, plain: `Perubahan ${label} kali ini tidak biasa dibanding riwayat perusahaan sendiri. Cari tahu penyebabnya: akuisisi, kontrak besar, atau pencatatan sekali jalan.` });
  }

  // 2. Margin kotor menyimpang
  { const rev = col("rev"), gp = col("gp");
    const gm = rev.map((r, i) => (num(r) && r > 0 && num(gp[i]) ? (gp[i] as number) / r : null));
    const cur = gm[last]; const hist = gm.slice(0, last).filter(num) as number[];
    const z = num(cur) ? robustZ(hist, cur) : null;
    if (z == null && num(cur) && hist.length >= 2) {
      checked++;
      const med = median(hist), dm = cur - med;
      if (Math.abs(dm) >= 0.1) add({ id: "gm", name: "Margin kotor menyimpang", level: "warn", text: `Margin kotor ${(cur * 100).toFixed(1)}% vs median ${(med * 100).toFixed(1)}% (selisih ${(dm * 100).toFixed(1)} poin; riwayat pendek, dipakai batas tetap 10 poin).`, plain: "Margin berubah jauh dari biasanya. Bisa karena perubahan harga atau biaya, bisa juga karena perubahan cara pencatatan. Cek penyebabnya." });
    } else if (z == null || !num(cur)) skipped.push("Margin kotor menyimpang");
    else { checked++; if (Math.abs(z) >= 3.5) add({ id: "gm", name: "Margin kotor menyimpang", level: "warn", text: `Margin kotor ${(cur * 100).toFixed(1)}% vs median ${(median(hist) * 100).toFixed(1)}% (skor ${z.toFixed(1)}).`, plain: "Margin berubah jauh dari biasanya. Bisa perubahan harga atau bauran produk, bisa juga biaya yang belum dicatat." }); } }

  // 3. Laba naik tapi kas operasi turun (TTM)
  { const lag = Math.max(1, Math.min(4, last - 3)); const ni1 = ttm("ni", last), ni0 = ttm("ni", last - lag), c1 = ttm("cfo", last), c0 = ttm("cfo", last - lag);
    if (![ni1, ni0, c1, c0].every(num)) skipped.push("Laba naik, kas turun");
    else { checked++; const dn = (ni1! - ni0!) / Math.abs(ni0! || 1), dc = (c1! - c0!) / Math.abs(c0! || 1);
      if (ni0! > 0 && dn > 0.1 && dc < -0.1) add({ id: "div", name: "Laba naik, kas operasi turun", level: "bad", text: `Laba 4 kuartal ${pct(dn)} tetapi arus kas operasi ${pct(dc)} dibanding ${lag === 4 ? "setahun" : `${lag} kuartal`} lalu.`, plain: "Laba bertambah tetapi uang tunai dari operasi berkurang. Ini pola klasik yang perlu dicek: piutang menumpuk atau pendapatan diakui terlalu dini." }); } }

  // 4. Akrual naik tiga periode berturut-turut
  { const pts: number[] = [];
    for (let i = last - 2; i <= last; i++) { const ni = ttm("ni", i), cf = ttm("cfo", i), a = col("assets")[i]; if (num(ni) && num(cf) && num(a) && a > 0) pts.push((ni - cf) / a); }
    if (pts.length < 3) {
      const ni = ttm("ni", last), cf = ttm("cfo", last), at = col("assets")[last];
      if (num(ni) && num(cf) && num(at) && at > 0) {
        checked++;
        const lv = (ni - cf) / at;
        if (lv > 0.1) add({ id: "acc", name: "Akrual tinggi", level: "warn", text: `Selisih laba dan kas operasi 4 kuartal setara ${(lv * 100).toFixed(1)}% aset. Riwayat pendek, jadi hanya tingkatnya yang diperiksa.`, plain: "Sebagian besar laba belum menjadi kas. Cek piutang dan persediaan." });
      } else skipped.push("Akrual naik beruntun");
    }

    else { checked++; if (pts[0] < pts[1] && pts[1] < pts[2] && pts[2] > 0.05) add({ id: "acc", name: "Akrual naik beruntun", level: "warn", text: `Selisih laba dan kas terhadap aset naik tiga periode: ${pts.map((p) => (p * 100).toFixed(1) + "%").join(" → ")}.`, plain: "Porsi laba yang belum jadi kas terus membesar. Kualitas laba cenderung menurun." }); } }

  // 5. Laba menumpuk di kuartal akhir tahun
  { const q4 = rows.map((r, i) => ({ r, i })).filter(({ r }) => r.date.slice(5, 7) === "12");
    const lastQ4 = q4[q4.length - 1];
    if (!lastQ4 || lastQ4.i < 3) skipped.push("Laba menumpuk di kuartal akhir");
    else { const w = col("ni").slice(lastQ4.i - 3, lastQ4.i + 1);
      if (!w.every(num)) skipped.push("Laba menumpuk di kuartal akhir");
      else { checked++; const tot = (w as number[]).reduce((s, x) => s + x, 0), share = tot > 0 ? (w[3] as number) / tot : 0;
        if (tot > 0 && share > 0.5) add({ id: "q4", name: "Laba menumpuk di kuartal akhir", level: "warn", text: `Kuartal Desember ${rows[lastQ4.i].date.slice(0, 4)} menyumbang ${(share * 100).toFixed(0)}% laba setahun.`, plain: "Separuh lebih laba setahun muncul di kuartal terakhir. Wajar bagi bisnis musiman; waspada bila bukan." }); } } }

  // 6. Laba positif, arus kas bebas negatif 4 kuartal
  { const ni = ttm("ni", last), f = ttm("fcf", last);
    if (!num(ni) || !num(f)) skipped.push("Laba positif, kas bebas negatif");
    else { checked++; if (ni > 0 && f < 0) add({ id: "fcf", name: "Laba positif, kas bebas negatif", level: "warn", text: "Untung di buku, tetapi setelah belanja modal arus kas bebas 4 kuartal negatif.", plain: "Bisnis menghasilkan laba tetapi belum menghasilkan kas bebas. Biasanya fase ekspansi; periksa pendanaannya." }); } }

  // 7. Kas dan utang naik bersamaan (pinjaman menggemukkan kas)
  { const cash = col("cash"), debt = col("debt");
    if (n < 2 || !num(cash[last]) || !num(cash[last - 1]) || !num(debt[last]) || !num(debt[last - 1]) || cash[last - 1]! <= 0 || debt[last - 1]! <= 0) skipped.push("Kas dan utang naik bersamaan");
    else { checked++; const dc = cash[last]! / cash[last - 1]! - 1, dd = debt[last]! / debt[last - 1]! - 1;
      if (dc > 0.4 && dd > 0.25) add({ id: "cashdebt", name: "Kas dan utang naik bersamaan", level: "warn", text: `Kas ${pct(dc)} dan utang ${pct(dd)} dalam satu kuartal.`, plain: "Kas terlihat melonjak tetapi dari pinjaman baru. Jangan baca kas besar sebagai tanda kuat tanpa melihat utangnya." }); } }

  // 8. Ekuitas negatif atau liabilitas melonjak
  { const eq = col("equity")[last], li = col("liab"), a = col("assets");
    if (!num(eq)) skipped.push("Ekuitas dan liabilitas");
    else { checked++;
      if (eq < 0) add({ id: "eq", name: "Ekuitas negatif", level: "bad", text: "Total ekuitas negatif: liabilitas melebihi aset.", plain: "Perusahaan secara buku sudah lebih banyak berutang daripada punya aset. Risiko keuangan tinggi." });
      else if (n >= 2 && num(li[last]) && num(li[last - 1]) && li[last - 1]! > 0 && li[last]! / li[last - 1]! - 1 > 0.3 && num(a[last]))
        add({ id: "liab", name: "Liabilitas melonjak", level: "warn", text: `Total liabilitas naik ${pct(li[last]! / li[last - 1]! - 1)} dalam satu kuartal.`, plain: "Kewajiban bertambah cepat dalam waktu singkat. Cek apakah untuk ekspansi atau menambal kas." }); } }

  const bad = items.filter((i) => i.level === "bad").length;
  const verdict: AnomalyResult["verdict"] = checked < 4 || n < 4 ? "Data kurang" : items.length === 0 ? "Bersih" : bad > 0 || items.length >= 3 ? "Banyak tanda" : "Perlu dicermati";
  return { limited: n < 9, quarters: n, checked, skipped, items, verdict };
}
