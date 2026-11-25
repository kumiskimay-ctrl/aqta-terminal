"use client";

import { TvWidget } from "@/components/TvWidget";
import { Panel } from "@/components/ui";

const THEME = { colorTheme: "dark", isTransparent: true, locale: "id", width: "100%", height: "100%" };

const CALENDAR = { ...THEME, importanceFilter: "0,1", countryFilter: "us,id,cn,eu,jp,gb" };

const QUOTES = {
  ...THEME,
  showSymbolLogo: true,
  symbolsGroups: [
    {
      name: "Indeks",
      symbols: [
        { name: "IDX:COMPOSITE", displayName: "IHSG" },
        { name: "FOREXCOM:SPXUSD", displayName: "S&P 500" },
        { name: "FOREXCOM:NSXUSD", displayName: "Nasdaq 100" },
        { name: "FOREXCOM:DJI", displayName: "Dow Jones" },
        { name: "INDEX:NKY", displayName: "Nikkei 225" },
      ],
    },
    {
      name: "Valas & suku bunga",
      symbols: [
        { name: "FX_IDC:USDIDR", displayName: "USD/IDR" },
        { name: "TVC:DXY", displayName: "Indeks dolar" },
        { name: "FX:EURUSD", displayName: "EUR/USD" },
        { name: "FX:USDJPY", displayName: "USD/JPY" },
        { name: "TVC:US10Y", displayName: "Yield AS 10 tahun" },
        { name: "TVC:ID10Y", displayName: "Yield RI 10 tahun" },
      ],
    },
    {
      name: "Komoditas",
      symbols: [
        { name: "TVC:GOLD", displayName: "Emas" },
        { name: "TVC:USOIL", displayName: "Minyak WTI" },
        { name: "TVC:SILVER", displayName: "Perak" },
      ],
    },
    {
      name: "Kripto",
      symbols: [
        { name: "CRYPTOCAP:TOTAL", displayName: "Total market cap" },
        { name: "CRYPTOCAP:BTC.D", displayName: "Dominasi BTC" },
        { name: "CRYPTOCAP:USDT.D", displayName: "Dominasi USDT" },
      ],
    },
  ],
};

const HEATMAP = {
  ...THEME,
  dataSource: "Crypto",
  blockSize: "market_cap_calc",
  blockColor: "change",
  hasTopBar: true,
  isZoomEnabled: true,
  hasSymbolTooltip: true,
};

/** Makro: kalender ekonomi, kuotasi lintas aset, dan heatmap kripto dari widget TradingView. */
export default function MacroPage() {
  return (
    <div className="grid grid-cols-1 gap-1.5 p-1.5 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]">
      <Panel title="Kalender ekonomi" meta="AS, Indonesia, Tiongkok, Eropa, Jepang, Inggris" className="h-[80dvh] lg:h-auto">
        <TvWidget script="embed-widget-events" config={CALENDAR} />
      </Panel>
      <Panel title="Lintas aset" className="h-[80dvh] lg:h-auto">
        <TvWidget script="embed-widget-market-quotes" config={QUOTES} />
      </Panel>
      <Panel title="Heatmap kripto" meta="ukuran = market cap, warna = perubahan" className="h-[80dvh] lg:h-auto">
        <TvWidget script="embed-widget-crypto-coins-heatmap" config={HEATMAP} />
      </Panel>
    </div>
  );
}
