"use client";

import { useState } from "react";
import { DataTable, Notice, Panel, Pills, Spark, Stat, freshness, useApi, type Column } from "@/components/ui";
import { dateWib, pct, price, tone, usd } from "@/lib/format";
import type { BtcData, DefiData } from "@/lib/types";

type Tab = "protocols" | "chains" | "fees" | "dexs" | "stables" | "pools";

const TABS: [Tab, string][] = [
  ["protocols", "Protokol"],
  ["chains", "Chain"],
  ["fees", "Fees & revenue"],
  ["dexs", "DEX"],
  ["stables", "Stablecoin"],
  ["pools", "Pool trending"],
];

/** Pembuat kolom untuk satu jenis baris, agar tiap tabel cukup menyebut label dan cara mengambil nilainya. */
function cols<T>() {
  return {
    money: (key: string, label: string, get: (r: T) => number | null): Column<T> => ({
      key,
      label,
      align: "right",
      value: get,
      render: (r) => usd(get(r)),
    }),
    delta: (key: string, label: string, get: (r: T) => number | null): Column<T> => ({
      key,
      label,
      align: "right",
      value: get,
      render: (r) => <span className={tone(get(r))}>{pct(get(r))}</span>,
    }),
    text: (key: string, label: string, get: (r: T) => string, className = ""): Column<T> => ({
      key,
      label,
      value: get,
      className,
    }),
  };
}

function Table({ tab, data }: { tab: Tab; data: DefiData }) {
  const sort = (key: string) => ({ key, dir: -1 as const });
  switch (tab) {
    case "protocols": {
      const c = cols<DefiData["protocols"][number]>();
      return (
        <DataTable
          rows={data.protocols}
          rowKey={(r) => r.slug}
          initialSort={sort("tvl")}
          columns={[
            c.text("name", "Protokol", (r) => r.name, "font-medium"),
            c.text("category", "Kategori", (r) => r.category, "text-fg-dim"),
            c.money("tvl", "TVL", (r) => r.tvl),
            c.delta("ch1d", "1h", (r) => r.ch1d),
            c.delta("ch7d", "7h", (r) => r.ch7d),
            { key: "chains", label: "Chain", align: "right", value: (r) => r.chains },
          ]}
        />
      );
    }
    case "chains": {
      const c = cols<DefiData["chains"][number]>();
      return (
        <DataTable
          rows={data.chains}
          rowKey={(r) => r.name}
          initialSort={sort("tvl")}
          columns={[
            c.text("name", "Chain", (r) => r.name, "font-medium"),
            c.money("tvl", "TVL", (r) => r.tvl),
            {
              key: "share",
              label: "Pangsa",
              align: "right",
              value: (r) => r.tvl,
              render: (r) => (data.totals.tvl ? `${((r.tvl / data.totals.tvl) * 100).toFixed(1)}%` : "–"),
            },
          ]}
        />
      );
    }
    case "fees": {
      const c = cols<DefiData["fees"][number]>();
      return (
        <DataTable
          rows={data.fees}
          rowKey={(r) => r.name}
          initialSort={sort("fees24h")}
          columns={[
            c.text("name", "Protokol", (r) => r.name, "font-medium"),
            c.text("category", "Kategori", (r) => r.category, "text-fg-dim"),
            c.money("fees24h", "Fees 24j", (r) => r.fees24h),
            c.money("rev24h", "Revenue 24j", (r) => r.rev24h),
            c.money("fees7d", "Fees 7h", (r) => r.fees7d),
            c.money("fees30d", "Fees 30h", (r) => r.fees30d),
          ]}
        />
      );
    }
    case "dexs": {
      const c = cols<DefiData["dexs"][number]>();
      return (
        <DataTable
          rows={data.dexs}
          rowKey={(r) => r.name}
          initialSort={sort("vol24h")}
          columns={[
            c.text("name", "DEX", (r) => r.name, "font-medium"),
            c.money("vol24h", "Volume 24j", (r) => r.vol24h),
            c.money("vol7d", "Volume 7h", (r) => r.vol7d),
            c.delta("ch1d", "1h", (r) => r.ch1d),
          ]}
        />
      );
    }
    case "stables": {
      const c = cols<DefiData["stables"][number]>();
      return (
        <DataTable
          rows={data.stables}
          rowKey={(r) => r.name}
          initialSort={sort("supply")}
          columns={[
            c.text("symbol", "Simbol", (r) => r.symbol, "font-mono text-[11.5px] font-semibold"),
            c.text("name", "Nama", (r) => r.name, "text-fg-dim"),
            c.money("supply", "Beredar", (r) => r.supply),
            { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => (r.price == null ? "–" : `$${r.price.toFixed(4)}`) },
          ]}
        />
      );
    }
    case "pools": {
      const c = cols<DefiData["pools"][number]>();
      return (
        <DataTable
          rows={data.pools}
          rowKey={(r) => r.id}
          columns={[
            c.text("name", "Pool", (r) => r.name, "font-medium"),
            c.text("network", "Jaringan", (r) => r.network, "text-fg-dim"),
            c.text("dex", "DEX", (r) => r.dex, "text-fg-dim"),
            { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => price(r.price) },
            c.delta("ch24h", "24j", (r) => r.ch24h),
            c.money("vol24h", "Volume 24j", (r) => r.vol24h),
            c.money("liquidity", "Likuiditas", (r) => r.liquidity),
          ]}
          empty="GeckoTerminal tidak mengirim pool trending saat ini."
        />
      );
    }
  }
}

function Bitcoin() {
  const { data, error } = useApi<BtcData>("/api/btc", 60_000);
  return (
    <Panel title="Jaringan Bitcoin" meta={freshness(data, error)} className="shrink-0">
      {error && !data ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <Notice>Mengambil data dari mempool.space.</Notice>
      ) : (
        <>
          <div className="grid grid-cols-2 divide-x divide-line border-b border-line">
            <Stat label="Tinggi blok" value={data.height?.toLocaleString("en-US") ?? "–"} />
            <Stat label="Hashrate" value={data.hashrate ? `${data.hashrate.toFixed(0)} EH/s` : "–"} />
          </div>
          <div className="grid grid-cols-2 divide-x divide-line border-b border-line">
            <Stat
              label="Biaya cepat"
              value={data.fees ? `${data.fees.fast} sat/vB` : "–"}
              sub={data.fees ? `1 jam ${data.fees.hour}, hemat ${data.fees.economy}` : undefined}
            />
            <Stat
              label="Mempool"
              value={data.mempool ? `${data.mempool.count.toLocaleString("en-US")} tx` : "–"}
              sub={data.mempool ? `${(data.mempool.vsize / 1e6).toFixed(1)} MvB` : undefined}
            />
          </div>
          {data.difficulty && (
            <div className="border-b border-line px-2.5 py-2">
              <p className="text-[11px] text-fg-dim">Penyesuaian difficulty</p>
              <p className="font-mono text-[13px]">
                <span className={`font-semibold ${tone(data.difficulty.change)}`}>{pct(data.difficulty.change)}</span>{" "}
                <span className="text-fg-dim">
                  dalam {data.difficulty.remainingBlocks} blok, {dateWib(data.difficulty.retargetAt)}
                </span>
              </p>
              <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-raised">
                <div className="h-full bg-tick" style={{ width: `${Math.min(100, data.difficulty.progress)}%` }} />
              </div>
            </div>
          )}
          {data.fearGreed && (
            <div className="px-2.5 py-2">
              <p className="text-[11px] text-fg-dim">Fear & Greed, 30 hari</p>
              <p className="font-mono text-[15px] font-semibold">
                {data.fearGreed.value} <span className="font-sans text-[12px] font-normal text-fg-dim">{data.fearGreed.label}</span>
              </p>
              <Spark values={data.fearGreed.history.map((p) => p.v)} />
            </div>
          )}
          {data.failed.length > 0 && <Notice>Tidak termuat: {data.failed.join(", ")}.</Notice>}
        </>
      )}
    </Panel>
  );
}

/** DeFi (DefiLlama), fundamental fees/revenue, pool DEX trending, dan kondisi jaringan Bitcoin. */
export default function DefiPage() {
  const { data, error } = useApi<DefiData>("/api/defi", 5 * 60_000);
  const [tab, setTab] = useState<Tab>("protocols");

  return (
    <div className="grid grid-cols-1 gap-1.5 p-1.5 lg:h-full lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="flex min-h-0 flex-col gap-1.5">
        <Panel title="DeFi" meta={freshness(data, error)} className="shrink-0">
          <div className="grid grid-cols-2 divide-x divide-line sm:grid-cols-4">
            <Stat label="TVL semua chain" value={usd(data?.totals.tvl)} />
            <Stat label="Stablecoin beredar" value={usd(data?.totals.stables)} />
            <Stat label="Volume DEX 24 jam" value={usd(data?.totals.dex24h)} />
            <Stat label="Fees 24 jam" value={usd(data?.totals.fees24h)} />
          </div>
        </Panel>
        <Panel title="Peringkat" meta={data?.failed.length ? `tidak termuat: ${data.failed.join(", ")}` : undefined} className="h-[70dvh] lg:h-auto lg:flex-1">
          <div className="border-b border-line px-2 py-1.5">
            <Pills options={TABS} value={tab} onChange={setTab} />
          </div>
          {error && !data ? (
            <Notice error>DefiLlama gagal dimuat: {error}</Notice>
          ) : !data ? (
            <Notice>Mengambil data dari DefiLlama.</Notice>
          ) : (
            <Table tab={tab} data={data} />
          )}
        </Panel>
      </div>
      <div className="flex min-h-0 flex-col gap-1.5 lg:overflow-y-auto">
        <Bitcoin />
      </div>
    </div>
  );
}
