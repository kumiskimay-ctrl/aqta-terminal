import type { Metadata } from "next";
import { headers } from "next/headers";
import { PLANS, paidUntil, paymentReady } from "@/server/billing";
import { expired, getInvoice, qrisOn } from "@/server/qris";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Langganan · AQUANT CORE" };

const ERRORS: Record<string, string> = {
  belum: "Pembayaran belum diaktifkan. Hubungi admin.",
  paket: "Pilih paket dulu.",
  limit: "Terlalu banyak percobaan. Coba lagi 10 menit lagi.",
  gagal: "Halaman pembayaran tidak bisa dibuka. Coba lagi sebentar.",
};

export default async function LanggananPage({ searchParams }: { searchParams: Promise<{ error?: string; inv?: string }> }) {
  const raw = (await headers()).get("x-aqta-user");
  const email = raw ? decodeURIComponent(raw) : "";
  const until = email ? await paidUntil(email).catch(() => 0) : 0;
  const active = until > Date.now();
  const q = await searchParams;
  const error = ERRORS[q.error ?? ""];
  const qris = qrisOn();
  const found = qris && q.inv ? await getInvoice(q.inv) : null;
  const inv = found && found.email === email.toLowerCase() ? found : null;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6 text-[14px] text-fg-dim">
      <h1 className="text-xl font-semibold text-fg">Langganan AQUANT CORE</h1>
      <p>{email}</p>
      {active ? (
        <p className="text-up">Aktif sampai {new Date(until).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "long" })}.</p>
      ) : (
        <p>Akun ini belum aktif.</p>
      )}
      <p>Data hanya untuk informasi dan edukasi, bukan saran investasi.</p>
      {error && <p className="text-down">{error}</p>}
      {inv?.status === "paid" && <p className="text-up">Pembayaran diterima. Terima kasih.</p>}
      {inv?.status === "rejected" && <p className="text-down">Tagihan dibatalkan. Hubungi admin lewat Instagram @aquantcore.</p>}
      {inv?.status === "open" && !expired(inv) && (
        <section className="flex flex-col items-center gap-2 rounded-lg border border-line-strong p-4 text-center">
          <p>Bayar <b>tepat</b> sejumlah</p>
          <p className="font-mono text-3xl font-semibold text-fg">Rp{inv.amount.toLocaleString("id-ID")}</p>
          <p className="text-[12px]">Jangan dibulatkan. Tiga angka terakhir adalah kode tagihanmu. Berlaku 24 jam.</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/qris.jpg" alt="Kode QRIS AQUANTCORE" className="w-full max-w-[280px] rounded-lg" />
          <a className="underline" href="/qris.jpg" download="qris-aquantcore.jpg">Simpan QRIS</a>
          <p className="text-[12px]">Bisa dari e-wallet atau mobile banking apa pun yang mendukung QRIS.</p>
          <a className="rounded-lg border border-line-strong px-4 py-2 font-medium text-fg hover:bg-raised" href={`/langganan?inv=${inv.id}`}>Sudah bayar? Cek status</a>
        </section>
      )}
      <form action={qris ? "/api/billing/qris" : "/api/billing/checkout"} method="post" className="flex flex-col gap-2">
        {PLANS.map((plan) => (
          <button key={plan.id} type="submit" name="plan" value={plan.id} disabled={!qris && !paymentReady()} className="flex justify-between rounded-lg border border-line-strong px-4 py-3 font-medium text-fg hover:bg-raised disabled:opacity-50">
            <span>{active ? "Perpanjang" : "Bayar"} {plan.label}</span>
            <span>Rp{plan.price.toLocaleString("id-ID")}</span>
          </button>
        ))}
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
