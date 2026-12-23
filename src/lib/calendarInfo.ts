/** Penjelasan singkat berbahasa Indonesia untuk event kalender ekonomi (dicocokkan dari judul Inggris). */
export interface EventInfo {
  /** Nama dalam bahasa Indonesia */
  name: string;
  /** Satu kalimat: ini data tentang apa */
  about: string;
  /** Satu kalimat: kenapa penting untuk pasar */
  why: string;
}

const RULES: [RegExp, EventInfo][] = [
  [/non.?farm|nfp\b/i, { name: "Lapangan kerja baru AS (NFP)", about: "Jumlah pekerjaan baru di luar pertanian dalam sebulan di Amerika.", why: "Angka kuat berarti ekonomi panas dan bunga Fed sulit turun, biasanya menekan saham dan kripto." }],
  [/\badp\b/i, { name: "Tenaga kerja swasta (ADP)", about: "Perkiraan tambahan pekerja sektor swasta AS, rilis sebelum data resmi.", why: "Jadi bocoran awal untuk data lapangan kerja resmi." }],
  [/jobless claims/i, { name: "Klaim pengangguran mingguan", about: "Jumlah orang yang baru mengajukan tunjangan pengangguran dalam seminggu.", why: "Naik berarti pasar kerja melemah." }],
  [/unemployment rate/i, { name: "Tingkat pengangguran", about: "Persentase angkatan kerja yang belum bekerja.", why: "Naik menandakan ekonomi melambat dan bisa mendorong bank sentral menurunkan bunga." }],
  [/(core )?pce|personal consumption expend/i, { name: "Inflasi PCE", about: "Ukuran inflasi yang paling diperhatikan Federal Reserve.", why: "Di atas perkiraan membuat bunga tetap tinggi lebih lama." }],
  [/\bppi\b|producer price/i, { name: "Harga produsen (PPI)", about: "Perubahan harga di tingkat pabrik sebelum sampai ke konsumen.", why: "Sering mendahului inflasi konsumen." }],
  [/\bcpi\b|consumer price|inflation rate|inflation/i, { name: "Inflasi", about: "Seberapa cepat harga barang dan jasa naik.", why: "Inflasi di atas perkiraan memperkecil peluang bunga turun, menekan aset berisiko." }],
  [/interest rate|rate decision|bi.?rate|policy rate|fed funds/i, { name: "Keputusan suku bunga", about: "Bank sentral menetapkan suku bunga acuan.", why: "Bunga naik menekan saham dan kripto; bunga turun biasanya mendukung." }],
  [/fomc|minutes|press conference|speech|testifies|speaks/i, { name: "Pernyataan bank sentral", about: "Notulen rapat atau pidato pejabat bank sentral.", why: "Isinya memberi petunjuk arah bunga ke depan." }],
  [/gdp|gross domestic/i, { name: "Pertumbuhan ekonomi (PDB)", about: "Total nilai barang dan jasa yang dihasilkan suatu negara.", why: "Tumbuh lebih kuat dari perkiraan menandakan ekonomi sehat, tetapi bisa menunda penurunan bunga." }],
  [/retail sales/i, { name: "Penjualan ritel", about: "Belanja konsumen di toko dan online.", why: "Menunjukkan kekuatan daya beli masyarakat." }],
  [/consumer confidence|consumer sentiment|michigan/i, { name: "Kepercayaan konsumen", about: "Survei seberapa optimis rumah tangga terhadap ekonomi.", why: "Optimis cenderung berbelanja lebih banyak; turun tajam sering jadi tanda waspada." }],
  [/\bpmi\b|manufacturing|\bism\b|services/i, { name: "Aktivitas bisnis (PMI)", about: "Survei manajer pembelian. Di atas 50 berarti ekspansi, di bawah 50 berarti kontraksi.", why: "Indikator awal kondisi ekonomi." }],
  [/bill auction|bond auction|note auction|bid.?to.?cover|auction/i, { name: "Lelang surat utang", about: "Pemerintah menjual surat utang; hasil lelang menunjukkan minat investor.", why: "Permintaan lemah mendorong imbal hasil naik dan bisa menekan pasar." }],
  [/trade balance|balance of trade|exports|imports/i, { name: "Neraca perdagangan", about: "Selisih nilai ekspor dan impor.", why: "Surplus besar mendukung mata uang; defisit melebar menekannya." }],
  [/current account/i, { name: "Transaksi berjalan", about: "Arus uang masuk dan keluar dari perdagangan dan pendapatan luar negeri.", why: "Defisit besar membuat mata uang lebih rentan." }],
  [/foreign direct investment|fdi/i, { name: "Investasi asing langsung (FDI)", about: "Dana asing yang masuk untuk membangun usaha di suatu negara.", why: "Naik berarti kepercayaan investor asing meningkat." }],
  [/car registrations|vehicle sales|car sales/i, { name: "Penjualan mobil baru", about: "Jumlah mobil baru yang terdaftar.", why: "Gambaran cepat belanja barang tahan lama konsumen." }],
  [/industrial production|factory output/i, { name: "Produksi industri", about: "Total output pabrik, tambang, dan utilitas.", why: "Menunjukkan denyut sektor industri." }],
  [/housing|building permits|home sales|mortgage|construction/i, { name: "Sektor perumahan", about: "Data penjualan, izin bangun, atau kredit rumah.", why: "Sangat sensitif terhadap suku bunga." }],
  [/durable goods/i, { name: "Pesanan barang tahan lama", about: "Pesanan mesin, kendaraan, dan barang bernilai besar.", why: "Mencerminkan rencana investasi perusahaan." }],
  [/crude oil|\beia\b|api crude|gasoline|distillate/i, { name: "Stok minyak AS", about: "Perubahan persediaan minyak mentah di Amerika.", why: "Stok turun lebih banyak dari perkiraan biasanya mendorong harga minyak naik." }],
  [/reserves/i, { name: "Cadangan devisa", about: "Simpanan valuta asing milik bank sentral.", why: "Menentukan kemampuan menjaga nilai tukar." }],
  [/money supply|\bm2\b|\bm1\b/i, { name: "Uang beredar", about: "Jumlah uang di perekonomian.", why: "Pertumbuhan cepat bisa memicu inflasi." }],
  [/zew|ifo|business (confidence|climate)|sentiment/i, { name: "Survei bisnis", about: "Survei keyakinan pelaku usaha.", why: "Indikator awal arah ekonomi." }],
  [/loan|credit/i, { name: "Kredit perbankan", about: "Pertumbuhan pinjaman bank.", why: "Kredit tumbuh berarti aktivitas ekonomi bergerak." }],
];

export function explainEvent(title: string): EventInfo | null {
  for (const [re, info] of RULES) if (re.test(title)) return info;
  return null;
}
