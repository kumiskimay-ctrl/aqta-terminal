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

## Hasil pencarian 10.000 percobaan (dijalankan 24 Des 2026)
Skrip `scripts/strategy-search.mjs`, workflow `strategy-search` (manual), data Yahoo 67 saham besar IDX, biaya 0,5%, eksekusi di penutupan hari berikutnya.
- Data dibagi: pencarian 10 Okt 2017 sampai 18 Apr 2023, jeda 10 hari, simpanan 28 Apr 2023 sampai 23 Des 2026 (disentuh satu kali).
- 10.000 kombinasi unik (momentum, RSI, SMA, volume, lama tahan, stop). 6.799 punya transaksi cukup (minimal 150).
- Di data pencarian, 4.994 lolos koreksi FDR 5%, tetapi hanya 54 lolos Bonferroni murni. Angka sebesar ini mencurigakan, bukan kabar baik (lihat bias di bawah).
- 20 kandidat terbaik diuji sekali di simpanan dengan ambang Bonferroni 0,0025. **Pemenang: 0.**
  - 17 dari 20 masih positif di simpanan, tetapi hanya 3 yang p di bawah 0,05 biasa, dan tidak satu pun melewati koreksi.
  - Terdekat: "naik >20% dalam 20 hari, tahan 20 hari" (excess +2,6%, p 0,011) dan "naik >30% dalam 20 hari, di atas SMA50, tahan 20 hari" (excess +3,4%, p 0,009). Keduanya belum bisa disebut terbukti.
  - Aturan momentum 90 dan 126 hari dengan RSI>60 tanpa filter volume berbalik ke sekitar nol atau negatif di simpanan. Yang memakai lonjakan volume tetap positif tetapi sampelnya kecil (170 sampai 540 transaksi) dan p-nya jauh dari ambang.
- **Kesimpulan jujur: tidak ada strategi yang terbukti.** Tidak ada yang dibekukan atau ditampilkan sebagai "edge".

Bias yang membuat hasil pencarian terlihat terlalu bagus: daftar saham adalah yang besar sekarang, jadi saham yang pernah melonjak dan akhirnya jadi besar ikut, sedangkan yang gagal tidak. Momentum jadi tampak lebih untung dari kenyataan.

Langkah berikutnya yang masuk akal: ambil daftar emiten historis (termasuk yang delisting), atau forward test dua kandidat di atas dengan data baru beberapa bulan sebelum dipercaya.

## Batasan yang diketahui
- Data harga saham dari sumber publik gratis (Yahoo), bisa ada celah atau penyesuaian korporasi yang tidak sempurna.
- Universe 150 emiten terbesar saat ini: ada bias penyintas (emiten yang sudah keluar bursa tidak ikut).
- Eksekusi diasumsikan di penutupan; slip harga di saham kurang likuid bisa lebih besar dari biaya 0,5%.
