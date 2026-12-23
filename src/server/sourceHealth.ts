import { push, summarizeHealth, type HealthSummary, type Outcome } from "@/lib/sourceHealth";
import { rGet, rSetEx } from "./redis";

const KEY = (id: string) => `aqta:health:${id}:v1`;
const TTL = 14 * 86400;

/** Catat hasil satu panggilan ke sumber. Tidak pernah melempar galat dan tidak menunggu pemanggil. */
export function recordSource(id: string, o: Outcome): void {
  void (async () => {
    try {
      const cur = await rGet(KEY(id)).then((s) => (s ? (JSON.parse(s) as Outcome[]) : [])).catch(() => [] as Outcome[]);
      await rSetEx(KEY(id), JSON.stringify(push(cur, o)), TTL);
    } catch { /* pemantauan tidak boleh mengganggu fitur */ }
  })();
}

export async function readHealth(ids: string[]): Promise<Record<string, HealthSummary>> {
  const out: Record<string, HealthSummary> = {};
  await Promise.all(ids.map(async (id) => {
    const list = await rGet(KEY(id)).then((s) => (s ? (JSON.parse(s) as Outcome[]) : [])).catch(() => [] as Outcome[]);
    out[id] = summarizeHealth(list);
  }));
  return out;
}
