import { fetchCandles, type Bar } from "./analysis";
import { getJson } from "./cache";
import { NAMES, stats, walkForward, type QBar } from "../lib/quant";

const FAPI = "https://fapi.binance.com";
const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;

async function history(coin: string): Promise<{ bars: Bar[]; source: string }> {
  try {
    let rows: unknown[][] = [], end = "";
    for (let p = 0; p < 2; p++) {
      const page = await getJson<unknown[][]>(`${FAPI}/fapi/v1/klines?symbol=${coin}USDT&interval=4h&limit=1500${end}`);
      if (!page.length) break;
      rows = [...page, ...rows]; end = `&endTime=${Number(page[0][0]) - 1}`;
    }
    if (rows.length >= 800) return { source: "Binance Futures", bars: rows.map((r) => ({ t: Number(r[0]) / 1000, o: +(r[1] as string), h: +(r[2] as string), l: +(r[3] as string), c: +(r[4] as string), v: +(r[7] as string), tb: +(r[10] as string) })) };
  } catch { /* cadangan di bawah */ }
  return fetchCandles(coin, "4h", 1000);
}

export async function quantReport(input: string) {
  const coin = input.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/USDT$/, "");
  if (!coin) throw new Error("Koin tidak valid");
  const [set, btc, fund, oi] = await Promise.all([
    history(coin),
    history("BTC"),
    getJson<{ fundingTime: number; fundingRate: string }[]>(`${FAPI}/fapi/v1/fundingRate?symbol=${coin}USDT&limit=1000`).catch(() => []),
    getJson<{ sumOpenInterest: string }[]>(`${FAPI}/futures/data/openInterestHist?symbol=${coin}USDT&period=4h&limit=43`).catch(() => []),
  ]);
  const closed = set.bars.slice(0, -1);
  if (closed.length < 800) throw new Error("Riwayat terlalu pendek untuk validasi (minimal 800 candle 4h)");
  let j = 0, last = 0;
  const bars: QBar[] = closed.map((b) => {
    let paid = 0;
    while (j < fund.length && fund[j].fundingTime / 1000 < b.t + 14400) { last = Number(fund[j].fundingRate); if (fund[j].fundingTime / 1000 >= b.t) paid += last; j++; }
    return { ...b, fund: last, fundPaid: paid };
  });

  const m = walkForward(bars);
  const years = (bars.length - 360) / (6 * 365);
  const all = stats(m.trades, years);
  const side = m.score >= 1 ? 1 : m.score <= -1 ? -1 : 0;
  const same = stats(m.trades.filter((t) => t.side === side), years);
  const proven = !!same && same.n >= 30 && same.expectancyCI[0] > 0;
  const decision = side && proven ? (side === 1 ? "LONG" : "SHORT") : "WAIT";

  const n = bars.length - 1, price = set.bars[set.bars.length - 1].c, back = 42;
  const chg = price / bars[n - back].c - 1;
  const oiChg = oi.length > 1 ? Number(oi[oi.length - 1].sumOpenInterest) / Number(oi[0].sumOpenInterest) - 1 : null;
  const cvd = bars.slice(-back).every((b) => b.tb !== null) ? bars.slice(-back).reduce((s, b) => s + 2 * (b.tb as number) - b.v, 0) : null;
  const btcMap = new Map(btc.bars.map((b) => [b.t, b.c]));
  const pairs: [number, number][] = [];
  for (let i = n - 180; i <= n; i++) { const a = btcMap.get(bars[i - 1].t), b = btcMap.get(bars[i].t); if (a && b) pairs.push([bars[i].c / bars[i - 1].c - 1, b / a - 1]); }
  const mx = pairs.reduce((s, p) => s + p[1], 0) / pairs.length, my = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
  const beta = pairs.reduce((s, p) => s + (p[1] - mx) * (p[0] - my), 0) / (pairs.reduce((s, p) => s + (p[1] - mx) ** 2, 0) || 1);
  const btcThen = btcMap.get(bars[n - back].t), btcNow = btc.bars[btc.bars.length - 1].c;
  const rs = btcThen ? chg - (btcNow / btcThen - 1) : null;

  const positioning = oiChg === null ? "Data OI tidak tersedia." :
    `7 hari: harga ${pct(chg)}, OI ${pct(oiChg)}. ` + (chg > 0 ? (oiChg > 0 ? "Konsisten dengan posisi baru yang mengikuti kenaikan." : "Konsisten dengan short covering: harga naik sementara posisi ditutup.") : oiChg > 0 ? "Konsisten dengan posisi baru yang mengikuti penurunan." : "Konsisten dengan penutupan long / deleveraging.") + " Ini inferensi dari agregat, bukan bukti siapa pelakunya.";
  const flow = cvd === null ? "CVD tidak tersedia dari sumber ini." : Math.sign(cvd) !== Math.sign(chg) ? `Divergensi: harga ${pct(chg)} tetapi delta taker kumulatif ${cvd > 0 ? "positif (penjualan diserap)" : "negatif (kenaikan tidak didukung pembeli agresif)"}.` : `Delta taker searah dengan harga (${pct(chg)}).`;

  const factors = NAMES.map((name, f) => ({ name, z: m.z[f], weight: m.w[f], contribution: m.z[f] * m.w[f] })).sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution));
  const show = (s: number) => factors.filter((x) => Math.sign(x.contribution) === s).map((x) => `${x.name} (z ${x.z.toFixed(2)}, bobot ${x.weight.toFixed(2)})`).join("; ") || "Tidak ada.";
  const regimes = [...new Set(m.trades.map((t) => t.regime))].map((r) => { const t = m.trades.filter((x) => x.regime === r); return `${r}: n=${t.length}, ekspektansi ${(t.reduce((s, x) => s + x.r, 0) / t.length).toFixed(2)}R`; });
  const risk = 1.5 * m.atr, dir = decision === "LONG" ? 1 : -1;
  const levels = decision === "WAIT" ? null : { entry: price, sl: price - dir * risk, tp: [1, 2, 3].map((x) => price + dir * risk * x), sizePctEquityAtRisk1: (0.01 / (risk / price)) * 100 };
  const why = !side ? `skor komposit ${m.score.toFixed(2)} belum melewati ambang ±1` : !proven ? "sinyal ada, tetapi ekspektansi out-of-sample arah ini belum terbukti positif (n<30 atau batas bawah CI ≤ 0)" : "skor melewati ambang dan ekspektansi historis positif";

  const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
  const regimeRows = [...new Set(m.trades.map((t) => t.regime))].map((r) => {
    const t = m.trades.filter((x) => x.regime === r);
    return { regime: r, n: t.length, winRate: t.filter((x) => x.r > 0).length / t.length, expectancyR: mean(t.map((x) => x.r)) };
  }).sort((a, b) => b.n - a.n);
  const shown = same ? m.trades.filter((t) => t.side === side) : m.trades;
  const series = shown.slice(-400).map((t) => ({ t: t.t, r: t.r, side: t.side }));
  const ctx = { chg, oiChg, cvd, beta, rs, funding: last, fundingApr: last * 3 * 365 };

  return {
    coin, at: Date.now(), source: set.source, decision, price, score: m.score, levels, factors, stats: all, sameSide: same,
    threshold: 1, regime: m.regime, regimeRows, series, seriesLabel: same ? (side === 1 ? "trade LONG" : "trade SHORT") : "semua trade", ctx,
    window: { from: bars[360].t, to: bars[n].t, years },
    probability: same && same.n >= 30 ? same.winRate : null,
    dataReliability: [set.source === "Binance Futures", fund.length > 0, oiChg !== null, cvd !== null].filter(Boolean).length / 4,
    sections: [
      ["Kesimpulan", `${decision}: ${why}.`],
      ["Regime", m.regime],
      ["Positioning derivatif", `${positioning} Funding terakhir ${pct(last, 4)}.`],
      ["Order flow", flow],
      ["Relatif terhadap BTC", `Beta ${beta.toFixed(2)}${rs === null ? "" : `, kekuatan relatif 7 hari ${pct(rs)}`}.`],
      ["Faktor bullish", show(1)],
      ["Faktor bearish", show(-1)],
      ["Kinerja per regime", regimes.join(" | ") || "Belum ada trade."],
      ["Invalidasi", levels ? `Harga menyentuh SL ${levels.sl.toPrecision(6)} atau 48 jam berlalu tanpa target.` : "Tidak ada posisi."],
      ["Belum tercakup", "Whale, wallet, on-chain, likuidasi, order book, makro. Tidak ikut memengaruhi kesimpulan."],
    ] as [string, string][],
  };
}
