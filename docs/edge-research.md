# Riset edge AQUANT: audit, metode baru, dan status bukti

Diperbarui 25 Des 2026. Dokumen ini membedakan tegas antara yang **terbukti**, **belum terbukti**, dan **tidak bisa saya uji dari sini**.

## 1. Audit: yang sudah ada (tidak diduplikasi)
Quant Lab kripto sudah memiliki: strategi kausal (tsmom, xsmom, rotation, pairs, carry funding/basis, cvd), mesin backtest dengan biaya dan funding, walk-forward ter-purge, purged K-fold, Deflated Sharpe, Monte Carlo, sensitivitas parameter, ablation, rezim volatilitas, uji kointegrasi (Engle-Granger, Johansen, OU), GARCH/EWMA, event study (funding, volume, on-chain Coin Metrics), microstructure, dan keputusan berbobot IC. Sisi saham: Win Rate Lab dengan pembanding dan bootstrap berkelompok, lab faktor, komposit, event study, kepemilikan, broker flow.

Celah yang ditemukan dan diisi:
1. **Alokasi multi-strategi / risk parity**: belum ada penggabungan strategi yang diuji.
2. **Intelijen terhubung**: tiap lapisan (on-chain, derivatif, order flow, likuiditas) hanya dianalisis sendiri-sendiri; belum ada uji lead-lag lintas lapisan yang tervalidasi dua tahap.

Tidak dibangun (alasan): fitur DEX (survival, holder quality, insider) butuh histori wallet/holder yang tidak tersedia gratis dan tidak boleh dikarang; stat-arb, carry, momentum, dan vol sudah ada.

## 2. Modul baru

### Alokasi multi-strategi (`src/server/quant/portfolio.ts`, tab Quant Lab "Portofolio")
- Bahan: deret return OOS harian (walk-forward, setelah biaya) tiap strategi, disejajarkan pada irisan tanggal.
- Metode: bobot sama; kebalikan volatilitas; ERC (risk parity, iterasi titik tetap); varians minimum long-only. Kovarians dengan shrinkage ke diagonal δ=0,2 (parameter tetap, bukan hasil optimasi).
- Causal: bobot pada bar t memakai return bar < t, jendela 90 hari, rebalance 30 hari, biaya 5 bps × turnover. Overlay target volatilitas 15% (volatilitas realisasi 30 bar, leverage maks 2×).
- Metode utama ditetapkan sebelum melihat hasil (ERC). Perbandingan terhadap bobot sama memakai bootstrap blok sirkular berpasangan pada selisih Sharpe (1.000 resample). "Lebih baik" hanya bila CI95 > 0.
- Vonis gabungan: terbukti bila batas bawah CI95 Sharpe gabungan > 0; tidak ada edge bila Sharpe ≤ 0. Drop-one memperlihatkan kontribusi tiap strategi.

### Intelijen terhubung (`src/server/quant/connect.ts`, `connectData.ts`, tab "Intelijen Terhubung")
- Lapisan nyata: volume spot, rasio volume futures/spot, ketidakseimbangan taker, funding harian, premium perpetual, perubahan open interest (Bybit 1d), netflow bursa dan transaksi on-chain (Coin Metrics Community, BTC/ETH). Tiap lapisan menampilkan sumber, jumlah hari, dan rentang; yang tidak tersedia dicantumkan.
- Target: return harga; perubahan funding; perubahan open interest (rantai: lapisan lebih awal → posisi derivatif).
- Prediktor = z-score 180 hari yang hanya memakai data sampai t. Target = jumlah innovasi t+lag ... t+lag+h−1 dengan lag ≥ 1 (1, 2, 3, 5) dan horizon 1, 3, 7 hari.
- Dua tahap: 60% awal untuk penemuan (korelasi peringkat, p dari permutasi geser sirkular 499×, koreksi Benjamini-Hochberg q=0,10), celah, lalu 40% akhir untuk konfirmasi satu kali dengan ambang Bonferroni 0,05/kandidat dan tanda yang sama.
- Pemeriksaan ekonomi: peluang naik bersyarat (z>2) dengan interval Wilson, dan Sharpe aturan sederhana bersih biaya di data konfirmasi.

## 3. Validasi modul (data sintetis dengan jawaban diketahui; 322 tes lolos)
- Intelijen terhubung, tanpa hubungan sama sekali: **0 dari 24** percobaan memberi konfirmasi palsu.
- Daya deteksi untuk hubungan yang ditanam (beta = pengaruh z-score terhadap return harian, 1.400 hari): beta 0,10 terdeteksi 2/12, beta 0,20 5/12, beta 0,35 9/12. Artinya uji ini **konservatif**: hubungan lemah akan terlewat, dan itu disengaja.
- Tes kausalitas: mengubah satu return masa depan tidak mengubah hasil sebelum bar itu; z-score tidak memakai data setelah t; prediktor dari masa depan tidak terkonfirmasi.
- Alokasi: ERC menyamakan kontribusi risiko; varians minimum tanpa bobot negatif; noise murni tidak pernah divonis "terbukti"; komponen ber-edge menghasilkan "terbukti" dan rasio diversifikasi > 1,3.

## 4. Status bukti edge pada data nyata
**Saya tidak dapat menjalankan uji pada data pasar nyata dari lingkungan ini** (Binance, Coin Metrics, Yahoo tidak terjangkau dari sandbox; Anda memilih tidak menambah workflow GitHub Actions). Karena itu:
- **Terbukti:** tidak ada klaim edge dari saya. Kode, metode, dan tes sintetis valid; hasil nyata belum saya lihat.
- **Belum terbukti:** semua strategi kripto dan hubungan lintas lapisan, sampai tab terkait dibuka di aplikasi dan menghasilkan vonis dari data nyata. Vonis itu dihitung server dan tampil apa adanya, termasuk "tidak terbukti".
- **Pencarian 10.000 percobaan saham IDX (24 Des 2026, data nyata Yahoo):** tidak ada pemenang setelah koreksi. Lihat `docs/backtest.md`.

## 5. Peringkat peluang (hipotesis, bukan bukti)
Diurutkan menurut kemungkinan memiliki edge yang tahan biaya, berdasarkan literatur umum dan struktur biaya, bukan hasil uji di sini:
1. **Carry funding/basis delta-netral BTC/ETH**: sumber imbal hasil struktural (premi leverage), biaya rendah, likuid; risiko: funding berbalik, basis, risiko bursa. Paling layak diverifikasi dulu di tab Funding & Basis dan Uji Strategi.
2. **Penggabungan carry + tren (portofolio)**: manfaat diversifikasi bila korelasi rendah; diuji di tab Portofolio.
3. **Momentum lintas aset (xsmom)**: edge historis tetapi mudah habis oleh biaya dan rezim.
4. **Lead-lag lintas lapisan (netflow, taker, OI)**: edge kecil dan rapuh; uji dua tahap ini tepat untuk menolak yang palsu.
5. **IDX momentum/event**: pencarian di atas tidak menemukan edge setelah koreksi; bias penyintas belum dikoreksi.

## 6. Langkah berikutnya
1. Buka tab Uji Strategi (carry, tsmom, xsmom), Portofolio, dan Intelijen Terhubung untuk BTC dan ETH; catat vonis nyata.
2. Jalankan riset yang sama di GitHub Actions bila Anda mengizinkan workflow, supaya hasil bisa dicatat dan dibandingkan lintas waktu.
3. Daftar emiten historis (termasuk yang delisting) untuk menghapus bias penyintas IDX.
4. Forward test (kertas) beberapa bulan untuk kandidat yang lolos sebelum dipercaya.
