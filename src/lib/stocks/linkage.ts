/**
 * Hubungan lintas emiten (pelanggan, pemasok) dan perambatan guncangan antar emiten.
 * Tidak ada sumber terstruktur untuk rantai pasok di data publik gratis, jadi hubungan ekonomi diisi pengguna dari laporan tahunan.
 * Kepemilikan bersama dari KSEI hanya dipakai sebagai kandidat, bukan hubungan ekonomi.
 */
import { normName, type Snapshot } from "./ownership";

export type Kind = "pelanggan" | "pemasok";
/** `from` → `to`: guncangan pada `from` merambat ke `to` dengan bobot `w` (0..1).
 *  pelanggan: from adalah pelanggan `to`; w = porsi pendapatan `to` yang berasal dari `from`; arah dampak searah.
 *  pemasok: from memasok `to`; w = porsi biaya `to` dari `from`; kenaikan harga pasokan merugikan `to` (arah berlawanan). */
export interface Rel { from: string; to: string; kind: Kind; w: number }
export interface Impact { code: string; pct: number; hops: number; via: string }

export function propagate(rels: Rel[], start: string, shockPct: number, maxHops = 3): Impact[] {
  const best = new Map<string, Impact>();
  let frontier: Impact[] = [{ code: start, pct: shockPct, hops: 0, via: start }];
  for (let h = 1; h <= maxHops; h++) {
    const next: Impact[] = [];
    for (const cur of frontier) {
      for (const r of rels) {
        if (r.from !== cur.code || r.to === start) continue;
        const pct = cur.pct * r.w * (r.kind === "pemasok" ? -1 : 1);
        const prev = best.get(r.to);
        if (!prev || Math.abs(pct) > Math.abs(prev.pct)) { const im = { code: r.to, pct, hops: h, via: `${cur.via} → ${r.to}` }; best.set(r.to, im); next.push(im); }
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  return [...best.values()].sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
}

export interface Shared { owner: string; pctA: number; pctB: number; code: string; issuer: string }
/** Emiten lain yang dimiliki pemegang ≥minPct yang sama dengan `code`. Kandidat afiliasi, bukan bukti hubungan usaha. */
export function sharedOwners(snap: Snapshot, code: string, minPct = 10): Shared[] {
  const mine = snap.rows.filter((r) => r.c === code && r.pct >= minPct && (r.type === "CP" || r.type === "ID"));
  const out: Shared[] = [];
  for (const m of mine) {
    const k = normName(m.inv);
    for (const r of snap.rows) if (r.c !== code && r.pct >= minPct && normName(r.inv) === k) out.push({ owner: m.inv, pctA: m.pct, pctB: r.pct, code: r.c, issuer: r.iss });
  }
  return out.sort((a, b) => b.pctB - a.pctB);
}
