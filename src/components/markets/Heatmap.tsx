"use client";

import { useMemo, useState } from "react";
import { Treemap, heatColor } from "@/components/Treemap";
import { Notice, Panel, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { pct, usd } from "@/lib/format";
import type { MarketRow, MarketsData } from "@/lib/types";
import { useCoinNav } from "./useCoinNav";

type Period = "ch1h" | "ch24h" | "ch7d" | "ch30d" | "ch1y";
type Size = "mcap" | "volume";
type Count = "50" | "100" | "200" | "300";

const PERIODS: [Period, string][] = [
  ["ch1h", "1 jam"],
  ["ch24h", "24 jam"],
  ["ch7d", "7 hari"],
  ["ch30d", "30 hari"],
  ["ch1y", "1 tahun"],
];
const RANGE: Record<Period, number> = { ch1h: 2, ch24h: 8, ch7d: 15, ch30d: 30, ch1y: 100 };
const STABLE = /^(usdt|usdc|dai|usde|usds|fdusd|pyusd|usd1|tusd|usdd|frax|gusd|usdp|rlusd|usdtb|bfusd|susds|susde)$/i;

/** Heatmap pasar: luas kotak = market cap atau volume, warna = perubahan harga. */
export function Heatmap() {
  const { data, error } = useApi<MarketsData>("/api/markets", 90_000);
  const open = useCoinNav();
  const [period, setPeriod] = useState<Period>("ch24h");
  const [size, setSize] = useState<Size>("mcap");
  const [count, setCount] = useState<Count>("100");
  const [hideStable, setHideStable] = useState(true);

  const byId = useMemo(() => new Map((data?.coins ?? []).map((c) => [c.id, c])), [data]);
  const items = useMemo(
    () =>
      (data?.coins ?? [])
        .filter((c) => !hideStable || !STABLE.test(c.symbol))
        .slice(0, Number(count))
        .map((c: MarketRow) => ({
          id: c.id,
          weight: (size === "mcap" ? c.mcap : c.volume) ?? 0,
          change: (c[period] as number | null | undefined) ?? null,
          label: c.symbol.toUpperCase(),
          sub: `$${c.price != null ? (c.price >= 1 ? c.price.toLocaleString("en-US", { maximumFractionDigits: 2 }) : c.price.toPrecision(3)) : "–"}`,
          image: c.image,
        })),
    [data, size, period, count, hideStable],
  );

  const stats = useMemo(() => {
    const ch = items.map((i) => i.change).filter((v): v is number => v != null);
    const up = ch.filter((v) => v > 0).length;
    return { up, down: ch.length - up, avg: ch.length ? ch.reduce((a, b) => a + b, 0) / ch.length : null };
  }, [items]);

  return (
    <Panel
      title="Heatmap kripto"
      meta={
        <>
          <span className="text-up">{stats.up} naik</span> · <span className="text-down">{stats.down} turun</span> · rata-rata {pct(stats.avg)} ·{" "}
          {freshness(data, error)}
        </>
      }
      className="flex-1"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/70 px-3 py-2.5">
        <Pills options={PERIODS} value={period} onChange={setPeriod} />
        <Pills
          options={[
            ["mcap", "Ukuran: Market cap"],
            ["volume", "Ukuran: Volume"],
          ]}
          value={size}
          onChange={setSize}
        />
        <Pills
          options={[
            ["50", "Top 50"],
            ["100", "Top 100"],
            ["200", "Top 200"],
            ["300", "Top 300"],
          ]}
          value={count}
          onChange={setCount}
        />
        <label className="flex items-center gap-2 text-[12px] text-fg-dim">
          <input type="checkbox" checked={hideStable} onChange={(e) => setHideStable(e.target.checked)} className="accent-[var(--color-tick)]" />
          Sembunyikan stablecoin
        </label>
      </div>
      {error && !data ? (
        <Notice error>CoinGecko gagal dimuat: {error}</Notice>
      ) : !data ? (
        <SkeletonRows rows={10} />
      ) : (
        <div className="p-2">
          <Treemap
            items={items}
            range={RANGE[period]}
            format={(n) => pct(n)}
            onSelect={(it) => {
              const c = byId.get(it.id);
              if (c) open(c);
            }}
            className="h-[65dvh] min-h-[420px] rounded-xl lg:h-[calc(100dvh-15rem)]"
          />
          <div className="mt-2 flex items-center justify-center gap-1 text-[10.5px] text-fg-dim">
            {[-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((k) => (
              <span key={k} className="flex flex-col items-center gap-0.5">
                <span className="h-2.5 w-10 rounded-sm" style={{ background: heatColor(k * RANGE[period], RANGE[period]) }} />
                {pct(k * RANGE[period], 0)}
              </span>
            ))}
          </div>
          <p className="mt-1 text-center text-[11px] text-fg-faint">Total {usd(items.reduce((a, b) => a + b.weight, 0))} {size === "mcap" ? "market cap" : "volume 24j"} ditampilkan</p>
        </div>
      )}
    </Panel>
  );
}
