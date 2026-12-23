"use client";

import { Allocator } from "@/components/bitcoin/Allocator";
import { useEffect, useMemo, useState } from "react";
import type { BtcHistory } from "@/app/api/bitcoin/route";
import { MODELS, RAINBOW, type ModelId } from "@/components/bitcoin/models";
import { LwChart } from "@/components/LwChart";
import { PageIntro, Kpi, Notice, Panel, SkeletonRows, freshness, useApi } from "@/components/ui";
import { price } from "@/lib/format";
import type { BtcData } from "@/lib/types";

const HALVING_INTERVAL = 210_000;

function Halving({ height }: { height: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (height == null) return <Kpi label="Halving berikutnya" value="–" />;
  const next = Math.ceil((height + 1) / HALVING_INTERVAL) * HALVING_INTERVAL;
  const left = next - height;
  const eta = now + left * 600_000;
  const s = Math.max(0, Math.floor((eta - now) / 1000));
  const done = 1 - left / HALVING_INTERVAL;
  const reward = 50 / 2 ** (next / HALVING_INTERVAL);
  return (
    <div className="panel col-span-2 px-5 py-4 md:col-span-4 xl:col-span-7">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[11.5px] text-fg-dim">Halving ke-{next / HALVING_INTERVAL} · blok {next.toLocaleString("en-US")}</p>
        <p className="text-[11.5px] text-fg-dim">Reward → {reward} BTC</p>
      </div>
      <p className="mt-1 font-mono text-[19px] font-semibold tracking-tight">
        <span className="text-gradient">{Math.floor(s / 86400)}</span>h {Math.floor((s % 86400) / 3600)}j {Math.floor((s % 3600) / 60)}m {s % 60}d
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-gradient-to-r from-tick to-tick-2" style={{ width: `${done * 100}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-fg-faint">
        {left.toLocaleString("en-US")} blok lagi · perkiraan {new Date(eta).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" })}
      </p>
    </div>
  );
}

function Gauge({ value, label }: { value: number; label: string }) {
  const angle = -90 + (value / 100) * 180;
  const color = value < 25 ? "#ff5d73" : value < 45 ? "#ff6a3d" : value < 55 ? "#ffab2e" : value < 75 ? "#7fd14d" : "#2fe08a";
  return (
    <div className="flex flex-col items-center py-2">
      <svg viewBox="0 0 200 110" className="w-48">
        <defs>
          <linearGradient id="fg" x1="0" x2="1">
            <stop offset="0" stopColor="#ff5d73" />
            <stop offset="0.5" stopColor="#ffab2e" />
            <stop offset="1" stopColor="#2fe08a" />
          </linearGradient>
        </defs>
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="url(#fg)" strokeWidth="14" strokeLinecap="round" opacity="0.9" />
        <g transform={`rotate(${angle} 100 100)`}>
          <line x1="100" y1="100" x2="100" y2="32" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
        <circle cx="100" cy="100" r="6" fill="#fff" />
      </svg>
      <p className="-mt-1 font-mono text-[28px] font-semibold" style={{ color }}>
        {value}
      </p>
      <p className="text-fg-dim">{label}</p>
    </div>
  );
}

/** Bitcoin: model harga, valuasi siklus, jaringan, dan arus bursa. Data on-chain: Coin Metrics Community (gratis). */
export default function BitcoinPage() {
  const hist = useApi<BtcHistory>("/api/bitcoin", 3 * 3600_000);
  const net = useApi<BtcData>("/api/btc", 60_000);
  const [model, setModel] = useState<ModelId>("rainbow");
  const d = hist.data;
  const n = net.data;
  const def = MODELS.find((m) => m.id === model)!;
  const series = useMemo(() => (d ? def.build(d) : []), [d, def]);

  const lastOf = (arr: (number | null)[] | undefined) => {
    if (!arr) return null;
    for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return arr[i];
    return null;
  };
  const supply = lastOf(d?.supply);
  const groups = [...new Set(MODELS.map((m) => m.group))];

  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <PageIntro title="Bitcoin on-chain" what="Kesehatan jaringan dan valuasi Bitcoin dari data on-chain: harga realisasi, MVRV, halving, dan model siklus." read="MVRV tinggi berarti pemegang rata-rata untung besar dan rawan jual; rendah berarti dekat harga modal rata-rata." />
      <Allocator hist={d} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Kpi label="Harga penutupan harian" value={`$${price(lastOf(d?.price))}`} accent="text-tick" />
        <Kpi label="Realized price" value={`$${price(lastOf(d?.realized))}`} sub={`MVRV ${lastOf(d?.mvrv)?.toFixed(2) ?? "–"}`} />
        <Kpi label="Tinggi blok" value={n?.height?.toLocaleString("en-US") ?? "–"} sub={supply ? `${((supply / 21e6) * 100).toFixed(2)}% dari 21M ditambang` : undefined} />
        <Kpi label="Hashrate" value={n?.hashrate != null ? `${n.hashrate.toFixed(0)} EH/s` : "–"} />
        <Kpi
          label="Penyesuaian difficulty"
          value={n?.difficulty ? `${n.difficulty.change >= 0 ? "+" : ""}${n.difficulty.change.toFixed(2)}%` : "–"}
          accent={n?.difficulty ? (n.difficulty.change >= 0 ? "text-up" : "text-down") : undefined}
          sub={n?.difficulty ? `${n.difficulty.remainingBlocks} blok lagi` : undefined}
        />
        <Kpi label="Biaya (sat/vB)" value={n?.fees ? `${n.fees.fast} / ${n.fees.halfHour} / ${n.fees.hour}` : "–"} sub="cepat / 30m / 1j" className="col-span-2 md:col-span-2 xl:col-span-1" />
        <Halving height={n?.height ?? null} />
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[16rem_minmax(0,1fr)]">
        <Panel title="Model & metrik" className="xl:max-h-[calc(100dvh-14rem)]">
          <div className="no-scrollbar flex gap-1 overflow-x-auto p-2 xl:flex-col xl:overflow-y-auto">
            {groups.map((g) => (
              <div key={g} className="contents xl:block">
                <p className="hidden px-2 pb-1 pt-2 text-[10.5px] font-mediumr text-fg-faint xl:block">{g}</p>
                {MODELS.filter((m) => m.group === g).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={model === m.id}
                    onClick={() => setModel(m.id)}
                    className="flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[12.5px] whitespace-nowrap text-fg-dim transition hover:bg-raised hover:text-fg aria-pressed:bg-raised aria-pressed:text-fg aria-pressed:shadow-[inset_2px_0_0_var(--color-tick)] xl:w-full"
                  >
                    <span>{m.name}</span>
                    {d && m.latest && m.fmt && (
                      <span className="hidden font-mono text-[10.5px] text-fg-faint 2xl:inline">{(() => {
                        const v = m.latest(d);
                        return v == null ? "" : m.fmt(v).slice(0, 14);
                      })()}</span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </Panel>

        <Panel
          title={def.name}
          meta={d && def.latest && def.fmt ? <span className="font-mono text-fg">{(() => { const v = def.latest!(d); return v == null ? "–" : def.fmt!(v); })()}</span> : freshness(d, hist.error)}
        >
          {hist.error && !d ? (
            <Notice error>Coin Metrics gagal dimuat: {hist.error}</Notice>
          ) : !d ? (
            <SkeletonRows rows={10} />
          ) : (
            <>
              <LwChart series={series} log={def.log} className="h-[58dvh] min-h-[380px]" />
              <div className="space-y-2 border-t border-line/70 px-4 py-3">
                <p className="text-fg-dim">{def.desc}</p>
                {def.id === "rainbow" && (
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {[...RAINBOW].reverse().map(([c, label]) => (
                      <span key={label} className="flex items-center gap-1.5 text-[11.5px] text-fg-dim">
                        <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />
                        {label}
                      </span>
                    ))}
                  </div>
                )}
                {def.zones && (
                  <div className="flex flex-wrap gap-2">
                    {def.zones.map(([limit, label, color], i) => (
                      <span key={label} className="chip" style={{ color }}>
                        {label} {i < def.zones!.length - 1 ? `< ${limit}` : ""}
                      </span>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-fg-faint">Data harian Coin Metrics Community sejak 2010, dihitung ulang tiap 3 jam. Bukan saran investasi.</p>
              </div>
            </>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="Fear & Greed" meta={n?.fearGreed?.source ?? "CoinMarketCap"}>
          {n?.fearGreed ? (
            <>
              <Gauge value={n.fearGreed.value} label={n.fearGreed.label} />
              <LwChart
                className="h-32"
                series={[{ kind: "area", data: n.fearGreed.history.map((p) => ({ time: Math.floor(p.t / 1000), value: p.v })), color: "#ffab2e" }]}
              />
            </>
          ) : (
            <SkeletonRows rows={4} />
          )}
        </Panel>
        <Panel title="Mempool" meta={freshness(n, net.error)}>
          <div className="grid grid-cols-2 gap-px bg-line/40">
            {[
              ["Tx menunggu", n?.mempool ? n.mempool.count.toLocaleString("en-US") : "–"],
              ["Ukuran", n?.mempool ? `${(n.mempool.vsize / 1e6).toFixed(1)} vMB` : "–"],
              ["Prioritas tinggi", n?.fees ? `${n.fees.fast} sat/vB` : "–"],
              ["Ekonomis", n?.fees ? `${n.fees.economy} sat/vB` : "–"],
              ["Progres epoch", n?.difficulty ? `${n.difficulty.progress.toFixed(1)}%` : "–"],
              ["Retarget", n?.difficulty ? new Date(n.difficulty.retargetAt).toLocaleDateString("id-ID", { day: "numeric", month: "short" }) : "–"],
            ].map(([k, v]) => (
              <div key={k} className="bg-panel px-4 py-3">
                <p className="text-[11.5px] text-fg-dim">{k}</p>
                <p className="font-mono text-[16px] font-semibold">{v}</p>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Sinyal siklus saat ini" meta="dari model di atas">
          {d ? (
            <ul className="divide-y divide-line/50">
              {MODELS.filter((m) => m.zones && m.latest).map((m) => {
                const v = m.latest!(d);
                const zone = v == null ? null : m.zones!.find(([limit]) => v < limit) ?? m.zones!.at(-1)!;
                return (
                  <li key={m.id}>
                    <button type="button" onClick={() => setModel(m.id)} className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-raised/50">
                      <span>{m.name}</span>
                      <span className="flex items-center gap-2">
                        <span className="font-mono">{v == null ? "–" : m.fmt!(v)}</span>
                        {zone && (
                          <span className="chip" style={{ color: zone[2] }}>
                            {zone[1]}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <SkeletonRows rows={5} />
          )}
        </Panel>
      </div>
    </div>
  );
}
