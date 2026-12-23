"use client";

import { useMemo, useState } from "react";
import type { IdxData, IdxRow } from "@/app/api/idx/route";
import { Treemap } from "@/components/Treemap";
import { CoinIcon, DataTable, Delta, Kpi, Notice, Panel, Pills, SkeletonRows, freshness, useApi, type Column } from "@/components/ui";
import { pct } from "@/lib/format";
import { useTerminal } from "@/lib/store";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const idr = new Intl.NumberFormat("id-ID", { notation: "compact", maximumFractionDigits: 2 });
const rp = (n: number | null) => (n == null ? "–" : `Rp${idr.format(n)}`);

type View = "table" | "heatmap";
type Screen = "all" | "lq" | "up" | "down" | "ara" | "arb" | "value" | "div" | "oversold" | "rvol";
const SCREENS: [Screen, string][] = [
  ["all", "Semua"],
  ["lq", "Big cap (>Rp10T)"],
  ["up", "Top gainers"],
  ["down", "Top losers"],
  ["ara", "Mendekati ARA"],
  ["arb", "Mendekati ARB"],
  ["value", "Nilai transaksi"],
  ["div", "Dividen > 5%"],
  ["oversold", "RSI < 30"],
  ["rvol", "Volume tak biasa"],
];

function rating(r: number | null) {
  if (r == null) return <span className="text-fg-faint">–</span>;
  const [label, cls] =
    r > 0.5 ? ["Strong buy", "text-up"] : r > 0.1 ? ["Buy", "text-up"] : r >= -0.1 ? ["Netral", "text-fg-dim"] : r >= -0.5 ? ["Sell", "text-down"] : ["Strong sell", "text-down"];
  return <span className={`chip ${cls}`}>{label}</span>;
}

/** Screener semua saham IDX: tabel lengkap atau heatmap per market cap. */
export function IdxScreener() {
  const { data, error } = useApi<IdxData>("/api/idx", 120_000);
  const { run } = useTerminal();
  const router = useRouter();
  const [view, setView] = useState<View>("table");
  const [screen, setScreen] = useState<Screen>("all");
  const [sector, setSector] = useState("Semua");
  const [query, setQuery] = useState("");

  const sectors = useMemo(() => ["Semua", ...new Set((data?.rows ?? []).map((r) => r.sector).filter(Boolean) as string[])].sort(), [data]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = (data?.rows ?? []).filter((r) => {
      if (q && !r.code.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q)) return false;
      if (sector !== "Semua" && r.sector !== sector) return false;
      const ch = r.ch ?? 0;
      switch (screen) {
        case "lq":
          return (r.mcap ?? 0) > 10e12;
        case "up":
          return ch > 0;
        case "down":
          return ch < 0;
        case "ara":
          return ch >= 15;
        case "arb":
          return ch <= -10;
        case "div":
          return (r.dy ?? 0) > 5;
        case "oversold":
          return r.rsi != null && r.rsi < 30;
        case "rvol":
          return (r.rvol ?? 0) > 2.5 && (r.value ?? 0) > 1e9;
        default:
          return true;
      }
    });
    if (screen === "up") list = [...list].sort((a, b) => (b.ch ?? 0) - (a.ch ?? 0));
    if (screen === "down") list = [...list].sort((a, b) => (a.ch ?? 0) - (b.ch ?? 0));
    if (screen === "value") list = [...list].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    return list;
  }, [data, query, screen, sector]);

  const breadth = useMemo(() => {
    const all = data?.rows ?? [];
    return {
      up: all.filter((r) => (r.ch ?? 0) > 0).length,
      down: all.filter((r) => (r.ch ?? 0) < 0).length,
      flat: all.filter((r) => (r.ch ?? 0) === 0).length,
      value: all.reduce((a, r) => a + (r.value ?? 0), 0),
      mcap: all.reduce((a, r) => a + (r.mcap ?? 0), 0),
    };
  }, [data]);

  const open = (r: IdxRow) => {
    run({ type: "setTicker", symbol: `${r.code}.JK` });
    router.push("/charts");
  };

  const inStocks = usePathname().startsWith("/stocks");
  const columns: Column<IdxRow>[] = [
    {
      key: "code",
      label: "Saham",
      sticky: true,
      value: (r) => r.code,
      render: (r) => (
        <span className="flex items-center gap-2.5">
          <CoinIcon src={r.logo} symbol={r.code} size={22} />
          <span className="min-w-0">
            <span className="block font-mono font-semibold">{r.code}</span>
            <span className="block max-w-48 truncate text-[11px] text-fg-dim">{r.name.replace(/^PT\s+/i, "")}</span>
          </span>
        </span>
      ),
    },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => r.price?.toLocaleString("id-ID") ?? "–" },
    { key: "ch", label: "Hari ini", align: "right", value: (r) => r.ch, render: (r) => <Delta value={r.ch} /> },
    { key: "w1", label: "1 mgg", align: "right", value: (r) => r.w1, render: (r) => <Delta value={r.w1} /> },
    { key: "m1", label: "1 bln", align: "right", value: (r) => r.m1, render: (r) => <Delta value={r.m1} /> },
    { key: "ytd", label: "YTD", align: "right", value: (r) => r.ytd, render: (r) => <Delta value={r.ytd} /> },
    { key: "y1", label: "1 thn", align: "right", value: (r) => r.y1, render: (r) => <Delta value={r.y1} /> },
    { key: "value", label: "Nilai", align: "right", value: (r) => r.value, render: (r) => rp(r.value) },
    { key: "rvol", label: "Rel. vol", align: "right", value: (r) => r.rvol, render: (r) => (r.rvol != null ? `${r.rvol.toFixed(2)}x` : "–") },
    { key: "mcap", label: "Market cap", align: "right", value: (r) => r.mcap, render: (r) => rp(r.mcap) },
    { key: "pe", label: "P/E", align: "right", value: (r) => r.pe, render: (r) => r.pe?.toFixed(1) ?? "–" },
    { key: "pb", label: "P/B", align: "right", value: (r) => r.pb, render: (r) => r.pb?.toFixed(2) ?? "–" },
    { key: "dy", label: "Div. yield", align: "right", value: (r) => r.dy, render: (r) => (r.dy != null ? `${r.dy.toFixed(2)}%` : "–") },
    { key: "rsi", label: "RSI", align: "right", value: (r) => r.rsi, render: (r) => r.rsi?.toFixed(0) ?? "–" },
    { key: "rating", label: "Teknikal", value: (r) => r.rating, render: (r) => rating(r.rating) },
    { key: "sector", label: "Sektor", value: (r) => r.sector, className: "text-fg-dim" },
    ...(inStocks ? [{ key: "detail", label: "Analisis", value: (r: IdxRow) => r.code, render: (r: IdxRow) => <Link href={`/stocks?tab=detail&kode=${r.code}`} onClick={(e) => e.stopPropagation()} className="text-tick underline-offset-2 hover:underline">Detail</Link> } as Column<IdxRow>] : []),
  ];

  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Saham naik / turun / tetap" value={<><span className="text-up">{breadth.up}</span> / <span className="text-down">{breadth.down}</span> / {breadth.flat}</>} />
        <Kpi label="Nilai transaksi hari ini" value={rp(breadth.value)} />
        <Kpi label="Kapitalisasi pasar" value={rp(breadth.mcap)} />
        <Kpi label="Jumlah emiten" value={data?.rows.length ?? "–"} sub="Data tertunda ±10 menit" />
      </div>
      <Panel title="Screener saham IDX" meta={`${rows.length} saham · ${freshness(data, error)}`} className="min-h-[70dvh] flex-1">
        <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2.5">
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <Pills
              options={[
                ["table", "Tabel"],
                ["heatmap", "Heatmap"],
              ]}
              value={view}
              onChange={setView}
            />
            <select value={sector} onChange={(e) => setSector(e.target.value)} className="input h-8 md:w-56" aria-label="Sektor">
              {sectors.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari kode atau nama…" className="input h-8 md:ml-auto md:w-56" />
          </div>
          <Pills options={SCREENS} value={screen} onChange={setScreen} />
        </div>
        {error && !data ? (
          <Notice error>Screener IDX gagal dimuat: {error}</Notice>
        ) : !data ? (
          <SkeletonRows rows={12} />
        ) : view === "table" ? (
          <DataTable rows={rows} columns={columns} rowKey={(r) => r.code} onSelect={open} initialSort={screen === "all" ? { key: "mcap", dir: -1 } : undefined} />
        ) : (
          <div className="p-2">
            <Treemap
              items={rows.slice(0, 100).map((r) => ({ id: r.code, weight: Math.sqrt(r.mcap ?? 0), value: r.mcap ?? 0, change: r.ch, label: r.code, sub: r.price?.toLocaleString("id-ID") }))}
              range={7}
              groupSmall={0.007}
              format={(n) => pct(n)}
              onSelect={(it) => {
                const r = rows.find((x) => x.code === it.id);
                if (r) open(r);
              }}
              className="h-[65dvh] min-h-[420px] rounded-xl"
            />
            <p className="mt-2 text-center text-[11px] text-fg-faint">Luas kotak mengikuti nilai pasar (diperhalus agar saham kecil tetap terbaca); saham yang terlalu kecil digabung di "Lainnya". Klik kotak untuk membuka chart.</p>
          </div>
        )}
      </Panel>
    </div>
  );
}
