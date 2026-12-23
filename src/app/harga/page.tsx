import type { Metadata } from "next";
import { Bell, Bot, CandlestickChart, Check, Fish, Landmark, Wrench } from "lucide-react";
import { Contact } from "@/components/legal/Contact";
import { LogoFull } from "@/components/Logo";
import { REFUND_POLICY } from "@/lib/contact";
import { PLANS } from "@/server/billing";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Harga · AQUANT CORE" };

const rp = (n: number) => `Rp${n.toLocaleString("id-ID")}`;
const MONTHLY = PLANS[0].price;
const BEST = PLANS[PLANS.length - 1].id;

const FEATURES = [
  { icon: CandlestickChart, title: "Chart & screener", text: "300 kripto teratas, heatmap, sektor, dan chart penuh dengan indikator." },
  { icon: Landmark, title: "Saham IDX", text: "Screener, arus asing, valuasi, forensik keuangan, dan struktur pemilik." },
  { icon: Fish, title: "Whale & on-chain", text: "Transaksi besar, posisi whale, DEX, DeFi, dan funding." },
  { icon: Bot, title: "Analisis AI", text: "Ringkasan pasar dan analisis per koin atau saham, dengan kuota harian." },
  { icon: Wrench, title: "Alat trading", text: "Backtest, paper trading, jurnal, dan kalkulator risiko." },
  { icon: Bell, title: "Alert", text: "Notifikasi harga dan transaksi besar ke perangkatmu." },
];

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
        <p className="relative mx-auto inline-block rounded-full border border-tick/30 bg-tick/10 px-3 py-1 text-[12px] font-semibold text-tick">Kripto · Saham IDX · On-chain · Makro</p>
        <h1 className="relative mt-4 text-3xl font-extrabold leading-tight tracking-tight text-fg sm:text-5xl">
          Satu terminal untuk
          <span className="block bg-gradient-to-r from-tick to-wallet bg-clip-text text-transparent">membaca pasar.</span>
        </h1>
        <p className="relative mx-auto mt-4 max-w-xl text-[15px]">Berhenti buka banyak tab. Data, chart, pergerakan whale, dan analisis ada di satu tempat.</p>
        <a href="#paket" className="relative mt-6 inline-block rounded-full bg-tick px-7 py-3 text-[15px] font-bold text-canvas shadow-[0_10px_40px_rgba(0,230,138,0.35)] transition hover:-translate-y-0.5">
          Mulai dari {rp(MONTHLY)}
        </a>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl border border-line bg-panel/80 p-5">
            <span className="grid size-10 place-items-center rounded-xl bg-tick/10 text-tick"><Icon size={20} aria-hidden /></span>
            <h2 className="mt-3 text-[15px] font-semibold text-fg">{title}</h2>
            <p className="mt-1">{text}</p>
          </div>
        ))}
      </section>

      <section id="paket" className="scroll-mt-6">
        <h2 className="text-center text-2xl font-bold text-fg">Pilih paketmu</h2>
        <p className="mt-1 text-center">Semua paket membuka fitur yang sama. Makin lama, makin murah.</p>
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
                  {["Semua menu kripto dan saham", "Analisis AI dengan kuota harian", "Tidak diperpanjang otomatis"].map((t) => (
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

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="font-semibold text-fg">Cara membeli</h2>
          <ol className="mt-2 list-decimal pl-5">
            <li>Masuk dengan akun Google.</li>
            <li>Buka halaman Langganan, pilih paket 1, 3, atau 6 bulan.</li>
            <li>Selesaikan pembayaran lewat Midtrans. Akses aktif otomatis setelah pembayaran berhasil.</li>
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
