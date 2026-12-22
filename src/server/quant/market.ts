import { cached, getJson } from "../cache";
import { currentUniverse, futuresHistory, pool, premiumHistory } from "./data";
import { adf, engleGranger, fitOU, johansen } from "./stattests";
import { logReturns, mean, std, rollingZ } from "./math";
import { whaleSnapshot } from "../whales";
import { datedRow, parseBinanceDelivery, parseDeribit, type DatedRow } from "@/lib/dated";
import { recordUniverse, survivorshipInfo } from "./survivorship";
import { whaleHistory } from "../whaleHistory";

const FAPI = "https://fapi.binance.com";

/* ---------------- carry & basis (live) ---------------- */
export interface CarryRow {
  coin: string;
  mark: number;
  index: number;
  basisPct: number;
  fundingPct: number;
  intervalH: number;
  aprPct: number;
  /** hari untuk menutup biaya masuk-keluar 4 sisi bila funding bertahan */
  breakevenDays: number | null;
  nextFunding: number;
  volUsd: number;
}
export interface CarryData {
  at: number;
  rows: CarryRow[];
  costRoundTripBps: number;
  premiumStat: { coin: string; meanPct: number; sdPct: number; nowPct: number; z: number; halfLifeDays: number | null; n: number } | null;
  /** futures berjangka (kuartalan) dengan basis tahunan, snapshot live */
  dated: DatedRow[];
  datedNotes: string[];
  notes: string[];
}

/** Basis kalender: Binance COIN-M (banyak koin) + Deribit (BTC/ETH). Salah satu sumber boleh gagal. */
export async function datedBasis(): Promise<{ rows: DatedRow[]; notes: string[] }> {
  const rows: DatedRow[] = [];
  const notes: string[] = [];
  const [bn, db] = await Promise.allSettled([
    getJson<{ symbol: string; markPrice: string; indexPrice: string }[]>("https://dapi.binance.com/dapi/v1/premiumIndex"),
    Promise.all(["BTC", "ETH"].map((c) => getJson<{ result?: { instrument_name: string; mark_price: number; underlying_price: number; open_interest?: number; estimated_delivery_price?: number }[] }>(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${c}&kind=future`))),
  ]);
  if (bn.status === "fulfilled") {
    for (const p of bn.value) {
      const d = parseBinanceDelivery(p.symbol);
      const r = d && datedRow({ coin: d.coin, contract: p.symbol, expiry: d.expiry, mark: Number(p.markPrice), index: Number(p.indexPrice), source: "Binance COIN-M" });
      if (r) rows.push(r);
    }
  } else notes.push("Binance COIN-M tidak terjangkau saat ini.");
  if (db.status === "fulfilled") {
    for (const body of db.value) {
      for (const f of body.result ?? []) {
        const d = parseDeribit(f.instrument_name);
        const r = d && datedRow({ coin: d.coin, contract: f.instrument_name, expiry: d.expiry, mark: f.mark_price, index: f.underlying_price, source: "Deribit", oiUsd: f.open_interest ?? null });
        if (r) rows.push(r);
      }
    }
  } else notes.push("Deribit tidak terjangkau saat ini.");
  rows.sort((a, b) => a.coin.localeCompare(b.coin) || a.expiry - b.expiry);
  if (!rows.length && !notes.length) notes.push("Tidak ada kontrak berjangka aktif yang terbaca.");
  return { rows, notes };
}
export async function carryMonitor(coin = "BTC"): Promise<CarryData> {
  const r = await cached("qcarry:" + coin, 60_000, async () => {
    const uni = (await currentUniverse()).slice(0, 60);
    const vol = new Map(uni.map((u) => [u.symbol, u.quoteVol24h]));
    const [prem, info] = await Promise.all([
      getJson<{ symbol: string; markPrice: string; indexPrice: string; lastFundingRate: string; nextFundingTime: number }[]>(`${FAPI}/fapi/v1/premiumIndex`),
      getJson<{ symbol: string; fundingIntervalHours: number }[]>(`${FAPI}/fapi/v1/fundingInfo`).catch(() => [] as { symbol: string; fundingIntervalHours: number }[]),
    ]);
    const iv = new Map(info.map((x) => [x.symbol, x.fundingIntervalHours]));
    const cost = 4 * (5 + 2);
    const rows: CarryRow[] = prem
      .filter((p) => vol.has(p.symbol))
      .map((p) => {
        const h = iv.get(p.symbol) ?? 8;
        const f = Number(p.lastFundingRate) * 100;
        const apr = f * (24 / h) * 365;
        const perDay = f * (24 / h);
        return { coin: p.symbol.replace(/USDT$/, ""), mark: Number(p.markPrice), index: Number(p.indexPrice), basisPct: ((Number(p.markPrice) - Number(p.indexPrice)) / Number(p.indexPrice)) * 100, fundingPct: f, intervalH: h, aprPct: apr, breakevenDays: perDay > 0 ? cost / 100 / perDay : null, nextFunding: p.nextFundingTime, volUsd: vol.get(p.symbol) ?? 0 };
      })
      .sort((a, b) => b.aprPct - a.aprPct);
    let premiumStat: CarryData["premiumStat"] = null;
    try {
      const s = await premiumHistory(coin, "1d");
      const x = s.c.slice(-365).map((v) => v * 100);
      const ou = fitOU(x);
      premiumStat = { coin, meanPct: mean(x), sdPct: std(x), nowPct: x[x.length - 1], z: (x[x.length - 1] - mean(x)) / std(x), halfLifeDays: ou.meanReverting ? ou.halfLife : null, n: x.length };
    } catch {
      /* premium tidak tersedia */
    }
    void recordUniverse().catch(() => {});
    const dated = await datedBasis().catch(() => ({ rows: [] as DatedRow[], notes: ["Basis futures berjangka gagal dimuat."] }));
    return {
      rows,
      costRoundTripBps: cost,
      premiumStat,
      dated: dated.rows,
      datedNotes: dated.notes,
      notes: ["APR = funding terakhir × frekuensi × 365: ini ekstrapolasi, funding berubah tiap periode.", "Biaya 4 sisi (spot+perp, masuk+keluar) memakai fee 5 bps + slippage 2 bps per sisi.", "Tabel funding di atas = perpetual vs indeks spot; basis futures berjangka (kuartalan) ada pada tabel terpisah di bawahnya."],
    };
  });
  return { at: r.at, ...r.value };
}

/* ---------------- pair scan (stat-arb) ---------------- */
export interface PairRow {
  a: string;
  b: string;
  beta: number;
  tauFormation: number;
  egFormation: boolean;
  johansenRank: number;
  halfLife: number | null;
  tauValidation: number;
  validated: boolean;
  zNow: number;
  r2: number;
}
export interface PairScan {
  at: number;
  coins: string[];
  tested: number;
  formationBars: number;
  validationBars: number;
  rows: PairRow[];
  expectedFalse: number;
  notes: string[];
}
export async function pairScan(): Promise<PairScan> {
  const r = await cached("qpairs", 30 * 60_000, async () => {
    const uni = (await currentUniverse()).slice(0, 14);
    const loaded = await pool(uni, 3, (u) => futuresHistory(u.coin, "1d"));
    const ok = loaded.flatMap((x, i) => (x.status === "fulfilled" ? [{ coin: uni[i].coin, s: x.value }] : []));
    const BARS = 400;
    const F = 280;
    const series = ok.filter((o) => o.s.c.length >= BARS).map((o) => ({ coin: o.coin, t: o.s.t.slice(-BARS), ly: o.s.c.slice(-BARS).map(Math.log) }));
    const rows: PairRow[] = [];
    for (let i = 0; i < series.length; i++) {
      for (let j = i + 1; j < series.length; j++) {
        const A = series[i];
        const B = series[j];
        if (A.t[0] !== B.t[0]) continue;
        try {
          const fy = A.ly.slice(0, F);
          const fx = B.ly.slice(0, F);
          const eg = engleGranger(fy, fx);
          const jo = johansen(fy, fx, 1);
          const ou = fitOU(eg.spread);
          const sd = std(eg.spread);
          const mu = mean(eg.spread);
          const val = A.ly.slice(F).map((v, k) => v - eg.alpha - eg.beta * B.ly[F + k]);
          const v = adf(val, { constant: false, critKind: "eg", maxLag: 2 });
          const zNow = (A.ly[BARS - 1] - eg.alpha - eg.beta * B.ly[BARS - 1] - mu) / sd;
          rows.push({ a: A.coin, b: B.coin, beta: eg.beta, tauFormation: eg.adf.tau, egFormation: eg.cointegrated, johansenRank: jo.rank, halfLife: ou.meanReverting ? ou.halfLife : null, tauValidation: v.tau, validated: eg.cointegrated && v.tau < v.crit.p10, zNow, r2: eg.r2 });
        } catch {
          /* pasangan gagal diuji */
        }
      }
    }
    rows.sort((x, y) => Number(y.validated) - Number(x.validated) || x.tauFormation - y.tauFormation);
    return {
      coins: series.map((s) => s.coin),
      tested: rows.length,
      formationBars: F,
      validationBars: BARS - F,
      rows: rows.slice(0, 25),
      expectedFalse: rows.length * 0.05,
      notes: [
        `Dari ${rows.length} pasangan, ±${(rows.length * 0.05).toFixed(1)} akan lolos uji 5% hanya karena kebetulan (uji berganda).`,
        "‘Tervalidasi’ = kointegrasi pada jendela formasi (280 hari) DAN spread tetap stasioner pada 120 hari berikutnya dengan α, β yang dibekukan.",
        "Tetap jalankan backtest walk-forward pada pasangan kandidat sebelum mempercayainya.",
      ],
    };
  });
  return { at: r.at, ...r.value };
}

/* ---------------- ketersediaan data ---------------- */
export interface Availability {
  at: number;
  items: { item: string; status: "real-time" | "delayed" | "terbatas" | "unavailable"; source: string; note: string }[];
  live: { name: string; ok: boolean; ms: number }[];
  whaleBuffer: { events: number; oldestHoursAgo: number | null };
}
export async function availability(): Promise<Availability> {
  const ping = async (name: string, url: string) => {
    const t = Date.now();
    try {
      await getJson(url);
      return { name, ok: true, ms: Date.now() - t };
    } catch {
      return { name, ok: false, ms: Date.now() - t };
    }
  };
  const live = await Promise.all([
    ping("Binance Futures", `${FAPI}/fapi/v1/ping`),
    ping("Binance Spot (data-api)", "https://data-api.binance.vision/api/v3/ping"),
    ping("OKX", "https://www.okx.com/api/v5/public/time"),
    ping("Bybit", "https://api.bybit.com/v5/market/time"),
  ]);
  let wb: Availability["whaleBuffer"] = { events: 0, oldestHoursAgo: null };
  try {
    const s = whaleSnapshot();
    wb = { events: s.events.length, oldestHoursAgo: s.events.length ? (Date.now() - Math.min(...s.events.map((e) => e.t))) / 3_600_000 : null };
  } catch {
    /* belum aktif */
  }
  void recordUniverse().catch(() => {});
  const [hist, surv] = await Promise.all([whaleHistory(35).catch(() => null), survivorshipInfo().catch(() => null)]);
  const histNote = hist && hist.events.length ? `${hist.events.length} event ≥ $1M tersimpan (terlama ${hist.firstDay}). Riwayat terus bertambah; tidak ada data sebelum perekaman dimulai.` : "Perekaman baru dimulai: event ≥ $1M disimpan di Redis; riwayat akan terkumpul dari sekarang.";
  const survNote = surv ? `Universe direkam harian (${surv.recordedDays} hari terkumpul${surv.firstDay ? ` sejak ${surv.firstDay}` : ""}). ${surv.nonTrading.length} kontrak non-TRADING terdeteksi di Binance${surv.disappeared.length ? `, ${surv.disappeared.length} pair hilang dari rekaman` : ""}. Backtest lama tetap bias terhadap aset yang selamat.` : "Perekaman universe aktif; info belum bisa dimuat.";
  return {
    at: Date.now(),
    live,
    whaleBuffer: wb,
    items: [
      { item: "Harga & candle spot BTC sejak 2017", status: "delayed", source: "Binance Spot", note: "Lengkap sejak 2017-08; bar harian tertutup" },
      { item: "Candle futures perpetual sejak kontrak", status: "delayed", source: "Binance Futures", note: "BTC sejak 2019-09; altcoin sejak listing" },
      { item: "Taker buy/sell volume (CVD)", status: "delayed", source: "Binance kline", note: "Ada pada semua kline futures/spot" },
      { item: "Funding rate historis", status: "delayed", source: "Binance fundingRate", note: "Lengkap sejak kontrak" },
      { item: "Basis perpetual (premium index)", status: "delayed", source: "Binance premiumIndexKlines", note: "Lengkap sejak kontrak" },
      { item: "Order book / market impact", status: "real-time", source: "Binance depth", note: "Snapshot saat ini; tanpa histori" },
      { item: "Open interest historis", status: "terbatas", source: "Binance 30 hari; Bybit berhistori panjang", note: "Binance hanya ±30 hari. Bybit dicoba otomatis per koin pada tab Keputusan AI; hasil aktualnya ditampilkan di Status data" },
      { item: "Estimasi klaster likuidasi", status: "real-time", source: "Model internal (OI + taker)", note: "Estimasi, bukan posisi sebenarnya" },
      { item: "Whale live (trade besar OKX/Coinbase, posisi Hyperliquid)", status: "real-time", source: "Terminal", note: "Tampilan live memakai buffer memori; event ≥ $1M juga direkam ke Redis sehingga tidak hilang saat server restart" },
      { item: "Whale / smart-money historis", status: "terbatas", source: "Rekaman sendiri (Redis, 35 hari)", note: histNote },
      { item: "Exchange netflow & transaksi abnormal", status: "delayed", source: "Coin Metrics Community", note: "Harian berhistori; tertinggal 1–2 hari. BTC/ETH terjamin; koin lain dicoba otomatis (tergantung dukungan Coin Metrics)" },
      { item: "Konsentrasi whale (top 1% alamat) BTC/ETH", status: "terbatas", source: "Coin Metrics Community", note: "Dicoba otomatis; bila tidak ada di tier gratis, uji dilewati dan ditandai" },
      { item: "Wallet profitability historis", status: "unavailable", source: "—", note: "Butuh riwayat on-chain berlabel dengan harga per transaksi (data berbayar). Tidak dipalsukan; tidak dipakai dalam skor." },
      { item: "Delisted/pair mati (survivorship)", status: "terbatas", source: "Rekaman universe harian + Binance exchangeInfo", note: survNote },
      { item: "Futures berjangka (dated) untuk basis kalender", status: "real-time", source: "Binance COIN-M + Deribit", note: "Snapshot live basis kuartalan + basis tahunan (tab Carry). Histori dated-futures tidak tersedia gratis, jadi tidak ada backtest basis kalender." },
    ],
  };
}
export { logReturns, rollingZ };
