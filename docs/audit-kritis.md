# Audit kritis AQUANT LABS (26 Des 2026)

Dari pembacaan kode (491 file, 126 rute API). Tidak mencakup env produksi, uji beban, atau pentest dinamis.

## Status temuan

| # | Temuan | Status |
|---|---|---|
| 1 | Push: SSRF dan penahan cron | Selesai: daftar putih host, maks 5 perangkat/akun, timeout 8 dtk (`6aed310`) |
| 2 | Gemini key pernah tertempel di chat | **Belum: rotasi oleh pemilik** |
| 3 | 429 sumber gratis tanpa cadangan | Sebagian selesai: pemutus arus per host dibagi lewat Redis, instance dingin memakai salinan bersama (`ecba767`). Riwayat harga >=90 hari di-cache 15 mnt. Sisa: koin ekor panjang tetap memanggil CoinGecko saat pertama dibuka (daftar pasar sudah lewat cron) |
| 4 | Kepercayaan pada header `x-aqta-user` | Selesai: proxy buang header di jalur publik, pencocokan prefix dengan batas segmen, 9 rute API memverifikasi JWT (`sessionUser`) (`417d5ac`) |
| 5 | Rate limit per-instance | Selesai untuk risiko nyata: kuota AI global atomik; alur /api/auth/ dibatasi 60/mnt per IP lewat Redis; login sudah 20/10 mnt. Batas API per akun tetap per-instance (sengaja: Redis per request memakan kuota Upstash) |
| 6 | Redis jatuh ke memori, `hasAccess` gagal-terbuka | Belum. Health-check cron sudah mengabarkan Redis tidak terkonfigurasi. `hasAccess` gagal-terbuka disengaja agar pelanggan berbayar tidak terkunci saat Redis down |
| 7 | CSP/HSTS/Permissions-Policy | Selesai: HSTS, Permissions-Policy, CSP mode lapor. Sisa: ganti ke CSP penuh setelah konsol bersih |
| 8 | Endpoint riset hanya cache memori | Selesai lewat cache bersama (`cached` kini membaca Redis lebih dulu) |
| 9 | Kuota Upstash | Belum diukur: cek perintah/hari di konsol Upstash |
| 10 | Regulasi dan lisensi data | Belum: perlu konsultasi hukum pasar modal; cek ketentuan CoinGecko/Yahoo |
| 11 | Pagar login sebelum nilai terlihat | Belum: butuh keputusan produk (halaman demo publik) |

Nice-to-have: berkas liar dihapus; sisanya (pecah file besar, validasi skema, pusatkan kunci Redis beku, lint, tampilan kartu mobile) belum.
