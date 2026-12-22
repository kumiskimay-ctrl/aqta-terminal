"use client";

const TEXT: Record<string, { what: string; read: string; limit: string }> = {
  eagle: { what: "Memindai semua saham likuid dengan seluruh alat sekaligus, lalu menampilkan saham yang didukung banyak sumber independen (penilaian, Quant, insider, pola dana, asing, sektor, setup).", read: "Mulai dari meter edge: alat yang belum terbukti diberi bobot kecil. Lalu baca kartu: makin banyak sumber sejalan, makin kuat. Tanda ⚠ menunjukkan sinyal yang bertentangan.", limit: "Penyaring, bukan prediksi. Sinyal yang sejalan tidak menjamin harga naik, dan bukan nasihat investasi." },
  aliran: { what: "Membaca pergerakan dana seperti on-chain: feed lonjakan asing masuk/keluar, penyerapan barang, dan transaksi blok, plus dompet saham dengan arus bersih 10 hari.", read: "Mulai dari kesimpulan di atas, lalu papan dana masuk dan keluar. Garis di bawah tiap saham menyambungkan arus dengan KSEI dan Penilaian; yang berlawanan diberi tanda.", limit: "Nilai asing adalah perkiraan dan bukan identitas broker. Penyaring, bukan prediksi." },
  nilai: { what: "Rangkuman satu saham dari delapan sisi: valuasi, kualitas laporan, pertumbuhan kinerja, tren, risiko, arus dana, perubahan pemilik, dan bukti statistik, lengkap dengan risiko dan hal yang perlu dipantau.", read: "Lihat kesimpulan dan cakupan data dulu. Cakupan rendah berarti kesimpulan lemah. Baca juga kolom risiko, bukan hanya yang mendukung.", limit: "Penilaian dari aturan tetap, bukan nasihat investasi dan bukan prediksi. Laporan keuangan hanya satu periode, dan transaksi insider kecil tidak tersedia gratis." },
  insider: { what: "Melacak perubahan kepemilikan pemegang besar (>5%) di seluruh saham seperti melacak aliran dompet besar: siapa menambah, siapa melepas, dan di saham mana.", read: "Baca kesimpulan di atas, lalu feed. Pembelian berkelompok (beberapa pemegang menambah tanpa yang menjual) lebih bermakna daripada satu transaksi.", limit: "Hanya pemegang di atas 5% dari data KSEI. Nilai adalah perkiraan, bukan harga transaksi. Insider kecil, direksi, dan komisaris tidak tersedia gratis." },
  winrate: { what: "Mengukur win rate asli dari setup teknikal sederhana di 150 saham, dipisah antara masa latih dan masa uji, lalu memberi vonis ada atau tidaknya edge.", read: "Lihat vonis tiap setup, bukan angka win rate saja. Win rate harus dibaca bersama untung-rugi rata-rata dan batas bawahnya.", limit: "Tidak ada strategi dengan win rate 100%. Setup yang tidak lolos uji tidak boleh dipakai sebagai sinyal. Hasil lalu bukan jaminan." },
  quant: { what: "Menggabungkan beberapa ciri saham (tren, volatilitas, likuiditas) menjadi satu skor, lalu menguji apakah skor itu pernah mengalahkan rata-rata pasar.", read: "Lihat vonis di atas dulu. Bila bukan 'indikasi kuat', anggap papan ide hanya bahan telaah, bukan sinyal.", limit: "Hanya 150 saham besar, harga Yahoo tidak resmi, dan hasil lalu bukan jaminan." },
  faktor: { what: "Menguji satu per satu ciri saham: apakah saham dengan ciri tertentu cenderung naik lebih baik sebulan kemudian.", read: "Status HEALTHY berarti lolos uji ketat. Status lain berarti belum terbukti; itu hasil normal, bukan error.", limit: "Makin banyak ciri diuji, makin besar peluang lolos karena kebetulan; sistem sudah mengoreksinya." },
  event: { what: "Melihat apa yang biasanya terjadi setelah kejadian tertentu (lonjakan volume, harga tertinggi 52 minggu, anjlok) dan mencari kondisi masa lalu yang mirip saham ini.", read: "Bandingkan dengan 'acak' (garis dasar). Bila selisihnya kecil, kejadian itu tidak punya pola.", limit: "Kejadian yang berdekatan saling tumpang tindih; sistem hanya memakai kejadian yang berjarak." },
  dossier: { what: "Satu halaman per emiten yang menggabungkan harga, kepemilikan, grup, arus asing, dan saham yang bergerak bersamanya.", read: "Garis hijau = terverifikasi dari sumber resmi, biru = hubungan statistik, abu-abu = dugaan yang belum terbukti.", limit: "Hubungan statistik bukan sebab-akibat." },
  sinyal: { what: "Memindai 150 saham untuk pola akumulasi, distribusi, jejak pelaku besar, dan ritel yang sedang ramai.", read: "Pilih kartu di atas, lalu baca kolom alasan. Makin banyak alasan yang sejalan, makin kuat polanya.", limit: "Ini pola dari harga, volume, dan arus asing, bukan data siapa yang membeli. Bisa keliru." },
  bflow: { what: "Melacak broker yang menumpuk saham (inventory dan pengendali), apa yang dibeli broker tertentu, fase aliran dana, transaksi beli vs jual agresif, rotasi sektor, dan pola musiman.", read: "Mulai dari Rotasi sektor (data nyata), lalu Inventory untuk saham yang menarik. Broker pengendali hanya ditetapkan bila inventory besar dan sejalan dengan harga.", limit: "Broker summary per saham dan data tick tidak gratis dari IDX; bagian itu menunggu feed Anda. Mode simulasi hanya untuk mencoba tampilan." },
  broker: { what: "Total transaksi tiap broker dan arus bersih asing per saham.", read: "Broker dengan skor tinggi sedang jauh lebih aktif dari biasanya. Itu bukan berarti mereka membeli saham tertentu.", limit: "IDX tidak menerbitkan data broker per saham secara gratis; sistem tidak mengarangnya." },
};

export function HowTo({ tab }: { tab: string }) {
  const t = TEXT[tab];
  if (!t) return null;
  return (
    <details className="mb-3 rounded-xl border border-line bg-surface px-4 py-2 text-[12.5px] text-fg-dim">
      <summary className="cursor-pointer text-tick">Cara memahami halaman ini</summary>
      <p className="mt-1.5"><span className="font-medium text-fg">Apa ini: </span>{t.what}</p>
      <p className="mt-1"><span className="font-medium text-fg">Cara membaca: </span>{t.read}</p>
      <p className="mt-1"><span className="font-medium text-fg">Batasnya: </span>{t.limit}</p>
    </details>
  );
}
