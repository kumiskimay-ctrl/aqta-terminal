/**
 * Pemantauan sumber data: jejak keberhasilan, latensi, dan galat terakhir per sumber. Murni, tanpa I/O.
 * Menyimpan N hasil terakhir per sumber (ring), bukan seluruh histori.
 */
export interface Outcome { at: number; ok: boolean; ms: number; err?: string }
export const RING = 40;

export const push = (list: Outcome[], o: Outcome, cap = RING): Outcome[] => [...list, o].slice(-cap);

export interface HealthSummary {
  samples: number;
  successRate: number | null;
  p50Ms: number | null;
  lastOkAt: number | null;
  lastErrAt: number | null;
  lastErr: string | null;
  /** "sehat" ≥90% berhasil, "terganggu" 50–90%, "mati" <50% atau gagal beruntun; "belum ada data" bila belum pernah dipanggil */
  state: "sehat" | "terganggu" | "mati" | "belum ada data";
}

export function summarizeHealth(list: Outcome[]): HealthSummary {
  if (!list.length) return { samples: 0, successRate: null, p50Ms: null, lastOkAt: null, lastErrAt: null, lastErr: null, state: "belum ada data" };
  const ok = list.filter((x) => x.ok);
  const rate = ok.length / list.length;
  const lat = ok.map((x) => x.ms).sort((a, b) => a - b);
  const lastErr = [...list].reverse().find((x) => !x.ok);
  const lastOk = [...list].reverse().find((x) => x.ok);
  const tail = list.slice(-3);
  const dead = tail.length >= 3 && tail.every((x) => !x.ok);
  return {
    samples: list.length, successRate: rate,
    p50Ms: lat.length ? lat[Math.floor((lat.length - 1) / 2)] : null,
    lastOkAt: lastOk?.at ?? null, lastErrAt: lastErr?.at ?? null, lastErr: lastErr?.err ?? null,
    state: dead || rate < 0.5 ? "mati" : rate < 0.9 ? "terganggu" : "sehat",
  };
}

/** Jalankan fn dengan satu kali ulang untuk galat sementara (jaringan, 5xx, 429). Galat 4xx lain tidak diulang. */
export async function withRetry(fn: () => Promise<Response>, opts: { retries?: number; delayMs?: number } = {}): Promise<Response> {
  const retries = opts.retries ?? 1, delay = opts.delayMs ?? 400;
  let last: unknown;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fn();
      if (res.ok || !(res.status >= 500 || res.status === 429) || i === retries) return res;
      last = new Error(`status ${res.status}`);
    } catch (e) {
      last = e;
      if (i === retries) throw e;
    }
    await new Promise((r) => setTimeout(r, delay * (i + 1)));
  }
  throw last;
}
