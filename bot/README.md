# Bot trading AQUANT
Jalan 24/7 sebagai layanan terpisah. Default PAPER (uang bohongan). Uang asli terkunci sampai semua syarat di `src/server/bot/gate.ts` lulus.

    docker compose --profile bot up -d --build aqta bot
    docker compose logs -f bot
    docker compose ps bot                        # kolom status menunjukkan healthy/unhealthy
    docker compose exec bot touch /data/STOP     # tombol darurat dari server
    docker compose exec bot rm /data/STOP

Halaman: https://aquantcore.com/api/bot (kendali, keputusan, riset, dan kunci hanya untuk admin).

## Alur
Lilin tertutup (BTC dan ETH) -> keadaan pasar (tren BTC + HMM) -> satu keputusan per koin -> ukuran posisi dan batas risiko
-> order -> jaga tiap 1 menit (stop, trailing, ambil separuh, rapikan porsi) -> catat (`ledger-*.jsonl`, `decisions.jsonl`).

## Batas risiko
Rugi maks 1% per posisi, 25% per koin, nilai order <= 1% volume rata-rata satu lilin, rugi harian 3% menahan posisi baru,
turun 15% dari puncak menutup semua dan mati sampai diulang. Tombol darurat: tidak ada posisi baru, semua posisi ditutup;
bila penjualan gagal, stop dipasang lagi. Spot saja: tanpa short dan leverage di uang asli.

## Riset dan uji
- `bot/research.mjs` (otomatis tiap 30 hari, atau `docker compose exec bot node --import ./tests/_register.mjs bot/worker.mjs research`):
  data BTC/ETH asli 15m, 1h, 4h, 1d; mesin bot diuji dengan biaya dobel, keterlambatan, variasi parameter, walk-forward, PBO, DSR;
  kandidat strategi dan pembandingnya. Semua percobaan dicatat di `experiments.jsonl`. Tidak ada yang dipromosikan otomatis.
- Order dalam uji diisi pada harga buka lilin berikutnya. Biaya 0,25% + selisih 0,1% per sisi.
- `bot/lab.mjs` mingguan: strategi Quant Lab. `bot/backtest.mjs` mingguan: perbandingan antar kecepatan.

## Uang asli (Tokocrypto, spot USDT)
Isi di `/opt/aqta/.env` (jangan pernah dikirim lewat chat):

    TOKO_API_KEY=...
    TOKO_API_SECRET=...
    BOT_KEY_NO_WITHDRAW=1          # Anda menyatakan kunci dibuat TANPA izin tarik; API tidak bisa memeriksanya
    BOT_OPS_TESTED=1               # Anda sudah mencoba tombol darurat dan menyalakan ulang bot
    BOT_MODE=live
    BOT_LIVE_CONFIRM=SAYA-MENGERTI-RISIKONYA

Selain itu wajib: hasil riset lulus semua syarat untuk kecepatan yang dipakai, daftar koin BTC+ETH, latihan 90 hari tanpa putus,
30 transaksi selesai, untung, penurunan dalam batas, dan sejalan dengan uji. Satu saja gagal = tetap PAPER.
Bot hanya mengelola modal yang ditetapkan dan posisi yang dibukanya sendiri.

## Belum ada / keterbatasan
- Riset belum pernah dijalankan pada data asli; baru diuji dengan data buatan.
- Adapter bursa baru diuji dengan bursa tiruan, belum dengan akun asli.
- Harga dipantau tiap 1 menit (bukan WebSocket). Stop juga dipasang di bursa; ambil-untung dan trailing dijaga bot.
- Daftar "koin teramai" hanya untuk latihan: belum teruji (bias penyintas).
- Tidak diuji: funding/basis carry, lead-lag open interest, premium bursa Indonesia dan peristiwa.
