/** Tipe, penggabungan, dan validasi akun paper trading. Dipakai klien (Paper.tsx) dan server (/api/me/paper). Murni, tanpa efek samping. */
export interface Pos {
  id: number;
  coin: string;
  side: "LONG" | "SHORT";
  qty: number;
  entry: number;
  lev: number;
  margin: number;
  feeOpen: number;
  sl: number | null;
  tp: number | null;
  t: number;
  /** Waktu terakhir SL/TP diubah (ms, naik terus). Dipakai agar perubahan SL/TP tidak tertimpa salinan akun lain. */
  su?: number;
}
export interface Closed {
  id: number;
  coin: string;
  side: "LONG" | "SHORT";
  entry: number;
  exit: number;
  pnl: number;
  /** Margin dan leverage saat posisi dibuka; kosong pada riwayat lama sebelum fitur ROE ada. */
  margin?: number;
  lev?: number;
  reason: string;
  t: number;
  tClose: number;
}
export interface Acct {
  start: number;
  cash: number;
  positions: Pos[];
  history: Closed[];
  /** Waktu perubahan terakhir (ms). Akun dengan rev lebih baru menang untuk saldo dan posisi. */
  rev?: number;
}

export const MAX_HISTORY = 3000;
export const DEFAULT_ACCT: Acct = { start: 10000, cash: 10000, positions: [], history: [] };

const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const optNum = (v: unknown) => (fin(v) ? v : undefined);

/**
 * Gabungkan dua salinan akun. Riwayat tidak pernah berkurang: gabungan (union) berdasarkan id, entri yang sama diambil dari salah satunya.
 * Saldo dan posisi mengikuti salinan dengan rev lebih baru. Posisi yang id-nya sudah ada di riwayat (sudah ditutup di perangkat lain) dibuang.
 */
export function mergeAcct(a: Acct, b: Acct): Acct {
  const newer = (b.rev ?? 0) > (a.rev ?? 0) ? b : a;
  const byId = new Map<number, Closed>();
  for (const h of [...a.history, ...b.history]) if (!byId.has(h.id)) byId.set(h.id, h);
  const history = [...byId.values()].sort((x, y) => y.tClose - x.tClose).slice(0, MAX_HISTORY);
  const closedIds = new Set(history.map((h) => h.id));
  const other = newer === a ? b : a;
  const otherPos = new Map(other.positions.map((p) => [p.id, p]));
  // SL/TP tidak mengubah saldo, jadi digabung per posisi: yang terakhir diubah menang, apa pun salinan akun mana yang lebih baru.
  const positions = newer.positions
    .filter((p) => !closedIds.has(p.id))
    .map((p) => {
      const o = otherPos.get(p.id);
      return o && (o.su ?? 0) > (p.su ?? 0) ? { ...p, sl: o.sl, tp: o.tp, su: o.su } : p;
    });
  return { start: newer.start, cash: newer.cash, positions, history, rev: Math.max(a.rev ?? 0, b.rev ?? 0) };
}

/** Ubah SL/TP satu posisi dan catat waktunya (selalu lebih besar dari sebelumnya, walau jam perangkat mundur). */
export const withSlTp = (p: Pos, sl: number | null, tp: number | null): Pos => ({ ...p, sl, tp, su: Math.max(Date.now(), (p.su ?? 0) + 1) });

/** Nilai rev berikutnya: selalu naik, walau jam perangkat lebih lambat dari salinan akun yang sudah ada. */
export const nextRev = (rev?: number): number => Math.max(Date.now(), (rev ?? 0) + 1);

const COIN = /^[A-Z0-9]{1,15}$/;
function cleanPos(x: unknown): Pos | null {
  const o = x as Partial<Pos> | null;
  if (!o || typeof o !== "object") return null;
  if (!fin(o.id) || typeof o.coin !== "string" || !COIN.test(o.coin) || (o.side !== "LONG" && o.side !== "SHORT")) return null;
  if (![o.qty, o.entry, o.lev, o.margin, o.feeOpen, o.t].every(fin)) return null;
  return { id: o.id, coin: o.coin, side: o.side, qty: o.qty as number, entry: o.entry as number, lev: o.lev as number, margin: o.margin as number, feeOpen: o.feeOpen as number, sl: fin(o.sl) ? o.sl : null, tp: fin(o.tp) ? o.tp : null, t: o.t as number, su: optNum(o.su) };
}
function cleanClosed(x: unknown): Closed | null {
  const o = x as Partial<Closed> | null;
  if (!o || typeof o !== "object") return null;
  if (!fin(o.id) || typeof o.coin !== "string" || !COIN.test(o.coin) || (o.side !== "LONG" && o.side !== "SHORT")) return null;
  if (![o.entry, o.exit, o.pnl, o.t, o.tClose].every(fin)) return null;
  return { id: o.id, coin: o.coin, side: o.side, entry: o.entry as number, exit: o.exit as number, pnl: o.pnl as number, margin: optNum(o.margin), lev: optNum(o.lev), reason: typeof o.reason === "string" ? o.reason.slice(0, 60) : "", t: o.t as number, tClose: o.tClose as number };
}

/** Validasi bentuk akun dari luar (klien atau penyimpanan). Mengembalikan null bila bukan akun. Entri rusak dibuang satu per satu, bukan seluruhnya. */
export function cleanAcct(x: unknown): Acct | null {
  const o = x as Partial<Acct> | null;
  if (!o || typeof o !== "object" || !fin(o.start) || !fin(o.cash) || !Array.isArray(o.positions) || !Array.isArray(o.history)) return null;
  if (o.start <= 0 || o.start > 1e9 || o.cash < 0 || o.cash > 1e12) return null;
  return {
    start: o.start,
    cash: o.cash,
    positions: o.positions.slice(0, 100).map(cleanPos).filter((p): p is Pos => p != null),
    history: o.history.slice(0, MAX_HISTORY * 2).map(cleanClosed).filter((h): h is Closed => h != null),
    rev: fin(o.rev) ? o.rev : 0,
  };
}

/** Ringkasan riwayat untuk kartu statistik. */
export function historyStats(h: Closed[]) {
  const n = h.length;
  const wins = h.filter((x) => x.pnl > 0);
  const losses = h.filter((x) => x.pnl < 0);
  const gain = wins.reduce((s, x) => s + x.pnl, 0);
  const loss = -losses.reduce((s, x) => s + x.pnl, 0);
  const roes = h.filter((x) => x.margin && x.margin > 0).map((x) => (x.pnl / (x.margin as number)) * 100);
  return {
    n,
    winRate: n ? (wins.length / n) * 100 : null,
    profitFactor: loss > 0 ? gain / loss : gain > 0 ? Infinity : null,
    avgRoe: roes.length ? roes.reduce((s, v) => s + v, 0) / roes.length : null,
    best: n ? Math.max(...h.map((x) => x.pnl)) : null,
    worst: n ? Math.min(...h.map((x) => x.pnl)) : null,
  };
}

/** Harga likuidasi simulasi: saat rugi mencapai 95% margin (sama dengan aturan penutupan otomatis). */
export const liqPrice = (p: Pos) => (p.side === "LONG" ? p.entry - (p.margin * 0.95) / p.qty : p.entry + (p.margin * 0.95) / p.qty);

/** Format harga dengan jumlah desimal menyesuaikan besar harga, tanpa notasi eksponen (koin berharga sangat kecil seperti PEPE tidak jadi "0"). */
export function px(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "–";
  const a = Math.abs(n);
  const d = a >= 1000 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : a >= 0.0001 ? 8 : 11;
  return n.toLocaleString("en-US", { maximumFractionDigits: d, useGrouping: a >= 1000 });
}

/** Rapikan angka panjang untuk isian formulir (6 angka penting, tanpa notasi eksponen). */
export function tidyPrice(v: string | number | null | undefined): string {
  const n = typeof v === "number" ? v : Number(v);
  if (v == null || v === "" || !Number.isFinite(n) || n <= 0) return v == null ? "" : String(v);
  return Number(n.toPrecision(6)).toLocaleString("en-US", { maximumFractionDigits: 12, useGrouping: false });
}
