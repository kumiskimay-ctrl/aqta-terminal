"use client";

import { useState } from "react";
import type { OptionsData } from "@/app/api/derivs/options/route";
import { LwChart } from "@/components/LwChart";
import { Kpi, Notice, Panel, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";

/** Opsi Deribit: OI per strike, per expiry, put/call ratio, max pain, DVOL. */
export function Options() {
  const [ccy, setCcy] = useState<"BTC" | "ETH">("BTC");
  const { data, error } = useApi<OptionsData>(`/api/derivs/options?ccy=${ccy}`, 120_000);

  const nearest = data?.expiries.find((e) => e.ts > Date.now());

  return (
    <div className="flex flex-col gap-3">
      <Pills
        options={[
          ["BTC", "Opsi BTC"],
          ["ETH", "Opsi ETH"],
        ]}
        value={ccy}
        onChange={setCcy}
      />
      {error && !data ? (
        <Notice error>Data opsi belum bisa dimuat. Coba lagi sebentar lagi.</Notice>
      ) : !data ? (
        <SkeletonRows rows={10} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi label="Harga indeks" value={`$${price(data.spot)}`} accent="text-tick" />
            <Kpi label="Notional OI" value={usd(data.notional)} sub={`${(data.callOi + data.putOi).toLocaleString("en-US", { maximumFractionDigits: 0 })} ${ccy}`} />
            <Kpi label="Put/Call ratio (OI)" value={(data.putOi / data.callOi).toFixed(2)} sub={data.putOi > data.callOi ? "Lebih banyak lindung nilai" : "Dominan call (bullish)"} />
            <Kpi label="Put/Call ratio (volume 24j)" value={data.callVol ? (data.putVol / data.callVol).toFixed(2) : "–"} />
            <Kpi label={`Max pain ${nearest?.expiry ?? ""}`} value={nearest?.maxPain ? `$${nearest.maxPain.toLocaleString("en-US")}` : "–"} sub="Expiry terdekat" />
            <Kpi label="DVOL (volatilitas tersirat)" value={data.dvol.at(-1)?.v.toFixed(1) ?? "–"} />
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <StrikeChart data={data} ccy={ccy} maxPain={nearest?.maxPain ?? null} />
            <Panel title="Per tanggal expiry" meta={freshness(data, error)} className="max-h-[440px]">
              <div className="min-h-0 flex-1 overflow-y-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-panel text-[11px] text-fg-dim">
                    <tr>
                      <th className="px-4 py-2 text-left font-medium">Expiry</th>
                      <th className="px-4 py-2 text-right font-medium">Call OI</th>
                      <th className="px-4 py-2 text-right font-medium">Put OI</th>
                      <th className="px-4 py-2 text-right font-medium">P/C</th>
                      <th className="px-4 py-2 text-right font-medium">Max pain</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.expiries.map((e) => (
                      <tr key={e.expiry} className="border-t border-line/50">
                        <td className="px-4 py-2 font-mono">{e.expiry}</td>
                        <td className="px-4 py-2 text-right font-mono text-up">{e.callOi.toFixed(0)}</td>
                        <td className="px-4 py-2 text-right font-mono text-down">{e.putOi.toFixed(0)}</td>
                        <td className="px-4 py-2 text-right font-mono">{e.callOi ? (e.putOi / e.callOi).toFixed(2) : "–"}</td>
                        <td className="px-4 py-2 text-right font-mono">{e.maxPain ? `$${e.maxPain.toLocaleString("en-US")}` : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>
          {data.dvol.length > 1 && (
            <Panel title={`DVOL ${ccy} 90 hari`} meta="Indeks volatilitas tersirat (ala VIX kripto)">
              <LwChart className="h-56" series={[{ kind: "area", data: data.dvol.map((p) => ({ time: Math.floor(p.t / 1000), value: p.v })), color: "#a78bfa", title: "DVOL" }]} />
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

type Bin = { lo: number; hi: number; call: number; put: number };

/** Open interest per strike: fokus ke area sekitar harga, dengan dinding call/put dan max pain. */
function StrikeChart({ data, ccy, maxPain }: { data: OptionsData; ccy: string; maxPain: number | null }) {
  const [range, setRange] = useState<"0.25" | "0.5" | "all">("0.5");
  const [hover, setHover] = useState<number | null>(null);
  const { spot } = data;
  const r = range === "all" ? Infinity : Number(range);
  const rows = data.strikes.filter((s) => Math.abs(s.strike / spot - 1) <= r);
  const step = Math.max(1, Math.ceil(rows.length / 40));
  const bins: Bin[] = [];
  for (let i = 0; i < rows.length; i += step) {
    const g = rows.slice(i, i + step);
    bins.push({ lo: g[0].strike, hi: g[g.length - 1].strike, call: g.reduce((a, x) => a + x.callOi, 0), put: g.reduce((a, x) => a + x.putOi, 0) });
  }
  const max = Math.max(1, ...bins.map((x) => Math.max(x.call, x.put)));
  const W = 900, H = 300, L = 8, R = 8, T = 10, B = 4;
  const bw = (W - L - R) / Math.max(1, bins.length);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const xOf = (price: number) => {
    if (!bins.length) return L;
    for (let i = 0; i < bins.length; i++) {
      if (price <= bins[i].hi || i === bins.length - 1) {
        const lo = bins[i].lo, hi = Math.max(bins[i].hi, lo + 1);
        const f = Math.min(1, Math.max(0, (price - lo) / (hi - lo)));
        return L + (i + (bins[i].hi === bins[i].lo ? 0.5 : f)) * bw;
      }
    }
    return L;
  };
  const callWall = rows.filter((x) => x.strike >= spot).sort((a, b) => b.callOi - a.callOi)[0];
  const putWall = rows.filter((x) => x.strike <= spot).sort((a, b) => b.putOi - a.putOi)[0];
  const h = hover != null ? bins[hover] : null;
  const fmtK = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : n.toFixed(0));
  const k = (n: number) => `$${n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}K` : n}`;

  return (
    <Panel title="Open interest per strike" meta={<span><span className="text-up">■ Call</span> · <span className="text-down">■ Put</span> · satuan {ccy}</span>}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <Pills options={[["0.25", "±25% harga"], ["0.5", "±50% harga"], ["all", "Semua strike"]]} value={range} onChange={setRange} />
        <p className="min-h-[1.25rem] font-mono text-[12px] text-fg-dim">
          {h ? <>{h.lo === h.hi ? k(h.lo) : `${k(h.lo)} – ${k(h.hi)}`} · <span className="text-up">call {fmtK(h.call)}</span> · <span className="text-down">put {fmtK(h.put)}</span></> : "Arahkan kursor ke batang untuk melihat angkanya"}
        </p>
      </div>
      <div className="px-3 pt-2">
        {bins.length === 0 ? (
          <p className="p-6 text-center text-[13px] text-fg-dim">Tidak ada strike di rentang ini.</p>
        ) : (
          <svg viewBox={`0 0 ${W} ${H + 18}`} className="w-full" onMouseLeave={() => setHover(null)}>
            {[0.25, 0.5, 0.75, 1].map((f) => (
              <g key={f}>
                <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="currentColor" className="text-line" strokeDasharray="3 4" opacity={0.6} />
                <text x={W - R} y={y(max * f) - 3} textAnchor="end" fontSize="10" fill="currentColor" className="text-fg-faint">{fmtK(max * f)}</text>
              </g>
            ))}
            {bins.map((x, i) => {
              const cx = L + i * bw;
              const w = Math.max(1.5, (bw - 2) / 2);
              const on = hover === i;
              return (
                <g key={i} onMouseEnter={() => setHover(i)}>
                  <rect x={cx} y={0} width={bw} height={H} fill={on ? "rgb(255 255 255 / 0.05)" : "transparent"} />
                  <rect x={cx + 1} y={y(x.call)} width={w} height={Math.max(0, H - B - y(x.call))} rx={2} fill="var(--color-up)" opacity={on ? 1 : 0.8} />
                  <rect x={cx + 1 + w} y={y(x.put)} width={w} height={Math.max(0, H - B - y(x.put))} rx={2} fill="var(--color-down)" opacity={on ? 1 : 0.8} />
                </g>
              );
            })}
            <line x1={xOf(spot)} x2={xOf(spot)} y1={T} y2={H - B} stroke="var(--color-tick)" strokeWidth="1.5" strokeDasharray="5 4" />
            <text x={xOf(spot)} y={T + 8} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--color-tick)" paintOrder="stroke" stroke="var(--color-panel)" strokeWidth="4">Harga {k(spot)}</text>
            {maxPain != null && maxPain >= bins[0].lo && maxPain <= bins[bins.length - 1].hi && (
              <g>
                <line x1={xOf(maxPain)} x2={xOf(maxPain)} y1={T + 18} y2={H - B} stroke="var(--color-warn)" strokeWidth="1.2" strokeDasharray="2 4" />
                <text x={xOf(maxPain)} y={T + 30} textAnchor="middle" fontSize="10.5" fill="var(--color-warn)" paintOrder="stroke" stroke="var(--color-panel)" strokeWidth="4">Max pain {k(maxPain)}</text>
              </g>
            )}
            <text x={L} y={H + 14} fontSize="11" fill="currentColor" className="text-fg-faint">{k(bins[0].lo)}</text>
            <text x={W - R} y={H + 14} textAnchor="end" fontSize="11" fill="currentColor" className="text-fg-faint">{k(bins[bins.length - 1].hi)}</text>
          </svg>
        )}
      </div>
      <div className="grid gap-2 px-4 pb-4 sm:grid-cols-2">
        <div className="rounded-xl bg-up/10 px-3.5 py-2.5 text-[12.5px]">
          <p className="font-semibold text-up">Dinding call (area hambatan)</p>
          <p className="text-fg-dim">{callWall ? `Open interest call terbesar di atas harga ada di ${k(callWall.strike)} (${fmtK(callWall.callOi)} ${ccy}). Sering jadi penahan kenaikan.` : "Tidak ada data di atas harga."}</p>
        </div>
        <div className="rounded-xl bg-down/10 px-3.5 py-2.5 text-[12.5px]">
          <p className="font-semibold text-down">Dinding put (area dukungan)</p>
          <p className="text-fg-dim">{putWall ? `Open interest put terbesar di bawah harga ada di ${k(putWall.strike)} (${fmtK(putWall.putOi)} ${ccy}). Sering jadi penahan penurunan.` : "Tidak ada data di bawah harga."}</p>
        </div>
      </div>
    </Panel>
  );
}
