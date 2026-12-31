/**
 * Verdict terpadu Crypto: menyatukan "AI Trading Analyst" (teknikal 15m–1d, tepat untuk timing) dan "Keputusan Quant"
 * (faktor, IC, kalibrasi historis horizon 5 hari, tepat untuk ada-tidaknya edge). Aturan deterministik, tanpa data karangan:
 * arah hanya diberikan bila KEDUA mesin searah; selain itu hasilnya WAIT dengan penjelasan mengapa dan apa yang ditunggu.
 */
import { buildMarketContext, type CtxInput, type MarketContext } from "./cryptoContext";
export type Dir = "LONG" | "SHORT" | "WAIT";
export type EvidenceLevel = "signifikan" | "indikatif" | "tidak-ada";

export interface TechIn {
  decision: Dir;
  confidence: number | null;
  validity: "Tinggi" | "Sedang" | "Rendah";
  warnings: string[];
  levels: { entry: number; sl: number; tp: number[]; rr: number[]; riskPct: number } | null;
}
export interface QuantIn {
  decision: Dir;
  evidenceLevel: EvidenceLevel;
  confidence: number | null;
  horizonDays: number;
  warnings: string[];
  whyWait: string[];
  regime: string;
  levels: { entry: number; sl: number; tp: number[]; rr: number[]; slPct: number } | null;
  sizing: { riskPctEquity: number; positionPctEquity: number } | null;
}

export type Status = "selaras" | "sebagian" | "bertentangan" | "netral" | "data-sebagian";
export type Grade = "kuat" | "sedang" | "lemah" | "tidak-ada";

export interface Consensus {
  final: Dir;
  status: Status;
  grade: Grade;
  headline: string;
  /** arah condong bila belum selaras (bukan rekomendasi) */
  lean: Dir;
  /** keyakinan gabungan 0–100 = yang terendah dari kedua mesin; null bila salah satu tidak punya */
  confidence: number | null;
  engines: { tech: { decision: Dir; note: string } | null; quant: { decision: Dir; note: string } | null };
  reasons: string[];
  conflict: string | null;
  actions: string[];
  caveats: string[];
  /** faktor non-indikator (makro, posisi, kekuatan relatif); null bila tidak dinilai */
  context: MarketContext | null;
}

const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
const ID = (d: Dir) => (d === "LONG" ? "naik" : d === "SHORT" ? "turun" : "netral");

export function buildConsensus(tech: TechIn | null, quant: QuantIn | null, ctx?: Omit<CtxInput, "dir"> | null): Consensus {
  return withContext(baseConsensus(tech, quant), ctx ?? null);
}

const DOWN: Record<Grade, Grade> = { kuat: "sedang", sedang: "lemah", lemah: "lemah", "tidak-ada": "tidak-ada" };
/** Menambahkan konteks pasar. Arah tidak pernah dibalik; bila konteks menentang, tingkat turun satu level dan alasan ditambahkan. */
function withContext(c: Omit<Consensus, "context">, ctx: Omit<CtxInput, "dir"> | null): Consensus {
  const dir: Dir = c.final !== "WAIT" ? c.final : c.lean;
  if (!ctx || dir === "WAIT") return { ...c, context: null };
  const m = buildMarketContext({ ...ctx, dir });
  if (m.stance === "data kurang") return { ...c, context: m };
  const out: Consensus = { ...c, context: m, reasons: [...c.reasons] };
  if (c.final !== "WAIT") {
    if (m.stance === "menentang") {
      out.grade = DOWN[c.grade];
      out.headline = `${c.headline}; konteks pasar menentang (tingkat diturunkan)`;
      out.actions = ["Konteks pasar menentang arah ini: kecilkan ukuran posisi atau tunggu konteks membaik.", ...c.actions];
    } else if (m.stance === "mendukung") out.reasons.push(m.note);
    if (m.stance === "menentang") out.reasons.push(m.note);
  } else if (m.stance === "menentang") out.reasons.push(`Condongan ${dir} juga ditentang konteks pasar: ${m.note}`);
  return out;
}

function baseConsensus(tech: TechIn | null, quant: QuantIn | null): Omit<Consensus, "context"> {
  const caveats = uniq([...(tech?.warnings ?? []), ...(quant?.warnings ?? [])]);
  const tNote = tech ? `${tech.decision}${tech.confidence != null ? ` · confidence ${tech.confidence}` : ""} · validitas ${tech.validity}` : "tidak tersedia";
  const qNote = quant ? `${quant.decision} · bukti ${quant.evidenceLevel}${quant.confidence != null ? ` · batas bawah win-rate ${quant.confidence}%` : ""} · rezim vol ${quant.regime}` : "tidak tersedia";
  const engines = { tech: tech ? { decision: tech.decision, note: tNote } : null, quant: quant ? { decision: quant.decision, note: qNote } : null };
  const base = { engines, caveats, confidence: null as number | null };

  if (!tech || !quant) {
    const have = tech ? "teknikal" : quant ? "quant" : null;
    const lean: Dir = tech?.decision ?? quant?.decision ?? "WAIT";
    return {
      ...base, final: "WAIT", status: "data-sebagian", grade: "tidak-ada", lean,
      headline: have ? `Verdict belum bisa dipadukan: mesin ${tech ? "quant" : "teknikal"} tidak tersedia` : "Kedua mesin analisis tidak tersedia",
      reasons: have ? [`Hanya mesin ${have} yang menjawab (${tech ? tNote : qNote}).`] : [],
      conflict: null,
      actions: ["Coba muat ulang beberapa saat lagi. Verdict terpadu hanya diberikan bila kedua mesin tersedia, agar tidak bertumpu pada satu sudut pandang."],
    };
  }

  const t: Dir = tech.decision;
  const q: Dir = quant.decision;

  if (t === q && t !== "WAIT") {
    const strongQ = quant.evidenceLevel === "signifikan";
    const okT = tech.validity !== "Rendah";
    const grade: Grade = strongQ && okT ? "kuat" : strongQ || (quant.evidenceLevel === "indikatif" && okT) ? "sedang" : "lemah";
    const conf = tech.confidence != null && quant.confidence != null ? Math.min(tech.confidence, quant.confidence) : null;
    const actions = [
      `Gunakan ukuran posisi dari Quant${quant.sizing ? ` (risiko ${quant.sizing.riskPctEquity.toFixed(2)}% ekuitas, notional ${quant.sizing.positionPctEquity.toFixed(0)}%)` : ""}; level teknikal lebih ketat dan cocok untuk timing masuk.`,
      "Jika memakai stop teknikal yang lebih dekat dari stop Quant, hitung ulang ukuran posisi di Kalkulator agar risiko tetap sama.",
    ];
    if (grade !== "kuat") actions.unshift(quant.evidenceLevel === "indikatif" ? "Bukti statistik baru INDIKATIF: pakai ukuran lebih kecil dari biasanya." : "Validitas teknikal rendah: tunggu konfirmasi candle sebelum masuk.");
    return {
      ...base, final: t, status: "selaras", grade, lean: t, confidence: conf,
      headline: `${t} · kedua mesin searah (${grade})`,
      reasons: [`Teknikal 15m–1d: ${tNote}.`, `Quant horizon ${quant.horizonDays} hari: ${qNote}.`, `Teknikal menunjukkan momentum jangka pendek ${ID(t)}, sedangkan Quant menunjukkan ada edge historis ${ID(q)} untuk ${quant.horizonDays} hari ke depan.`],
      conflict: null, actions,
    };
  }

  if (t !== "WAIT" && q !== "WAIT" && t !== q) {
    const heavier = quant.evidenceLevel === "signifikan" ? `Bukti Quant ${quant.evidenceLevel}, jadi untuk arah ${quant.horizonDays} hari ke depan Quant lebih berbobot; teknikal hanya menandakan koreksi atau momentum jangka pendek.` : `Bukti Quant baru ${quant.evidenceLevel}, sehingga tidak cukup kuat untuk mengalahkan sinyal teknikal; tidak ada pihak yang layak dimenangkan.`;
    return {
      ...base, final: "WAIT", status: "bertentangan", grade: "tidak-ada", lean: "WAIT",
      headline: "WAIT · teknikal dan quant bertentangan",
      reasons: [`Teknikal: ${tNote}.`, `Quant: ${qNote}.`],
      conflict: `Teknikal (timing 15m–1d) mengarah ${t}, sedangkan Quant (edge ${quant.horizonDays} hari) mengarah ${q}. Keduanya mengukur horizon berbeda sehingga bisa sama-sama benar, tetapi tidak ada alasan membuka posisi ketika arahnya saling meniadakan. ${heavier}`,
      actions: [
        "Jangan membuka posisi baru sampai kedua mesin searah.",
        t === "LONG" ? "Yang perlu ditunggu: teknikal berbalik turun, atau Quant berbalik naik." : "Yang perlu ditunggu: teknikal berbalik naik, atau Quant berbalik turun.",
        "Jika sudah memegang posisi, patuhi stop loss yang sudah ditetapkan; verdict ini tidak memerintahkan menutup posisi.",
      ],
    };
  }

  if (t === "WAIT" && q === "WAIT") {
    return {
      ...base, final: "WAIT", status: "netral", grade: "tidak-ada", lean: "WAIT",
      headline: "WAIT · belum ada setup dari kedua mesin",
      reasons: [`Teknikal: ${tNote}.`, `Quant: ${qNote}.`, ...quant.whyWait.map((w) => `Alasan Quant WAIT: ${w}`)],
      conflict: null,
      actions: ["Tidak ada edge yang terbukti saat ini; menunggu adalah keputusan yang sah.", "Pantau kembali saat salah satu mesin mulai menunjukkan arah."],
    };
  }

  // tepat satu mesin berarah
  const lean = (t !== "WAIT" ? t : q) as Dir;
  const techLeads = t !== "WAIT";
  return {
    ...base, final: "WAIT", status: "sebagian", grade: "lemah", lean,
    headline: techLeads ? `WAIT · teknikal condong ${lean}, quant belum mendukung` : `WAIT · quant condong ${lean}, timing teknikal belum konfirmasi`,
    reasons: [`Teknikal: ${tNote}.`, `Quant: ${qNote}.`, ...(techLeads ? quant.whyWait.map((w) => `Alasan Quant WAIT: ${w}`) : [])],
    conflict: techLeads
      ? `Sinyal intraday ${lean} tidak ditopang edge statistik harian. Itu bisa berupa gerak taktis jangka pendek tanpa bukti historis bahwa pola serupa menguntungkan.`
      : `Quant melihat edge ${lean} untuk ${quant.horizonDays} hari${quant.evidenceLevel === "indikatif" ? " (baru indikatif)" : ""}, tetapi struktur 15m–1d belum memberi titik masuk yang valid.`,
    actions: techLeads
      ? ["Jangan memperlakukan ini sebagai rekomendasi; tunggu Quant ikut mengarah " + lean + ".", "Bila tetap ingin bertransaksi, anggap ini trade taktis berukuran sangat kecil dengan stop dari teknikal."]
      : ["Tunggu setup teknikal " + lean + " yang valid (konfirmasi candle di level kunci) sebelum masuk.", "Edge statistik memberi arah; teknikal memberi titik masuk dan stop."],
  };
}

/** Ringkasan sangat singkat dalam bahasa awam: apa arti verdict ini bagi orang yang ingin bertindak. Deterministik. */
export function plainMeaning(c: Consensus): string {
  const ctx = c.context && c.context.stance !== "data kurang" ? c.context.stance : null;
  const extra = ctx === "menentang" ? " Keadaan pasar di sekitar koin ini kurang mendukung, jadi kurangi ukuran posisi." : ctx === "mendukung" ? " Keadaan pasar di sekitar koin ini ikut mendukung." : "";
  if (c.final === "WAIT") {
    if (c.status === "bertentangan") return "Dua cara menilai berbeda arah. Paling aman menunggu sampai keduanya sepakat, tanpa perlu terburu-buru." + extra;
    if (c.lean !== "WAIT") return `Belum ada alasan cukup kuat untuk masuk. Kecenderungan sementara ${c.lean === "LONG" ? "naik" : "turun"}, tetapi itu belum layak diikuti.` + extra;
    return "Belum ada peluang yang jelas. Menunggu juga keputusan yang sah." + extra;
  }
  const dir = c.final === "LONG" ? "naik" : "turun";
  if (c.grade === "kuat") return `Beberapa cara menilai sepakat harga cenderung ${dir}. Tetap pasang batas rugi sebelum masuk.` + extra;
  if (c.grade === "sedang") return `Ada kecenderungan ${dir}, tetapi belum meyakinkan. Gunakan posisi kecil dan batas rugi yang ketat.` + extra;
  return `Kecenderungan ${dir} masih lemah. Lebih baik menunggu konfirmasi tambahan.` + extra;
}
