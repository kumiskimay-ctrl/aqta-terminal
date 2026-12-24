# Dokumentasi Backtest AQUANT

Diperbarui 24 Des 2026. Dokumen ini hanya mencatat yang benar-benar ada di kode dan sudah dijalankan.

## Prinsip
1. **Hitung sekali, simpan permanen.** Hasil backtest sejarah disimpan di Redis tanpa kedaluwarsa dan dipakai bersama semua pengguna. Bila metode berubah, naikkan nomor versi kunci (contoh `aqta:winrate:v2` menjadi `v3`) supaya hasil lama tidak terpakai.
2. **Data luar-sampel.** 40% data terakhir tidak dipakai untuk menyetel apa pun; angka yang ditampilkan berasal dari bagian itu.
3. **Biaya masuk hitungan.** Biaya bolak-balik 0,5% per transaksi (saham IDX).
4. **Koreksi banyak uji.** Ambang p-value dibagi jumlah setup/faktor yang diuji (Bonferroni).
5. **Tanpa mengintip masa depan.** Sinyal hari ke-t hanya memakai data sampai t.
6. **Jujur bila tidak ada edge.** Setup yang tidak lolos tampil sebagai "tidak ada edge" atau "sampel kurang", bukan disembunyikan.

## Bagian yang dibekukan
| Bagian | Kunci Redis | Isi |
|---|---|---|
| Quant Lab kripto | `aqta:qr:v1:<strategi>:<koin>:<biaya>` | Walk-forward per strategi (tsmom, xsmom, rotation, pairs, carry, cvd) |
| Win Rate Lab saham | `aqta:winrate:v2` | 5 setup, pembanding masuk sembarang hari, bootstrap berkelompok |
| Lab faktor saham | `aqta:quant:result` (K.result) | IC, ICIR, kuantil, status per faktor |
| Komposit multi-faktor | `aqta:quant:result:v2` | Portofolio walk-forward, bobot sama/invvol/voltarget |
| Event study | `aqta:event:result:v1` | Efek kejadian terhadap harga |

Yang tetap diperbarui: sinyal hari ini di Win Rate Lab (dihitung dari harga terbaru), dan panel harga untuk fitur yang memakainya.

## Win Rate Lab (saham IDX, 150 emiten terbesar)
- Konfigurasi: tahan 10 hari, stop 7% pada penutupan, biaya 0,5%, 40% data terakhir sebagai uji, minimal 40 transaksi.
- Setup: Pantulan jenuh jual, Tembus 55 hari, Koreksi dalam tren naik, Momentum 6 bulan, Golden cross 20/50. Momentum 6 bulan ditambahkan dengan aturan yang ditetapkan sebelum hasil apa pun dilihat.
- Pembanding: masuk di hari mana pun dengan aturan keluar yang sama pada periode uji yang sama. Keunggulan = ekspektasi setup dikurangi pembanding.
- Signifikansi: bootstrap berkelompok per pekan masuk (2.000 pengacakan), karena transaksi di pekan yang sama tidak independen.
- Vonis "edge terbukti" butuh: keunggulan positif, ekspektasi positif, p di bawah 0,05 dibagi jumlah setup, dan batas bawah win rate (Wilson) di atas titik impas.

## Lab faktor dan komposit
- Rebalance dan horizon 21 hari, biaya 0,5%, minimal 30 saham, 5 kuantil, riwayat minimal 252 hari, 40% terakhir sebagai uji.
- Komposit: kuantil teratas 20%, target volatilitas 15%, bobot berbasis IC historis (minimal 6 pengamatan), likuiditas minimal Rp2 miliar/hari.
- 1.000 pengacakan pembanding pada komposit.

## Status "10.000 percobaan"
**Belum dijalankan.** Yang ada sekarang memakai 500 sampai 2.000 pengacakan per uji. Rencana pencarian 10.000 kombinasi:
1. Pisahkan data: pencarian dan data simpanan yang tidak boleh disentuh.
2. Jalankan 10.000 percobaan sekali pada data pencarian.
3. Koreksi untuk banyaknya percobaan (deflated Sharpe atau reality check).
4. Uji sisa kandidat sekali pada data simpanan, setelah biaya.
5. Bekukan hanya yang lolos. Bila tidak ada, catat "tidak ada" sebagai hasilnya.

Menjalankan ini butuh harga pasar asli lewat GitHub Actions dan persetujuan pemilik untuk menambah workflow. Hasil dari pencarian ini tidak boleh dikutip sebagai "profit pasti"; hasil backtest bukan jaminan hasil nyata.

## Batasan yang diketahui
- Data harga saham dari sumber publik gratis (Yahoo), bisa ada celah atau penyesuaian korporasi yang tidak sempurna.
- Universe 150 emiten terbesar saat ini: ada bias penyintas (emiten yang sudah keluar bursa tidak ikut).
- Eksekusi diasumsikan di penutupan; slip harga di saham kurang likuid bisa lebih besar dari biaya 0,5%.
