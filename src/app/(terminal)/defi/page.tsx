"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import type { FundData, FundRow } from "@/app/api/defi/fundamentals/route";
import type { ProtocolDetail } from "@/app/api/defi/protocol/route";
import type { YieldData, YieldRow } from "@/app/api/defi/yields/route";
import { Icon } from "@/components/icons";
import { LwChart } from "@/components/LwChart";
import { RankBars } from "@/components/RankBars";
import { PageIntro, CoinIcon, DataTable, Delta, Kpi, Notice, Panel, Pills, SkeletonRows, Tabs, freshness, useApi, type Column } from "@/components/ui";
import { pct, price, usd } from "@/lib/format";
import type { DefiData } from "@/lib/types";


type Tab = "overview" | "fund" | "protocol" | "yields" | "stables" | "dex";
const TABS: [Tab, string][] = [
  ["overview", "Ringkasan & TVL"],
  ["fund", "Fees, revenue & valuasi"],
  ["protocol", "Detail protokol"],
  ["yields", "Yield"],
  ["stables", "Stablecoin"],
  ["dex", "Volume DEX"],
];

type DefiProtocol = DefiData["protocols"][number];

function Overview({ onOpen }: { onOpen: (slug: string) => void }) {
  const { data, error } = useApi<DefiData>("/api/defi", 120_000);
  const [cat, setCat] = useState("Semua");
  const cats = useMemo(() => ["Semua", ...[...new Set((data?.protocols ?? []).map((p) => p.category))].slice(0, 14)], [data]);
  const protos = useMemo(() => (data?.protocols ?? []).filter((p) => cat === "Semua" || p.category === cat), [data, cat]);
  const cols: Column<DefiProtocol>[] = [
    { key: "name", label: "Protokol", sticky: true, value: (r) => r.name, render: (r) => <span className="font-medium">{r.name}</span> },
    { key: "category", label: "Kategori", value: (r) => r.category, render: (r) => <span className="chip">{r.category}</span> },
    { key: "tvl", label: "TVL", align: "right", value: (r) => r.tvl, render: (r) => usd(r.tvl) },
    { key: "ch1d", label: "1h", align: "right", value: (r) => r.ch1d, render: (r) => <Delta value={r.ch1d} /> },
    { key: "ch7d", label: "7h", align: "right", value: (r) => r.ch7d, render: (r) => <Delta value={r.ch7d} /> },
    { key: "chains", label: "Chain", align: "right", value: (r) => r.chains },
  ];
  if (error && !data) return <Notice error>{error}</Notice>;
  if (!data) return <SkeletonRows rows={10} />;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="TVL DeFi" value={usd(data.totals.tvl)} accent="text-tick" />
        <Kpi label="Supply stablecoin" value={usd(data.totals.stables)} />
        <Kpi label="Volume DEX 24j" value={usd(data.totals.dex24h)} />
        <Kpi label="Fees 24j" value={usd(data.totals.fees24h)} />
      </div>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Panel title="TVL per chain" meta={freshness(data, error)}>
          <div className="p-2">
            <RankBars items={data.chains.slice(0, 40).map((c) => ({ id: c.name, label: c.name, value: c.tvl }))} format={usd} valueLabel="TVL" top={12} />
            <p className="px-3 pb-1 pt-1 text-xs text-fg-faint">Diperbarui otomatis tiap 2 menit. Arahkan kursor ke baris untuk detail.</p>
          </div>
        </Panel>
        <Panel title="Protokol berdasarkan TVL" meta={`${protos.length} protokol`} className="max-h-[520px] xl:h-[640px] xl:max-h-none">
          <div className="border-b border-line/70 px-3 py-2">
            <Pills options={cats.map((c) => [c, c] as [string, string])} value={cat} onChange={setCat} />
          </div>
          <DataTable rows={protos} columns={cols} rowKey={(r) => r.slug} onSelect={(r) => onOpen(r.slug)} />
        </Panel>
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Panel title="Fees 24 jam" meta={`Total ${usd(data.totals.fees24h)}`}>
          <div className="p-2"><RankBars top={8} items={data.fees.slice(0, 40).map((f) => ({ id: f.name, label: f.name, sub: f.category, value: f.fees24h }))} format={usd} valueLabel="Fees" /></div>
        </Panel>
        <Panel title="Stablecoin teratas" meta={`Total ${usd(data.totals.stables)}`}>
          <div className="p-2"><RankBars top={8} items={data.stables.slice(0, 40).map((x) => ({ id: x.symbol + x.name, label: x.symbol, sub: x.name, value: x.supply }))} format={usd} valueLabel="Suplai" /></div>
        </Panel>
        <Panel title="DEX teratas 24 jam" meta={`Total ${usd(data.totals.dex24h)}`}>
          <div className="p-2"><RankBars top={8} items={data.dexs.slice(0, 40).map((d) => ({ id: d.name, label: d.name, value: d.vol24h }))} format={usd} valueLabel="Volume" /></div>
        </Panel>
      </div>
    </div>
  );
}

function Fundamentals({ onOpen }: { onOpen: (slug: string) => void }) {
  const { data, error } = useApi<FundData>("/api/defi/fundamentals", 900_000);
  const [q, setQ] = useState("");
  const [onlyToken, setOnlyToken] = useState(false);
  const rows = useMemo(() => (data?.rows ?? []).filter((r) => r.name.toLowerCase().includes(q.toLowerCase()) && (!onlyToken || r.mcap)), [data, q, onlyToken]);
  const cols: Column<FundRow>[] = [
    {
      key: "name",
      label: "Protokol",
      sticky: true,
      value: (r) => r.name,
      render: (r) => (
        <span className="flex items-center gap-2">
          <CoinIcon src={r.logo} symbol={r.name} size={20} />
          <span className="max-w-36 truncate font-medium">{r.name}</span>
        </span>
      ),
    },
    { key: "category", label: "Kategori", value: (r) => r.category, render: (r) => <span className="chip">{r.category}</span> },
    { key: "fees24h", label: "Fees 24j", align: "right", value: (r) => r.fees24h, render: (r) => usd(r.fees24h) },
    { key: "fees30d", label: "Fees 30h", align: "right", value: (r) => r.fees30d, render: (r) => usd(r.fees30d) },
    { key: "rev30d", label: "Revenue 30h", align: "right", value: (r) => r.rev30d, render: (r) => usd(r.rev30d) },
    { key: "revAnn", label: "Revenue/thn", align: "right", value: (r) => r.revAnn, render: (r) => usd(r.revAnn) },
    { key: "mcap", label: "Market cap", align: "right", value: (r) => r.mcap, render: (r) => usd(r.mcap) },
    { key: "tvl", label: "TVL", align: "right", value: (r) => r.tvl, render: (r) => usd(r.tvl) },
    { key: "pf", label: "P/F", align: "right", value: (r) => r.pf, render: (r) => (r.pf ? `${r.pf.toFixed(1)}x` : "–") },
    { key: "ps", label: "P/S", align: "right", value: (r) => r.ps, render: (r) => (r.ps ? <span className={r.ps < 10 ? "text-up" : r.ps > 100 ? "text-down" : ""}>{r.ps.toFixed(1)}x</span> : "–") },
    { key: "ch", label: "Fees 7h", align: "right", value: (r) => r.feesCh7d, render: (r) => <Delta value={r.feesCh7d} /> },
  ];
  return (
    <Panel title="Fundamental protokol" meta={`P/F = market cap ÷ fees setahun · P/S = market cap ÷ revenue setahun · ${freshness(data, error)}`} className="min-h-[70dvh]">
      <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2.5 md:flex-row md:items-center">
        <label className="flex items-center gap-2 text-[12px] text-fg-dim">
          <input type="checkbox" checked={onlyToken} onChange={(e) => setOnlyToken(e.target.checked)} className="accent-[var(--color-tick)]" /> Hanya yang punya token (ada market cap)
        </label>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari protokol…" className="input h-8 md:ml-auto md:w-56" />
      </div>
      {error && !data ? <Notice error>{error}</Notice> : !data ? <SkeletonRows rows={12} /> : <DataTable rows={rows} columns={cols} rowKey={(r) => r.slug + r.name} onSelect={(r) => onOpen(r.slug)} />}
    </Panel>
  );
}

function Protocol({ slug, onSlug }: { slug: string; onSlug: (s: string) => void }) {
  const { data, error } = useApi<ProtocolDetail>(slug ? `/api/defi/protocol?slug=${slug}` : null, 600_000);
  const [draft, setDraft] = useState("");
  const toS = (rows: [number, number][]) => rows.map(([t, v]) => ({ time: t, value: v }));
  const sum30 = (rows: [number, number][]) => rows.slice(-30).reduce((a, [, v]) => a + v, 0);
  return (
    <div className="flex flex-col gap-3">
      <form
        className="panel flex gap-2 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) onSlug(draft.trim().toLowerCase().replace(/\s+/g, "-"));
        }}
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Slug protokol: aave, uniswap, lido, hyperliquid, pump.fun…" className="input h-10 flex-1" />
        <button className="btn btn-primary h-10" type="submit">
          Buka
        </button>
      </form>
      {!slug ? (
        <Notice>Pilih protokol dari tab Ringkasan atau Fees, atau ketik slug-nya.</Notice>
      ) : error && !data ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <SkeletonRows rows={10} />
      ) : (
        <>
          <div className="panel flex flex-col gap-3 p-4 md:flex-row md:items-center">
            <CoinIcon src={data.logo} symbol={data.name} size={44} />
            <div className="min-w-0 flex-1">
              <h2 className="text-[20px] font-semibold">{data.name}</h2>
              <p className="line-clamp-2 text-fg-dim">{data.description}</p>
            </div>
            <div className="flex gap-2">
              {data.url && (
                <a className="btn h-8 text-[12px]" href={data.url} target="_blank" rel="noopener noreferrer">
                  Website <Icon name="external" size={12} />
                </a>
              )}
              {data.twitter && (
                <a className="btn h-8 text-[12px]" href={`https://x.com/${data.twitter}`} target="_blank" rel="noopener noreferrer">
                  X
                </a>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi label="TVL" value={usd(data.tvl.at(-1)?.[1])} />
            <Kpi label="Market cap" value={usd(data.mcap)} />
            <Kpi label="Fees 30h" value={usd(data.fees30d ?? sum30(data.fees))} />
            <Kpi label="Revenue 30h" value={usd(data.revenue30d ?? sum30(data.revenue))} />
            <Kpi label="P/F" value={data.mcap && data.fees30d ? `${(data.mcap / ((data.fees30d / 30) * 365)).toFixed(1)}x` : "–"} />
            <Kpi label="P/S" value={data.mcap && data.revenue30d ? `${(data.mcap / ((data.revenue30d / 30) * 365)).toFixed(1)}x` : "–"} />
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <Panel title="TVL historis">{data.tvl.length ? <LwChart className="h-72" series={[{ kind: "area", data: toS(data.tvl), color: "#38d4f5", title: "TVL" }]} /> : <Notice>Tidak ada data.</Notice>}</Panel>
            <Panel title="Fees & revenue harian">
              {data.fees.length ? (
                <LwChart
                  className="h-72"
                  series={[
                    { kind: "histogram", data: toS(data.fees.slice(-365)), color: "rgba(255,171,46,0.6)", title: "Fees" },
                    { kind: "line", data: toS(data.revenue.slice(-365)), color: "#2fe08a", width: 2, title: "Revenue" },
                  ]}
                />
              ) : (
                <Notice>Protokol ini belum punya data fees.</Notice>
              )}
            </Panel>
          </div>
          <Panel title="TVL per chain">
            <ul className="space-y-2 px-4 py-3">
              {data.chains.slice(0, 15).map((c) => (
                <li key={c.name} className="grid grid-cols-[8rem_1fr_6rem] items-center gap-3 text-[12.5px]">
                  <span className="truncate">{c.name}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-raised">
                    <div className="h-full rounded-full bg-gradient-to-r from-wallet to-violet" style={{ width: `${(c.tvl / (data.chains[0]?.tvl || 1)) * 100}%` }} />
                  </div>
                  <span className="text-right font-mono">{usd(c.tvl)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </div>
  );
}

function Yields() {
  const { data, error } = useApi<YieldData>("/api/defi/yields", 1800_000);
  const [stable, setStable] = useState<"all" | "stable" | "volatile">("all");
  const [chain, setChain] = useState("Semua");
  const [q, setQ] = useState("");
  const chains = useMemo(() => ["Semua", ...[...new Set((data?.rows ?? []).map((r) => r.chain))].slice(0, 12)], [data]);
  const rows = useMemo(
    () =>
      (data?.rows ?? []).filter(
        (r) =>
          (stable === "all" || (stable === "stable" ? r.stable : !r.stable)) &&
          (chain === "Semua" || r.chain === chain) &&
          (r.symbol.toLowerCase().includes(q.toLowerCase()) || r.project.toLowerCase().includes(q.toLowerCase())),
      ),
    [data, stable, chain, q],
  );
  const cols: Column<YieldRow>[] = [
    { key: "symbol", label: "Pool", sticky: true, value: (r) => r.symbol, render: (r) => <span className="max-w-40 truncate font-mono font-semibold">{r.symbol}</span> },
    { key: "project", label: "Protokol", value: (r) => r.project },
    { key: "chain", label: "Chain", value: (r) => r.chain, render: (r) => <span className="chip">{r.chain}</span> },
    { key: "tvl", label: "TVL", align: "right", value: (r) => r.tvl, render: (r) => usd(r.tvl) },
    { key: "apy", label: "APY", align: "right", value: (r) => r.apy, render: (r) => <span className="font-semibold text-up">{r.apy.toFixed(2)}%</span> },
    { key: "base", label: "Dasar", align: "right", value: (r) => r.apyBase, render: (r) => (r.apyBase != null ? `${r.apyBase.toFixed(2)}%` : "–") },
    { key: "reward", label: "Reward", align: "right", value: (r) => r.apyReward, render: (r) => (r.apyReward ? `${r.apyReward.toFixed(2)}%` : "–") },
    { key: "apy30", label: "Rata² 30h", align: "right", value: (r) => r.apy30d, render: (r) => (r.apy30d != null ? `${r.apy30d.toFixed(2)}%` : "–") },
    { key: "il", label: "Risiko IL", value: (r) => r.il, render: (r) => <span className={r.il === "yes" ? "text-down" : "text-up"}>{r.il === "yes" ? "Ada" : "Tidak"}</span> },
    { key: "pred", label: "Prediksi", value: (r) => r.prediction, render: (r) => <span className="text-fg-dim">{r.prediction ?? "–"}</span> },
  ];
  return (
    <Panel title="Peluang yield" meta={`${rows.length} pool · TVL ≥ $1M · ${freshness(data, error)}`} className="min-h-[70dvh]">
      <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2.5">
        <div className="flex flex-col gap-2 md:flex-row md:items-center">
          <Pills
            options={[
              ["all", "Semua"],
              ["stable", "Stablecoin"],
              ["volatile", "Non-stable"],
            ]}
            value={stable}
            onChange={setStable}
          />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari token/protokol…" className="input h-8 md:ml-auto md:w-56" />
        </div>
        <Pills options={chains.map((c) => [c, c] as [string, string])} value={chain} onChange={setChain} />
      </div>
      {error && !data ? <Notice error>{error}</Notice> : !data ? <SkeletonRows rows={12} /> : <DataTable rows={rows} columns={cols} rowKey={(r) => r.pool} initialSort={{ key: "tvl", dir: -1 }} />}
    </Panel>
  );
}

function Stables() {
  const { data, error } = useApi<DefiData>("/api/defi", 120_000);
  const total = data?.totals.stables ?? 0;
  type S = DefiData["stables"][number];
  const cols: Column<S>[] = [
    { key: "symbol", label: "Stablecoin", sticky: true, value: (r) => r.symbol, render: (r) => <span><b className="font-mono">{r.symbol}</b> <span className="text-fg-dim">{r.name}</span></span> },
    { key: "supply", label: "Supply", align: "right", value: (r) => r.supply, render: (r) => usd(r.supply) },
    { key: "share", label: "Dominasi", align: "right", value: (r) => r.supply, render: (r) => (total ? `${((r.supply / total) * 100).toFixed(2)}%` : "–") },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => (r.price != null ? `$${r.price.toFixed(4)}` : "–") },
    {
      key: "peg",
      label: "Deviasi peg",
      align: "right",
      value: (r) => (r.price != null ? Math.abs(r.price - 1) : null),
      render: (r) => (r.price == null ? "–" : <span className={Math.abs(r.price - 1) > 0.005 ? "text-down" : "text-up"}>{pct((r.price - 1) * 100, 3)}</span>),
    },
  ];
  if (error && !data) return <Notice error>{error}</Notice>;
  if (!data) return <SkeletonRows rows={10} />;
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      <Panel title="Dominasi stablecoin">
        <div className="p-2">
          <RankBars items={data.stables.slice(0, 40).map((x) => ({ id: x.symbol + x.name, label: x.symbol, sub: x.name, value: x.supply, change: x.price != null ? (x.price - 1) * 100 : null }))} format={usd} valueLabel="Suplai" changeLabel="Peg" />
        </div>
      </Panel>
      <Panel title="Semua stablecoin" meta={`Total ${usd(total)}`} className="max-h-[480px]">
        <DataTable rows={data.stables.slice(0, 120)} columns={cols} rowKey={(r) => r.symbol + r.name} />
      </Panel>
    </div>
  );
}

function Dex() {
  const { data, error } = useApi<DefiData>("/api/defi", 120_000);
  type D = DefiData["dexs"][number];
  const cols: Column<D>[] = [
    { key: "name", label: "DEX", sticky: true, value: (r) => r.name, render: (r) => <span className="font-medium">{r.name}</span> },
    { key: "vol24h", label: "Volume 24j", align: "right", value: (r) => r.vol24h, render: (r) => usd(r.vol24h) },
    { key: "vol7d", label: "Volume 7h", align: "right", value: (r) => r.vol7d, render: (r) => usd(r.vol7d) },
    { key: "ch1d", label: "Perubahan 1h", align: "right", value: (r) => r.ch1d, render: (r) => <Delta value={r.ch1d} /> },
    { key: "share", label: "Pangsa", align: "right", value: (r) => r.vol24h, render: (r) => (data?.totals.dex24h ? `${((r.vol24h / data.totals.dex24h) * 100).toFixed(1)}%` : "–") },
  ];
  if (error && !data) return <Notice error>{error}</Notice>;
  if (!data) return <SkeletonRows rows={10} />;
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      <Panel title="Pangsa volume DEX 24j">
        <div className="p-2">
          <RankBars items={data.dexs.slice(0, 40).map((d) => ({ id: d.name, label: d.name, value: d.vol24h, change: d.ch1d }))} format={usd} valueLabel="Volume 24j" changeLabel="1j" />
        </div>
      </Panel>
      <Panel title="Peringkat DEX" className="max-h-[480px]">
        <DataTable rows={data.dexs} columns={cols} rowKey={(r) => r.name} />
      </Panel>
    </div>
  );
}

const INTRO: Record<string, [string, string, string]> = {
  overview: ["Ringkasan DeFi", "Total uang yang dikunci di protokol keuangan terdesentralisasi (TVL) dan protokol terbesar.", "TVL naik berarti dana masuk ke ekosistem; turun bisa karena harga koin turun atau dana keluar."],
  fund: ["Fees, revenue dan valuasi", "Seberapa besar protokol menghasilkan biaya dan pendapatan dibanding nilai pasarnya.", "P/F dan P/S rendah berarti harga relatif murah terhadap pendapatan, tetapi cek keberlanjutannya."],
  protocol: ["Detail protokol", "Rincian satu protokol: TVL, chain, biaya, dan pendapatan.", "Bandingkan tren TVL dengan tren harga token."],
  yields: ["Yield", "Imbal hasil menyimpan atau meminjamkan aset di berbagai protokol.", "Yield sangat tinggi biasanya berarti risiko tinggi; cek TVL pool sebelum tergiur."],
  stables: ["Stablecoin", "Pasokan stablecoin dan perubahannya, tanda dana masuk atau keluar dari pasar kripto.", "Pasokan naik umumnya berarti daya beli baru masuk ke pasar."],
  dex: ["Volume DEX", "Volume perdagangan bursa terdesentralisasi per protokol dan chain.", "Volume naik tanpa harga naik bisa berarti tekanan jual."],
};

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "overview") as Tab;
  const slug = params.get("p") ?? "";
  const go = (t: Tab, p?: string) => router.replace(`/defi?tab=${t}${p ? `&p=${encodeURIComponent(p)}` : slug ? `&p=${slug}` : ""}`, { scroll: false });
  const open = (s: string) => go("protocol", s);
  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={(t) => go(t)} className="self-start max-w-full" />
      {INTRO[tab] && <PageIntro title={INTRO[tab][0]} what={INTRO[tab][1]} read={INTRO[tab][2]} />}
      {tab === "overview" && <Overview onOpen={open} />}
      {tab === "fund" && <Fundamentals onOpen={open} />}
      {tab === "protocol" && <Protocol slug={slug} onSlug={open} />}
      {tab === "yields" && <Yields />}
      {tab === "stables" && <Stables />}
      {tab === "dex" && <Dex />}
    </div>
  );
}

/** DeFi ala DefiLlama + Token Terminal. */
export default function DefiPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
