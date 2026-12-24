import { BookOpenCheck, Compass, GraduationCap, LineChart, Rocket, Scale, SearchCheck, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";

const FOR: { icon: LucideIcon; who: string; use: string }[] = [
  { icon: LineChart, who: "Trader harian dan swing", use: "Memantau pergerakan, aliran dana, likuidasi, dan posisi besar, lalu menghitung ukuran posisi dan risiko sebelum masuk." },
  { icon: Wallet, who: "Investor jangka menengah", use: "Menilai saham dari laporan keuangan resmi, valuasi, forensik, dan kepemilikan, bukan dari rumor." },
  { icon: Compass, who: "Pemburu peluang", use: "Menyaring ribuan saham dan ratusan koin ke segelintir kandidat, lengkap dengan alasan dan risikonya." },
  { icon: SearchCheck, who: "Pelacak uang besar", use: "Melihat whale, pemegang saham di atas 5%, asing, dan pola akumulasi atau distribusi." },
  { icon: GraduationCap, who: "Pemula yang ingin belajar", use: "Tiap halaman punya penjelasan cara membaca dan batasnya. Paper trading dan jurnal membantu berlatih tanpa uang nyata." },
  { icon: Rocket, who: "Penggemar kripto dan DeFi", use: "Menjelajah DEX, pool baru, memecoin, yield, dan stablecoin dengan data on-chain yang bisa diperiksa." },
];

const STEPS: [string, string][] = [
  ["Data dikumpulkan otomatis", "Harga, volume, laporan keuangan, kepemilikan, aliran dana, dan berita diambil dari sumber publik dan resmi. Anda tidak perlu mengetik atau mengimpor apa pun."],
  ["Sistem menghitung dengan aturan tetap", "Skor, rezim, win rate, dan perkiraan dihitung dengan rumus yang sama setiap hari, sehingga hasilnya bisa dibandingkan dan diperiksa ulang."],
  ["AI membantu menjelaskan", "AI hanya menafsirkan angka yang sudah dihitung dan memberi ringkasan yang mudah dibaca. Ia tidak mengarang data."],
  ["Anda yang memutuskan", "Setiap halaman menampilkan sumber, waktu data, dan batasnya. Ini alat bantu riset, bukan penasihat keuangan."],
];

const NOT: string[] = [
  "Bukan saran investasi dan tidak menjanjikan untung. Tidak ada fitur yang bilang win rate 100%.",
  "Bukan tempat trading. Tidak ada order sungguhan, dan tidak ada dana atau kunci Anda yang disimpan.",
  "Tidak memakai data tiruan sebagai data pasar. Yang berupa perkiraan diberi label perkiraan.",
  "Tidak menampilkan data per broker per saham kalau sumber resminya memang tidak menerbitkannya.",
];

const SOURCES: [string, string][] = [
  ["Bursa Efek Indonesia (idx.co.id)", "Ringkasan saham harian, laporan keuangan, dan data broker per hari."],
  ["KSEI", "Pemegang saham di atas 5%, untuk struktur pemilik dan Insider Flow."],
  ["Bursa kripto dan on-chain", "Harga, funding, open interest, likuidasi, transfer, dan posisi whale."],
  ["DeFi dan DEX publik", "TVL, yield, stablecoin, pool baru, dan volume."],
  ["Data makro dan berita publik", "Indikator ekonomi, kurva yield, kalender, dan RSS berita."],
];

const FAQ: [string, string][] = [
  ["Apakah gratis?", "Lihat halaman harga untuk paket langganan dan kontak. Masuk memakai akun Google, tanpa kata sandi baru."],
  ["Apakah saya harus mengisi data sendiri?", "Tidak. Data pasar terisi otomatis. Satu-satunya yang Anda isi adalah hal pribadi, seperti catatan jurnal atau rencana trading."],
  ["Seberapa baru datanya?", "Tiap halaman menampilkan waktu datanya. Harga saham tertunda sekitar 10 menit. Data resmi IDX diperbarui tiap sore hari bursa."],
  ["Apakah bisa dipakai di HP?", "Bisa. Tampilan menyesuaikan layar, dan notifikasi bisa masuk saat browser tertutup (di iPhone, tambahkan ke Layar Utama dulu)."],
  ["Apakah sinyalnya pasti benar?", "Tidak ada sinyal yang pasti benar. Alat seperti Win Rate Lab justru menunjukkan seberapa sering sebuah pola berhasil dan kapan ia gagal."],
];

export function About() {
  return (
    <div className="flex flex-col gap-16">
      <section aria-labelledby="apa" className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-start">
        <div>
          <h2 id="apa" className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[32px]">Apa itu AQUANT CORE?</h2>
          <div className="mt-4 flex flex-col gap-3 text-[15px] leading-relaxed text-fg-dim">
            <p>AQUANT CORE adalah terminal riset untuk pasar kripto dan saham Indonesia. Semua yang biasanya tersebar di belasan situs dan aplikasi, seperti chart, aliran dana, kepemilikan, laporan keuangan, derivatif, on-chain, dan berita, dikumpulkan dalam satu akun.</p>
            <p>Bedanya, alat di sini tidak berhenti pada angka mentah. Setiap data disambungkan ke data lain dan dijelaskan dengan bahasa yang mudah dipahami: apa artinya, bagaimana membacanya, dan di mana batasnya.</p>
            <p>Ada dua ruang kerja. <span className="font-semibold text-fg">AQUANT CRYPTO</span> untuk kripto, derivatif, on-chain, DeFi, dan makro. <span className="font-semibold text-fg">AQUANT STOCKS</span> untuk saham BEI dari data resmi dan publik.</p>
          </div>
        </div>
        <div className="rounded-3xl border border-line/40 bg-surface/50 p-5 backdrop-blur">
          <h3 className="flex items-center gap-2 text-[15px] font-bold"><Scale className="h-4 w-4 text-tick" aria-hidden />Yang tidak dilakukan platform ini</h3>
          <ul className="mt-3 flex flex-col gap-2.5">
            {NOT.map((t) => <li key={t} className="flex gap-2.5 text-[13px] leading-snug text-fg-dim"><span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-down" />{t}</li>)}
          </ul>
        </div>
      </section>

      <section aria-labelledby="cocok">
        <h2 id="cocok" className="text-[24px] font-extrabold tracking-tight sm:text-[28px]">Cocok untuk siapa?</h2>
        <p className="mt-2 max-w-xl text-[14.5px] text-fg-dim">Satu terminal, beberapa cara memakainya.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FOR.map(({ icon: I, who, use }) => (
            <article key={who} className="rounded-2xl border border-line/40 bg-surface/50 p-4 backdrop-blur transition duration-300 hover:-translate-y-0.5 hover:border-tick/50">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-tick/15 text-tick ring-1 ring-tick/30"><I className="h-[18px] w-[18px]" aria-hidden /></span>
              <h3 className="mt-3 text-[15px] font-bold">{who}</h3>
              <p className="mt-1 text-[13px] leading-snug text-fg-dim">{use}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="cara">
        <h2 id="cara" className="text-[24px] font-extrabold tracking-tight sm:text-[28px]">Cara kerjanya</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="relative rounded-2xl border border-line/40 bg-surface/50 p-4 backdrop-blur">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-tick text-[14px] font-extrabold text-canvas">{i + 1}</span>
              <h3 className="mt-3 text-[15px] font-bold">{t}</h3>
              <p className="mt-1 text-[13px] leading-snug text-fg-dim">{d}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

export function Sources() {
  return (
    <section aria-labelledby="sumber" className="grid gap-8 lg:grid-cols-2">
      <div>
        <h2 id="sumber" className="flex items-center gap-2 text-[24px] font-extrabold tracking-tight"><BookOpenCheck className="h-6 w-6 text-tick" aria-hidden />Dari mana datanya?</h2>
        <ul className="mt-5 flex flex-col gap-3">
          {SOURCES.map(([n, d]) => (
            <li key={n} className="border-l-2 border-tick/40 pl-3">
              <p className="text-[14px] font-semibold">{n}</p>
              <p className="text-[13px] leading-snug text-fg-dim">{d}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[12.5px] leading-snug text-fg-faint">Sumber dan waktu data ditampilkan di tiap halaman. Sebagian sumber tidak resmi atau tertunda, dan itu ditandai.</p>
      </div>
      <div>
        <h2 className="text-[24px] font-extrabold tracking-tight">Pertanyaan umum</h2>
        <div className="mt-5 flex flex-col gap-2">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group rounded-2xl border border-line/40 bg-surface/50 px-4 py-3 backdrop-blur open:border-tick/40">
              <summary className="cursor-pointer list-none text-[14px] font-semibold marker:content-none">{q}</summary>
              <p className="mt-2 text-[13px] leading-relaxed text-fg-dim">{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
