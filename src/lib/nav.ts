import {
  Activity, ArrowLeftRight, ArrowUpDown, BarChart3, Bell, Bitcoin, BookOpen, Brain, Calculator, ChartCandlestick,
  Crosshair, Eye, FileCheck2, Fish, FlaskConical, Flame, Globe, Grid3x3, History, Layers, LayoutDashboard,
  LineChart, Microscope, Network, Newspaper, Percent, PieChart, Radar, Radio, Rocket, ScanSearch, Scale, Sigma,
  Sparkles, Gauge, Wallet, Wrench, Zap, ClipboardList, type LucideIcon,
} from "lucide-react";

/**
 * Peta navigasi AQUANT CORE. Satu-satunya sumber untuk sidebar, rail, flyout, dan drawer HP.
 * Setiap tautan mengarah ke route dan tab yang sudah ada; tidak ada route baru dan tidak ada tautan kosong.
 */
export interface NavLink {
  id: string;
  label: string;
  href: string;
  icon?: LucideIcon;
  desc?: string;
}
export interface NavParent {
  id: string;
  label: string;
  icon: LucideIcon;
  children: NavLink[];
}
export type NavEntry = NavLink | NavParent;
export interface NavCategory {
  id: string;
  label: string;
  icon: LucideIcon;
  entries: NavEntry[];
}

export const isParent = (e: NavEntry): e is NavParent => "children" in e;

const L = (id: string, label: string, href: string, icon?: LucideIcon, desc?: string): NavLink => ({ id, label, href, icon, desc });

export const NAV: NavCategory[] = [
  {
    id: "overview",
    label: "Overview",
    icon: LayoutDashboard,
    entries: [
      L("dashboard", "Dashboard", "/", LayoutDashboard, "Watchlist, chart, berita, penggerak pasar"),
      L("movers", "Gainers & Losers", "/markets?tab=movers", ArrowUpDown, "Koin naik dan turun terbesar"),
      L("trending", "Trending", "/markets?tab=trending", Flame, "Koin yang sedang ramai"),
    ],
  },
  {
    id: "markets",
    label: "Markets",
    icon: ChartCandlestick,
    entries: [
      L("screener", "Screener 300", "/markets?tab=screener", ScanSearch, "300 kripto teratas"),
      L("heatmap", "Heatmap", "/markets?tab=heatmap", Grid3x3, "Peta pasar kripto"),
      L("sectors", "Sektor", "/markets?tab=sectors", PieChart, "Kategori dan sektor kripto"),
      L("charts", "Supercharts", "/charts", LineChart, "Chart penuh, indikator, multi-layout"),
    ],
  },
  {
    id: "derivs",
    label: "Derivatives",
    icon: Activity,
    entries: [
      L("derivs-overview", "Ringkasan & Long/Short", "/derivs?tab=overview", Gauge, "OI, long/short, taker per koin"),
      L("derivs-funding", "Funding & Open Interest", "/derivs?tab=funding", Percent, "Lintas bursa"),
      L("derivs-heatmap", "Heatmap Likuidasi", "/derivs?tab=heatmap", Radar, "Zona likuidasi"),
      L("derivs-liq", "Likuidasi", "/derivs?tab=liq", Zap, "Likuidasi real-time"),
      L("derivs-options", "Opsi (Deribit)", "/derivs?tab=options", Sigma, "Opsi BTC dan ETH"),
    ],
  },
  {
    id: "onchain",
    label: "On-Chain & Ecosystem",
    icon: Network,
    entries: [
      {
        id: "whale",
        label: "Whale",
        icon: Fish,
        children: [
          L("whale-feed", "Live Whale Feed", "/alerts?tab=feed", Radio, "Trade besar, posisi, transfer on-chain"),
          L("whale-positions", "Posisi Whale", "/alerts?tab=positions", Eye, "Posisi terbuka Hyperliquid"),
          L("whale-memes", "Radar Memecoin", "/alerts?tab=memes", Rocket, "Memecoin yang mulai bergerak"),
        ],
      },
      {
        id: "wallet",
        label: "Wallet & Explorer",
        icon: Wallet,
        children: [
          L("wallet-portfolio", "Portofolio", "/wallet?tab=portfolio"),
          L("wallet-explorer", "Explorer tx & alamat", "/wallet?tab=explorer"),
          L("wallet-watch", "Pantau wallet whale", "/wallet?tab=watch"),
          L("wallet-flow", "On-Chain Flow", "/wallet?tab=flow"),
        ],
      },
      {
        id: "dex",
        label: "DEX",
        icon: ArrowLeftRight,
        children: [
          L("dex-alpha", "Alpha Scanner", "/dex?tab=alpha"),
          L("dex-trending", "Trending", "/dex?tab=trending"),
          L("dex-new", "Pool baru", "/dex?tab=new"),
          L("dex-top", "Volume teratas", "/dex?tab=top"),
          L("dex-search", "Cari pair", "/dex?tab=search"),
        ],
      },
      {
        id: "defi",
        label: "DeFi",
        icon: Layers,
        children: [
          L("defi-overview", "Ringkasan & TVL", "/defi?tab=overview"),
          L("defi-protocol", "Detail protokol", "/defi?tab=protocol"),
          L("defi-yields", "Yield", "/defi?tab=yields"),
          L("defi-stables", "Stablecoin", "/defi?tab=stables"),
          L("defi-dex", "Volume DEX", "/defi?tab=dex"),
        ],
      },
    ],
  },
  {
    id: "research",
    label: "Research",
    icon: FlaskConical,
    entries: [
      L("bitcoin", "Bitcoin Analytics", "/bitcoin", Bitcoin, "Model harga, on-chain, jaringan"),
      {
        id: "macro",
        label: "Makro",
        icon: Globe,
        children: [
          L("macro-markets", "Pasar global", "/macro?tab=markets"),
          L("macro-indicators", "Indikator ekonomi", "/macro?tab=indicators"),
          L("macro-curve", "Kurva yield", "/macro?tab=curve"),
          L("macro-calendar", "Kalender ekonomi", "/macro?tab=calendar"),
        ],
      },
      {
        id: "quant",
        label: "Quant Lab",
        icon: Microscope,
        children: [
          L("quant-start", "Mulai", "/quant?tab=start"),
          L("quant-decision", "Keputusan AI", "/quant?tab=decision"),
          L("quant-momentum", "Tren & Momentum", "/quant?tab=momentum"),
          L("quant-pairs", "Pair Trading", "/quant?tab=pairs"),
          L("quant-carry", "Funding & Basis", "/quant?tab=carry"),
          L("quant-vol", "Risiko & Volatilitas", "/quant?tab=vol"),
          L("quant-micro", "Order Book & Arus", "/quant?tab=micro"),
          L("quant-events", "Studi Peristiwa", "/quant?tab=events"),
          L("quant-lab", "Uji Strategi", "/quant?tab=lab"),
          L("quant-data", "Status Data", "/quant?tab=data"),
        ],
      },
      L("fundamental", "Fundamental", "/defi?tab=fund", BarChart3, "Fees, revenue, dan valuasi protokol"),
    ],
  },
  {
    id: "ai",
    label: "AI Intelligence",
    icon: Sparkles,
    entries: [
      L("ai-analyst", "AI Analyst", "/analyst?tab=analyst", Brain, "Analisis LONG/SHORT per koin"),
      L("ai-scanner", "Signal Scanner", "/analyst?tab=scanner", Crosshair, "Scanner semua pair"),
      {
        id: "intel",
        label: "Market Intelligence",
        icon: Newspaper,
        children: [
          L("intel-brief", "Ringkasan AI", "/analyst?tab=brief"),
          L("intel-buzz", "Buzz & berita influencer", "/alerts?tab=buzz"),
        ],
      },
      L("ai-decision", "Keputusan Quant AI", "/quant?tab=decision", Scale, "Keputusan berbasis model kuantitatif"),
    ],
  },
  {
    id: "trading",
    label: "Trading Desk",
    icon: Wrench,
    entries: [
      L("calc", "Kalkulator & Risiko", "/tools?tab=calc", Calculator, "Ukuran posisi, risk/reward, likuidasi"),
      L("paper", "Paper Trading", "/tools?tab=paper", FileCheck2, "Latihan tanpa uang nyata"),
      L("backtest", "Backtest", "/tools?tab=backtest", History, "Uji strategi pada data historis"),
      L("journal", "Jurnal", "/tools?tab=journal", BookOpen, "Catatan trading"),
      L("alerts", "Alert Harga", "/tools?tab=alerts", Bell, "Notifikasi harga"),
    ],
  },
];

/** Tab bawaan tiap halaman saat parameter ?tab tidak ada atau tidak dikenal. Harus sama dengan kode halamannya. */
/** Navigasi AQUANT STOCKS. Hanya halaman yang benar-benar ada; modul yang belum dibangun terdaftar di tab Status modul. */
export const STOCKS_NAV: NavCategory[] = [
  { id: "s-overview", label: "Overview", icon: LayoutDashboard, entries: [L("s-home", "Ringkasan", "/stocks?tab=ringkasan", LayoutDashboard, "Status ekosistem Stocks")] },
  {
    id: "s-markets",
    label: "Markets",
    icon: BarChart3,
    entries: [
      L("s-screener", "Screener IDX", "/stocks?tab=screener", ScanSearch, "Semua saham BEI: tabel dan heatmap"),
      L("s-grafik", "Grafik saham", "/stocks?tab=grafik", ChartCandlestick, "Candle, indikator, dan IHSG tanpa pindah ke tab crypto"),
      L("s-detail", "Detail saham", "/stocks?tab=detail", Microscope, "Quant, fundamental, valuasi, dan forensik otomatis per emiten"),
      L("s-sektor", "Sektor", "/stocks?tab=sektor", PieChart, "Kekuatan relatif dan valuasi sektor"),
      L("s-own", "Struktur pemilik", "/stocks?tab=kepemilikan", Network, "Pemegang ≥1% KSEI: jaringan pemilik, treasuri, warkat, perubahan posisi"),
      L("s-intel", "Intel lanjutan", "/stocks?tab=intel", Network, "Simulasi skenario makro, lintas emiten, anomali laporan"),
      L("s-arus", "Arus asing", "/stocks?tab=arus", ArrowLeftRight, "Smart money dari Ringkasan Saham IDX"),
      L("s-makro", "Makroekonomi", "/stocks?tab=makro", Globe, "Pasar global, indikator 23 negara, kurva yield, kalender ekonomi"),
      L("s-movers", "Top Movers", "/stocks?tab=movers", Flame, "Top gainer, top loser, dan market scanner"),
      L("s-volume", "Aktivitas volume", "/stocks?tab=volume", Activity, "Volume tak biasa (proksi, bukan broker)"),
    ],
  },
  {
    id: "s-ai",
    label: "AI Intelligence",
    icon: Brain,
    entries: [L("s-ai-hub", "AI Stock Intelligence", "/stocks?tab=ai", Brain, "Brief, analis saham, tanya jawab, keterbukaan, aksi korporasi")],
  },
  {
    id: "s-research",
    label: "Riset",
    icon: Microscope,
    entries: [
      L("s-opp", "Opportunity Finder", "/stocks?tab=peluang", Sparkles, "Kandidat dengan alasan dan risiko"),
      L("s-val", "Valuasi", "/stocks?tab=valuasi", Calculator, "DCF, reverse DCF, multiple, skenario"),
      L("s-forensik", "Forensik keuangan", "/stocks?tab=forensik", FileCheck2, "Beneish, Altman, Piotroski"),
      L("s-janji", "Janji manajemen", "/stocks?tab=janji", ClipboardList, "Target manajemen vs realisasi"),
      L("s-narasi", "Narasi vs realitas", "/stocks?tab=narasi", Scale, "Tema ramai vs bisnis nyata"),
      L("s-calc", "Kalkulator", "/stocks?tab=kalkulator", Calculator, "Average, rights issue, recovery, dividen, alokasi dana"),
      L("s-news", "Berita", "/stocks?tab=berita", Newspaper, "Berita pasar modal dari RSS publik"),
    ],
  },
  { id: "s-roadmap", label: "Modul", icon: ClipboardList, entries: [L("s-modules", "Status modul", "/stocks?tab=modul", ClipboardList, "Modul yang tersedia dan yang belum")] },
];

/** Menu yang aktif mengikuti ekosistem dari alamat halaman. */
export const navFor = (pathname: string): NavCategory[] => (pathname === "/stocks" || pathname.startsWith("/stocks/") ? STOCKS_NAV : NAV);

export const DEFAULT_TAB: Record<string, string> = {
  "/stocks": "ringkasan",
  "/markets": "screener",
  "/derivs": "overview",
  "/alerts": "feed",
  "/dex": "trending",
  "/defi": "overview",
  "/wallet": "portfolio",
  "/macro": "markets",
  "/analyst": "analyst",
  "/quant": "start",
  "/tools": "calc",
};

export function hrefParts(href: string): { path: string; tab: string | null } {
  const [path, qs] = href.split("?");
  return { path, tab: qs ? new URLSearchParams(qs).get("tab") : null };
}

export const links = (cat: NavCategory): NavLink[] => cat.entries.flatMap((e) => (isParent(e) ? e.children : [e]));
export const ALL_LINKS: NavLink[] = NAV.flatMap(links);
const EVERY_LINK: NavLink[] = [...ALL_LINKS, ...STOCKS_NAV.flatMap(links)];

const KNOWN_TABS = new Map<string, Set<string>>();
for (const l of EVERY_LINK) {
  const { path, tab } = hrefParts(l.href);
  if (tab) KNOWN_TABS.set(path, (KNOWN_TABS.get(path) ?? new Set()).add(tab));
}

export function isLinkActive(l: NavLink, pathname: string, tabParam: string | null): boolean {
  const { path, tab: want } = hrefParts(l.href);
  if (pathname !== path) return false;
  if (!want) return true;
  // Halaman jatuh ke tab bawaan bila parameternya kosong atau tidak dikenal; active state harus meniru itu.
  const known = KNOWN_TABS.get(path);
  const current = tabParam && known?.has(tabParam) ? tabParam : DEFAULT_TAB[path];
  return current === want;
}

export interface NavLocation {
  catId: string | null;
  parentId: string | null;
  linkId: string | null;
}

export function locate(pathname: string, tabParam: string | null): NavLocation {
  for (const cat of navFor(pathname))
    for (const e of cat.entries) {
      if (isParent(e)) {
        const hit = e.children.find((c) => isLinkActive(c, pathname, tabParam));
        if (hit) return { catId: cat.id, parentId: e.id, linkId: hit.id };
      } else if (isLinkActive(e, pathname, tabParam)) return { catId: cat.id, parentId: null, linkId: e.id };
    }
  // Halaman detail koin dianggap bagian dari Markets.
  if (pathname.startsWith("/coin/")) return { catId: "markets", parentId: null, linkId: null };
  return { catId: null, parentId: null, linkId: null };
}
