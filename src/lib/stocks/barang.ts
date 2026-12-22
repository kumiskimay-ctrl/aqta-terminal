/**
 * Hitung Barang: perkiraan berapa lot "barang" (saham) yang bersih terserap atau dilepas pelaku besar,
 * dari data NYATA: volume + arah harga harian dan arus asing harian IDX. Ini PERKIRAAN arah volume,
 * bukan data broker: IDX tidak menerbitkan identitas pembeli per saham secara gratis.
 */
import type { Px } from "./factorLab";
import type { FlowRow } from "./flowSignals";

export type BarangLabel = "Menumpuk" | "Melepas" | "Seimbang";
export interface BarangRow {
  code: string; sector: string | null; price: number; label: BarangLabel;
  net20: number; net60: number;           // lot bersih perkiraan (arah volume)
  pct20: number;                          // net20 / total volume 20 hari
  val20: number;                          // nilai Rp perkiraan net20
  foreignLot20: number | null;            // lot bersih asing (data nyata IDX), null bila riwayat kurang
  otherLot20: number | null;              // sisanya (domestik/lainnya) = net20 - asing
  series: { d: string; v: number }[];     // kumulatif lot 60 hari
  strength: number;                       // 0..1
  ret20: number;                          // perubahan harga 20 hari
  agree60: boolean;                       // arah 20 hari sama dengan 60 hari
  foreignAgree: boolean | null;           // arah asing sama dengan arah total
  power: "Kuat" | "Sedang" | "Lemah";
  indikasi: string;                       // arti kombinasi harga dan barang
  note: string;
}
const LOT = 100;
const dateOf = (t: number) => new Date(t > 1e12 ? t : t * 1000).toISOString().slice(0, 10);

export function hitungBarang(p: Px, flow: FlowRow[], minValue = 2e9): BarangRow | null {
  const n = p.c.length; if (n < 70) return null;
  const i = n - 1;
  const dir = (j: number) => { const r = p.c[j] - p.c[j - 1]; return r > 0 ? 1 : r < 0 ? -1 : 0; };
  const lotDay = (j: number) => (dir(j) * p.vol[j]) / LOT;
  const sum = (w: number) => { let s = 0; for (let j = i - w + 1; j <= i; j++) s += lotDay(j); return s; };
  const vol20 = p.vol.slice(i - 19, i + 1).reduce((s, x) => s + x, 0) / LOT;
  if (!(vol20 > 0)) return null;
  const price = p.c[i];
  if (price * (vol20 / 20) * LOT < minValue) return null;
  const net20 = sum(20), net60 = sum(60), pct20 = net20 / vol20;
  const f = flow.slice(-20);
  const foreignLot20 = f.length >= 10 ? f.reduce((s, r) => s + (r.fBuy - r.fSell), 0) / LOT : null;
  const otherLot20 = foreignLot20 == null ? null : net20 - foreignLot20;
  let cum = 0; const series: { d: string; v: number }[] = [];
  for (let j = i - 59; j <= i; j++) { cum += lotDay(j); series.push({ d: dateOf(p.t[j]), v: cum }); }
  const label: BarangLabel = pct20 > 0.15 ? "Menumpuk" : pct20 < -0.15 ? "Melepas" : "Seimbang";
  const agree = Math.sign(net20) === Math.sign(net60) && net20 !== 0;
  const strength = Math.min(1, Math.abs(pct20) / 0.5) * (agree ? 1 : 0.6);
  const note = label === "Seimbang" ? "Volume hari naik dan turun relatif seimbang." : `${label === "Menumpuk" ? "Volume hari naik" : "Volume hari turun"} mendominasi ${Math.abs(pct20 * 100).toFixed(0)}% dari total volume 20 hari${agree ? ", arah sama dengan 60 hari" : ", tetapi tidak searah dengan 60 hari"}.`;
  const ret20 = p.c[i] / p.c[i - 20] - 1;
  const foreignAgree = foreignLot20 == null || label === "Seimbang" ? null : Math.sign(foreignLot20) === Math.sign(net20);
  const confirms = (agree ? 1 : 0) + (foreignAgree ? 1 : 0);
  const power: BarangRow["power"] = label === "Seimbang" ? "Lemah" : Math.abs(pct20) >= 0.3 && confirms >= 1 ? "Kuat" : Math.abs(pct20) >= 0.2 || confirms >= 1 ? "Sedang" : "Lemah";
  const up = ret20 > 0.02, dn = ret20 < -0.02;
  const indikasi = label === "Seimbang" ? "Belum ada pihak yang dominan; tunggu arah yang lebih jelas."
    : label === "Menumpuk" ? (up ? "Harga naik sambil ditumpuk: minat beli sehat, tren didukung volume." : dn ? "Harga turun tetapi barang diserap: kemungkinan ada yang menampung di bawah. Tunggu harga berhenti turun." : "Harga datar tetapi barang diserap: pola penyerapan diam-diam.")
    : (up ? "Harga naik sambil barang dilepas: waspada distribusi, ada yang menjual ke harga tinggi." : dn ? "Harga turun dan barang dilepas: tekanan jual masih berjalan." : "Harga datar tetapi barang dilepas: ada yang keluar pelan-pelan.");
  return { code: p.code, sector: p.sector, price, label, net20, net60, pct20, val20: net20 * LOT * price, foreignLot20, otherLot20, series, strength, ret20, agree60: agree, foreignAgree, power, indikasi, note };
}

export function scanBarang(px: Px[], flowBy: Map<string, FlowRow[]>): BarangRow[] {
  return px.map((p) => hitungBarang(p, flowBy.get(p.code) ?? [])).filter((x): x is BarangRow => !!x);
}

export interface OwnerIn { c: string; i: string; s: "L" | "A" | ""; sh: number; pct: number | null }
export interface Holding { code: string; holders: { i: string; s: string; pct: number; sh: number }[]; lockedPct: number; foreignPct: number; floatPct: number; shares: number | null }
/** Peta pembagian saham dari laporan pemegang >5% (KSEI). Sisa = batas atas saham beredar publik (pemegang 1-5% belum terhitung). */
export function holdings(rows: OwnerIn[]): Map<string, Holding> {
  const m = new Map<string, { i: string; s: string; pct: number; sh: number }[]>();
  for (const r of rows) { if (r.pct == null || !(r.pct > 0)) continue; const a = m.get(r.c) ?? []; const ex = a.find((x) => x.i === r.i); if (ex) { ex.pct = Math.max(ex.pct, r.pct); ex.sh = Math.max(ex.sh, r.sh); } else a.push({ i: r.i, s: r.s, pct: r.pct, sh: r.sh }); m.set(r.c, a); }
  const out = new Map<string, Holding>();
  for (const [code, h] of m) {
    h.sort((a, b) => b.pct - a.pct);
    const locked = Math.min(100, h.reduce((s, x) => s + x.pct, 0));
    const withSh = h.find((x) => x.sh > 0 && x.pct > 0);
    out.set(code, { code, holders: h.slice(0, 6), lockedPct: locked, foreignPct: h.filter((x) => x.s === "A").reduce((s, x) => s + x.pct, 0), floatPct: Math.max(0, 100 - locked), shares: withSh ? (withSh.sh / withSh.pct) * 100 : null });
  }
  return out;
}

export interface BarangFull extends BarangRow { hold: Holding | null; floatShares: number | null; absorbedPctFloat: number | null; daysToAbsorb: number | null; verdict: string; tone: "up" | "down" | "warn" | "dim" }
export function gabung(rows: BarangRow[], hold: Map<string, Holding>, avgVolShares: Map<string, number>): BarangFull[] {
  return rows.map((r) => {
    const h = hold.get(r.code) ?? null;
    const floatShares = h && h.shares ? (h.shares * h.floatPct) / 100 : null;
    const absorbedPctFloat = floatShares && floatShares > 0 ? ((r.net20 * LOT) / floatShares) * 100 : null;
    const av = avgVolShares.get(r.code) ?? 0;
    const daysToAbsorb = floatShares && av > 0 ? floatShares / av : null;
    let verdict = "Belum cukup data pembagian saham.", tone: BarangFull["tone"] = "dim";
    if (h && h.shares) {
      const tight = h.floatPct < 30, acc = r.label === "Menumpuk", rel = r.label === "Melepas";
      if (acc && tight) { verdict = `Barang menipis: pemegang besar menahan ${h.lockedPct.toFixed(0)}% dan volume 20 hari condong ke pembelian.`; tone = "up"; }
      else if (acc) { verdict = `Ada penumpukan; sisa barang beredar masih sekitar ${h.floatPct.toFixed(0)}% (batas atas).`; tone = "up"; }
      else if (rel) { verdict = `Barang sedang dilepas ke pasar; pemegang besar memegang ${h.lockedPct.toFixed(0)}%.`; tone = "down"; }
      else { verdict = `Seimbang; ${h.lockedPct.toFixed(0)}% dipegang pemegang besar, ${h.floatPct.toFixed(0)}% beredar (batas atas).`; tone = "warn"; }
    }
    return { ...r, hold: h, floatShares, absorbedPctFloat, daysToAbsorb, verdict, tone };
  });
}
