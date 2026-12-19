# AQUANT LAB

Terminal riset pribadi untuk kripto, saham IDX, dan makro. Semua data dari API publik **gratis**. Hanya bisa dibuka dengan **login Google** dan hanya untuk email yang Anda izinkan. Bisa dipakai di laptop, tablet, dan HP.

---

## Isi terminal

| # | Modul | Pengganti situs | Fitur |
| --- | --- | --- | --- |
| 1 | **Launchpad** | – | Harga koin utama + sparkline, chart aktif, watchlist, penggerak 24 jam, whale live, radar memecoin, berita |
| 2 | **Supercharts** | TradingView | 1, 2, atau 4 chart TradingView sekaligus, semua indikator & alat gambar, layout tersimpan |
| 3 | **Pasar** | CoinMarketCap, CoinGecko, IDX | Screener 300 koin teratas, heatmap treemap, top gainers/losers, trending, sektor, **semua ±840 saham IDX**, halaman detail koin. Pencarian `Ctrl K` menjangkau semua koin di CoinGecko |
| 4 | **Bitcoin** | Bitbo, Glassnode, CryptoQuant | 16 model: Rainbow, Stock-to-Flow, Power Law, MVRV & MVRV-Z, NUPL, Realized Price, Puell, Mayer, 200W MA heatmap, Pi Cycle, Hash Ribbons, arus & saldo bursa, dll. Hitung mundur halving, Fear & Greed, mempool |
| 5 | **Derivatif** | CoinGlass | Open interest, funding lintas bursa, long/short ratio, taker volume, premium Coinbase, likuidasi, opsi (max pain, DVOL, put/call) |
| 6 | **Whale & Alert** | Arkham, Whale Alert | Feed whale live (posisi besar Hyperliquid, trade besar OKX/Coinbase, transfer stablecoin & ETH/BTC on-chain), posisi long/short whale, radar memecoin dengan skor, buzz influencer (Elon, Trump, CZ, Saylor, dll), notifikasi browser |
| 7 | **DEX** | Uniswap, fomo, DexScreener | Pool trending, pool baru, volume teratas per chain (12 chain), pencarian pair, halaman pool: candle, statistik beli/jual, transaksi live + sorotan whale, tombol swap resmi |
| 8 | **DeFi** | DefiLlama, Token Terminal | TVL per chain (treemap), protokol, fees/revenue/P-F/P-S, detail protokol, yield 800 pool, stablecoin, volume DEX |
| 9 | **Wallet & Explorer** | DeBank, Etherscan, BscScan | Portofolio semua token di Ethereum, Base, Arbitrum, Optimism, Polygon, BNB Chain; explorer tx & alamat dengan label; daftar pantau wallet whale |
| 0 | **Makro** | Trading Economics | Pasar global (indeks, valas, komoditas termasuk batu bara & CPO, obligasi, kripto), indikator ekonomi 23 negara, kurva yield 6 negara, kalender ekonomi |
| – | **AI Analyst** (`/analyst`) | – | **AI Trading Analyst**: rekomendasi LONG/SHORT/WAIT per koin dengan entry, TP1–TP3, stop loss, R/R, confidence, validitas, skenario bullish/bearish, invalidasi (analisis 15m/1h/4h/1d: EMA, RSI, MACD, market structure, BOS, liquidity sweep, FVG, taker-buy). **Scanner semua pair** Binance, Bybit, OKX, Hyperliquid (breakout, volume spike, sweep, funding, whale) dengan peringkat peluang. **Ringkasan AI**: kondisi pasar, peluang terbaik, arus whale, sentimen berita, risiko |
| – | **Tools Trading** (`/tools`) | – | Kalkulator position size / likuidasi / PnL, **paper trading** (akun simulasi, tanpa order sungguhan), **backtest** strategi pada candle nyata, jurnal trading (ekspor CSV), alert harga dengan notifikasi |
| – | **Quant Engine** (`/quant`) | Binance Spot/Futures, Coin Metrics Community | Mesin riset kuantitatif walk-forward. **Keputusan AI**: LONG/SHORT/WAIT dari faktor causal berbobot IC dinamis (anti double-counting), probabilitas menang terkalibrasi dari histori nyata, expectancy, ¼-Kelly & ukuran posisi, bukti bullish/bearish/kontradiksi. **Stat-Arb**: Engle–Granger, Johansen, hedge ratio OLS, Ornstein–Uhlenbeck (half-life), z-score spread, validasi di luar sampel. **Carry & Basis**: funding arbitrage delta-neutral, basis perp vs spot. **Momentum**: time-series, cross-sectional, rotasi. **Volatilitas**: GARCH(1,1)/EWMA, rezim, ATR expansion, vol targeting. **Microstructure**: imbalance order book, OFI, CVD, Kyle's λ, market impact, klaster likuidasi. **Event Study**: abnormal return, CAR, placebo, Bonferroni; on-chain BTC/ETH (netflow bursa, transaksi abnormal). **Backtest Lab**: walk-forward + purge, purged K-fold, Monte Carlo, sensitivitas parameter, ablation, CAGR/Sharpe/Sortino/Calmar/MDD/PF/VaR/CVaR/Deflated Sharpe |

**Yang tidak bisa gratis (dibatasi):**
- Membaca tweet X/Twitter langsung: API X tidak lagi gratis. Diganti "Buzz influencer" yang memindai berita tentang tweet tokoh-tokoh tersebut.
- Metrik on-chain premium Glassnode/CryptoQuant (mis. SOPR per kohort, saldo bursa per bursa): diganti data gratis Coin Metrics Community.
- Label wallet Arkham lengkap: diganti label publik Blockscout + daftar bursa/entitas yang dikenal.

Bukan saran investasi. Memecoin dan pool baru sangat berisiko.

---

## Langkah 1: Buat login Google (sekali saja, ±10 menit)

1. Buka <https://console.cloud.google.com/>, login, lalu buat project baru (mis. "AQUANT LAB").
2. Menu **APIs & Services → OAuth consent screen** (di tampilan baru: **Google Auth Platform → Branding**):
   - User type: **External**.
   - Isi nama aplikasi "AQUANT LAB" dan email Anda.
   - Di **Audience / Test users**, tambahkan semua email yang boleh login. Selama status "Testing", hanya email ini yang bisa masuk (maks. 100), dan itu sudah cukup untuk pemakaian pribadi.
3. Menu **Credentials → Create credentials → OAuth client ID** (atau **Clients → Create client**):
   - Application type: **Web application**.
   - **Authorized redirect URIs**, tambahkan:
     - `http://localhost:3000/api/auth/callback` (untuk coba di komputer)
     - `https://DOMAIN-ANDA/api/auth/callback` (setelah online, lihat Langkah 3)
4. Salin **Client ID** dan **Client secret**.

## Langkah 2: Coba di komputer

**Windows (paling mudah):** klik dua kali `setup.bat`, tempel Client ID, Client secret, dan Gmail Anda, lalu tunggu browser terbuka. Lain kali cukup klik dua kali `jalankan.bat`.

**Cara manual (Mac/Linux/Windows):**

Butuh Node.js 20.9+ (<https://nodejs.org>).

```bash
cp .env.example .env.local
# isi GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ALLOWED_EMAILS, AUTH_SECRET di .env.local
npm install
npm run build && npm start      # buka http://localhost:3000
```

Membuat `AUTH_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`ALLOWED_EMAILS` berisi email yang boleh masuk, pisahkan dengan koma: `kamu@gmail.com,teman@gmail.com`. Email lain ditolak walau berhasil login Google. Daftar ini diperiksa ulang setiap kali halaman dibuka, jadi menghapus email langsung memutus akses orang itu.

## Langkah 3: Online supaya bisa dibuka dari HP mana pun

Terminal ini punya pemantau whale yang terus berjalan di server, dan beberapa bursa (Binance, Bybit) memblokir server di Amerika. Karena itu pilih **server yang selalu menyala di Asia**.

### Pilihan A (disarankan, gratis): Oracle Cloud Always Free + Docker

1. Daftar di <https://www.oracle.com/cloud/free/> dan pilih **home region Singapore** (atau Tokyo/Seoul). Region tidak bisa diganti setelah daftar.
2. Buat instance **VM.Standard.A1.Flex** (ARM, Always Free), misalnya 2 OCPU / 8 GB, image Ubuntu 24.04. Simpan kunci SSH.
3. Di **Virtual Cloud Network → Security List**, buka port **80** dan **443** (TCP, sumber 0.0.0.0/0). Di VM juga buka firewall:
   ```bash
   sudo iptables -I INPUT -p tcp --dport 80 -j ACCEPT
   sudo iptables -I INPUT -p tcp --dport 443 -j ACCEPT
   sudo netfilter-persistent save
   ```
4. Domain gratis: daftar di <https://www.duckdns.org>, buat subdomain (mis. `aqta-kamu.duckdns.org`) dan arahkan ke IP publik VM.
5. Pasang Docker di VM:
   ```bash
   curl -fsSL https://get.docker.com | sh
   sudo usermod -aG docker $USER   # lalu logout/login lagi
   ```
6. Unggah folder proyek ini ke VM (mis. `scp -r aqta ubuntu@IP:~`), lalu:
   ```bash
   cd ~/aqta
   cp .env.example .env
   nano .env            # isi semua nilai; APP_URL=https://aqta-kamu.duckdns.org
   nano Caddyfile       # ganti aqta-kamu.duckdns.org dengan domain Anda
   docker compose up -d --build
   ```
7. Tambahkan `https://aqta-kamu.duckdns.org/api/auth/callback` di Redirect URI Google (Langkah 1.3).
8. Buka domain itu di HP atau laptop dan login. Selesai. HTTPS dipasang otomatis oleh Caddy.

Memperbarui versi: unggah file baru lalu `docker compose up -d --build`.

### Pilihan B (berbayar, paling praktis): Google Cloud Run region Jakarta

```bash
gcloud run deploy aqta --source . --region asia-southeast2 \
  --min-instances 1 --max-instances 1 --no-cpu-throttling --memory 1Gi \
  --set-env-vars "GOOGLE_CLIENT_ID=...,GOOGLE_CLIENT_SECRET=...,ALLOWED_EMAILS=...,AUTH_SECRET=...,APP_URL=https://URL-DARI-CLOUD-RUN"
```

`--min-instances 1 --no-cpu-throttling` membuat pemantau whale tetap jalan, tetapi ini dikenai biaya bulanan karena server selalu menyala. `--max-instances 1` penting karena cache dan feed whale disimpan di memori satu server.

### Pilihan C (gratis, paling mudah untuk publik): Vercel

Langkah klik demi klik ada di `DEPLOY-PUBLIK.md`.

### Catatan Vercel

Region sudah diatur ke Singapura (`vercel.json`). Feed whale diperbarui saat halaman dibuka (paling lambat setiap 30 detik), bukan terus-menerus di latar belakang.

---

## Variabel lingkungan

| Nama | Wajib | Isi |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | ya | Dari Langkah 1 |
| `GOOGLE_CLIENT_SECRET` | ya | Dari Langkah 1 |
| `ALLOWED_EMAILS` | ya | Email yang boleh masuk, dipisah koma. `*` = semua akun Google (publik). `@domain.com` = satu domain |
| `AUTH_SECRET` | ya | String acak ≥ 32 karakter |
| `APP_URL` | ya | Alamat publik tanpa `/` di akhir |
| `SESSION_HOURS` | tidak | Lama login dalam jam (bawaan 168 = 7 hari) |
| `COINGECKO_API_KEY` | tidak | Demo key gratis CoinGecko, batas permintaan lebih longgar |
| `ETHERSCAN_API_KEY` | tidak | Kunci gratis Etherscan v2 untuk riwayat transaksi tambahan |

## Keamanan

- Semua halaman dan semua `/api` tertutup tanpa login (kecuali halaman login itu sendiri).
- Login memakai OAuth Google resmi (PKCE, state, nonce, verifikasi token Google).
- Cookie sesi `httpOnly`, `Secure` di HTTPS, `SameSite=Lax`, ditandatangani `AUTH_SECRET`.
- Halaman tidak diindeks mesin pencari.
- Terminal tidak pernah meminta private key atau seed phrase. Tombol swap hanya membuka situs DEX resmi.

## Catatan AI Analyst & Tools

- Semua angka dihitung dari data pasar publik (Binance Futures, OKX, Bybit, Hyperliquid, alternative.me, RSS berita). Jika satu sumber gagal, panel menampilkan status sumber dan keterbatasannya, tidak mengarang data.
- Skor dan confidence adalah ringkasan konfluensi indikator, bukan prediksi atau peluang menang. Bukan saran investasi.
- Paper trading, jurnal, dan alert tersimpan di browser (localStorage). Alert hanya dipantau selama terminal terbuka. Tidak ada eksekusi order ke bursa dan tidak ada API key bursa.
- Tidak ada variabel lingkungan baru. Route yang memanggil Binance memakai region Singapura (`vercel.json`).

## Catatan Quant Engine (validitas)

- **Tanpa data sintetis.** Semua histori dari API publik Binance (spot sejak 2017, futures sejak kontrak tersedia, funding & premium index lengkap) dan Coin Metrics Community (on-chain harian BTC/ETH). Tiap laporan menampilkan asal-usul data (simbol, rentang tanggal, jumlah bar, celah).
- **Tanpa look-ahead.** Sinyal hanya memakai data sampai close bar t, dieksekusi di open bar t+1 (+fee & slippage); fungsi uji `Data & Validitas` membuktikan memotong data masa depan tidak mengubah sinyal masa lalu.
- **Angka utama selalu out-of-sample:** parameter dipilih hanya pada data latih (walk-forward dengan celah purge), lalu dievaluasi pada data uji. Hasil dikoreksi untuk jumlah percobaan (Deflated Sharpe) dan diberi vonis: bukti kuat / lemah / tidak ada.
- **Yang TIDAK tersedia ditandai, bukan dikarang:** histori whale/smart-money/wallet (tidak ada sumber gratis berhistori), open interest berhistori (API hanya ±30 hari), pair yang sudah delisting (survivorship bias pada universe), futures berjangka (dated). Whale live hanya feed memori saat ini.
- Probabilitas menang dikalibrasi dari hasil historis sinyal serupa, disusutkan ke 50% sesuai sampel efektif. Ini bukan jaminan dan bukan saran investasi.
- Backtest berat (±10–40 detik pertama kali) di-cache di server selama 20 menit. Data historis di-cache 6 jam.

## Keyboard

| Tombol | Aksi |
| --- | --- |
| `Ctrl/⌘ K` atau `/` | Cari koin, saham IDX, alamat 0x, atau modul |
| `1`–`9`, `0` | Pindah modul |
| `[` `]` | Ticker sebelumnya/berikutnya di watchlist |

## Sumber data (semua gratis)

CoinGecko, Coin Metrics Community, mempool.space, blockchain.info, alternative.me, OKX, Hyperliquid, Deribit, Coinbase, Binance & Bybit (bila tidak diblokir di region server), DefiLlama, DexScreener, GeckoTerminal, Blockscout, RPC publik PublicNode, TradingView (widget & scanner publik), Google News RSS, dan feed RSS media kripto/Indonesia.
