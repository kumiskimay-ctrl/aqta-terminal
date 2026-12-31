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

## Tugas harian lengkap tanpa AI (gratis): `idx-harian.mjs`
Menggantikan tugas terjadwal Claude (langkah A ringkasan saham, broker dan arus asing; B pemilik >5%; C laporan keuangan). Memakai Chromium sungguhan di komputer sendiri.
- Pasang sekali: `npm i playwright && npx playwright install chromium`
- Jalankan: `APP_URL=https://aquant-labs.vercel.app CRON_SECRET=... node scripts/collector/idx-harian.mjs` (atau hanya `A`, `B`, `C` sebagai argumen)
- Jadwal hari kerja setelah bursa tutup: cron `40 18 * * 1-5` (jam komputer WIB) atau Task Scheduler Windows.
- Kode keluar 3 = Cloudflare menantang; skrip berhenti dan tidak melewatinya. Jangan jalankan dari GitHub Actions: IP datacenter hampir pasti ditolak.
- Token tulis tidak boleh ditulis di dalam berkas atau di-commit; isi lewat variabel lingkungan `CRON_SECRET`.

## Ingest harian IDX tanpa Claude (ringkasan saham, broker, pemilik >5%, laporan keuangan)
Dulu langkah ini dijalankan lewat jadwal Claude di desktop. Sekarang ada skrip mandiri `scripts/ingest-idx-browser.mjs` (Playwright, tanpa AI) yang membuka idx.co.id di Chromium dan mengirim data ke aplikasi.
- Windows: klik dua kali `scripts/jalankan-ingest-idx.bat`. Pertama kali meminta `INGEST_TOKEN` (sama dengan di Vercel), memasang Playwright, dan membuat jadwal hari kerja 18.40 (jam komputer harus WIB, komputer menyala).
- macOS/Linux: `cd scripts && npm i --no-save --no-package-lock playwright && npx playwright install chromium`, lalu cron `40 18 * * 1-5 cd /path/aqta-terminal && INGEST_TOKEN=... node scripts/ingest-idx-browser.mjs`.
- Opsi: `HEADFUL=1` (tampilkan browser), `STEPS=A,B,C` (pilih langkah).
- Bila Cloudflare menampilkan verifikasi, skrip berhenti dengan kode 2 dan tidak mencoba melewatinya. Cobalah `HEADFUL=1` dari jaringan rumah.
- Belum teruji terhadap idx.co.id dari sandbox (domain diblokir); jalankan sekali manual dan lihat keluarannya sebelum mematikan jadwal Claude lama.
