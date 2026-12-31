import { Ban, Brain, Check, ChevronDown, Coins, Layers, Scissors, ShieldCheck, Telescope, Waypoints, type LucideIcon } from "lucide-react";

/** Dua bagian halaman login: cara satu verdict dibentuk, dan bagaimana klaim diuji. Tanpa angka pasar: hanya angka metode yang tercatat di dokumentasi backtest. */

const ENGINES: { icon: LucideIcon; name: string; what: string }[] = [
  { icon: Telescope, name: "Teknikal", what: "Bentuk pergerakan harga, untuk menentukan kapan masuk dan di mana batas rugi." },
  { icon: Brain, name: "Quant", what: "Statistik masa lalu: apakah pola seperti ini dulu benar-benar menghasilkan?" },
  { icon: Waypoints, name: "Konteks pasar", what: "Keadaan sekitar: ekonomi dunia, suasana pasar kripto, seberapa ramai taruhan satu arah, dan gerak pemain besar." },
];

const OUTCOMES = [
  { id: "NAIK", sub: "Long", cls: "border-up/40 bg-up/10 text-up" },
  { id: "TURUN", sub: "Short", cls: "border-down/40 bg-down/10 text-down" },
  { id: "TUNGGU", sub: "Wait", cls: "border-warn/40 bg-warn/10 text-warn" },
] as const;
const EXTRAS = ["Tingkat keyakinan", "Alasan", "Kemungkinan lain", "Tanda kapan penilaian gugur"];

const TESTS: { icon: LucideIcon; t: string; d: string }[] = [
  { icon: Layers, t: "Ujian dengan soal baru", d: "40% data terbaru sengaja disimpan dan tidak dipakai untuk menyetel apa pun. Angka yang tampil berasal dari bagian itu." },
  { icon: Coins, t: "Untung bersih", d: "Biaya beli dan jual (0,5% per transaksi saham) sudah dipotong dari hasil." },
  { icon: Scissors, t: "Tidak tertipu kebetulan", d: "Kalau mencoba ribuan aturan, sebagian pasti tampak untung hanya karena beruntung. Maka syarat buktinya dibuat makin ketat." },
  { icon: ShieldCheck, t: "Tidak mencontek masa depan", d: "Penilaian hari ini hanya memakai data sampai hari ini." },
  { icon: Ban, t: "Vonis berbasis bukti", d: "Setiap pola dinilai dengan ukuran statistik yang sama, bukan opini atau cerita." },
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
      <div className="relative overflow-hidden rounded-3xl border border-line/40 bg-surface/50 p-4 backdrop-blur sm:p-6">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-tick/10 blur-3xl" />
        <p className="relative text-[12.5px] font-semibold text-fg-dim">Tiga pemeriksaan berjalan bersamaan</p>
        <ul className="relative mt-3 flex flex-col gap-2.5">
          {ENGINES.map(({ icon: I, name, what }) => (
            <li key={name} className="group flex items-start gap-3 rounded-2xl border border-line/40 bg-canvas/50 p-3.5 transition-colors duration-300 hover:border-tick/40">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-tick/25 to-tick/5 text-tick ring-1 ring-tick/30"><I className="h-5 w-5" aria-hidden /></span>
              <div className="min-w-0">
                <p className="text-[14px] font-bold leading-tight">{name}</p>
                <p className="mt-1 text-[12.5px] leading-snug text-fg-dim">{what}</p>
              </div>
            </li>
          ))}
        </ul>
        <div aria-hidden className="relative my-1 flex flex-col items-center">
          <span className="h-5 w-px bg-gradient-to-b from-line to-tick/70" />
          <ChevronDown className="-mt-1 h-4 w-4 text-tick" />
        </div>
        <div className="relative rounded-2xl border border-tick/40 bg-gradient-to-br from-tick/15 via-tick/5 to-transparent p-4 shadow-[0_0_40px_-18px_var(--color-tick)]">
          <p className="text-[12.5px] font-semibold text-fg-dim">Hasil akhir, salah satu dari</p>
          <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
            {OUTCOMES.map((o) => (
              <div key={o.id} className={`rounded-xl border px-2 py-2.5 ${o.cls}`}>
                <p className="text-[15px] font-extrabold leading-none tracking-tight sm:text-[17px]">{o.id}</p>
                <p className="mt-1 text-[11px] leading-tight opacity-80">{o.sub}</p>
              </div>
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {EXTRAS.map((x) => (
              <li key={x} className="inline-flex items-center gap-1 rounded-full bg-canvas/60 px-2.5 py-1 text-[11.5px] text-fg-dim ring-1 ring-line/50"><Check className="h-3 w-3 text-tick" aria-hidden />{x}</li>
            ))}
          </ul>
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
        <p className="mt-2 text-[14.5px] leading-relaxed text-fg-dim">Klaim “strategi ini untung” gampang dibuat. Di sini setiap uji mengikuti standar yang sama dan hasilnya disimpan permanen, sehingga tidak bisa dipoles setelah dilihat.</p>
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
        <p className="text-[15px] font-bold">Standar uji yang kami terapkan</p>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
          {([["40%", "data terbaru dipisahkan khusus untuk uji akhir"], ["0,5%", "biaya transaksi dipotong dari setiap hasil"], ["2.000", "pengacakan untuk menguji apakah hasil bukan kebetulan"]] as const).map(([n, l]) => (
            <div key={l} className="rounded-2xl border border-line/40 bg-canvas/40 px-2 py-3">
              <dt className="font-mono text-[26px] font-extrabold leading-none text-tick sm:text-[32px]">{n}</dt>
              <dd className="mt-1.5 text-[11.5px] leading-snug text-fg-dim">{l}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[13px] leading-relaxed text-fg-dim">Dalam satu putaran riset kami menguji 10.000 aturan trading dengan standar ini. Hanya yang lolos ujian akhir yang berhak menyandang label “terbukti”, sehingga label itu selalu bermakna.</p>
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
    <section aria-labelledby="istilah" className="rounded-3xl border border-line/40 bg-surface/40 p-5 sm:p-7">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="istilah" className="text-[20px] font-extrabold tracking-tight sm:text-[24px]">Baru di dunia investasi? Tenang.</h2>
          <p className="mt-1 text-[13.5px] text-fg-dim">Ketuk istilah untuk arti singkatnya. Di dalam aplikasi, istilah juga dijelaskan di tempatnya.</p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-2">
        {TERMS.map(([t, d]) => (
          <details key={t} className="group rounded-xl border border-line/40 bg-canvas/40 px-4 py-2.5 open:border-tick/30">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[14px] font-semibold text-fg [&::-webkit-details-marker]:hidden">
              {t}
              <ChevronDown className="h-4 w-4 shrink-0 text-fg-faint transition group-open:rotate-180" aria-hidden />
            </summary>
            <p className="pt-1.5 text-[13px] leading-snug text-fg-dim">{d}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
