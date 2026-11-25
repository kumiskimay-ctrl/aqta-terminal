"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_PINNED,
  coinsToAssets,
  isEvmAddress,
  registerAssets,
  type CoinRow,
  normalizeSymbol,
  resolveAsset,
  shortAddress,
  type Asset,
} from "./assets";
import type { Action } from "./commands";
import { toolById } from "./tools";

export interface TerminalState {
  /** Ticker aktif; semua panel dan deep-link membaca nilai ini */
  ticker: string;
  /** Alamat EVM aktif untuk tool wallet */
  wallet: string | null;
  pinned: string[];
  /** Ticker terakhir dipakai, terbaru di depan */
  recents: string[];
}

// Fase 4 memindahkan penyimpanan ini ke SQLite; bentuk state tetap sama.
const STORAGE_KEY = "aqta:context:v2";
const MAX_RECENTS = 8;
const COINS_KEY = "aqta:crypto300:v1";
const COINS_TTL_MS = 6 * 60 * 60 * 1000;

const INITIAL: TerminalState = {
  ticker: "BTC",
  wallet: null,
  pinned: DEFAULT_PINNED,
  recents: ["BTC"],
};

type Msg =
  | { type: "hydrate"; state: TerminalState }
  | { type: "setTicker"; symbol: string }
  | { type: "setWallet"; address: string | null }
  | { type: "togglePin"; symbol: string }
  | { type: "movePin"; symbol: string; dir: 1 | -1 };

function reducer(state: TerminalState, msg: Msg): TerminalState {
  switch (msg.type) {
    case "hydrate":
      return msg.state;
    case "setTicker":
      return {
        ...state,
        ticker: msg.symbol,
        recents: [msg.symbol, ...state.recents.filter((s) => s !== msg.symbol)].slice(0, MAX_RECENTS),
      };
    case "setWallet":
      return { ...state, wallet: msg.address };
    case "togglePin":
      return {
        ...state,
        pinned: state.pinned.includes(msg.symbol)
          ? state.pinned.filter((s) => s !== msg.symbol)
          : [...state.pinned, msg.symbol],
      };
    case "movePin": {
      const from = state.pinned.indexOf(msg.symbol);
      const to = from + msg.dir;
      if (from === -1 || to < 0 || to >= state.pinned.length) return state;
      const pinned = [...state.pinned];
      [pinned[from], pinned[to]] = [pinned[to], pinned[from]];
      return { ...state, pinned };
    }
  }
}

function readStored(): TerminalState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<TerminalState>;
    const strings = (v: unknown): string[] =>
      Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
    return {
      ticker: typeof data.ticker === "string" && data.ticker ? data.ticker : INITIAL.ticker,
      wallet: typeof data.wallet === "string" && isEvmAddress(data.wallet) ? data.wallet : null,
      pinned: Array.isArray(data.pinned) ? strings(data.pinned) : INITIAL.pinned,
      recents: strings(data.recents),
    };
  } catch {
    return null;
  }
}

interface TerminalContextValue {
  state: TerminalState;
  /** Ticker aktif beserta ID-nya di tiap platform */
  asset: Asset;
  /** Jumlah kripto teratas yang sudah masuk katalog; berubah = hasil pencarian perlu dihitung ulang */
  coins: number;
  /** Pesan aksi terakhir untuk status bar */
  message: string | null;
  run(action: Action): void;
}

const TerminalContext = createContext<TerminalContextValue | null>(null);

export function TerminalProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, INITIAL);
  const [message, setMessage] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [coins, setCoins] = useState(0);

  // `run` dipanggil dari listener global, jadi ia membaca state terbaru lewat ref.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const stored = readStored();
    if (stored) dispatch({ type: "hydrate", state: stored });
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Penyimpanan penuh atau diblokir: konteks tetap jalan selama tab terbuka.
    }
  }, [state, hydrated]);

  // Katalog 300 kripto teratas: pakai salinan lokal dulu, segarkan dari /api bila lebih tua dari 6 jam.
  useEffect(() => {
    const apply = (rows: CoinRow[]) => {
      registerAssets(coinsToAssets(rows));
      setCoins(rows.length);
    };
    let fresh = false;
    try {
      const saved = JSON.parse(window.localStorage.getItem(COINS_KEY) ?? "null") as {
        at: number;
        coins: CoinRow[];
      } | null;
      if (saved?.coins?.length) {
        apply(saved.coins);
        fresh = Date.now() - saved.at < COINS_TTL_MS;
      }
    } catch {
      // Salinan rusak: ambil ulang.
    }
    if (fresh) return;

    const controller = new AbortController();
    fetch("/api/markets", { signal: controller.signal })
      .then((res) => res.json() as Promise<{ coins: CoinRow[]; at: number }>)
      .then((data) => {
        if (!data.coins?.length) return;
        const coins = data.coins.map(({ id, symbol, name }) => ({ id, symbol, name }));
        apply(coins);
        try {
          window.localStorage.setItem(COINS_KEY, JSON.stringify({ at: data.at, coins }));
        } catch {
          // Tanpa penyimpanan, katalog diambil lagi saat muat berikutnya.
        }
      })
      .catch(() => {
        // Offline atau CoinGecko gagal: ticker manual tetap berfungsi.
      });
    return () => controller.abort();
  }, []);

  const run = useCallback((action: Action) => {
    const current = stateRef.current;

    switch (action.type) {
      case "setTicker": {
        const symbol = normalizeSymbol(action.symbol);
        dispatch({ type: "setTicker", symbol });
        setMessage(`Ticker aktif ${symbol}`);
        return;
      }
      case "cycle": {
        const list = current.pinned;
        if (!list.length) {
          setMessage("Watchlist kosong. Tambah ticker di panel Watchlist.");
          return;
        }
        const at = list.indexOf(current.ticker);
        const start = at === -1 && action.dir === -1 ? 0 : at;
        const symbol = list[(start + action.dir + list.length) % list.length];
        dispatch({ type: "setTicker", symbol });
        setMessage(`Ticker aktif ${symbol}`);
        return;
      }
      case "togglePin": {
        const symbol = normalizeSymbol(action.symbol);
        const wasPinned = current.pinned.includes(symbol);
        dispatch({ type: "togglePin", symbol });
        setMessage(wasPinned ? `${symbol} dihapus dari watchlist` : `${symbol} masuk watchlist`);
        return;
      }
      case "movePin": {
        dispatch({ type: "movePin", symbol: action.symbol, dir: action.dir });
        return;
      }
      case "setWallet": {
        dispatch({ type: "setWallet", address: action.address });
        setMessage(`Wallet aktif ${shortAddress(action.address)}`);
        return;
      }
      case "clearWallet": {
        dispatch({ type: "setWallet", address: null });
        setMessage("Wallet aktif dihapus");
        return;
      }
      case "navigate":
        // Ditangani CommandBar; di sini cukup ganti ticker bila ada.
        if (action.symbol) dispatch({ type: "setTicker", symbol: normalizeSymbol(action.symbol) });
        return;
      case "open": {
        const tool = toolById(action.toolId);
        if (!tool) return;
        const symbol = action.symbol ? normalizeSymbol(action.symbol) : current.ticker;
        const wallet = action.wallet ?? current.wallet;
        if (action.symbol) dispatch({ type: "setTicker", symbol });
        if (action.wallet) dispatch({ type: "setWallet", address: action.wallet });

        const link = tool.resolve({ asset: resolveAsset(symbol), wallet });
        // Salin dulu selagi tab ini masih fokus, baru buka tab baru.
        const copy = link.copy;
        const copied =
          copy && navigator.clipboard
            ? navigator.clipboard.writeText(copy).then(
                () => true,
                () => false,
              )
            : Promise.resolve(false);
        window.open(link.url, "_blank", "noopener,noreferrer");

        if (link.mode === "ticker") setMessage(`Membuka ${tool.name} untuk ${symbol}`);
        else if (link.mode === "wallet" && wallet) {
          setMessage(`Membuka ${tool.name} untuk wallet ${shortAddress(wallet)}`);
        } else {
          setMessage(`Membuka beranda ${tool.name}`);
          void copied.then((ok) => {
            if (ok) setMessage(`Membuka beranda ${tool.name}, ${copy} disalin ke clipboard`);
          });
        }
        return;
      }
    }
  }, []);

  // `coins` ikut jadi dependensi: aset aktif bisa mendapat metadata begitu katalog masuk.
  const asset = useMemo(() => resolveAsset(state.ticker), [state.ticker, coins]);
  const value = useMemo(
    () => ({ state, asset, coins, message, run }),
    [state, asset, coins, message, run],
  );

  return <TerminalContext.Provider value={value}>{children}</TerminalContext.Provider>;
}

export function useTerminal(): TerminalContextValue {
  const ctx = useContext(TerminalContext);
  if (!ctx) throw new Error("useTerminal harus dipakai di dalam <TerminalProvider>");
  return ctx;
}
