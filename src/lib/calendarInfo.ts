/** Penjelasan singkat berbahasa Indonesia untuk event kalender ekonomi (dicocokkan dari judul Inggris). */
export interface EventInfo {
  /** Intinya, sangat singkat */
  gist: string;
  /** Nama dalam bahasa Indonesia */
  name: string;
  /** Satu kalimat: ini data tentang apa */
  about: string;
  /** Satu kalimat: kenapa penting untuk pasar */
  why: string;
}

const RULES: [RegExp, EventInfo][] = [
  [/non.?farm|nfp\b/i, { gist: "Pekerjaan baru AS; kuat = bunga sulit turun", name: "Lapangan kerja baru AS (NFP)", about: "Jumlah pekerjaan baru di luar pertanian dalam sebulan di Amerika.", why: "Angka kuat berarti ekonomi panas dan bunga Fed sulit turun, biasanya menekan saham dan kripto." }],
  [/\badp\b/i, { gist: "Bocoran awal data kerja AS", name: "Tenaga kerja swasta (ADP)", about: "Perkiraan tambahan pekerja sektor swasta AS, rilis sebelum data resmi.", why: "Jadi bocoran awal untuk data lapangan kerja resmi." }],
  [/jobless claims/i, { gist: "Pengajuan tunjangan; naik = pasar kerja melemah", name: "Klaim pengangguran mingguan", about: "Jumlah orang yang baru mengajukan tunjangan pengangguran dalam seminggu.", why: "Naik berarti pasar kerja melemah." }],
  [/unemployment rate/i, { gist: "Porsi pengangguran; naik = ekonomi melambat", name: "Tingkat pengangguran", about: "Persentase angkatan kerja yang belum bekerja.", why: "Naik menandakan ekonomi melambat dan bisa mendorong bank sentral menurunkan bunga." }],
  [/(core )?pce|personal consumption expend/i, { gist: "Ukuran inflasi favorit The Fed", name: "Inflasi PCE", about: "Ukuran inflasi yang paling diperhatikan Federal Reserve.", why: "Di atas perkiraan membuat bunga tetap tinggi lebih lama." }],
  [/\bppi\b|producer price/i, { gist: "Harga di pabrik; pendahulu inflasi", name: "Harga produsen (PPI)", about: "Perubahan harga di tingkat pabrik sebelum sampai ke konsumen.", why: "Sering mendahului inflasi konsumen." }],
  [/\bcpi\b|consumer price|inflation rate|inflation/i, { gist: "Laju kenaikan harga; tinggi = bunga bertahan", name: "Inflasi", about: "Seberapa cepat harga barang dan jasa naik.", why: "Inflasi di atas perkiraan memperkecil peluang bunga turun, menekan aset berisiko." }],
  [/interest rate|rate decision|bi.?rate|policy rate|fed funds/i, { gist: "Bunga acuan; naik menekan aset berisiko", name: "Keputusan suku bunga", about: "Bank sentral menetapkan suku bunga acuan.", why: "Bunga naik menekan saham dan kripto; bunga turun biasanya mendukung." }],
  [/fomc|minutes|press conference|speech|testifies|speaks/i, { gist: "Petunjuk arah bunga ke depan", name: "Pernyataan bank sentral", about: "Notulen rapat atau pidato pejabat bank sentral.", why: "Isinya memberi petunjuk arah bunga ke depan." }],
  [/gdp|gross domestic/i, { gist: "Total output ekonomi suatu negara", name: "Pertumbuhan ekonomi (PDB)", about: "Total nilai barang dan jasa yang dihasilkan suatu negara.", why: "Tumbuh lebih kuat dari perkiraan menandakan ekonomi sehat, tetapi bisa menunda penurunan bunga." }],
  [/retail sales/i, { gist: "Belanja konsumen; cermin daya beli", name: "Penjualan ritel", about: "Belanja konsumen di toko dan online.", why: "Menunjukkan kekuatan daya beli masyarakat." }],
  [/consumer confidence|consumer sentiment|michigan/i, { gist: "Survei optimisme rumah tangga", name: "Kepercayaan konsumen", about: "Survei seberapa optimis rumah tangga terhadap ekonomi.", why: "Optimis cenderung berbelanja lebih banyak; turun tajam sering jadi tanda waspada." }],
  [/\bpmi\b|manufacturing|\bism\b|services/i, { gist: "Di atas 50 ekspansi, di bawah 50 kontraksi", name: "Aktivitas bisnis (PMI)", about: "Survei manajer pembelian. Di atas 50 berarti ekspansi, di bawah 50 berarti kontraksi.", why: "Indikator awal kondisi ekonomi." }],
  [/bill auction|bond auction|note auction|bid.?to.?cover|auction/i, { gist: "Minat investor beli utang negara", name: "Lelang surat utang", about: "Pemerintah menjual surat utang; hasil lelang menunjukkan minat investor.", why: "Permintaan lemah mendorong imbal hasil naik dan bisa menekan pasar." }],
  [/trade balance|balance of trade|exports|imports/i, { gist: "Selisih ekspor dan impor", name: "Neraca perdagangan", about: "Selisih nilai ekspor dan impor.", why: "Surplus besar mendukung mata uang; defisit melebar menekannya." }],
  [/current account/i, { gist: "Arus dana dagang dan pendapatan luar negeri", name: "Transaksi berjalan", about: "Arus uang masuk dan keluar dari perdagangan dan pendapatan luar negeri.", why: "Defisit besar membuat mata uang lebih rentan." }],
  [/foreign direct investment|fdi/i, { gist: "Dana asing masuk bangun usaha", name: "Investasi asing langsung (FDI)", about: "Dana asing yang masuk untuk membangun usaha di suatu negara.", why: "Naik berarti kepercayaan investor asing meningkat." }],
  [/car registrations|vehicle sales|car sales/i, { gist: "Cermin belanja barang tahan lama", name: "Penjualan mobil baru", about: "Jumlah mobil baru yang terdaftar.", why: "Gambaran cepat belanja barang tahan lama konsumen." }],
  [/industrial production|factory output/i, { gist: "Output pabrik, tambang, utilitas", name: "Produksi industri", about: "Total output pabrik, tambang, dan utilitas.", why: "Menunjukkan denyut sektor industri." }],
  [/housing|building permits|home sales|mortgage|construction/i, { gist: "Sangat sensitif terhadap bunga", name: "Sektor perumahan", about: "Data penjualan, izin bangun, atau kredit rumah.", why: "Sangat sensitif terhadap suku bunga." }],
  [/durable goods/i, { gist: "Rencana investasi perusahaan", name: "Pesanan barang tahan lama", about: "Pesanan mesin, kendaraan, dan barang bernilai besar.", why: "Mencerminkan rencana investasi perusahaan." }],
  [/crude oil|\beia\b|api crude|gasoline|distillate/i, { gist: "Stok turun = harga minyak cenderung naik", name: "Stok minyak AS", about: "Perubahan persediaan minyak mentah di Amerika.", why: "Stok turun lebih banyak dari perkiraan biasanya mendorong harga minyak naik." }],
  [/reserves/i, { gist: "Simpanan valas bank sentral", name: "Cadangan devisa", about: "Simpanan valuta asing milik bank sentral.", why: "Menentukan kemampuan menjaga nilai tukar." }],
  [/money supply|\bm2\b|\bm1\b/i, { gist: "Jumlah uang; cepat naik = risiko inflasi", name: "Uang beredar", about: "Jumlah uang di perekonomian.", why: "Pertumbuhan cepat bisa memicu inflasi." }],
  [/zew|ifo|business (confidence|climate)|sentiment/i, { gist: "Keyakinan pelaku usaha", name: "Survei bisnis", about: "Survei keyakinan pelaku usaha.", why: "Indikator awal arah ekonomi." }],
  [/loan|credit/i, { gist: "Pertumbuhan pinjaman bank", name: "Kredit perbankan", about: "Pertumbuhan pinjaman bank.", why: "Kredit tumbuh berarti aktivitas ekonomi bergerak." }],
];

export function explainEvent(title: string): EventInfo | null {
  for (const [re, info] of RULES) if (re.test(title)) return info;
  return null;
}
