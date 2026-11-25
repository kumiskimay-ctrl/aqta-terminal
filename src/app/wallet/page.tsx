"use client";

import { useState, type KeyboardEvent } from "react";
import { DataTable, Notice, Panel, Stat, freshness, useApi, type Column } from "@/components/ui";
import { isEvmAddress, shortAddress } from "@/lib/assets";
import { amount, dateWib, usd } from "@/lib/format";
import { useTerminal } from "@/lib/store";
import type { WalletData, WalletTx } from "@/lib/types";

interface Holding {
  key: string;
  chain: string;
  symbol: string;
  amount: number;
  usd: number | null;
}

/** Wallet inspector: saldo koin native dan token utama di lima chain EVM untuk wallet aktif. */
export default function WalletPage() {
  const { state, run } = useTerminal();
  const [draft, setDraft] = useState("");
  const [invalid, setInvalid] = useState(false);
  const { data, error } = useApi<WalletData>(state.wallet ? `/api/wallet?address=${state.wallet}` : null, 60_000);

  const submit = () => {
    const address = draft.trim();
    if (!isEvmAddress(address)) return setInvalid(true);
    run({ type: "setWallet", address });
    setDraft("");
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") submit();
  };

  const holdings: Holding[] = (data?.chains ?? []).flatMap((c) =>
    [c.native, ...c.tokens]
      .filter((t) => t != null && t.amount > 0)
      .map((t) => ({ key: `${c.id}:${t!.symbol}`, chain: c.name, symbol: t!.symbol, amount: t!.amount, usd: t!.usd })),
  );

  const columns: Column<Holding>[] = [
    { key: "symbol", label: "Aset", value: (r) => r.symbol, className: "font-mono text-[11.5px] font-semibold" },
    { key: "chain", label: "Chain", value: (r) => r.chain, className: "text-fg-dim" },
    { key: "amount", label: "Jumlah", align: "right", value: (r) => r.amount, render: (r) => amount(r.amount) },
    { key: "usd", label: "Nilai", align: "right", value: (r) => r.usd, render: (r) => usd(r.usd) },
    {
      key: "share",
      label: "Porsi",
      align: "right",
      value: (r) => r.usd,
      render: (r) => (r.usd != null && data?.totalUsd ? `${((r.usd / data.totalUsd) * 100).toFixed(1)}%` : "–"),
    },
  ];
  const txColumns: Column<WalletTx>[] = [
    { key: "at", label: "Waktu", value: (r) => r.at, render: (r) => dateWib(r.at), className: "font-mono text-[11.5px]" },
    { key: "chain", label: "Chain", value: (r) => r.chain, className: "text-fg-dim" },
    {
      key: "dir",
      label: "Arah",
      value: (r) => r.from,
      render: (r) =>
        r.from.toLowerCase() === state.wallet?.toLowerCase() ? (
          <span className="text-down">keluar ke {shortAddress(r.to || "0x")}</span>
        ) : (
          <span className="text-up">masuk dari {shortAddress(r.from)}</span>
        ),
    },
    { key: "value", label: "Nilai", align: "right", value: (r) => r.value, render: (r) => `${amount(r.value)} ${r.symbol}` },
    { key: "status", label: "Status", value: (r) => (r.failed ? "gagal" : "sukses"), className: "text-fg-dim" },
  ];

  return (
    <div className="grid grid-cols-1 gap-1.5 p-1.5 lg:h-full lg:grid-cols-2">
      <div className="flex min-h-0 flex-col gap-1.5">
        <Panel title="Wallet" meta={state.wallet ? freshness(data, error) : undefined} className="shrink-0">
          <div className="flex items-center gap-2 border-b border-line px-2.5 py-1.5">
            <input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setInvalid(false);
              }}
              onKeyDown={onKeyDown}
              aria-label="Alamat wallet EVM"
              placeholder="Tempel alamat 0x, lalu Enter"
              spellCheck={false}
              className="h-6 min-w-0 flex-1 rounded bg-raised px-2 font-mono text-[11.5px] outline-none placeholder:font-sans placeholder:text-fg-dim"
            />
            <button type="button" onClick={submit} className="h-6 rounded bg-tick px-2.5 text-[11.5px] font-semibold text-canvas">
              Periksa
            </button>
          </div>
          {invalid && <Notice error>Alamat EVM berisi 0x diikuti 40 karakter heksadesimal.</Notice>}
          {state.wallet && (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] divide-x divide-line">
              <Stat label="Alamat aktif" value={<span className="text-wallet">{state.wallet}</span>} valueClass="text-[11.5px]" />
              <Stat label="Nilai terpantau" value={data ? usd(data.totalUsd) : "–"} sub="koin native dan token utama" />
            </div>
          )}
        </Panel>

        <Panel title="Saldo" meta={data ? `${holdings.length} aset di ${data.chains.filter((c) => c.ok).length} chain` : undefined} className="h-[60dvh] lg:h-auto lg:flex-1">
          {!state.wallet ? (
            <Notice>Belum ada wallet aktif. Tempel alamat di atas atau di command bar.</Notice>
          ) : error && !data ? (
            <Notice error>{error}</Notice>
          ) : !data ? (
            <Notice>Membaca saldo dari RPC publik Ethereum, BNB Chain, Base, Arbitrum, dan Polygon.</Notice>
          ) : (
            <>
              <DataTable rows={holdings} columns={columns} rowKey={(r) => r.key} initialSort={{ key: "usd", dir: -1 }} empty="Tidak ada saldo pada aset yang dipantau." />
              {data.chains.some((c) => !c.ok) && (
                <Notice>RPC tidak menjawab: {data.chains.filter((c) => !c.ok).map((c) => c.name).join(", ")}.</Notice>
              )}
            </>
          )}
        </Panel>
      </div>

      <div className="flex min-h-0 flex-col gap-1.5">
        <Panel title="Aktivitas per chain" className="shrink-0">
          {data ? (
            <div className="grid grid-cols-2 divide-x divide-line sm:grid-cols-5">
              {data.chains.map((c) => (
                <Stat key={c.id} label={c.name} value={c.txCount?.toLocaleString("en-US") ?? "–"} sub="tx keluar" />
              ))}
            </div>
          ) : (
            <Notice>Jumlah transaksi keluar tiap chain muncul setelah wallet diperiksa.</Notice>
          )}
        </Panel>
        <Panel title="Riwayat transaksi" meta="Ethereum dan BNB Chain" className="h-[60dvh] lg:h-auto lg:flex-1">
          {!data ? (
            <Notice>Riwayat muncul setelah wallet diperiksa.</Notice>
          ) : data.history === null ? (
            <Notice>
              Riwayat butuh kunci API Etherscan (gratis). Isi ETHERSCAN_API_KEY di file .env.local, lalu jalankan ulang npm
              run dev. Sementara itu tekan g lalu b untuk membuka wallet ini di BscScan.
            </Notice>
          ) : (
            <DataTable rows={data.history} columns={txColumns} rowKey={(r) => `${r.chain}:${r.hash}`} empty="Belum ada transaksi di dua chain ini." />
          )}
        </Panel>
      </div>
    </div>
  );
}
