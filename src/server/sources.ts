/** Header dan URL bersama untuk sumber data gratis. */

/** COINGECKO_PLAN=pro untuk kunci berbayar (alamat dan header berbeda dari kunci Demo). */
const GECKO_PRO = process.env.COINGECKO_PLAN === "pro";

export function geckoHeaders(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY;
  return key ? { [GECKO_PRO ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: key } : {};
}

export const GECKO = GECKO_PRO ? "https://pro-api.coingecko.com/api/v3" : "https://api.coingecko.com/api/v3";

/** Panggilan JSON-RPC sederhana ke node publik. */
export async function rpc<T>(url: string, method: string, params: unknown[] = []): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`${new URL(url).host} menjawab ${res.status}`);
  const body = (await res.json()) as { result?: T; error?: { message: string } };
  if (body.error) throw new Error(body.error.message);
  return body.result as T;
}
