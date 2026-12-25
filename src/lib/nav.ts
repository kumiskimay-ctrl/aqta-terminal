import {
  Activity, ArrowLeftRight, ArrowUpDown, BarChart3, Bell, Bitcoin, BookOpen, Brain, Calculator, ChartCandlestick,
  Crosshair, Eye, FileCheck2, Fish, FlaskConical, Flame, Globe, Grid3x3, History, Layers, LayoutDashboard,
  LineChart, Microscope, Network, Newspaper, Percent, PieChart, Radar, Radio, Rocket, ScanSearch, Scale, Sigma,
  BrainCircuit, Telescope, Gauge, Wallet, Wrench, Zap, ClipboardList, type LucideIcon,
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
  /** Satu kalimat awam: kelompok ini untuk apa. Dipakai di Peta Fitur dan sebagai petunjuk di halaman. */
  desc?: string;
  entries: NavEntry[];
}

export const isParent = (e: NavEntry): e is NavParent => "children" in e;

const L = (id: string, label: string, href: string, icon?: LucideIcon, desc?: string): NavLink => ({ id, label, href, icon, desc });

export const NAV: NavCategory[] = [
  {
    id: "overview",
    label: "Mulai",
    icon: LayoutDashboard,
    desc: "Titik awal: ringkasan pasar hari ini dan peta semua fitur.",
    entries: [
      L("dashboard", "Dashboard", "/", LayoutDashboard, "Watchlist, chart, berita, penggerak pasar"),
      L("plan", "Sinyal & Trade Plan", "/plan", Crosshair, "Outlook, sinyal, dan rencana masuk, stop, target untuk kripto dan saham"),
      L("fitur", "Peta Fitur", "/fitur", BookOpen, "Semua alat dikelompokkan per tujuan, dengan penjelasan singkat"),
    ],
  },
  {
    id: "markets",
    label: "Pantau Pasar",
    icon: ChartCandlestick,
    desc: "Lihat koin mana yang naik, turun, ramai, dan bagaimana grafiknya.",
    entries: [
      L("movers", "Gainers & Losers", "/markets?tab=movers", ArrowUpDown, "Koin naik dan turun terbesar"),
      L("trending", "Trending", "/markets?tab=trending", Flame, "Koin yang sedang ramai"),
      L("screener", "Screener 300", "/markets?tab=screener", ScanSearch, "300 kripto teratas"),
      L("heatmap", "Heatmap", "/markets?tab=heatmap", Grid3x3, "Peta pasar kripto"),
      L("sectors", "Sektor", "/markets?tab=sectors", PieChart, "Kategori dan sektor kripto"),
      L("charts", "Supercharts", "/charts", LineChart, "Chart penuh, indikator, multi-layout"),
    ],
  },
  {
    id: "derivs",
    label: "Derivatif & Leverage",
    icon: Activity,
    desc: "Posisi leverage trader: funding, open interest, likuidasi, dan opsi. Berguna untuk membaca risiko ramai-ramai.",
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
    label: "Uang Besar & On-Chain",
    icon: Network,
    desc: "Jejak dana besar: whale, dompet, DEX, dan DeFi.",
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
    label: "Riset & Makro",
    icon: FlaskConical,
    desc: "Analisis lebih dalam: Bitcoin, ekonomi global, Quant Lab, dan fundamental protokol.",
    entries: [
      L("bitcoin", "Bitcoin Analytics", "/bitcoin", Bitcoin, "Model harga, on-chain, jaringan"),
      {
        id: "macro",
        label: "Makro",
        icon: Globe,
        children: [
          L("macro-intel", "Intelijen lintas pasar", "/macro?tab=intel", Network, "Rezim, konfluensi, dan korelasi makro, kripto, dan IHSG"),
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
    label: "AI & Sinyal",
    icon: BrainCircuit,
    desc: "Ringkasan dan sinyal otomatis dari AI dan model kuantitatif.",
    entries: [
      L("ai-analyst", "AI Analyst", "/analyst?tab=analyst", Brain, "Verdict LONG/SHORT/WAIT per koin: teknikal dan bukti statistik dalam satu halaman"),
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
    ],
  },
  {
    id: "trading",
    label: "Alat Trading",
    icon: Wrench,
    desc: "Hitung posisi, berlatih tanpa uang nyata, uji strategi, catat jurnal, dan pasang alert.",
    entries: [
      L("calc", "Kalkulator & Risiko", "/tools?tab=calc", Calculator, "Ukuran posisi, risk/reward, likuidasi"),
      L("paper", "Paper Trading", "/tools?tab=paper", FileCheck2, "Latihan tanpa uang nyata"),
      L("backtest", "Backtest", "/tools?tab=backtest", History, "Uji strategi pada data historis"),
      L("journal", "Jurnal", "/tools?tab=journal", BookOpen, "Catatan trading"),
      L("alerts", "Alert Harga", "/tools?tab=alerts", Bell, "Notifikasi harga"),
    ],
  },
];

/**
 * Navigasi AQUANT STOCKS. Setiap tab di halaman /stocks muncul tepat satu kali, dikelompokkan per tujuan.
 * Halaman /stocks membaca daftar tabnya dari sini, jadi menu dan halaman tidak bisa berbeda.
 */
export const STOCKS_NAV: NavCategory[] = [
  {
    id: "s-start",
    label: "Mulai",
    icon: LayoutDashboard,
    desc: "Titik awal: gambaran pasar hari ini, peta fitur, dan status data.",
    entries: [
      L("s-home", "Ringkasan", "/stocks?tab=ringkasan", LayoutDashboard, "Indeks, saham paling bergerak, sektor, dan arus asing dalam satu layar"),
      L("s-plan", "Sinyal & Trade Plan", "/stocks?tab=plan", Crosshair, "Outlook, sinyal beli atau tunggu, dan rencana masuk, stop, target untuk saham dan kripto"),
      L("s-fitur", "Peta Fitur", "/fitur?eco=stocks", BookOpen, "Semua alat dikelompokkan per tujuan, dengan penjelasan singkat"),
      L("s-modules", "Status modul & data", "/stocks?tab=modul", ClipboardList, "Modul mana yang sudah penuh, dan dari mana datanya"),
    ],
  },
  {
    id: "s-market",
    label: "Pantau Pasar",
    icon: BarChart3,
    desc: "Lihat pasar saham hari ini: siapa naik, turun, ramai, dan apa yang memengaruhinya.",
    entries: [
      L("s-screener", "Screener IDX", "/stocks?tab=screener", ScanSearch, "Saring semua saham BEI menurut harga, valuasi, dan performa"),
      L("s-movers", "Top Movers", "/stocks?tab=movers", Flame, "Saham naik dan turun terbesar hari ini"),
      L("s-sektor", "Sektor", "/stocks?tab=sektor", PieChart, "Sektor mana yang memimpin dan mana yang melemah"),
      L("s-volume", "Aktivitas volume", "/stocks?tab=volume", Activity, "Saham dengan volume tak biasa (proksi, bukan data broker)"),
      L("s-grafik", "Grafik", "/stocks?tab=grafik", ChartCandlestick, "Candle, indikator, dan IHSG"),
      L("s-makro", "Makroekonomi", "/stocks?tab=makro", Globe, "Pasar global, indikator ekonomi, kurva yield, kalender"),
      L("s-news", "Berita", "/stocks?tab=berita", Newspaper, "Berita pasar modal dari RSS publik"),
    ],
  },
  {
    id: "s-one",
    label: "Bedah Satu Saham",
    icon: Microscope,
    desc: "Sudah punya satu kode saham? Mulai dari sini untuk menilai bisnis, harga, dan kualitas laporannya.",
    entries: [
      L("s-saham", "Analisis saham", "/stocks?tab=saham", Microscope, "Semua analisis satu saham di satu tempat"),
      L("s-detail", "Detail saham", "/stocks?tab=detail", ScanSearch, "Profil, kuantitatif, fundamental, dan peringkat sektor"),
      L("s-dossier", "Dossier", "/stocks?tab=dossier", FileCheck2, "Satu halaman per emiten: harga, pemilik, grup, arus asing"),
      L("s-nilai", "Penilaian", "/stocks?tab=nilai", Scale, "Rangkuman dari delapan sisi, lengkap dengan risikonya"),
      L("s-lapkeu", "Laporan Keuangan", "/stocks?tab=lapkeu", BarChart3, "Laba, neraca, arus kas per kuartal dengan pemeriksaan kualitas"),
      L("s-val", "Valuasi", "/stocks?tab=valuasi", Calculator, "DCF, reverse DCF, PER/PBV sektor, skenario bear-base-bull"),
      L("s-forensik", "Forensik keuangan", "/stocks?tab=forensik", FileCheck2, "Beneish, Altman, Piotroski: tanda laba kurang sehat"),
    ],
  },
  {
    id: "s-flow",
    label: "Arus Dana & Smart Money",
    icon: ArrowLeftRight,
    desc: "Ke mana uang besar bergerak: asing, broker, dan pemegang besar. Sebagian berupa perkiraan, dan ditandai begitu.",
    entries: [
      L("s-arus", "Arus asing", "/stocks?tab=arus", ArrowLeftRight, "Beli dan jual investor asing per saham"),
      L("s-aliran", "Aliran Dana", "/stocks?tab=aliran", Wallet, "Lonjakan dana masuk dan keluar, ala on-chain"),
      L("s-barang", "Hitung Barang", "/stocks?tab=barang", Layers, "Perkiraan barang yang diakumulasi atau dilepas"),
      L("s-broker", "Broker", "/stocks?tab=broker", Radar, "Transaksi tiap broker dan lonjakannya"),
      L("s-bflow", "Broker Flow", "/stocks?tab=bflow", Crosshair, "Asing vs domestik, fase aliran dana, rotasi"),
      L("s-sinyal", "Bandar & ritel", "/stocks?tab=sinyal", Eye, "Pola akumulasi, distribusi, dan ritel yang ramai"),
      L("s-insider", "Insider Flow", "/stocks?tab=insider", Fish, "Siapa menambah dan melepas di antara pemegang besar"),
    ],
  },
  {
    id: "s-own",
    label: "Pemilik & Grup Usaha",
    icon: Network,
    desc: "Siapa yang memiliki perusahaan, dan perusahaan mana saja yang saling terkait.",
    entries: [
      L("s-kepemilikan", "Struktur pemilik", "/stocks?tab=kepemilikan", Network, "Pemegang ≥1% KSEI: jaringan, treasuri, warkat, perubahan"),
      L("s-pemilik", "Pemilik saham", "/stocks?tab=pemilik", Eye, "Pemegang >5% per saham dan per investor, plus perubahan"),
      L("s-grup", "Peta grup", "/stocks?tab=grup", Grid3x3, "Anak usaha dan hubungan induk-anak antar emiten"),
    ],
  },
  {
    id: "s-ideas",
    label: "Cari Peluang & AI",
    icon: Telescope,
    desc: "Belum punya kode saham? Biarkan sistem menyaring kandidat dan menjelaskan alasannya.",
    entries: [
      L("s-eagle", "Eagle Eye", "/stocks?tab=eagle", Eye, "Saham yang didukung banyak alat sekaligus"),
      L("s-opp", "Opportunity", "/stocks?tab=peluang", Telescope, "Kandidat dengan skor transparan, alasan, dan risiko"),
      L("s-ai-hub", "AI", "/stocks?tab=ai", Brain, "Brief, analis saham, tanya jawab, keterbukaan, aksi korporasi"),
      L("s-narasi", "Narasi vs realitas", "/stocks?tab=narasi", Scale, "Tema yang ramai dibanding bisnis yang nyata"),
      L("s-janji", "Janji manajemen", "/stocks?tab=janji", ClipboardList, "Target manajemen dibanding realisasi"),
      L("s-intel", "Intel lanjutan", "/stocks?tab=intel", Network, "Simulasi skenario makro, lintas emiten, anomali laporan"),
    ],
  },
  {
    id: "s-lab",
    label: "Lab Statistik",
    icon: FlaskConical,
    desc: "Uji apakah sebuah ide benar-benar pernah berhasil, dengan data masa lalu. Untuk yang ingin bukti, bukan firasat.",
    entries: [
      L("s-quant", "Quant", "/stocks?tab=quant", Sigma, "Skor gabungan yang diuji terhadap rata-rata pasar"),
      L("s-faktor", "Riset faktor", "/stocks?tab=faktor", FlaskConical, "Ciri saham mana yang terbukti menang sebulan kemudian"),
      L("s-event", "Event & analog", "/stocks?tab=event", History, "Apa yang biasanya terjadi setelah kejadian tertentu"),
      L("s-winrate", "Win Rate Lab", "/stocks?tab=winrate", Percent, "Win rate asli setup teknikal, dengan vonis ada atau tidaknya edge"),
    ],
  },
  {
    id: "s-tools",
    label: "Alat Trading",
    icon: Wrench,
    desc: "Hitung ukuran posisi, berlatih, dan hitung investasi sendiri.",
    entries: [
      L("s-meja", "Meja Trading", "/stocks?tab=meja", Wrench, "Hitung lot aman, latihan tanpa uang nyata, catat keputusan"),
      L("s-calc", "Kalkulator", "/stocks?tab=kalkulator", Calculator, "Average, rights issue, recovery, dividen, alokasi dana"),
    ],
  },
];

/** Daftar [id, label] semua tab halaman /stocks, urut sesuai menu. Satu-satunya sumber untuk bilah tab. */
export const stocksTabs = (): [string, string][] =>
  STOCKS_NAV.flatMap(links).flatMap((l) => {
    const { path, tab } = hrefParts(l.href);
    return path === "/stocks" && tab ? [[tab, l.label] as [string, string]] : [];
  });

/** Kelompok Stocks yang memuat tab tertentu. */
export const stocksGroupOf = (tab: string): NavCategory | undefined =>
  STOCKS_NAV.find((c) => links(c).some((l) => hrefParts(l.href).path === "/stocks" && hrefParts(l.href).tab === tab));

/** Menu yang aktif mengikuti ekosistem dari alamat halaman. */
export const navFor = (pathname: string): NavCategory[] => (pathname === "/stocks" || pathname.startsWith("/stocks/") ? STOCKS_NAV : NAV);

/** Tab bawaan tiap halaman saat parameter ?tab tidak ada atau tidak dikenal. Harus sama dengan kode halamannya. */
export const DEFAULT_TAB: Record<string, string> = {
  "/stocks": "ringkasan",
  "/markets": "screener",
  "/derivs": "overview",
  "/alerts": "feed",
  "/dex": "trending",
  "/defi": "overview",
  "/wallet": "portfolio",
  "/macro": "intel",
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
