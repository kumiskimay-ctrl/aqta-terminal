"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { MemesData } from "@/app/api/memes/route";
import type { WhaleData } from "@/app/api/whales/route";
import { ago } from "@/components/alerts/time";
import { ChartPanel } from "@/components/ChartPanel";
import { Watchlist } from "@/components/ContextPanel";
import { Icon } from "@/components/icons";
import { useCoinNav } from "@/components/markets/useCoinNav";
import { NewsPanel } from "@/components/NewsPanel";
import { CoinIcon, Delta, MiniSpark, Notice, Panel, Pills, SkeletonRows, freshness, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";
import { MODULES } from "@/lib/modules";
import type { MarketsData } from "@/lib/types";

const HERO = ["bitcoin", "ethereum", "solana", "binancecoin", "ripple", "hyperliquid"];

function Movers({ data }: { data: MarketsData | null }) {
  const [dir, setDir] = useState<"up" | "down">("up");
  const nav = useCoinNav();
  const rows = useMemo(() => {
    const list = (data?.coins ?? []).filter((c) => c.ch24h != null && (c.volume ?? 0) > 2_000_000);
    list.sort((a, b) => (dir === "up" ? b.ch24h! - a.ch24h! : a.ch24h! - b.ch24h!));
    return list.slice(0, 8);
  }, [data, dir]);
  return (
    <Panel
      title="Penggerak 24 jam"
      meta={
        <Pills
          options={[
            ["up", "Naik"],
            ["down", "Turun"],
          ]}
          value={dir}
          onChange={setDir}
        />
      }
    >
      {!data ? (
        <SkeletonRows rows={6} />
      ) : (
        <ul>
          {rows.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => nav(c)} className="flex w-full items-center gap-2.5 border-t border-line/40 px-3 py-2 text-left transition first:border-0 hover:bg-hover">
                <CoinIcon src={c.image} symbol={c.symbol} size={22} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold uppercase">{c.symbol}</span>
                  <span className="block truncate text-[11px] text-fg-dim">{c.name}</span>
                </span>
                <span className="text-right">
                  <span className="block font-mono">${price(c.price)}</span>
                  <Delta value={c.ch24h} className="text-[11.5px]" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function WhaleTape() {
  const { data, error } = useApi<WhaleData>("/api/whales", 30_000);
  const events = (data?.events ?? []).slice(0, 9);
  const tone = (s: string) => (s === "long" || s === "buy" ? "text-up" : s === "short" || s === "sell" ? "text-down" : "text-wallet");
  return (
    <Panel
      title="Whale live"
      meta={
        <Link href="/alerts" className="text-tick hover:underline">
          Lihat semua →
        </Link>
      }
      className="h-[460px]"
    >
      {!data && !error && <SkeletonRows rows={7} />}
      {error && !data && <Notice error>{error}</Notice>}
      {data && !events.length && <Notice>{data.warming ? "Pemantauan whale baru dimulai, event pertama muncul dalam ±1 menit." : "Belum ada event besar."}</Notice>}
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {events.map((e) => (
          <li key={e.id} className="border-t border-line/40 px-3 py-2 first:border-0">
            <div className="flex items-center gap-2">
              <span className={`font-mono text-[11px] font-semibold uppercase ${tone(e.side)}`}>{e.side}</span>
              <span className="font-semibold">{e.coin}</span>
              <span className="ml-auto font-mono font-semibold">{usd(e.usd)}</span>
            </div>
            <div className="flex items-center gap-2 text-[11.5px] text-fg-dim">
              <span className="truncate">{e.title}</span>
              <span className="ml-auto shrink-0">{ago(e.t)}</span>
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function MemeTape() {
  const { data, error } = useApi<MemesData>("/api/memes", 60_000);
  const list = (data?.signals ?? []).slice(0, 8);
  return (
    <Panel
      title="Radar memecoin"
      meta={
        <Link href="/alerts?tab=memes" className="text-tick hover:underline">
          Lihat semua →
        </Link>
      }
      className="h-[460px]"
    >
      {!data && !error && <SkeletonRows rows={7} />}
      {error && !data && <Notice error>{error}</Notice>}
      <ul className="min-h-0 flex-1 overflow-y-auto">
        {list.map((s) => {
          const ring = s.score >= 70 ? "text-up" : s.score >= 45 ? "text-tick" : "text-fg-dim";
          return (
            <li key={s.key}>
              <Link
                href={`/dex?net=${encodeURIComponent(s.chain)}&addr=${encodeURIComponent(s.pair)}`}
                className="flex items-center gap-2.5 border-t border-line/40 px-3 py-2 transition first:border-0 hover:bg-hover"
              >
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-current font-mono text-[12px] font-bold ${ring}`}>{s.score}</span>
                <CoinIcon src={s.image} symbol={s.symbol} size={22} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.symbol}</span>
                  <span className="block truncate text-[11px] text-fg-dim">
                    {s.chain} · mc {usd(s.mcap)} · liq {usd(s.liquidity)}
                  </span>
                </span>
                <Delta value={s.ch1h} className="text-[11.5px]" />
              </Link>
            </li>
          );
        })}
      </ul>
      {data && <p className="border-t border-line/70 px-3 py-1.5 text-[10.5px] text-fg-dim">Skor = momentum, tekanan beli, likuiditas, umur. Sangat berisiko. {freshness(data, error)}</p>}
    </Panel>
  );
}

/** Launchpad: ringkasan pasar, chart aktif, watchlist, penggerak, whale, memecoin, berita, dan pintu ke semua modul. */
export default function LaunchpadPage() {
  const { data } = useApi<MarketsData>("/api/markets", 60_000);
  const nav = useCoinNav();
  const hero = HERO.map((id) => data?.coins.find((c) => c.id === id)).filter((c) => !!c);
  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <div className="no-scrollbar -mx-3 flex gap-3 overflow-x-auto px-3 sm:mx-0 sm:grid sm:grid-cols-3 sm:px-0 xl:grid-cols-6">
        {hero.length
          ? hero.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => nav(c)}
                className="panel group relative min-w-[170px] overflow-hidden px-3.5 py-3 text-left transition hover:border-tick/40"
              >
                <div className="flex items-center gap-2">
                  <CoinIcon src={c.image} symbol={c.symbol} size={22} />
                  <span className="font-semibold uppercase">{c.symbol}</span>
                  <Delta value={c.ch24h} className="ml-auto text-[11.5px]" />
                </div>
                <p className="mt-1.5 font-mono text-[18px] font-semibold tracking-tight">${price(c.price)}</p>
                <div className="mt-1 opacity-80 transition group-hover:opacity-100">
                  <MiniSpark values={c.spark} width={150} height={30} />
                </div>
              </button>
            ))
          : Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-[118px] min-w-[170px] rounded-2xl" />)}
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_340px]">
        <ChartPanel className="h-[62dvh] min-h-[420px] xl:h-[560px]" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:flex xl:h-[560px] xl:flex-col">
          <div className="flex min-h-[220px] flex-col xl:max-h-[250px]">
            <Watchlist />
          </div>
          <div className="min-h-0 overflow-hidden xl:flex-1 [&>section]:h-full">
            <Movers data={data} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
        <WhaleTape />
        <MemeTape />
        <div className="h-[460px] lg:col-span-2 2xl:col-span-1">
          <NewsPanel />
        </div>
      </div>

      <section aria-label="Semua modul">
        <h2 className="mb-2 px-1 text-[12px] font-medium tracking-wide text-fg-dim uppercase">Semua modul</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {MODULES.slice(1).map((m, i) => (
            <Link key={m.href} href={m.href} className="panel group flex items-start gap-3 p-3.5 transition hover:border-tick/40">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-raised text-tick transition group-hover:bg-tick group-hover:text-canvas">
                <Icon name={m.icon} size={18} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-semibold">
                  {m.name}
                  {i + 1 < 10 && <kbd className="hidden rounded border border-line px-1 font-mono text-[10px] text-fg-dim sm:inline">{(i + 2) % 10}</kbd>}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-snug text-fg-dim">{m.desc}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
