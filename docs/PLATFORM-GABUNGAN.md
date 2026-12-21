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

Tidak ada LLM. Semua "analisis" adalah rumus atau aturan yang dapat diperiksa.

## Yang belum dikerjakan (jujur)

- Data broker/asing, laporan keuangan otomatis, dan keterbukaan informasi resmi: butuh penyedia data berlisensi.
- Worker terpisah untuk whale watcher/ingestion: whale watcher masih memakai state memori (berjalan baik di server persisten seperti Docker, tidak andal di Vercel serverless).
- Antrean, cache jawaban AI, dan pemantauan biaya token: tidak relevan selama tanpa LLM; perlu dibuat bila LLM ditambahkan.
- Watchlist/preferensi Stocks per pengguna di server: baru "ekosistem terakhir" yang disimpan di server. Watchlist crypto masih di browser.
- Pembatas laju API bersifat per instance (bukan global). Pembatas login memakai Redis (global).
- Penangguhan akun berlaku paling lambat `BLOCK_CACHE_SECONDS` (60 dtk).
- Billing/paket berbayar: tidak ada.

## Estimasi biaya (kasar, belum divalidasi dengan harga terbaru)

Tanpa LLM dan tanpa data berlisensi, kebutuhan utama: hosting + Redis.

| Pengguna | Hosting | Redis | Total perkiraan |
|---|---|---|---|
| ~100 | Vercel Hobby/Pro: US$0–20 | Upstash gratis | ~US$0–20 / bln |
| ~1.000 | Vercel Pro ~US$20–60 | Upstash ~US$0–20 | ~US$20–80 / bln |
| ~10.000 | Vercel Pro ~US$100–300 | Upstash ~US$30–100 | ~US$130–400 / bln |

Biaya yang akan muncul bila ditambahkan: LLM (perkiraan US$100–500/bln di 1.000 pengguna dengan kuota ketat), data saham berlisensi (variatif, sering terbesar), worker persisten (US$5–25/bln). Batas gratis Upstash dapat terlampaui oleh 1.000+ pengguna aktif; pantau dashboard Upstash.

Catatan keamanan dan hukum: sumber TradingView dan RSS dipakai tanpa kontrak. Sebelum membuka ke publik luas, periksa syarat penggunaan tiap sumber.
