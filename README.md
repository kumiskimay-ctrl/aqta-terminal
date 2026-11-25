# aqta terminal

Terminal riset pribadi untuk kripto, saham IDX, dan makro. Data diambil dari API publik gratis lewat route `/api` dengan cache di memori.

## Jalankan

```bash
npm install
npm run dev        # http://localhost:3000
```

Butuh Node 20.9+. Kunci API opsional: lihat `.env.example`.

## Modul (tombol angka)

| # | Modul | Isi | Sumber data |
| --- | --- | --- | --- |
| 1 | Launchpad | Watchlist, chart TradingView, launcher deep-link, berita | TradingView widget, 9 feed RSS |
| 2 | Pasar | Screener 200 kripto teratas, saring dan urutkan | CoinGecko |
| 3 | Derivatif | Funding, open interest, long/short, papan funding semua perp | Binance Futures |
| 4 | DeFi & on-chain | TVL, fees/revenue, DEX, stablecoin, pool trending, jaringan BTC | DefiLlama, GeckoTerminal, mempool.space, alternative.me |
| 5 | Wallet | Saldo 5 chain EVM, riwayat transaksi | RPC publik, Etherscan (opsional) |
| 6 | Makro | Kalender ekonomi, kuotasi lintas aset, heatmap kripto | TradingView widget |

## Keyboard

| Tombol | Aksi |
| --- | --- |
| `Ctrl/⌘ K` atau `/` | Fokus command bar |
| `1` sampai `6` | Pindah modul |
| `g` lalu huruf | Buka tool eksternal untuk konteks aktif |
| `[` `]` | Putar ticker di watchlist |

Command bar: `eth`, `goto`, `telkom` ganti ticker; `tv`, `cg`, `ark`, `db`, `dl` buka tool; `sol cg` ganti ticker lalu buka tool; `0x…` pasang wallet; `pin` tambah ke watchlist.

## Struktur

```
src/app/<modul>/page.tsx        halaman tiap modul
src/app/api/<sumber>/route.ts   proxy + cache ke API publik
src/server/cache.ts             cache memori, fetch dengan batas waktu
src/components/ui.tsx           Panel, Stat, DataTable, Spark, useApi
src/lib/                        assets, tools, commands, store, news, format, types
src/data/idx.ts                 951 emiten IDX
```

## Belum ada

Portofolio dan catatan riset di SQLite (Fase 4).
