import type { Note, Tilt, Veto } from "@/lib/plan/engine";
import { ema } from "@/lib/plan/engine";
import type { IdxRow } from "@/app/api/idx/route";
import type { BarangFull } from "@/lib/stocks/barang";
import { analyzeStatements } from "@/lib/stocks/statements";
import { structureOf } from "@/lib/stocks/ownership";
import { cached } from "@/server/cache";
import { fearGreedLatest } from "@/server/fearGreed";
import { okxCandles, okxFundingHistory, okxLongShort, okxOi, okxTaker } from "@/server/okxSeries";
import { loadOwnership } from "@/server/ownershipStore";
import { loadQuarterly } from "@/server/quarterly";
import { loadVerdict } from "@/server/verdictData";

/**
 * Konteks di luar teknikal untuk Sinyal & Trade Plan. Semuanya dari data yang sudah ada di aplikasi
 * (laporan keuangan, vonis multi-dimensi, KSEI, arus, derivatif), dan dibagi ke semua pengguna lewat cache.
 * Faktor ini memberi konteks dan penahan risiko; belum terbukti sebagai edge di backtest (lihat dokumentasi backtest).
 */
const clamp = (x: number, a = -1, b = 1) => Math.min(b, Math.max(a, x));
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const rp = (v: number) => (v >= 1e12 ? `Rp${(v / 1e12).toFixed(1)} T` : v >= 1e9 ? `Rp${(v / 1e9).toFixed(1)} M` : `Rp${Math.round(v / 1e6)} jt`);
const usd = (v: number) => (v >= 1e9 ? `$${(v / 1e9).toFixed(1)}B` : `$${Math.round(v / 1e6)}M`);

export interface Ctx { tilts: Tilt[]; notes: Note[]; vetoes: Veto[] }
const empty = (): Ctx => ({ tilts: [], notes: [], vetoes: [] });

/** Rata-rata nilai transaksi harian dari 20 candle terakhir (harga x volume). */
export function avgValue(bars: { c: number; v: number }[], n = 20): number | null {
  const w = bars.slice(-n);
  return w.some((b) => b.v > 0) ? mean(w.map((b) => b.c * b.v)) : null; // tanpa data volume sama sekali: jangan dianggap tidak likuid
}

/* ───────────────────────────── SAHAM ───────────────────────────── */

/** Konteks cepat dari data yang sudah ada di memori: dipakai papan sinyal (puluhan saham) dan sebagai dasar detail. */
export function stockFast(code: string, idx: IdxRow[], barang: BarangFull | null, liquidity: number | null, withValuation: boolean): Ctx & { name: string | null; sector: string | null } {
  const c = empty();
  const row = idx.find((r) => r.code === code) ?? null;
  if (barang) {
    c.tilts.push({ key: "arus", label: "Arus beli dan jual", group: "Arus & pelaku", score: clamp(barang.pct20 / 0.35), weight: 1.5, note: barang.pct20 >= 0 ? `Akumulasi: volume saat harga naik lebih besar ${Math.round(barang.pct20 * 100)}% dari total 20 hari.` : `Distribusi: volume saat harga turun lebih besar ${Math.round(Math.abs(barang.pct20) * 100)}% dari total 20 hari.` });
    if (barang.foreignLot20 != null && barang.foreignLot20 !== 0) c.tilts.push({ key: "asing", label: "Investor asing", group: "Arus & pelaku", score: barang.foreignLot20 > 0 ? 0.6 : -0.6, weight: 1, note: barang.foreignLot20 > 0 ? "Investor asing membeli bersih dalam 20 hari." : "Investor asing menjual bersih dalam 20 hari." });
    const up = barang.movers.filter((m) => m.kind === "BARU" || m.kind === "NAIK").length, dn = barang.movers.filter((m) => m.kind === "TURUN" || m.kind === "KELUAR").length;
    if (up + dn > 0) c.tilts.push({ key: "pemegang", label: "Pemegang besar", group: "Arus & pelaku", score: clamp((up - dn) / 3), weight: 0.7, note: up >= dn ? `${up} pemegang besar menambah atau masuk baru di laporan KSEI terakhir.` : `${dn} pemegang besar mengurangi atau keluar di laporan KSEI terakhir.` });
    const fl = barang.hold?.floatPct;
    if (fl != null && fl < 20) c.notes.push({ tone: "warn", group: "Struktur & risiko", text: `Saham beredar di publik tipis (sekitar ${fl.toFixed(0)}% menurut pemegang >5%). Harga mudah digerakkan sedikit pelaku; pakai ukuran posisi kecil dan patuhi stop.` });
    if (barang.daysToAbsorb != null && barang.daysToAbsorb < 8) c.notes.push({ tone: "info", group: "Struktur & risiko", text: `Seluruh saham publik habis diperdagangkan dalam sekitar ${barang.daysToAbsorb.toFixed(1)} hari volume normal: pembelian terus-menerus cepat menyedot pasokan.` });
  }
  if (row && row.m1 != null && row.sector) {
    const med = median(idx.filter((r) => r.sector === row.sector && r.m1 != null).map((r) => r.m1 as number));
    if (med != null) { const d = row.m1 - med; c.tilts.push({ key: "relatif", label: "Dibanding sektor", group: "Pasar", score: clamp(d / 10), weight: 0.8, note: `Dalam 1 bulan ${d >= 0 ? "unggul" : "tertinggal"} ${Math.abs(d).toFixed(1)} poin dari median sektor ${row.sector}.` }); }
  }
  const chs = idx.map((r) => r.ch).filter((x): x is number => x != null);
  if (chs.length > 100) {
    const adv = chs.filter((x) => x > 0).length / chs.length, m = median(chs) ?? 0;
    c.tilts.push({ key: "pasar", label: "Kondisi pasar", group: "Pasar", score: clamp((adv - 0.5) * 2 + m / 3, -1, 1) * 0.6, weight: 0.6, note: `${Math.round(adv * 100)}% saham naik hari ini (median ${m >= 0 ? "+" : ""}${m.toFixed(1)}%): ${adv > 0.6 ? "pasar luas menguat" : adv < 0.4 ? "pasar luas melemah" : "pasar campuran"}.` });
  }
  if (row && withValuation) {
    const sec = idx.filter((r) => r.sector === row.sector);
    const pes = sec.map((r) => r.pe).filter((x): x is number => x != null && x > 0), pbs = sec.map((r) => r.pb).filter((x): x is number => x != null && x > 0);
    const parts: number[] = [], why: string[] = [];
    if (row.pe != null && row.pe <= 0) { parts.push(-1); why.push("perusahaan rugi (PER tidak bermakna)"); }
    else if (row.pe != null && pes.length >= 5) { const r = row.pe / (median(pes) as number); parts.push(r < 0.7 ? 1 : r < 0.9 ? 0.5 : r <= 1.2 ? 0 : r <= 1.6 ? -0.5 : -1); why.push(`PER ${row.pe.toFixed(1)}× vs median sektor ${(median(pes) as number).toFixed(1)}×`); }
    if (row.pb != null && row.pb > 0 && pbs.length >= 5) { const r = row.pb / (median(pbs) as number); parts.push(r < 0.7 ? 1 : r < 0.9 ? 0.5 : r <= 1.2 ? 0 : r <= 1.6 ? -0.5 : -1); why.push(`PBV ${row.pb.toFixed(2)}×`); }
    if (parts.length) c.tilts.push({ key: "valuasi", label: "Valuasi", group: "Fundamental", score: clamp(mean(parts)), weight: 1.5, note: `Valuasi: ${why.join(", ")}.` });
  }
  if (row?.dy != null && row.dy >= 6) c.notes.push({ tone: "info", group: "Fundamental", text: `Imbal hasil dividen sekitar ${row.dy.toFixed(1)}%. Untuk gaya jangka panjang ini bantalan hasil; waspadai harga turun setelah tanggal cum-dividen.` });
  if (row?.rvol != null && row.rvol >= 3) c.notes.push({ tone: "warn", group: "Arus & pelaku", text: `Volume hari ini ${row.rvol.toFixed(1)}× rata-rata. Lonjakan seperti ini sering diikuti euforia sesaat: jangan masuk di pucuk, tunggu pullback.` });
  if (liquidity != null) {
    if (liquidity < 5e8) c.vetoes.push({ styles: ["harian", "swing", "panjang"], text: `likuiditas sangat tipis (rata-rata ${rp(liquidity)} per hari): sulit keluar tepat di stop.` });
    else if (liquidity < 2e9) c.notes.push({ tone: "warn", group: "Struktur & risiko", text: `Likuiditas tipis (rata-rata ${rp(liquidity)} per hari). Order besar menggeser harga; stop bisa terisi jauh dari levelnya. Batas ukuran posisi ditampilkan di kalkulator.` });
    else c.notes.push({ tone: "good", group: "Struktur & risiko", text: `Likuiditas cukup (rata-rata ${rp(liquidity)} per hari).` });
  }
  return { ...c, name: row?.name ?? null, sector: row?.sector ?? null };
}

/** Konteks mendalam satu saham: vonis multi-dimensi (valuasi, kualitas, pertumbuhan), laporan kuartalan, dan struktur pemilik KSEI. */
export async function stockDeep(code: string): Promise<Ctx> {
  const c = empty();
  const [v, q, snaps] = await Promise.all([
    loadVerdict(code).then((x) => x.value).catch(() => null),
    loadQuarterly(code).catch(() => null),
    loadOwnership(1).catch(() => []),
  ]);
  if (v) {
    const dim = (id: string) => v.verdict.dims.find((d) => d.id === id);
    const map: [string, string, string, number][] = [["val", "valuasi", "Valuasi", 1.5], ["growth", "growth", "Pertumbuhan kinerja", 1.5], ["qual", "kualitas", "Kualitas laporan", 1.5], ["risk", "risiko", "Risiko dan likuiditas", 1], ["own", "pemilik", "Perubahan pemilik", 0.8]];
    for (const [id, key, label, weight] of map) {
      const d = dim(id);
      if (!d || d.score == null || !d.why.length) continue;
      c.tilts.push({ key, label, group: id === "risk" ? "Struktur & risiko" : id === "own" ? "Arus & pelaku" : "Fundamental", score: clamp(d.score / 2), weight, note: `${d.why.slice(0, 3).join("; ")}.` });
    }
    const g = dim("growth"), qd = dim("qual");
    if (g?.why.some((w) => /laba ke rugi/i.test(w))) c.vetoes.push({ styles: ["swing", "panjang"], text: "kinerja berbalik dari laba ke rugi di laporan terakhir." });
    if (qd?.score != null && qd.score <= -1.2) c.vetoes.push({ styles: ["panjang"], text: "kualitas laporan lemah (banyak uji forensik gagal atau zona bahaya)." });
  }
  const st = q?.rows.length ? analyzeStatements(q.rows) : null;
  if (st && st.stance !== "Data kurang") {
    const k = st.kpi, ttm = st.series.ttmRev, i = ttm.length - 1;
    const yoy = ttm[i] != null && ttm[i - 4] != null && (ttm[i - 4] as number) > 0 ? (ttm[i] as number) / (ttm[i - 4] as number) - 1 : null;
    const bits: string[] = [];
    if (k.ttmRev != null) bits.push(`pendapatan 12 bulan ${rp(k.ttmRev)}${yoy != null ? ` (${yoy >= 0 ? "+" : ""}${(yoy * 100).toFixed(1)}% dari setahun sebelumnya)` : ""}`);
    if (k.nm != null) bits.push(`margin bersih ${(k.nm * 100).toFixed(1)}%`);
    if (k.roe != null) bits.push(`ROE ${(k.roe * 100).toFixed(1)}%`);
    if (k.der != null) bits.push(`utang/ekuitas ${k.der.toFixed(2)}×`);
    if (k.cfoNi != null) bits.push(`arus kas operasi ${k.cfoNi.toFixed(1)}× laba`);
    if (k.fcfTtm != null) bits.push(`arus kas bebas ${k.fcfTtm >= 0 ? "positif" : "negatif"}`);
    c.notes.push({ tone: st.stance === "Sehat" ? "good" : st.stance === "Lemah" ? "warn" : "info", group: "Fundamental", text: `Laporan keuangan ${st.stance.toLowerCase()} (${st.score}/100): ${bits.join(", ")}.` });
    if (k.der != null && k.der > 2.5) c.notes.push({ tone: "warn", group: "Fundamental", text: `Utang tinggi (${k.der.toFixed(1)}× ekuitas): rentan saat suku bunga naik atau pendapatan turun. Penting untuk gaya jangka panjang.` });
    if (k.cfoNi != null && k.cfoNi < 0.6) c.notes.push({ tone: "warn", group: "Fundamental", text: "Laba tidak sepenuhnya menjadi kas (arus kas operasi jauh di bawah laba). Cek kualitas pendapatan sebelum menahan lama." });
  }
  const snap = snaps[snaps.length - 1];
  if (snap) {
    const list = snap.rows.filter((r) => r.c === code);
    if (list.length) {
      const s = structureOf(code, list);
      c.notes.push({ tone: "info", group: "Struktur & risiko", text: `Struktur pemilik (KSEI ${snap.date}): pemegang terbesar ${s.top1.toFixed(1)}%, tiga terbesar ${s.top3.toFixed(1)}%, asing ${s.foreignPct.toFixed(1)}%. Sisa di luar pemegang ≥1%: ${s.rest.toFixed(1)}%.` });
      if (s.top1 >= 60) c.notes.push({ tone: "warn", group: "Struktur & risiko", text: `Satu pemegang menguasai ${s.top1.toFixed(0)}%. Keputusan korporasi (dividen, aksi korporasi) sepenuhnya di tangannya; minoritas ikut saja.` });
      if (s.treasury) c.notes.push({ tone: "good", group: "Struktur & risiko", text: `Ada indikasi saham treasuri (${s.treasury.pct.toFixed(2)}%): perusahaan pernah membeli kembali sahamnya, biasanya tanda manajemen menilai harga murah. Ini dugaan dari nama pemegang.` });
    }
  }
  return c;
}

/* ───────────────────────────── KRIPTO ───────────────────────────── */

type Bars = { time: number; close: number; volume: number }[];
const ret = (b: Bars, n: number) => (b.length > n ? b[b.length - 1].close / b[b.length - 1 - n].close - 1 : null);

/** Konteks kripto. deep=true menambah OI, taker, dan rasio long/short (tiga panggilan tambahan, hanya untuk satu koin). */
export async function cryptoContext(sym: string, bars: Bars, deep: boolean): Promise<Ctx> {
  const c = empty();
  const [fng, btc, fund] = await Promise.all([
    cached("plan:fng", 10 * 60_000, () => fearGreedLatest()).then((x) => x.value).catch(() => null),
    sym === "BTC" ? Promise.resolve(null) : cached("plan:btc1d", 10 * 60_000, () => okxCandles("BTC", "1D", 2)).then((x) => x.value.sort((a, b) => a.time - b.time)).catch(() => null),
    okxFundingHistory(sym, 1).catch(() => []),
  ]);
  if (fng) {
    c.tilts.push({ key: "sentimen", label: "Sentimen pasar", group: "Pasar", score: clamp((50 - fng.value) / 40) * 0.8, weight: 1, note: `Indeks Fear & Greed ${fng.value} (${fng.label}). ${fng.value <= 25 ? "Ketakutan ekstrem: secara historis sering dekat dasar, tetapi bisa bertahan lama." : fng.value >= 75 ? "Keserakahan ekstrem: pasar rawan koreksi tiba-tiba." : "Belum di wilayah ekstrem."}` });
  }
  if (btc && btc.length > 60) {
    const e50 = ema(btc.map((x) => x.close), 50), pb = btc[btc.length - 1].close;
    if (e50 != null) c.tilts.push({ key: "pasar", label: "Arah BTC (patokan pasar)", group: "Pasar", score: pb > e50 ? 0.5 : -0.5, weight: 0.8, note: `BTC ${pb > e50 ? "di atas" : "di bawah"} EMA50 hariannya: altcoin biasanya mengikuti arah BTC.` });
    const rc = ret(bars, 30), rb = ret(btc, 30);
    if (rc != null && rb != null) { const d = (rc - rb) * 100; c.tilts.push({ key: "relbtc", label: "Dibanding BTC", group: "Pasar", score: clamp(d / 20), weight: 1, note: `Dalam 30 hari ${d >= 0 ? "unggul" : "tertinggal"} ${Math.abs(d).toFixed(1)} poin dari BTC.` }); }
  }
  if (fund.length >= 3) {
    const f = mean(fund.slice(-3).map((x) => x.value));
    const hot = f > 0.05, cold = f < -0.03;
    c.tilts.push({ key: "funding", label: "Funding perpetual", group: "Derivatif", score: hot ? -clamp((f - 0.05) / 0.05 + 0.4, 0, 1) : cold ? clamp((-f - 0.03) / 0.04 + 0.3, 0, 1) : 0, weight: 1, note: hot ? `Funding ${f.toFixed(3)}% per 8 jam: posisi long terlalu ramai dan mahal ditahan. Rawan koreksi tajam (long squeeze).` : cold ? `Funding negatif ${f.toFixed(3)}%: short ramai dan membayar mahal. Bahan bakar short squeeze bila harga naik.` : `Funding ${f.toFixed(3)}% per 8 jam: wajar, tidak ada kerumunan satu arah.` });
  }
  const liq = avgValue(bars.map((b) => ({ c: 1, v: b.volume })), 20);
  if (liq == null) { /* data volume tidak ada */ }
  else if (liq < 2e6) c.vetoes.push({ styles: ["harian", "swing", "panjang"], text: `volume perdagangan sangat kecil (rata-rata ${usd(liq)} per hari): slip harga besar.` });
  else if (liq < 2e7) c.notes.push({ tone: "warn", group: "Struktur & risiko", text: `Likuiditas relatif tipis (rata-rata ${usd(liq)} per hari). Koin seperti ini bisa bergerak liar; kecilkan ukuran posisi.` });
  if (deep) {
    const [oi, tk, ls] = await Promise.all([okxOi(sym, "1D", 1).catch(() => []), okxTaker(sym, "1D", 1).catch(() => []), okxLongShort(sym, "1D", 1).catch(() => [])]);
    const o = oi.sort((a, b) => a.time - b.time);
    if (o.length > 8 && bars.length > 8) {
      const dOi = o[o.length - 1].value / o[o.length - 8].value - 1, dPx = bars[bars.length - 1].close / bars[bars.length - 8].close - 1;
      const up = dPx > 0.01, dn = dPx < -0.01, oiUp = dOi > 0.03, oiDn = dOi < -0.03;
      const [sc, txt] = up && oiUp ? [0.5, "Harga naik dan open interest naik: posisi baru ikut masuk, kenaikan didukung."] : up && oiDn ? [-0.25, "Harga naik tetapi open interest turun: kenaikan lebih karena short menutup posisi, kurang tahan lama."] : dn && oiUp ? [-0.5, "Harga turun dan open interest naik: posisi short baru menekan harga."] : dn && oiDn ? [0.1, "Harga turun dan open interest turun: long dipaksa keluar (likuidasi), tekanan jual mulai habis."] : [0, "Open interest dan harga relatif datar."];
      c.tilts.push({ key: "oi", label: "Open interest vs harga", group: "Derivatif", score: sc, weight: 1, note: `${txt} (7 hari: OI ${dOi >= 0 ? "+" : ""}${(dOi * 100).toFixed(1)}%, harga ${dPx >= 0 ? "+" : ""}${(dPx * 100).toFixed(1)}%)` });
    }
    const t = tk.sort((a, b) => a.time - b.time).slice(-5);
    if (t.length >= 3) { const buy = t.reduce((s, x) => s + x.buy, 0), sell = t.reduce((s, x) => s + x.sell, 0), r = buy / Math.max(1, buy + sell); c.tilts.push({ key: "taker", label: "Pembeli vs penjual agresif", group: "Derivatif", score: clamp((r - 0.5) / 0.05), weight: 1, note: `Dalam 5 hari, ${(r * 100).toFixed(0)}% volume kontrak dari pembeli agresif (taker): ${r > 0.52 ? "pembeli lebih agresif" : r < 0.48 ? "penjual lebih agresif" : "seimbang"}.` }); }
    const l = ls.sort((a, b) => a.time - b.time);
    if (l.length) { const r = l[l.length - 1].value; if (r >= 2) c.notes.push({ tone: "warn", group: "Derivatif", text: `Akun long ${r.toFixed(1)}× akun short: kerumunan sangat searah ke atas. Sinyal beli ikut kerumunan lebih berisiko.` }); else if (r <= 0.7) c.notes.push({ tone: "info", group: "Derivatif", text: `Akun short lebih banyak dari long (rasio ${r.toFixed(2)}): kerumunan menghadap turun, ada ruang squeeze bila harga berbalik naik.` }); }
  }
  return c;
}
