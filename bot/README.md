# Bot trading AQUANT
Jalan 24/7 sebagai layanan terpisah. Default PAPER (uang bohongan). Uang asli terkunci sampai semua syarat di `src/server/bot/gate.ts` lulus.

    sudo git pull && sudo bash deploy/bot.sh     # pasang/perbarui, menunggu sampai sehat, menulis BOT-OK
    sudo bash deploy/telegram.sh                 # isi token dan chat id (token tidak ditampilkan), lalu tes kirim
    sudo bash deploy/testnet.sh                  # kunci testnet futures (opsional)
    docker compose --profile bot logs -f bot bot-monitor
    docker compose ps bot                        # kolom status menunjukkan healthy/unhealthy
    docker compose exec bot touch /data/STOP     # tombol darurat dari server
    docker compose exec bot rm /data/STOP

Halaman: https://aquantcore.com/api/bot (kendali, keputusan, riset, dan kunci hanya untuk admin).

## Jalan 24/7
- `restart: unless-stopped` + Docker menyala saat boot (`deploy/bot.sh` mengaktifkannya): pulih setelah crash dan reboot.
- Watchdog: putaran macet 10 menit = keluar lalu dinyalakan ulang. Health check membaca detak `status.json`.
- Hanya satu pekerja: berkas `worker.lock`; pekerja kedua menunggu.
- Data di volume `bot_data` (saldo, posisi, riwayat, jurnal). Jangan jalankan `docker compose down -v`.
- `bot-monitor` mengabari Telegram bila bot berhenti melapor. Bila seluruh VPS mati, workflow `health-check` di GitHub
  memeriksa `/api/bot/health` tiap 20 menit dan GitHub mengirim email saat gagal.
- Uji container (data buatan) jalan di GitHub Actions: `tests/docker/uji.sh`.

## Alur
Lilin tertutup (BTC dan ETH) -> keadaan pasar (tren BTC + HMM) -> satu keputusan per koin -> ukuran posisi dan batas risiko
-> order -> jaga tiap 1 menit (stop, trailing, ambil separuh, rapikan porsi) -> catat (`ledger-*.jsonl`, `decisions.jsonl`).

## Batas risiko
Rugi maks 1% per posisi, 25% per koin, nilai order <= 1% volume rata-rata satu lilin, rugi harian 3% menahan posisi baru,
turun 15% dari puncak menutup semua dan mati sampai diulang. Tombol darurat: tidak ada posisi baru, semua posisi ditutup;
bila penjualan gagal, stop dipasang lagi. Uang asli spot saja: tanpa short dan leverage.

## Futures (long dan short): latihan dan testnet saja
- Akun latihan futures terpisah (`state-futures.json`), berjalan di samping latihan spot. Bisa dimatikan di Pengaturan.
- Ukuran dihitung dari risiko 1% dulu, lalu leverage terkecil yang muat; batas keras di Pengaturan (bawaan 2x, maksimal 3x).
  Margin selalu terisolasi, jarak likuidasi minimal 3x jarak stop, risiko gabungan 2% (korelasi dianggap 0,8),
  total posisi maksimal 100% saldo, cadangan margin 30%. Posisi tidak pernah ditambah (tanpa martingale).
- SHADOW: setiap order yang AKAN dikirim dicatat di `shadow-orders.jsonl` (tidak dikirim).
- Testnet (`src/server/bot/binance.ts`): `sudo bash deploy/testnet.sh`. Alamat tetap `demo-fapi.binance.com`.
  Akun harus One-way Mode. Stop dipasang di bursa lewat Algo Order (reduceOnly, harga mark).
- Uang asli futures tidak dibuat: Binance tidak berizin OJK (derivatif kripto hanya legal lewat pedagang berizin OJK).

## Pemindai seluruh pasar futures (`bot/scan.mjs`, `src/server/bot/scanner.ts`)
- Daftar kontrak USDT-M Perpetual diambil dari bursa (tiap 10 menit); listing baru dan penghentian dikabarkan, posisi di
  kontrak yang dihentikan ditutup.
- Semua kontrak dengan volume >= 20 juta USDT/24 jam (`BOT_MIN_VOLUME`) dinilai pada 1h, 4h, 1d; 30 kandidat teratas dan
  posisi terbuka ditambah 5m, 15m, minat terbuka, dan buku order. Harga mark lewat WebSocket, cadangan REST.
- Keputusan masuk/keluar sekali per lilin 1 jam; stop dan target dijaga tiap menit. Batas: 5 posisi, paparan 100% saldo,
  risiko gabungan 2% memakai korelasi terukur, rugi harian 3%, turun 15%.
- Dipakai akun futures latihan dan testnet. Bila `fapi.binance.com` tidak terjangkau, tidak ada posisi baru.
- Semua kontrak dari bursa tampil di tab Pindai pasar beserta alasan bila tidak layak. Semua koin layak dianalisis 5m–1d.
- Skor bukan peluang menang. Riset menguji pemindai secara terbatas (`src/server/bot/scan-research.ts`): 1 jam, 4 jam, 1 hari saja,
  harga spot, koin yang pernah masuk 15 teramai; tanpa 5m/15m, minat terbuka, buku order, dan funding asli. Tidak membuka kunci uang asli.
- Acuan arah pasar memakai BTC (bisa diganti `BOT_MARKET_REF`); bila tidak ada, kontrak paling ramai.
- Cek dengan data bursa asli di server: `sudo bash deploy/cek-data.sh` (hanya membaca).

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
- Adapter Tokocrypto dan Binance testnet baru diuji dengan bursa tiruan, belum dengan akun sungguhan.
- Futures: tingkatan maintenance margin memakai perkiraan 1% (bukan dari `leverageBracket`); biaya testnet diperkirakan;
  rebalancing hanya memangkas posisi yang membengkak; pemilihan margin cross tidak disediakan (selalu isolated).
- Harga dipantau tiap 1 menit (bukan WebSocket). Stop juga dipasang di bursa; ambil-untung dan trailing dijaga bot.
- Daftar "koin teramai" hanya untuk latihan: belum teruji (bias penyintas).
- Tidak diuji: funding/basis carry, lead-lag open interest, premium bursa Indonesia dan peristiwa.
