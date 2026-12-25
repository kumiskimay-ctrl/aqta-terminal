/**
 * Memuat lapisan data NYATA untuk satu koin dan menjalankan studi intelijen terhubung (lihat connect.ts).
 * Setiap lapisan membawa sumber, jumlah hari, dan rentang tanggal. Lapisan yang tidak tersedia dicatat apa adanya.
 */
import { cached } from "../cache";
import { connectedStudy, type ConnectStudy, type Layer, type Target } from "./connect";
import { dailyFunding, fundingHistory, futuresHistory, openInterestLong, premiumHistory, spotHistory } from "./data";
import { cmFetch, num } from "./onchain";
import { mean } from "./math";

export interface ConnectedReport {
  coin: string;
  at: number;
  stale?: boolean;
  days: number;
  span: { from: number; to: number };
  study: ConnectStudy;
  targets: { id: string; label: string }[];
  unavailable: { id: string; reason: string }[];
  summary: { confirmed: number; tests: number; level: "ada-hubungan" | "tidak-terbukti" | "data-kurang"; lines: string[] };
}

const DAY = 86_400_000;

async function build(coin: string): Promise<Omit<ConnectedReport, "at" | "stale">> {
  const unavailable: { id: string; reason: string }[] = [];
  const spot = await spotHistory(coin, "1d");
  const t = spot.t;
  const idx = new Map(t.map((x, i) => [x, i]));
  const place = (days: number[], vals: number[]) => {
    const out: (number | null)[] = new Array(t.length).fill(null);
    days.forEach((d, k) => {
      const i = idx.get(d);
      if (i !== undefined && Number.isFinite(vals[k])) out[i] = vals[k];
    });
    return out;
  };
  const layers: Layer[] = [];
  const px = spot.c;
  const ret: (number | null)[] = px.map((v, i) => (i ? Math.log(v / px[i - 1]) : null));

  layers.push({ id: "vol", label: "Volume spot (log)", layer: "likuiditas", x: spot.qv.map((v) => (v > 0 ? Math.log(v) : null)), source: spot.prov.source });

  try {
    const fut = await futuresHistory(coin, "1d");
    const fx = new Map(fut.t.map((d, i) => [d, i]));
    layers.push({ id: "futspot", label: "Rasio volume futures/spot (log)", layer: "likuiditas", x: t.map((d, i) => { const j = fx.get(d); return j !== undefined && fut.qv[j] > 0 && spot.qv[i] > 0 ? Math.log(fut.qv[j] / spot.qv[i]) : null; }), source: fut.prov.source });
    if (fut.tqv) {
      const tq = fut.tqv;
      layers.push({ id: "taker", label: "Ketidakseimbangan taker futures", layer: "order flow", x: t.map((d) => { const j = fx.get(d); return j !== undefined && fut.qv[j] > 0 ? (2 * tq[j] - fut.qv[j]) / fut.qv[j] : null; }), source: fut.prov.source });
    }
    try {
      const f = await fundingHistory(`${coin}USDT`);
      const df = dailyFunding(f.points, t);
      const first = f.points[0]?.t ?? Infinity;
      layers.push({ id: "funding", label: "Funding harian perpetual", layer: "derivatif", x: t.map((d, i) => (d + DAY > first ? df[i] : null)), source: f.prov.source });
    } catch (e) {
      unavailable.push({ id: "funding", reason: String((e as Error).message).slice(0, 100) });
    }
    try {
      const pr = await premiumHistory(coin, "1d");
      const m = new Map(pr.t.map((d, i) => [d, pr.c[i]]));
      layers.push({ id: "premium", label: "Premium perpetual terhadap indeks (basis)", layer: "derivatif", x: t.map((d) => m.get(d) ?? null), source: pr.prov.source });
    } catch (e) {
      unavailable.push({ id: "premium", reason: String((e as Error).message).slice(0, 100) });
    }
    try {
      const closeByDay = new Map(fut.t.map((d, i) => [d, fut.c[i]]));
      const oi = await openInterestLong(coin, closeByDay);
      if (oi.series) {
        const lv = oi.series.oiUsd.map((v, k) => (k && v > 0 && oi.series!.oiUsd[k - 1] > 0 ? Math.log(v / oi.series!.oiUsd[k - 1]) : NaN));
        layers.push({ id: "doi", label: "Perubahan open interest harian (log)", layer: "derivatif", x: place(oi.series.t, lv), source: oi.series.source });
      } else unavailable.push({ id: "doi", reason: oi.reason });
    } catch (e) {
      unavailable.push({ id: "doi", reason: String((e as Error).message).slice(0, 100) });
    }
  } catch (e) {
    unavailable.push({ id: "futures", reason: `Futures ${coin} tidak tersedia: ${String((e as Error).message).slice(0, 80)}` });
  }

  // on-chain (Coin Metrics Community; hanya aset yang didukung)
  try {
    const a = coin.toLowerCase();
    const rows = await cmFetch(a, "FlowInExUSD,FlowOutExUSD,TxCnt,AdrActCnt");
    const days = rows.map((r) => Date.parse(String(r.time)));
    const fin = rows.map((r) => num(r.FlowInExUSD));
    const fout = rows.map((r) => num(r.FlowOutExUSD));
    const gross = fin.map((v, i) => (Number.isFinite(v) && Number.isFinite(fout[i]) ? v + fout[i] : NaN));
    const net = fin.map((v, i) => (Number.isFinite(v) && Number.isFinite(fout[i]) ? v - fout[i] : NaN));
    const sc = gross.map((_, i) => (i >= 30 ? mean(gross.slice(i - 30, i).filter((v) => Number.isFinite(v))) : NaN));
    const netN = net.map((v, i) => (Number.isFinite(v) && sc[i] > 0 ? v / sc[i] : NaN));
    if (netN.filter((v) => Number.isFinite(v)).length > 400) layers.push({ id: "netflow", label: "Netflow bursa ternormalisasi (+ = koin masuk bursa)", layer: "on-chain", x: place(days, netN), source: "Coin Metrics Community (FlowIn/FlowOutExUSD)" });
    else unavailable.push({ id: "netflow", reason: "Aliran bursa tidak tersedia di tier gratis untuk aset ini" });
    const tx = rows.map((r) => num(r.TxCnt));
    if (tx.filter((v) => Number.isFinite(v)).length > 400) layers.push({ id: "tx", label: "Jumlah transaksi on-chain (log)", layer: "on-chain", x: place(days, tx.map((v) => (v > 0 ? Math.log(v) : NaN))), source: "Coin Metrics Community (TxCnt)" });
  } catch (e) {
    unavailable.push({ id: "onchain", reason: `Coin Metrics Community: ${String((e as Error).message).slice(0, 80)}` });
  }

  const targets: Target[] = [{ id: "px", label: "Return harga spot", y: ret }];
  const fl = layers.find((l) => l.id === "funding");
  if (fl) targets.push({ id: "dfund", label: "Perubahan funding (lapisan berikutnya dalam rantai)", y: fl.x.map((v, i) => (v != null && fl.x[i - 1] != null ? v - (fl.x[i - 1] as number) : null)), exclude: ["funding", "premium"] });
  const doi = layers.find((l) => l.id === "doi");
  if (doi) targets.push({ id: "oi", label: "Perubahan open interest (posisi derivatif)", y: doi.x, exclude: ["doi"] });

  const study = connectedStudy(t, targets, layers);
  const confirmed = study.links.filter((l) => l.status === "terkonfirmasi");
  const lines: string[] = [];
  let level: ConnectedReport["summary"]["level"] = "tidak-terbukti";
  if (t.length < 600 || !layers.length) level = "data-kurang";
  if (confirmed.length) {
    level = "ada-hubungan";
    for (const l of confirmed.sort((a, b) => Math.abs(b.hold?.ic ?? 0) - Math.abs(a.hold?.ic ?? 0)).slice(0, 5))
      lines.push(`${l.label} → ${targets.find((x) => x.id === l.target)?.label}: lag ${l.lag}h, horizon ${l.h}h, IC konfirmasi ${(l.hold?.ic ?? 0).toFixed(3)} (p=${(l.hold?.p ?? 1).toFixed(3)}).`);
  } else lines.push("Tidak ada hubungan yang lolos dua tahap (penemuan lalu konfirmasi sekali) setelah koreksi banyak uji. Itu berarti tidak terbukti, bukan berarti pasti tidak ada.");
  return { coin, days: t.length, span: { from: t[0], to: t[t.length - 1] }, study, targets: targets.map((x) => ({ id: x.id, label: x.label })), unavailable, summary: { confirmed: confirmed.length, tests: study.tests, level, lines } };
}

export async function connectedIntel(coinIn: string): Promise<ConnectedReport> {
  const coin = coinIn.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  if (!coin) throw new Error("Koin tidak valid");
  const r = await cached(`qconnected:v1:${coin}`, 12 * 3_600_000, () => build(coin));
  return { ...r.value, at: r.at, stale: r.stale };
}
