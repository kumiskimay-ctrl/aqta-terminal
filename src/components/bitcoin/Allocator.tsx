"use client";

import { useMemo, useState } from "react";
import type { BtcHistory } from "@/app/api/bitcoin/route";
import { Notice, Panel, useApi } from "@/components/ui";
import { price as fmt, usd } from "@/lib/format";
import { useLocal } from "@/lib/useLocal";
import { backtest, features, plan, type Day } from "@/lib/btcPlan";

const FIELDS = [["capital", "Total modal (USDT)"], ["inBtc", "Sudah di BTC (%)"], ["avg", "Average buy price"], ["btc", "Total BTC dimiliki"], ["monthly", "Tambahan per bulan"], ["max", "Maks. alokasi BTC (%)"]] as const;
const START = { capital: "10000", inBtc: "0", avg: "0", btc: "0", monthly: "0", max: "80" };
const pc = (v: number) => `${(v * 100).toFixed(1)}%`;
const PERIODS: [string, string, number, number][] = [["all", "2017 sampai kini", 2017, 2100], ["a", "2017–2021", 2017, 2022], ["b", "2022 sampai kini", 2022, 2100]];

export function Allocator({ hist }: { hist: BtcHistory | null }) {
  const [form, setForm] = useLocal("aqta:btc-alloc:v1", START);
  const live = useApi<{ at: number; source: string; prices: { BTC: number | null } }>("/api/analyst/prices?coins=BTC", 30_000);
  const [period, setPeriod] = useState("all");
  const [test, setTest] = useState(false);

  const base = useMemo(() => {
    if (!hist) return null;
    const days: Day[] = [];
    hist.t.forEach((t, i) => { const p = hist.price[i]; if (p != null) days.push({ t, p, mvrv: hist.mvrv[i] }); });
    return { days, feats: features(days) };
  }, [hist]);

  const now = live.data?.prices.BTC ?? null;
  const calc = useMemo(() => {
    if (!base || !now) return null;
    const last = base.days[base.days.length - 1];
    const days = [...base.days.slice(0, -1), { ...last, p: now }];
    const feats = features(days);
    const i = days.length - 1;
    const pl = plan(days, feats, i, now);
    return pl ? { f: feats[i]!, pl, asOf: last.t } : null;
  }, [base, now]);

  const results = useMemo(() => {
    if (!test || !base) return [];
    const [, , a, b] = PERIODS.find((x) => x[0] === period)!;
    return backtest(base.days, base.feats, Date.UTC(a, 0, 1) / 1000, Date.UTC(b, 0, 1) / 1000);
  }, [test, base, period]);

  const n = (k: keyof typeof START) => Math.max(0, Number(form[k]) || 0);
  const inBtc = Math.min(100, n("inBtc"));
  const cash = n("capital") * (1 - inBtc / 100);
  const btc = n("btc") || (n("avg") ? (n("capital") * inBtc) / 100 / n("avg") : 0);
  const btcValue = btc * (now ?? 0);
  const total = btcValue + cash;
  const room = Math.max(0, (total * Math.min(100, n("max"))) / 100 - btcValue);
  const usable = Math.min(cash, room);

  let body = <p className="px-4 py-3 text-sm text-fg-dim">Memuat harga live dan data historis…</p>;
  if (calc && now) {
    const { f, pl } = calc;
    const buyNow = usable * pl.now;
    const rows = pl.layers.map((l) => ({ ...l, usd: (usable - buyNow) * pl.inLayers * l.weight }));
    const planned = rows.reduce((s, r) => s + r.usd, 0);
    const reserve = cash - buyNow - planned;
    const flow = hist!.flowIn.slice(-30).reduce<number>((s, v, i) => s + (v ?? 0) - (hist!.flowOut.slice(-30)[i] ?? 0), 0);
    const nupl = [...hist!.nupl].reverse().find((v) => v != null);
    const share = (v: number) => (cash ? pc(v / cash) : "0%");
    const verdict = room <= 0 ? "Tahan. Alokasi BTC sudah mencapai batas maksimum Anda." : f.cheap > 0.6 ? "Ya, valuasi relatif murah." : f.cheap > 0.35 ? "Cicil bertahap, valuasi menengah." : "Belum ideal untuk beli besar, valuasi relatif mahal.";
    const stats: [string, string][] = [
      ["Regime", f.regime], ["Skor murah", pc(f.cheap)], ["Drawdown dari ATH", pc(f.dd)], ["SMA / EMA 200", `$${fmt(f.sma)} / $${fmt(f.ema)}`],
      ["RSI 14", f.rsi.toFixed(0)], ["Volatilitas 30h", pc(f.vol)], ["Z-score 200h", f.z.toFixed(2)], ["Persentil Mayer 4th", pc(f.mayerPct)],
      ["Persentil MVRV 4th", f.mvrvPct == null ? "tidak tersedia" : pc(f.mvrvPct)], ["NUPL", nupl == null ? "tidak tersedia" : nupl.toFixed(2)],
      ["Netflow exchange 30h", `${flow > 0 ? "masuk" : "keluar"} ${usd(Math.abs(flow))}`], ["P/L posisi Anda", n("avg") ? pc(now / n("avg") - 1) : "–"],
    ];
    body = (
      <div className="flex flex-col gap-4 px-4 pb-4 text-sm">
        <div className="rounded-xl border border-tick/40 bg-raised px-4 py-3">
          <p className="text-lg font-semibold">{verdict}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Beli sekarang <b className="font-mono text-up">{usd(buyNow)}</b> di sekitar ${fmt(now)} ({share(buyNow)} dari cash).</li>
            <li>Pasang 4 limit order di tabel bawah, total <b className="font-mono">{usd(planned)}</b>.</li>
            <li>Simpan <b className="font-mono">{usd(reserve)}</b>. Jangan dipakai di luar rencana.</li>
            <li>Konsul lagi 30 hari lagi, atau lebih cepat jika harga di atas ${fmt(now * (1 + f.vol * Math.sqrt(30 / 365)))} atau di bawah ${fmt(rows[3].price)}.</li>
          </ol>
          <p className="mt-2 text-xs text-fg-dim">Porsi beli sekarang: DCA dasar {pc(pl.base)} + valuasi {pc(pl.value)} + bonus koreksi {pc(pl.dip)} dari cash yang boleh dipakai.</p>
          {n("monthly") > 0 && <p className="text-xs text-fg-dim">Saat setoran {usd(n("monthly"))} masuk, ubah total modal dan persentase BTC lalu konsul lagi.</p>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-right font-mono">
            <thead className="text-xs text-fg-faint"><tr><th className="text-left">Layer</th><th>Dari cash</th><th>Harga limit</th><th>Nominal</th><th>Estimasi BTC</th><th>Turun</th><th>Peluang historis*</th></tr></thead>
            <tbody>
              {rows.map((r, k) => (
                <tr key={k} className="border-t border-line/70"><td className="py-1.5 text-left">Layer {k + 1}</td><td>{share(r.usd)}</td><td>${fmt(r.price)}</td><td>{usd(r.usd)}</td><td>{(r.usd / r.price).toFixed(6)}</td><td>{pc(r.drop)}</td><td>~{pc(r.fill)}</td></tr>
              ))}
              <tr className="border-t border-line"><td className="py-1.5 text-left">Cash reserve</td><td>{share(reserve)}</td><td>–</td><td>{usd(reserve)}</td><td colSpan={3} /></tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-fg-faint">*Peluang: seberapa sering penurunan sedalam itu (disesuaikan volatilitas) terjadi dalam 90 hari. Porsi beli = 4% + (55% × skor murah², disesuaikan volatilitas) + 15% bila harga 20% di bawah puncak 90 hari. Bobot layer k = 1 + k × (1,2 − skor murah).</p>
        <details>
          <summary className="cursor-pointer font-semibold">Alasan di balik rekomendasi</summary>
        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 md:grid-cols-4">
          {stats.map(([k, v]) => <div key={k}><dt className="text-xs text-fg-faint">{k}</dt><dd className="font-mono">{v}</dd></div>)}
        </dl>
        </details>
        <div className="max-w-[80ch] text-fg-dim">
          <p><b className="text-fg">Jika harga naik tanpa menyentuh entry:</b> jangan kejar. Setelah 30 hari, atau jika naik lebih dari {pc(f.vol * Math.sqrt(30 / 365))} (1σ bulanan), batalkan order dan hitung ulang.</p>
          <p><b className="text-fg">Jika koreksi besar:</b> biarkan layer terisi. Di bawah ${fmt(rows[3].price)}, jeda, hitung ulang, lalu pakai reserve bertahap.</p>
          <p><b className="text-fg">Batalkan rencana</b> jika batas alokasi tercapai, dana dibutuhkan untuk hal lain, atau persentil MVRV di atas 90%.</p>
        </div>
        <p className="text-xs text-fg-faint">Harga: {live.data!.source}, {new Date(live.data!.at).toLocaleString("id-ID")}. Historis dan on-chain: Coin Metrics Community, data sampai {new Date(calc.asOf * 1000).toLocaleDateString("id-ID")}. SOPR, data whale dan makro belum masuk perhitungan.</p>
      </div>
    );
  }

  return (
    <Panel title="Alokasi dan layered buying" meta="Konsultan akumulasi BTC spot">
      <div className="grid grid-cols-2 gap-3 px-4 py-3 md:grid-cols-6">
        {FIELDS.map(([k, label]) => (
          <label key={k} className="text-xs text-fg-dim">{label}
            <input inputMode="decimal" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className="mt-1 w-full rounded-lg border border-line bg-canvas px-2 py-1.5 font-mono text-sm text-fg" />
          </label>
        ))}
      </div>
      <p className="px-4 pb-3 text-sm text-fg-dim">Cash {usd(cash)} ({pc(1 - inBtc / 100)}), BTC {btc.toFixed(6)} senilai {usd(btcValue)}, ruang beli {usd(room)}.</p>
      {live.error && <Notice>{live.error}</Notice>}
      {body}
      <div className="border-t border-line/70 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setTest(true)} className="rounded-lg bg-tick px-3 py-1.5 font-semibold text-canvas">Uji metode ini sejak 2017</button>
          <select aria-label="Periode backtest" value={period} onChange={(e) => setPeriod(e.target.value)} className="rounded-lg border border-line bg-panel px-2 py-1.5">
            {PERIODS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        {results.length > 0 && (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-right font-mono">
              <thead className="text-xs text-fg-faint"><tr><th className="text-left">Strategi</th><th>BTC</th><th>Harga rata-rata</th><th>Modal terpakai</th><th>Sisa cash</th><th>Nilai akhir</th><th>XIRR</th><th>CAGR</th><th>Max DD</th></tr></thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.name} className="border-t border-line/70"><td className="py-1.5 text-left">{r.name}</td><td>{r.btc.toFixed(4)}</td><td>${fmt(r.avg)}</td><td>{usd(r.used)}</td><td>{usd(r.cash)}</td><td>{usd(r.value)}</td><td>{pc(r.xirr)}</td><td>{pc(r.cagr)}</td><td>{pc(r.mdd)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-fg-faint">Setoran $1.000 per bulan, biaya 0,1%, terisi pada harga penutupan harian. Sinyal hanya memakai data masa lalu, tetapi aturannya disusun sekarang, jadi ini bukan out-of-sample murni. Buy &amp; Hold menyetor seluruh modal di awal. CAGR dihitung atas total setoran.</p>
      </div>
    </Panel>
  );
}
