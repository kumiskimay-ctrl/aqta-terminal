import { cached, failure } from "@/server/cache";

/**
 * Makro ala Trading Economics, gratis lewat scanner publik TradingView:
 * kuotasi lintas aset (indeks, valas, komoditas, obligasi, kripto), indikator ekonomi 23 negara,
 * dan kurva yield (sekarang vs 1 bulan vs 1 tahun lalu). Cache 2 menit.
 */
export const dynamic = "force-dynamic";

export interface Quote {
  symbol: string;
  label: string;
  close: number | null;
  ch1d: number | null;
  ch1w: number | null;
  ch1m: number | null;
  chYtd: number | null;
  ch1y: number | null;
  high52: number | null;
  low52: number | null;
  /** Rating teknikal TradingView, −1 (jual kuat) … +1 (beli kuat) */
  rating: number | null;
}
export interface IndicatorCell {
  symbol: string;
  value: number | null;
  previous: number | null;
}
export interface Country {
  code: string;
  name: string;
  flag: string;
  cells: Record<string, IndicatorCell>;
}
export interface CurvePoint {
  tenor: string;
  years: number;
  now: number | null;
  m1: number | null;
  y1: number | null;
}
export interface MacroData {
  at: number;
  stale: boolean;
  groups: { id: string; name: string; quotes: Quote[] }[];
  indicators: { id: string; label: string; unit: string }[];
  countries: Country[];
  curves: { code: string; name: string; points: CurvePoint[] }[];
}

const GROUPS: { id: string; name: string; items: [string, string][] }[] = [
  {
    id: "indices",
    name: "Indeks saham",
    items: [
      ["IDX:COMPOSITE", "IHSG"],
      ["IDX:LQ45", "LQ45"],
      ["SP:SPX", "S&P 500"],
      ["NASDAQ:NDX", "Nasdaq 100"],
      ["DJ:DJI", "Dow Jones"],
      ["TVC:VIX", "VIX (volatilitas)"],
      ["XETR:DAX", "DAX Jerman"],
      ["TVC:UKX", "FTSE 100"],
      ["TVC:NI225", "Nikkei 225"],
      ["TVC:HSI", "Hang Seng"],
      ["SSE:000001", "Shanghai"],
      ["TVC:KOSPI", "KOSPI"],
      ["TVC:STI", "Straits Times"],
      ["NSE:NIFTY", "Nifty 50"],
    ],
  },
  {
    id: "fx",
    name: "Valas",
    items: [
      ["FX_IDC:USDIDR", "USD/IDR"],
      ["TVC:DXY", "Indeks dolar (DXY)"],
      ["FX_IDC:EURIDR", "EUR/IDR"],
      ["FX_IDC:SGDIDR", "SGD/IDR"],
      ["FX_IDC:JPYIDR", "JPY/IDR"],
      ["FX_IDC:CNYIDR", "CNY/IDR"],
      ["FX:EURUSD", "EUR/USD"],
      ["FX:USDJPY", "USD/JPY"],
      ["FX:GBPUSD", "GBP/USD"],
      ["FX:AUDUSD", "AUD/USD"],
      ["FX_IDC:USDCNY", "USD/CNY"],
      ["FX_IDC:USDSGD", "USD/SGD"],
    ],
  },
  {
    id: "commodities",
    name: "Komoditas",
    items: [
      ["TVC:GOLD", "Emas"],
      ["TVC:SILVER", "Perak"],
      ["TVC:PLATINUM", "Platinum"],
      ["NYMEX:CL1!", "Minyak WTI"],
      ["ICEEUR:BRN1!", "Minyak Brent"],
      ["NYMEX:NG1!", "Gas alam"],
      ["ICEEUR:NCF1!", "Batu bara Newcastle"],
      ["MYX:FCPO1!", "CPO (sawit)"],
      ["LME:NI1!", "Nikel LME"],
      ["COMEX:HG1!", "Tembaga"],
      ["CBOT:ZW1!", "Gandum"],
    ],
  },
  {
    id: "bonds",
    name: "Yield obligasi",
    items: [
      ["TVC:US02Y", "AS 2 tahun"],
      ["TVC:US10Y", "AS 10 tahun"],
      ["TVC:US30Y", "AS 30 tahun"],
      ["TVC:ID10Y", "Indonesia 10 tahun"],
      ["TVC:ID05Y", "Indonesia 5 tahun"],
      ["TVC:JP10Y", "Jepang 10 tahun"],
      ["TVC:DE10Y", "Jerman 10 tahun"],
      ["TVC:GB10Y", "Inggris 10 tahun"],
      ["TVC:CN10Y", "Tiongkok 10 tahun"],
    ],
  },
  {
    id: "crypto",
    name: "Kripto",
    items: [
      ["BITSTAMP:BTCUSD", "Bitcoin"],
      ["CRYPTOCAP:TOTAL", "Total market cap"],
      ["CRYPTOCAP:TOTAL2", "Market cap tanpa BTC"],
      ["CRYPTOCAP:OTHERS", "Altcoin di luar top 10"],
      ["CRYPTOCAP:BTC.D", "Dominasi BTC"],
      ["CRYPTOCAP:USDT.D", "Dominasi USDT"],
    ],
  },
];

const INDICATORS = [
  { id: "GDPYY", label: "PDB YoY", unit: "%" },
  { id: "GDPQQ", label: "PDB QoQ", unit: "%" },
  { id: "INTR", label: "Suku bunga", unit: "%" },
  { id: "IRYY", label: "Inflasi YoY", unit: "%" },
  { id: "UR", label: "Pengangguran", unit: "%" },
  { id: "GBP", label: "Neraca anggaran", unit: "% PDB" },
  { id: "GDG", label: "Utang pemerintah", unit: "% PDB" },
  { id: "CAG", label: "Transaksi berjalan", unit: "% PDB" },
  { id: "BOT", label: "Neraca dagang", unit: "USD/mata uang lokal" },
  { id: "RSYY", label: "Penjualan ritel YoY", unit: "%" },
];

const COUNTRIES: [string, string, string][] = [
  ["ID", "Indonesia", "🇮🇩"],
  ["US", "Amerika Serikat", "🇺🇸"],
  ["CN", "Tiongkok", "🇨🇳"],
  ["EU", "Kawasan Euro", "🇪🇺"],
  ["JP", "Jepang", "🇯🇵"],
  ["GB", "Inggris", "🇬🇧"],
  ["DE", "Jerman", "🇩🇪"],
  ["FR", "Prancis", "🇫🇷"],
  ["IN", "India", "🇮🇳"],
  ["KR", "Korea Selatan", "🇰🇷"],
  ["SG", "Singapura", "🇸🇬"],
  ["MY", "Malaysia", "🇲🇾"],
  ["TH", "Thailand", "🇹🇭"],
  ["PH", "Filipina", "🇵🇭"],
  ["VN", "Vietnam", "🇻🇳"],
  ["AU", "Australia", "🇦🇺"],
  ["CA", "Kanada", "🇨🇦"],
  ["CH", "Swiss", "🇨🇭"],
  ["BR", "Brasil", "🇧🇷"],
  ["MX", "Meksiko", "🇲🇽"],
  ["SA", "Arab Saudi", "🇸🇦"],
  ["TR", "Turki", "🇹🇷"],
  ["ZA", "Afrika Selatan", "🇿🇦"],
];

const TENORS: [string, number][] = [
  ["01M", 1 / 12],
  ["03M", 0.25],
  ["06M", 0.5],
  ["01Y", 1],
  ["02Y", 2],
  ["03Y", 3],
  ["05Y", 5],
  ["07Y", 7],
  ["10Y", 10],
  ["20Y", 20],
  ["30Y", 30],
];
const CURVES: [string, string][] = [
  ["US", "Amerika Serikat"],
  ["ID", "Indonesia"],
  ["JP", "Jepang"],
  ["DE", "Jerman"],
  ["GB", "Inggris"],
  ["CN", "Tiongkok"],
];

/** Tenor bulanan TradingView berupa harga T-bill; versi yield-nya berakhiran "Y" (US03MY). */
const curveSymbol = (c: string, t: string) => `TVC:${c}${t}${t.endsWith("M") ? "Y" : ""}`;

const COLS = ["close", "change", "Perf.W", "Perf.1M", "Perf.YTD", "Perf.Y", "price_52_week_high", "price_52_week_low", "Recommend.All"];

async function scan(tickers: string[], columns: string[]) {
  const res = await fetch("https://scanner.tradingview.com/global/scan", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ symbols: { tickers }, columns }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`scanner.tradingview.com menjawab ${res.status}`);
  const body = (await res.json()) as { data: { s: string; d: (number | string | null)[] }[] };
  return new Map(body.data.map((r) => [r.s, r.d.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : null))]));
}

/** Nilai sebelum perubahan persen `pct` */
const before = (v: number | null, pct: number | null) => (v != null && pct != null && pct > -100 ? v / (1 + pct / 100) : null);

export async function GET() {
  try {
    const { value, at, stale } = await cached("macro", 120_000, async () => {
      const quoteTickers = GROUPS.flatMap((g) => g.items.map(([s]) => s));
      const econTickers = COUNTRIES.flatMap(([c]) => INDICATORS.map((i) => `ECONOMICS:${c}${i.id}`));
      const curveTickers = CURVES.flatMap(([c]) => TENORS.map(([t]) => curveSymbol(c, t)));
      const [quotes, econ, curve] = await Promise.all([
        scan(quoteTickers, COLS),
        scan(econTickers, ["close", "change"]),
        scan(curveTickers, ["close", "Perf.1M", "Perf.Y"]),
      ]);
      if (!quotes.size) throw new Error("Scanner TradingView tidak mengembalikan data");
      const groups = GROUPS.map((g) => ({
        id: g.id,
        name: g.name,
        quotes: g.items
          .filter(([s]) => quotes.has(s))
          .map(([symbol, label]) => {
            const [close, ch1d, ch1w, ch1m, chYtd, ch1y, high52, low52, rating] = quotes.get(symbol)!;
            return { symbol, label, close, ch1d, ch1w, ch1m, chYtd, ch1y, high52, low52, rating };
          }),
      }));
      const countries: Country[] = COUNTRIES.map(([code, name, flag]) => ({
        code,
        name,
        flag,
        cells: Object.fromEntries(
          INDICATORS.map((i) => {
            const symbol = `ECONOMICS:${code}${i.id}`;
            const [v, ch] = econ.get(symbol) ?? [null, null];
            return [i.id, { symbol, value: v, previous: before(v, ch) }];
          }),
        ),
      }));
      const curves = CURVES.map(([code, name]) => ({
        code,
        name,
        points: TENORS.filter(([t]) => (curve.get(curveSymbol(code, t))?.[0] ?? 99) < 40).map(([tenor, years]) => {
          const [now, m1, y1] = curve.get(curveSymbol(code, tenor))!;
          return { tenor, years, now, m1: before(now, m1), y1: before(now, y1) };
        }),
      }));
      return { groups, indicators: INDICATORS, countries, curves };
    });
    return Response.json({ ...value, at, stale } satisfies MacroData);
  } catch (error) {
    return failure(error);
  }
}
