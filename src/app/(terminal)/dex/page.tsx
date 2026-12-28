"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Fish } from "lucide-react";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import type { PoolDetail, PoolTrade } from "@/app/api/dex/pool/route";
import type { PoolsData } from "@/app/api/dex/pools/route";
import type { DexSearchData, SearchPair } from "@/app/api/dex/search/route";
import { ago } from "@/components/alerts/time";
import { AlphaScanner } from "@/components/AlphaScanner";
import { Icon } from "@/components/icons";
import { LwChart } from "@/components/LwChart";
import { PageIntro, CoinIcon, DataTable, Delta, Kpi, Notice, Panel, Pills, SkeletonRows, Tabs, freshness, useApi, type Column } from "@/components/ui";
import { price, usd } from "@/lib/format";
import type { PoolRow } from "@/server/gecko-terminal";

type Tab = "alpha" | "trending" | "new" | "top" | "search";
const TABS: [Tab, string][] = [
  ["alpha", "Alpha scanner"],
  ["trending", "Trending"],
  ["new", "Pool baru"],
  ["top", "Volume teratas"],
  ["search", "Cari pair"],
];

const NETS: [string, string][] = [
  ["all", "Semua chain"],
  ["solana", "Solana"],
  ["eth", "Ethereum"],
  ["base", "Base"],
  ["bsc", "BNB Chain"],
  ["arbitrum", "Arbitrum"],
  ["ton", "TON"],
  ["tron", "Tron"],
  ["polygon_pos", "Polygon"],
  ["avax", "Avalanche"],
  ["sui-network", "Sui"],
  ["hyperevm", "HyperEVM"],
];
const NET_SHORT: Record<string, string> = {
  solana: "SOL",
  eth: "ETH",
  ethereum: "ETH",
  base: "BASE",
  bsc: "BSC",
  arbitrum: "ARB",
  ton: "TON",
  tron: "TRX",
  polygon_pos: "POL",
  polygon: "POL",
  avax: "AVAX",
  avalanche: "AVAX",
  "sui-network": "SUI",
  sui: "SUI",
  hyperevm: "HYPE",
};
const NET_TONE: Record<string, string> = {
  SOL: "text-violet bg-violet/10",
  ETH: "text-wallet bg-wallet/10",
  BASE: "text-[#5b8cff] bg-[#5b8cff]/10",
  BSC: "text-tick bg-tick/10",
  ARB: "text-[#4fb3ff] bg-[#4fb3ff]/10",
};

function Chain({ net }: { net: string }) {
  const s = NET_SHORT[net] ?? net.slice(0, 5).toUpperCase();
  return <span className={`rounded px-1.5 py-px font-mono text-[10px] font-semibold ${NET_TONE[s] ?? "bg-raised text-fg-dim"}`}>{s}</span>;
}

function age(t: number | null) {
  if (!t) return "–";
  const m = Math.max(0, (Date.now() - t) / 60000);
  if (m < 60) return `${Math.floor(m)}m`;
  if (m < 1440) return `${Math.floor(m / 60)}j`;
  if (m < 43200) return `${Math.floor(m / 1440)}h`;
  if (m < 525600) return `${Math.floor(m / 43200)}bln`;
  return `${(m / 525600).toFixed(1)}th`;
}

/** Bar tekanan beli vs jual. */
function Pressure({ buys, sells, wide = false }: { buys: number; sells: number; wide?: boolean }) {
  const total = buys + sells;
  const b = total ? (buys / total) * 100 : 50;
  return (
    <div className={wide ? "w-full" : "ml-auto w-24"}>
      <div className="flex justify-between font-mono text-[10.5px]">
        <span className="text-up">{buys.toLocaleString("en-US")}</span>
        <span className="text-down">{sells.toLocaleString("en-US")}</span>
      </div>
      <div className="mt-0.5 flex h-1 overflow-hidden rounded-full bg-down/70">
        <div className="bg-up" style={{ width: `${b}%` }} />
      </div>
    </div>
  );
}

/** Tautan swap resmi (Uniswap, Jupiter, PancakeSwap, dll). AQUANT CORE tidak menyimpan kunci atau dana. */
function swapLink(net: string, token: string): [string, string] | null {
  const uni: Record<string, string> = { eth: "mainnet", ethereum: "mainnet", base: "base", arbitrum: "arbitrum", polygon_pos: "polygon", polygon: "polygon", avax: "avalanche", avalanche: "avalanche" };
  if (uni[net]) return ["Uniswap", `https://app.uniswap.org/swap?chain=${uni[net]}&outputCurrency=${token}`];
  if (net === "solana") return ["Jupiter", `https://jup.ag/swap/SOL-${token}`];
  if (net === "bsc") return ["PancakeSwap", `https://pancakeswap.finance/swap?outputCurrency=${token}`];
  if (net === "ton") return ["STON.fi", `https://app.ston.fi/swap?ft=TON&tt=${token}`];
  return null;
}

function poolColumns(): Column<PoolRow>[] {
  return [
    {
      key: "name",
      label: "Pair",
      sticky: true,
      value: (r) => r.base.symbol,
      render: (r) => (
        <span className="flex min-w-0 items-center gap-2">
          <CoinIcon src={r.base.image} symbol={r.base.symbol} size={24} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-semibold">{r.base.symbol}</span>
              <span className="text-fg-dim">/ {r.quote}</span>
            </span>
            <span className="flex items-center gap-1.5 text-[11px] text-fg-dim">
              <Chain net={r.network} />
              <span className="max-w-32 truncate">{r.dex}</span>
            </span>
          </span>
        </span>
      ),
    },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => <span className="font-mono">${price(r.price)}</span> },
    { key: "age", label: "Umur", align: "right", value: (r) => (r.createdAt ? -r.createdAt : null), render: (r) => <span className="font-mono text-fg-dim">{age(r.createdAt)}</span>, hideMobile: true },
    { key: "m5", label: "5m", align: "right", value: (r) => r.ch5m, render: (r) => <Delta value={r.ch5m} />, hideMobile: true },
    { key: "h1", label: "1j", align: "right", value: (r) => r.ch1h, render: (r) => <Delta value={r.ch1h} /> },
    { key: "h6", label: "6j", align: "right", value: (r) => r.ch6h, render: (r) => <Delta value={r.ch6h} />, hideMobile: true },
    { key: "h24", label: "24j", align: "right", value: (r) => r.ch24h, render: (r) => <Delta value={r.ch24h} /> },
    { key: "vol", label: "Volume 24j", align: "right", value: (r) => r.vol24h, render: (r) => <span className="font-mono">{usd(r.vol24h)}</span> },
    { key: "liq", label: "Likuiditas", align: "right", value: (r) => r.liquidity, render: (r) => <span className="font-mono">{usd(r.liquidity)}</span>, hideMobile: true },
    { key: "fdv", label: "FDV", align: "right", value: (r) => r.fdv, render: (r) => <span className="font-mono">{usd(r.mcap ?? r.fdv)}</span>, hideMobile: true },
    {
      key: "tx",
      label: "Beli / jual 24j",
      align: "right",
      value: (r) => r.buys24h + r.sells24h,
      render: (r) => <Pressure buys={r.buys24h} sells={r.sells24h} />,
      hideMobile: true,
    },
  ];
}

function PoolList({ kind, onOpen }: { kind: "trending" | "new" | "top"; onOpen: (net: string, addr: string) => void }) {
  const [net, setNet] = useState(kind === "top" ? "solana" : "all");
  useEffect(() => {
    if (kind === "top" && net === "all") setNet("solana");
  }, [kind, net]);
  const [q, setQ] = useState("");
  const [minLiq, setMinLiq] = useState("0");
  const { data, error } = useApi<PoolsData>(kind === "top" && net === "all" ? null : `/api/dex/pools?kind=${kind}&net=${net}`, 60_000);
  const cols = useMemo(poolColumns, []);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const m = Number(minLiq);
    return (data?.pools ?? []).filter((p) => (!s || p.name.toLowerCase().includes(s) || p.base.address.toLowerCase() === s) && (p.liquidity ?? 0) >= m);
  }, [data, q, minLiq]);

  const top = rows.slice(0, 4);
  const sumVol = rows.reduce((a, r) => a + (r.vol24h ?? 0), 0);
  const buys = rows.reduce((a, r) => a + r.buys24h, 0);
  const sells = rows.reduce((a, r) => a + r.sells24h, 0);
  const title = kind === "trending" ? "Pool trending 24 jam" : kind === "new" ? "Pool baru dibuat" : "Pool volume 24 jam terbesar";

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Pool ditampilkan" value={rows.length || "–"} sub={NETS.find(([id]) => id === net)?.[1]} />
        <Kpi label="Volume 24j (gabungan)" value={usd(sumVol)} />
        <Kpi label="Transaksi beli 24j" value={buys.toLocaleString("en-US")} accent="text-up" />
        <Kpi label="Rasio beli / jual" value={sells ? (buys / sells).toFixed(2) : "–"} accent={buys >= sells ? "text-up" : "text-down"} sub={buys >= sells ? "Pembeli dominan" : "Penjual dominan"} />
      </div>
      {top.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {top.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onOpen(p.network, p.address)}
              className="panel group flex items-center gap-3 p-3 text-left transition hover:border-tick/50"
            >
              <span className="font-mono text-[11px] text-fg-dim">#{i + 1}</span>
              <CoinIcon src={p.base.image} symbol={p.base.symbol} size={36} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-semibold">{p.base.symbol}</span>
                  <Chain net={p.network} />
                </span>
                <span className="block font-mono text-[12px] text-fg-dim">
                  ${price(p.price)} · {usd(p.vol24h)} vol
                </span>
              </span>
              <span className="text-right">
                <Delta value={p.ch24h} className="text-[13px]" />
                <span className="block font-mono text-[11px] text-fg-dim">{age(p.createdAt)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      <Panel title={title} meta={freshness(data, error)}>
        <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2 lg:flex-row lg:items-center">
          <Pills options={kind === "top" ? NETS.slice(1) : NETS} value={net} onChange={setNet} />
          <div className="flex gap-2 lg:ml-auto">
            <select value={minLiq} onChange={(e) => setMinLiq(e.target.value)} className="input h-8 py-0 text-[12px]" aria-label="Likuiditas minimal">
              <option value="0">Semua likuiditas</option>
              <option value="10000">≥ $10K</option>
              <option value="50000">≥ $50K</option>
              <option value="250000">≥ $250K</option>
              <option value="1000000">≥ $1M</option>
            </select>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter simbol / alamat…" className="input h-8 w-full py-0 text-[12px] lg:w-56" />
          </div>
        </div>
        {!data && !error && <SkeletonRows rows={10} />}
        {data?.source === "cadangan" && <Notice>Sumber data utama sedang padat, jadi daftar ini disusun dari sumber kedua. Cakupannya lebih sempit dan urutannya perkiraan. Daftar lengkap kembali otomatis dalam beberapa menit.</Notice>}
        {error && !data && <Notice error>{error}</Notice>}
        {data && <DataTable rows={rows} columns={cols} rowKey={(r) => r.id} onSelect={(r) => onOpen(r.network, r.address)} />}
      </Panel>
      <p className="px-1 text-[11.5px] text-fg-dim">
        Data GeckoTerminal (gratis). Pool baru sangat berisiko: cek likuiditas, umur, dan rasio beli/jual sebelum membeli. Bukan saran investasi.
      </p>
    </div>
  );
}

function Search({ initial, onOpen }: { initial: string; onOpen: (net: string, addr: string) => void }) {
  const [text, setText] = useState(initial);
  const [q, setQ] = useState(initial);
  const { data, error } = useApi<DexSearchData>(q.length >= 2 ? `/api/dex/search?q=${encodeURIComponent(q)}` : null, 60_000);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setQ(text.trim());
  };
  const cols: Column<SearchPair>[] = [
    {
      key: "pair",
      label: "Pair",
      sticky: true,
      value: (r) => r.base.symbol,
      render: (r) => (
        <span className="flex min-w-0 items-center gap-2">
          <CoinIcon src={r.image} symbol={r.base.symbol} size={24} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-semibold">{r.base.symbol}</span>
              <span className="text-fg-dim">/ {r.quote}</span>
            </span>
            <span className="flex items-center gap-1.5 text-[11px] text-fg-dim">
              <Chain net={r.chain} />
              <span className="max-w-32 truncate">{r.dex}</span>
            </span>
          </span>
        </span>
      ),
    },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => <span className="font-mono">${price(r.price)}</span> },
    { key: "h1", label: "1j", align: "right", value: (r) => r.ch1h, render: (r) => <Delta value={r.ch1h} />, hideMobile: true },
    { key: "h24", label: "24j", align: "right", value: (r) => r.ch24h, render: (r) => <Delta value={r.ch24h} /> },
    { key: "vol", label: "Volume 24j", align: "right", value: (r) => r.vol24h, render: (r) => <span className="font-mono">{usd(r.vol24h)}</span> },
    { key: "liq", label: "Likuiditas", align: "right", value: (r) => r.liquidity, render: (r) => <span className="font-mono">{usd(r.liquidity)}</span>, hideMobile: true },
    { key: "mc", label: "Market cap", align: "right", value: (r) => r.mcap ?? r.fdv, render: (r) => <span className="font-mono">{usd(r.mcap ?? r.fdv)}</span>, hideMobile: true },
    { key: "age", label: "Umur", align: "right", value: (r) => (r.createdAt ? -r.createdAt : null), render: (r) => <span className="font-mono text-fg-dim">{age(r.createdAt)}</span>, hideMobile: true },
    { key: "tx", label: "Beli / jual 24j", align: "right", value: (r) => r.buys24h + r.sells24h, render: (r) => <Pressure buys={r.buys24h} sells={r.sells24h} />, hideMobile: true },
  ];
  return (
    <div className="flex flex-col gap-3">
      <form onSubmit={submit} className="panel flex gap-2 p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Nama token, simbol, alamat token, atau alamat pair (semua chain)…"
          className="input flex-1"
          autoFocus
        />
        <button type="submit" className="btn btn-primary">
          <Icon name="search" size={16} /> Cari
        </button>
      </form>
      {q.length >= 2 && (
        <Panel title={`Hasil untuk “${q}”`} meta={freshness(data, error)}>
          {!data && !error && <SkeletonRows rows={8} />}
          {error && <Notice error>{error}</Notice>}
          {data && <DataTable rows={data.pairs} columns={cols} rowKey={(r) => r.chain + r.pair} onSelect={(r) => onOpen(r.chain, r.pair)} empty="Tidak ada pair yang cocok." />}
        </Panel>
      )}
      {q.length < 2 && <Notice>Cari di ratusan DEX (Uniswap, Raydium, PancakeSwap, Aerodrome, pump.fun, dll) lewat DexScreener. Klik hasil untuk chart & transaksi langsung.</Notice>}
    </div>
  );
}

const TFS: [string, string][] = [
  ["5m", "5m"],
  ["15m", "15m"],
  ["1h", "1J"],
  ["4h", "4J"],
  ["1d", "1H"],
];

function Trades({ trades, explorer, symbol }: { trades: PoolTrade[]; explorer: string | null; symbol: string }) {
  const [min, setMin] = useState("0");
  const rows = trades.filter((t) => t.usd >= Number(min));
  const buyUsd = trades.filter((t) => t.kind === "buy").reduce((a, t) => a + t.usd, 0);
  const sellUsd = trades.filter((t) => t.kind === "sell").reduce((a, t) => a + t.usd, 0);
  const whales = trades.filter((t) => t.usd >= 10_000).length;
  return (
    <Panel
      title="Transaksi terbaru"
      meta={
        <span className="font-mono">
          <span className="text-up">{usd(buyUsd)}</span> / <span className="text-down">{usd(sellUsd)}</span>
          {whales > 0 && <span className="ml-2 text-tick">{whales} whale</span>}
        </span>
      }
      className="min-h-[420px]"
    >
      <div className="border-b border-line/70 px-3 py-2">
        <Pills
          options={[
            ["0", "Semua"],
            ["1000", "≥ $1K"],
            ["10000", "≥ $10K whale"],
            ["50000", "≥ $50K"],
          ]}
          value={min}
          onChange={setMin}
        />
      </div>
      <div className="max-h-[560px] overflow-y-auto">
        <table className="w-full text-[12.5px]">
          <thead className="sticky top-0 bg-panel text-[11px] text-fg-dim">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Waktu</th>
              <th className="px-2 py-2 text-left font-medium">Tipe</th>
              <th className="px-2 py-2 text-right font-medium">USD</th>
              <th className="hidden px-2 py-2 text-right font-medium sm:table-cell">{symbol}</th>
              <th className="hidden px-2 py-2 text-right font-medium 2xl:table-cell">Harga</th>
              <th className="px-3 py-2 text-right font-medium">Wallet</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t, i) => {
              const big = t.usd >= 10_000;
              return (
                <tr key={t.tx + i} className={`border-t border-line/50 ${big ? (t.kind === "buy" ? "bg-up/[0.06]" : "bg-down/[0.06]") : ""}`}>
                  <td className="px-3 py-1.5 whitespace-nowrap text-fg-dim">{ago(t.time)}</td>
                  <td className={`px-2 py-1.5 font-semibold ${t.kind === "buy" ? "text-up" : "text-down"}`}>
                    {t.kind === "buy" ? "Beli" : "Jual"}
                    {big && <Fish className="ml-1 inline size-3.5 align-[-2px] opacity-80" aria-label="transaksi besar" />}
                  </td>
                  <td className={`px-2 py-1.5 text-right font-mono ${big ? "font-semibold" : ""}`}>{t.usd > 0 && t.usd < 0.01 ? "<$0.01" : usd(t.usd)}</td>
                  <td className="hidden px-2 py-1.5 text-right font-mono text-fg-dim sm:table-cell">{usd(t.amount).slice(1)}</td>
                  <td className="hidden px-2 py-1.5 text-right font-mono text-fg-dim 2xl:table-cell">${price(t.price)}</td>
                  <td className="px-3 py-1.5 text-right font-mono whitespace-nowrap">
                    {explorer && t.tx ? (
                      <a href={explorer + t.tx} target="_blank" rel="noreferrer" className="text-wallet hover:underline">
                        {t.wallet.slice(0, 5)}…{t.wallet.slice(-4)}
                      </a>
                    ) : (
                      <span>
                        {t.wallet.slice(0, 5)}…{t.wallet.slice(-4)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && <Notice>Belum ada transaksi di atas batas ini.</Notice>}
      </div>
    </Panel>
  );
}

function PoolView({ net, addr, onBack }: { net: string; addr: string; onBack: () => void }) {
  const [tf, setTf] = useState("15m");
  const { data, error } = useApi<PoolDetail>(`/api/dex/pool?net=${encodeURIComponent(net)}&addr=${encodeURIComponent(addr)}&tf=${tf}`, 20_000);
  const [copied, setCopied] = useState(false);
  if (!data)
    return (
      <div className="flex flex-col gap-3">
        <button type="button" onClick={onBack} className="btn self-start">
          ← Kembali
        </button>
        {error ? <Notice error>{error}</Notice> : <SkeletonRows rows={12} />}
      </div>
    );
  const p = data.pool;
  const swap = swapLink(p.network, p.base.address);
  const s = data.stats;
  const windows: [keyof PoolDetail["stats"], string][] = [
    ["m5", "5 menit"],
    ["h1", "1 jam"],
    ["h6", "6 jam"],
    ["h24", "24 jam"],
  ];
  const copy = () => {
    void navigator.clipboard?.writeText(p.base.address).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="panel flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={onBack} className="btn h-9 w-9 justify-center p-0" aria-label="Kembali">
            ←
          </button>
          <CoinIcon src={p.base.image} symbol={p.base.symbol} size={44} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[20px] font-semibold">
                {p.base.symbol} <span className="text-fg-dim">/ {p.quote}</span>
              </h1>
              <Chain net={p.network} />
            </div>
            <div className="flex flex-wrap items-center gap-x-2 text-[12px] text-fg-dim">
              <span>{p.base.name}</span>
              <span>·</span>
              <span>{p.dex}</span>
              <span>·</span>
              <button type="button" onClick={copy} className="inline-flex items-center gap-1 font-mono hover:text-fg">
                {p.base.address.slice(0, 6)}…{p.base.address.slice(-4)} <Icon name="copy" size={12} />
                {copied && <span className="text-up">disalin</span>}
              </button>
            </div>
          </div>
        </div>
        <div className="flex items-end gap-3 lg:ml-auto">
          <div className="flex items-baseline gap-3 lg:block lg:text-right">
            <p className="font-mono text-[24px] font-semibold tracking-tight">${price(p.price)}</p>
            <Delta value={p.ch24h} className="text-[13px]" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {swap && (
            <a href={swap[1]} target="_blank" rel="noreferrer" className="btn btn-primary">
              Swap di {swap[0]} <Icon name="external" size={14} />
            </a>
          )}
          <a href={`https://www.geckoterminal.com/${p.network}/pools/${p.address}`} target="_blank" rel="noreferrer" className="btn">
            GeckoTerminal <Icon name="external" size={14} />
          </a>
          <a href={`https://dexscreener.com/search?q=${p.address}`} target="_blank" rel="noreferrer" className="btn">
            DexScreener <Icon name="external" size={14} />
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Likuiditas" value={usd(p.liquidity)} />
        <Kpi label="Market cap" value={usd(p.mcap)} sub={`FDV ${usd(p.fdv)}`} />
        <Kpi label="Volume 24j" value={usd(p.vol24h)} sub={p.liquidity ? `${((p.vol24h ?? 0) / p.liquidity).toFixed(1)}× likuiditas` : undefined} />
        <Kpi label="Volume 1j" value={usd(p.vol1h)} />
        <Kpi label="Pembeli / penjual 24j" value={`${s.h24.buyers ?? "–"} / ${s.h24.sellers ?? "–"}`} accent={(s.h24.buyers ?? 0) >= (s.h24.sellers ?? 0) ? "text-up" : "text-down"} />
        <Kpi label="Umur pool" value={age(p.createdAt)} sub={p.createdAt ? new Date(p.createdAt).toLocaleDateString("id-ID") : undefined} />
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <Panel
            title="Chart harga"
            meta={
              <span className="flex items-center gap-1">
                {TFS.map(([id, l]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={tf === id}
                    onClick={() => setTf(id)}
                    className="rounded-md px-2 py-0.5 font-mono text-[11px] text-fg-dim hover:text-fg aria-pressed:bg-raised aria-pressed:text-tick"
                  >
                    {l}
                  </button>
                ))}
              </span>
            }
          >
            {data.candles.length ? (
              <LwChart
                className="h-[360px] sm:h-[440px]"
                series={[
                  { kind: "candles", data: data.candles },
                  {
                    kind: "histogram",
                    scale: "vol",
                    color: "#9aa7a1",
                    data: data.candles.map((c) => ({ time: c.time, value: c.volume, color: c.close >= c.open ? "rgba(34,211,154,0.35)" : "rgba(255,79,107,0.35)" })),
                  },
                ]}
              />
            ) : (
              <Notice>Data candle belum tersedia untuk pool ini.</Notice>
            )}
          </Panel>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {windows.map(([k, l]) => (
              <div key={k} className="panel p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] text-fg-dim">{l}</span>
                  <Delta value={s[k].change} />
                </div>
                <p className="mt-1 font-mono text-[15px] font-semibold">{usd(s[k].volume)}</p>
                <div className="mt-2">
                  <Pressure buys={s[k].buys} sells={s[k].sells} wide />
                </div>
                {s[k].buyers != null && (
                  <p className="mt-1 text-[11px] text-fg-dim">
                    {s[k].buyers} pembeli · {s[k].sellers} penjual
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
        <Trades trades={data.trades} explorer={data.explorer} symbol={p.base.symbol} />
      </div>
    </div>
  );
}

const INTRO: Record<string, [string, string, string]> = {
  alpha: ["Alpha scanner", "Menyaring pool DEX yang baru ramai dengan likuiditas dan volume yang masuk akal.", "Utamakan likuiditas besar dan pembeli unik banyak; token baru berisiko tinggi."],
  trending: ["Pool trending", "Pool DEX yang sedang paling banyak diperdagangkan dan dicari.", "Ramai belum tentu aman; cek likuiditas dan umur pool."],
  new: ["Pool baru", "Pool yang baru dibuat di berbagai chain.", "Pool baru sangat berisiko: cek likuiditas, pemegang terbesar, dan kemungkinan penipuan."],
  top: ["Volume teratas", "Pool dengan volume 24 jam terbesar.", "Volume besar dengan likuiditas kecil menandakan harga mudah digerakkan."],
  search: ["Cari pair", "Cari pool berdasarkan nama token atau alamat kontrak.", "Tempel alamat kontrak untuk hasil yang paling tepat."],
};

function Inner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "trending") as Tab;
  const net = params.get("net");
  const addr = params.get("addr");
  const open = (n: string, a: string) => router.push(`/dex?tab=${tab}&net=${encodeURIComponent(n)}&addr=${encodeURIComponent(a)}`, { scroll: true });
  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      {net && addr ? (
        <PoolView key={net + addr} net={net} addr={addr} onBack={() => router.push(`/dex?tab=${tab}`)} />
      ) : (
        <>
          <Tabs tabs={TABS} value={tab} onChange={(t) => router.replace(`/dex?tab=${t}`, { scroll: false })} className="self-start max-w-full" />
      {INTRO[tab] && <PageIntro title={INTRO[tab][0]} what={INTRO[tab][1]} read={INTRO[tab][2]} />}
          {tab === "alpha" ? <AlphaScanner onOpen={open} /> : tab === "search" ? <Search initial={params.get("q") ?? ""} onOpen={open} /> : <PoolList key={tab} kind={tab} onOpen={open} />}
        </>
      )}
    </div>
  );
}

/** DEX: pool trending & baru, volume teratas per chain, pencarian pair, dan detail pool (chart + transaksi langsung). */
export default function DexPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
