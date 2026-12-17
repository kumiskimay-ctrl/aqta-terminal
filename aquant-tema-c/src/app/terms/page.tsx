import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Ketentuan layanan · AQUANT LABS" };

export default function TermsPage() {
  return (
    <LegalPage title="Ketentuan layanan" updated="26 November 2026">
      <p>Dengan masuk ke AQUANT LABS, Anda menyetujui ketentuan berikut.</p>
      <h2>Bukan saran investasi</h2>
      <p>
        Semua data, chart, indikator, heatmap, dan sinyal di AQUANT LABS hanya untuk informasi dan edukasi. Ini bukan saran keuangan, investasi, atau perdagangan.
        Keputusan dan risikonya sepenuhnya milik Anda.
      </p>
      <h2>Akurasi data</h2>
      <p>
        Data berasal dari API publik pihak ketiga dan bisa terlambat, tidak lengkap, atau keliru. Beberapa angka, seperti heatmap likuidasi, adalah estimasi
        model. Kami tidak menjamin ketersediaan atau ketepatan data.
      </p>
      <h2>Pemakaian yang wajar</h2>
      <ul>
        <li>Gunakan untuk keperluan pribadi dan non-komersial.</li>
        <li>Jangan membebani layanan dengan permintaan otomatis berlebihan atau mencoba membobol sistem login.</li>
        <li>Akses bisa dibatasi atau dicabut jika ketentuan ini dilanggar.</li>
      </ul>
      <h2>Layanan gratis</h2>
      <p>AQUANT LABS disediakan gratis apa adanya. Fitur dapat berubah, ditambah, atau dihentikan sewaktu-waktu.</p>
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
