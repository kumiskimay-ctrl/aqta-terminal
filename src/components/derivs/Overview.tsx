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
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead>
              <tr className="text-[12px] text-fg-dim">
                <th className="px-4 py-2 text-left font-medium">Bursa</th>
                <th className="px-4 py-2 text-right font-medium">Harga</th>
                <th className="px-4 py-2 text-right font-medium">Funding 8j</th>
                <th className="px-4 py-2 text-right font-medium">Open interest</th>
                <th className="px-4 py-2 text-left font-medium">Pangsa OI</th>
                <th className="px-4 py-2 text-right font-medium">Volume 24j</th>
              </tr>
            </thead>
            <tbody>
              {data.venues.map((v) => (
                <tr key={v.venue} className="border-t border-line/30 hover:bg-raised/30">
                  <td className="px-4 py-3 text-[14px] font-semibold">{v.venue}</td>
                  <td className="px-4 py-2.5 text-right font-mono">${price(v.price)}</td>
                  <td className={`px-4 py-2.5 text-right font-mono ${fcls(v.funding)}`}>{fpct(v.funding)}</td>
                  <td className="px-4 py-2.5 text-right font-mono">{usd(v.oiUsd)}</td>
                  <td className="px-4 py-2.5">
                    <div className="h-1.5 w-32 overflow-hidden rounded-full bg-raised">
                      <div className="h-full rounded-full bg-gradient-to-r from-wallet to-violet" style={{ width: `${totals.oi && v.oiUsd ? (v.oiUsd / totals.oi) * 100 : 0}%` }} />
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono">{usd(v.volumeUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line/50 px-4 py-2 text-[11px] text-fg-faint">
          Bursa yang tidak muncul berarti tidak punya perp {coin}, atau memblokir wilayah server (Binance & Bybit memblokir server di AS; deploy di region Asia).
        </p>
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
