import type { Metadata } from "next";
import { LogoMark, LogoWordmark } from "@/components/Logo";
import { Why } from "@/components/login/Why";
import { About, Faq } from "@/components/login/About";
import { Glossary, Proof, VerdictFlow } from "@/components/login/Proof";
import { GoogleButton } from "@/components/login/GoogleButton";
import { SignalDemo } from "@/components/login/SignalDemo";
import { FinalCta, Honesty, PricingTeaser, Showcase } from "@/components/login/Showcase";
import { ECO_COUNTS, TOOL_COUNT, ToolCatalog } from "@/components/login/ToolCatalog";

export const metadata: Metadata = {
  title: "AQUANT CORE: terminal riset kripto dan saham Indonesia",
  description: "Masuk ke AQUANT CORE: satu akun untuk riset kripto dan saham Indonesia, dengan keputusan yang disertai alasan, tingkat keyakinan, dan batas risiko.",
  alternates: { canonical: "/login" },
  robots: { index: true, follow: true },
};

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
          <div className="flex items-center gap-2"><a href="/harga" className="hidden h-9 items-center rounded-full px-3 text-[13px] font-semibold text-fg-dim transition hover:text-fg sm:flex">Harga</a><GoogleButton size="sm" label="Masuk" /></div>
        </div>
      </header>

      <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-12 lg:px-10 lg:pt-20">
        {message && (
          <p role="alert" className="mx-auto mb-8 max-w-xl rounded-xl border border-down/30 bg-down/10 px-4 py-3 text-center text-down">
            {message}
          </p>
        )}

        <section className="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
          <div className="text-center lg:text-left">
            <p className="inline-flex items-center gap-2 rounded-full border border-tick/30 bg-tick/10 px-3.5 py-1.5 text-[12.5px] font-semibold text-tick">
              <span className="login-ping relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full rounded-full bg-tick opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-tick" /></span>
              {TOOL_COUNT} alat riset dalam satu akun
            </p>
            <h1 className="mt-5 text-[36px] font-extrabold leading-[1.06] tracking-tight sm:text-[54px]">
              Tahu <span className="login-text">kenapa</span> sebuah aset layak dilirik, sebelum Anda beli.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-[16.5px] leading-relaxed text-fg-dim lg:mx-0">
              Terminal riset kripto dan saham Indonesia yang menjawab tiga hal: layak masuk atau tunggu, di harga berapa, dan risikonya sebesar apa. Semuanya dengan alasan dalam bahasa sederhana.
            </p>
            <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row lg:justify-start sm:justify-center">
              <GoogleButton size="lg" label="Masuk dengan Google" />
              <a href="/harga" className="inline-flex h-13 items-center rounded-full border border-line-strong px-6 text-[14.5px] font-semibold text-fg transition hover:border-tick/50">Lihat harga</a>
            </div>
            <ul className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-[12.5px] text-fg-dim lg:justify-start">
              {["Masuk satu klik", "Data terisi otomatis", "Tanpa tagihan otomatis"].map((t) => <li key={t} className="flex items-center gap-1.5"><span aria-hidden className="text-tick">✓</span>{t}</li>)}
            </ul>
          </div>
          <SignalDemo />
        </section>

        <nav aria-label="Lompat ke bagian" className="mx-auto mt-12 flex flex-wrap justify-center gap-2 text-[13px] font-semibold">
          <a href="#unggulan" className="rounded-full border border-line/40 bg-surface/60 px-3.5 py-1.5 text-fg-dim transition hover:border-tick/50 hover:text-fg">Yang Anda dapat</a>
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

        <div className="mt-20"><Showcase /></div>
        <div className="mt-20"><Why toolCount={TOOL_COUNT} eco={ECO_COUNTS} /></div>
        <div className="mt-20"><About /></div>
        <div className="mt-20"><ToolCatalog /></div>
        <div className="mt-20"><Honesty /></div>
        <div className="mt-20"><VerdictFlow /></div>
        <div className="mt-20"><Proof /></div>
        <div className="mt-20"><PricingTeaser /></div>
        <div className="mt-20"><Faq /></div>
        <div className="mt-16"><Glossary /></div>
        <div className="mt-20"><FinalCta /></div>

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
