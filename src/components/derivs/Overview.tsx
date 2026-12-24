"use client";

import { useMemo, useState } from "react";
import type { DerivOverview } from "@/app/api/derivs/overview/route";
import { LwChart } from "@/components/LwChart";
import { Delta, Kpi, Notice, Panel, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";

const fpct = (v: number | null, d = 4) => (v == null ? "–" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(d)}%`);
const fcls = (v: number | null) => (v == null ? "text-fg-faint" : v > 0.0001 ? "text-up" : v < 0 ? "text-down" : "text-fg");

export function Overview({ coin }: { coin: string }) {
  const [period, setPeriod] = useState("1H");
  const { data, error } = useApi<DerivOverview>(`/api/derivs/overview?coin=${coin}&period=${period}`, 60_000);

  const totals = useMemo(() => {
    const v = data?.venues ?? [];
    const oi = v.reduce((a, b) => a + (b.oiUsd ?? 0), 0);
    const vol = v.reduce((a, b) => a + (b.volumeUsd ?? 0), 0);
    let w = 0;
    let s = 0;
    for (const x of v) if (x.funding != null && x.oiUsd) (s += x.funding * x.oiUsd), (w += x.oiUsd);
    return { oi, vol, funding: w ? s / w : null };
  }, [data]);

  const h = data?.history;
  const toS = (t: number) => Math.floor(t / 1000);

  if (error && !data) return <Notice error>{error}</Notice>;
  if (!data) return <SkeletonRows rows={10} />;

  const lastLs = h?.longShort.at(-1)?.v ?? null;
  const longPct = lastLs ? (lastLs / (1 + lastLs)) * 100 : null;

  return (
    <div className="flex flex-col gap-3">
      {(() => {
        const f = totals.funding;
        const pts: { t: string; c: string }[] = [];
        if (f != null) pts.push(f > 0.0003 ? { t: "Funding tinggi: pembeli long ramai, rawan koreksi.", c: "text-down" } : f < -0.0001 ? { t: "Funding negatif: short ramai, rawan lonjakan balik.", c: "text-up" } : { t: "Funding normal: posisi relatif seimbang.", c: "text-fg-dim" });
        if (longPct != null) pts.push(longPct > 65 ? { t: `${longPct.toFixed(0)}% akun long: terlalu searah.`, c: "text-down" } : longPct < 40 ? { t: `${(100 - longPct).toFixed(0)}% akun short: terlalu searah.`, c: "text-up" } : { t: "Long dan short cukup berimbang.", c: "text-fg-dim" });
        if (data.coinbasePremium != null) pts.push(data.coinbasePremium >= 0 ? { t: "Pembeli AS lebih agresif.", c: "text-up" } : { t: "Tekanan jual dari AS.", c: "text-down" });
        return pts.length ? (
          <div className="rounded-2xl bg-gradient-to-br from-tick/10 to-transparent px-5 py-4">
            <p className="text-[13px] font-semibold">Kesimpulan cepat {coin}</p>
            <ul className="mt-2 grid gap-1.5 md:grid-cols-3">
              {pts.map((x) => (<li key={x.t} className={`text-[13px] leading-relaxed ${x.c}`}>• {x.t}</li>))}
            </ul>
          </div>
        ) : null;
      })()}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label={`Harga ${coin} perp`} value={`$${price(data.venues[0]?.price ?? null)}`} sub={<Delta value={data.venues[0]?.ch24h} />} accent="text-tick" />
        <Kpi label="Open interest (gabungan)" value={usd(totals.oi)} sub={`${data.venues.length} bursa`} />
        <Kpi label="Volume 24j (gabungan)" value={usd(totals.vol)} />
        <Kpi label="Funding rata-rata (OI-weighted)" value={<span className={fcls(totals.funding)}>{fpct(totals.funding)}</span>} sub={totals.funding != null ? `≈ ${(totals.funding * 3 * 365 * 100).toFixed(1)}% / tahun` : undefined} />
        <Kpi
          label="Long / short (akun OKX)"
          value={longPct != null ? <><span className="text-up">{longPct.toFixed(0)}%</span> / <span className="text-down">{(100 - longPct).toFixed(0)}%</span></> : "–"}
          sub={lastLs ? `rasio ${lastLs.toFixed(2)}` : undefined}
        />
        <Kpi
          label="Premium Coinbase"
          value={data.coinbasePremium != null ? <span className={data.coinbasePremium >= 0 ? "text-up" : "text-down"}>{data.coinbasePremium.toFixed(3)}%</span> : "–"}
          sub={data.coinbasePremium != null ? (data.coinbasePremium >= 0 ? "Pembeli AS lebih agresif" : "Tekanan jual dari AS") : "Hanya BTC & ETH"}
        />
      </div>

      <Panel title={`${coin} di tiap bursa`} meta={freshness(data, error)}>
        <VenueBoard coin={coin} venues={data.venues} totals={totals} />
      </Panel>

      <div className="flex items-center gap-3">
        <Pills
          options={[
            ["5m", "5m"],
            ["1H", "1 jam"],
            ["4H", "4 jam"],
            ["1D", "1 hari"],
          ]}
          value={period}
          onChange={setPeriod}
        />
        <span className="text-[11px] text-fg-faint">Riwayat dari OKX Rubik (semua kontrak {coin})</span>
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <Panel title="Open interest & volume">
          {h?.oi.length ? (
            <LwChart
              className="h-64"
              series={[
                { kind: "area", data: h.oi.map((p) => ({ time: toS(p.t), value: p.oi })), color: "#38d4f5", title: "OI" },
                { kind: "histogram", data: h.oi.map((p) => ({ time: toS(p.t), value: p.vol })), color: "rgba(167,139,250,0.4)", scale: "vol" },
              ]}
            />
          ) : (
            <Notice>Tidak ada riwayat.</Notice>
          )}
        </Panel>
        <Panel title="Rasio long/short akun">
          {h?.longShort.length ? (
            <LwChart className="h-64" series={[{ kind: "baseline", data: h.longShort.map((p) => ({ time: toS(p.t), value: p.v })), base: 1, title: "L/S" }]} />
          ) : (
            <Notice>Tidak ada riwayat.</Notice>
          )}
        </Panel>
        <Panel title="Volume taker beli vs jual">
          {h?.taker.length ? (
            <LwChart
              className="h-64"
              series={[
                { kind: "histogram", data: h.taker.map((p) => ({ time: toS(p.t), value: p.buy })), color: "rgba(34,211,154,0.75)", title: "Beli" },
                { kind: "histogram", data: h.taker.map((p) => ({ time: toS(p.t), value: -p.sell })), color: "rgba(255,79,107,0.75)", title: "Jual" },
              ]}
            />
          ) : (
            <Notice>Tidak ada riwayat.</Notice>
          )}
        </Panel>
      </div>
    </div>
  );
}

type Venue = DerivOverview["venues"][number];

/** Papan bursa: ringkasan satu kalimat per hal penting, lalu satu baris per bursa dengan penjelasan funding dan pangsa OI. */
function VenueBoard({ coin, venues, totals }: { coin: string; venues: Venue[]; totals: { oi: number; vol: number; funding: number | null } }) {
  const priced = venues.filter((v) => v.price != null);
  const avg = priced.length ? priced.reduce((a, v) => a + (v.price as number), 0) / priced.length : null;
  const hi = priced.length ? Math.max(...priced.map((v) => v.price as number)) : null;
  const lo = priced.length ? Math.min(...priced.map((v) => v.price as number)) : null;
  const byOi = [...venues].sort((x, y) => (y.oiUsd ?? 0) - (x.oiUsd ?? 0));
  const withF = venues.filter((v) => v.funding != null);
  const topF = withF.length ? withF.reduce((a, v) => ((v.funding as number) > (a.funding as number) ? v : a)) : null;
  const maxOi = byOi[0]?.oiUsd ?? 0;
  const label = (f: number | null) => (f == null ? "Tidak ada data" : f > 0.0001 ? "Long membayar short" : f < 0 ? "Short membayar long" : "Netral");
  const stat = "text-[10.5px] tracking-wide text-fg-faint uppercase";
  return (
    <div>
      <ul className="grid gap-2 p-3 sm:grid-cols-3 max-sm:grid-cols-1">
        {[
          ["Posisi terbesar", byOi[0] ? `${byOi[0].venue} · ${totals.oi ? Math.round(((byOi[0].oiUsd ?? 0) / totals.oi) * 100) : 0}% dari OI` : "–", "Bursa dengan open interest terbanyak"],
          ["Funding tertinggi", topF ? `${topF.venue} · ${fpct(topF.funding)}` : "–", "Makin tinggi, makin mahal menahan long"],
          ["Selisih harga antarbursa", hi != null && lo != null && avg ? `$${price(hi - lo)} (${(((hi - lo) / avg) * 100).toFixed(3)}%)` : "–", "Kecil = pasar sehat; besar = peluang arbitrase atau gangguan"],
        ].map(([k, v, h]) => (
          <li key={k} className="rounded-xl bg-raised/40 px-3.5 py-2.5">
            <p className={stat}>{k}</p>
            <p className="mt-0.5 font-mono text-[14px] font-semibold">{v}</p>
            <p className="mt-0.5 hidden text-[11px] leading-snug text-fg-faint sm:block">{h}</p>
          </li>
        ))}
      </ul>

      <ul className="divide-y divide-line/40 border-t border-line/40">
        {venues.map((v) => {
          const share = totals.oi && v.oiUsd ? (v.oiUsd / totals.oi) * 100 : 0;
          const dev = avg && v.price != null ? ((v.price - avg) / avg) * 100 : null;
          const yr = v.funding != null ? v.funding * 3 * 365 * 100 : null;
          return (
            <li key={v.venue} className="grid grid-cols-2 items-center gap-x-4 gap-y-3 px-4 py-3.5 transition-colors hover:bg-raised/25 md:gap-x-5 md:grid-cols-[8.5rem_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.4fr)_6.5rem]">
              <div className="col-span-2 flex items-center gap-2.5 md:col-span-1">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-raised text-[13px] font-semibold text-fg-dim">{v.venue.slice(0, 1)}</span>
                <span className="text-[14px] font-semibold">{v.venue}</span>
              </div>
              <div>
                <p className={`${stat} md:hidden`}>Harga {coin}</p>
                <p className="font-mono text-[14px] font-semibold">${price(v.price)}</p>
                <p className={`font-mono text-[11px] ${dev == null ? "text-fg-faint" : "text-fg-faint"}`}>{dev == null ? "–" : `${dev >= 0 ? "+" : ""}${dev.toFixed(3)}% vs rata-rata`}</p>
              </div>
              <div>
                <p className={`${stat} md:hidden`}>Funding 8 jam</p>
                <p className={`font-mono text-[14px] font-semibold ${fcls(v.funding)}`}>{fpct(v.funding)}</p>
                <p className="text-[11px] text-fg-faint">{label(v.funding)}{yr != null ? ` · ≈${yr.toFixed(1)}%/thn` : ""}</p>
              </div>
              <div className="col-span-2 md:col-span-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className={stat}>Open interest</p>
                  <p className="font-mono text-[11px] text-fg-faint">{share.toFixed(0)}%</p>
                </div>
                <p className="font-mono text-[14px] font-semibold">{usd(v.oiUsd)}</p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-tick/70" style={{ width: `${maxOi && v.oiUsd ? (v.oiUsd / maxOi) * 100 : 0}%` }} /></div>
              </div>
              <div className="col-span-2 flex items-baseline justify-between md:col-span-1 md:block md:text-right">
                <p className={`${stat} md:hidden`}>Volume 24 jam</p>
                <p className="font-mono text-[14px] font-semibold">{usd(v.volumeUsd)}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="space-y-1 border-t border-line/40 px-4 py-3 text-[11.5px] leading-relaxed text-fg-faint">
        <p><b className="font-medium text-fg-dim">Cara membaca.</b> Funding positif: pemegang long membayar short (pasar condong ke long). Negatif: sebaliknya. Open interest = total nilai posisi terbuka; batang menunjukkan perbandingan antarbursa.</p>
        <p>Bursa yang tidak muncul berarti tidak punya perp {coin}, atau memblokir wilayah server (Binance dan Bybit memblokir server di AS; deploy di region Asia).</p>
      </div>
    </div>
  );
}
