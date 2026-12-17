# Membuat AQUANT LABS online untuk publik (gratis, lewat Vercel)

Hasil akhirnya berupa alamat seperti `https://aqta-terminal.vercel.app`. Alamat itu bisa dibuka siapa saja dari HP atau laptop, cukup login Google, tanpa PowerShell.

Total waktunya sekitar 15 menit. Ada 3 bagian:

## Bagian 1: Taruh kode di GitHub (dibantu Claude)

1. Buat akun gratis di <https://github.com/signup> (bisa daftar pakai Gmail).
2. Hubungkan GitHub ke Claude: <https://claude.ai/connect-github>, lalu klik **Authorize**.
3. Buat repository kosong di <https://github.com/new>:
   - Repository name: `aqta-terminal`
   - Pilih **Private**
   - Jangan centang apa pun yang lain, lalu klik **Create repository**.
4. Kirim ke Claude di chat: "repo sudah dibuat: NAMA-AKUN-GITHUB/aqta-terminal". Claude yang akan mengunggah semua kodenya.

## Bagian 2: Pasang di Vercel

1. Buka <https://vercel.com/signup>, pilih **Hobby** (gratis), lalu **Continue with GitHub**.
2. Klik **Add New… → Project**. Di daftar repository, klik **Import** di sebelah `aqta-terminal`.
   (Kalau repository tidak muncul: klik **Adjust GitHub App Permissions**, lalu izinkan repository `aqta-terminal`.)
3. Buka bagian **Environment Variables** dan isi satu per satu (Key di kiri, Value di kanan):

   | Key | Value |
   | --- | --- |
   | `GOOGLE_CLIENT_ID` | Client ID dari Google |
   | `GOOGLE_CLIENT_SECRET` | Client secret dari Google |
   | `ALLOWED_EMAILS` | `*` agar semua akun Google bisa masuk. Atau isi daftar email dipisah koma kalau hanya orang tertentu |
   | `AUTH_SECRET` | Salin isi baris `AUTH_SECRET=` dari file `.env.local` di folder AQUANT LABS Anda (bagian setelah tanda `=`) |

4. Klik **Deploy** dan tunggu sekitar 2 sampai 3 menit sampai muncul "Congratulations".
5. Klik **Continue to Dashboard**. Di bagian **Domains** akan terlihat alamatnya, misalnya `aqta-terminal.vercel.app`. Salin alamat itu.
6. Buka **Settings → Environment Variables** dan tambahkan satu lagi:
   - Key: `APP_URL`
   - Value: `https://aqta-terminal.vercel.app` (pakai alamat Anda, tanpa garis miring di akhir)
7. Buka tab **Deployments**. Di deployment paling atas, klik **⋯ → Redeploy → Redeploy**.

## Bagian 3: Izinkan alamat baru di Google

1. Buka <https://console.cloud.google.com/apis/credentials> dan klik nama OAuth client yang sudah Anda buat.
2. Di **Authorized redirect URIs**, klik **Add URI**, lalu isi:
   `https://aqta-terminal.vercel.app/api/auth/callback` (pakai alamat Anda). Klik **Save**.
3. Supaya akun Google siapa pun bisa login (bukan hanya test user), buka **OAuth consent screen** (atau **Google Auth Platform → Audience**) dan klik **Publish app → Confirm**.
   Karena AQUANT LABS hanya meminta nama dan email, aplikasi tidak perlu diverifikasi Google. Saat login, pengguna mungkin melihat peringatan "Google hasn't verified this app". Mereka cukup klik **Advanced → Go to AQUANT LABS**.

Selesai. Bagikan alamatnya ke teman-teman Anda.

## Catatan

- **Gratis:** paket Hobby Vercel gratis untuk pemakaian non-komersial, dan cukup untuk puluhan pengguna. Server diatur di Singapura (`vercel.json`) supaya data bursa Asia bisa diakses.
- **Feed whale:** di Vercel, feed whale diperbarui setiap kali ada yang membuka halaman (paling lambat setiap 30 detik), bukan terus-menerus di latar belakang. Untuk pemakaian biasa hasilnya sama saja.
- **Mengubah siapa yang boleh masuk:** ganti nilai `ALLOWED_EMAILS` di Vercel, lalu Redeploy.
- **Update kode:** Claude cukup mengunggah perubahan ke GitHub. Vercel akan memasangnya otomatis dalam sekitar 2 menit.
