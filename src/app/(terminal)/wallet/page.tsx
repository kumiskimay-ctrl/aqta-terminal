"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import type { ExplorerData, TxView } from "@/app/api/explorer/route";
import type { Holding, PortfolioData } from "@/app/api/portfolio/route";
import { Icon } from "@/components/icons";
import { PageIntro, CoinIcon, DataTable, Kpi, Notice, Panel, SkeletonRows, Tabs, freshness, useApi, type Column } from "@/components/ui";
import { isEvmAddress, shortAddress } from "@/lib/assets";
import { amount, dateWib, price, usd } from "@/lib/format";
import { ADDRESS_LABELS } from "@/lib/labels";
import { useTerminal } from "@/lib/store";
import dynamic from "next/dynamic";
import { LazyFallback } from "@/components/LazyFallback";

const OnChainFlow = dynamic(() => import("@/components/wallet/OnChainFlow"), { loading: LazyFallback });

type Tab = "portfolio" | "explorer" | "watch" | "flow";
const TABS: [Tab, string][] = [
  ["portfolio", "Portofolio"],
  ["explorer", "Explorer tx & alamat"],
  ["watch", "Pantau wallet whale"],
  ["flow", "On-Chain Flow"],
];
const WATCH_KEY = "aqta:watch:v1";
const CHAIN_COLORS = ["#627eea", "#2f6bff", "#28a0f0", "#ff0420", "#8247e5", "#f0b90b"];

function AddressForm({ onSubmit, placeholder }: { onSubmit: (v: string) => void; placeholder: string }) {
  const [draft, setDraft] = useState("");
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (draft.trim()) onSubmit(draft.trim());
      }}
    >
      <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} className="input h-10 flex-1 font-mono text-[12.5px]" spellCheck={false} />
      <button type="submit" className="btn btn-primary h-10">
        <Icon name="search" size={16} /> Cari
      </button>
    </form>
  );
}

function Portfolio({ address }: { address: string | null }) {
  const { run } = useTerminal();
  const { data, error } = useApi<PortfolioData>(address ? `/api/portfolio?address=${address}` : null, 120_000);
  const [hideSmall, setHideSmall] = useState(true);
  const rows = useMemo(() => (data?.holdings ?? []).filter((h) => !hideSmall || (h.usd ?? 0) >= 1), [data, hideSmall]);

  const columns: Column<Holding>[] = [
    {
      key: "symbol",
      label: "Aset",
      sticky: true,
      value: (r) => r.symbol,
      render: (r) => (
        <span className="flex items-center gap-2.5">
          <CoinIcon src={r.icon} symbol={r.symbol} size={22} />
          <span>
            <span className="block font-semibold">{r.symbol}</span>
            <span className="block max-w-40 truncate text-[11px] text-fg-dim">{r.name}</span>
          </span>
        </span>
      ),
    },
    { key: "chain", label: "Chain", value: (r) => r.chain, render: (r) => <span className="chip">{r.chain}</span> },
    { key: "amount", label: "Jumlah", align: "right", value: (r) => r.amount, render: (r) => amount(r.amount) },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => (r.price != null ? `$${price(r.price)}` : "–") },
    { key: "usd", label: "Nilai", align: "right", value: (r) => r.usd, render: (r) => <span className="font-semibold">{usd(r.usd)}</span> },
    { key: "share", label: "Porsi", align: "right", value: (r) => r.usd, render: (r) => (r.usd && data?.totalUsd ? `${((r.usd / data.totalUsd) * 100).toFixed(1)}%` : "–") },
  ];

  if (!address)
    return (
      <Panel title="Portofolio multi-chain">
        <div className="space-y-3 p-4">
          <p className="text-fg-dim">Tempel alamat wallet EVM untuk melihat semua token di Ethereum, Base, Arbitrum, Optimism, Polygon, dan BNB Chain.</p>
          <AddressForm onSubmit={(v) => isEvmAddress(v) && run({ type: "setWallet", address: v })} placeholder="0x…" />
        </div>
      </Panel>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="panel flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[14px] text-wallet">{data?.ens ?? shortAddress(address)}</span>
            {data?.isContract && <span className="chip">Kontrak</span>}
            {data?.labels.map((l) => (
              <span key={l} className="chip text-violet">
                {l}
              </span>
            ))}
          </div>
          <p className="mt-1 font-mono text-[30px] font-semibold tracking-tight">{data ? usd(data.totalUsd) : "…"}</p>
          <p className="truncate font-mono text-[11px] text-fg-faint">{address}</p>
        </div>
        <div className="md:w-96">
          <AddressForm onSubmit={(v) => isEvmAddress(v) && run({ type: "setWallet", address: v })} placeholder="Ganti alamat 0x…" />
        </div>
      </div>
      {error && !data ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <SkeletonRows rows={10} />
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-[20rem_minmax(0,1fr)]">
          <Panel title="Sebaran per chain">
            <div className="space-y-3 px-4 py-3">
              <div className="flex h-3 overflow-hidden rounded-full bg-raised">
                {data.chains.map((c, i) => (
                  <div key={c.id} style={{ width: `${data.totalUsd ? (c.usd / data.totalUsd) * 100 : 0}%`, background: CHAIN_COLORS[i] }} />
                ))}
              </div>
              <ul className="space-y-2">
                {data.chains.map((c, i) => (
                  <li key={c.id} className="flex items-center justify-between text-[12.5px]">
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: CHAIN_COLORS[i] }} />
                      {c.name}
                      {!c.ok && <span className="text-[10.5px] text-down">gagal</span>}
                    </span>
                    <span className="font-mono">{usd(c.usd)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
          <Panel
            title="Token"
            meta={
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={hideSmall} onChange={(e) => setHideSmall(e.target.checked)} className="accent-[var(--color-tick)]" /> Sembunyikan &lt; $1 · {freshness(data, error)}
              </label>
            }
            className="min-h-[50dvh]"
          >
            <DataTable rows={rows} columns={columns} rowKey={(r) => `${r.chain}:${r.address ?? r.symbol}`} initialSort={{ key: "usd", dir: -1 }} empty="Tidak ada token bernilai." />
          </Panel>
        </div>
      )}
    </div>
  );
}

function TxCard({ tx }: { tx: TxView }) {
  const row = (k: string, v: React.ReactNode) => (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 border-b border-line/50 px-4 py-2.5 text-[12.5px]">
      <span className="text-fg-dim">{k}</span>
      <span className="min-w-0 break-all">{v}</span>
    </div>
  );
  const who = (a: string | null, l: string | null) =>
    a ? (
      <span>
        {l && <span className="chip mr-2 text-violet">{l}</span>}
        <span className="font-mono">{a}</span>
      </span>
    ) : (
      "–"
    );
  return (
    <Panel title="Detail transaksi" meta={<a href={tx.link} target="_blank" rel="noopener noreferrer" className="text-tick">Buka di explorer ↗</a>}>
      {row("Hash", <span className="font-mono">{tx.hash}</span>)}
      {row("Chain", tx.chain)}
      {row("Status", <span className={tx.status === "sukses" ? "text-up" : tx.status === "gagal" ? "text-down" : "text-tick"}>{tx.status}</span>)}
      {row("Blok", tx.block?.toLocaleString("en-US") ?? "–")}
      {row("Waktu", tx.time ? dateWib(tx.time) : "–")}
      {row("Dari", who(tx.from, tx.fromLabel))}
      {row("Ke", who(tx.to, tx.toLabel))}
      {row("Nilai", `${amount(tx.value)} ${tx.symbol}${tx.usd != null ? ` (${usd(tx.usd)})` : ""}`)}
      {row("Biaya", tx.fee != null ? `${tx.fee.toFixed(6)} ${tx.symbol}` : "–")}
      {row("Metode", tx.method ?? "transfer")}
      {tx.transfers.length > 0 &&
        row(
          "Transfer token",
          <ul className="space-y-1">
            {tx.transfers.map((t, i) => (
              <li key={i}>
                <b>{amount(t.amount)} {t.symbol}</b> {t.usd != null && <span className="text-fg-dim">({usd(t.usd)})</span>}{" "}
                <span className="text-fg-faint">
                  {shortAddress(t.from)} → {shortAddress(t.to)}
                </span>
              </li>
            ))}
          </ul>,
        )}
    </Panel>
  );
}

function Explorer({ initial }: { initial: string }) {
  const [q, setQ] = useState(initial);
  const { data, error } = useApi<ExplorerData>(q ? `/api/explorer?q=${encodeURIComponent(q)}` : null, 60_000);
  const { run } = useTerminal();
  const txCols: Column<TxView>[] = [
    { key: "time", label: "Waktu", value: (r) => r.time, render: (r) => (r.time ? dateWib(r.time) : "–") },
    { key: "hash", label: "Hash", value: (r) => r.hash, render: (r) => <button type="button" onClick={() => setQ(r.hash)} className="font-mono text-wallet hover:underline">{r.hash.slice(0, 12)}…</button> },
    { key: "method", label: "Metode", value: (r) => r.method, render: (r) => <span className="chip">{(r.method ?? "transfer").slice(0, 18)}</span> },
    { key: "from", label: "Dari", value: (r) => r.from, render: (r) => r.fromLabel ?? shortAddress(r.from) },
    { key: "to", label: "Ke", value: (r) => r.to, render: (r) => (r.to ? (r.toLabel ?? shortAddress(r.to)) : "–") },
    { key: "value", label: "Nilai", align: "right", value: (r) => r.usd ?? r.value, render: (r) => (r.usd != null && r.usd > 0 ? usd(r.usd) : `${amount(r.value)} ${r.symbol}`) },
    { key: "status", label: "Status", value: (r) => r.status, render: (r) => <span className={r.status === "sukses" ? "text-up" : "text-down"}>{r.status}</span> },
  ];
  return (
    <div className="flex flex-col gap-3">
      <div className="panel p-4">
        <AddressForm onSubmit={setQ} placeholder="Tempel hash transaksi (0x…64) atau alamat (0x…40)" />
        <p className="mt-2 text-[11.5px] text-fg-faint">Mencari otomatis di Ethereum, BNB Chain, Base, Arbitrum, Optimism, dan Polygon. Label alamat dari daftar bursa dikenal + tag publik Blockscout.</p>
      </div>
      {!q ? null : error && !data ? (
        <Notice error>{error}</Notice>
      ) : !data ? (
        <SkeletonRows rows={8} />
      ) : data.kind === "none" ? (
        <Notice>{data.message}</Notice>
      ) : data.kind === "tx" ? (
        <TxCard tx={data.tx} />
      ) : (
        <>
          <div className="panel flex flex-col gap-2 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[14px] text-wallet">{data.address.ens ?? data.address.address}</span>
              {data.address.isContract && <span className="chip">Kontrak</span>}
              {data.address.token && <span className="chip text-tick">Token {data.address.token.symbol}</span>}
              {data.address.labels.map((l) => (
                <span key={l} className="chip text-violet">
                  {l}
                </span>
              ))}
              <button type="button" className="btn ml-auto h-8 text-[12px]" onClick={() => run({ type: "setWallet", address: data.address.address })}>
                Lihat portofolio
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {data.address.chains.map((c) => (
              <Kpi key={c.chain} label={c.chain} value={`${amount(c.balance)} ${c.symbol}`} sub={`${c.usd != null ? usd(c.usd) : ""}${c.txs != null ? ` · ${c.txs.toLocaleString("en-US")} tx` : ""}`} />
            ))}
          </div>
          <Panel title="Transaksi terbaru" meta={data.address.recent[0]?.chain}>
            <DataTable rows={data.address.recent} columns={txCols} rowKey={(r) => r.hash} />
          </Panel>
        </>
      )}
    </div>
  );
}

function Watch() {
  const { run } = useTerminal();
  const router = useRouter();
  const [list, setList] = useState<{ address: string; note: string }[]>([]);
  const [note, setNote] = useState("");
  useEffect(() => {
    try {
      setList(JSON.parse(localStorage.getItem(WATCH_KEY) ?? "[]"));
    } catch {}
  }, []);
  const save = (next: typeof list) => {
    setList(next);
    try {
      localStorage.setItem(WATCH_KEY, JSON.stringify(next));
    } catch {}
  };
  const known = Object.entries(ADDRESS_LABELS).filter(([, l]) => l.kind !== "burn");
  const open = (a: string) => {
    run({ type: "setWallet", address: a });
    router.replace("/wallet?tab=portfolio");
  };
  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      <Panel title="Wallet pantauan saya" meta={`${list.length} alamat`}>
        <div className="space-y-2 border-b border-line/70 p-3">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Catatan (mis. Whale ETH 1)" className="input h-9 w-full" />
          <AddressForm onSubmit={(v) => isEvmAddress(v) && save([{ address: v, note: note || shortAddress(v) }, ...list.filter((x) => x.address.toLowerCase() !== v.toLowerCase())])} placeholder="Tambah alamat 0x…" />
        </div>
        {list.length === 0 ? (
          <Notice>Belum ada. Tambah alamat whale atau smart money yang ingin dipantau.</Notice>
        ) : (
          <ul className="divide-y divide-line/50">
            {list.map((w) => (
              <li key={w.address} className="flex items-center gap-3 px-4 py-2.5">
                <button type="button" onClick={() => open(w.address)} className="min-w-0 flex-1 text-left">
                  <span className="block font-medium">{w.note}</span>
                  <span className="block truncate font-mono text-[11px] text-fg-dim">{w.address}</span>
                </button>
                <button type="button" className="text-fg-faint hover:text-down" onClick={() => save(list.filter((x) => x.address !== w.address))} aria-label="Hapus">
                  <Icon name="close" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Entitas dikenal" meta="bursa, market maker, treasury">
        <ul className="divide-y divide-line/50">
          {known.map(([a, l]) => (
            <li key={a}>
              <button type="button" onClick={() => open(a)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-raised/50">
                <span className="chip w-24 justify-center">{{ cex: "Bursa", mm: "Market maker", fund: "Dana", issuer: "Penerbit", whale: "Whale", burn: "" }[l.kind]}</span>
                <span className="flex-1 font-medium">{l.name}</span>
                <span className="font-mono text-[11px] text-fg-dim">{shortAddress(a)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

const INTRO: Record<string, [string, string, string]> = {
  portfolio: ["Portofolio", "Saldo wallet di banyak chain dalam satu tampilan, dengan nilai dalam dolar.", "Hanya membaca alamat publik; tidak ada akses ke dana Anda."],
  explorer: ["Explorer transaksi dan alamat", "Periksa transaksi atau alamat apa pun dan lihat riwayatnya.", "Tempel hash transaksi atau alamat wallet."],
  watch: ["Pantau wallet whale", "Daftar wallet besar yang Anda ikuti, dengan notifikasi saat bergerak.", "Notifikasi muncul selama aplikasi terbuka di browser."],
  flow: ["On-Chain Flow", "Aliran dana masuk dan keluar bursa serta wallet besar.", "Dana masuk ke bursa sering berarti potensi jual; keluar berarti disimpan."],
};

function Inner() {
  const { state } = useTerminal();
  const params = useSearchParams();
  const router = useRouter();
  const tab = (TABS.find(([id]) => id === params.get("tab"))?.[0] ?? "portfolio") as Tab;
  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <Tabs tabs={TABS} value={tab} onChange={(t) => router.replace(`/wallet?tab=${t}`, { scroll: false })} className="self-start max-w-full" />
      {INTRO[tab] && <PageIntro title={INTRO[tab][0]} what={INTRO[tab][1]} read={INTRO[tab][2]} />}
      {tab === "portfolio" && <Portfolio address={state.wallet} />}
      {tab === "explorer" && <Explorer initial={params.get("q") ?? ""} />}
      {tab === "watch" && <Watch />}
      {tab === "flow" && <OnChainFlow />}
    </div>
  );
}

/** Wallet & Explorer: portofolio multi-chain, explorer tx/alamat dengan label, daftar pantau whale. */
export default function WalletPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
