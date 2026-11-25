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

  const maxStrike = Math.max(1, ...(data?.strikes ?? []).map((s) => Math.max(s.callOi, s.putOi)));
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
        <Notice error>Deribit gagal dimuat: {error}</Notice>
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
            <Panel title="Open interest per strike" meta={<span><span className="text-up">■ Call</span> · <span className="text-down">■ Put</span> · garis = harga</span>}>
              <div className="flex h-80 items-end gap-px overflow-x-auto px-3 pb-1 pt-4">
                {data.strikes.map((s) => {
                  const atm = Math.abs(s.strike - data.spot) / data.spot < 0.02;
                  return (
                    <div key={s.strike} className="group relative flex h-full min-w-[10px] flex-1 flex-col justify-end" title={`$${s.strike.toLocaleString()} · call ${s.callOi.toFixed(0)} · put ${s.putOi.toFixed(0)}`}>
                      <div className="flex h-full items-end gap-px">
                        <div className="flex-1 rounded-t-sm bg-up/80" style={{ height: `${(s.callOi / maxStrike) * 100}%` }} />
                        <div className="flex-1 rounded-t-sm bg-down/80" style={{ height: `${(s.putOi / maxStrike) * 100}%` }} />
                      </div>
                      {atm && <div className="absolute inset-y-0 left-1/2 w-px bg-tick" />}
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between px-3 pb-3 font-mono text-[10.5px] text-fg-faint">
                <span>${data.strikes[0]?.strike.toLocaleString()}</span>
                <span className="text-tick">spot ${price(data.spot)}</span>
                <span>${data.strikes.at(-1)?.strike.toLocaleString()}</span>
              </div>
            </Panel>
            <Panel title="Per tanggal expiry" meta={freshness(data, error)} className="max-h-[440px]">
              <div className="min-h-0 flex-1 overflow-y-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-panel text-[11px] uppercase tracking-wide text-fg-dim">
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
            <Panel title={`DVOL ${ccy} 90 hari`} meta="Indeks volatilitas tersirat Deribit (ala VIX kripto)">
              <LwChart className="h-56" series={[{ kind: "area", data: data.dvol.map((p) => ({ time: Math.floor(p.t / 1000), value: p.v })), color: "#a78bfa", title: "DVOL" }]} />
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
