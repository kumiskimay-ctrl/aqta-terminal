import { sinceClose } from "@/lib/stocks/sessionTtl";
import { cached } from "@/server/cache";
import type { Px } from "@/lib/stocks/factorLab";
import { loadFlowDays } from "@/server/flowDaily";
import { unpackDay } from "@/lib/stocks/flowAuto";
import { scanBarang, holdings, gabung, moversOf } from "@/lib/stocks/barang";
import { loadOwners } from "@/server/idxOwners";
import type { FlowRow } from "@/lib/stocks/flowSignals";

/** Hitung Barang untuk seluruh panel, dibagi ke semua pengguna lewat cache. Dipakai halaman Barang, papan sinyal, dan rencana. */
export function loadBarang(px: Px[]) {
  return cached("barang", sinceClose(), async () => {
    const days = (await loadFlowDays().catch(() => [])).map(unpackDay).sort((a, b) => a.date.localeCompare(b.date));
    const m = new Map<string, FlowRow[]>();
    for (const d of days) for (const x of d.rows) { const a = m.get(x.code) ?? []; a.push({ date: d.date, close: x.close, volume: x.volume, value: x.value, freq: x.freq, fBuy: x.fBuy, fSell: x.fSell }); m.set(x.code, a); }
    const own = await loadOwners().catch(() => null);
    const ownIn = (own?.rows ?? []).map((x) => ({ c: x.c, i: x.i, s: x.s, sh: x.sh, pct: x.pct, psh: x.psh, ppct: x.ppct }));
    const hold = holdings(ownIn);
    const mv = moversOf(ownIn);
    const av = new Map(px.map((p) => [p.code, p.vol.slice(-20).reduce((s, x) => s + x, 0) / 20]));
    const rows = gabung(scanBarang(px, m), hold, av, mv).sort((a, b) => Math.abs(b.val20) - Math.abs(a.val20));
    return { rows, flowDays: days.length, ownerDate: own?.date ?? null, withOwners: rows.filter((x) => x.hold).length, asOf: Date.now() };
  });
}
