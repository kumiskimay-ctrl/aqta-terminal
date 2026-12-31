import { cached } from "./cache";
import { sinceClose } from "@/lib/stocks/sessionTtl";
import { CURRENCY_COLUMN, FUND_CANDIDATES, pickFundamentals, type FundResult } from "@/lib/stocks/fundamentals";

const URL_ = () => process.env.IDX_SCAN_URL || "https://scanner.tradingview.com/indonesia/scan";
/** Kolom yang pernah ditolak sumber (dibuang permanen selama proses hidup, dicoba ulang tiap 24 jam). */
let rejected = new Set<string>();
let rejectedAt = Date.now();
export const FUND_DIAG = () => ({ rejected: [...rejected].sort(), since: rejectedAt });

const ALL = [...new Set(Object.values(FUND_CANDIDATES).flat()), CURRENCY_COLUMN] as string[];

/** Ambil nama kolom yang ditolak dari pesan galat screener, mis. `Unknown field "abc"`. */
export function badColumnFrom(msg: string, cols: string[]): string | null {
  const m = msg.match(/["'`]([A-Za-z0-9_.]+)["'`]/);
  if (m && cols.includes(m[1])) return m[1];
  // Pesan tanpa tanda kutip: cari nama kolom mana pun yang disebut.
  return [...cols].sort((a, b) => b.length - a.length).find((c) => msg.includes(c)) ?? null;
}

async function scan(code: string, cols: string[]): Promise<{ ok: true; row: (string | number | null)[] | null } | { ok: false; status: number; msg: string }> {
  const res = await fetch(URL_(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ symbols: { tickers: [`IDX:${code}`] }, columns: cols }),
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) return { ok: false, status: res.status, msg: await res.text().catch(() => "") };
  const body = (await res.json()) as { data?: { d: (string | number | null)[] }[] };
  return { ok: true, row: body.data?.[0]?.d ?? null };
}

/**
 * Fundamental satu emiten. Jika sumber menolak sebuah kolom, kolom itu dibuang lalu permintaan diulang
 * (maks 40 kali), sehingga nama kolom yang salah tidak menjatuhkan seluruh fitur dan tercatat di diagnosa.
 */
export async function loadFundamentals(code: string) {
  return cached(`fund:${code}`, sinceClose(), async (): Promise<{ result: FundResult; requested: string[]; rejected: string[] }> => {
    if (Date.now() - rejectedAt > 24 * 3600_000) { rejected = new Set(); rejectedAt = Date.now(); }
    let cols = ALL.filter((c) => !rejected.has(c));
    for (let attempt = 0; attempt < 40; attempt++) {
      const r = await scan(code, cols);
      if (r.ok) {
        if (!r.row) throw new Error(`Kode ${code} tidak ditemukan di screener.`);
        const hasCur = cols.includes(CURRENCY_COLUMN);
        return { result: pickFundamentals(cols, r.row, hasCur ? CURRENCY_COLUMN : null), requested: cols, rejected: [...rejected] };
      }
      const bad = r.status === 400 ? badColumnFrom(r.msg, cols) : null;
      if (!bad) throw new Error(`screener fundamental menjawab ${r.status}`);
      rejected.add(bad);
      cols = cols.filter((c) => c !== bad);
    }
    throw new Error("Terlalu banyak kolom fundamental ditolak sumber.");
  });
}
