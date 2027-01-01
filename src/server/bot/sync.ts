/** Samakan buku bot dengan bursa: order tertunda, stop yang sudah jalan, dan saldo. */
import type { Config } from "./config";
import { applyFill, markAll, protectNew, type Fill, type State } from "./portfolio";
import { floorStep, Rejected, type TokoBroker } from "./tokocrypto";

export async function syncLive(s: State, broker: TokoBroker, save: () => void, log: (f: Fill) => void, t: number, cfg: Config): Promise<void> {
  const add = (coin: string, side: "buy" | "sell", qty: number, quote: number, reason: string) => {
    log(applyFill(s, { t, coin, side, qty, price: quote / qty, fee: quote * broker.feeRate, reason }));
  };
  if (s.pending) {
    const { clientId, order, at } = s.pending;
    const o = await broker.client.order(clientId).catch(() => null);
    if (o && [2, 3, 5, 6].includes(o.status)) {
      s.pending = null;
      if (o.qty > 0) add(order.coin, order.side, o.qty, o.quote, `${order.reason} (dipulihkan)`);
      if (o.qty > 0 && order.opens && order.atr && s.positions[order.coin]) protectNew(s.positions[order.coin], order.atr, cfg);
      save();
    } else {
      if (t - at > 5 * 60_000) s.killed = "status order tidak jelas, periksa bursa";
      save();
      return;
    }
  }
  const filling = new Set<string>(); // stop yang sedang terisi sebagian: saldonya memang sedang berubah
  for (const [coin, p] of Object.entries(s.positions)) {
    if (!p.stopOrder) continue;
    // bursa menjawab "tidak ada": catatan stop dibuang, dipasang ulang di bawah
    const o = await broker.client.order(p.stopOrder.clientId).catch((e) => (e instanceof Rejected && e.status === 200 ? { status: 3, qty: 0, quote: 0 } : null));
    if (o && o.status === 1) filling.add(coin);
    if (!o || ![2, 3, 5, 6].includes(o.status)) continue;
    delete p.stopOrder;
    if (o.qty > 0) add(coin, "sell", o.qty, o.quote, "stop di bursa");
    save();
  }
  const { bal } = await broker.client.account();
  for (const [coin, p] of Object.entries(s.positions)) {
    const have = bal[coin]?.total ?? 0, r = broker.rules[coin];
    if (have >= p.qty || filling.has(coin)) continue;
    // selisih kecil = potongan biaya dalam bentuk koin; selisih besar = ada yang di luar kendali bot
    if (have >= p.qty * 0.99) p.qty = floorStep(have, r?.stepSize ?? 0) || have;
    else s.killed = `saldo ${coin} tidak cocok dengan catatan, periksa bursa`;
  }
  markAll(s);
  save();
  // posisi tanpa stop di bursa (baru dipulihkan, atau pemasangan sebelumnya gagal) dipasangi lagi
  if (!s.killed) for (const [coin, p] of Object.entries(s.positions)) if (!p.stopOrder) await broker.protect(s, coin, save);
}
