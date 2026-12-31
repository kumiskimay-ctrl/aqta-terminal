"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type KeyboardEvent, type RefObject } from "react";
import type { SearchCoin } from "@/app/api/search/route";
import { coinsToAssets, registerAssets, resolveAsset } from "@/lib/assets";
import { MODULES } from "@/lib/modules";
import { search, type Result, type ResultKind } from "@/lib/commands";
import { useTerminal } from "@/lib/store";

const SECTION: Record<ResultKind, string> = {
  ticker: "Ticker",
  tool: "Tool",
  wallet: "Wallet",
  action: "Aksi",
  coin: "Crypto",
  page: "Modul",
};

const TITLE_STYLE: Record<ResultKind, string> = {
  ticker: "font-mono font-semibold text-tick",
  tool: "",
  wallet: "text-wallet",
  action: "",
  coin: "font-semibold",
  page: "",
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
  const router = useRouter();
  const [remote, setRemote] = useState<SearchCoin[]>([]);

  // Cari di seluruh katalog CoinGecko (±17 ribu koin) setelah pengguna berhenti mengetik sebentar.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || q.startsWith("0x")) {
      setRemote([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((r) => r.json() as Promise<{ coins?: SearchCoin[] }>)
        .then((d) => setRemote(d.coins ?? []))
        .catch(() => {});
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const results = useMemo(() => {
    // Sebelum mengetik tidak ada saran apa pun.
    if (!query.trim()) return [];
    // Tautan ke situs luar tidak ditampilkan; pencarian hanya untuk isi aplikasi.
    const local = search(query, { asset, wallet: state.wallet, pinned: state.pinned, recents: state.recents }).filter((r) => r.kind !== "tool");
    const q = query.trim().toLowerCase();
    const pages: Result[] =
      q.length >= 2
        ? MODULES.filter((m) => m.name.toLowerCase().includes(q) || m.short.toLowerCase().includes(q)).map((m) => ({
            id: `page:${m.href}`,
            kind: "page" as const,
            title: m.name,
            detail: m.desc,
            action: { type: "navigate" as const, href: m.href },
          }))
        : [];
    const coinsFound: Result[] = remote.map((c) => ({
      id: `coin:${c.id}`,
      kind: "coin" as const,
      title: c.symbol.toUpperCase(),
      detail: `${c.name}${c.rank ? ` · rank #${c.rank}` : ""}`,
      hint: "detail",
      action: { type: "navigate" as const, href: `/coin/${c.id}`, symbol: c.symbol, coin: { id: c.id, symbol: c.symbol, name: c.name } },
    }));
    const found = [...local, ...pages, ...coinsFound];
    // Tebakan "ticker manual" hanya muncul kalau tidak ada hasil lain.
    const real = found.filter((r) => !r.detail.startsWith("Ticker manual"));
    return real.length ? real : found;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `coins` menandai katalog bertambah
  }, [query, asset, coins, state.wallet, state.pinned, state.recents, remote]);
  const optionId = (i: number) => `${listId}-opt-${i}`;

  useEffect(() => {
    if (open) document.getElementById(`${listId}-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, open, listId]);

  const close = () => {
    setQuery("");
    setActive(0);
    inputRef.current?.blur();
  };

  const go = (href: string, result: Result) => {
    run(result.action);
    router.push(href);
    close();
  };

  const execute = (result: Result | undefined) => {
    if (!result) return;
    const action = result.action;
    if (action.type === "navigate") {
      if (action.coin) registerAssets(coinsToAssets([action.coin]));
      run(action);
      router.push(action.href);
      close();
      return;
    }
    // Ticker yang dikenal membuka halamannya, bukan hanya mengganti ticker aktif.
    if (action.type === "setTicker") {
      const a = resolveAsset(action.symbol);
      if (a.cls === "equity" && a.symbol.endsWith(".JK")) return go(`/stocks?tab=detail&kode=${a.base}`, result);
      if (a.cls === "crypto" && a.gecko) return go(`/coin/${a.gecko}`, result);
      if (a.cls === "crypto" && !a.base.includes(":")) {
        // Koin di luar katalog lokal: cari id CoinGecko-nya lalu buka.
        run(action);
        fetch(`/api/search?q=${encodeURIComponent(a.base)}`)
          .then((r) => r.json() as Promise<{ coins?: SearchCoin[] }>)
          .then((d) => {
            const hit = d.coins?.find((c) => c.symbol.toLowerCase() === a.base.toLowerCase());
            if (hit) {
              registerAssets(coinsToAssets([{ id: hit.id, symbol: hit.symbol, name: hit.name }]));
              router.push(`/coin/${hit.id}`);
            }
          })
          .catch(() => {});
        close();
        return;
      }
    }
    run(action);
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
        className={`relative z-30 flex h-9 items-center gap-2 rounded-xl border bg-panel/80 px-3 transition ${
          open ? "border-tick shadow-[0_0_0_3px_rgb(255_171_46/0.15)]" : "border-line-strong"
        }`}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-fg-dim" aria-hidden>
          <path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" />
        </svg>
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
          aria-expanded={open && query.trim().length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results.length ? optionId(active) : undefined}
          placeholder="Cari koin, saham IDX, modul, atau alamat 0x…"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-fg-faint"
        />
        <span aria-hidden className="hidden shrink-0 items-center gap-1 sm:flex">
          <kbd className="kbd">{mod}</kbd>
          <kbd className="kbd">K</kbd>
        </span>
      </div>

      {open && (
        <>
          {/* Meredupkan area kerja; klik di sini menutup hasil karena input kehilangan fokus. */}
          <div aria-hidden className="fixed inset-x-0 bottom-0 top-14 z-20 bg-canvas/75 backdrop-blur-sm" />

          {query.trim() && (
          /* Layar sempit: hasil memakai lebar penuh; layar lebar: menempel di bawah input. */
          <div className="fixed inset-x-2 top-16 z-40 overflow-hidden rounded-2xl border border-line-strong bg-panel shadow-[0_20px_48px_rgb(3_8_14/0.65)] sm:absolute sm:inset-x-0 sm:top-full sm:mt-2">
            <ul
              id={listId}
              role="listbox"
              aria-label="Hasil perintah"
              className="max-h-[min(30rem,66dvh)] overflow-y-auto py-1"
            >
              {results.length === 0 && (
                <li role="presentation" className="px-2.5 py-3 text-fg-dim">
                  Tidak ada yang cocok. Ketik kode koin atau saham, nama menu, atau tempel alamat 0x.
                </li>
              )}
              {results.map((r, i) => (
                <li key={r.id} role="presentation">
                  {r.kind !== results[i - 1]?.kind && (
                    <div className="px-3 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-wider text-fg-faint">{SECTION[r.kind]}</div>
                  )}
                  <div
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === active}
                    onMouseMove={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execute(r)}
                    className={`grid cursor-pointer grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] items-baseline gap-3 px-3 py-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] ${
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

          </div>
          )}
        </>
      )}
    </div>
  );
}
