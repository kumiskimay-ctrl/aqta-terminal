"use client";

import { Fragment, useState, type KeyboardEvent } from "react";
import { findSymbol, looksLikeTicker, resolveAsset, type Asset } from "@/lib/assets";
import { useTerminal } from "@/lib/store";

/** ID aset di tiap platform; menjelaskan kenapa sebuah tool bisa atau tidak bisa deep-link. */
function identifiers(asset: Asset): [string, string | undefined][] {
  const shared: [string, string | undefined][] = [
    ["TradingView", asset.tv],
    ["Trading Econ.", asset.te],
  ];
  if (asset.cls === "equity") return shared;
  return [...shared, ["Binance", asset.binance], ["CoinGecko", asset.gecko]];
}

const ICON_BUTTON =
  "grid size-[18px] place-items-center font-mono text-[11px] text-fg-dim hover:bg-line-strong hover:text-fg disabled:opacity-30";

/** Watchlist milik pengguna: tambah, hapus, dan urutkan sendiri. Urutannya dipakai tombol [ dan ]. */
export function Watchlist() {
  const { state, asset, run } = useTerminal();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    const input = draft.trim();
    if (!input) return;
    if (!looksLikeTicker(input)) {
      setError("Bukan ticker. Contoh: SOL, BBRI.JK, NASDAQ:AAPL.");
      return;
    }
    const symbol = findSymbol(input);
    if (state.pinned.includes(symbol)) {
      setError(`${symbol} sudah ada di watchlist.`);
      return;
    }
    run({ type: "togglePin", symbol });
    setDraft("");
    setError(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      add();
    } else if (e.key === "Escape") e.currentTarget.blur();
  };

  return (
    <section aria-label="Watchlist" className="panel flex min-h-40 flex-1 flex-col">
      <h2 className="panel-title">
        <span>Watchlist</span>
        <span aria-hidden className="flex gap-1">
          <kbd className="kbd">[</kbd>
          <kbd className="kbd">]</kbd>
        </span>
      </h2>

      <div className="flex items-center gap-1.5 border-b border-line px-2 py-1">
        <span aria-hidden className="font-mono text-tick">
          +
        </span>
        <input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          onKeyDown={onKeyDown}
          aria-label="Tambah ticker ke watchlist"
          placeholder="Tambah ticker, lalu Enter"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="h-5 min-w-0 flex-1 bg-transparent font-mono text-[11.5px] uppercase outline-none placeholder:normal-case placeholder:text-fg-dim"
        />
        {!state.pinned.includes(asset.symbol) && (
          <button
            type="button"
            onClick={() => run({ type: "togglePin", symbol: asset.symbol })}
            className="shrink-0 px-1 text-[11px] text-tick hover:bg-raised"
          >
            + {asset.symbol}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="border-b border-line px-2 py-1 text-down">
          {error}
        </p>
      )}

      {state.pinned.length === 0 ? (
        <p className="px-2 py-2 text-fg-dim">
          Watchlist masih kosong. Ketik ticker di atas (kripto, saham IDX seperti BBRI, atau
          BURSA:SIMBOL), atau tekan tombol + untuk menambah ticker aktif.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {state.pinned.map((symbol, i) => {
            const current = symbol === asset.symbol;
            return (
              <li
                key={symbol}
                className={`group flex h-6 items-center ${
                  current ? "bg-raised shadow-[inset_2px_0_0_var(--color-tick)]" : "hover:bg-raised"
                }`}
              >
                <button
                  type="button"
                  aria-current={current ? "true" : undefined}
                  onClick={() => run({ type: "setTicker", symbol })}
                  className="grid h-full min-w-0 flex-1 grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2 px-2 text-left"
                >
                  <span className={`truncate font-mono text-[11.5px] font-medium ${current ? "text-tick" : ""}`}>
                    {symbol}
                  </span>
                  <span className="truncate text-fg-dim">{resolveAsset(symbol).name}</span>
                </button>
                <span className="flex shrink-0 pr-1 opacity-0 focus-within:opacity-100 group-hover:opacity-100">
                  <button
                    type="button"
                    aria-label={`Naikkan ${symbol}`}
                    disabled={i === 0}
                    onClick={() => run({ type: "movePin", symbol, dir: -1 })}
                    className={ICON_BUTTON}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Turunkan ${symbol}`}
                    disabled={i === state.pinned.length - 1}
                    onClick={() => run({ type: "movePin", symbol, dir: 1 })}
                    className={ICON_BUTTON}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus ${symbol} dari watchlist`}
                    onClick={() => run({ type: "togglePin", symbol })}
                    className={`${ICON_BUTTON} hover:text-down`}
                  >
                    ×
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function ContextPanel() {
  const { state, asset, run } = useTerminal();
  const recents = state.recents.filter((s) => s !== asset.symbol && !state.pinned.includes(s));

  return (
    <aside aria-label="Konteks aktif" className="flex min-h-0 flex-1 flex-col gap-1.5">
      <section className="panel shrink-0">
        <h2 className="panel-title">
          <span>Aktif</span>
          <span className="panel-meta">
            {asset.cls === "crypto" ? "kripto" : "saham"}
          </span>
        </h2>
        <div className="px-2.5 py-2">
          <p className="break-all font-mono text-[20px] font-semibold leading-tight text-tick">
            {asset.symbol}
          </p>
          <p className="truncate text-fg-dim">{asset.name}</p>
          <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-px">
            {identifiers(asset).map(([label, value]) => (
              <Fragment key={label}>
                <dt className="text-fg-dim">{label}</dt>
                <dd className="truncate text-right font-mono text-[11px]">
                  {value ?? <span className="text-fg-faint">belum dikenal</span>}
                </dd>
              </Fragment>
            ))}
            <dt className="text-fg-dim">Wallet</dt>
            <dd className="flex min-w-0 items-center justify-end gap-1 font-mono text-[11px]">
              {state.wallet ? (
                <>
                  <span className="truncate text-wallet" title={state.wallet}>
                    {state.wallet}
                  </span>
                  <button
                    type="button"
                    aria-label="Hapus wallet aktif"
                    onClick={() => run({ type: "clearWallet" })}
                    className={`${ICON_BUTTON} hover:text-down`}
                  >
                    ×
                  </button>
                </>
              ) : (
                <span className="font-sans text-fg-dim" title="Tempel alamat 0x di command bar">belum ada</span>
              )}
            </dd>
          </dl>
        </div>
      </section>

      <Watchlist />

      {recents.length > 0 && (
        <section className="panel shrink-0">
          <h2 className="panel-title">
            <span>Riwayat</span>
          </h2>
          <ul className="flex flex-wrap gap-1 px-2 py-1.5">
            {recents.map((symbol) => (
              <li key={symbol}>
                <button
                  type="button"
                  onClick={() => run({ type: "setTicker", symbol })}
                  className="border border-line-strong px-1.5 font-mono text-[11px] text-fg-dim hover:border-fg-dim hover:text-fg"
                >
                  {symbol}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
