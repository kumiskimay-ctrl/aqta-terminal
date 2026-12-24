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
          ["Opsi Deribit", "Opsi BTC dan ETH: open interest per strike, max pain, dan dinding call/put."],
        ],
      },
      {
        title: "On-chain & whale",
        lead: "Jejak uang besar yang bisa dilihat publik.",
        items: [
          ["Live Whale Feed", "Trade besar, posisi, dan transfer on-chain, dirangkum agar tidak berisik."],
          ["Posisi Whale", "Posisi terbuka dompet besar di Hyperliquid."],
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
          ["Makro", "Pasar global, indikator ekonomi, kurva yield, dan kalender ekonomi dengan inti tiap event."],
          ["Quant Lab", "Momentum, pair trading, funding dan basis, volatilitas, order book, studi peristiwa, dan uji strategi."],
          ["Fundamental", "Fee, pendapatan, dan valuasi protokol."],
        ],
      },
      {
        title: "AI",
        lead: "AI hanya menafsirkan data yang sudah diverifikasi.",
        items: [
          ["AI Analyst", "Analisis LONG/SHORT per koin beserta alasannya."],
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
          ["Insider Flow", "Gerak pemegang besar dan orang dalam dari data KSEI."],
          ["Win Rate Lab", "Statistik sinyal yang jujur, tanpa janji hasil pasti."],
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
          ["Arus asing", "Smart money dan aliran asing dari Ringkasan Saham IDX."],
          ["Makroekonomi", "Pasar global, indikator 23 negara, kurva yield, dan kalender ekonomi."],
        ],
      },
      {
        title: "Riset dan penilaian",
        lead: "Menilai perusahaan, bukan sekadar grafiknya.",
        items: [
          ["Detail saham & Dossier", "Semua tentang satu emiten: kuantitatif, fundamental, valuasi, dan forensik."],
          ["Penilaian", "Skor terpadu dari mesin teknikal dan kuantitatif, dengan cakupan data yang ditampilkan."],
          ["Valuasi", "DCF, reverse DCF, multiple, dan skenario."],
          ["Laporan Keuangan", "Laporan resmi IDX per kuartal, ditarik otomatis, tanpa input manual."],
          ["Forensik", "Beneish, Altman, dan Piotroski untuk mendeteksi laporan yang janggal."],
          ["Riset faktor, Quant, Event & analog", "Faktor, volatilitas dan rezim, serta kejadian serupa di masa lalu."],
          ["Janji manajemen & Narasi vs realitas", "Target manajemen lawan realisasi, dan tema ramai lawan bisnis nyata."],
        ],
      },
      {
        title: "Kepemilikan",
        lead: "Siapa sebenarnya di balik sebuah saham.",
        items: [
          ["Pemilik saham", "Pemegang di atas 5% dari data KSEI, beserta perubahannya."],
          ["Struktur pemilik", "Jaringan pemilik, treasuri, dan perubahan posisi."],
          ["Peta grup", "Kelompok usaha dan keterkaitan antar emiten."],
          ["Intel lanjutan", "Simulasi skenario makro, lintas emiten, dan anomali laporan."],
        ],
      },
      {
        title: "AI, berita, dan alat",
        lead: "Pendamping yang menjelaskan, bukan memutuskan.",
        items: [
          ["AI Stock Intelligence", "Brief pasar, analis saham, tanya jawab, keterbukaan informasi, dan aksi korporasi."],
          ["Berita", "Berita pasar modal dari sumber publik, dengan analisis di sampingnya."],
          ["Kalkulator", "Average down, rights issue, recovery, dividen, dan alokasi dana."],
          ["Status modul", "Daftar modul yang sudah dan belum tersedia, apa adanya."],
        ],
      },
    ],
  },
];

const PRINCIPLES: [string, string][] = [
  ["Data publik dan resmi", "Sumber ditampilkan. Tidak ada data tiruan yang dipasang sebagai data pasar."],
  ["Jujur soal batas", "Yang belum tersedia ditandai, dan angka perkiraan diberi label perkiraan."],
  ["AI menafsirkan, bukan mengarang", "AI hanya membaca angka yang sudah dihitung sistem."],
  ["Tanpa ketik dan impor manual", "Data terisi otomatis supaya Anda langsung membaca hasilnya."],
];

export function ToolCatalog() {
  return (
    <div className="w-full max-w-3xl">
      <div className="mb-8">
        <h2 className="text-[26px] font-bold leading-tight tracking-tight sm:text-[32px]">Satu terminal untuk kripto dan saham Indonesia</h2>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-fg-dim">
          Dua ruang kerja dalam satu akun. Berikut semua alat di dalamnya dan apa yang bisa Anda lakukan dengannya.
        </p>
        <ul className="mt-5 grid gap-2 sm:grid-cols-2">
          {PRINCIPLES.map(([t, d]) => (
            <li key={t} className="rounded-xl border border-line/40 bg-surface/50 px-3.5 py-3">
              <p className="text-[13.5px] font-semibold">{t}</p>
              <p className="mt-0.5 text-[12.5px] leading-snug text-fg-dim">{d}</p>
            </li>
          ))}
        </ul>
      </div>

      {ECOS.map((eco) => (
        <section key={eco.id} aria-labelledby={`eco-${eco.id}`} className="mb-10">
          <div className="mb-4 flex items-center gap-3">
            <span className="rounded bg-tick px-2 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em] text-canvas">{eco.id === "crypto" ? "Crypto" : "Stocks"}</span>
            <div>
              <h3 id={`eco-${eco.id}`} className="text-[18px] font-bold leading-tight">{eco.name}</h3>
              <p className="text-[12.5px] text-fg-dim">{eco.tagline}</p>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {eco.groups.map((g) => (
              <article key={g.title} className="rounded-2xl border border-line/40 bg-surface/50 p-4">
                <h4 className="text-[15px] font-semibold">{g.title}</h4>
                <p className="mt-0.5 text-[12.5px] text-fg-dim">{g.lead}</p>
                <ul className="mt-3 flex flex-col gap-2.5">
                  {g.items.map(([n, w]) => (
                    <li key={n} className="flex gap-2.5">
                      <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-tick" />
                      <p className="text-[13px] leading-snug text-fg-dim"><span className="font-semibold text-fg">{n}.</span> {w}</p>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>
      ))}

      <p className="pb-6 text-[12px] leading-relaxed text-fg-faint">
        Semua data, chart, dan sinyal hanya untuk informasi dan edukasi, bukan saran investasi. Periksa sumbernya sebelum mengambil keputusan.
      </p>
    </div>
  );
}
