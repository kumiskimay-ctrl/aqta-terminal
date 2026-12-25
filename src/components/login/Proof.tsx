import { Ban, Brain, Coins, Layers, Scissors, ShieldCheck, Telescope, Waypoints, type LucideIcon } from "lucide-react";

/** Dua bagian halaman login: cara satu verdict dibentuk, dan bagaimana klaim diuji. Tanpa angka pasar: hanya angka metode yang tercatat di dokumentasi backtest. */

const ENGINES: { icon: LucideIcon; name: string; what: string }[] = [
  { icon: Telescope, name: "Teknikal", what: "Bentuk pergerakan harga, untuk menentukan kapan masuk dan di mana batas rugi." },
  { icon: Brain, name: "Quant", what: "Statistik masa lalu: apakah pola seperti ini dulu benar-benar menghasilkan?" },
  { icon: Waypoints, name: "Konteks pasar", what: "Keadaan sekitar: ekonomi dunia, suasana pasar kripto, seberapa ramai taruhan satu arah, dan gerak pemain besar." },
];

const TESTS: { icon: LucideIcon; t: string; d: string }[] = [
  { icon: Layers, t: "Ujian dengan soal baru", d: "40% data terbaru sengaja disimpan dan tidak dipakai untuk menyetel apa pun. Angka yang tampil berasal dari bagian itu." },
  { icon: Coins, t: "Untung bersih", d: "Biaya beli dan jual (0,5% per transaksi saham) sudah dipotong dari hasil." },
  { icon: Scissors, t: "Tidak tertipu kebetulan", d: "Kalau mencoba ribuan aturan, sebagian pasti tampak untung hanya karena beruntung. Maka syarat buktinya dibuat makin ketat." },
  { icon: ShieldCheck, t: "Tidak mencontek masa depan", d: "Penilaian hari ini hanya memakai data sampai hari ini." },
  { icon: Ban, t: "Berani bilang tidak ada", d: "Pola yang gagal ditulis “tidak ada keunggulan” atau “datanya kurang”, bukan disembunyikan." },
];

export function VerdictFlow() {
  return (
    <section aria-labelledby="verdict" className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
      <div>
        <h2 id="verdict" className="text-[24px] font-extrabold leading-tight tracking-tight sm:text-[30px]">Satu keputusan dari banyak sudut</h2>
        <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-fg-dim">
          Satu indikator mudah menipu. Di AQUANT CORE, arah baru diberikan kalau dua cara menilai (grafik harga dan statistik) sepakat. Lalu sistem memeriksa keadaan sekitar. Kalau keadaan sekitar berlawanan, tingkat keyakinan diturunkan dan alasannya ditulis, supaya Anda tahu kenapa.
        </p>
        <p className="mt-3 max-w-md text-[13px] text-fg-faint">AI hanya menjelaskan hasilnya dengan bahasa sederhana. Ia tidak bisa mengubah keputusannya.</p>
      </div>
      <div className="rounded-3xl border border-line/40 bg-surface/50 p-5 backdrop-blur">
        <ul className="grid gap-3 sm:grid-cols-3">
          {ENGINES.map(({ icon: I, name, what }) => (
            <li key={name} className="rounded-2xl border border-line/40 bg-canvas/40 p-3">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-tick/15 text-tick ring-1 ring-tick/30"><I className="h-4 w-4" aria-hidden /></span>
              <p className="mt-2 text-[13.5px] font-bold">{name}</p>
              <p className="mt-0.5 text-[12px] leading-snug text-fg-dim">{what}</p>
            </li>
          ))}
        </ul>
        <div aria-hidden className="mx-auto my-2 h-6 w-px bg-gradient-to-b from-tick/60 to-transparent" />
        <div className="rounded-2xl border border-tick/40 bg-tick/10 p-3 text-center">
          <p className="text-[13px] font-bold text-tick">Hasil: NAIK (LONG), TURUN (SHORT), atau TUNGGU (WAIT)</p>
          <p className="mt-0.5 text-[12px] text-fg-dim">lengkap dengan tingkat keyakinan, alasan, kemungkinan lain, dan tanda kapan penilaian ini gugur</p>
        </div>
      </div>
    </section>
  );
}

export function Proof() {
  return (
    <section aria-labelledby="bukti">
      <div className="max-w-2xl">
        <h2 id="bukti" className="text-[24px] font-extrabold tracking-tight sm:text-[30px]">Diuji, bukan sekadar diklaim</h2>
        <p className="mt-2 text-[14.5px] leading-relaxed text-fg-dim">Klaim “strategi ini untung” gampang dibuat. Di sini setiap uji mengikuti aturan yang sama dan hasilnya disimpan tetap, jadi tidak bisa dipoles setelah dilihat.</p>
      </div>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {TESTS.map(({ icon: I, t, d }) => (
          <li key={t} className="rounded-2xl border border-line/40 bg-surface/50 p-4 backdrop-blur transition duration-300 hover:border-tick/50">
            <I className="h-5 w-5 text-tick" aria-hidden />
            <p className="mt-2 text-[13.5px] font-bold">{t}</p>
            <p className="mt-1 text-[12.5px] leading-snug text-fg-dim">{d}</p>
          </li>
        ))}
      </ul>
      <div className="mt-5 rounded-3xl border border-line/40 bg-surface/50 p-5 backdrop-blur">
        <p className="text-[15px] font-bold">Contoh kejujuran: 10.000 aturan trading saham dicoba</p>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
          {([["10.000", "aturan trading dicoba"], ["20", "yang tampak terbaik diuji di data yang belum pernah dilihat"], ["0", "yang benar-benar terbukti"]] as const).map(([n, l]) => (
            <div key={l} className="rounded-2xl border border-line/40 bg-canvas/40 px-2 py-3">
              <dt className="font-mono text-[26px] font-extrabold leading-none text-tick sm:text-[32px]">{n}</dt>
              <dd className="mt-1.5 text-[11.5px] leading-snug text-fg-dim">{l}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[13px] leading-relaxed text-fg-dim">Banyak aturan tampak untung saat dicari, tetapi tidak satu pun lolos ujian akhir. Karena itu tidak ada strategi yang kami tampilkan sebagai “terbukti”. Lebih baik jujur berkata belum ada daripada menjual pola yang cuma kebetulan.</p>
      </div>
    </section>
  );
}

const TERMS: [string, string][] = [
  ["Whale", "Pemain besar yang dananya cukup untuk menggerakkan harga."],
  ["Long / Short", "Long = bertaruh harga naik. Short = bertaruh harga turun."],
  ["Likuidasi", "Posisi trader yang dipaksa ditutup karena kerugiannya sudah terlalu besar."],
  ["Funding", "Biaya yang dibayar satu pihak untuk menahan taruhan. Terlalu tinggi berarti terlalu banyak yang bertaruh searah."],
  ["Valuasi", "Perkiraan harga wajar sebuah saham dibandingkan dengan harga yang sekarang."],
  ["Backtest", "Menguji sebuah strategi pada harga masa lalu untuk melihat apakah dulu untung."],
  ["Risk-on / Risk-off", "Suasana pasar: berani mengambil risiko (on) atau cenderung menghindar (off)."],
  ["Korelasi", "Seberapa sering dua hal bergerak searah. Bukan bukti yang satu menyebabkan yang lain."],
];

export function Glossary() {
  return (
    <section aria-labelledby="istilah">
      <h2 id="istilah" className="text-[24px] font-extrabold tracking-tight sm:text-[30px]">Istilah singkat</h2>
      <p className="mt-2 text-[14.5px] text-fg-dim">Tidak perlu hafal. Di dalam aplikasi, istilah ini juga dijelaskan di tempatnya.</p>
      <dl className="mt-6 grid gap-3 sm:grid-cols-2">
        {TERMS.map(([t, d]) => (
          <div key={t} className="rounded-2xl border border-line/40 bg-surface/50 p-4 backdrop-blur">
            <dt className="text-[14px] font-bold text-tick">{t}</dt>
            <dd className="mt-1 text-[13px] leading-snug text-fg-dim">{d}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
