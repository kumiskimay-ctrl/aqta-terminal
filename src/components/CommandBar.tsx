"use client";

import { useEffect, useId, useMemo, useState, type KeyboardEvent, type RefObject } from "react";
import { IDX_STOCKS } from "@/data/idx";
import { search, type Result, type ResultKind } from "@/lib/commands";
import { useTerminal } from "@/lib/store";

const SECTION: Record<ResultKind, string> = {
  ticker: "Ticker",
  tool: "Tool",
  wallet: "Wallet",
  action: "Aksi",
};

const TITLE_STYLE: Record<ResultKind, string> = {
  ticker: "font-mono font-semibold text-tick",
  tool: "",
  wallet: "text-wallet",
  action: "",
};

interface Props {
  inputRef: RefObject<HTMLInputElement | null>;
  /** Label tombol pengubah: Ctrl atau ⌘ */
  mod: string;
}

/**
 * Baris perintah yang selalu terlihat di header.
 * Fokus lewat Ctrl/⌘ K atau `/`; hasil muncul tepat di bawahnya.
 */
export function CommandBar({ inputRef, mod }: Props) {
  const { state, asset, coins, run } = useTerminal();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();

  const results = useMemo(
    () => search(query, { asset, wallet: state.wallet, pinned: state.pinned, recents: state.recents }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `coins` menandai katalog bertambah
    [query, asset, coins, state.wallet, state.pinned, state.recents],
  );
  const optionId = (i: number) => `${listId}-opt-${i}`;

  useEffect(() => {
    if (open) document.getElementById(`${listId}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, open, listId]);

  const close = () => {
    setQuery("");
    setActive(0);
    inputRef.current?.blur();
  };

  const execute = (result: Result | undefined) => {
    if (!result) return;
    run(result.action);
    close();
  };

  const move = (step: number) =>
    setActive((i) => (results.length ? (i + step + results.length) % results.length : 0));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      execute(results[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      if (query) {
        setQuery("");
        setActive(0);
      } else close();
    }
  };

  return (
    <div className="relative max-w-3xl">
      <div
        className={`flex h-7 items-center gap-2 rounded-md border bg-canvas px-2 ${
          open ? "border-tick" : "border-line-strong"
        }`}
      >
        <span aria-hidden className="font-mono text-tick">
          &gt;
        </span>
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-label="Command bar"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results.length ? optionId(active) : undefined}
          placeholder="Cari ticker kripto atau saham IDX, tool, atau alamat 0x…"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent font-mono text-[12px] text-fg outline-none placeholder:text-fg-dim"
        />
        <span aria-hidden className="hidden shrink-0 items-center gap-1 sm:flex">
          <kbd className="kbd">{mod}</kbd>
          <kbd className="kbd">K</kbd>
        </span>
      </div>

      {open && (
        <>
          {/* Meredupkan area kerja; klik di sini menutup hasil karena input kehilangan fokus. */}
          <div aria-hidden className="fixed inset-x-0 bottom-0 top-10 z-20 bg-canvas/75" />

          {/* Layar sempit: hasil memakai lebar penuh; layar lebar: menempel di bawah input. */}
          <div className="fixed inset-x-2 top-11 z-40 overflow-hidden rounded-lg border border-line-strong bg-panel shadow-[0_20px_48px_rgb(3_8_14/0.65)] sm:absolute sm:inset-x-0 sm:top-full sm:mt-1.5">
            <ul
              id={listId}
              role="listbox"
              aria-label="Hasil perintah"
              className="max-h-[min(30rem,66dvh)] overflow-y-auto py-1"
            >
              {results.length === 0 && (
                <li role="presentation" className="px-2.5 py-3 text-fg-dim">
                  Tidak ada yang cocok. Ketik ticker seperti LINK, kata kunci tool seperti tv, atau
                  tempel alamat 0x.
                </li>
              )}
              {results.map((r, i) => (
                <li key={r.id} role="presentation">
                  {r.kind !== results[i - 1]?.kind && (
                    <div className="px-2.5 pb-0.5 pt-1.5 text-[11px] text-fg-dim">{SECTION[r.kind]}</div>
                  )}
                  <div
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execute(r)}
                    className={`grid cursor-pointer grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] items-baseline gap-3 px-2.5 py-[3px] sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] ${
                      i === active ? "bg-raised shadow-[inset_2px_0_0_var(--color-tick)]" : ""
                    }`}
                  >
                    <span className={`truncate ${TITLE_STYLE[r.kind]}`}>{r.title}</span>
                    <span className="truncate font-mono text-[11.5px] text-fg-dim">{r.detail}</span>
                    <span className="hidden font-mono text-[11px] text-fg-dim sm:block">{r.hint}</span>
                  </div>
                </li>
              ))}
            </ul>

            <p className="flex flex-wrap gap-x-4 gap-y-0.5 border-t border-line px-2.5 py-1.5 text-[11.5px] text-fg-dim">
              <span>
                <code className="font-mono text-fg">eth</code> ganti ticker
              </span>
              <span>
                <code className="font-mono text-fg">tv</code> buka TradingView
              </span>
              <span>
                <code className="font-mono text-fg">sol cg</code> CoinGlass untuk SOL
              </span>
              <span>
                <code className="font-mono text-fg">0x…</code> pasang wallet
              </span>
              <span className="hidden sm:ml-auto sm:inline">
                Katalog: {coins > 0 ? `${coins} kripto teratas` : "kripto belum termuat"},{" "}
                {IDX_STOCKS.length} saham IDX
              </span>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
