/**
 * Penilaian sistematis satu saham: delapan dimensi, tiap dimensi skor -2..+2 dari aturan eksplisit,
 * dirata-ratakan berbobot HANYA dari dimensi yang datanya ada. Bukan nasihat investasi dan tidak personal.
 */
export interface VerdictInput {
  code: string; price: number | null; sector: string | null;
  pe: number | null; pb: number | null; dy: number | null; secPe: number | null; secPb: number | null; dcfUpside: number | null;
  checks: { level: "ok" | "warn" | "bad" | "na"; name: string }[] | null; altmanZone: string | null; piotroski: number | null;
  regime: string | null; rsi: number | null; pos52: number | null; m1: number | null; m3: number | null; rating: number | null;
  vol60: number | null; maxDD: number | null; avgValue: number | null;
  foreignNetPct: number | null; signal: "Akumulasi" | "Distribusi" | "Netral" | null;
  ownerUp: number; ownerDown: number;
  stratBeat: { beat: number; total: number } | null; compositeRank: number | null; compositeVerdict: string | null;
  support: number | null; resistance: number | null; sma200: number | null;
  growth?: { revYoY: number | null; niYoY: number | null; turnaround: "rugi→laba" | "laba→rugi" | null; streakUp: number; nmDelta: number | null } | null;
}
export interface Dim { id: string; name: string; weight: number; score: number | null; why: string[]; source: string }
export type Stance = "Condong positif" | "Netral" | "Condong negatif" | "Data belum cukup";
export interface Verdict { code: string; stance: Stance; score: number; avg: number | null; coverage: number; dims: Dim[]; positives: string[]; risks: string[]; watch: string[]; conflict: boolean }
const clamp = (x: number, a = -2, b = 2) => Math.max(a, Math.min(b, x));
const ok = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x);
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

export function verdict(i: VerdictInput): Verdict {
  const dims: Dim[] = [];
  // 1. Valuasi
  { const w: string[] = [], s: number[] = [];
    if (ok(i.pe)) { if (i.pe <= 0) { s.push(-1); w.push("Perusahaan rugi (PER tidak bermakna)"); } else if (ok(i.secPe) && i.secPe > 0) { const r = i.pe / i.secPe; s.push(r < 0.7 ? 1.5 : r < 0.9 ? 0.75 : r <= 1.2 ? 0 : r <= 1.6 ? -0.75 : -1.5); w.push(`PER ${i.pe.toFixed(1)}× vs median sektor ${i.secPe.toFixed(1)}× (${r < 0.9 ? "lebih murah" : r > 1.2 ? "lebih mahal" : "setara"})`); } }
    if (ok(i.pb) && i.pb > 0 && ok(i.secPb) && i.secPb > 0) { const r = i.pb / i.secPb; s.push(r < 0.7 ? 1.5 : r < 0.9 ? 0.75 : r <= 1.2 ? 0 : r <= 1.6 ? -0.75 : -1.5); w.push(`PBV ${i.pb.toFixed(2)}× vs median sektor ${i.secPb.toFixed(2)}×`); }
    if (ok(i.dcfUpside)) { s.push(i.dcfUpside > 0.25 ? 1 : i.dcfUpside < -0.25 ? -1 : 0); w.push(`Nilai wajar tengah ${i.dcfUpside >= 0 ? "di atas" : "di bawah"} harga sekarang ${pct(Math.abs(i.dcfUpside))} (asumsi sistem)`); }
    if (ok(i.dy) && i.dy > 4) { s.push(0.5); w.push(`Dividen ${i.dy.toFixed(1)}%`); }
    dims.push({ id: "val", name: "Valuasi", weight: 1.5, score: s.length ? clamp(mean(s)) : null, why: w, source: "Screener TradingView, fundamental, asumsi sistem" }); }
  // 2. Kualitas
  { const w: string[] = [], s: number[] = []; const c = (i.checks ?? []).filter((x) => x.level !== "na");
    if (c.length >= 3) { const v = mean(c.map((x) => (x.level === "ok" ? 1 : x.level === "bad" ? -1 : 0))) * 2; s.push(v); const bad = c.filter((x) => x.level === "bad").map((x) => x.name); w.push(`${c.filter((x) => x.level === "ok").length} dari ${c.length} uji forensik lolos${bad.length ? `; gagal: ${bad.slice(0, 2).join(", ")}` : ""}`); }
    if (i.altmanZone) { const z = /distress|bahaya/i.test(i.altmanZone) ? -1 : /grey|abu/i.test(i.altmanZone) ? -0.25 : /safe|aman/i.test(i.altmanZone) ? 0.5 : 0; s.push(z); w.push(`Altman Z″ zona ${i.altmanZone}`); }
    if (ok(i.piotroski)) { s.push(i.piotroski >= 7 ? 1 : i.piotroski <= 3 ? -1 : 0); w.push(`Piotroski ${i.piotroski}`); }
    dims.push({ id: "qual", name: "Kualitas laporan", weight: 1.5, score: s.length ? clamp(mean(s)) : null, why: w, source: "Forensik otomatis (satu periode)" }); }
  // 3. Tren
  { const w: string[] = [], s: number[] = [];
    if (i.regime && i.regime !== "Data kurang") { s.push(i.regime === "Uptrend kuat" ? 2 : i.regime === "Uptrend" ? 1 : i.regime === "Sideways" ? 0 : i.regime === "Downtrend" ? -1 : -2); w.push(`Rezim harga: ${i.regime}`); }
    else if (ok(i.m3)) { s.push(i.m3 > 15 ? 1 : i.m3 > 5 ? 0.5 : i.m3 < -15 ? -1 : i.m3 < -5 ? -0.5 : 0); w.push(`Return 3 bulan ${i.m3.toFixed(1)}%`); }
    if (ok(i.rating)) { s.push(i.rating > 0.3 ? 0.5 : i.rating < -0.3 ? -0.5 : 0); w.push(`Konsensus indikator teknikal ${i.rating > 0.3 ? "condong beli" : i.rating < -0.3 ? "condong jual" : "netral"}`); }
    if (ok(i.rsi) && i.rsi > 75) { s.push(-0.5); w.push(`RSI ${i.rsi.toFixed(0)}: jenuh beli`); }
    if (ok(i.rsi) && i.rsi < 25) { s.push(0.25); w.push(`RSI ${i.rsi.toFixed(0)}: jenuh jual`); }
    dims.push({ id: "trend", name: "Tren harga", weight: 1.25, score: s.length ? clamp(mean(s)) : null, why: w, source: "Harga Yahoo / screener" }); }
  // 4. Risiko & likuiditas
  { const w: string[] = [], s: number[] = [];
    if (ok(i.vol60)) { s.push(i.vol60 > 0.6 ? -1 : i.vol60 > 0.4 ? -0.5 : i.vol60 < 0.25 ? 0.5 : 0); w.push(`Volatilitas 60 hari ${pct(i.vol60)} per tahun`); }
    if (ok(i.maxDD)) { s.push(i.maxDD > 0.5 ? -1 : i.maxDD > 0.35 ? -0.5 : 0); w.push(`Penurunan terdalam 1 tahun ${pct(i.maxDD)}`); }
    if (ok(i.avgValue)) { s.push(i.avgValue < 1e9 ? -1 : i.avgValue >= 2e10 ? 0.5 : 0); w.push(`Nilai transaksi harian rata-rata Rp${(i.avgValue / 1e9).toFixed(1)} miliar${i.avgValue < 1e9 ? " (sulit keluar-masuk)" : ""}`); }
    dims.push({ id: "risk", name: "Risiko & likuiditas", weight: 1, score: s.length ? clamp(mean(s)) : null, why: w, source: "Harga dan nilai transaksi" }); }
  // 5. Arus dana
  { const w: string[] = [], s: number[] = [];
    if (ok(i.foreignNetPct)) { s.push(i.foreignNetPct > 0.02 ? 1 : i.foreignNetPct < -0.02 ? -1 : 0); w.push(`Asing ${i.foreignNetPct >= 0 ? "beli" : "jual"} bersih ${(Math.abs(i.foreignNetPct) * 100).toFixed(1)}% dari volume`); }
    if (i.signal) { s.push(i.signal === "Akumulasi" ? 1 : i.signal === "Distribusi" ? -1 : 0); w.push(`Pola harga-volume: ${i.signal}`); }
    dims.push({ id: "flow", name: "Arus dana", weight: 1, score: s.length ? clamp(mean(s)) : null, why: w, source: "Ringkasan Saham IDX, pola harga-volume" }); }
  // 5b. Pertumbuhan kinerja (laporan kuartalan)
  { const w: string[] = [], s: number[] = []; const gr = i.growth;
    if (gr) {
      if (ok(gr.revYoY)) { s.push(gr.revYoY > 0.15 ? 1.5 : gr.revYoY > 0.05 ? 0.75 : gr.revYoY < -0.1 ? -1.5 : gr.revYoY < 0 ? -0.5 : 0); w.push(`Pendapatan ${(gr.revYoY * 100).toFixed(1)}% YoY`); }
      if (gr.turnaround === "rugi→laba") { s.push(1.5); w.push("Berbalik dari rugi ke laba"); } else if (gr.turnaround === "laba→rugi") { s.push(-2); w.push("Berbalik dari laba ke rugi"); }
      else if (ok(gr.niYoY)) { s.push(gr.niYoY > 0.2 ? 1.5 : gr.niYoY > 0.05 ? 0.75 : gr.niYoY < -0.2 ? -1.5 : gr.niYoY < 0 ? -0.5 : 0); w.push(`Laba bersih ${(gr.niYoY * 100).toFixed(1)}% YoY`); }
      if (gr.streakUp >= 2) { s.push(0.5); w.push(`Laba naik ${gr.streakUp} kuartal berturut-turut`); }
      if (ok(gr.nmDelta) && Math.abs(gr.nmDelta) > 0.01) { s.push(gr.nmDelta > 0 ? 0.5 : -0.5); w.push(`Margin bersih ${gr.nmDelta > 0 ? "naik" : "turun"} ${(Math.abs(gr.nmDelta) * 100).toFixed(1)} poin`); }
    }
    dims.push({ id: "growth", name: "Pertumbuhan kinerja", weight: 1.25, score: s.length ? clamp(mean(s)) : null, why: w, source: "Laporan kuartalan (Yahoo, tidak resmi)" }); }
  // 6. Kepemilikan
  { const w: string[] = []; let sc: number | null = null;
    if (i.ownerUp + i.ownerDown > 0) { sc = i.ownerUp > i.ownerDown ? 1 : i.ownerDown > i.ownerUp ? -1 : 0; w.push(`Pemegang >5%: ${i.ownerUp} menambah, ${i.ownerDown} mengurangi`); }
    dims.push({ id: "own", name: "Perubahan pemilik >5%", weight: 0.75, score: sc, why: w, source: "KSEI via idx.co.id" }); }
  // 7. Bukti statistik
  { const w: string[] = [], s: number[] = [];
    if (i.stratBeat && i.stratBeat.total > 0) { s.push((i.stratBeat.beat / i.stratBeat.total) * 2 - 1); w.push(`${i.stratBeat.beat} dari ${i.stratBeat.total} aturan teknikal mengalahkan beli-dan-tahan di periode uji`); }
    if (i.compositeRank != null) { s.push(1); w.push(`Masuk papan ide Quant peringkat ${i.compositeRank} (vonis uji: ${i.compositeVerdict ?? "n/a"})`); }
    dims.push({ id: "stat", name: "Bukti statistik", weight: 1, score: s.length ? clamp(mean(s)) : null, why: w, source: "Lab kuantitatif, tab Quant" }); }

  const av = dims.filter((d) => d.score != null); const tw = dims.reduce((a, d) => a + d.weight, 0), aw = av.reduce((a, d) => a + d.weight, 0);
  const avg = aw > 0 ? av.reduce((a, d) => a + d.weight * d.score!, 0) / aw : null; const coverage = aw / tw;
  const stance: Stance = avg == null || coverage < 0.45 ? "Data belum cukup" : avg >= 0.5 ? "Condong positif" : avg <= -0.5 ? "Condong negatif" : "Netral";
  const conflict = av.some((d) => d.score! >= 1) && av.some((d) => d.score! <= -1);
  const positives = av.filter((d) => d.score! >= 0.5).flatMap((d) => d.why.slice(0, 2).map((x) => `${d.name}: ${x}`));
  const risks = av.filter((d) => d.score! <= -0.5).flatMap((d) => d.why.slice(0, 2).map((x) => `${d.name}: ${x}`));
  const watch: string[] = [];
  if (ok(i.support) && ok(i.price)) watch.push(`Penutupan di bawah support ${i.support.toFixed(0)} melemahkan skenario positif.`);
  if (ok(i.sma200) && ok(i.price)) watch.push(i.price >= i.sma200 ? `Harga masih di atas SMA200 (${i.sma200.toFixed(0)}); jatuh di bawahnya berarti tren jangka panjang rusak.` : `Harga di bawah SMA200 (${i.sma200.toFixed(0)}); pulih di atasnya baru memperbaiki tren.`);
  if (ok(i.resistance) && ok(i.price)) watch.push(`Tembus resistance ${i.resistance.toFixed(0)} dengan volume besar memperkuat skenario positif.`);
  if (i.signal === "Distribusi") watch.push("Pola distribusi: perhatikan apakah volume jual terus mendominasi.");
  watch.push("Laporan keuangan berikutnya dan keterbukaan informasi baru dapat membalik penilaian ini.");
  return { code: i.code, stance, score: avg == null ? 50 : Math.round(Math.max(0, Math.min(100, 50 + avg * 25))), avg, coverage, dims, positives, risks, watch, conflict };
}
