import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { Contact } from "@/components/legal/Contact";
import { REFUND_POLICY } from "@/lib/contact";

export const metadata: Metadata = { title: "Ketentuan layanan · AQUANT CORE", alternates: { canonical: "/terms" } };

export const dynamic = "force-dynamic";

export default function TermsPage() {
  const paid = process.env.PAYWALL === "1";
  return (
    <LegalPage title="Ketentuan layanan" updated="23 Desember 2026">
      <p>Dengan masuk ke AQUANT CORE, Anda menyetujui ketentuan berikut.</p>
      <h2>Bukan saran investasi</h2>
      <p>
        Semua data, chart, indikator, heatmap, dan sinyal di AQUANT CORE hanya untuk informasi dan edukasi. Ini bukan saran keuangan, investasi, atau perdagangan.
        Keputusan dan risikonya sepenuhnya milik Anda.
      </p>
      <h2>Akurasi data</h2>
      <p>
        Data berasal dari API publik pihak ketiga dan bisa terlambat, tidak lengkap, atau keliru. Beberapa angka, seperti heatmap likuidasi, adalah estimasi
        model. Kami tidak menjamin ketersediaan atau ketepatan data.
      </p>
      <h2>Pemakaian yang wajar</h2>
      <ul>
        <li>{paid ? "Satu akun untuk satu orang; data tidak boleh dijual atau disebarkan ulang." : "Gunakan untuk keperluan pribadi; data tidak boleh dijual atau disebarkan ulang."}</li>
        <li>Fitur AI memiliki batas pemakaian wajar per akun.</li>
        <li>Jangan membebani layanan dengan permintaan otomatis berlebihan atau mencoba membobol sistem login.</li>
        <li>Akses bisa dibatasi atau dicabut jika ketentuan ini dilanggar.</li>
      </ul>
      <h2>Langganan</h2>
      <p>
        {paid ? "Akses memerlukan langganan berbayar." : "Sebagian atau seluruh akses dapat dikenakan biaya langganan."} Harga dan masa aktif tercantum di{" "}
        <a className="text-tick underline" href="/harga">halaman harga</a>. Langganan tidak diperpanjang otomatis. Fitur dapat berubah, ditambah, atau dihentikan sewaktu-waktu.
      </p>
      <h2>Pengembalian dana</h2>
      <p>{REFUND_POLICY}</p>
      <h2>Kontak</h2>
      <Contact />
      <h2>Privasi</h2>
      <p>
        Cara kami memakai data login Google dijelaskan di{" "}
        <a className="text-tick underline" href="/privacy">
          kebijakan privasi
        </a>
        .
      </p>
    </LegalPage>
  );
}
