import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Kebijakan privasi · AQUANT LABS" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Kebijakan privasi" updated="26 November 2026">
      <p>
        AQUANT LABS adalah dasbor data pasar kripto, saham IDX, dan makro yang gratis. Halaman ini menjelaskan data apa yang kami pakai saat Anda masuk dengan
        akun Google, dan apa yang tidak kami lakukan dengan data itu.
      </p>
      <h2>Data yang kami terima dari Google</h2>
      <ul>
        <li>Alamat email Google Anda.</li>
        <li>Nama dan foto profil yang ditampilkan Google.</li>
      </ul>
      <p>
        Kami hanya meminta izin dasar <code>openid</code>, <code>email</code>, dan <code>profile</code>. AQUANT LABS tidak bisa membaca Gmail, Drive, kontak, kalender,
        atau data Google lain milik Anda.
      </p>
      <h2>Cara kami memakai data itu</h2>
      <ul>
        <li>Memastikan Anda boleh masuk ke terminal.</li>
        <li>Menampilkan nama atau inisial Anda di menu akun.</li>
      </ul>
      <p>
        Data login disimpan di cookie terenkripsi di browser Anda dan berakhir otomatis (bawaan 7 hari) atau saat Anda keluar. Kami tidak punya database
        pengguna, tidak menjual data, tidak membagikannya ke pihak lain, dan tidak memakainya untuk iklan.
      </p>
      <h2>Data yang tersimpan di perangkat Anda</h2>
      <p>
        Watchlist, favorit, gambar di chart, tata letak, alamat wallet yang Anda pantau, jurnal trading, alert harga, dan akun paper trading simulasi disimpan di penyimpanan lokal browser Anda sendiri (localStorage),
        bukan di server kami. Anda bisa menghapusnya kapan saja dengan membersihkan data situs di browser.
      </p>
      <h2>Layanan pihak ketiga</h2>
      <p>
        Data pasar diambil dari API publik (misalnya bursa kripto, CoinGecko, DefiLlama, TradingView). Saat Anda mencari alamat wallet atau koin, permintaan itu
        diteruskan ke penyedia data tersebut tanpa menyertakan email Anda. Aplikasi ini dihosting di Vercel, yang dapat mencatat log teknis standar seperti alamat
        IP untuk keamanan dan keandalan.
      </p>
      <h2>Menghapus akses</h2>
      <p>
        Anda bisa mencabut akses AQUANT LABS kapan saja di <a className="text-tick underline" href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.
        Karena kami tidak menyimpan data Anda di server, tidak ada data lain yang perlu dihapus.
      </p>
      <h2>Perubahan</h2>
      <p>Jika kebijakan ini berubah, tanggal di atas akan diperbarui.</p>
    </LegalPage>
  );
}
