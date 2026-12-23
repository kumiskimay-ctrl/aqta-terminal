"use client";

import { useMemo, useState } from "react";
import type { BtcHistory } from "@/app/api/bitcoin/route";
import { Notice, Panel, useApi } from "@/components/ui";
import { price as fmt, usd } from "@/lib/format";
import { useLocal } from "@/lib/useLocal";
import { backtest, features, plan, type Day } from "@/lib/btcPlan";

const FIELDS = [["capital", "Total modal", "USDT"], ["inBtc", "Sudah di BTC", "%"], ["avg", "Harga beli rata-rata", "USDT"], ["btc", "BTC dimiliki (0 = otomatis)", "BTC"], ["monthly", "Tambahan per bulan", "USDT"], ["max", "Batas alokasi BTC", "%"]] as const;
const START = { capital: "10000", inBtc: "0", avg: "0", btc: "0", monthly: "0", max: "80" };

/** Terima "90%", "$10,000" atau "77.000". Kolom BTC selalu membaca titik sebagai desimal. */
export function parseInput(v: string, decimalOnly = false) {
  const x = v.replace(/[^0-9.,]/g, "");
  const grouped = !decimalOnly && /^[1-9]\d{0,2}([.,]\d{3})+$/.test(x);
  return Number(grouped ? x.replace(/[.,]/g, "") : x.replace(",", ".")) || 0;
}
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

  const n = (k: keyof typeof START) => parseInput(form[k], k === "btc");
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
    const full = room <= 0;
    const verdict = full ? "Tahan dulu, jangan beli" : f.cheap > 0.6 ? "Waktunya akumulasi" : f.cheap > 0.35 ? "Cicil bertahap" : "Sabar, harga masih mahal";
    const why = full ? `BTC Anda sudah mencapai batas alokasi ${Math.min(100, n("max"))}%. Simpan cash, atau naikkan batas hanya jika Anda memang siap dengan risikonya.` : `Skor murah ${pc(f.cheap)}, ${pc(f.dd)} di bawah ATH, regime ${f.regime.toLowerCase()}.`;
    const flow = hist!.flowIn.slice(-30).reduce<number>((t, v, i) => t + (v ?? 0) - (hist!.flowOut.slice(-30)[i] ?? 0), 0);
    const nupl = [...hist!.nupl].reverse().find((v) => v != null);
    const parts: [string, number, string][] = [["Beli sekarang", buyNow, "bg-up"], ["Limit order", planned, "bg-tick"], ["Disimpan", reserve, "bg-line-strong"]];
    const biggest = Math.max(...rows.map((r) => r.usd), 1);
    const stats: [string, string][] = [
      ["SMA / EMA 200", `$${fmt(f.sma)} / $${fmt(f.ema)}`], ["RSI 14", f.rsi.toFixed(0)], ["Volatilitas 30 hari", pc(f.vol)], ["Z-score 200 hari", f.z.toFixed(2)],
      ["Persentil Mayer 4 tahun", pc(f.mayerPct)], ["Persentil MVRV 4 tahun", f.mvrvPct == null ? "tidak tersedia" : pc(f.mvrvPct)], ["NUPL", nupl == null ? "tidak tersedia" : nupl.toFixed(2)],
      ["Netflow exchange 30 hari", `${flow > 0 ? "masuk" : "keluar"} ${usd(Math.abs(flow))}`],
      ["Porsi beli", `dasar ${pc(pl.base)}, valuasi ${pc(pl.value)}, koreksi ${pc(pl.dip)}`], ["Untung/rugi posisi", n("avg") ? pc(now / n("avg") - 1) : "–"],
    ];
    // Skenario kumulatif: tiap baris menganggap semua layer di atasnya sudah terisi.
    let q = btc, cost = n("avg") * btc, left = cash;
    const take = (v: number, at: number) => { q += v / at; cost += v; left -= v; };
    const snap = (name: string, at: number, action: string) => ({ name, at, action, q, avg: n("avg") && q ? cost / q : null, left, value: q * at + left });
    take(buyNow, now);
    const scenarios = [
      snap("Harga tetap", now, full ? "Tidak beli, tahan" : `Beli ${usd(buyNow)}, pasang 4 limit`),
      snap("Naik tanpa kena layer", now * (1 + f.vol * Math.sqrt(30 / 365)), "Batalkan limit, konsul ulang. Jangan kejar"),
      ...rows.map((r, k) => {
        take(r.usd, r.price);
        const action = full ? "Tidak beli, tahan" : `Layer ${k + 1} terisi ${usd(r.usd)}${k === 3 ? ", lalu jeda dan konsul" : ""}`;
        return snap(`Turun ke layer ${k + 1}`, r.price, action);
      }),
    ];

    body = (
      <div className="flex flex-col gap-4 px-4 pb-4 text-sm">
        <section className={`rounded-xl border p-4 ${full ? "border-down/50" : "border-tick/50"} bg-raised`}>
          <h3 className="text-2xl font-semibold">{verdict}</h3>
          <p className="mt-1 max-w-[70ch] text-fg-dim">{why}</p>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-canvas">
            {parts.map(([label, v, color]) => <span key={label} className={color} style={{ width: `${cash ? (v / cash) * 100 : 0}%` }} />)}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {parts.map(([label, v, color]) => (
              <div key={label}>
                <p className="flex items-center gap-2 text-fg-dim"><span className={`h-2 w-2 rounded-full ${color}`} />{label}</p>
                <p className="font-mono text-2xl font-semibold">{usd(v)}</p>
                <p className="text-xs text-fg-faint">{cash ? pc(v / cash) : "0%"} dari cash</p>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h4 className="font-semibold">{full ? "Level harga untuk dipantau" : "Tangga harga beli"}</h4>
          <p className="mb-2 text-xs text-fg-faint">{full ? "Tidak ada order selama batas alokasi penuh." : "Pasang sebagai limit order."} Persentase kecil di kanan adalah peluang tersentuh dalam 90 hari.</p>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {rows.map((r, k) => (
              <div key={k} className="rounded-2xl border border-line/40 bg-canvas p-3">
                <p className="flex justify-between text-xs text-fg-dim"><span>Layer {k + 1}</span><span>~{(r.fill * 100).toFixed(0)}%</span></p>
                <p className="font-mono text-xl font-semibold">${fmt(r.price)}</p>
                <p className="text-xs text-down">{pc(r.drop)} di bawah sekarang</p>
                {!full && (
                  <>
                    <p className="mt-2 font-mono">{usd(r.usd)} <span className="text-xs text-fg-faint">{(r.usd / r.price).toFixed(6)} BTC</span></p>
                    <div className="mt-1 h-1.5 rounded-full bg-raised"><div className="h-full rounded-full bg-tick" style={{ width: `${(r.usd / biggest) * 100}%` }} /></div>
                  </>
                )}
              </div>
            ))}
          </div>
        </section>
        <section>
          <h4 className="font-semibold">Rencana per skenario</h4>
          <p className="mb-2 text-xs text-fg-faint">Skenario turun bersifat kumulatif. Nilai portofolio = BTC pada harga skenario + sisa cash.</p>
          <div className="flex flex-col gap-2">
            {scenarios.map((x) => {
              const cap = n("capital"); const ret = cap ? x.value / cap - 1 : null; const up = ret != null && ret >= 0;
              const kind = x.name.startsWith("Turun") ? "down" : x.name.startsWith("Naik") ? "up" : "flat";
              const dot = kind === "down" ? "bg-down" : kind === "up" ? "bg-up" : "bg-tick";
              return (
                <div key={x.name} className="grid gap-3 rounded-xl bg-raised/60 p-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.5fr)_minmax(0,2fr)_auto] md:items-center">
                  <div className="flex items-center gap-2.5">
                    <span className={`h-8 w-1 shrink-0 rounded-full ${dot}`} />
                    <div className="min-w-0"><div className="text-[13.5px] font-semibold leading-tight">{x.name}</div><div className="font-mono text-[12px] text-fg-faint">BTC ${fmt(x.at)}</div></div>
                  </div>
                  <p className="text-[12.5px] leading-snug text-fg-dim">{x.action}</p>
                  <dl className="grid grid-cols-3 gap-2 font-mono text-[12px]">
                    <div><dt className="font-sans text-[10.5px] uppercase tracking-wide text-fg-faint">Total BTC</dt><dd className="text-[13px] font-semibold">{x.q.toFixed(6)}</dd></div>
                    <div><dt className="font-sans text-[10.5px] uppercase tracking-wide text-fg-faint">Rata-rata</dt><dd className="text-[13px] font-semibold">{x.avg ? `$${fmt(x.avg)}` : "–"}</dd></div>
                    <div><dt className="font-sans text-[10.5px] uppercase tracking-wide text-fg-faint">Sisa cash</dt><dd className="text-[13px] font-semibold">{usd(x.left)}</dd></div>
                  </dl>
                  <div className="flex items-center justify-between gap-3 md:min-w-[150px] md:flex-col md:items-end md:gap-1">
                    <div className="text-right"><div className="font-sans text-[10.5px] uppercase tracking-wide text-fg-faint">Nilai</div><div className="font-mono text-[15px] font-semibold">{usd(x.value)}</div></div>
                    <span className={`rounded-full px-2.5 py-0.5 font-mono text-[12px] font-semibold ${ret == null ? "bg-canvas/50 text-fg-faint" : up ? "bg-up/15 text-up" : "bg-down/15 text-down"}`}>{ret == null ? "–" : `${up ? "+" : ""}${pc(ret)}`} <span className="font-sans text-[10.5px] font-normal opacity-70">vs modal</span></span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
        <section className="grid gap-2 md:grid-cols-3">
          {([
            ["border-up", "Kalau harga naik", `Jangan kejar. Di atas $${fmt(now * (1 + f.vol * Math.sqrt(30 / 365)))}, batalkan order dan konsul ulang.`],
            ["border-down", "Kalau harga jatuh", `Biarkan layer terisi. Di bawah $${fmt(rows[3].price)}, jeda dan hitung ulang sebelum memakai cash simpanan.`],
            ["border-tick", "Kapan konsul lagi", "Paling lambat 30 hari. Batalkan rencana jika persentil MVRV di atas 90% atau dana dibutuhkan."],
          ] as const).map(([border, title, text]) => (
            <div key={title} className={`rounded-lg border-l-4 ${border} bg-raised px-3 py-2`}>
              <h4 className="font-semibold">{title}</h4>
              <p className="text-fg-dim">{text}</p>
            </div>
          ))}
        </section>
        <section>
          <h4 className="mb-2 font-semibold">Kondisi pasar saat ini</h4>
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {([
              ["RSI 14 hari", f.rsi.toFixed(0), f.rsi, f.rsi < 30 ? "Jenuh jual" : f.rsi > 70 ? "Jenuh beli" : "Netral"],
              ["Valuasi Mayer, persentil 4 tahun", pc(f.mayerPct), f.mayerPct * 100, f.mayerPct < 0.25 ? "Murah dibanding riwayat" : f.mayerPct > 0.75 ? "Mahal" : "Menengah"],
              ["Valuasi MVRV, persentil 4 tahun", f.mvrvPct == null ? "–" : pc(f.mvrvPct), (f.mvrvPct ?? 0) * 100, f.mvrvPct == null ? "Tidak tersedia" : f.mvrvPct < 0.25 ? "Murah dibanding riwayat" : f.mvrvPct > 0.75 ? "Mahal" : "Menengah"],
              ["Volatilitas 30 hari", pc(f.vol), f.vol * 100, f.vol > 0.7 ? "Sangat bergejolak" : f.vol > 0.45 ? "Bergejolak" : "Tenang"],
            ] as const).map(([label, value, width, note]) => (
              <div key={label}>
                <p className="flex justify-between gap-3"><span className="text-fg-dim">{label}</span><b className="font-mono">{value}</b></p>
                <div className="my-1 h-2 rounded-full bg-raised"><div className="h-full rounded-full bg-tick" style={{ width: `${Math.min(100, width)}%` }} /></div>
                <p className="text-xs text-fg-faint">{note}</p>
              </div>
            ))}
          </div>
        </section>
        <details>
          <summary className="cursor-pointer font-semibold">Angka lengkap dan rumus</summary>
          <dl className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {stats.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b border-line/60 py-1"><dt className="text-fg-dim">{k}</dt><dd className="text-right font-mono">{v}</dd></div>)}
          </dl>
          <p className="mt-3 text-xs text-fg-faint">Porsi beli = 4% + 55% × skor murah² (disesuaikan volatilitas) + 15% bila harga 20% di bawah puncak 90 hari. Bobot layer k = 1 + k × (1,2 − skor murah).</p>
        </details>
        <p className="text-xs text-fg-faint">Harga: {live.data!.source}, {new Date(live.data!.at).toLocaleString("id-ID")}. On-chain: Coin Metrics, sampai {new Date(calc.asOf * 1000).toLocaleDateString("id-ID")}. SOPR, data whale dan makro belum dihitung. Bukan nasihat keuangan.</p>
      </div>
    );
  }

  return (
    <Panel title="Alokasi dan layered buying" meta="Konsultan akumulasi BTC spot">
      <div className="grid grid-cols-2 gap-3 px-4 py-3 md:grid-cols-6">
        {FIELDS.map(([k, label, unit]) => (
          <label key={k} className="flex flex-col justify-between gap-1 text-xs text-fg-dim">{label}
            <span className="flex items-center gap-2 rounded-xl border border-line/40 bg-canvas px-2 focus-within:border-tick">
              <input inputMode="decimal" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className="w-full min-w-0 bg-transparent py-2 font-mono text-base text-fg outline-none" />
              <span className="text-fg-faint">{unit}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="px-4 pb-4 text-sm">
        <div className="mb-1 flex justify-between gap-3">
          <span>BTC <b className="font-mono">{usd(btcValue)}</b> ({pc(total ? btcValue / total : 0)})</span>
          <span>Cash <b className="font-mono">{usd(cash)}</b></span>
        </div>
        <div className="relative h-2 rounded-full bg-line-strong">
          <span className="absolute inset-y-0 left-0 rounded-full bg-tick" style={{ width: `${total ? (btcValue / total) * 100 : 0}%` }} />
          <span title="Batas alokasi" className="absolute -inset-y-1 w-0.5 bg-fg" style={{ left: `${Math.min(100, n("max"))}%` }} />
        </div>
        <p className="mt-1 text-xs text-fg-faint">{btc.toFixed(6)} BTC dengan harga sekarang. Garis putih adalah batas alokasi. Ruang beli {usd(room)}.</p>
      </div>
      {live.error && <Notice>{live.error}</Notice>}
      {body}
      <div className="border-t border-line/70 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => setTest(true)} className="rounded-lg bg-tick px-3 py-1.5 font-semibold text-canvas">Uji metode ini sejak 2017</button>
          <select aria-label="Periode backtest" value={period} onChange={(e) => setPeriod(e.target.value)} className="rounded-xl border border-line/40 bg-panel px-2 py-1.5">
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
