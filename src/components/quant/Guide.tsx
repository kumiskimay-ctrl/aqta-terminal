"use client";

import { useState } from "react";
import { Kpi, Notice, Panel, Pills, useApi } from "@/components/ui";
import type { QuantDecision } from "@/server/quant/decision";
import { f2, pc } from "./fmt";

export type QTab = "start" | "decision" | "momentum" | "pairs" | "carry" | "vol" | "micro" | "events" | "lab" | "data" | "connected" | "portfolio";

/** Penjelasan sederhana tiap alat: untuk apa, cara pakai, cara membaca, dan batasannya. */
export const GUIDE: Record<Exclude<QTab, "start">, { name: string; what: string; use: string; read: string; limit: string }> = {
  connected: {
    name: "Intelijen Terhubung",
    what: "Menguji apakah satu lapisan data (aliran bursa on-chain, funding, open interest, order flow, volume) benar-benar memimpin harga atau lapisan lain, dan apakah hubungan itu bertahan di data yang belum pernah dilihat.",
    use: "Pilih koin, tunggu hasil. Tidak ada yang perlu diatur.",
    read: "Hanya baris berlabel Terkonfirmasi yang lolos dua tahap. IC mendekati 0,03 sampai 0,10 sudah termasuk besar untuk pasar. Lihat Sharpe aturan: hubungan yang nyata belum tentu cukup besar untuk menutup biaya.",
    limit: "Korelasi bukan sebab-akibat. Histori on-chain gratis hanya harian dan tertunda 1 sampai 2 hari. Banyak uji berarti hampir semua hasil akan negatif; itu wajar.",
  },
  portfolio: {
    name: "Portofolio Multi-Strategi",
    what: "Menggabungkan beberapa strategi Quant Lab menjadi satu portofolio dengan pembagian porsi yang disesuaikan risikonya, lalu menguji apakah penggabungan itu terbukti lebih baik dari porsi sama.",
    use: "Pilih koin. Strategi yang gagal dimuat dicantumkan apa adanya.",
    read: "Cek dulu vonis di atas. Kalau gabungan tidak untung, metode bobot tidak akan memperbaikinya. Selisih Sharpe yang CI95-nya mencakup 0 berarti tidak ada bukti.",
    limit: "Bobot sama sering sulit dikalahkan. Hasil hanya sebagus strategi di dalamnya, dan sampel OOS pendek memberi CI yang lebar.",
  },
  decision: {
    name: "Keputusan AI",
    what: "Ringkasan satu koin: arah yang didukung data (LONG, SHORT, atau WAIT), seberapa kuat buktinya, level masuk, stop-loss, target, dan ukuran posisi berbasis risiko.",
    use: "Pilih koin, lalu baca dari atas ke bawah. Mulailah dari “Tingkat bukti”, baru lihat arahnya.",
    read: "Bila tingkat bukti bukan SIGNIFIKAN, perlakukan sebagai WAIT. Ukuran posisi memakai risiko per trade, jadi jangan diperbesar sendiri.",
    limit: "Probabilitas dihitung dari histori dan bukan jaminan. Tidak ada eksekusi order.",
  },
  momentum: {
    name: "Tren & Momentum",
    what: "Menguji apakah strategi ikut tren (beli yang sedang naik) benar-benar menguntungkan secara historis, setelah biaya trading.",
    use: "Pilih strategi, isi koin, klik “Jalankan backtest”. Proses 10–40 detik.",
    read: "Lihat angka periode uji (di luar sampel), bukan periode latih. Hasil bagus hanya di periode latih berarti strategi hanya cocok dengan masa lalu.",
    limit: "Hasil masa lalu tidak menjamin masa depan. Fee dan slippage bisa kamu ubah.",
  },
  pairs: {
    name: "Pair Trading (Stat-Arb)",
    what: "Mencari dua aset yang biasanya bergerak berpasangan. Bila selisihnya melebar lebih jauh dari biasanya, strategi bertaruh selisih itu kembali normal.",
    use: "Baca tabel pasangan yang lolos uji kointegrasi, lalu uji pasangan pilihanmu di “Uji Strategi”.",
    read: "Utamakan pasangan yang juga lolos validasi di luar sampel. Pasangan yang hanya bagus pada data latih patut dicurigai.",
    limit: "Hubungan antar aset bisa putus sewaktu-waktu, terutama saat pasar panik.",
  },
  carry: {
    name: "Funding & Basis",
    what: "Memantau funding rate dan selisih harga perpetual dengan spot. Strategi carry delta-neutral (beli spot, short perpetual) memungut funding tanpa bertaruh arah harga.",
    use: "Pilih koin dan lihat funding saat ini dibanding rata-ratanya.",
    read: "Funding positif tinggi berarti posisi long ramai dan membayar short. Angka tahunan membantu membandingkan dengan bunga deposito.",
    limit: "Funding bisa berbalik negatif, dan ada risiko likuidasi serta biaya di dua sisi.",
  },
  vol: {
    name: "Risiko & Volatilitas",
    what: "Mengukur seberapa liar pasar sekarang dan memperkirakannya ke depan, lalu memberi saran ukuran posisi dan jenis strategi yang cocok.",
    use: "Pilih koin, baca “Rezim volatilitas”, lalu lihat tabel ukuran posisi.",
    read: "Saat volatilitas tinggi atau ekstrem, kecilkan ukuran posisi. Tabel “Volatility targeting” sudah menghitung leverage yang disarankan.",
    limit: "Ramalan volatilitas adalah perkiraan statistik. Lonjakan mendadak tetap bisa terjadi.",
  },
  micro: {
    name: "Order Book & Arus Transaksi",
    what: "Menunjukkan seberapa mudah membeli atau menjual koin ini sekarang, siapa yang lebih banyak mengantre (pembeli atau penjual), dan berapa biaya tambahan bila order Anda besar.",
    use: "Pilih koin, lalu baca tiga kotak kesimpulan paling atas. Angka di bawahnya adalah buktinya.",
    read: "Dipakai untuk menentukan waktu dan ukuran order, bukan untuk meramal arah harga jangka panjang.",
    limit: "Antrean order bisa dipasang lalu ditarik dalam hitungan detik. Satu tampilan saja tidak cukup untuk mengambil keputusan.",
  },
  events: {
    name: "Studi Peristiwa & Faktor",
    what: "Memeriksa apa yang biasanya terjadi setelah kejadian ekstrem, dan faktor mana yang benar-benar punya daya prediksi terhadap return ke depan.",
    use: "Pilih koin dan baca tabel dari atas. Bagian on-chain berisi data historis jaringan yang tersedia gratis.",
    read: "Korelasi prediktif (IC) yang stabil di atas atau di bawah nol dari waktu ke waktu lebih bisa dipercaya daripada angka tertinggi sesaat.",
    limit: "Sampel kejadian ekstrem biasanya kecil, jadi kesimpulannya bersifat indikatif.",
  },
  lab: {
    name: "Uji Strategi (Backtest Lab)",
    what: "Menjalankan uji historis penuh untuk satu strategi di data yang tidak dipakai untuk menyetel strategi, lengkap dengan simulasi risiko dan koreksi bias pemilihan.",
    use: "Pilih strategi dan koin, atur fee serta slippage sesuai bursa yang kamu pakai, lalu jalankan.",
    read: "Pegang angka periode uji dan lihat kurva ekuitas serta drawdown terburuk. Strategi dengan hasil bagus tetapi drawdown yang tidak sanggup kamu tanggung tetap tidak cocok.",
    limit: "Backtest tidak memodelkan semua kondisi nyata (likuiditas tipis, gangguan bursa).",
  },
  data: {
    name: "Status Data",
    what: "Menunjukkan sumber data mana yang hidup, seberapa cepat, dan menjalankan uji mandiri kode hitungan dengan data simulasi berjawaban diketahui.",
    use: "Buka bila ada angka yang tampak kosong atau aneh.",
    read: "Sumber yang berlabel ✗ berarti hitungan yang bergantung padanya tidak ditampilkan, bukan diisi perkiraan.",
    limit: "Semua sumber publik gratis dan bisa berubah atau tertunda.",
  },
};

/** Kotak penjelasan singkat di atas tiap alat; bisa dilipat dan diingat pilihannya. */
export function TabGuide({ id }: { id: Exclude<QTab, "start"> }) {
  const g = GUIDE[id];
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem("quant-guide-closed") !== "1"; } catch { return true; }
  });
  const toggle = () => {
    setOpen((o) => {
      try { localStorage.setItem("quant-guide-closed", o ? "1" : "0"); } catch { /* abaikan */ }
      return !o;
    });
  };
  return (
    <div className="panel px-4 py-2.5 text-[12.5px]">
      <button type="button" onClick={toggle} className="flex w-full items-center justify-between gap-3 text-left" aria-expanded={open}>
        <span className="font-semibold">{g.name}: untuk apa dan cara memakainya</span>
        <span className="text-[11.5px] text-fg-dim">{open ? "Sembunyikan" : "Tampilkan"}</span>
      </button>
      {open && (
        <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-fg-dim sm:grid-cols-[110px_1fr]">
          <dt className="font-medium text-fg">Untuk apa</dt><dd>{g.what}</dd>
          <dt className="font-medium text-fg">Cara pakai</dt><dd>{g.use}</dd>
          <dt className="font-medium text-fg">Cara membaca</dt><dd>{g.read}</dd>
          <dt className="font-medium text-fg">Batasan</dt><dd>{g.limit}</dd>
        </dl>
      )}
    </div>
  );
}

const GOALS: { q: string; tab: Exclude<QTab, "start">; note: string }[] = [
  { q: "Saya mau tahu apakah koin ini layak dibeli atau dijual sekarang", tab: "decision", note: "Keputusan AI" },
  { q: "Saya mau tahu seberapa besar posisi yang aman", tab: "vol", note: "Risiko & Volatilitas" },
  { q: "Saya mau menguji strategi ikut tren sebelum dipakai", tab: "momentum", note: "Tren & Momentum" },
  { q: "Saya mau cari penghasilan dari funding tanpa menebak arah", tab: "carry", note: "Funding & Basis" },
  { q: "Saya mau cari dua koin yang bergerak berpasangan", tab: "pairs", note: "Pair Trading" },
  { q: "Saya mau tahu biaya order besar dan tekanan beli/jual", tab: "micro", note: "Order Book & Arus" },
  { q: "Saya mau tahu faktor apa yang benar-benar memprediksi harga", tab: "events", note: "Studi Peristiwa & Faktor" },
  { q: "Saya mau uji strategi lengkap dengan fee dan slippage", tab: "lab", note: "Uji Strategi" },
];

const DEC_CLS = { LONG: "text-up", SHORT: "text-down", WAIT: "text-tick" } as const;
const EVID = { signifikan: "Signifikan", indikatif: "Indikatif, belum signifikan", "tidak-ada": "Tidak ada" } as const;

/** Halaman awal: ringkasan kondisi satu koin dan pintasan berdasarkan tujuan, bukan nama metode. */
export function QuantStart({ coin, setCoin, go }: { coin: string; setCoin: (c: string) => void; go: (t: QTab) => void }) {
  const { data: d, error, loading } = useApi<QuantDecision>(`/api/quant/decision?coin=${encodeURIComponent(coin)}`, 15 * 60_000);
  const [draft, setDraft] = useState("");
  const actionable = d && d.decision !== "WAIT" && d.evidenceLevel === "signifikan";
  return (
    <div className="flex flex-col gap-3">
      <Panel title={`Kondisi ${coin} sekarang`} meta="dihitung otomatis dari data publik nyata">
        <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-4 py-2.5">
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); const c = draft.trim().toUpperCase().replace(/USDT$/, ""); if (c) setCoin(c); setDraft(""); }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Koin lain" className="input h-8 w-36" />
            <button className="btn" type="submit">Lihat</button>
          </form>
          <Pills options={[["BTC", "BTC"], ["ETH", "ETH"], ["SOL", "SOL"], ["BNB", "BNB"], ["XRP", "XRP"]]} value={coin} onChange={setCoin} />
          {loading && <span className="text-[11.5px] text-fg-dim">menghitung…</span>}
        </div>
        {error && <Notice error>{error}</Notice>}
        {!d && !error && <Notice>Memuat histori dan menghitung. Butuh beberapa detik pertama kali.</Notice>}
        {d && (
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Kpi label={`Keputusan (${d.horizonDays} hari)`} value={d.decision} accent={DEC_CLS[d.decision]} sub={`Bukti: ${EVID[d.evidenceLevel]}`} />
              <Kpi label="Rezim volatilitas" value={d.regime.regime} accent={d.regime.regime === "ekstrem" ? "text-down" : d.regime.regime === "tinggi" ? "text-tick" : "text-up"} sub={`persentil ${pc(d.regime.percentile, 0)}`} />
              <Kpi label="Karakter pasar" value={d.regime.trend.label} sub={`ER30 ${f2(d.regime.trend.efficiency)}`} />
              <Kpi label="Posisi disarankan" value={d.sizing ? `${d.sizing.positionPctEquity.toFixed(1)}% ekuitas` : "–"} sub={d.sizing ? `risiko ${d.sizing.riskPctEquity}% per trade` : "tidak ada setup"} />
            </div>
            <p className="text-[13px] text-fg-dim">
              {actionable
                ? `Model mendukung ${d.decision} dengan bukti signifikan. Buka “Keputusan AI” untuk level masuk, stop-loss, dan target sebelum bertindak.`
                : d.decision === "WAIT"
                  ? "Belum ada arah yang didukung data. Menunggu adalah keputusan yang sah."
                  : "Ada kecenderungan arah, tetapi buktinya belum signifikan. Perlakukan sebagai menunggu sampai bukti menguat."}
              {" "}Rezim volatilitas {d.regime.regime}: {d.regime.regime === "ekstrem" || d.regime.regime === "tinggi" ? "kecilkan ukuran posisi." : "ukuran posisi normal masih wajar."}
            </p>
            {d.evidence.whyWait.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-[12.5px] text-fg-dim">{d.evidence.whyWait.slice(0, 3).map((w) => <li key={w}>{w}</li>)}</ul>}
            <button className="btn" onClick={() => go("decision")}>Buka detail keputusan</button>
          </div>
        )}
      </Panel>
      <Panel title="Mau melakukan apa?" meta="pilih sesuai tujuan, bukan nama metode">
        <ul className="grid gap-px bg-line/50 sm:grid-cols-2">
          {GOALS.map((g) => (
            <li key={g.tab} className="bg-panel">
              <button type="button" onClick={() => go(g.tab)} className="flex h-full w-full flex-col items-start gap-0.5 px-4 py-3 text-left hover:bg-raised">
                <span className="text-[13px]">{g.q}</span>
                <span className="text-[11.5px] text-up">Buka: {g.note}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>
      <p className="px-1 text-[11.5px] text-fg-dim">Urutan yang masuk akal: cek kondisi di sini, lihat risiko, uji strategi dengan biaya nyata, baru bertindak. Semua angka berasal dari data publik dan bukan saran investasi.</p>
    </div>
  );
}
