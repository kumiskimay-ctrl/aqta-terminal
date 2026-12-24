import { Activity, BarChart3, Brain, ChartCandlestick, Crosshair, Fish, FlaskConical, Microscope, Network, ShieldCheck, BrainCircuit, Wrench, type LucideIcon } from "lucide-react";

/** Daftar lengkap alat AQUANT CORE untuk halaman login. Isinya mengikuti menu yang benar-benar ada di aplikasi. */
type Item = [name: string, what: string];
interface Group { title: string; lead: string; items: Item[] }
interface Eco { id: string; name: string; tagline: string; groups: Group[] }

const ECOS: Eco[] = [
  {
    id: "crypto",
    name: "AQUANT CRYPTO",
    tagline: "Pasar kripto, derivatif, on-chain, DeFi, dan makro dalam satu layar",
    groups: [
      {
        title: "Pasar",
        lead: "Lihat siapa yang naik, turun, dan ramai.",
        items: [
          ["Dashboard", "Watchlist, chart, berita, dan penggerak pasar di satu halaman."],
          ["Gainers & Losers", "Koin naik dan turun terbesar, lengkap dengan kekuatan geraknya."],
          ["Trending", "Koin yang sedang ramai dibicarakan dan diperdagangkan."],
          ["Screener 300", "300 kripto teratas, bisa disaring dan diurutkan sesuka Anda."],
          ["Heatmap & Sektor", "Peta warna seluruh pasar dan kekuatan tiap kategori koin."],
          ["Supercharts", "Chart penuh dengan indikator dan beberapa chart sekaligus."],
        ],
      },
      {
        title: "Derivatif",
        lead: "Tempat posisi besar dan risiko likuidasi terlihat.",
        items: [
          ["Ringkasan & Long/Short", "Open interest, rasio long/short, dan taker per koin."],
          ["Funding & Open Interest", "Pembiayaan dan posisi terbuka lintas bursa."],
          ["Heatmap Likuidasi", "Zona harga tempat likuidasi menumpuk."],
          ["Likuidasi real-time", "Aliran likuidasi yang terjadi sekarang."],
          ["Opsi BTC dan ETH", "Open interest per strike, max pain, dan dinding call/put."],
        ],
      },
      {
        title: "On-chain & whale",
        lead: "Jejak uang besar yang bisa dilihat publik.",
        items: [
          ["Live Whale Feed", "Trade besar, posisi, dan transfer on-chain, dirangkum agar tidak berisik."],
          ["Posisi Whale", "Posisi terbuka dompet besar di bursa derivatif."],
          ["Radar Memecoin", "Memecoin yang baru mulai bergerak."],
          ["Wallet & Explorer", "Portofolio, penelusur transaksi dan alamat, pantauan wallet whale, dan On-Chain Flow."],
          ["DEX", "Alpha Scanner, trending, pool baru, volume teratas, dan pencarian pair."],
          ["DeFi", "TVL, detail protokol, yield, stablecoin, dan volume DEX."],
        ],
      },
      {
        title: "Riset",
        lead: "Dasar untuk menilai, bukan menebak.",
        items: [
          ["Bitcoin Analytics", "Model harga, valuasi siklus, kondisi jaringan, dan hitung mundur halving."],
          ["Makro & Intelijen lintas pasar", "Pasar global, kurva yield, kalender, dan rezim yang menghubungkan makro, kripto, dan IHSG lengkap dengan korelasi yang diuji."],
          ["Quant Lab", "Momentum, pair trading, funding dan basis, volatilitas, order book, studi peristiwa, dan uji strategi."],
          ["Fundamental", "Fee, pendapatan, dan valuasi protokol."],
        ],
      },
      {
        title: "AI",
        lead: "AI hanya menafsirkan data yang sudah diverifikasi.",
        items: [
          ["AI Analyst", "Verdict LONG/SHORT/WAIT per koin dari teknikal, quant, dan konteks pasar (makro, whale, posisi padat), lengkap dengan alasannya."],
          ["Signal Scanner", "Memindai semua pair untuk setup yang menonjol."],
          ["Ringkasan AI", "Rangkuman kondisi pasar yang siap dibaca."],
          ["Buzz & berita influencer", "Pergerakan perhatian dan berita yang bisa menggerakkan harga."],
          ["Keputusan Quant AI", "Kesimpulan dari model kuantitatif dengan alasan yang bisa diperiksa."],
        ],
      },
      {
        title: "Trading desk",
        lead: "Berlatih dan mencatat sebelum memakai uang sungguhan.",
        items: [
          ["Kalkulator & Risiko", "Ukuran posisi, risk/reward, dan harga likuidasi."],
          ["Paper Trading", "Latihan tanpa uang nyata."],
          ["Backtest", "Uji strategi pada data historis."],
          ["Jurnal", "Catatan trading Anda sendiri."],
          ["Alert Harga", "Notifikasi harga, whale, posisi, dan buzz, juga saat browser tertutup."],
        ],
      },
    ],
  },
  {
    id: "stocks",
    name: "AQUANT STOCKS",
    tagline: "Saham Bursa Efek Indonesia dari data resmi dan publik",
    groups: [
      {
        title: "Ide dan sinyal",
        lead: "Dari ribuan saham ke segelintir yang layak dilihat.",
        items: [
          ["Eagle Eye", "Menyaring saham yang didukung banyak sumber independen, dan bilang jujur kalau belum ada."],
          ["Opportunity", "Kandidat saham lengkap dengan alasan dan risikonya."],
          ["Aliran Dana", "Aliran dana ala on-chain: saham mana yang dimasuki dan ditinggalkan uang besar."],
          ["Hitung Barang", "Perkiraan seberapa banyak yang dipegang bandar, dengan batas keyakinan yang jelas."],
          ["Bandar & ritel", "Pola akumulasi, distribusi, dan dominasi ritel per saham."],
          ["Broker & Broker Flow", "Ringkasan broker harian resmi dan arah aliran antar kelompok pelaku."],
          ["Insider Flow", "Gerak pemegang besar dan orang dalam dari data kepemilikan resmi."],
          ["Win Rate Lab", "Statistik sinyal dengan data uji terpisah, biaya, dan koreksi banyak uji. Yang tidak terbukti ditampilkan apa adanya."],
        ],
      },
      {
        title: "Pasar",
        lead: "Gambaran seluruh bursa.",
        items: [
          ["Screener IDX", "Semua saham BEI dalam tabel dan heatmap."],
          ["Grafik", "Candle dan indikator, termasuk IHSG."],
          ["Sektor", "Kekuatan relatif dan valuasi tiap sektor."],
          ["Top Movers", "Top gainer, top loser, dan pemindai pasar."],
          ["Aktivitas volume", "Volume tak biasa sebagai tanda ada yang bergerak."],
          ["Arus asing", "Smart money dan aliran asing dari data harian bursa."],
          ["Makroekonomi", "Pasar global, indikator 23 negara, kurva yield, dan kalender ekonomi."],
        ],
      },
      {
        title: "Riset dan penilaian",
        lead: "Menilai perusahaan, bukan sekadar grafiknya.",
        items: [
          ["Detail saham & Dossier", "Semua tentang satu emiten: kuantitatif, fundamental, valuasi, dan forensik."],
          ["Penilaian", "Skor terpadu dari mesin teknikal dan kuantitatif, dengan cakupan data yang ditampilkan."],
          ["Valuasi", "DCF, reverse DCF, pembanding emiten sepadan, dan skenario. Bank dinilai dengan PBV wajar."],
          ["Laporan Keuangan", "Laporan keuangan resmi per kuartal, ditarik otomatis, tanpa input manual."],
          ["Forensik", "Beneish, Altman, dan Piotroski untuk mendeteksi laporan yang janggal."],
          ["Riset faktor, Quant, Event & analog", "Faktor, volatilitas dan rezim, serta kejadian serupa di masa lalu."],
          ["Janji manajemen & Narasi vs realitas", "Target manajemen lawan realisasi, dan tema ramai lawan bisnis nyata."],
        ],
      },
      {
        title: "Kepemilikan",
        lead: "Siapa sebenarnya di balik sebuah saham.",
        items: [
          ["Pemilik saham", "Pemegang di atas 5% dari data kepemilikan resmi, beserta perubahannya."],
          ["Struktur pemilik", "Jaringan pemilik, treasuri, dan perubahan posisi."],
          ["Peta grup", "Kelompok usaha dan keterkaitan antar emiten."],
          ["Intel lanjutan", "Simulasi skenario makro, lintas emiten, dan anomali laporan."],
        ],
      },
      {
        title: "Trading desk",
        lead: "Berlatih dan berdisiplin sebelum memakai uang sungguhan.",
        items: [
          ["Kalkulator & Risiko", "Hitung jumlah lot dari modal, harga beli, stop loss, dan fee, lengkap dengan rasio untung : rugi."],
          ["Paper Trading", "Akun simulasi Rp100 juta untuk berlatih beli dan jual saham tanpa uang nyata."],
          ["Jurnal", "Catat transaksi dan alasannya supaya bisa belajar dari keputusan sendiri."],
          ["Backtest", "Uji sinyal pada riwayat harga lewat Win Rate Lab, tanpa janji hasil."],
        ],
      },
      {
        title: "AI, berita, dan alat",
        lead: "Pendamping yang menjelaskan, bukan memutuskan.",
        items: [
          ["AI Stock Intelligence", "Brief pasar, analis saham, tanya jawab, keterbukaan informasi, dan aksi korporasi."],
          ["Berita", "Berita pasar modal pilihan, dengan analisis di sampingnya."],
          ["Kalkulator", "Average down, rights issue, recovery, dividen, dan alokasi dana."],
          ["Status modul", "Daftar modul yang sudah dan belum tersedia, apa adanya."],
        ],
      },
    ],
  },
];

const ICON: Record<string, LucideIcon> = {
  Pasar: ChartCandlestick, Derivatif: Activity, "On-chain & whale": Fish, Riset: FlaskConical, AI: BrainCircuit, "Trading desk": Wrench,
  "Ide dan sinyal": Crosshair, "Riset dan penilaian": Microscope, Kepemilikan: Network, "AI, berita, dan alat": Brain,
};

export const TOOL_COUNT = ECOS.reduce((n, e) => n + e.groups.reduce((m, g) => m + g.items.length, 0), 0);

export const PRINCIPLES: [string, string][] = [
  ["Data publik dan resmi", "Tidak ada data tiruan yang dipasang sebagai data pasar."],
  ["Teruji dan jujur soal batas", "Hasil uji memakai data terpisah dan biaya. Yang belum terbukti atau belum tersedia ditandai."],
  ["AI menafsirkan, bukan mengarang", "AI hanya membaca angka yang sudah dihitung sistem."],
  ["Tanpa ketik dan impor manual", "Data terisi otomatis supaya Anda langsung membaca hasilnya."],
];

export function Principles() {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {PRINCIPLES.map(([t, d]) => (
        <li key={t} className="group relative overflow-hidden rounded-2xl border border-line/40 bg-surface/50 p-4 backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-tick/50">
          <ShieldCheck aria-hidden className="mb-2 h-5 w-5 text-tick" />
          <p className="text-[14px] font-semibold">{t}</p>
          <p className="mt-1 text-[12.5px] leading-snug text-fg-dim">{d}</p>
        </li>
      ))}
    </ul>
  );
}

export function ToolCatalog() {
  return (
    <div className="flex flex-col gap-14">
      {ECOS.map((eco) => {
        const n = eco.groups.reduce((m, g) => m + g.items.length, 0);
        return (
          <section key={eco.id} id={`alat-${eco.id}`} aria-labelledby={`eco-${eco.id}`} className="scroll-mt-20">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="rounded bg-tick px-2.5 py-1.5 text-[12px] font-extrabold uppercase tracking-[0.18em] text-canvas">{eco.id === "crypto" ? "Crypto" : "Stocks"}</span>
                <div>
                  <h3 id={`eco-${eco.id}`} className="text-[22px] font-extrabold leading-tight tracking-tight">{eco.name}</h3>
                  <p className="text-[13px] text-fg-dim">{eco.tagline}</p>
                </div>
              </div>
              <p className="text-[13px] font-semibold text-tick">{n} alat dalam {eco.groups.length} kelompok</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {eco.groups.map((g) => {
                const Icon = ICON[g.title] ?? BarChart3;
                return (
                  <article key={g.title} className="group relative overflow-hidden rounded-3xl border border-line/40 bg-surface/50 p-5 backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-tick/50 hover:shadow-[0_20px_50px_-20px_var(--color-tick)]">
                    <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-tick/10 blur-2xl transition duration-500 group-hover:bg-tick/25" />
                    <div className="relative flex items-center gap-3">
                      <span className="grid h-10 w-10 place-items-center rounded-xl bg-tick/15 text-tick ring-1 ring-tick/30"><Icon className="h-5 w-5" aria-hidden /></span>
                      <div>
                        <h4 className="text-[16px] font-bold leading-tight">{g.title}</h4>
                        <p className="text-[12.5px] text-fg-dim">{g.lead}</p>
                      </div>
                    </div>
                    <ul className="relative mt-4 flex flex-col gap-3">
                      {g.items.map(([name, what]) => (
                        <li key={name} className="border-l-2 border-line/60 pl-3 transition group-hover:border-tick/40">
                          <p className="text-[13.5px] font-semibold">{name}</p>
                          <p className="text-[12.5px] leading-snug text-fg-dim">{what}</p>
                        </li>
                      ))}
                    </ul>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export const ECO_COUNTS = ECOS.map((e) => ({ id: e.id, name: e.name, n: e.groups.reduce((m, g) => m + g.items.length, 0) }));
