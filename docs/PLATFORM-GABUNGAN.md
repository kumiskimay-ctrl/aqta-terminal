# AQUANT LABS: platform gabungan Crypto + Stocks

Dokumen ini menjelaskan apa yang sudah ada, apa yang belum, dan biayanya. Ditulis berdasarkan kode di repo ini.

## Peta arsitektur

| Lapisan | Isi |
|---|---|
| Rute | Crypto: `/ /charts /markets /bitcoin /derivs /alerts /dex /defi /wallet /macro /analyst /quant /tools /coin/[id]`. Stocks: `/stocks?tab=...`. Pemilihan: `/ecosystem`. Admin: `/admin`. |
| Gerbang | `src/proxy.ts`: verifikasi sesi JWT, cek penangguhan, batas laju API (900/menit/pengguna per instance), pengarahan ekosistem. |
| Auth | Google OAuth + PKCE. `ALLOWED_EMAILS=*` = publik; daftar = beta terbatas. Peran admin hanya dari `ADMIN_EMAILS`. |
| Data akun | Upstash Redis: `aqta:user:<sha256(email)>:...` (prefs, profil, blokir). Kunci diturunkan dari email di sesi, tidak dari input klien. |
| Stocks | Data pasar: `/api/idx` (screener TradingView, tidak resmi, tertunda ±10 mnt). Analisis: `src/lib/stocks/*` (fungsi murni, ada tes). Berita: `/api/stocks/news` (RSS). |
| Crypto | Tidak diubah, kecuali shell/sidebar yang kini sadar-ekosistem. |

## Modul Stocks

| Modul | Status | Batasan |
|---|---|---|
| Screener IDX | Tersedia | Sumber tidak resmi |
| A. News & Disclosure | Sebagian | RSS publik; topik/ticker berbasis aturan; keterbukaan informasi BEI belum terintegrasi; sumber RSS bawaan belum diverifikasi dengan data live |
| B. Forensics | Tersedia | Angka laporan diketik pengguna; tidak untuk bank |
| C. Smart Money | **Belum tersedia** | Broker summary/arus asing butuh data berlisensi |
| D. Sector Intelligence | Tersedia | Dari data screener |
| E. Valuation | Tersedia | Dari input pengguna; hitungan deterministik |
| F. Opportunity Finder | Tersedia | Skor aturan dari kolom screener |

## AI Stock Intelligence (LLM opsional)

Aktif hanya bila ada kunci: `ANTHROPIC_API_KEY` (berbayar per token) ATAU penyedia gratis berformat OpenAI-compatible (`AI_PROVIDER=openai`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`; syarat dan batas tingkat gratisnya harus Anda cek sendiri). `AI_DAILY_CALL_LIMIT` (bawaan 200 untuk penyedia gratis) melindungi kuota. Tanpa kunci, AI tampil "belum aktif" dan fakta deterministik tetap tersedia.

| Fitur | Masukan | Catatan |
|---|---|---|
| Analis Saham | data screener + riwayat penutupan tersimpan | tanpa laporan keuangan/keterbukaan (tidak tersedia) |
| News Intelligence | judul RSS | isi artikel tidak dibaca |
| Disclosure Analyzer | teks yang ditempel pengguna | belum ada pengambilan otomatis dari BEI |
| Financial Forensics | hasil Beneish/Altman/Piotroski dari angka input pengguna | |
| Smart Money | hanya proksi volume | **tidak ada data broker/asing**; AI diperintah tidak menyimpulkan akumulasi |
| Sector / Opportunity | agregat dan skor sistem | |
| Market Brief | ringkasan pasar + berita, dibuat otomatis sekali per hari bursa setelah penutupan, sama untuk semua pengguna | tanpa IHSG/asing/global |
| Corporate Action | hitungan deterministik (dividen, rights/TERP, buyback, split, IPO) lalu tafsir | |
| Research Assistant | pertanyaan + data saham yang disebut | menjawab hanya dari paket data |

Pengaman: paket data dihitung di server; LLM hanya menafsir. Keluaran dipaksa berbentuk JSON dan diperiksa: fakta wajib merujuk id sumber sah, angka (2 digit ke atas) yang tidak ada di paket data dibuang, janji keuntungan dibuang, celah data dari sistem selalu ditampilkan. Pemeriksaan angka bersifat heuristik, bukan jaminan mutlak. Cache per fitur+masukan+versi data (versi berubah saat penutupan baru tersimpan atau ada berita baru; saat bursa buka, tiap 3 jam), permintaan identik serentak digabung. Batas: `AI_USER_DAILY_LIMIT` analisis baru/pengguna/hari, `AI_DAILY_BUDGET_USD` anggaran harian global; pemakaian dan biaya perkiraan tampil di /admin.

## Otomatisasi (GitHub Actions: `.github/workflows/stocks-cron.yml`)

- 18.27 WIB hari kerja (+ percobaan ulang 18.57 dan 19.27): `/api/cron/stocks-close` menyimpan snapshot penutupan ke Redis (dilewati bila data sama dengan hari sebelumnya, mis. libur bursa) lalu membuat Market Brief.
- Tiap 30 menit 08.00-18.30 WIB: `/api/cron/stocks-news` memeriksa berita, menghitung yang baru dan material (tanpa LLM, tanpa biaya).
- 1x per hari 17.30 WIB hari kerja: `/api/cron/flow` menyimpan Ringkasan Saham IDX (arus asing, volume, frekuensi, crossing) ke Redis, ±25 hari terakhir, tanpa LLM. Halaman Arus Asing juga mengisi sendiri bila data kosong atau tertinggal (tanpa menunggu cron); unggahan manual tetap ada dan menimpa tanggal yang sama. Hari libur dicatat sekali. Bila IDX gagal, alasan asli ditampilkan di halaman. Env opsional: `IDX_SUMMARY_URL`. Memakai perantara `IDX_RELAY_URL` bila diisi.
- 1x per hari 19.45 WIB hari kerja: `/api/cron/narrative` menghitung Narrative vs Reality otomatis, tanpa LLM (biaya token nol). Satu panggilan memproses emiten ±45 detik dan melaporkan `remaining`; workflow mengulang sampai habis (maks 8 putaran).
  - Dokumen: laporan tahunan, laporan keuangan, dan paparan publik terbaru per emiten dari daftar pengumuman IDX (PDF `idx.co.id`, maks 20 MB, teks dibaca dengan `unpdf`).
  - Hemat: tiap dokumen dibaca sekali per URL (ringkasan kalimat bertema disimpan 400 hari di Redis, teks penuh tidak disimpan); satu dokumen dipakai untuk kelima tema; emiten yang sudah selesai hari ini dilewati.
  - Semesta emiten: env `NARRATIVE_WATCH` (kode dipisah koma) + emiten yang pernah dibuka di halaman Narasi (masuk antrean otomatis) + emiten di berita bertema. Batas `NARRATIVE_MAX_TICKERS` (bawaan 40, maks 200).
  - Jalankan manual: Actions > stocks-cron > Run workflow > `narrative`. Env baru tidak wajib selain `CRON_SECRET` dan Redis yang sudah ada.
- GitHub Actions bisa tertunda beberapa menit; jadwal tidak dijamin tepat 18.27. Hari libur bursa nasional tidak ada kalendernya di sistem; dideteksi dari data yang tidak berubah.
- Crypto: tidak diubah, tetap mengikuti provider.

## Yang belum dikerjakan (jujur)

- Data broker/asing, laporan keuangan otomatis, dan keterbukaan informasi resmi: butuh penyedia data berlisensi.
- Worker terpisah untuk whale watcher/ingestion: whale watcher masih memakai state memori (berjalan baik di server persisten seperti Docker, tidak andal di Vercel serverless).
- Antrean pekerjaan terpisah: belum ada; analisis AI berjalan langsung di permintaan (maks 60 dtk).
- Watchlist/preferensi Stocks per pengguna di server: baru "ekosistem terakhir" yang disimpan di server. Watchlist crypto masih di browser.
- Pembatas laju API bersifat per instance (bukan global). Pembatas login memakai Redis (global).
- Penangguhan akun berlaku paling lambat `BLOCK_CACHE_SECONDS` (60 dtk).
- Billing/paket berbayar: tidak ada.

## Estimasi biaya (kasar, belum divalidasi dengan harga terbaru)

Tanpa LLM dan tanpa data berlisensi, kebutuhan utama: hosting + Redis. Dengan AI aktif, tambahkan biaya LLM: dibatasi `AI_DAILY_BUDGET_USD` (mis. US$2/hari = ±US$60/bln maksimum) dan terlihat di /admin.

| Pengguna | Hosting | Redis | Total perkiraan |
|---|---|---|---|
| ~100 | Vercel Hobby/Pro: US$0–20 | Upstash gratis | ~US$0–20 / bln |
| ~1.000 | Vercel Pro ~US$20–60 | Upstash ~US$0–20 | ~US$20–80 / bln |
| ~10.000 | Vercel Pro ~US$100–300 | Upstash ~US$30–100 | ~US$130–400 / bln |

Biaya yang akan muncul bila ditambahkan: LLM (perkiraan US$100–500/bln di 1.000 pengguna dengan kuota ketat), data saham berlisensi (variatif, sering terbesar), worker persisten (US$5–25/bln). Batas gratis Upstash dapat terlampaui oleh 1.000+ pengguna aktif; pantau dashboard Upstash.

Catatan keamanan dan hukum: sumber TradingView dan RSS dipakai tanpa kontrak. Sebelum membuka ke publik luas, periksa syarat penggunaan tiap sumber.

## Detail saham otomatis (quant, fundamental, valuasi, forensik)

Pengguna hanya memilih kode saham; semua angka disediakan sistem lewat `GET /api/stocks/detail?code=XXXX`.

| Bagian | Sumber | Catatan |
|---|---|---|
| Harga, PER/PBV, sektor | screener TradingView (`/api/idx`) | tidak resmi, tertunda ±10 menit |
| Riwayat harian ±2 tahun + IHSG | Yahoo Finance chart API (`YAHOO_CHART_URL`) | tidak resmi; cache 6 jam; bila gagal, bagian quant menampilkan pesan, bagian lain tetap jalan |
| Fundamental (pendapatan, laba, FCF, utang, kas, ROE, margin, EPS, saham, pertumbuhan) | screener TradingView, satu emiten per permintaan | nama kolom tidak resmi: kolom yang ditolak dibuang otomatis dan dicatat di `diag.rejectedColumns`; tiap metrik punya beberapa nama alternatif; mata uang selain IDR tidak dipakai; cache 6 jam |

Hitungan (semua murni dan diuji): return 1h–1th, volatilitas, drawdown, VaR/CVaR historis 95%, Sharpe (rf asumsi), beta/korelasi/alpha vs IHSG, SMA20/50/200, RSI, MACD, ATR, Bollinger, z-score vs SMA200, rentang 52 minggu, support/resistance (swing), likuiditas, rezim tren, skor kuantitatif 0–100 (momentum, tren, risiko, relatif vs IHSG; tiap bagian menyebut alasannya). Valuasi otomatis: DCF (bukan untuk bank/asuransi), reverse DCF, skenario, PER/PBV median sektor, PBV wajar dari ROE; asumsi sistem (bebas risiko, premi risiko, WACC, pertumbuhan terbatas 0–15%, terminal 4%) ditampilkan di UI. Forensik otomatis satu periode (arus kas ÷ laba, akrual, leverage, rasio lancar, Altman Z″, Piotroski parsial). Beneish dan Piotroski penuh butuh dua tahun laporan: tetap tersedia sebagai mode lanjutan manual.

Batasan jujur: tidak ada data broker/arus asing, tidak ada laporan dua tahun otomatis, dan semua sumber gratis bisa berhenti atau berubah. Jika sebuah metrik tidak diberikan sumber, metode yang membutuhkannya dilewati dengan alasan, bukan diisi perkiraan.

## Edge Tools (tahap 1: fitur 1–2 dari 6)

| Modul | Data & sumber | Biaya | Batasan |
|---|---|---|---|
| Management Promise Tracker (`/stocks?tab=janji`) | Teks Public Expose/laporan tahunan/keterbukaan yang ditempel pengguna; realisasi diisi pengguna | Ekstraksi aturan gratis. Ekstraksi AI opsional, memakai anggaran dan kuota AI yang sudah ada | Tidak mengambil dokumen otomatis; PDF harus disalin teksnya; ekstraksi perlu diperiksa; data di localStorage (ada ekspor/impor) |
| Narrative vs Reality (`/stocks?tab=narasi`) | Teks dokumen + isian bukti bersumber; berita RSS, performa 3 bulan screener, pendapatan TTM yang sudah ada | Gratis | RSS hanya berita terbaru; segmen, kontrak, capex, kapasitas tidak tersedia dari screener; bobot belum diuji historis |

Kode: `src/lib/stocks/{docText,promises,narrative}.ts` (murni, dites di `tests/stocks-edge.test.mjs`), `src/server/ai/extract.ts`, `/api/stocks/extract`.
Untuk otomatisasi penuh dibutuhkan penyedia data keterbukaan/laporan keuangan berlisensi.

## Arus Asing & Smart Money (`/stocks?tab=arus`)

Sumber: berkas Ringkasan Saham IDX yang diunduh dan diunggah pengguna (XLSX/CSV); tidak ada scraping. Diproses dan disimpan di browser (IndexedDB), tanpa biaya. Syarat Penggunaan BEI membatasi penyebarluasan data untuk tujuan komersial tanpa izin tertulis. Broker summary per saham tidak ada di berkas ini. Aturan sinyal ada di `src/lib/stocks/flow.ts` dan belum diuji historis.

## Struktur Pemilik ≥1% (`/stocks?tab=kepemilikan`)
- Menambah tab baru tanpa mengubah "Pemilik saham" (>5%, otomatis dari server) dan "Peta grup". Sumber: laporan bulanan KSEI/IDX "Pemegang Efek di atas 1%" (CSV/XLSX) yang diunggah pengguna; disimpan di IndexedDB browser (`aqta-own1`), tidak dikirim ke server.
- Logika murni di `src/lib/stocks/ownership.ts` (parser, struktur emiten, investor lintas emiten, grup heuristik, jaringan SVG dua lompatan, perubahan posisi, riwayat). Tes: `tests/stocks-ownership.test.mjs` (termasuk berkas KSEI nyata bila ada).
- Keterbatasan: hanya pemegang ≥1% per bulan (bukan transaksi harian); treasuri hanya dugaan dari nama pemegang = nama emiten; nama pemilik yang berbeda tidak tergabung otomatis; angka "di luar ≥1%" bukan free float resmi. Data transaksi direksi/komisaris belum punya sumber terstruktur resmi.
- Pengembangan lanjut: kolektor mengirim laporan ≥1% ke `/api/cron/ingest-idx` agar dibagi ke semua pengguna.

## Intel Lanjutan (`/stocks?tab=intel`)
- Tiga alat what-if tanpa mengubah modul lama (Forensik, Valuasi, Peta grup): **Simulasi skenario makro** (`lib/stocks/scenario.ts`: kurs, bunga, komoditas, volume terhadap laba, linear orde pertama, eksposur diisi pengguna dengan titik awal per jenis bisnis), **Lintas emiten** (`linkage.ts`: hubungan pelanggan/pemasok diisi pengguna dari laporan tahunan, perambatan guncangan sampai 3 lompatan; kandidat afiliasi dari KSEI ≥1%), **Anomali laporan** (`anomaly.ts`: skor robust MAD, laba vs kas, akrual, kuartal akhir, kas vs utang; dari `/api/stocks/lapkeu`).
- Keterbatasan: tidak ada sumber terstruktur gratis untuk rantai pasok, jadi hubungan manual (tersimpan di browser). Titik awal eksposur hanya tebakan umum. Anomali adalah pola untuk ditelusuri, bukan bukti manipulasi. Tes: `tests/stocks-intel.test.mjs`.
