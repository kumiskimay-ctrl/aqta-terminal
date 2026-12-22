import { rSaddEx, rSmembers } from "./redis";
import type { WhaleEvent } from "./whales";

/**
 * Riwayat whale yang direkam sendiri (event ≥ $1M) per hari di Redis, dipertahankan 35 hari.
 * Tidak ada sumber gratis berhistori, jadi riwayat mulai terkumpul sejak perekaman aktif.
 */
export const HIST_MIN_USD = 1_000_000;
const TTL = 35 * 86_400;
const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);
const keyOf = (day: string) => `whale:hist:${day}`;

const recorded = new Set<string>();
export function persistWhaleEvent(e: WhaleEvent): void {
  if (e.usd < HIST_MIN_USD || recorded.has(e.id)) return;
  recorded.add(e.id);
  if (recorded.size > 5000) recorded.clear();
  const slim = { id: e.id, kind: e.kind, t: e.t, coin: e.coin, side: e.side, usd: Math.round(e.usd), price: e.price, venue: e.venue, title: e.title.slice(0, 160), flow: e.flow, action: e.action, cex: e.cex };
  void rSaddEx(keyOf(dayOf(e.t)), JSON.stringify(slim), TTL).catch(() => recorded.delete(e.id));
}

export type HistEvent = Pick<WhaleEvent, "id" | "kind" | "t" | "coin" | "side" | "usd" | "price" | "venue" | "title" | "flow" | "action" | "cex">;

export async function whaleHistory(days = 7): Promise<{ events: HistEvent[]; firstDay: string | null; days: number }> {
  const out: HistEvent[] = [];
  const now = Date.now();
  let firstDay: string | null = null;
  for (let i = 0; i < Math.min(35, Math.max(1, days)); i++) {
    const day = dayOf(now - i * 86_400_000);
    const members = await rSmembers(keyOf(day)).catch(() => [] as string[]);
    for (const m of members) {
      try {
        out.push(JSON.parse(m) as HistEvent);
      } catch {
        /* abaikan */
      }
    }
    if (members.length) firstDay = day;
  }
  out.sort((a, b) => b.t - a.t);
  return { events: out, firstDay, days };
}
