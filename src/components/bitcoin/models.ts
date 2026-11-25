import type { BtcHistory } from "@/app/api/bitcoin/route";
import type { SeriesSpec } from "@/components/LwChart";

export type ModelId =
  | "rainbow"
  | "powerlaw"
  | "s2f"
  | "heat200w"
  | "pi"
  | "mayer"
  | "realized"
  | "mvrvz"
  | "nupl"
  | "puell"
  | "hashribbon"
  | "netflow"
  | "exbalance"
  | "active"
  | "txs"
  | "fees";

type Num = (number | null)[];

/** Gabungkan waktu & nilai, buang null. `from` memotong data sebelum tanggal tertentu. */
export function pts(t: number[], v: Num, from = 0) {
  const out: { time: number; value: number }[] = [];
  for (let i = 0; i < t.length; i++) {
    const x = v[i];
    if (t[i] >= from && x != null && Number.isFinite(x)) out.push({ time: t[i], value: x });
  }
  return out;
}

export const RAINBOW = [
  ["#2b59c3", "Obral besar"],
  ["#2f9bd6", "Beli"],
  ["#2fbf8f", "Akumulasi"],
  ["#7fd14d", "Masih murah"],
  ["#e6d84a", "Tahan"],
  ["#f2b13c", "Mulai panas"],
  ["#f07c35", "FOMO"],
  ["#e5483d", "Jual"],
  ["#b21f3f", "Gelembung maksimum"],
] as const;

const PRICE = "#ffffff";

export interface ModelDef {
  id: ModelId;
  name: string;
  group: "Model harga" | "Siklus & valuasi" | "Jaringan" | "Arus bursa";
  log: boolean;
  desc: string;
  /** Zona baca: [batas, label, warna] dari bawah ke atas */
  zones?: [number, string, string][];
  build(d: BtcHistory): SeriesSpec[];
  /** Nilai terkini untuk kartu ringkas */
  latest?(d: BtcHistory): number | null;
  fmt?(v: number): string;
}

const last = (v: Num) => {
  for (let i = v.length - 1; i >= 0; i--) if (v[i] != null) return v[i];
  return null;
};

const SINCE_2012 = Date.UTC(2012, 0, 1) / 1000;

export const MODELS: ModelDef[] = [
  {
    id: "rainbow",
    name: "Rainbow chart",
    group: "Model harga",
    log: true,
    desc: "Pita warna di sekitar regresi logaritmik harga sepanjang sejarah. Pita bawah historis menjadi zona beli, pita atas zona puncak siklus.",
    build(d) {
      const bands: SeriesSpec[] = [];
      for (let i = RAINBOW.length; i >= 1; i--) {
        const mult = 10 ** ((i - 4.5) * d.params.rbBand);
        const color = RAINBOW[i - 1][0];
        bands.push({
          kind: "area",
          data: pts(d.t, d.rainbow.map((v) => (v == null ? null : v * mult)), SINCE_2012),
          color,
          fill: `${color}cc`,
          bottom: `${color}cc`,
          width: 1,
          quiet: true,
        });
      }
      return [...bands, { kind: "line", data: pts(d.t, d.price, SINCE_2012), color: PRICE, width: 2, title: "BTC" }];
    },
  },
  {
    id: "powerlaw",
    name: "Power law",
    group: "Model harga",
    log: true,
    desc: "Harga mengikuti hukum pangkat terhadap umur jaringan (hari sejak genesis). Garis tengah = nilai wajar, bawah = support historis, atas = puncak historis.",
    build: (d) => [
      { kind: "line", data: pts(d.t, d.plTop), color: "#ff4f6b", width: 1, dashed: true, title: "Puncak" },
      { kind: "line", data: pts(d.t, d.powerLaw), color: "#ffab2e", width: 2, title: "Wajar" },
      { kind: "line", data: pts(d.t, d.plSupport), color: "#22d39a", width: 1, dashed: true, title: "Support" },
      { kind: "line", data: pts(d.t, d.price), color: PRICE, width: 2, title: "BTC" },
    ],
    latest: (d) => {
      const p = last(d.price);
      const f = last(d.powerLaw);
      return p && f ? p / f : null;
    },
    fmt: (v) => `${v.toFixed(2)}x nilai wajar`,
  },
  {
    id: "s2f",
    name: "Stock-to-Flow",
    group: "Model harga",
    log: true,
    desc: "Rasio stok terhadap penerbitan tahunan (kelangkaan). Model PlanB: harga = e^-1,84 × S2F^3,36 (rata-rata 463 hari). Model ini sudah lama meleset; tampilkan sebagai pembanding.",
    build: (d) => [
      { kind: "line", data: pts(d.t, d.s2fModel, SINCE_2012), color: "#a78bfa", width: 2, title: "Model S2F" },
      { kind: "line", data: pts(d.t, d.price, SINCE_2012), color: PRICE, width: 2, title: "BTC" },
    ],
    latest: (d) => last(d.s2f),
    fmt: (v) => `S2F ${v.toFixed(1)}`,
  },
  {
    id: "heat200w",
    name: "Heatmap 200 minggu",
    group: "Model harga",
    log: true,
    desc: "Garis harga diwarnai menurut kenaikan bulanan rata-rata 200 minggu. Biru/ungu = dingin, oranye/merah = panas. Harga di dekat 200W MA historis adalah dasar siklus.",
    build(d) {
      const color = (g: number | null) => {
        if (g == null) return "#586375";
        const stops = ["#5b3fd1", "#3b6fe0", "#2fb3d6", "#2fbf8f", "#d6d64a", "#f2a13c", "#ef5a3a", "#d6204a"];
        const idx = Math.max(0, Math.min(stops.length - 1, Math.floor(g / 2)));
        return stops[idx];
      };
      const from = Date.UTC(2014, 0, 1) / 1000;
      const line = d.t
        .map((time, i) => ({ time, value: d.price[i], color: color(d.sma200wGrowth[i]) }))
        .filter((r): r is { time: number; value: number; color: string } => r.value != null && r.time >= from);
      return [
        { kind: "line", data: pts(d.t, d.sma200w, from), color: "#38d4f5", width: 2, title: "200W MA" },
        { kind: "line", data: line, color: "#fff", width: 2, title: "BTC" },
      ];
    },
    latest: (d) => {
      const p = last(d.price);
      const m = last(d.sma200w);
      return p && m ? (p / m - 1) * 100 : null;
    },
    fmt: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}% dari 200W MA`,
  },
  {
    id: "pi",
    name: "Pi Cycle Top",
    group: "Siklus & valuasi",
    log: true,
    desc: "Saat MA 111 hari memotong ke atas 2× MA 350 hari, historis menandai puncak siklus dalam hitungan hari (2013, 2017, 2021).",
    build: (d) => [
      { kind: "line", data: pts(d.t, d.price, SINCE_2012), color: "rgba(255,255,255,0.55)", width: 1, title: "BTC" },
      { kind: "line", data: pts(d.t, d.pi111, SINCE_2012), color: "#ffab2e", width: 2, title: "111DMA" },
      { kind: "line", data: pts(d.t, d.pi350x2, SINCE_2012), color: "#22d39a", width: 2, title: "350DMA×2" },
    ],
    latest: (d) => {
      const a = last(d.pi111);
      const b = last(d.pi350x2);
      return a && b ? (a / b) * 100 : null;
    },
    fmt: (v) => `111DMA = ${v.toFixed(0)}% dari 350DMA×2`,
  },
  {
    id: "mayer",
    name: "Mayer Multiple",
    group: "Siklus & valuasi",
    log: false,
    desc: "Harga dibagi rata-rata 200 hari. Di bawah 0,8 historis murah, di atas 2,4 historis overheated.",
    zones: [
      [0.8, "Murah", "#22d39a"],
      [2.4, "Netral", "#8b96a8"],
      [99, "Overheated", "#ff4f6b"],
    ],
    build: (d) => [
      { kind: "baseline", data: pts(d.t, d.mayer, SINCE_2012), base: 1, title: "Mayer" },
      { kind: "line", data: pts(d.t, d.mayer.map(() => 2.4), SINCE_2012), color: "#ff4f6b", width: 1, dashed: true, quiet: true },
      { kind: "line", data: pts(d.t, d.mayer.map(() => 0.8), SINCE_2012), color: "#22d39a", width: 1, dashed: true, quiet: true },
    ],
    latest: (d) => last(d.mayer),
    fmt: (v) => v.toFixed(2),
  },
  {
    id: "realized",
    name: "Realized price",
    group: "Siklus & valuasi",
    log: true,
    desc: "Harga rata-rata saat setiap koin terakhir berpindah (biaya dasar seluruh pasar). Harga di bawahnya = pasar rata-rata rugi, historis dasar bear market.",
    build: (d) => [
      { kind: "line", data: pts(d.t, d.realized, SINCE_2012), color: "#38d4f5", width: 2, title: "Realized" },
      { kind: "line", data: pts(d.t, d.sma200w, SINCE_2012), color: "#a78bfa", width: 1, dashed: true, title: "200W MA" },
      { kind: "line", data: pts(d.t, d.price, SINCE_2012), color: PRICE, width: 2, title: "BTC" },
    ],
    latest: (d) => last(d.realized),
    fmt: (v) => `$${Math.round(v).toLocaleString("en-US")}`,
  },
  {
    id: "mvrvz",
    name: "MVRV Z-Score",
    group: "Siklus & valuasi",
    log: false,
    desc: "Selisih market cap dan realized cap dibagi simpangan baku market cap. Di bawah 0 = undervalued (zona hijau), di atas 7 = puncak siklus (zona merah).",
    zones: [
      [0, "Undervalued", "#22d39a"],
      [7, "Netral", "#8b96a8"],
      [99, "Puncak", "#ff4f6b"],
    ],
    build: (d) => [
      { kind: "baseline", data: pts(d.t, d.mvrvZ, SINCE_2012), base: 0, title: "Z" },
      { kind: "line", data: pts(d.t, d.mvrvZ.map(() => 7), SINCE_2012), color: "#ff4f6b", width: 1, dashed: true, quiet: true },
    ],
    latest: (d) => last(d.mvrvZ),
    fmt: (v) => v.toFixed(2),
  },
  {
    id: "nupl",
    name: "NUPL",
    group: "Siklus & valuasi",
    log: false,
    desc: "Net Unrealized Profit/Loss = 1 − 1/MVRV. Fase: <0 kapitulasi, 0–0,25 harapan/takut, 0,25–0,5 optimisme, 0,5–0,75 keyakinan/serakah, >0,75 euforia.",
    zones: [
      [0, "Kapitulasi", "#d6204a"],
      [0.25, "Harapan / takut", "#f2a13c"],
      [0.5, "Optimisme", "#d6d64a"],
      [0.75, "Keyakinan / serakah", "#2fbf8f"],
      [1, "Euforia", "#3b6fe0"],
    ],
    build: (d) => [{ kind: "baseline", data: pts(d.t, d.nupl, SINCE_2012), base: 0, title: "NUPL" }],
    latest: (d) => last(d.nupl),
    fmt: (v) => v.toFixed(3),
  },
  {
    id: "puell",
    name: "Puell Multiple",
    group: "Siklus & valuasi",
    log: false,
    desc: "Pendapatan penambang harian dibagi rata-rata 365 hari. Di bawah 0,5 penambang tertekan (dasar historis), di atas 4 puncak historis.",
    zones: [
      [0.5, "Zona beli", "#22d39a"],
      [4, "Netral", "#8b96a8"],
      [99, "Zona jual", "#ff4f6b"],
    ],
    build: (d) => [
      { kind: "baseline", data: pts(d.t, d.puell, SINCE_2012), base: 1, title: "Puell" },
      { kind: "line", data: pts(d.t, d.puell.map(() => 0.5), SINCE_2012), color: "#22d39a", width: 1, dashed: true, quiet: true },
      { kind: "line", data: pts(d.t, d.puell.map(() => 4), SINCE_2012), color: "#ff4f6b", width: 1, dashed: true, quiet: true },
    ],
    latest: (d) => last(d.puell),
    fmt: (v) => v.toFixed(2),
  },
  {
    id: "hashribbon",
    name: "Hash ribbons",
    group: "Jaringan",
    log: true,
    desc: "MA 30 & 60 hari hashrate (EH/s). Saat 30 hari di bawah 60 hari = kapitulasi penambang; persilangan kembali ke atas historis sinyal beli.",
    build: (d) => {
      const from = Date.UTC(2016, 0, 1) / 1000;
      return [
        { kind: "line", data: pts(d.t, d.hashrate, from), color: "rgba(139,150,168,0.45)", width: 1, title: "Hashrate" },
        { kind: "line", data: pts(d.t, d.hash30, from), color: "#22d39a", width: 2, title: "30D" },
        { kind: "line", data: pts(d.t, d.hash60, from), color: "#ff4f6b", width: 2, title: "60D" },
      ];
    },
    latest: (d) => last(d.hashrate),
    fmt: (v) => `${v.toFixed(0)} EH/s`,
  },
  {
    id: "netflow",
    name: "Netflow bursa",
    group: "Arus bursa",
    log: false,
    desc: "Arus masuk dikurangi arus keluar BTC di bursa (USD/hari). Positif (merah) = koin masuk bursa, potensi tekanan jual. Negatif (hijau) = koin ditarik ke dompet pribadi.",
    build: (d) => {
      const from = Date.now() / 1000 - 2 * 365 * 86400;
      return [
        {
          kind: "histogram",
          data: d.t
            .map((time, i) => {
              const a = d.flowIn[i];
              const b = d.flowOut[i];
              if (a == null || b == null || time < from) return null;
              const v = a - b;
              return { time, value: v, color: v >= 0 ? "rgba(255,79,107,0.8)" : "rgba(34,211,154,0.8)" };
            })
            .filter((r): r is { time: number; value: number; color: string } => r != null),
          color: "#888",
          title: "Netflow",
        },
      ];
    },
    latest: (d) => {
      const a = last(d.flowIn);
      const b = last(d.flowOut);
      return a != null && b != null ? a - b : null;
    },
    fmt: (v) => `${v >= 0 ? "+" : "−"}$${(Math.abs(v) / 1e6).toFixed(0)}M`,
  },
  {
    id: "exbalance",
    name: "Saldo BTC di bursa",
    group: "Arus bursa",
    log: false,
    desc: "Total BTC yang tersimpan di alamat bursa yang dikenali. Tren turun = pasokan di bursa menipis (akumulasi).",
    build: (d) => [{ kind: "area", data: pts(d.t, d.exBalance, Date.UTC(2017, 0, 1) / 1000), color: "#38d4f5", title: "BTC di bursa" }],
    latest: (d) => last(d.exBalance),
    fmt: (v) => `${(v / 1e6).toFixed(3)}M BTC`,
  },
  {
    id: "active",
    name: "Alamat aktif",
    group: "Jaringan",
    log: false,
    desc: "Jumlah alamat unik yang aktif per hari (rata-rata 7 hari ditampilkan bersama data harian).",
    build: (d) => [{ kind: "area", data: pts(d.t, d.active, Date.UTC(2016, 0, 1) / 1000), color: "#a78bfa", title: "Alamat" }],
    latest: (d) => last(d.active),
    fmt: (v) => Math.round(v).toLocaleString("en-US"),
  },
  {
    id: "txs",
    name: "Transaksi harian",
    group: "Jaringan",
    log: false,
    desc: "Jumlah transaksi on-chain per hari.",
    build: (d) => [{ kind: "area", data: pts(d.t, d.txs, Date.UTC(2016, 0, 1) / 1000), color: "#ffab2e", title: "Tx" }],
    latest: (d) => last(d.txs),
    fmt: (v) => Math.round(v).toLocaleString("en-US"),
  },
  {
    id: "fees",
    name: "Biaya & penerbitan",
    group: "Jaringan",
    log: true,
    desc: "Total biaya transaksi harian vs BTC baru yang ditambang (BTC/hari). Rasio biaya penting untuk keamanan jaringan setelah halving.",
    build: (d) => {
      const from = Date.UTC(2016, 0, 1) / 1000;
      return [
        { kind: "line", data: pts(d.t, d.issuanceBtc, from), color: "#ffab2e", width: 2, title: "Penerbitan" },
        { kind: "line", data: pts(d.t, d.feesBtc, from), color: "#38d4f5", width: 2, title: "Biaya" },
      ];
    },
    latest: (d) => last(d.feesBtc),
    fmt: (v) => `${v.toFixed(2)} BTC/hari`,
  },
];
