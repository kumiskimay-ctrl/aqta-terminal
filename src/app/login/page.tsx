import type { Metadata } from "next";
import { LogoMark } from "@/components/Logo";
import { ToolCatalog } from "@/components/login/ToolCatalog";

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
    <main className="relative min-h-dvh overflow-x-hidden px-5 py-10 lg:px-10">
      {/* Latar: kisi halus dan cahaya */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-40 [background-image:linear-gradient(var(--color-line)_1px,transparent_1px),linear-gradient(90deg,var(--color-line)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]"
      />
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[40rem] -translate-x-1/2 rounded-full bg-tick/10 blur-3xl" />

      <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-10 lg:flex-row lg:items-start lg:gap-14">
      <div className="panel relative w-full max-w-sm shrink-0 self-center p-7 sm:p-8 lg:sticky lg:top-10 lg:self-start">
        <div className="flex items-center gap-3">
          <LogoMark size={44} className="drop-shadow-[0_8px_24px_rgba(0,230,138,0.35)]" />
          <div>
            <h1 className="text-[18px] font-semibold tracking-tight">AQUANT CORE</h1>
            <p className="text-fg-dim">Kripto, saham IDX, on-chain, dan makro</p>
          </div>
        </div>

        <p className="mt-6 text-fg-dim">Masuk dengan akun Google untuk membuka terminal.</p>

        {message && (
          <p role="alert" className="mt-4 rounded-lg border border-down/30 bg-down/10 px-3 py-2 text-down">
            {message}
          </p>
        )}

        <a
          href="/api/auth/login"
          className="mt-6 flex h-11 w-full items-center justify-center gap-3 rounded-xl bg-white font-semibold text-[#1f1f1f] shadow-sm transition hover:bg-white/90"
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          Masuk dengan Google
        </a>

        <p className="mt-5 text-center text-[11.5px] text-fg-faint">
          Dengan masuk, Anda menyetujui{" "}
          <a href="/terms" className="underline hover:text-fg">
            ketentuan layanan
          </a>{" "}
          dan{" "}
          <a href="/privacy" className="underline hover:text-fg">
            kebijakan privasi
          </a>
          .
        </p>
        <p className="mt-2 text-center text-[12px] text-fg-dim">
          <a href="/harga" className="underline hover:text-fg">
            Harga langganan dan kontak
          </a>
        </p>
      </div>
      <ToolCatalog />
      </div>
    </main>
  );
}
