import { cached } from "../cache";
import { evaluateEvents, GAP, HORIZONS, thin, type EventResult, type HorizonStat } from "./events";
import { logReturns, mean, quantile, rollingMean, rollingZ, sortedCopy } from "./math";

/**
 * Event study on-chain BERHISTORI NYATA dari Coin Metrics Community (harian, gratis): netflow bursa, aktivitas
 * transaksi abnormal, dan (bila tersedia) konsentrasi whale (top 1% alamat). Hanya BTC/ETH.
 * Netflow = FlowInExUSD − FlowOutExUSD (positif = koin masuk ke bursa, hipotesis tekanan jual).
 */
const CM = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics";
interface Row {
  time: string;
  [k: string]: string | undefined;
}
export const num = (v: string | undefined) => {
  const x = v === undefined ? NaN : Number(v);
  return Number.isFinite(x) ? x : NaN;
};
export async function cmFetch(asset: string, metrics: string): Promise<Row[]> {
  const res = await fetch(`${CM}?assets=${asset}&frequency=1d&page_size=10000&start_time=2011-01-01&metrics=${metrics}`, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Coin Metrics HTTP ${res.status}`);
  return ((await res.json()) as { data: Row[] }).data;
}

export interface OnchainStudy {
  asset: string;
  at: number;
  stale?: boolean;
  from: number;
  to: number;
  days: number;
  datasets: { name: string; status: "tersedia" | "tidak-tersedia"; firstDay: number | null; note: string }[];
  results: EventResult[];
  warnings: string[];
  method: string[];
}

async function compute(asset: string): Promise<OnchainStudy> {
  let rows: Row[];
  try {
    rows = await cmFetch(asset, "PriceUSD,FlowInExUSD,FlowOutExUSD,SplyExNtv,AdrActCnt,TxCnt");
  } catch (e) {
    throw new Error(`Coin Metrics Community tidak menyediakan metrik on-chain untuk ${asset.toUpperCase()} (${(e as Error).message})`);
  }
  if (rows.length < 200 || rows.filter((r) => Number.isFinite(num(r.PriceUSD))).length < 200) throw new Error(`Coin Metrics Community tidak punya riwayat harga/on-chain yang cukup untuk ${asset.toUpperCase()} (${rows.length} baris)`);
  const t = rows.map((r) => Date.parse(String(r.time)));
  const price = rows.map((r) => num(r.PriceUSD));
  const fin = rows.map((r) => num(r.FlowInExUSD));
  const fout = rows.map((r) => num(r.FlowOutExUSD));
  const tx = rows.map((r) => num(r.TxCnt));
  const act = rows.map((r) => num(r.AdrActCnt));
  const T = rows.length;
  const datasets: OnchainStudy["datasets"] = [];
  const firstOk = (a: number[]) => {
    const i = a.findIndex((v) => Number.isFinite(v));
    return i < 0 ? null : t[i];
  };
  datasets.push({ name: "Harga referensi (PriceUSD)", status: firstOk(price) ? "tersedia" : "tidak-tersedia", firstDay: firstOk(price), note: "Coin Metrics Community, harian UTC" });
  datasets.push({ name: "Aliran masuk/keluar bursa (FlowIn/FlowOutExUSD)", status: firstOk(fin) && firstOk(fout) ? "tersedia" : "tidak-tersedia", firstDay: firstOk(fin), note: "Agregat bursa terdeteksi Coin Metrics" });
  datasets.push({ name: "Transaksi & alamat aktif (TxCnt, AdrActCnt)", status: firstOk(tx) ? "tersedia" : "tidak-tersedia", firstDay: firstOk(tx), note: "Aktivitas jaringan harian" });

  // konsentrasi whale (opsional)
  let top1: number[] | null = null;
  try {
    const r2 = await cmFetch(asset, "SplyAdrTop1Pct");
    const m = new Map(r2.map((r) => [Date.parse(String(r.time)), num(r.SplyAdrTop1Pct)]));
    const a = t.map((x) => m.get(x) ?? NaN);
    if (a.filter((v) => Number.isFinite(v)).length > 400) top1 = a;
  } catch {
    /* metrik tidak tersedia di tier gratis */
  }
  datasets.push({ name: "Konsentrasi whale: pasokan di top 1% alamat (SplyAdrTop1Pct)", status: top1 ? "tersedia" : "tidak-tersedia", firstDay: top1 ? t[top1.findIndex((v) => Number.isFinite(v))] : null, note: top1 ? "Akumulasi whale = kenaikan 30 hari" : "Tidak tersedia di tier gratis; uji akumulasi whale dilewati" });

  const lr = logReturns(price.map((v) => (Number.isFinite(v) ? v : NaN)).map((v, i, a) => (Number.isFinite(v) ? v : i ? a[i - 1] : 1)));
  // AR mean-adjusted causal (rata-rata 120 hari berakhir 10 hari sebelum t)
  const ar = new Array(T).fill(NaN);
  for (let i = 135; i < T; i++) ar[i] = lr[i] - mean(lr.slice(i - 130, i - 9));
  const valid: number[] = [];
  for (let i = 140; i + GAP < T; i++) if (Number.isFinite(ar[i])) valid.push(i);

  const gross = fin.map((v, i) => (Number.isFinite(v) && Number.isFinite(fout[i]) ? v + fout[i] : NaN));
  const net = fin.map((v, i) => (Number.isFinite(v) && Number.isFinite(fout[i]) ? v - fout[i] : NaN));
  const scale = rollingMean(gross.map((v) => (Number.isFinite(v) ? v : 0)), 30);
  const netNorm = net.map((v, i) => (Number.isFinite(v) && scale[i] > 0 ? v / scale[i] : NaN));
  const netZ = rollingZ(netNorm.map((v) => (Number.isFinite(v) ? v : 0)), 90);
  // deteksi abnormal robust (median/MAD) untuk transaksi
  const robust = (x: number[], w: number) =>
    x.map((v, i) => {
      if (i < w || !Number.isFinite(v)) return NaN;
      const win = sortedCopy(x.slice(i - w, i).filter((a) => Number.isFinite(a)));
      const med = quantile(win, 0.5);
      const mad = quantile(sortedCopy(win.map((a) => Math.abs(a - med))), 0.5) * 1.4826;
      return mad > 0 ? (v - med) / mad : NaN;
    });
  const txR = robust(tx.map((v) => Math.log(Math.max(v, 1))), 90);
  const actR = robust(act.map((v) => Math.log(Math.max(v, 1))), 90);
  const top1d = top1 ? top1.map((v, i) => (i >= 30 && Number.isFinite(v) && Number.isFinite(top1![i - 30]) ? v - top1![i - 30] : NaN)) : null;
  const top1z = top1d ? rollingZ(top1d.map((v) => (Number.isFinite(v) ? v : 0)), 365) : null;

  const defs: { id: string; name: string; def: string; pick: (i: number) => boolean }[] = [];
  if (datasets[1].status === "tersedia") {
    defs.push({ id: "netflow_in", name: "Inflow bursa sangat besar (netflow +)", def: "z(netflow ternormalisasi, 90h) ≥ 2 → koin pindah ke bursa", pick: (i) => netZ[i] >= 2 });
    defs.push({ id: "netflow_out", name: "Outflow bursa sangat besar (netflow −)", def: "z(netflow ternormalisasi, 90h) ≤ −2 → koin keluar dari bursa", pick: (i) => netZ[i] <= -2 });
  }
  if (datasets[2].status === "tersedia") {
    defs.push({ id: "tx_abn", name: "Lonjakan transaksi abnormal", def: "z-robust (median/MAD, 90h) log TxCnt ≥ 3,5", pick: (i) => txR[i] >= 3.5 });
    defs.push({ id: "act_abn", name: "Lonjakan alamat aktif abnormal", def: "z-robust (median/MAD, 90h) log AdrActCnt ≥ 3,5", pick: (i) => actR[i] >= 3.5 });
  }
  if (top1z) {
    defs.push({ id: "whale_acc", name: "Akumulasi whale (top 1% menambah pasokan)", def: "Δ30h pangsa top-1% dengan z(365h) ≥ 2", pick: (i) => top1z[i] >= 2 });
    defs.push({ id: "whale_dist", name: "Distribusi whale (top 1% mengurangi pasokan)", def: "Δ30h pangsa top-1% dengan z(365h) ≤ −2", pick: (i) => top1z[i] <= -2 });
  }
  const nTests = Math.max(1, defs.length * HORIZONS.length);
  const results: EventResult[] = defs.map((d) => {
    const days = thin(valid.filter((i) => d.pick(i)), GAP);
    const stats: HorizonStat[] = evaluateEvents(ar, days, valid, nTests);
    return { id: d.id, name: d.name, definition: d.def, events: days.length, stats };
  });
  return {
    asset: asset.toUpperCase(),
    at: Date.now(),
    from: t[0],
    to: t[T - 1],
    days: T,
    datasets,
    results,
    warnings: [
      `Menguji ${nTests} kombinasi kejadian×horizon: p-value dikoreksi Bonferroni (pAdj); signifikan hanya bila n ≥ 30 dan pAdj < 0,05.`,
      "Data harian Coin Metrics tertinggal 1–2 hari dari waktu nyata dan dapat direvisi; ini bukan sinyal real-time.",
      "Netflow bursa agregat dari pelabelan Coin Metrics; cakupan bursa dapat berubah sepanjang sejarah.",
    ],
    method: ["AR_t = r_t − rata-rata return 120 hari berakhir 10 hari sebelum t (causal); CAR(1,h) = Σ AR_{t+1..t+h}.", "Netflow ternormalisasi = (FlowIn − FlowOut) / rata-rata 30 hari (FlowIn+FlowOut); z-score rolling 90 hari.", "p-placebo 2000×, bootstrap 1000×, Bonferroni."],
  };
}

export async function onchainStudy(assetIn: string): Promise<OnchainStudy> {
  const asset = assetIn.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!asset) throw new Error("Aset tidak valid");
  const r = await cached(`qonchain:${asset}`, 3 * 3_600_000, () => compute(asset));
  return { ...r.value, at: r.at, stale: r.stale };
}

/** Probe ringan: apakah Coin Metrics Community punya aliran bursa untuk aset ini? Tidak pernah melempar error. */
export async function onchainProbe(coin: string): Promise<{ ok: boolean; flows: boolean; days: number; reason: string }> {
  const asset = coin.toLowerCase().replace(/[^a-z0-9]/g, "");
  const r = await cached(`qprobe:${asset}`, 6 * 3_600_000, async () => {
    try {
      const start = new Date(Date.now() - 150 * 86_400_000).toISOString().slice(0, 10);
      const res = await fetch(`${CM}?assets=${asset}&frequency=1d&page_size=200&start_time=${start}&metrics=PriceUSD,FlowInExUSD,FlowOutExUSD`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!res.ok) return { ok: false, flows: false, days: 0, reason: `Coin Metrics tidak mendukung ${asset.toUpperCase()} (HTTP ${res.status})` };
      const rows = ((await res.json()) as { data: Row[] }).data ?? [];
      const flows = rows.filter((x) => Number.isFinite(num(x.FlowInExUSD)) && Number.isFinite(num(x.FlowOutExUSD))).length;
      return { ok: rows.length > 30, flows: flows > 30, days: rows.length, reason: flows > 30 ? "" : rows.length > 30 ? "Harga ada tetapi aliran bursa tidak tersedia untuk aset ini" : `Tidak ada data Coin Metrics untuk ${asset.toUpperCase()}` };
    } catch (e) {
      return { ok: false, flows: false, days: 0, reason: `Coin Metrics gagal dihubungi: ${String((e as Error).message).slice(0, 60)}` };
    }
  });
  return r.value;
}
