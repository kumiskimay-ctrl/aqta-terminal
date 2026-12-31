import type { Metadata } from "next";
import { LogoMark, LogoWordmark } from "@/components/Logo";
import { Why } from "@/components/login/Why";
import { About, FAQ, Faq } from "@/components/login/About";
import { Glossary, Proof, VerdictFlow } from "@/components/login/Proof";
import { ResultsGallery } from "@/components/legal/ResultsGallery";
import { GoogleButton } from "@/components/login/GoogleButton";
import { FinalCta, Honesty, PricingTeaser, Showcase } from "@/components/login/Showcase";
import { ARTICLES } from "@/lib/articles";
import { ECO_COUNTS, TOOL_COUNT, ToolCatalog } from "@/components/login/ToolCatalog";

export const metadata: Metadata = {
  title: "AQUANT CORE: terminal riset kripto dan saham Indonesia",
  description: "Masuk ke AQUANT CORE: satu akun untuk riset kripto dan saham Indonesia, dengan keputusan yang disertai alasan, tingkat keyakinan, dan batas risiko.",
  alternates: { canonical: "/login" },
  robots: { index: true, follow: true },
};

const JSONLD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": "https://aquantcore.com/#org", name: "AQUANT CORE", alternateName: ["AQUANTCORE", "Aquant Core", "AquantCore", "aquantcore.com"], url: "https://aquantcore.com", logo: "https://aquantcore.com/icon.png", sameAs: ["https://www.instagram.com/aquantcore/"] },
    { "@type": "SoftwareApplication", "@id": "https://aquantcore.com/#app", name: "AQUANT CORE", applicationCategory: "FinanceApplication", operatingSystem: "Web", inLanguage: "id-ID", url: "https://aquantcore.com", publisher: { "@id": "https://aquantcore.com/#org" } },
    { "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    { "@type": "WebSite", "@id": "https://aquantcore.com/#web", url: "https://aquantcore.com", name: "AQUANT CORE", alternateName: ["AQUANTCORE", "Aquant Core", "AquantCore"], inLanguage: "id-ID", publisher: { "@id": "https://aquantcore.com/#org" } },
  ],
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
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSONLD) }} />
      <div aria-hidden className="login-grid pointer-events-none absolute inset-x-0 top-0 h-[44rem] opacity-40" />
      <div aria-hidden className="login-blob pointer-events-none absolute -top-40 left-[8%] h-[28rem] w-[28rem] rounded-full bg-tick/20 blur-3xl" />
      <div aria-hidden className="login-blob login-blob-2 pointer-events-none absolute -top-24 right-[6%] h-[24rem] w-[24rem] rounded-full bg-[#3b82f6]/15 blur-3xl" />

      <header className="sticky top-0 z-20 border-b border-line/30 bg-canvas/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 lg:px-10">
          <span className="flex items-center gap-2.5"><LogoMark size={30} /><LogoWordmark size={14} /></span>
          <div className="flex items-center gap-2"><a href="/artikel" className="hidden h-9 items-center rounded-full px-3 text-[13px] font-semibold text-fg-dim transition hover:text-fg sm:flex">Artikel</a><a href="/harga" className="hidden h-9 items-center rounded-full px-3 text-[13px] font-semibold text-fg-dim transition hover:text-fg sm:flex">Harga</a><a href="#akun" className="hidden h-9 items-center whitespace-nowrap sm:flex rounded-full border border-line-strong px-3 text-[13px] font-semibold text-fg-dim transition hover:text-fg">Masuk ID</a><GoogleButton size="sm" label="Masuk" /></div>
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
          <a href="#akun" className="mt-6 inline-flex h-11 items-center rounded-full border border-tick/50 bg-tick/10 px-5 text-[14px] font-bold text-tick transition hover:bg-tick/20">Daftar atau masuk dengan ID dan kata sandi</a>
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

        <div className="mt-16 overflow-hidden text-[13.5px] text-fg-dim"><ResultsGallery /></div>

        <div className="mt-20"><Showcase /></div>
        <div className="mt-20"><Why toolCount={TOOL_COUNT} eco={ECO_COUNTS} /></div>
        <div className="mt-20"><About /></div>
        <div className="mt-20"><ToolCatalog /></div>
        <div className="mt-20"><Honesty /></div>
        <div className="mt-20"><VerdictFlow /></div>
        <div className="mt-20"><Proof /></div>
        <div className="mt-20"><PricingTeaser /></div>
        <section aria-labelledby="belajar" className="mx-auto mt-20 max-w-5xl">
          <div className="flex items-end justify-between gap-4">
            <h2 id="belajar" className="text-[24px] font-extrabold tracking-tight sm:text-[28px]">Belajar membaca pasar</h2>
            <a href="/artikel" className="shrink-0 text-[13px] font-semibold text-tick hover:underline">Semua artikel</a>
          </div>
          <ul className="mt-5 grid gap-3 sm:grid-cols-3">
            {ARTICLES.slice(0, 3).map((a) => (
              <li key={a.slug}><a href={`/artikel/${a.slug}`} className="block h-full rounded-2xl border border-line/40 bg-surface/50 p-4 transition hover:border-tick/40"><span className="text-[11.5px] font-semibold text-tick">{a.category}</span><span className="mt-1.5 block text-[14.5px] font-bold leading-snug">{a.title}</span></a></li>
            ))}
          </ul>
        </section>
        <div className="mt-20"><Faq /></div>
        <div className="mt-16"><Glossary /></div>
        <div className="mt-20"><FinalCta /></div>

        <footer className="mt-16 border-t border-line/30 pt-6 text-center text-[12px] leading-relaxed text-fg-faint">
          <p>Semua data, chart, dan sinyal hanya untuk informasi dan edukasi, bukan saran investasi. Lakukan riset sendiri sebelum mengambil keputusan.</p>
          <p className="mt-2">
            Dengan masuk, Anda menyetujui <a href="/terms" className="underline hover:text-fg">ketentuan layanan</a> dan <a href="/privacy" className="underline hover:text-fg">kebijakan privasi</a>
            {" · "}<a href="/tentang" className="underline hover:text-fg">Apa itu AQUANT CORE</a>{" · "}<a href="/artikel" className="underline hover:text-fg">Artikel</a>{" · "}<a href="/harga" className="underline hover:text-fg">Harga langganan dan kontak</a>
          </p>
        </footer>
      </div>
    </main>
  );
}
