import { cached } from "./cache";

/** Kalender ekonomi diambil di server (tidak bergantung pada widget di browser), dinormalisasi, dan di-cache. */

export interface CalEvent {
  id: string;
  ts: number;
  country: string;
  title: string;
  period: string | null;
  /** -1 rendah, 0 sedang, 1 tinggi */
  importance: -1 | 0 | 1;
  actual: string | null;
  forecast: string | null;
  previous: string | null;
}
export interface CalData {
  at: number;
  stale: boolean;
  from: number;
  to: number;
  events: CalEvent[];
}

const COUNTRIES = "ID,US,CN,EU,DE,FR,IT,ES,GB,JP,KR,SG,MY,TH,PH,IN,AU,NZ,HK,TW,VN,CA,CH,BR,MX,TR,ZA,SA,RU";

const num = (v: unknown): number | null => {
  const x = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(x) ? x : null;
};
function fmtVal(v: unknown, unit: unknown, scale: unknown): string | null {
  const x = num(v);
  if (x === null) return null;
  const s = typeof scale === "string" ? scale : "";
  const u = typeof unit === "string" ? unit : "";
  const body = Math.abs(x) >= 1000 ? x.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(Math.round(x * 1000) / 1000);
  return `${body}${s}${u && u !== "%" ? ` ${u}` : u}`.replace(/\s+$/, "");
}

interface TvEvent {
  id?: string;
  title?: string;
  country?: string;
  period?: string;
  actual?: unknown;
  forecast?: unknown;
  previous?: unknown;
  unit?: string;
  scale?: string;
  importance?: number;
  date?: string;
}

async function primary(from: Date, to: Date): Promise<CalEvent[]> {
  const url = `https://economic-calendar.tradingview.com/events?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}&countries=${COUNTRIES}`;
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
    headers: { Origin: "https://in.tradingview.com", Referer: "https://in.tradingview.com/", Accept: "application/json", "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" },
  });
  if (!res.ok) throw new Error(`kalender HTTP ${res.status}`);
  const body = (await res.json()) as { result?: TvEvent[] };
  const rows = body.result ?? [];
  const out: CalEvent[] = [];
  for (const e of rows) {
    const ts = e.date ? Date.parse(e.date) : NaN;
    if (!Number.isFinite(ts) || !e.title || !e.country) continue;
    const imp = e.importance === 1 ? 1 : e.importance === 0 ? 0 : -1;
    out.push({ id: String(e.id ?? `${ts}-${e.country}-${e.title}`), ts, country: e.country.toUpperCase(), title: e.title, period: e.period ?? null, importance: imp, actual: fmtVal(e.actual, e.unit, e.scale), forecast: fmtVal(e.forecast, e.unit, e.scale), previous: fmtVal(e.previous, e.unit, e.scale) });
  }
  if (!out.length) throw new Error("kalender kosong");
  return out;
}

const CUR: Record<string, string> = { USD: "US", EUR: "EU", GBP: "GB", JPY: "JP", CNY: "CN", AUD: "AU", NZD: "NZ", CAD: "CA", CHF: "CH" };
async function fallback(from: Date, to: Date): Promise<CalEvent[]> {
  const out: CalEvent[] = [];
  for (const wk of ["thisweek", "nextweek"]) {
    try {
      const res = await fetch(`https://nfs.faireconomy.media/ff_calendar_${wk}.json`, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
      if (!res.ok) continue;
      const rows = (await res.json()) as { title: string; country: string; date: string; impact: string; forecast?: string; previous?: string }[];
      for (const r of rows) {
        const ts = Date.parse(r.date);
        const c = CUR[r.country];
        if (!Number.isFinite(ts) || !c || r.impact === "Holiday" || ts < from.getTime() || ts > to.getTime()) continue;
        out.push({ id: `${ts}-${r.country}-${r.title}`, ts, country: c, title: r.title, period: null, importance: r.impact === "High" ? 1 : r.impact === "Medium" ? 0 : -1, actual: null, forecast: r.forecast || null, previous: r.previous || null });
      }
    } catch {
      /* minggu ini/depan gagal: lanjut */
    }
  }
  if (!out.length) throw new Error("kalender tidak tersedia");
  return out;
}

export async function loadCalendar(): Promise<CalData> {
  const r = await cached("calendar:v1", 10 * 60_000, async () => {
    const day = 86_400_000;
    const start = new Date(Math.floor((Date.now() + 7 * 3_600_000) / day) * day - 7 * 3_600_000 - day); // kemarin 00:00 WIB
    const to = new Date(start.getTime() + 16 * day);
    let events: CalEvent[];
    try {
      events = await primary(start, to);
    } catch {
      events = await fallback(start, to);
    }
    events.sort((a, b) => a.ts - b.ts || b.importance - a.importance);
    return { from: start.getTime(), to: to.getTime(), events };
  });
  return { at: r.at, stale: r.stale, ...r.value };
}
