import { NAV, STOCKS_NAV, isParent, links, type NavCategory, type NavLink } from "./nav";

/**
 * Katalog alat untuk halaman login, diturunkan langsung dari menu aplikasi (NAV, STOCKS_NAV), jadi tidak bisa berbeda
 * dengan alat yang benar-benar ada. Nama penyedia data tidak boleh tampil di halaman publik, maka teks dibersihkan di sini.
 */
const SCRUB: [RegExp, string][] = [
  [/\s*\((?:Deribit)\)/gi, ""],
  [/\bDeribit\b/gi, "bursa opsi"],
  [/\bHyperliquid\b/gi, "bursa derivatif"],
  [/\bKSEI\b/g, "data resmi"],
  [/\bRSS publik\b/gi, "sumber publik"],
  [/\bYahoo(?: Finance)?\b/gi, "sumber publik"],
  [/\bCoinGecko\b/gi, "sumber publik"],
  [/\bTradingView\b/gi, "sumber publik"],
  [/\bBinance\b/gi, "bursa"],
  [/\bStockbit\b/gi, "sumber publik"],
];
export const scrub = (s: string): string => SCRUB.reduce((t, [re, to]) => t.replace(re, to), s).replace(/\s{2,}/g, " ").trim();

/** Penjelasan bahasa awam untuk halaman login. Menggantikan deskripsi menu yang berisi istilah teknis; kunci = id menu. */
const PLAIN: Record<string, string> = {
  dashboard: "Halaman awal: daftar pantauan, grafik, berita, dan koin yang paling bergerak.",
  fitur: "Peta semua alat, dikelompokkan menurut tujuan Anda.",
  movers: "Koin yang paling banyak naik dan turun hari ini.",
  trending: "Koin yang sedang ramai dicari dan diperdagangkan.",
  screener: "Tabel 300 koin terbesar yang bisa disaring dan diurutkan.",
  heatmap: "Peta warna seluruh pasar: hijau naik, merah turun.",
  sectors: "Kelompok koin (misalnya AI, game, DeFi) mana yang sedang kuat.",
  charts: "Grafik harga lengkap dengan alat bantu baca.",
  "derivs-overview": "Seberapa banyak trader bertaruh naik (long) atau turun (short).",
  "derivs-funding": "Biaya yang dibayar trader untuk menahan taruhan, dan jumlah taruhan yang masih terbuka.",
  "derivs-heatmap": "Peta harga yang jika disentuh akan memaksa banyak posisi trader ditutup.",
  "derivs-liq": "Posisi trader yang dipaksa tutup karena rugi, saat itu juga.",
  "derivs-options": "Kontrak opsi Bitcoin dan Ethereum: ke harga berapa pasar bertaruh.",
  "whale-feed": "Transaksi dan perpindahan dana milik pemain besar (whale), dirangkum agar tidak berisik.",
  "whale-positions": "Taruhan besar yang sedang dipegang pemain besar.",
  "whale-memes": "Koin meme yang mulai bergerak.",
  bitcoin: "Bitcoin dari berbagai sisi: apakah harganya mahal atau murah, kesehatan jaringan, dan hitung mundur halving.",
  fundamental: "Seberapa besar pendapatan proyek kripto dibanding harganya.",
  "macro-intel": "Menghubungkan kondisi ekonomi dunia, kripto, dan IHSG: apakah searah atau berlawanan, lengkap dengan bukti dan batasnya.",
  "ai-analyst": "Ketik satu koin: grafik harga dan statistik masa lalu digabung menjadi satu penilaian naik, turun, atau tunggu, lengkap dengan rencana masuk, stop, dan target. Ada juga papan sinyal semua koin besar.",
  "ai-scanner": "Memindai semua koin untuk mencari yang sedang menonjol.",
  calc: "Hitung berapa banyak yang boleh dibeli agar kerugian tetap terkendali.",
  paper: "Latihan trading dengan uang simulasi.",
  backtest: "Uji sebuah strategi pada harga masa lalu: apakah dulu untung?",
  journal: "Catatan keputusan trading Anda sendiri.",
  alerts: "Pemberitahuan saat harga atau kejadian penting terjadi.",
  "s-home": "Ikhtisar bursa hari ini: indeks, saham paling bergerak, sektor, dan investor asing.",
  "s-fitur": "Peta semua alat, dikelompokkan menurut tujuan Anda.",
  "s-modules": "Status dan sumber data tiap modul, dalam satu daftar.",
  "s-screener": "Saring semua saham bursa berdasarkan harga, kemurahan, dan kinerja.",
  "s-movers": "Saham yang paling banyak naik dan turun hari ini.",
  "s-sektor": "Kelompok usaha mana yang sedang kuat dan mana yang lemah.",
  "s-volume": "Saham yang tiba-tiba ramai diperdagangkan.",
  "s-grafik": "Grafik harga lengkap, termasuk IHSG.",
  "s-makro": "Kondisi ekonomi dunia dan jadwal data penting.",
  "s-news": "Berita pasar modal dari sumber publik.",
  "s-saham": "Semua tentang satu saham di satu tempat.",
  "s-detail": "Profil perusahaan, angka kinerja, dan posisinya di antara sesama sektor.",
  "s-dossier": "Satu halaman ringkas per perusahaan: harga, pemilik, grup, dan investor asing.",
  "s-nilai": "Nilai keseluruhan sebuah saham dari delapan sisi, lengkap dengan risikonya.",
  "s-lapkeu": "Laba, utang, dan arus kas tiap kuartal, dengan pemeriksaan apakah angkanya sehat.",
  "s-val": "Perkiraan harga wajar sebuah saham, dibandingkan dengan harga pasar. Bank dinilai dengan cara khusus.",
  "s-forensik": "Tiga pemeriksaan akuntansi untuk menangkap laporan yang tampak bagus tapi mencurigakan.",
  "s-arus": "Berapa banyak investor asing membeli dan menjual tiap saham.",
  "s-aliran": "Saham mana yang sedang dimasuki dan ditinggalkan uang besar.",
  "s-barang": "Perkiraan penumpukan atau pelepasan saham oleh pemain besar.",
  "s-sinyal": "Tanda-tanda saham sedang ditumpuk atau dilepas, dan seberapa ramai investor ritel.",
  "s-insider": "Siapa di antara pemegang saham besar yang menambah atau melepas.",
  "s-kepemilikan": "Siapa saja pemilik 1% atau lebih, dan bagaimana mereka saling terhubung.",
  "s-pemilik": "Pemegang di atas 5% per saham atau per investor, dan perubahannya.",
  "s-grup": "Peta induk dan anak usaha antar perusahaan.",
  "s-selaras": "Membandingkan beberapa alat untuk satu saham: sepakat atau berlawanan.",
  "s-eagle": "Saham yang didukung banyak alat analisis sekaligus.",
  "s-opp": "Daftar saham layak dilirik, lengkap dengan alasan dan risikonya.",
  "s-ai-hub": "Ringkasan pasar, analisis saham, tanya jawab, dan pengumuman perusahaan.",
  "s-narasi": "Cerita yang sedang ramai dibandingkan dengan kenyataan bisnisnya.",
  "s-janji": "Janji manajemen dibandingkan dengan hasil sebenarnya.",
  "s-intel": "Simulasi dampak kejadian ekonomi, pemilik saham yang sama antar perusahaan, dan anomali laporan.",
  "s-quant": "Skor gabungan yang diuji: apakah saham berskor tinggi benar-benar lebih baik dari rata-rata?",
  "s-faktor": "Ciri saham apa yang dulu terbukti menang bulan berikutnya.",
  "s-event": "Apa yang biasanya terjadi setelah kejadian serupa di masa lalu.",
  "s-winrate": "Seberapa sering sebuah pola grafik menang, diuji dengan standar statistik yang ketat.",
  "s-meja": "Hitung jumlah lot yang aman, berlatih tanpa uang nyata, dan catat keputusan.",
  "s-calc": "Hitung rata-rata harga beli, rights issue, dividen, dan pembagian dana.",
};
/** Penjelasan untuk submenu (induk) di halaman login. */
const PLAIN_PARENT: Record<string, string> = {
  Whale: "Memantau pemain besar kripto.",
  "Wallet & Explorer": "Melihat isi dan riwayat dompet kripto di blockchain.",
  DEX: "Bursa kripto tanpa perantara dan koin barunya.",
  DeFi: "Layanan keuangan di blockchain: total dana, bunga, dan stablecoin.",
  Makro: "Ekonomi dunia dan hubungannya dengan pasar.",
  "Quant Lab": "Uji statistik untuk strategi kripto.",
  "Market Intelligence": "Ringkasan pasar dan kabar yang menggerakkan harga.",
};

export interface CatItem { id: string; label: string; desc: string | null; icon: NavLink["icon"] }
export interface CatEntry { parent: string | null; parentDesc: string | null; items: CatItem[] }
/**
 * Pembagian alat dan fitur (setiap tautan menu masuk tepat satu): fitur = halaman pendukung di dalam sebuah kelompok
 * (isi submenu Whale, Wallet, DEX, DeFi, Makro, Market Intelligence) dan halaman panduan/pendukung saham.
 * Sembilan studi Quant Lab dihitung sebagai alat tersendiri.
 */
const TOOL_PARENTS = new Set(["Quant Lab"]);
const SUPPORT_IDS = new Set(["s-home", "s-fitur", "s-modules", "s-meja", "s-calc"]);
export interface CatGroup { id: string; label: string; desc: string; icon: NavCategory["icon"]; entries: CatEntry[]; count: number; tools: number; features: number }
export interface CatEco { id: "crypto" | "stocks"; name: string; tagline: string; groups: CatGroup[]; count: number; tools: number; features: number }

function groupsOf(cats: NavCategory[]): CatGroup[] {
  return cats.map((c) => {
    const entries: CatEntry[] = [];
    const loose: CatItem[] = [];
    for (const e of c.entries) {
      if (isParent(e)) entries.push({ parent: scrub(e.label), parentDesc: PLAIN_PARENT[e.label] ?? null, items: e.children.map((l) => ({ id: l.id, label: scrub(l.label), desc: PLAIN[l.id] ?? (l.desc ? scrub(l.desc) : null), icon: l.icon })) });
      else loose.push({ id: e.id, label: scrub(e.label), desc: PLAIN[e.id] ?? (e.desc ? scrub(e.desc) : null), icon: e.icon });
    }
    if (loose.length) entries.unshift({ parent: null, parentDesc: null, items: loose });
    const isFeature = (e: CatEntry, i: CatItem) => (e.parent ? !TOOL_PARENTS.has(e.parent) : SUPPORT_IDS.has(i.id));
    const features = entries.reduce((n, e) => n + e.items.filter((i) => isFeature(e, i)).length, 0);
    const tools = entries.reduce((n, e) => n + e.items.length, 0) - features;
    return { id: c.id, label: scrub(c.label), desc: scrub(c.desc ?? ""), icon: c.icon, entries, count: links(c).length, tools, features };
  });
}

const make = (id: CatEco["id"], name: string, tagline: string, cats: NavCategory[]): CatEco => {
  const groups = groupsOf(cats);
  return { id, name, tagline, groups, count: groups.reduce((n, g) => n + g.count, 0), tools: groups.reduce((n, g) => n + g.tools, 0), features: groups.reduce((n, g) => n + g.features, 0) };
};
export const CATALOG: CatEco[] = [
  make("crypto", "AQUANT CRYPTO", "Pasar kripto, derivatif, on-chain, DeFi, dan makro dalam satu layar", NAV),
  make("stocks", "AQUANT STOCKS", "Saham Bursa Efek Indonesia dari data resmi dan publik", STOCKS_NAV),
];
export const CATALOG_TOTAL = CATALOG.reduce((n, e) => n + e.count, 0);
export const TOOLS_TOTAL = CATALOG.reduce((n, e) => n + e.tools, 0);
export const FEATURES_TOTAL = CATALOG.reduce((n, e) => n + e.features, 0);

export const PLAIN_IDS = Object.keys(PLAIN);
