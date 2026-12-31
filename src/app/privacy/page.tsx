import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/LegalPage";
import { Contact } from "@/components/legal/Contact";

export const metadata: Metadata = { title: "Kebijakan privasi · AQUANT CORE", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <LegalPage title="Kebijakan privasi" updated="23 Desember 2026">
      <p>
        AQUANT CORE adalah dasbor data pasar kripto, saham IDX, dan makro. Halaman ini menjelaskan data apa yang kami pakai saat Anda masuk dengan
        akun Google, dan apa yang tidak kami lakukan dengan data itu.
      </p>
      <h2>Data yang kami terima dari Google</h2>
      <ul>
        <li>Alamat email Google Anda.</li>
        <li>Nama dan foto profil yang ditampilkan Google.</li>
      </ul>
      <p>
        Kami hanya meminta izin dasar <code>openid</code>, <code>email</code>, dan <code>profile</code>. AQUANT CORE tidak bisa membaca Gmail, Drive, kontak, kalender,
        atau data Google lain milik Anda.
      </p>
      <h2>Cara kami memakai data itu</h2>
      <ul>
        <li>Memastikan Anda boleh masuk ke terminal.</li>
        <li>Menampilkan nama atau inisial Anda di menu akun.</li>
        <li>Mengelola langganan: mengetahui akun mana yang aktif dan sampai kapan.</li>
      </ul>
      <p>
        Data login disimpan di cookie bertanda tangan di browser Anda dan berakhir otomatis (bawaan 7 hari) atau saat Anda keluar.
      </p>
      <h2>Data yang kami simpan di server</h2>
      <ul>
        <li>Email, nama, alamat foto profil, waktu dan jumlah login, serta pilihan tampilan terakhir.</li>
        <li>Masa aktif langganan dan catatan pesanan (email, jumlah, lama paket).</li>
        <li>Jika notifikasi diaktifkan: alamat notifikasi perangkat, email pemilik, pilihan notifikasi, dan alert harga aktif.</li>
      </ul>
      <p>Kami tidak menjual data Anda dan tidak memakainya untuk iklan. Data kartu atau rekening tidak pernah kami terima atau simpan.</p>
      <h2>Data yang tersimpan di perangkat Anda</h2>
      <p>
        Watchlist, favorit, gambar di chart, tata letak, alamat wallet yang Anda pantau, jurnal trading, alert harga, dan akun paper trading simulasi disimpan di penyimpanan lokal browser Anda sendiri (localStorage),
        bukan di server kami (kecuali alert harga bila notifikasi diaktifkan). Anda bisa menghapusnya kapan saja dengan membersihkan data situs di browser.
      </p>
      <h2>Layanan pihak ketiga</h2>
      <p>
        Data disimpan di layanan basis data Upstash. Data pasar diambil dari API publik (misalnya bursa kripto, CoinGecko, DefiLlama, TradingView). Saat Anda mencari alamat wallet atau koin, permintaan itu
        diteruskan ke penyedia data tersebut tanpa menyertakan email Anda. Aplikasi ini dihosting di Vercel, yang dapat mencatat log teknis standar seperti alamat
        IP untuk keamanan dan keandalan.
      </p>
      <h2>Pembayaran</h2>
      <p>{process.env.QRIS === "1" ? "Pembayaran dilakukan lewat QRIS dari aplikasi pembayaran Anda. Kami menyimpan email, paket, jumlah, dan waktu tagihan, serta teks notifikasi uang masuk terakhir paling lama 7 hari." : "Pembayaran diproses oleh Midtrans. Kami mengirim email Anda dan jumlah tagihan ke Midtrans; data pembayaran Anda diisi langsung di halaman mereka."}</p>
      <h2>Menghapus data</h2>
      <p>
        Anda bisa mencabut akses AQUANT CORE kapan saja di <a className="text-tick underline" href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.
        Untuk meminta data di server dihapus, hubungi kami:
      </p>
      <Contact />
      <h2>Perubahan</h2>
      <p>Jika kebijakan ini berubah, tanggal di atas akan diperbarui.</p>
    </LegalPage>
  );
}
