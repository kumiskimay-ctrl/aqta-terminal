import { Ban, Brain, Coins, Layers, Scissors, ShieldCheck, Telescope, Waypoints, type LucideIcon } from "lucide-react";

/** Dua bagian halaman login: cara satu verdict dibentuk, dan bagaimana klaim diuji. Tanpa angka pasar: hanya angka metode yang tercatat di dokumentasi backtest. */

const ENGINES: { icon: LucideIcon; name: string; what: string }[] = [
  { icon: Telescope, name: "Teknikal", what: "Struktur harga 15 menit sampai harian untuk waktu masuk dan stop." },
  { icon: Brain, name: "Quant", what: "Faktor dan kalibrasi historis untuk menjawab: apakah ada edge yang teruji?" },
  { icon: Waypoints, name: "Konteks pasar", what: "Makro, rezim kripto, posisi padat, kekuatan relatif, dan perilaku whale." },
];

const TESTS: { icon: LucideIcon; t: string; d: string }[] = [
  { icon: Layers, t: "Data uji dipisah", d: "40% data terakhir tidak dipakai menyetel apa pun. Angka yang tampil berasal dari bagian itu." },
  { icon: Coins, t: "Biaya ikut dihitung", d: "Biaya bolak-balik 0,5% per transaksi saham sudah dipotong dari hasil." },
  { icon: Scissors, t: "Koreksi banyak uji", d: "Makin banyak yang dicoba, makin ketat ambang buktinya (koreksi Bonferroni)." },
  { icon: ShieldCheck, t: "Tanpa mengintip", d: "Sinyal hari ini hanya memakai data sampai hari ini." },
  { icon: Ban, t: "Jujur bila tidak ada edge", d: "Yang gagal tampil sebagai “tidak ada edge” atau “sampel kurang”, bukan disembunyikan." },
];

export function VerdictFlow() {
  return (
    <section aria-labelledby="verdict" className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
      <div>
        <h2 id="verdict" className="text-[24px] font-extrabold leading-tight tracking-tight sm:text-[30px]">Satu keputusan dari banyak sudut</h2>
        <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-fg-dim">
          Satu indikator mudah menipu. Di AQUANT CORE, arah baru diberikan bila mesin teknikal dan quant searah. Konteks pasar lalu memeriksa apakah dunia di sekitarnya mendukung. Kalau menentang, tingkat keyakinan diturunkan dan alasannya ditulis.
        </p>
        <p className="mt-3 max-w-md text-[13px] text-fg-faint">AI hanya menjelaskan hasilnya. Ia tidak bisa mengubah verdict.</p>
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
          <p className="text-[13px] font-bold text-tick">Verdict: LONG, SHORT, atau WAIT</p>
          <p className="mt-0.5 text-[12px] text-fg-dim">dengan tingkat, alasan, skenario alternatif, dan syarat batal</p>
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
        <p className="mt-2 text-[14.5px] leading-relaxed text-fg-dim">Setiap uji strategi mengikuti aturan yang sama dan hasilnya disimpan tetap, sehingga tidak bisa dipoles setelah dilihat.</p>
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
        <p className="text-[15px] font-bold">Contoh kejujuran: 10.000 percobaan strategi saham</p>
        <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
          {([["10.000", "kombinasi aturan dicoba"], ["20", "kandidat terbaik diuji sekali di data simpanan"], ["0", "yang terbukti setelah koreksi"]] as const).map(([n, l]) => (
            <div key={l} className="rounded-2xl border border-line/40 bg-canvas/40 px-2 py-3">
              <dt className="font-mono text-[26px] font-extrabold leading-none text-tick sm:text-[32px]">{n}</dt>
              <dd className="mt-1.5 text-[11.5px] leading-snug text-fg-dim">{l}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-[13px] leading-relaxed text-fg-dim">Banyak aturan tampak untung di data pencarian, tetapi tidak satu pun lolos uji akhir. Karena itu tidak ada strategi yang ditampilkan sebagai “terbukti”. Platform ini lebih baik berkata tidak tahu daripada menjual pola yang kebetulan.</p>
      </div>
    </section>
  );
}
