/** Ambil dari idx.co.id: lewat perantara (IDX_RELAY_URL/IDX_RELAY_KEY, sama seperti fitur berita) bila ada, cadangan langsung. */
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
export const IDX_REFERER = "https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi/";

/** Jalur terakhir yang gagal, untuk pesan galat yang menyebut penyebab sebenarnya (perantara salah kunci vs IDX menolak). */
let diag = "";
export const idxDiag = () => diag;

export async function idxFetch(url: string, accept: string, timeoutMs: number, referer = IDX_REFERER): Promise<Response> {
  if (!url.startsWith("https://www.idx.co.id/")) throw new Error("alamat bukan idx.co.id");
  const relay = process.env.IDX_RELAY_URL;
  const direct = () => fetch(url, { headers: { "user-agent": BROWSER_UA, accept, "accept-language": "id-ID,id;q=0.9", referer }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  const viaRelay = () => fetch(`${relay}?u=${encodeURIComponent(url)}`, { headers: { "x-relay-key": process.env.IDX_RELAY_KEY ?? "" }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  diag = "";
  let res: Response | null = relay ? await viaRelay().catch((e: Error) => { diag = `perantara error: ${e.message}`; return null; }) : await direct();
  if (relay && res && !res.ok) {
    const body = (await res.clone().text().catch(() => "")).replace(/\s+/g, " ").slice(0, 80);
    diag = body.toLowerCase().includes("forbidden") && body.length < 20
      ? `perantara menolak (${res.status} "${body}"): IDX_RELAY_KEY di Vercel kemungkinan tidak sama dengan RELAY_KEY di Worker`
      : `perantara ${res.status}${/just a moment|cloudflare/i.test(body) ? ", IDX memblokir jalur perantara (Cloudflare)" : ` "${body}"`}`;
  }
  if (!res || (relay && !res.ok)) res = await direct();
  return res;
}
