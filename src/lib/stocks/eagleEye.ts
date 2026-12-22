/**
 * Eagle Eye: konfluensi lintas alat. Tiap alat memberi satu sinyal (naik/turun/netral) dengan bobot menurut
 * BUKTI alat itu: alat yang terbukti punya edge diberi bobot besar, yang belum terbukti hanya sebagai pelengkap.
 * Skor = rata-rata berbobot dari alat yang punya data. "Konfluensi" butuh minimal 3 sumber independen sejalan.
 */
export interface EyeInput {
  code: string; name: string; sector: string | null; value: number | null;
  verdict: { stance: string; score: number; coverage: number } | null;
  composite: { rank: number | null; verdict: string | null } | null;
  insider: { net: number; cluster: boolean } | null;
  pattern: "Akumulasi" | "Distribusi" | "Netral" | null;
  foreignPct: number | null;
  sectorQuad: "Leading" | "Improving" | "Weakening" | "Lagging" | null;
  setups: { name: string; verdict: string }[];
}
export interface Sig { src: string; dir: -1 | 0 | 1; w: number; text: string }
export interface EyeRow { code: string; name: string; sector: string | null; value: number | null; score: number; label: "Konfluensi positif" | "Konfluensi negatif" | "Campuran" | "Belum cukup sinyal"; sources: number; pos: number; neg: number; signals: Sig[]; proven: boolean }
export interface EyeOut { rows: EyeRow[]; positive: EyeRow[]; negative: EyeRow[]; summary: { scanned: number; positive: number; negative: number; mixed: number; proven: number }; edgeMeter: { tool: string; status: string; note: string }[]; headline: string }
export const MIN_VALUE = 2e9;

export function eagleRow(i: EyeInput): EyeRow {
  const S: Sig[] = [];
  if (i.verdict && i.verdict.coverage >= 0.45) S.push({ src: "Penilaian", dir: i.verdict.stance === "Condong positif" ? 1 : i.verdict.stance === "Condong negatif" ? -1 : 0, w: 1, text: `Penilaian sistem ${i.verdict.stance} (${i.verdict.score}/100)` });
  if (i.composite) {
    const proven = i.composite.verdict === "indikasi kuat" || i.composite.verdict === "indikasi lemah";
    if (i.composite.rank != null) S.push({ src: "Quant", dir: 1, w: proven ? 1.5 : 0.5, text: `Papan ide Quant peringkat ${i.composite.rank}${proven ? "" : " (metode belum terbukti, bobot kecil)"}` });
  }
  if (i.insider) S.push({ src: "Insider", dir: i.insider.net > 0 ? 1 : i.insider.net < 0 ? -1 : 0, w: i.insider.cluster ? 1.25 : 0.75, text: `Pemegang >5% ${i.insider.net > 0 ? "menambah" : "mengurangi"} posisi${i.insider.cluster ? " (pembelian berkelompok)" : ""}` });
  if (i.pattern) S.push({ src: "Pola dana", dir: i.pattern === "Akumulasi" ? 1 : i.pattern === "Distribusi" ? -1 : 0, w: 1, text: `Pola harga-volume: ${i.pattern}` });
  if (i.foreignPct != null) S.push({ src: "Asing", dir: i.foreignPct > 0.02 ? 1 : i.foreignPct < -0.02 ? -1 : 0, w: 0.75, text: `Asing ${i.foreignPct >= 0 ? "beli" : "jual"} bersih ${(Math.abs(i.foreignPct) * 100).toFixed(1)}% volume (10 hari)` });
  if (i.sectorQuad) S.push({ src: "Sektor", dir: i.sectorQuad === "Leading" || i.sectorQuad === "Improving" ? 1 : i.sectorQuad === "Lagging" ? -1 : 0, w: 0.75, text: `Sektor ${i.sectorQuad} (rotasi)` });
  for (const s of i.setups) { const w = s.verdict === "edge terbukti" ? 2 : s.verdict === "indikasi lemah" ? 0.75 : 0; if (w > 0) S.push({ src: "Setup", dir: 1, w, text: `Setup "${s.name}" aktif (${s.verdict})` }); }
  const tw = S.reduce((a, s) => a + s.w, 0), score = tw > 0 ? S.reduce((a, s) => a + s.dir * s.w, 0) / tw : 0;
  const srcs = new Set(S.map((s) => s.src)).size;
  const pos = new Set(S.filter((s) => s.dir > 0).map((s) => s.src)).size, neg = new Set(S.filter((s) => s.dir < 0).map((s) => s.src)).size;
  const pw = S.filter((s) => s.dir > 0).reduce((a, s) => a + s.w, 0), nw = S.filter((s) => s.dir < 0).reduce((a, s) => a + s.w, 0);
  let label: EyeRow["label"] = "Belum cukup sinyal";
  if (srcs >= 3) label = pw >= 1.5 && nw >= 1.5 ? "Campuran" : score >= 0.4 && pos >= 3 ? "Konfluensi positif" : score <= -0.4 && neg >= 3 ? "Konfluensi negatif" : "Campuran";
  return { code: i.code, name: i.name, sector: i.sector, value: i.value, score, label, sources: srcs, pos, neg, signals: S.sort((a, b) => b.w * Math.abs(b.dir) - a.w * Math.abs(a.dir)), proven: S.some((s) => s.src === "Setup" && s.w >= 2) };
}

export function eagleEye(inputs: EyeInput[], ctx: { compositeVerdict: string | null; setupVerdicts: { name: string; verdict: string }[]; sectors: { sector: string; quadrant: string }[]; insiderHeadline: string | null }): EyeOut {
  const rows = inputs.filter((x) => (x.value ?? 0) >= MIN_VALUE).map(eagleRow);
  const by = (l: EyeRow["label"]) => rows.filter((r) => r.label === l);
  const positive = by("Konfluensi positif").sort((a, b) => b.score * b.pos - a.score * a.pos).slice(0, 30), negative = by("Konfluensi negatif").sort((a, b) => a.score * a.neg - b.score * b.neg).slice(0, 20);
  const proven = ctx.setupVerdicts.filter((s) => s.verdict === "edge terbukti").length;
  const edgeMeter = [
    { tool: "Skor komposit Quant", status: ctx.compositeVerdict ?? "belum dihitung", note: "Walk-forward luar-sampel dengan koreksi uji berganda." },
    ...ctx.setupVerdicts.map((s) => ({ tool: `Setup: ${s.name}`, status: s.verdict, note: "Win rate luar-sampel dengan batas bawah Wilson." })),
    { tool: "Rotasi sektor", status: `${ctx.sectors.filter((s) => s.quadrant === "Leading").length} sektor Leading`, note: "Kekuatan relatif dan momentum, deskriptif (belum diuji prediktif)." },
    { tool: "Insider Flow", status: ctx.insiderHeadline ?? "belum ada data", note: "Deskriptif dari KSEI; belum diuji prediktif." },
  ];
  const provenTools = (ctx.compositeVerdict === "indikasi kuat" ? 1 : 0) + proven;
  const headline = provenTools > 0 ? `${provenTools} alat menunjukkan edge terukur hari ini; sinyalnya diberi bobot lebih besar.` : "Belum ada alat yang membuktikan edge secara statistik. Konfluensi di bawah adalah penyaring, bukan jaminan; bobot tiap alat dibuat kecil sampai terbukti.";
  return { rows, positive, negative, summary: { scanned: rows.length, positive: by("Konfluensi positif").length, negative: by("Konfluensi negatif").length, mixed: by("Campuran").length, proven: provenTools }, edgeMeter, headline };
}
