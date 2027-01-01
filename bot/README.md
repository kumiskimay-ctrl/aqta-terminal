# Bot latihan (PAPER)
Uang bohongan. Tidak ada API key, tidak bisa mengirim order sungguhan.

    docker compose run --rm bot node --import ./tests/_register.mjs bot/worker.mjs backtest
    docker compose --profile bot up -d --build bot
    docker compose logs -f bot
    docker compose exec bot touch /data/STOP     # tombol darurat
    docker compose exec bot rm /data/STOP        # lanjut lagi

Tampilan (semua pengguna login): https://aquantcore.com/api/bot

Keterbatasan: harga spot dipakai sebagai acuan futures; biaya menahan posisi adalah asumsi 0,03% per hari;
keputusan sekali sehari; stop diperiksa per bar harian; tidak ada order book atau pengisian sebagian.

## Laboratorium
`bot/lab.mjs` jalan otomatis tiap 7 hari: 9 peserta, biaya 0,25% + slippage 0,05% per sisi. Lulus hanya bila: vonis bukti kuat,
Deflated Sharpe >= 0,95, PBO <= 50%, tetap untung saat biaya dobel, dan positif 2 tahun terakhir. Daftar syarat ada di
`src/server/bot/lab.ts`; jangan dilonggarkan setelah melihat hasil. Strategi yang lulus BELUM otomatis dipakai bot latihan.
