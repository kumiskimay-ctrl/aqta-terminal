"use client";

import { useMemo, useState } from "react";
import type { FundingBoard, FundingRow } from "@/app/api/derivs/funding/route";
import type { TrendingData } from "@/app/api/trending/route";
import { useApi } from "@/components/ui";
import { pct, price, usd } from "@/lib/format";

type Tab = "markets" | "favs" | "trending";
type Sort = "vol" | "chg" | "oi";

interface Ticker {
  price: number | null;
  open24h: number | null;
  high24h: number | null;
  low24h: number | null;
  longPct: number | null;
}

/** Panel kanan: daftar pasar perpetual (semua / favorit / trending) dan ringkasan simbol terpilih. */
export function MarketSidebar({
  coin,
  onPick,
  favs,
  toggleFav,
}: {
  coin: string;
  onPick: (c: string) => void;
  favs: string[];
  toggleFav: (c: string) => void;
}) {
  const [tab, setTab] = useState<Tab>("markets");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("vol");
  const { data: board } = useApi<FundingBoard>("/api/derivs/funding", 60_000);
  const { data: trend } = useApi<TrendingData>(tab === "trending" ? "/api/trending" : null, 300_000);
  const { data: tk } = useApi<Ticker & { at: number }>(`/api/derivs/ticker?coin=${encodeURIComponent(coin)}`, 30_000);

  const rows = useMemo(() => {
    const all = board?.rows ?? [];
    let list: FundingRow[];
    if (tab === "favs") list = all.filter((r) => favs.includes(r.coin));
    else if (tab === "trending") {
      const byCoin = new Map(all.map((r) => [r.coin, r]));
      const hot = (trend?.coins ?? []).map((c) => byCoin.get(c.symbol.toUpperCase())).filter((r): r is FundingRow => !!r);
      // Lengkapi dengan penggerak terbesar di antara 80 pasar paling likuid.
      const movers = [...all]
        .sort((a, b) => b.volTotal - a.volTotal)
        .slice(0, 80)
        .sort((a, b) => Math.abs(b.ch24h ?? 0) - Math.abs(a.ch24h ?? 0));
      list = [...new Set([...hot, ...movers])].slice(0, 30);
    } else list = all;
    if (q) list = list.filter((r) => r.coin.includes(q.toUpperCase()));
    if (tab !== "trending")
      list = [...list].sort((a, b) => (sort === "vol" ? b.volTotal - a.volTotal : sort === "oi" ? b.oiTotal - a.oiTotal : (b.ch24h ?? -1e9) - (a.ch24h ?? -1e9)));
    return list.slice(0, 200);
  }, [board, trend, tab, q, sort, favs]);

  const row = board?.rows.find((r) => r.coin === coin);
  const last = tk?.price ?? row?.price ?? null;
  const chg = tk?.open24h && last ? ((last - tk.open24h) / tk.open24h) * 100 : (row?.ch24h ?? null);
  const lo = tk?.low24h ?? null;
  const hi = tk?.high24h ?? null;
  const pos = lo != null && hi != null && last != null && hi > lo ? ((last - lo) / (hi - lo)) * 100 : null;
  const venues = row ? Object.entries(row.venues).filter(([, v]) => v) : [];

  const head = (id: Sort, label: string, cls = "") => (
    <button type="button" onClick={() => setSort(id)} className={`hover:text-fg ${sort === id ? "text-tick" : ""} ${cls}`}>
      {label}
      {sort === id ? " ↓" : ""}
    </button>
  );

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-line bg-panel">
      <div className="flex items-center gap-1 border-b border-line/70 p-1.5">
        {(
          [
            ["markets", "Pasar"],
            ["favs", "Favorit"],
            ["trending", "Trending"],
          ] as [Tab, string][]
        ).map(([id, l]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className="rounded-md px-2.5 py-1 text-[12px] text-fg-dim hover:text-fg aria-pressed:bg-raised aria-pressed:text-fg"
          >
            {l}
          </button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari" aria-label="Cari pasar" className="input ml-auto h-7 w-20 px-2 text-[12px] uppercase" />
      </div>
      <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 px-3 pt-1.5 pb-1 text-[10.5px] text-fg-faint">
        <span>Simbol</span>
        <span className="w-[74px] text-right">Harga</span>
        <span className="flex w-[92px] justify-end gap-1.5">
          {head("chg", "24j%")}
          <span>/</span>
          {head("vol", "Vol")}
        </span>
      </div>
      <div className="min-h-[180px] flex-1 overflow-y-auto">
        {!board && <p className="px-3 py-4 text-[12px] text-fg-dim">Memuat pasar…</p>}
        {board && rows.length === 0 && (
          <p className="px-3 py-4 text-[12px] text-fg-dim">{tab === "favs" ? "Klik ☆ di samping simbol untuk menambah favorit." : "Tidak ada hasil."}</p>
        )}
        {rows.map((r) => (
          <div
            key={r.coin}
            role="button"
            tabIndex={0}
            onClick={() => onPick(r.coin)}
            onKeyDown={(e) => e.key === "Enter" && onPick(r.coin)}
            className={`grid cursor-pointer grid-cols-[1fr_auto_auto] items-center gap-x-3 px-3 py-[5px] text-[12px] hover:bg-raised ${r.coin === coin ? "bg-raised" : ""}`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                aria-label={favs.includes(r.coin) ? "Hapus dari favorit" : "Tambah ke favorit"}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleFav(r.coin);
                }}
                className={favs.includes(r.coin) ? "text-tick" : "text-fg-faint hover:text-fg"}
              >
                {favs.includes(r.coin) ? "★" : "☆"}
              </button>
              <span className="truncate font-medium">{r.coin}</span>
              <span className="text-[10px] text-fg-faint">USDT</span>
            </span>
            <span className="w-[74px] text-right font-mono">{price(r.price)}</span>
            <span className="flex w-[92px] items-baseline justify-end gap-1.5 font-mono">
              <span className={(r.ch24h ?? 0) >= 0 ? "text-up" : "text-down"}>{pct(r.ch24h, 1)}</span>
              <span className="w-10 text-right text-[10.5px] text-fg-dim">{usd(r.volTotal).replace("$", "")}</span>
            </span>
          </div>
        ))}
      </div>

      {/* Ringkasan simbol terpilih */}
      <div className="border-t border-line/70 p-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-semibold">
            {coin}USDT <span className="text-[11px] font-normal text-fg-dim">perpetual</span>
          </span>
          <button type="button" onClick={() => toggleFav(coin)} className={favs.includes(coin) ? "text-tick" : "text-fg-faint hover:text-fg"} aria-label="Favorit">
            {favs.includes(coin) ? "★" : "☆"}
          </button>
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-[22px] font-semibold tracking-tight">{price(last)}</span>
          <span className={`font-mono text-[13px] ${(chg ?? 0) >= 0 ? "text-up" : "text-down"}`}>{pct(chg)}</span>
        </div>
        <div className="mt-3">
          <div className="flex justify-between text-[10.5px] text-fg-faint">
            <span>Rentang hari ini</span>
          </div>
          <div className="relative mt-1.5 h-1.5 rounded-full bg-gradient-to-r from-down/70 via-raised to-up/70">
            {pos != null && <span className="absolute -top-[3px] h-3 w-1 -translate-x-1/2 rounded bg-fg" style={{ left: `${Math.min(100, Math.max(0, pos))}%` }} />}
          </div>
          <div className="mt-1 flex justify-between font-mono text-[11px] text-fg-dim">
            <span>{price(lo)}</span>
            <span>{price(hi)}</span>
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[11.5px]">
          <div>
            <dt className="text-fg-faint">Volume 24j</dt>
            <dd className="font-mono">{usd(row?.volTotal)}</dd>
          </div>
          <div>
            <dt className="text-fg-faint">Open interest</dt>
            <dd className="font-mono">{usd(row?.oiTotal)}</dd>
          </div>
          <div>
            <dt className="text-fg-faint">Funding (rata-rata)</dt>
            <dd className={`font-mono ${(row?.fundingAvg ?? 0) >= 0 ? "text-up" : "text-down"}`}>{row?.fundingAvg != null ? `${(row.fundingAvg * 100).toFixed(4)}%` : "–"}</dd>
          </div>
          <div>
            <dt className="text-fg-faint">Rasio long/short 24j</dt>
            <dd className="font-mono">{tk?.longPct != null ? (tk.longPct / (100 - tk.longPct)).toFixed(2) : "–"}</dd>
          </div>
        </dl>
        {tk?.longPct != null && (
          <div className="mt-2">
            <div className="flex h-1.5 overflow-hidden rounded-full">
              <span className="bg-up" style={{ width: `${tk.longPct}%` }} />
              <span className="flex-1 bg-down" />
            </div>
            <div className="mt-1 flex justify-between font-mono text-[10.5px]">
              <span className="text-up">Long {tk.longPct.toFixed(1)}%</span>
              <span className="text-down">Short {(100 - tk.longPct).toFixed(1)}%</span>
            </div>
          </div>
        )}
        {venues.length > 0 && (
          <table className="mt-3 w-full text-[11px]">
            <thead className="text-fg-faint">
              <tr>
                <th className="text-left font-normal">Bursa</th>
                <th className="text-right font-normal">Funding</th>
                <th className="text-right font-normal">OI</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {venues.map(([v, x]) => (
                <tr key={v}>
                  <td className="py-0.5 font-sans text-fg-dim">{v}</td>
                  <td className={`text-right ${(x?.funding ?? 0) >= 0 ? "text-up" : "text-down"}`}>{x?.funding != null ? `${(x.funding * 100).toFixed(4)}%` : "–"}</td>
                  <td className="text-right">{usd(x?.oiUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </aside>
  );
}
