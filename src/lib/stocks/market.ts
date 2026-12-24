import type { IdxRow } from "@/app/api/idx/route";

/**
 * Analisis pasar IDX dari data screener (harga tertunda). Semua deterministik dari kolom yang tersedia;
 * kolom kosong dilewati, bukan ditebak. Bukan data broker/asing dan bukan saran investasi.
 */
export const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const nums = (xs: (number | null)[]): number[] => xs.filter((x): x is number => x != null && Number.isFinite(x));
const pctile = (sorted: number[], v: number): number => (sorted.length <= 1 ? 0.5 : sorted.filter((x) => x < v).length / (sorted.length - 1));

/**
 * Median PER/PBV dari emiten sepadan: sektor sama, ukuran (market cap) paling dekat, PER/PBV positif dan wajar.
 * Median seluruh sektor memasukkan ratusan emiten kecil/rugi sehingga menyeret nilai wajar emiten besar; peer sepadan lebih adil.
 */
export function peerMultiples(rows: IdxRow[], code: string, k = 8): { pe: number | null; pb: number | null; n: number; codes: string[] } {
  const me = rows.find((r) => r.code === code);
  if (!me || !me.sector || !me.mcap || me.mcap <= 0) return { pe: null, pb: null, n: 0, codes: [] };
  const peers = rows
    .filter((r) => r.code !== code && r.sector === me.sector && r.mcap != null && r.mcap > 0)
    .map((r) => ({ r, d: Math.abs(Math.log(r.mcap! / me.mcap!)) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, k)
    .map((x) => x.r);
  const pe = median(nums(peers.map((r) => r.pe)).filter((x) => x > 0 && x < 100));
  const pb = median(nums(peers.map((r) => r.pb)).filter((x) => x > 0 && x < 30));
  return { pe, pb, n: peers.length, codes: peers.map((r) => r.code) };
}

/* ---------- Sector Intelligence ---------- */
export interface SectorStat {
  sector: string;
  count: number;
  mcap: number;
  /** perubahan harian rata-rata berbobot market cap (%) */
  chW: number | null;
  m1: number | null;
  m3: number | null;
  ytd: number | null;
  /** persen saham naik di antara yang punya data perubahan */
  breadth: number | null;
  pe: number | null;
  pb: number | null;
  valueShare: number;
  /** skor kekuatan relatif 0-100 dari peringkat median performa 1 dan 3 bulan antar sektor */
  rs: number | null;
  phase: "Memimpin" | "Menguat" | "Melemah" | "Tertinggal" | "Data kurang";
}

export function sectorStats(rows: IdxRow[]): SectorStat[] {
  const groups = new Map<string, IdxRow[]>();
  for (const r of rows) if (r.sector) groups.set(r.sector, [...(groups.get(r.sector) ?? []), r]);
  const totalValue = rows.reduce((a, r) => a + (r.value ?? 0), 0);
  const out: SectorStat[] = [...groups].map(([sector, g]) => {
    const withCh = g.filter((r) => r.ch != null && r.mcap != null && r.mcap > 0);
    const cap = withCh.reduce((a, r) => a + r.mcap!, 0);
    const chans = nums(g.map((r) => r.ch));
    return {
      sector,
      count: g.length,
      mcap: g.reduce((a, r) => a + (r.mcap ?? 0), 0),
      chW: cap > 0 ? withCh.reduce((a, r) => a + r.ch! * r.mcap!, 0) / cap : null,
      m1: median(nums(g.map((r) => r.m1))),
      m3: median(nums(g.map((r) => r.m3))),
      ytd: median(nums(g.map((r) => r.ytd))),
      breadth: chans.length ? (chans.filter((c) => c > 0).length / chans.length) * 100 : null,
      pe: median(nums(g.map((r) => r.pe)).filter((x) => x > 0)),
      pb: median(nums(g.map((r) => r.pb)).filter((x) => x > 0)),
      valueShare: totalValue > 0 ? (g.reduce((a, r) => a + (r.value ?? 0), 0) / totalValue) * 100 : 0,
      rs: null,
      phase: "Data kurang",
    };
  });
  const m1s = nums(out.map((s) => s.m1)).sort((a, b) => a - b);
  const m3s = nums(out.map((s) => s.m3)).sort((a, b) => a - b);
  for (const s of out) {
    if (s.m1 == null || s.m3 == null || s.count < 3) continue;
    s.rs = Math.round((pctile(m1s, s.m1) * 0.4 + pctile(m3s, s.m3) * 0.6) * 100);
    const p1 = pctile(m1s, s.m1);
    const p3 = pctile(m3s, s.m3);
    s.phase = p3 >= 0.5 && p1 >= 0.5 ? "Memimpin" : p3 < 0.5 && p1 >= 0.5 ? "Menguat" : p3 >= 0.5 && p1 < 0.5 ? "Melemah" : "Tertinggal";
  }
  return out.sort((a, b) => b.mcap - a.mcap);
}

/* ---------- Opportunity Finder ---------- */
export interface Opportunity {
  code: string;
  name: string;
  sector: string | null;
  score: number;
  tags: string[];
  reasons: string[];
  risks: string[];
  /** poin per komponen; maksimum di SCORE_PARTS */
  parts: Record<ScorePart, number>;
  sectorPe: number | null;
}
export type ScorePart = "value" | "momentum" | "dividend" | "liquidity" | "technical";
export const SCORE_PARTS: { key: ScorePart; label: string; max: number }[] = [
  { key: "value", label: "Value", max: 35 },
  { key: "momentum", label: "Momentum", max: 30 },
  { key: "dividend", label: "Dividen", max: 15 },
  { key: "liquidity", label: "Likuiditas", max: 10 },
  { key: "technical", label: "RSI", max: 10 },
];
export interface OppOptions {
  /** nilai transaksi harian minimum (Rp) agar saham dianggap cukup likuid */
  minValue: number;
  minMcap: number;
}
export const DEFAULT_OPP: OppOptions = { minValue: 2e9, minMcap: 1e12 };

/** Skor 0-100 dari kolom screener. Bobot: value 35, momentum 30, kualitas data/dividen 15, likuiditas 10, teknikal 10. */
export function opportunities(rows: IdxRow[], o: OppOptions = DEFAULT_OPP): Opportunity[] {
  const pool = rows.filter((r) => (r.value ?? 0) >= o.minValue && (r.mcap ?? 0) >= o.minMcap && r.price != null);
  const peBySector = new Map<string, number>();
  const bySector = new Map<string, IdxRow[]>();
  for (const r of pool) bySector.set(r.sector ?? "-", [...(bySector.get(r.sector ?? "-") ?? []), r]);
  for (const [sec, g] of bySector) {
    const m = median(nums(g.map((r) => r.pe)).filter((x) => x > 0));
    if (m != null) peBySector.set(sec, m);
  }
  return pool
    .map((r) => {
      const parts: Record<ScorePart, number> = { value: 0, momentum: 0, dividend: 0, liquidity: 0, technical: 0 };
      const reasons: string[] = [];
      const risks: string[] = [];
      const tags: string[] = [];
      const secPe = peBySector.get(r.sector ?? "-");
      if (r.pe != null && r.pe > 0) {
        if (secPe && r.pe < secPe * 0.8) {
          parts.value += 20;
          reasons.push(`PER ${r.pe.toFixed(1)}× di bawah median sektor ${secPe.toFixed(1)}×`);
          tags.push("Value");
        } else if (r.pe < 15) parts.value += 8;
      } else if (r.pe == null || r.pe <= 0) risks.push("PER tidak tersedia atau negatif (laba negatif / data kosong)");
      if (r.pb != null && r.pb > 0 && r.pb < 1) {
        parts.value += 15;
        reasons.push(`PBV ${r.pb.toFixed(2)}× di bawah nilai buku`);
        if (!tags.includes("Value")) tags.push("Value");
      }
      if (r.m3 != null && r.m1 != null) {
        if (r.m3 > 0 && r.m1 > 0) {
          parts.momentum += 20;
          reasons.push(`Naik 1 bulan ${r.m1.toFixed(1)}% dan 3 bulan ${r.m3.toFixed(1)}%`);
          tags.push("Momentum");
        } else if (r.m3 < 0 && r.m1 > 3) {
          parts.momentum += 12;
          reasons.push(`Mulai memantul: 1 bulan ${r.m1.toFixed(1)}% setelah 3 bulan ${r.m3.toFixed(1)}%`);
          tags.push("Rebound");
        }
        if (r.m3 > 80) risks.push("Naik > 80% dalam 3 bulan: rentan koreksi");
      }
      if (r.ytd != null && r.ytd > 0) parts.momentum += 10;
      if (r.dy != null && r.dy >= 4) {
        parts.dividend += 15;
        reasons.push(`Dividen ${r.dy.toFixed(1)}%`);
        tags.push("Dividen");
      }
      if ((r.value ?? 0) >= o.minValue * 5) parts.liquidity += 10;
      if (r.rsi != null) {
        if (r.rsi < 35) {
          parts.technical += 10;
          reasons.push(`RSI ${r.rsi.toFixed(0)} (jenuh jual)`);
        } else if (r.rsi >= 40 && r.rsi <= 65) parts.technical += 6;
        else if (r.rsi > 75) {
          parts.technical -= 8;
          risks.push(`RSI ${r.rsi.toFixed(0)} (jenuh beli)`);
        }
      }
      if (r.ch != null && r.ch > 15) risks.push("Naik > 15% hari ini: kemungkinan lonjakan sesaat");
      if (r.pe != null && r.pe > 40) risks.push(`PER tinggi ${r.pe.toFixed(0)}×`);
      const score = Object.values(parts).reduce((a, b) => a + b, 0);
      return { code: r.code, name: r.name, sector: r.sector, score: Math.max(0, Math.min(100, score)), tags, reasons, risks, parts, sectorPe: secPe ?? null };
    })
    .filter((x) => x.reasons.length > 0)
    .sort((a, b) => b.score - a.score);
}

/* ---------- Aktivitas volume (proxy, BUKAN broker/asing) ---------- */
export interface VolumeSignal {
  code: string;
  name: string;
  rvol: number;
  value: number;
  ch: number;
  label: "Volume tinggi + naik" | "Volume tinggi + turun" | "Volume tinggi + datar";
}
export function volumeSignals(rows: IdxRow[], minValue = 2e9, minRvol = 2): VolumeSignal[] {
  return rows
    .filter((r) => r.rvol != null && r.rvol >= minRvol && (r.value ?? 0) >= minValue && r.ch != null)
    .map((r) => ({
      code: r.code,
      name: r.name,
      rvol: r.rvol!,
      value: r.value!,
      ch: r.ch!,
      label: (r.ch! > 1 ? "Volume tinggi + naik" : r.ch! < -1 ? "Volume tinggi + turun" : "Volume tinggi + datar") as VolumeSignal["label"],
    }))
    .sort((a, b) => b.rvol - a.rvol);
}
