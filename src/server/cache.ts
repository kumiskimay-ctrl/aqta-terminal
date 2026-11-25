/** Cache memori per proses: menahan panggilan ke API gratis agar tidak kena rate limit. */
const store = new Map<string, { at: number; value: unknown }>();

export interface Cached<T> {
  value: T;
  at: number;
  /** true bila sumber gagal dan yang dikirim adalah data lama */
  stale: boolean;
}

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<Cached<T>> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return { value: hit.value as T, at: hit.at, stale: false };
  try {
    const value = await load();
    const at = Date.now();
    store.set(key, { at, value });
    return { value, at, stale: false };
  } catch (error) {
    if (hit) return { value: hit.value as T, at: hit.at, stale: true };
    throw error;
  }
}

export async function getJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { accept: "application/json", ...init.headers },
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} menjawab ${res.status}`);
  return (await res.json()) as T;
}

/** Hasil satu sumber dari Promise.allSettled, atau null bila gagal. */
export function settled<T>(result: PromiseSettledResult<T>): T | null {
  return result.status === "fulfilled" ? result.value : null;
}

export function failure(error: unknown): Response {
  const message = error instanceof Error ? error.message : "sumber data gagal dihubungi";
  return Response.json({ error: message }, { status: 502 });
}
