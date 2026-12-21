import { cached } from "./cache";

/** IHSG dan pasar global dari screener publik TradingView (sumber yang sama dengan halaman Makro). Cache 2 menit. */
const SYMBOLS: [string, string][] = [
  ["IDX:COMPOSITE", "IHSG"],
  ["IDX:LQ45", "LQ45"],
  ["SP:SPX", "S&P 500"],
  ["NASDAQ:NDX", "Nasdaq 100"],
  ["DJ:DJI", "Dow Jones"],
  ["TVC:NI225", "Nikkei 225"],
  ["TVC:HSI", "Hang Seng"],
  ["SSE:000001", "Shanghai"],
  ["FX_IDC:USDIDR", "USD/IDR"],
  ["TVC:DXY", "Indeks dolar (DXY)"],
  ["TVC:USOIL", "Minyak WTI"],
  ["TVC:GOLD", "Emas"],
  ["MYX:FCPO1!", "CPO (sawit)"],
];

export interface GlobalQuote {
  nama: string;
  nilai: number;
  perubahan_persen: number | null;
  satu_bulan_persen: number | null;
  sejak_awal_tahun_persen: number | null;
}

/** null bila sumber gagal: analisis tetap jalan dan keterbatasannya dicantumkan. */
export async function loadGlobalMarket(): Promise<{ quotes: GlobalQuote[]; at: number } | null> {
  try {
    const { value, at } = await cached("ai-global", 120_000, async () => {
      const res = await fetch(process.env.GLOBAL_SCAN_URL || "https://scanner.tradingview.com/global/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ symbols: { tickers: SYMBOLS.map(([s]) => s) }, columns: ["close", "change", "Perf.1M", "Perf.YTD"] }),
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) throw new Error(`screener global menjawab ${res.status}`);
      const body = (await res.json()) as { data: { s: string; d: (number | null)[] }[] };
      const bySymbol = new Map(body.data.map((x) => [x.s, x.d]));
      const r2 = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n * 100) / 100 : null);
      const quotes = SYMBOLS.flatMap(([s, nama]): GlobalQuote[] => {
        const d = bySymbol.get(s);
        const nilai = r2(d?.[0]);
        return nilai == null ? [] : [{ nama, nilai, perubahan_persen: r2(d![1]), satu_bulan_persen: r2(d![2]), sejak_awal_tahun_persen: r2(d![3]) }];
      });
      if (!quotes.length) throw new Error("data global kosong");
      return quotes;
    });
    return { quotes: value, at };
  } catch {
    return null;
  }
}
