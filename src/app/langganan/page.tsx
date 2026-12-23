import type { Metadata } from "next";
import { headers } from "next/headers";
import { paidUntil, planDays, planPrice, paymentReady } from "@/server/billing";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Langganan · AQUANT LABS" };

const ERRORS: Record<string, string> = {
  belum: "Pembayaran belum diaktifkan. Hubungi admin.",
  limit: "Terlalu banyak percobaan. Coba lagi 10 menit lagi.",
  gagal: "Halaman pembayaran tidak bisa dibuka. Coba lagi sebentar.",
};

export default async function LanggananPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const raw = (await headers()).get("x-aqta-user");
  const email = raw ? decodeURIComponent(raw) : "";
  const until = email ? await paidUntil(email).catch(() => 0) : 0;
  const active = until > Date.now();
  const error = ERRORS[(await searchParams).error ?? ""];
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6 text-[14px] text-fg-dim">
      <h1 className="text-xl font-semibold text-fg">Langganan AQUANT LABS</h1>
      <p>{email}</p>
      {active ? (
        <p className="text-up">Aktif sampai {new Date(until).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "long" })}.</p>
      ) : (
        <p>Akun ini belum aktif.</p>
      )}
      <p>
        <b className="text-fg">Rp{planPrice().toLocaleString("id-ID")}</b> untuk {planDays()} hari. Data hanya untuk informasi dan edukasi, bukan saran investasi.
      </p>
      {error && <p className="text-down">{error}</p>}
      <form action="/api/billing/checkout" method="post">
        <button type="submit" disabled={!paymentReady()} className="w-full rounded-lg border border-line-strong px-4 py-2 font-medium text-fg hover:bg-raised disabled:opacity-50">
          {active ? "Perpanjang" : "Bayar sekarang"}
        </button>
      </form>
      <p className="text-[12px]">Setelah membayar, muat ulang halaman ini. Aktivasi biasanya butuh beberapa saat.</p>
      <p className="flex gap-4 text-[12px]">
        {active && <a className="underline" href="/">Buka terminal</a>}
        <a className="underline" href="/terms">Ketentuan</a>
        <a className="underline" href="/api/auth/logout">Keluar</a>
      </p>
    </main>
  );
}
