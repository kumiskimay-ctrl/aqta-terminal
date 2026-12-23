# Pasang AQUANT LABS di server sendiri (Ubuntu)

Vercel tetap dibiarkan hidup sampai langkah 8 lolos.

1. **Server:** Ubuntu 24.04, minimal 2 inti dan 4 GB (8 GB untuk pelanggan berbayar). Buka port 22, 80, 443.
2. **DNS:** A record `aquantlabs.id` -> IP server.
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
4. **Isi `.env`** (salin dari Vercel atau sumber aslinya): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, AUTH_SECRET (buat baru: `openssl rand -hex 32`), ALLOWED_EMAILS=*, ADMIN_EMAILS (email Anda), APP_URL=https://aquantlabs.id, CRON_SECRET (buat baru), UPSTASH_*, ETHERSCAN_API_KEY, AI_*, VAPID_* (salin persis agar notifikasi lama tetap cocok), IDX_RELAY_*, INGEST_TOKEN, PAYWALL=0.
5. **Google Cloud Console:** tambah redirect URI `https://aquantlabs.id/api/auth/callback`.
6. **Jalankan:** `docker compose up -d --build`, lalu buka https://aquantlabs.id dan coba setiap menu.
7. **Jadwal:** `crontab deploy/crontab`. Setelah log `~/aqta-cron.log` menunjukkan HTTP 200, matikan workflow jadwal di GitHub (tab Actions -> pilih workflow -> Disable). GitHub tidak lagi mengirim email bila kesehatan data gagal; periksa log atau pasang pemantau uptime.
8. **Uji beban** (dari laptop): `npm ci`, lalu `AUTH_SECRET=... node scripts/uji-beban.mjs https://aquantlabs.id`.
9. **Pembayaran:** daftar Midtrans, isi MIDTRANS_SERVER_KEY (sandbox), di dasbor Midtrans isi Payment Notification URL `https://aquantlabs.id/api/billing/notify`, set PAYWALL=1, `docker compose up -d`. Coba bayar dengan akun bukan admin. Kalau berhasil, ganti kunci produksi dan MIDTRANS_PRODUCTION=1.

**Memperbarui:** `git pull && docker compose up -d --build`
**Kembali ke keadaan lama:** pengguna tetap bisa memakai alamat Vercel.

Catatan: pengembalian dana tidak otomatis mencabut akses; tangguhkan akunnya lewat /admin. Notifikasi push tidak ikut berhenti saat langganan habis.
