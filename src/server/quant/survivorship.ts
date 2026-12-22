import { rGet, rSetEx } from "../redis";
import { getJson } from "../cache";
import { currentUniverse } from "./data";

/**
 * Survivorship: API gratis tidak menyimpan pair yang sudah mati, jadi universe direkam sendiri per hari
 * (mulai sejak fitur ini aktif). Selisih antar-hari = pair yang hilang; ditambah kontrak non-TRADING di exchangeInfo.
 */
const DAY_TTL = 400 * 86_400;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export interface SurvivorshipInfo {
  recordedDays: number;
  firstDay: string | null;
  /** kontrak perpetual yang sedang tidak TRADING (settling/closed) menurut Binance */
  nonTrading: { symbol: string; status: string }[];
  /** pair yang ada pada rekaman terdahulu tetapi tidak ada lagi di rekaman terbaru */
  disappeared: { symbol: string; lastSeen: string }[];
}

export function diffUniverse(history: { day: string; symbols: string[] }[], nowSymbols: string[]): { symbol: string; lastSeen: string }[] {
  const now = new Set(nowSymbols);
  const last = new Map<string, string>();
  for (const h of [...history].sort((a, b) => a.day.localeCompare(b.day))) for (const s of h.symbols) last.set(s, h.day);
  return [...last].filter(([s]) => !now.has(s)).map(([symbol, lastSeen]) => ({ symbol, lastSeen })).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen));
}

/** Rekam universe hari ini bila belum ada. Aman dipanggil berkali-kali. */
export async function recordUniverse(): Promise<void> {
  const today = dayKey(new Date());
  if (await rGet(`quant:universe:${today}`)) return;
  const uni = await currentUniverse();
  if (!uni.length) return;
  await rSetEx(`quant:universe:${today}`, JSON.stringify(uni.slice(0, 250).map((u) => u.symbol)), DAY_TTL);
}

export async function survivorshipInfo(): Promise<SurvivorshipInfo> {
  const history: { day: string; symbols: string[] }[] = [];
  const now = new Date();
  for (let i = 0; i < 120; i++) {
    const day = dayKey(new Date(now.getTime() - i * 86_400_000));
    const raw = await rGet(`quant:universe:${day}`).catch(() => null);
    if (raw) {
      try {
        history.push({ day, symbols: JSON.parse(raw) as string[] });
      } catch {
        /* abaikan rekaman rusak */
      }
    }
    if (i >= 30 && history.length === 0) break;
  }
  let nonTrading: SurvivorshipInfo["nonTrading"] = [];
  try {
    const info = await getJson<{ symbols: { symbol: string; status: string; contractType: string }[] }>("https://fapi.binance.com/fapi/v1/exchangeInfo");
    nonTrading = info.symbols.filter((s) => s.contractType === "PERPETUAL" && s.status !== "TRADING" && s.status !== "PENDING_TRADING").map((s) => ({ symbol: s.symbol, status: s.status }));
  } catch {
    /* exchangeInfo gagal: hanya rekaman sendiri yang dipakai */
  }
  const latest = history.sort((a, b) => b.day.localeCompare(a.day))[0];
  return {
    recordedDays: history.length,
    firstDay: history.length ? history[history.length - 1].day : null,
    nonTrading,
    disappeared: latest ? diffUniverse(history, latest.symbols).filter((d) => d.lastSeen !== latest.day) : [],
  };
}
