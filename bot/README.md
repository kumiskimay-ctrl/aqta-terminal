# Bot trading AQUANT
Jalan 24/7 sebagai layanan terpisah. Default PAPER (uang bohongan). Uang asli terkunci sampai semua syarat di `src/server/bot/gate.ts` lulus.

    docker compose --profile bot up -d --build aqta bot
    docker compose logs -f bot
    docker compose exec bot touch /data/STOP     # tombol darurat dari server
    docker compose exec bot rm /data/STOP

Halaman: https://aquantcore.com/api/bot (kendali, keputusan, dan kunci hanya untuk admin).

## Alur
Lilin tertutup (30 koin teramai) -> keadaan pasar (tren BTC + HMM) -> satu keputusan per koin (tren+Kalman, kekuatan relatif,
aliran order) -> ukuran posisi dan batas risiko -> order -> jaga tiap 1 menit (stop, trailing, ambil separuh) -> catat.

## Kecepatan
Bawaan: keputusan tiap lilin 1 jam (pilihan 15 menit, 1 jam, 4 jam, 1 hari) di tab Pengaturan. Jumlah transaksi tidak dibatasi; rem rugi harian
dan penurunan modal tetap berlaku. Uji data lama membandingkan tiap kecepatan dengan biaya. Ganti kecepatan = hitungan latihan mulai lagi.

## Uang asli (Tokocrypto, spot USDT: beli dan jual saja, tanpa short/leverage)
Isi di `/opt/aqta/.env` (jangan pernah dikirim lewat chat), lalu `docker compose --profile bot up -d bot`:

    TOKO_API_KEY=...
    TOKO_API_SECRET=...
    BOT_KEY_NO_WITHDRAW=1          # Anda menyatakan kunci dibuat TANPA izin tarik; API tidak bisa memeriksanya
    BOT_MODE=live
    BOT_LIVE_CONFIRM=SAYA-MENGERTI-RISIKONYA

Syarat tambahan: latihan >= 90 hari, >= 30 transaksi, untung, dan uji data lama positif 2 tahun terakhir.
Bot hanya mengelola modal yang ditetapkan dan posisi yang dibukanya sendiri; aset lain di akun tidak disentuh.

## Belum ada / keterbatasan
- Adapter bursa baru diuji dengan bursa tiruan, belum dengan akun asli.
- Harga dipantau tiap 1 menit (bukan WebSocket). Stop juga dipasang di bursa; ambil-untung dan trailing dijaga bot.
- Rebalancing hanya lewat batas saat membuka posisi; posisi berjalan tidak ditimbang ulang.
- Uji data lama memakai koin yang ramai saat ini (bias penyintas) dan stop dihitung per bar harian.
- Short hanya di latihan (BOT_SHORT=1).

## Laboratorium
`bot/lab.mjs` mingguan: strategi Quant Lab dengan syarat lulus di `src/server/bot/lab.ts`. Hasilnya informasi, belum dipakai mesin.
