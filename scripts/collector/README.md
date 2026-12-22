# Kolektor data IDX (broker dan arus asing)

> Tidak wajib bila `IDX_RELAY_URL` sudah terpasang: server mengambil data ini sendiri lewat perantara itu. Kolektor hanya cadangan.

Server cloud ditolak Cloudflare di idx.co.id, jadi data ini diambil dari komputer pemilik dan dikirim ke aplikasi.
Pengguna aplikasi tidak perlu mengimpor apa pun; satu kali kirim melayani semua pengguna.

## Jalankan sekali (uji)
    APP_URL=https://<domain-aplikasi> CRON_SECRET=<isi secret yang sama dengan di Vercel> node scripts/collector/idx-collector.mjs

## Jadwalkan setelah bursa tutup (±18.30 WIB, hari kerja)
- Windows: Task Scheduler, jalankan `node scripts\collector\idx-collector.mjs` dengan variabel lingkungan di atas.
- macOS/Linux: `crontab -e`, lalu `35 18 * * 1-5 cd /path/aqta-terminal && APP_URL=... CRON_SECRET=... node scripts/collector/idx-collector.mjs`
  (jam di komputer dalam WIB; bila zona waktu lain, sesuaikan).

Bila skrip melaporkan "idx.co.id menolak", Cloudflare menantang koneksi itu. Skrip sengaja tidak melewati verifikasi bot.

## Windows, tanpa mengetik perintah
Klik dua kali `jalankan-kolektor.bat`. Pertama kali ia meminta alamat aplikasi dan CRON_SECRET, lalu membuat jadwal harian sendiri.

## Laporan kepemilikan ≥1% (KSEI), PDF dari IDX
IDX hanya menerbitkan PDF (halaman Data Kepemilikan Saham), dan situsnya dijaga Cloudflare, jadi satu-satunya langkah manual adalah mengunduh PDF dari browser Anda sebulan sekali. Sisanya otomatis:
- Pantau folder Unduhan terus-menerus (PDF baru yang namanya memuat "kepemilikan" dikirim sendiri):
  `INGEST_TOKEN=... node scripts/collector/kirim-kepemilikan.mjs --watch ~/Downloads`
- Atau kirim satu berkas: `INGEST_TOKEN=... node scripts/collector/kirim-kepemilikan.mjs "Data Kepemilikan Saham ....pdf"`
- Atau `--url <alamat PDF>` bila Anda punya tautan langsung yang tidak ditantang Cloudflare.
Server menyimpan 12 laporan terakhir; tab Struktur pemilik memuatnya untuk semua pengguna.
