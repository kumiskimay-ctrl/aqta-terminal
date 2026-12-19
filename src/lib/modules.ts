import type { IconName } from "@/components/icons";

/** Modul terminal; urutannya = tombol angka 1 sampai 9, lalu 0. */
export const MODULES: { name: string; short: string; href: string; icon: IconName; desc: string }[] = [
  { name: "Launchpad", short: "Home", href: "/", icon: "home", desc: "Watchlist, chart, berita" },
  { name: "Supercharts", short: "Chart", href: "/charts", icon: "candles", desc: "Chart penuh, indikator, multi-layout" },
  { name: "Pasar", short: "Pasar", href: "/markets", icon: "grid", desc: "Screener, heatmap, trending, kategori" },
  { name: "Bitcoin", short: "BTC", href: "/bitcoin", icon: "bitcoin", desc: "Model harga, on-chain, jaringan" },
  { name: "Derivatif", short: "Deriv", href: "/derivs", icon: "pulse", desc: "OI, funding, likuidasi, opsi lintas bursa" },
  { name: "Whale & Alert", short: "Alert", href: "/alerts", icon: "bell", desc: "Posisi whale, trade besar, radar memecoin" },
  { name: "DEX", short: "DEX", href: "/dex", icon: "swap", desc: "Pool trending, token baru, pencarian pair" },
  { name: "DeFi", short: "DeFi", href: "/defi", icon: "layers", desc: "TVL, fees, revenue, yields, stablecoin" },
  { name: "Wallet & Explorer", short: "Wallet", href: "/wallet", icon: "wallet", desc: "Portofolio, tx, alamat, label" },
  { name: "Makro", short: "Makro", href: "/macro", icon: "globe", desc: "Kalender, indeks, yield, FX" },
  { name: "AI Analyst", short: "AI", href: "/analyst", icon: "spark", desc: "LONG/SHORT, scanner semua pair, ringkasan AI" },
  { name: "Quant Engine", short: "Quant", href: "/quant", icon: "flask", desc: "Stat-arb, carry, momentum, volatilitas, backtest walk-forward" },
  { name: "Tools Trading", short: "Tools", href: "/tools", icon: "tools", desc: "Kalkulator, paper trading, backtest, jurnal, alert" },
];

export function moduleFor(pathname: string) {
  return (
    MODULES.find((m) => m.href !== "/" && pathname.startsWith(m.href)) ??
    (pathname.startsWith("/coin") ? MODULES[2] : MODULES[0])
  );
}
