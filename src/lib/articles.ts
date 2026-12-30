/**
 * Artikel edukasi publik (halaman /artikel). Isinya konsep yang tidak berubah menurut hari: cara membaca indikator,
 * batas tiap data, dan cara berpikir tentang risiko. Tidak memuat angka pasar, tidak menyebut penyedia data,
 * dan bukan saran investasi. Hitungan contoh diberi label contoh.
 */
export interface Block {
  h: string;
  p: string[];
  list?: string[];
}
export interface Article {
  slug: string;
  title: string;
  /** Satu atau dua kalimat, dipakai sebagai meta description dan ringkasan di daftar. */
  description: string;
  /** Jawaban singkat di awal artikel, ditulis agar bisa dikutip langsung oleh mesin pencari dan asisten AI. */
  answer: string;
  category: "Kripto" | "Saham" | "Manajemen risiko" | "Riset";
  published: string;
  updated: string;
  minutes: number;
  blocks: Block[];
  faq: [string, string][];
  /** Slug artikel terkait. */
  related: string[];
}

export const ARTICLES: Article[] = [
  {
    slug: "cara-membaca-funding-rate-dan-open-interest",
    title: "Cara membaca funding rate dan open interest di kripto",
    description: "Funding rate dan open interest menunjukkan seberapa ramai dan seberapa berat posisi di pasar futures kripto. Ini cara membacanya dan batasnya.",
    answer: "Funding rate adalah pembayaran berkala antara pemegang posisi long dan short di kontrak perpetual agar harga kontrak tetap dekat harga spot. Open interest adalah total kontrak yang masih terbuka. Keduanya menunjukkan kepadatan posisi, bukan arah harga berikutnya.",
    category: "Kripto",
    published: "2026-12-30",
    updated: "2026-12-30",
    minutes: 5,
    blocks: [
      {
        h: "Apa itu funding rate",
        p: [
          "Kontrak perpetual tidak punya tanggal jatuh tempo, jadi bursa memakai funding rate untuk menjaga harga kontrak tetap dekat dengan harga spot. Pembayarannya terjadi antar trader, bukan ke bursa, dan umumnya dihitung setiap beberapa jam. Interval pastinya berbeda antar bursa, jadi selalu cek aturan bursa yang Anda pakai.",
          "Kalau funding positif, pemegang posisi long membayar pemegang short. Kalau negatif, sebaliknya. Artinya funding positif besar menandakan lebih banyak trader yang bertaruh naik dan rela membayar untuk mempertahankannya.",
        ],
      },
      {
        h: "Apa itu open interest",
        p: ["Open interest (OI) adalah jumlah kontrak yang masih terbuka dan belum ditutup. Volume menghitung semua transaksi yang terjadi, sedangkan OI menghitung posisi yang masih tersisa. OI naik saat ada posisi baru yang dibuka, dan turun saat posisi ditutup atau terlikuidasi."],
      },
      {
        h: "Membaca keduanya bersama",
        p: ["Satu angka jarang cukup. Pasangan yang paling sering dipakai:"],
        list: [
          "Harga naik, OI naik, funding naik: tren didorong posisi baru, tetapi pasar mulai padat di sisi long.",
          "Harga naik, OI turun: kenaikan lebih banyak datang dari penutupan posisi short, bukan dari minat baru.",
          "Harga turun, OI naik, funding negatif: banyak posisi short baru. Kalau harga berbalik naik, short bisa terpaksa ditutup.",
          "Funding sangat tinggi dalam waktu lama: posisi long sudah mahal untuk dipertahankan dan rentan terhadap koreksi tajam.",
        ],
      },
      {
        h: "Batasnya",
        p: [
          "Funding dan OI mengukur kepadatan posisi, bukan arah harga berikutnya. Pasar yang padat bisa tetap padat berminggu-minggu sambil terus naik. Angkanya juga berbeda antar bursa, dan OI tidak memberi tahu siapa yang long atau short, hanya berapa banyak posisi yang terbuka.",
          "Karena itu keduanya paling berguna sebagai konteks risiko: seberapa mudah pasar terguncang kalau harga bergerak melawan posisi mayoritas. Bukan sebagai sinyal beli atau jual berdiri sendiri.",
        ],
      },
    ],
    faq: [
      ["Funding rate positif berarti harga akan naik?", "Tidak. Funding positif hanya berarti pemegang long membayar pemegang short, yaitu lebih banyak posisi long. Itu menunjukkan kepadatan, bukan prediksi arah."],
      ["Apa bedanya open interest dan volume?", "Volume adalah jumlah transaksi yang terjadi dalam periode tertentu. Open interest adalah jumlah kontrak yang masih terbuka pada suatu saat."],
    ],
    related: ["likuidasi-futures-dan-zona-likuidasi", "whale-kripto-apa-yang-bisa-dibaca"],
  },
  {
    slug: "likuidasi-futures-dan-zona-likuidasi",
    title: "Likuidasi di futures kripto: apa itu dan kenapa zonanya diperhatikan",
    description: "Likuidasi terjadi saat margin tidak cukup menahan kerugian posisi berleverage. Pelajari cara kerjanya dan batas membaca zona likuidasi.",
    answer: "Likuidasi adalah penutupan paksa posisi berleverage oleh bursa ketika margin sudah tidak cukup menahan kerugian. Zona likuidasi adalah perkiraan harga tempat banyak posisi akan ditutup paksa, dan sebagian trader memakainya sebagai area yang rawan bergejolak.",
    category: "Kripto",
    published: "2026-12-30",
    updated: "2026-12-30",
    minutes: 5,
    blocks: [
      {
        h: "Bagaimana likuidasi terjadi",
        p: [
          "Saat trading dengan leverage, Anda hanya menaruh sebagian nilai posisi sebagai margin. Semakin besar leverage, semakin tipis jarak antara harga masuk dan harga likuidasi. Kalau harga bergerak melawan posisi sampai margin habis ke batas minimum, bursa menutup posisi itu secara paksa.",
          "Contoh hitungan (ilustrasi, bukan data pasar): posisi long dengan leverage 10x kira-kira habis ketika harga turun sekitar 10 persen dari harga masuk, sebelum memperhitungkan biaya dan aturan margin bursa. Dengan leverage 50x, jaraknya hanya sekitar 2 persen.",
        ],
      },
      {
        h: "Kenapa zona likuidasi diperhatikan",
        p: [
          "Penutupan paksa posisi long berarti pasar menjual, dan penutupan paksa posisi short berarti pasar membeli. Kalau banyak posisi berkumpul di rentang harga yang berdekatan, saat harga menyentuhnya bisa terjadi rangkaian penutupan paksa yang mempercepat gerakan. Itu sebabnya sebagian trader menandai area tersebut sebagai zona yang rawan lonjakan dan pembalikan cepat.",
        ],
      },
      {
        h: "Cara memakainya dengan sehat",
        p: [],
        list: [
          "Anggap zona likuidasi sebagai peta risiko, bukan magnet yang pasti disentuh harga.",
          "Perhatikan bahwa peta itu berupa perkiraan dari asumsi leverage dan harga masuk, sehingga tidak persis.",
          "Letakkan stop loss dengan alasan teknikal, bukan tepat di area yang sama dengan kerumunan trader lain.",
          "Pakai leverage yang cukup rendah sehingga harga likuidasi Anda jauh dari wajar bergeraknya harga.",
        ],
      },
      {
        h: "Batasnya",
        p: ["Data likuidasi menjelaskan apa yang sudah terjadi dan di mana posisi menumpuk, bukan apa yang akan terjadi berikutnya. Likuidasi kecil terjadi terus-menerus dan biasanya tidak berarti. Yang layak dicermati adalah likuidasi berskala besar karena baru itu yang cukup berat untuk menggerakkan harga."],
      },
    ],
    faq: [
      ["Apakah leverage rendah menghindarkan dari likuidasi?", "Leverage rendah menjauhkan harga likuidasi dari harga masuk sehingga posisi lebih tahan terhadap fluktuasi, tetapi tidak menghilangkan risikonya sama sekali."],
      ["Apakah harga pasti menuju zona likuidasi?", "Tidak. Zona likuidasi adalah perkiraan area rawan gejolak, bukan target yang pasti disentuh harga."],
    ],
    related: ["cara-membaca-funding-rate-dan-open-interest", "risk-reward-dan-ukuran-posisi"],
  },
  {
    slug: "whale-kripto-apa-yang-bisa-dibaca",
    title: "Whale kripto: apa yang bisa dan tidak bisa disimpulkan dari transaksi besar",
    description: "Transaksi whale sering dianggap sinyal. Ini yang bisa dibaca dari pergerakan dompet besar dan kesalahan umum dalam menafsirkannya.",
    answer: "Whale adalah pemilik atau trader dengan dana sangat besar. Transaksi besarnya menunjukkan ke mana dana besar bergerak, tetapi tidak menunjukkan niatnya. Memindahkan koin ke bursa, misalnya, bisa berarti akan dijual, tetapi bisa juga hanya pindah dompet.",
    category: "Kripto",
    published: "2026-12-30",
    updated: "2026-12-30",
    minutes: 4,
    blocks: [
      {
        h: "Siapa yang disebut whale",
        p: ["Tidak ada batas resmi. Biasanya istilah ini dipakai untuk dompet atau akun dengan saldo atau posisi yang cukup besar untuk memengaruhi pasar, terutama pada koin dengan likuiditas tipis. Ukurannya relatif terhadap koinnya: nilai yang besar untuk satu koin kecil bisa terlalu kecil untuk menggerakkan koin besar."],
      },
      {
        h: "Dua jenis data whale",
        p: [],
        list: [
          "Transfer on-chain: koin berpindah antar dompet. Bisa dilihat siapa saja karena blockchain bersifat terbuka, tetapi pemilik dompetnya sering tidak diketahui.",
          "Posisi di bursa derivatif: ukuran long atau short sebuah akun besar. Ini lebih dekat ke pandangan arah, tetapi hanya terlihat jika bursa atau platform datanya membukanya.",
        ],
      },
      {
        h: "Kesalahan menafsirkan",
        p: [],
        list: [
          "Koin masuk ke bursa lalu dianggap pasti dijual. Bisa juga untuk jaminan margin, penukaran, atau sekadar pindah dompet milik bursa yang sama.",
          "Koin keluar dari bursa lalu dianggap pasti disimpan jangka panjang. Bisa juga dipindah ke dompet lain untuk dipakai di aplikasi DeFi.",
          "Satu transaksi besar dianggap tren. Yang lebih bermakna adalah pola yang berulang dari banyak dompet dalam periode yang cukup panjang.",
        ],
      },
      {
        h: "Cara memakainya",
        p: ["Perlakukan data whale sebagai konteks tambahan, bukan pemicu entri. Cocokkan dengan hal lain: arah tren harga, funding, open interest, dan kondisi likuiditas. Kalau beberapa hal itu searah, keyakinan Anda naik. Kalau berlawanan, itu tanda untuk menunggu."],
      },
    ],
    faq: [
      ["Apakah mengikuti whale menguntungkan?", "Tidak ada jaminan. Whale juga bisa salah, punya jangka waktu berbeda dari Anda, dan niat transaksinya sering tidak terlihat. Data whale lebih cocok sebagai konteks."],
      ["Di mana transaksi whale bisa dilihat?", "Transfer on-chain bersifat terbuka di blockchain, dan beberapa platform riset merangkumnya. Posisi di bursa derivatif hanya terlihat bila datanya dibuka oleh bursa atau platform tersebut."],
    ],
    related: ["cara-membaca-funding-rate-dan-open-interest", "backtest-kenapa-hasil-bagus-belum-tentu-nyata"],
  },
  {
    slug: "arus-asing-saham-bei-cara-membaca",
    title: "Arus asing di saham BEI: cara membaca net buy dan net sell",
    description: "Net buy dan net sell asing sering dibahas di berita saham. Ini arti angkanya, cara membacanya, dan apa yang tidak bisa disimpulkan.",
    answer: "Arus asing adalah selisih nilai pembelian dan penjualan oleh investor asing di sebuah saham atau di seluruh pasar. Net buy berarti pembelian lebih besar dari penjualan, net sell sebaliknya. Angka ini menunjukkan ke mana dana asing condong bergerak, bukan alasan atau kelanjutannya.",
    category: "Saham",
    published: "2026-12-30",
    updated: "2026-12-30",
    minutes: 4,
    blocks: [
      {
        h: "Apa yang dihitung",
        p: ["Bursa menerbitkan nilai beli dan jual investor asing untuk tiap saham setiap hari bursa. Selisihnya disebut net foreign buy (kalau positif) atau net foreign sell (kalau negatif). Total seluruh saham menjadi gambaran arus asing pasar hari itu."],
      },
      {
        h: "Kenapa diperhatikan",
        p: ["Investor asing sering memegang saham dalam porsi besar, terutama di saham berkapitalisasi besar. Pergerakan dananya bisa memengaruhi harga, dan arus yang konsisten selama beberapa hari bisa menunjukkan perubahan minat yang lebih bermakna daripada satu hari."],
      },
      {
        h: "Cara membacanya dengan hati-hati",
        p: [],
        list: [
          "Lihat polanya selama beberapa hari atau minggu, bukan satu hari.",
          "Bandingkan dengan nilai transaksi total saham itu. Net buy kecil di saham yang sangat likuid tidak berarti banyak.",
          "Cocokkan dengan harga: net buy di saat harga naik berbeda artinya dari net buy di saat harga turun terus.",
          "Perhatikan konteks, misalnya hari pengumuman indeks atau penyeimbangan portofolio, ketika arus bisa besar tanpa ada perubahan pandangan terhadap sahamnya.",
        ],
      },
      {
        h: "Batasnya",
        p: ["Angka bersih tidak memberi tahu siapa yang membeli, kenapa, dan untuk berapa lama. Satu investor asing yang membeli dan satu yang menjual saling meniadakan di angka bersih. Jadi arus asing adalah satu petunjuk, bukan alasan lengkap untuk membeli atau menjual."],
      },
    ],
    faq: [
      ["Apakah net buy asing pasti membuat harga naik?", "Tidak. Harga ditentukan oleh seluruh pembeli dan penjual. Net buy asing hanya salah satu unsurnya."],
      ["Seberapa sering data arus asing diterbitkan?", "Data perdagangan dan porsi asing diterbitkan bursa setiap hari bursa, sehingga bisa dilihat per hari, per minggu, atau per bulan."],
    ],
    related: ["free-float-dan-pemilik-saham-di-atas-5-persen", "menilai-saham-per-pbv-roe"],
  },
  {
    slug: "risk-reward-dan-ukuran-posisi",
    title: "Risk-reward dan ukuran posisi: cara menghitung stop loss dengan benar",
    description: "Ukuran posisi menentukan berapa Anda rugi kalau salah. Pelajari risk-reward, rumus ukuran posisi, dan contoh hitungannya.",
    answer: "Ukuran posisi dihitung dari berapa uang yang rela Anda risikokan per trade, dibagi jarak antara harga masuk dan stop loss. Risk-reward membandingkan potensi untung dengan potensi rugi. Keduanya menentukan ketahanan akun lebih besar daripada seberapa sering tebakan Anda benar.",
    category: "Manajemen risiko",
    published: "2026-12-30",
    updated: "2026-12-30",
    minutes: 6,
    blocks: [
      {
        h: "Mulai dari batas rugi, bukan dari target untung",
        p: ["Banyak trader menentukan berapa banyak yang ingin dibeli, baru memikirkan stop loss. Urutan yang lebih sehat adalah kebalikannya: tentukan dulu berapa persen modal yang rela hilang kalau analisis Anda salah, lalu hitung ukuran posisi dari situ. Banyak trader memakai batas 1 sampai 2 persen modal per trade. Itu kebiasaan umum, bukan aturan, dan Anda yang menentukan batas sesuai toleransi risiko Anda."],
      },
      {
        h: "Rumus ukuran posisi",
        p: ["Ukuran posisi sama dengan uang yang dirisikokan dibagi selisih harga masuk dan harga stop loss."],
      },
      {
        h: "Contoh hitungan (ilustrasi)",
        p: [
          "Modal 100 juta rupiah, risiko per trade 1 persen berarti 1 juta rupiah. Harga masuk 1.000 dan stop loss 950, jadi selisihnya 50 per saham. Ukuran posisi adalah 1.000.000 dibagi 50, yaitu 20.000 saham (200 lot). Kalau stop loss tersentuh, kerugian kira-kira 1 juta rupiah sebelum biaya transaksi. Angka ini hanya contoh hitungan, bukan rekomendasi saham.",
        ],
      },
      {
        h: "Risk-reward",
        p: [
          "Risk-reward membandingkan jarak ke target dengan jarak ke stop loss. Kalau stop loss 50 dan target 100, rasionya 1 banding 2. Dengan rasio itu, Anda bisa tetap impas dalam jangka panjang meski hanya benar sekitar sepertiga dari seluruh trade, sebelum biaya. Semakin kecil rasio, semakin tinggi persentase benar yang dibutuhkan.",
          "Rasio yang bagus di atas kertas tidak berarti apa-apa kalau target tidak realistis. Target sebaiknya mengacu pada level harga yang masuk akal, misalnya area hambatan sebelumnya, bukan sekadar angka yang membuat rasio tampak menarik.",
        ],
      },
      {
        h: "Kesalahan yang sering terjadi",
        p: [],
        list: [
          "Memperlebar stop loss setelah harga mendekat, sehingga rugi yang direncanakan membengkak.",
          "Memakai ukuran posisi yang sama untuk semua trade padahal jarak stop loss berbeda-beda.",
          "Lupa memasukkan biaya transaksi dan selisih harga beli-jual, terutama di saham yang kurang likuid.",
          "Menambah posisi yang sedang rugi tanpa rencana yang jelas.",
        ],
      },
    ],
    faq: [
      ["Berapa persen risiko per trade yang ideal?", "Tidak ada angka ideal yang berlaku untuk semua orang. Banyak trader memakai 1 sampai 2 persen modal, dan semakin kecil modal atau semakin rendah toleransi risiko, semakin kecil angkanya."],
      ["Apa itu risk-reward 1:2?", "Potensi untung dua kali lipat dari potensi rugi. Kalau risikonya 50 poin, targetnya 100 poin."],
    ],
    related: ["likuidasi-futures-dan-zona-likuidasi", "paper-trading-latihan-sebelum-uang-asli"],
  },
  {
    slug: "backtest-kenapa-hasil-bagus-belum-tentu-nyata",
    title: "Backtest: kenapa hasil yang bagus belum tentu bisa diandalkan",
    description: "Backtest bisa menyesatkan kalau salah dibuat. Kenali overfitting, look-ahead bias, biaya transaksi, dan cara uji yang lebih jujur.",
    answer: "Backtest menguji sebuah aturan trading pada data masa lalu. Hasil yang bagus belum tentu berlanjut karena aturannya bisa sekadar menyesuaikan diri dengan data lama (overfitting), memakai informasi yang belum tersedia saat itu (look-ahead), atau mengabaikan biaya transaksi. Uji yang jujur memisahkan data latihan dari data uji.",
    category: "Riset",
    published: "2026-12-30",
    updated: "2026-12-30",
    minutes: 6,
    blocks: [
      {
        h: "Apa itu backtest",
        p: ["Backtest menjalankan aturan masuk dan keluar pada data harga historis untuk melihat bagaimana hasilnya seandainya aturan itu dipakai dulu. Ini cara murah untuk menyingkirkan ide yang jelas buruk, tetapi bukan bukti bahwa sebuah strategi akan menguntungkan ke depan."],
      },
      {
        h: "Jebakan yang paling sering",
        p: [],
        list: [
          "Overfitting: parameter disetel berkali-kali sampai cocok dengan data lama. Hasilnya indah di masa lalu tetapi gagal di data baru. Semakin banyak kombinasi yang dicoba, semakin besar peluang menemukan kombinasi yang untung karena kebetulan.",
          "Look-ahead bias: aturan memakai informasi yang baru diketahui setelah kejadian, misalnya menggunakan harga penutupan hari itu untuk memutuskan beli di harga pembukaan hari yang sama.",
          "Biaya diabaikan: komisi, pajak, dan selisih harga beli-jual bisa menghapus keuntungan strategi yang sering bertransaksi.",
          "Survivorship bias: hanya menguji saham atau koin yang masih ada hari ini, padahal yang bangkrut atau hilang ikut menentukan hasil sebenarnya.",
          "Sampel terlalu sedikit: puluhan trade tidak cukup untuk membedakan kemampuan dari keberuntungan.",
        ],
      },
      {
        h: "Cara menguji lebih jujur",
        p: [],
        list: [
          "Pisahkan data latihan dan data uji. Cari aturan di satu bagian, lalu nilai hanya di bagian yang tidak pernah dipakai untuk menyetel.",
          "Walk-forward: ulangi proses latihan lalu uji pada jendela waktu yang bergeser, supaya aturan diuji di banyak periode dan kondisi pasar.",
          "Masukkan biaya transaksi yang realistis sejak awal.",
          "Bandingkan dengan hasil acak. Kalau strategi tidak jauh lebih baik dari pengacakan, kemungkinan itu kebetulan.",
          "Laporkan juga kegagalannya: penurunan terdalam, rentang waktu rugi, dan jumlah trade.",
        ],
      },
      {
        h: "Cara membaca hasil backtest orang lain",
        p: ["Waspadai hasil yang terlalu mulus, tanpa biaya, dengan sampel kecil, atau tanpa penjelasan cara aturan disusun. Kalau sebuah hasil tidak menunjukkan kapan strateginya gagal, kemungkinan ada yang disembunyikan atau memang belum pernah diuji dengan ketat."],
      },
    ],
    faq: [
      ["Apakah backtest yang untung menjamin untung di masa depan?", "Tidak. Backtest hanya menunjukkan perilaku aturan pada data lampau. Pasar berubah, dan hasil bisa dipengaruhi overfitting, biaya, serta kebetulan."],
      ["Apa itu walk-forward?", "Metode uji di mana aturan disetel pada satu jendela waktu lalu diuji pada jendela berikutnya, kemudian proses digeser maju. Tujuannya menguji aturan di banyak periode, bukan hanya satu."],
    ],
    related: ["paper-trading-latihan-sebelum-uang-asli", "risk-reward-dan-ukuran-posisi"],
  },
  {
    slug: "menilai-saham-per-pbv-roe",
    title: "Menilai saham dengan PER, PBV, dan ROE secara sederhana",
    description: "PER, PBV, dan ROE adalah tiga rasio dasar untuk menilai apakah harga saham wajar. Ini rumus, cara membaca, dan batasnya.",
    answer: "PER membandingkan harga dengan laba per saham, PBV membandingkan harga dengan nilai buku per saham, dan ROE mengukur laba bersih terhadap ekuitas. Ketiganya paling berguna bila dibandingkan dengan saham sejenis dan dengan riwayat perusahaan itu sendiri, bukan dibaca sebagai angka murah atau mahal yang berdiri sendiri.",
    category: "Saham",
    published: "2026-12-30",
    updated: "2026-12-30",
    minutes: 5,
    blocks: [
      {
        h: "PER (price to earnings ratio)",
        p: ["PER sama dengan harga saham dibagi laba bersih per saham. Angkanya menunjukkan berapa kali laba tahunan yang dibayar pasar untuk satu saham. PER rendah bisa berarti murah, tetapi juga bisa berarti pasar menilai laba perusahaan akan turun. PER tinggi bisa berarti mahal, tetapi juga bisa berarti pasar menilai pertumbuhan labanya tinggi. Saham dengan laba negatif tidak punya PER yang bermakna."],
      },
      {
        h: "PBV (price to book value)",
        p: ["PBV sama dengan harga saham dibagi nilai buku (ekuitas) per saham. PBV di bawah 1 artinya harga pasar lebih rendah dari nilai buku, dan itu belum tentu murah kalau aset perusahaan sulit dijual atau labanya rendah. PBV paling sering dipakai untuk bank dan perusahaan yang asetnya berupa aset keuangan."],
      },
      {
        h: "ROE (return on equity)",
        p: ["ROE sama dengan laba bersih dibagi ekuitas. Angkanya menunjukkan seberapa efisien perusahaan menghasilkan laba dari modal pemegang saham. ROE tinggi yang berasal dari utang yang besar berbeda kualitasnya dari ROE tinggi yang berasal dari usaha yang kuat, sehingga lihat juga tingkat utangnya."],
      },
      {
        h: "Cara memakai ketiganya",
        p: [],
        list: [
          "Bandingkan dengan perusahaan di sektor yang sama. Standar wajar bank berbeda dari perusahaan tambang atau ritel.",
          "Bandingkan dengan sejarah perusahaan itu sendiri, misalnya rata-rata beberapa tahun terakhir.",
          "Pakai bersama: PBV rendah dengan ROE tinggi lebih menarik daripada PBV rendah dengan ROE rendah, karena yang kedua mungkin memang pantas murah.",
          "Cek kualitas labanya, apakah berasal dari usaha inti atau dari keuntungan sekali jalan.",
        ],
      },
      {
        h: "Batasnya",
        p: ["Rasio dihitung dari laporan keuangan yang sudah lewat, sedangkan harga bergerak karena ekspektasi masa depan. Rasio yang tampak murah bisa tetap turun, dan yang tampak mahal bisa terus naik. Gunakan rasio untuk menyaring dan membandingkan, lalu baca juga laporan dan kabar perusahaannya."],
      },
    ],
    faq: [
      ["PER berapa yang dianggap murah?", "Tidak ada angka universal. PER dinilai relatif terhadap sektor, pertumbuhan laba, dan riwayat perusahaan itu sendiri."],
      ["Apakah PBV di bawah 1 selalu murah?", "Tidak. Bisa jadi pasar menilai aset perusahaan tidak bernilai penuh atau labanya rendah. Cek juga ROE dan kualitas asetnya."],
    ],
    related: ["free-float-dan-pemilik-saham-di-atas-5-persen", "arus-asing-saham-bei-cara-membaca"],
  },
  {
    slug: "free-float-dan-pemilik-saham-di-atas-5-persen",
    title: "Free float dan pemilik saham di atas 5 persen: kenapa penting dicek",
    description: "Siapa yang memegang saham menentukan seberapa mudah harganya bergerak. Pelajari free float, pemegang di atas 5 persen, dan risiko saham sempit.",
    answer: "Free float adalah porsi saham yang benar-benar beredar di publik dan bisa diperdagangkan. Semakin kecil free float dan semakin terkonsentrasi kepemilikan, semakin mudah harga saham bergerak tajam dengan sedikit transaksi, naik maupun turun, dan semakin sulit keluar saat Anda ingin menjual.",
    category: "Saham",
    published: "2026-12-30",
    updated: "2026-12-30",
    minutes: 4,
    blocks: [
      {
        h: "Apa itu free float",
        p: ["Dari seluruh saham yang tercatat, sebagian dipegang pengendali, afiliasi, atau pihak yang tidak berniat menjual dalam waktu dekat. Sisanya yang beredar di publik disebut free float. Hanya bagian inilah yang benar-benar bisa diperjualbelikan sehari-hari."],
      },
      {
        h: "Kenapa kepemilikan besar penting",
        p: ["Pemegang saham di atas 5 persen wajib dilaporkan dan datanya diterbitkan secara berkala oleh lembaga penyimpanan efek. Dari situ Anda bisa melihat siapa pemegang besar sebuah saham dan seberapa terkonsentrasi kepemilikannya."],
        list: [
          "Konsentrasi tinggi, free float kecil: harga mudah digerakkan oleh sedikit transaksi. Likuiditas bisa tiba-tiba hilang.",
          "Pemegang besar yang menjual perlahan: bisa menekan harga dalam waktu lama.",
          "Pemegang besar yang menambah porsi: bisa menunjukkan keyakinan, tetapi juga bisa sekadar tindakan korporasi.",
        ],
      },
      {
        h: "Cara mengeceknya",
        p: ["Lihat daftar pemegang di atas 5 persen, bandingkan dengan perkiraan free float, dan perhatikan perubahan dari periode ke periode. Cocokkan dengan volume transaksi harian: saham yang free float-nya kecil dan volumenya tipis perlu ukuran posisi yang lebih kecil."],
      },
      {
        h: "Batasnya",
        p: ["Data pemegang di atas 5 persen tidak mencakup pemegang kecil dan baru diperbarui berkala, sehingga ada jeda antara perubahan sebenarnya dan data yang terbit. Gunakan sebagai gambaran struktur, bukan sebagai kabar terbaru."],
      },
    ],
    faq: [
      ["Kenapa saham dengan free float kecil berisiko?", "Karena sedikit saham yang beredar, transaksi kecil pun bisa menggerakkan harga, dan sulit menjual dalam jumlah besar tanpa menekan harga."],
      ["Di mana data pemegang saham di atas 5 persen diterbitkan?", "Datanya diterbitkan secara berkala oleh lembaga penyimpanan efek dan bisa diakses publik."],
    ],
    related: ["menilai-saham-per-pbv-roe", "arus-asing-saham-bei-cara-membaca"],
  },
  {
    slug: "paper-trading-latihan-sebelum-uang-asli",
    title: "Paper trading: cara berlatih trading sebelum memakai uang asli",
    description: "Paper trading melatih disiplin dan membuktikan aturan Anda tanpa risiko uang. Ini cara memakainya agar latihan benar-benar berguna.",
    answer: "Paper trading adalah latihan trading dengan dana virtual pada harga pasar nyata. Gunanya menguji aturan dan disiplin tanpa risiko uang. Latihan baru berguna kalau diperlakukan serius: pakai ukuran posisi realistis, catat setiap trade, dan hitung biayanya.",
    category: "Riset",
    published: "2026-12-30",
    updated: "2026-12-30",
    minutes: 4,
    blocks: [
      {
        h: "Apa yang bisa dan tidak bisa dilatih",
        p: ["Paper trading melatih proses: menentukan entri, stop loss, target, dan ukuran posisi lalu mengeksekusinya sesuai rencana. Yang tidak bisa dilatih sepenuhnya adalah tekanan emosi, karena uang virtual tidak menimbulkan rasa takut dan serakah yang sama dengan uang asli."],
      },
      {
        h: "Agar latihannya berguna",
        p: [],
        list: [
          "Pakai modal virtual yang sebanding dengan modal asli Anda, bukan angka besar yang tidak akan Anda pakai.",
          "Tentukan stop loss dan target sebelum membuka posisi, dan jangan diubah mengikuti perasaan.",
          "Hitung biaya transaksi dan leverage yang realistis. Hasil tanpa biaya terlalu optimistis.",
          "Catat alasan setiap trade, lalu tinjau setelah selesai: mana yang sesuai rencana dan mana yang melenceng.",
          "Beri waktu yang cukup. Beberapa trade saja tidak cukup untuk menilai apakah aturan Anda bekerja.",
        ],
      },
      {
        h: "Kapan siap pindah ke uang asli",
        p: ["Tidak ada angka pasti, tetapi tanda yang baik adalah aturan Anda tertulis, hasilnya konsisten di banyak trade dan beberapa kondisi pasar, dan Anda patuh pada rencana saat rugi. Saat pindah, mulai dengan ukuran kecil karena perilaku Anda akan berubah ketika uangnya sungguhan."],
      },
    ],
    faq: [
      ["Apakah paper trading memakai harga asli?", "Tergantung platformnya. Yang baik memakai harga pasar nyata dengan dana virtual, dan memasukkan biaya transaksi supaya hasilnya lebih realistis."],
      ["Berapa lama sebaiknya berlatih?", "Tidak ada durasi pasti. Yang penting jumlah trade cukup banyak dan mencakup beberapa kondisi pasar, bukan hanya satu minggu yang kebetulan bagus."],
    ],
    related: ["risk-reward-dan-ukuran-posisi", "backtest-kenapa-hasil-bagus-belum-tentu-nyata"],
  },
];

export const ARTICLE_BY_SLUG = new Map(ARTICLES.map((a) => [a.slug, a]));
export const SITE = "https://aquantcore.com";
export const articleUrl = (slug: string) => `${SITE}/artikel/${slug}`;
export const fmtDate = (iso: string) => new Date(`${iso}T00:00:00+07:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
