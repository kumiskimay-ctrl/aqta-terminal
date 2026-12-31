import type { Metadata } from "next";
import { Bitcoin, Check, Globe, Landmark, ShieldCheck, BadgeCheck, CalendarOff, Quote } from "lucide-react";
import { Contact } from "@/components/legal/Contact";
import { LogoFull } from "@/components/Logo";
import { ResultsGallery } from "@/components/legal/ResultsGallery";
import { MarketPreview } from "@/components/MarketPreview";
import { REFUND_POLICY } from "@/lib/contact";
import { TOOLS_TOTAL } from "@/lib/loginCatalog";
import { FOUNDER, TESTIMONIALS } from "@/lib/testimonials";
import { PLANS } from "@/server/billing";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Harga · AQUANT CORE", description: "Harga langganan AQUANT CORE mulai Rp50.000 per bulan: terminal riset kripto dan saham Indonesia. Paket berjangka, tanpa tagihan otomatis.", alternates: { canonical: "/harga" } };

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;
const MONTHLY = PLANS[0].price;
const BEST = PLANS[PLANS.length - 1].id;

/** Dua pasar dipisah agar pengunjung langsung tahu fitur mana untuk apa. */
const MARKETS = [
  {
    id: "crypto",
    icon: Bitcoin,
    title: "Crypto",
    intro: "Untuk kamu yang trading Bitcoin, altcoin, dan memecoin.",
    tone: { box: "border-tick/35", soft: "bg-tick/10 text-tick", text: "text-tick" },
    items: [
      ["Lihat harga & chart", "Harga crypto, peta warna naik-turun, dan chart dengan indikator."],
      ["Pantau pemain besar", "Transaksi dan posisi whale yang sedang terbuka."],
      ["Cari koin baru", "Pasangan baru dan yang sedang ramai di DEX."],
      ["Baca pasar futures", "Funding, open interest, dan zona likuidasi."],
      ["Analisis AI per koin", "Penjelasan kondisi koin."],
      ["Latihan & hitung risiko", "Paper trading tanpa uang asli, backtest, jurnal, dan kalkulator."],
      ["Alert", "Notifikasi saat harga menyentuh target atau ada transaksi besar."],
    ],
  },
  {
    id: "saham",
    icon: Landmark,
    title: "Saham Indonesia",
    intro: "Untuk kamu yang investasi atau trading saham di BEI.",
    tone: { box: "border-wallet/35", soft: "bg-wallet/10 text-wallet", text: "text-wallet" },
    items: [
      ["Saring saham", "Screener dan heatmap saham BEI, lengkap dengan sektornya."],
      ["Lihat arus asing", "Saham mana yang sedang dibeli atau dijual investor asing."],
      ["Cek mahal atau murah", "Perhitungan valuasi dengan beberapa metode."],
      ["Periksa laporan keuangan", "Skor kesehatan dan tanda bahaya dari angka laporan."],
      ["Siapa pemiliknya", "Daftar pemegang saham 1% ke atas dan perubahannya."],
      ["Analisis AI per saham", "Ringkasan emiten dan tanya jawab."],
      ["Berita & kalkulator", "Berita pasar modal, hitung average, dividen, dan rights issue."],
    ],
  },
] as const;

/** Halaman publik: produk, harga, cara bayar, refund, dan kontak. */
export default function HargaPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-14 px-5 py-8 text-[14px] text-fg-dim">
      <header className="flex items-center justify-between">
        <LogoFull size={34} />
        <a href="/login" className="rounded-full border border-line-strong px-4 py-2 text-[13px] font-medium text-fg hover:bg-raised">Masuk</a>
      </header>

      <section className="relative text-center">
        <div aria-hidden className="pointer-events-none absolute -top-16 left-1/2 h-64 w-[min(36rem,90vw)] -translate-x-1/2 rounded-full bg-tick/15 blur-3xl" />
        <p className="relative mx-auto inline-block rounded-full border border-tick/30 bg-tick/10 px-3 py-1 text-[12px] font-semibold text-tick">Crypto · Saham IDX · On-chain · Makro</p>
        <h1 className="relative mt-4 text-3xl font-extrabold leading-tight tracking-tight text-fg sm:text-5xl">
          Satu terminal untuk
          <span className="block bg-gradient-to-r from-tick to-wallet bg-clip-text text-transparent">membaca pasar.</span>
        </h1>
        <p className="relative mx-auto mt-4 max-w-xl text-[15px]">Data, chart, dan analisis untuk Crypto dan Saham Indonesia. Menunya dipisah, jadi tidak bikin bingung.</p>
        <a href="#paket" className="relative mt-6 inline-block rounded-full bg-tick px-7 py-3 text-[15px] font-bold text-canvas shadow-[0_10px_40px_rgba(0,230,138,0.35)] transition hover:-translate-y-0.5">
          Mulai dari {rp(MONTHLY)}
        </a>
        <dl className="relative mx-auto mt-10 grid max-w-2xl grid-cols-3 divide-x divide-line overflow-hidden rounded-2xl border border-line bg-panel/60 backdrop-blur">
          {[[`${TOOLS_TOTAL}`, "alat riset"], ["2", "pasar: crypto dan saham IDX"], ["0", "tagihan otomatis"]].map(([v, l]) => (
            <div key={l} className="px-3 py-4">
              <dt className="text-3xl font-extrabold tabular-nums tracking-tight text-fg sm:text-4xl">{v}</dt>
              <dd className="mt-1 text-[12px] leading-snug">{l}</dd>
            </div>
          ))}
        </dl>
      </section>

      <MarketPreview />

      <section aria-label="Prinsip AQUANT CORE">
        <h2 className="text-center text-2xl font-bold text-fg">Dibuat supaya kamu tidak ditipu angka</h2>
        <p className="mt-1 text-center">Tiga janji yang kami pegang di setiap halaman.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            [ShieldCheck, "Data pasar nyata", "Tidak ada data karangan atau angka tebakan yang disajikan seolah-olah fakta. Bila data belum tersedia, kami bilang belum tersedia."],
            [BadgeCheck, "Jujur soal bukti", "Sinyal yang belum terbukti diberi label belum terbukti, lengkap dengan batas dan ukuran sampelnya. Tidak ada janji untung."],
            [CalendarOff, "Bayar sekali per paket", "Tidak ada tagihan otomatis. Paket habis, akses berhenti, dan kamu yang memutuskan perpanjang atau tidak."],
          ].map(([Icon, title, text]) => {
            const I = Icon as typeof ShieldCheck;
            return (
              <div key={title as string} className="rounded-3xl border border-line bg-panel/70 p-6">
                <span className="grid size-11 place-items-center rounded-2xl bg-tick/10 text-tick"><I size={22} aria-hidden /></span>
                <h3 className="mt-4 text-[16px] font-bold text-fg">{title as string}</h3>
                <p className="mt-1.5 leading-relaxed">{text as string}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section id="fitur">
        <h2 className="text-center text-2xl font-bold text-fg">Dua pasar, dipisah rapi</h2>
        <p className="mt-1 text-center">Di aplikasi, Crypto dan Saham punya menu sendiri. Kamu pilih mau masuk ke mana.</p>
        <nav aria-label="Lompat ke pasar" className="mt-4 flex justify-center gap-3">
          {MARKETS.map((m) => (
            <a key={m.id} href={`#${m.id}`} className={`inline-flex items-center gap-2 rounded-full border ${m.tone.box} ${m.tone.soft} px-4 py-2 text-[13px] font-semibold`}>
              <m.icon size={16} aria-hidden />
              {m.title}
            </a>
          ))}
        </nav>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          {MARKETS.map((m) => (
            <div key={m.id} id={m.id} className={`scroll-mt-4 rounded-3xl border-2 ${m.tone.box} bg-panel/80 p-6`}>
              <div className="flex items-center gap-3">
                <span className={`grid size-12 place-items-center rounded-2xl ${m.tone.soft}`}><m.icon size={24} aria-hidden /></span>
                <h3 className={`text-xl font-extrabold ${m.tone.text}`}>{m.title}</h3>
              </div>
              <p className="mt-3 text-fg">{m.intro}</p>
              <ul className="mt-4 flex flex-col divide-y divide-line">
                {m.items.map(([title, text]) => (
                  <li key={title} className="flex gap-3 py-3">
                    <Check size={18} className={`mt-0.5 shrink-0 ${m.tone.text}`} aria-hidden />
                    <div>
                      <p className="text-[15px] font-semibold text-fg">{title}</p>
                      <p className="mt-0.5">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-5 flex items-start justify-center gap-2 text-center">
          <Globe size={18} className="mt-0.5 shrink-0 text-violet" aria-hidden />
          <span><b className="text-fg">Untuk keduanya:</b> data ekonomi global, suku bunga, dan kalender ekonomi.</span>
        </p>
      </section>


      <ResultsGallery />

      <section aria-label="Cerita pembuat dan testimoni" className="flex flex-col gap-5">
        <figure className="relative overflow-hidden rounded-3xl border border-tick/30 bg-gradient-to-br from-tick/10 via-panel to-panel p-7 sm:p-10">
          <Quote aria-hidden size={56} className="absolute right-6 top-6 text-tick/15" />
          <blockquote className="relative max-w-3xl text-xl font-semibold leading-snug text-fg sm:text-2xl">{FOUNDER.quote}</blockquote>
          <figcaption className="relative mt-5 flex items-center gap-3">
            <span aria-hidden className="grid size-11 place-items-center rounded-full bg-tick text-[15px] font-extrabold text-canvas">{FOUNDER.name.split(" ").slice(0, 1).map((w) => w[0]).join("")}{FOUNDER.name.split(" ").slice(-1)[0][0]}</span>
            <span><b className="block text-fg">{FOUNDER.name}</b><span className="text-[12.5px]">{FOUNDER.role}</span></span>
          </figcaption>
        </figure>
        {TESTIMONIALS.length > 0 && (
          <div className="grid gap-4 md:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <figure key={t.name + t.quote} className="flex flex-col rounded-3xl border border-line bg-panel/70 p-6">
                <blockquote className="text-[15px] leading-relaxed text-fg">“{t.quote}”</blockquote>
                <figcaption className="mt-auto pt-4"><b className="block text-fg">{t.name}</b><span className="text-[12.5px]">{t.role}</span></figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      <section id="paket" className="scroll-mt-6">
        <h2 className="text-center text-2xl font-bold text-fg">Pilih paketmu</h2>
        <p className="mt-1 text-center">Satu langganan sudah termasuk Crypto dan Saham. Makin lama, makin murah.</p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {PLANS.map((plan) => {
            const months = plan.days / 30;
            const saved = MONTHLY * months - plan.price;
            const best = plan.id === BEST;
            return (
              <div key={plan.id} className={`relative flex flex-col rounded-3xl border p-6 transition hover:-translate-y-1 ${best ? "border-tick bg-gradient-to-b from-tick/15 to-panel shadow-[0_20px_60px_rgba(0,230,138,0.18)]" : "border-line-strong bg-panel"}`}>
                {best && <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-tick px-3 py-1 text-[11px] font-bold uppercase text-canvas">Paling hemat</span>}
                <h3 className="text-[15px] font-semibold text-fg">{plan.label}</h3>
                <p className="mt-3 text-4xl font-extrabold tracking-tight text-fg tabular-nums">{rp(Math.round(plan.price / months / 100) * 100)}</p>
                <p className="text-[12px]">per bulan</p>
                <p className="mt-3 text-fg">
                  Bayar {rp(plan.price)} untuk {plan.days} hari
                </p>
                <p className={`text-[13px] font-semibold ${saved > 0 ? "text-tick" : "text-fg-faint"}`}>{saved > 0 ? `Hemat ${rp(saved)}` : "Fleksibel, tanpa komitmen"}</p>
                <ul className="my-5 flex flex-col gap-2">
                  {["Menu Crypto dan Saham Indonesia", "Analisis AI crypto dan saham", "Tanpa tagihan otomatis"].map((t) => (
                    <li key={t} className="flex items-start gap-2"><Check size={16} className="mt-0.5 shrink-0 text-tick" aria-hidden />{t}</li>
                  ))}
                </ul>
                <a href="/langganan" className={`mt-auto block rounded-xl px-4 py-3 text-center font-bold transition ${best ? "bg-tick text-canvas hover:brightness-110" : "border border-line-strong text-fg hover:bg-raised"}`}>
                  Ambil {plan.label}
                </a>
              </div>
            );
          })}
        </div>
      </section>


      <section aria-label="Pertanyaan umum">
        <h2 className="text-center text-2xl font-bold text-fg">Pertanyaan yang sering muncul</h2>
        <div className="mx-auto mt-5 flex max-w-3xl flex-col gap-2">
          {[
            ["Apakah ini saran investasi?", "Bukan. AQUANT CORE adalah alat riset: data, chart, dan analisis untuk membantu kamu membaca pasar. Keputusan dan risikonya tetap di tanganmu."],
            ["Apakah saya perlu menghubungkan akun bursa?", "Tidak. Tidak ada API key dan tidak ada order sungguhan. Paper trading memakai saldo virtual."],
            ["Apakah akan ditagih otomatis tiap bulan?", "Tidak. Kamu membayar per paket 1, 3, atau 6 bulan. Setelah habis, tidak ada tagihan lanjutan."],
            ["Bagaimana kalau saya tidak cocok?", "Lihat kebijakan pengembalian dana di bawah, atau hubungi kontak yang tertera."],
          ].map(([q, a]) => (
            <details key={q} className="group rounded-2xl border border-line bg-panel/70 px-5 py-4 open:border-tick/40">
              <summary className="cursor-pointer list-none font-semibold text-fg marker:hidden [&::-webkit-details-marker]:hidden"><span className="flex items-center justify-between gap-3">{q}<span aria-hidden className="text-tick transition group-open:rotate-45">+</span></span></summary>
              <p className="mt-2 leading-relaxed">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="font-semibold text-fg">Cara membeli</h2>
          <ol className="mt-2 list-decimal pl-5">
            <li>Masuk dengan akun Google.</li>
            <li>Buka halaman Langganan, pilih paket 1, 3, atau 6 bulan.</li>
            <li>{process.env.QRIS === "1" ? "Bayar lewat QRIS dengan nominal yang tertera. Akses aktif setelah pembayaran terbaca." : "Selesaikan pembayaran lewat Midtrans. Akses aktif otomatis setelah pembayaran berhasil."}</li>
          </ol>
        </div>
        <div>
          <h2 className="font-semibold text-fg">Pengembalian dana</h2>
          <p className="mt-2">{REFUND_POLICY}</p>
        </div>
        <div>
          <h2 className="font-semibold text-fg">Kontak</h2>
          <div className="mt-2"><Contact /></div>
        </div>
      </section>

      <footer className="border-t border-line pt-4 text-[12px] text-fg-faint">
        <p>Data dan analisis hanya untuk informasi dan edukasi, bukan saran investasi. Keuntungan tidak dijamin.</p>
        <p className="mt-2 flex gap-4">
          <a className="underline" href="/terms">Ketentuan</a>
          <a className="underline" href="/privacy">Privasi</a>
        </p>
      </footer>
    </main>
  );
}
