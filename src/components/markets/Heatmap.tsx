"use client";

import { useMemo, useState } from "react";
import { Treemap, heatColor } from "@/components/Treemap";
import { CoinIcon, Notice, Panel, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { pct, price, tone, usd } from "@/lib/format";
import type { MarketRow, MarketsData } from "@/lib/types";
import { useCoinNav } from "./useCoinNav";

type Period = "ch1h" | "ch24h" | "ch7d" | "ch30d" | "ch1y";
type Size = "mcap" | "volume";
type Count = "50" | "100" | "200" | "300";
type Model = "map" | "grid" | "bubble" | "board";
type Scale = "sqrt" | "linear";

const PERIODS: [Period, string][] = [
  ["ch1h", "1 jam"],
  ["ch24h", "24 jam"],
  ["ch7d", "7 hari"],
  ["ch30d", "30 hari"],
  ["ch1y", "1 tahun"],
];
const MODELS: [Model, string][] = [
  ["map", "Peta"],
  ["grid", "Kotak"],
  ["bubble", "Gelembung"],
  ["board", "Papan"],
];
const RANGE: Record<Period, number> = { ch1h: 2, ch24h: 8, ch7d: 15, ch30d: 30, ch1y: 100 };
const STABLE = /^(usdt|usdc|dai|usde|usds|fdusd|pyusd|usd1|tusd|usdd|frax|gusd|usdp|rlusd|usdtb|bfusd|susds|susde)$/i;

interface Cell {
  coin: MarketRow;
  value: number;
  change: number | null;
}

/** Heatmap pasar dengan empat model tampilan: Peta (treemap), Kotak, Gelembung, dan Papan (penguat vs pelemah). */
export function Heatmap() {
  const { data, error } = useApi<MarketsData>("/api/markets", 90_000);
  const open = useCoinNav();
  const [model, setModel] = useState<Model>("map");
  const [period, setPeriod] = useState<Period>("ch24h");
  const [size, setSize] = useState<Size>("mcap");
  const [count, setCount] = useState<Count>("100");
  const [scale, setScale] = useState<Scale>("sqrt");
  const [hideStable, setHideStable] = useState(true);

  const cells = useMemo<Cell[]>(
    () =>
      (data?.coins ?? [])
        .filter((c) => !hideStable || !STABLE.test(c.symbol))
        .slice(0, Number(count))
        .map((c) => ({ coin: c, value: (size === "mcap" ? c.mcap : c.volume) ?? 0, change: (c[period] as number | null | undefined) ?? null }))
        .filter((c) => c.value > 0),
    [data, size, period, count, hideStable],
  );

  const stats = useMemo(() => {
    const ch = cells.map((c) => c.change).filter((v): v is number => v != null);
    const up = ch.filter((v) => v > 0).length;
    return { up, down: ch.length - up, avg: ch.length ? ch.reduce((a, b) => a + b, 0) / ch.length : null };
  }, [cells]);

  const byId = useMemo(() => new Map(cells.map((c) => [c.coin.id, c.coin])), [cells]);
  const range = RANGE[period];
  const topValue = Math.max(...cells.map((c) => c.value), 1);

  return (
    <Panel
      title="Heatmap kripto"
      meta={
        <>
          <span className="text-up">{stats.up} naik</span> · <span className="text-down">{stats.down} turun</span> · rata-rata {pct(stats.avg)} · {freshness(data, error)}
        </>
      }
      className="flex-1"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/70 px-3 py-2.5">
        <Pills options={MODELS} value={model} onChange={setModel} />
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
        {model === "map" && (
          <Pills
            options={[
              ["sqrt", "Skala: Seimbang"],
              ["linear", "Skala: Asli"],
            ]}
            value={scale}
            onChange={setScale}
          />
        )}
        <label className="flex items-center gap-2 text-[12px] text-fg-dim">
          <input type="checkbox" checked={hideStable} onChange={(e) => setHideStable(e.target.checked)} className="accent-[var(--color-tick)]" />
          Sembunyikan stablecoin
        </label>
      </div>

      {error && !data ? (
        <Notice error>Data pasar belum bisa dimuat. Coba lagi sebentar lagi.</Notice>
      ) : !data ? (
        <SkeletonRows rows={10} />
      ) : (
        <div className="p-2">
          {model === "map" && (
            <>
              <Treemap
                items={cells.map((c) => ({
                  id: c.coin.id,
                  weight: scale === "sqrt" ? Math.sqrt(c.value) : c.value,
                  value: c.value,
                  change: c.change,
                  label: c.coin.symbol.toUpperCase(),
                  sub: `$${price(c.coin.price)}`,
                  image: c.coin.image,
                }))}
                range={range}
                groupSmall={scale === "sqrt" ? 0.004 : 0.01}
                format={(n) => pct(n)}
                onSelect={(it) => {
                  const c = byId.get(it.id);
                  if (c) open(c);
                }}
                className="h-[65dvh] min-h-[420px] rounded-xl lg:h-[calc(100dvh-15rem)]"
              />
              <p className="mt-2 text-center text-[11px] text-fg-faint">
                {scale === "sqrt" ? "Luas kotak memakai akar kuadrat agar koin kecil tetap terbaca; pangsa di tooltip tetap angka asli." : "Luas kotak sebanding dengan nilai asli."}
              </p>
            </>
          )}

          {model === "grid" && (
            <div className="max-h-[calc(100dvh-14rem)] min-h-[420px] overflow-y-auto">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-1.5">
                {cells.map((c) => (
                  <button
                    key={c.coin.id}
                    type="button"
                    onClick={() => open(c.coin)}
                    title={`${c.coin.name} · ${usd(c.value)}`}
                    className="flex flex-col items-center gap-1 rounded-lg px-1.5 py-2.5 text-center text-white outline-none ring-1 ring-inset ring-white/5 transition hover:brightness-125 focus-visible:ring-2 focus-visible:ring-tick"
                    style={{ background: heatColor(c.change, range) }}
                  >
                    <CoinIcon src={c.coin.image} symbol={c.coin.symbol} size={22} />
                    <span className="text-[13px] font-semibold leading-none">{c.coin.symbol.toUpperCase()}</span>
                    <span className="font-mono text-[12px] leading-none">{pct(c.change)}</span>
                    <span className="font-mono text-[10.5px] leading-none opacity-70">${price(c.coin.price)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {model === "bubble" && (
            <div className="flex max-h-[calc(100dvh-14rem)] min-h-[420px] flex-wrap content-start items-center justify-center gap-1.5 overflow-y-auto py-2">
              {cells.slice(0, 120).map((c) => {
                const d = Math.round(40 + Math.sqrt(Math.sqrt(c.value / topValue)) * 100);
                return (
                  <button
                    key={c.coin.id}
                    type="button"
                    onClick={() => open(c.coin)}
                    title={`${c.coin.name} · ${usd(c.value)} · ${pct(c.change)}`}
                    className="flex flex-col items-center justify-center overflow-hidden rounded-full border-2 text-center leading-tight text-white outline-none transition hover:brightness-125 focus-visible:ring-2 focus-visible:ring-tick"
                    style={{ width: d, height: d, background: `color-mix(in srgb, ${heatColor(c.change, range)} 70%, transparent)`, borderColor: heatColor(c.change, range) }}
                  >
                    {d >= 78 && <CoinIcon src={c.coin.image} symbol={c.coin.symbol} size={Math.round(d * 0.24)} />}
                    {d >= 52 && <span className="font-semibold" style={{ fontSize: Math.max(10, d * 0.17) }}>{c.coin.symbol.toUpperCase()}</span>}
                    {d >= 60 && <span className="font-mono" style={{ fontSize: Math.max(9, d * 0.13) }}>{pct(c.change, 1)}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {model === "board" && <Board cells={cells} range={range} open={open} />}

          <div className="mt-2 flex items-center justify-center gap-1 text-[10.5px] text-fg-dim">
            {[-1, -0.66, -0.33, 0, 0.33, 0.66, 1].map((k) => (
              <span key={k} className="flex flex-col items-center gap-0.5">
                <span className="h-2.5 w-10 rounded-sm" style={{ background: heatColor(k * range, range) }} />
                {pct(k * range, 0)}
              </span>
            ))}
          </div>
          <p className="mt-1 text-center text-[11px] text-fg-faint">
            {cells.length} koin · total {usd(cells.reduce((a, b) => a + b.value, 0))} {size === "mcap" ? "market cap" : "volume 24j"} ditampilkan
          </p>
        </div>
      )}
    </Panel>
  );
}

/** Papan: dua kolom penguat dan pelemah, dengan batang sepanjang besar perubahan. */
function Board({ cells, range, open }: { cells: Cell[]; range: number; open: (c: MarketRow) => void }) {
  const ranked = cells.filter((c) => c.change != null).sort((a, b) => (b.change ?? 0) - (a.change ?? 0));
  const top = ranked.filter((c) => (c.change ?? 0) > 0).slice(0, 15);
  const bottom = ranked.filter((c) => (c.change ?? 0) < 0).slice(-15).reverse();
  const max = Math.max(...ranked.map((c) => Math.abs(c.change ?? 0)), 0.01);
  const col = (title: string, list: Cell[]) => (
    <div className="rounded-2xl border border-line/40 bg-raised/40 p-3">
      <p className="mb-1 text-[12px] font-semibold text-fg-dim">{title}</p>
      {list.length === 0 && <p className="py-6 text-center text-[12px] text-fg-faint">Tidak ada koin.</p>}
      {list.map((c) => (
        <button key={c.coin.id} type="button" onClick={() => open(c.coin)} className="grid w-full grid-cols-[minmax(80px,120px)_1fr_64px] items-center gap-3 rounded-md px-1 py-1.5 text-left transition hover:bg-hover">
          <span className="flex items-center gap-2 text-[13px] font-medium">
            <CoinIcon src={c.coin.image} symbol={c.coin.symbol} size={18} />
            {c.coin.symbol.toUpperCase()}
          </span>
          <span className="h-2 rounded-full bg-line">
            <span className="block h-full rounded-full" style={{ width: `${(Math.abs(c.change ?? 0) / max) * 100}%`, background: heatColor(c.change, range) }} />
          </span>
          <span className={`text-right font-mono text-[12px] ${tone(c.change)}`}>{pct(c.change)}</span>
        </button>
      ))}
    </div>
  );
  return (
    <div className="grid gap-2 md:grid-cols-2">
      {col("Penguat teratas", top)}
      {col("Pelemah teratas", bottom)}
    </div>
  );
}
