# Pasang AQUANT CORE di server sendiri (Ubuntu)

Vercel tetap dibiarkan hidup sampai langkah 8 lolos.

1. **Server:** Ubuntu 24.04, minimal 2 inti dan 4 GB (8 GB untuk pelanggan berbayar). Buka port 22, 80, 443.
2. **DNS:** di DomaiNesia, A record `aquantcore.com` dan `www` -> IP server (ganti dari IP Vercel saat server sudah siap).
3. **Di server:**
   ```bash
   sudo apt update && sudo apt install -y git curl
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER   # lalu keluar dan masuk lagi
   sudo timedatectl set-timezone UTC
   sudo mkdir -p /opt/aqta && sudo chown $USER /opt/aqta
   git clone -b berbayar https://github.com/kumiskimay-ctrl/aqta-terminal /opt/aqta
   cd /opt/aqta && cp .env.example .env && chmod 600 .env && nano .env
   ```
4. **Isi `.env`** (salin dari Vercel atau sumber aslinya): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, AUTH_SECRET (buat baru: `openssl rand -hex 32`), ALLOWED_EMAILS=*, ADMIN_EMAILS (email Anda), APP_URL=https://aquantcore.com, CRON_SECRET (buat baru), UPSTASH_*, ETHERSCAN_API_KEY, AI_*, VAPID_* (salin persis agar notifikasi lama tetap cocok), IDX_RELAY_*, INGEST_TOKEN, PAYWALL=0.
5. **Google Cloud Console:** tambah redirect URI `https://aquantcore.com/api/auth/callback`.
6. **Jalankan:** `docker compose up -d --build`, lalu buka https://aquantcore.com dan coba setiap menu.
7. **Jadwal:** `crontab deploy/crontab`. Setelah log `~/aqta-cron.log` menunjukkan HTTP 200, matikan workflow jadwal di GitHub (tab Actions -> pilih workflow -> Disable). GitHub tidak lagi mengirim email bila kesehatan data gagal; periksa log atau pasang pemantau uptime.
8. **Uji beban** (dari laptop): `npm ci`, lalu `AUTH_SECRET=... node scripts/uji-beban.mjs https://aquantcore.com`.
9. **Pembayaran:** daftar Midtrans, isi MIDTRANS_SERVER_KEY (sandbox), di dasbor Midtrans isi Payment Notification URL `https://aquantcore.com/api/billing/notify`, set PAYWALL=1, `docker compose up -d`. Coba bayar dengan akun bukan admin. Kalau berhasil, ganti kunci produksi dan MIDTRANS_PRODUCTION=1.

**Memperbarui:** `git pull && docker compose up -d --build`
**Kembali ke keadaan lama:** pengguna tetap bisa memakai alamat Vercel.

Catatan: pengembalian dana tidak otomatis mencabut akses; tangguhkan akunnya lewat /admin. Notifikasi push tidak ikut berhenti saat langganan habis.

## Cadangan database
Upstash tetap database utama; server menyimpan salinan harian di `/opt/aqta/cadangan` (30 hari terakhir).
- Coba sekali setelah `.env` terisi: `./deploy/cadangan.sh` (harus muncul "cadangan OK").
- Jadwal otomatis ikut terpasang lewat `crontab deploy/crontab`; periksa `~/aqta-cadangan.log`.
- Pulihkan data yang hilang: `./deploy/cadangan.sh pulihkan cadangan/aqta-YYYY-MM-DD.json.gz`. Hanya mengisi yang hilang, tidak menimpa. Anggota daftar yang sudah dihapus sebelum daftarnya hilang bisa muncul lagi.
- `--env-file` Docker membaca tanda kutip apa adanya; skrip sudah membuangnya.
- Berkas cadangan berisi data pelanggan: jangan dibagikan atau dimasukkan ke Git.
