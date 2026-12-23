import type { Metadata } from "next";
import { Contact } from "@/components/legal/Contact";
import { REFUND_POLICY } from "@/lib/contact";
import { planDays, planPrice } from "@/server/billing";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Harga · AQUANT CORE" };

/** Halaman publik: produk, harga, cara bayar, refund, dan kontak. */
export default function HargaPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6 text-[14px] text-fg-dim">
      <h1 className="text-xl font-semibold text-fg">AQUANT CORE</h1>
      <p>Aplikasi web berisi data dan informasi pasar kripto, saham IDX, on-chain, dan makro untuk edukasi. Bukan saran investasi.</p>
      <div className="panel p-5">
        <p className="text-fg">Langganan {planDays()} hari</p>
        <p className="text-2xl font-semibold text-fg">Rp{planPrice().toLocaleString("id-ID")}</p>
        <p className="text-[12px]">Tidak diperpanjang otomatis.</p>
        <a href="/langganan" className="mt-4 block rounded-lg border border-line-strong px-4 py-2 text-center font-medium text-fg hover:bg-raised">
          Berlangganan
        </a>
      </div>
      <h2 className="font-semibold text-fg">Cara membeli</h2>
      <ol className="list-decimal pl-5">
        <li>Masuk dengan akun Google.</li>
        <li>Buka halaman Langganan, tekan Bayar sekarang.</li>
        <li>Selesaikan pembayaran lewat Midtrans. Akses aktif otomatis setelah pembayaran berhasil.</li>
      </ol>
      <h2 className="font-semibold text-fg">Pengembalian dana</h2>
      <p>{REFUND_POLICY}</p>
      <h2 className="font-semibold text-fg">Kontak</h2>
      <Contact />
      <p className="flex gap-4 text-[12px]">
        <a className="underline" href="/login">Masuk</a>
        <a className="underline" href="/terms">Ketentuan</a>
        <a className="underline" href="/privacy">Privasi</a>
      </p>
    </main>
  );
}
