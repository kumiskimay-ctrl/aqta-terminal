import type { Metadata } from "next";
import { LogoMark, LogoWordmark } from "@/components/Logo";
import { CryptoScene, StocksScene } from "@/components/login/Art";
import { HowFlow } from "@/components/login/HowFlow";
import { Why } from "@/components/login/Why";
import { About, Faq } from "@/components/login/About";
import { Glossary, Proof, VerdictFlow } from "@/components/login/Proof";
import { ECO_COUNTS, Principles, TOOL_COUNT, ToolCatalog } from "@/components/login/ToolCatalog";

export const metadata: Metadata = { title: "Masuk · AQUANT CORE" };

const ERRORS: Record<string, string> = {
  blokir: "Akun ini ditangguhkan. Hubungi pemilik terminal.",
  limit: "Terlalu banyak percobaan login. Coba lagi beberapa menit lagi.",
  ditolak: "Akun Google ini tidak ada di daftar yang diizinkan. Hubungi pemilik terminal.",
  batal: "Login dibatalkan.",
  sesi: "Sesi login kedaluwarsa. Coba lagi.",
  google: "Google tidak bisa memverifikasi login. Coba lagi sebentar lagi.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const message = error ? (ERRORS[error] ?? "Login gagal. Coba lagi.") : null;

  return (
    <main className="relative min-h-dvh overflow-x-hidden">
      <div aria-hidden className="login-grid pointer-events-none absolute inset-x-0 top-0 h-[44rem] opacity-40" />
      <div aria-hidden className="login-blob pointer-events-none absolute -top-40 left-[8%] h-[28rem] w-[28rem] rounded-full bg-tick/20 blur-3xl" />
      <div aria-hidden className="login-blob login-blob-2 pointer-events-none absolute -top-24 right-[6%] h-[24rem] w-[24rem] rounded-full bg-[#3b82f6]/15 blur-3xl" />

      <header className="sticky top-0 z-20 border-b border-line/30 bg-canvas/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 lg:px-10">
          <span className="flex items-center gap-2.5"><LogoMark size={30} /><LogoWordmark size={14} /></span>
          <a href="/api/auth/login" className="flex h-9 items-center gap-2 rounded-full bg-white px-4 text-[13px] font-semibold text-[#1f1f1f] shadow-sm transition hover:bg-white/90">
            <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            Masuk
          </a>
        </div>
      </header>

      <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-12 lg:px-10 lg:pt-20">
        {message && (
          <p role="alert" className="mx-auto mb-8 max-w-xl rounded-xl border border-down/30 bg-down/10 px-4 py-3 text-center text-down">
            {message}
          </p>
        )}

        <section className="mx-auto max-w-3xl text-center">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-tick/30 bg-tick/10 px-3.5 py-1.5 text-[12.5px] font-semibold text-tick">
            <span className="login-ping relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full rounded-full bg-tick opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-tick" /></span>
            {TOOL_COUNT} alat dalam satu akun
          </p>
          <h1 className="mt-5 text-[34px] font-extrabold leading-[1.08] tracking-tight sm:text-[52px]">
            Terminal riset untuk <span className="login-text">kripto</span> dan <span className="login-text">saham Indonesia</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[16px] leading-relaxed text-fg-dim">
            Lihat harga, ke mana uang besar bergerak, siapa pemilik sebuah saham, dan apakah harganya wajar, semua di satu tempat. Data terisi otomatis, setiap analisis dilengkapi bukti dan penjelasan dalam bahasa sederhana.
          </p>
        </section>

        <div className="mt-10"><HowFlow /></div>

        <div className="mx-auto mt-6 grid max-w-4xl gap-4 md:grid-cols-2">
          <a href="#alat-crypto" className="group overflow-hidden rounded-3xl border border-wallet/30 bg-surface/50 p-3 backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-wallet/60">
            <CryptoScene />
            <div className="px-2 pb-2 pt-3"><p className="text-[16px] font-extrabold text-wallet">AQUANT CRYPTO</p><p className="mt-0.5 text-[13px] leading-snug text-fg-dim">Paus, likuidasi, derivatif, on-chain, dan DeFi. Pasar yang buka 24 jam, dibaca lewat arus uangnya.</p></div>
          </a>
          <a href="#alat-stocks" className="group overflow-hidden rounded-3xl border border-tick/30 bg-surface/50 p-3 backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-tick/60">
            <StocksScene />
            <div className="px-2 pb-2 pt-3"><p className="text-[16px] font-extrabold text-tick">AQUANT STOCKS</p><p className="mt-0.5 text-[13px] leading-snug text-fg-dim">Saham Bursa Efek Indonesia: laporan keuangan, valuasi, pemilik, dan aliran dana asing.</p></div>
          </a>
        </div>

        <nav aria-label="Lompat ke bagian" className="mx-auto mt-8 flex flex-wrap justify-center gap-2 text-[13px] font-semibold">
          <a href="#apa" className="rounded-full border border-line/40 bg-surface/60 px-3.5 py-1.5 text-fg-dim transition hover:border-tick/50 hover:text-fg">Apa ini</a>
          <a href="#verdict" className="rounded-full border border-line/40 bg-surface/60 px-3.5 py-1.5 text-fg-dim transition hover:border-tick/50 hover:text-fg">Cara menilai</a>
          <a href="#cocok" className="rounded-full border border-line/40 bg-surface/60 px-3.5 py-1.5 text-fg-dim transition hover:border-tick/50 hover:text-fg">Cocok untuk siapa</a>
          {ECO_COUNTS.map((e) => <a key={e.id} href={`#alat-${e.id}`} className="rounded-full border border-line/40 bg-surface/60 px-3.5 py-1.5 text-fg-dim transition hover:border-tick/50 hover:text-fg">{e.name.replace("AQUANT ", "")} · {e.n} alat</a>)}
        </nav>

        <dl className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line/40 bg-line/40 md:grid-cols-4" aria-label="Ringkasan platform">
          {([[String(TOOL_COUNT), "alat dalam satu akun"], ["2", "ruang kerja: kripto dan saham BEI"], ["Otomatis", "data terisi sendiri, tanpa impor"], ["Mudah", "setiap hasil dijelaskan sederhana"]] as const).map(([n, l]) => (
            <div key={l} className="bg-surface/80 px-4 py-4 text-center backdrop-blur">
              <dt className="font-mono text-[22px] font-extrabold leading-none text-tick">{n}</dt>
              <dd className="mt-1.5 text-[12px] leading-snug text-fg-dim">{l}</dd>
            </div>
          ))}
        </dl>

        <section className="mt-12" aria-label="Prinsip AQUANT CORE"><Principles /></section>
        <div className="mt-20"><Why toolCount={TOOL_COUNT} eco={ECO_COUNTS} /></div>
        <div className="mt-20"><About /></div>
        <div className="mt-20"><VerdictFlow /></div>
        <div className="mt-20"><ToolCatalog /></div>
        <div className="mt-20"><Proof /></div>
        <div className="mt-20"><Glossary /></div>
        <div className="mt-20"><Faq /></div>

        <footer className="mt-16 border-t border-line/30 pt-6 text-center text-[12px] leading-relaxed text-fg-faint">
          <p>Semua data, chart, dan sinyal hanya untuk informasi dan edukasi, bukan saran investasi. Lakukan riset sendiri sebelum mengambil keputusan.</p>
          <p className="mt-2">
            Dengan masuk, Anda menyetujui <a href="/terms" className="underline hover:text-fg">ketentuan layanan</a> dan <a href="/privacy" className="underline hover:text-fg">kebijakan privasi</a>
            {" · "}<a href="/harga" className="underline hover:text-fg">Harga langganan dan kontak</a>
          </p>
        </footer>
      </div>
    </main>
  );
}
