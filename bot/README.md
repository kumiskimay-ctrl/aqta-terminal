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
