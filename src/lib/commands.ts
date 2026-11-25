import {
  catalog,
  isEvmAddress,
  looksLikeTicker,
  normalizeSymbol,
  resolveAsset,
  shortAddress,
  type Asset,
} from "./assets";
import { TOOLS, describeLink, findTool, type Tool } from "./tools";

/** Semua hal yang bisa dilakukan terminal, sebagai data agar mudah diuji dan dipanggil dari mana saja. */
export type Action =
  | { type: "setTicker"; symbol: string }
  | { type: "cycle"; dir: 1 | -1 }
  | { type: "togglePin"; symbol: string }
  | { type: "movePin"; symbol: string; dir: 1 | -1 }
  | { type: "setWallet"; address: string }
  | { type: "clearWallet" }
  /** Buka tool. `symbol` / `wallet` ikut menjadi konteks aktif bila diisi. */
  | { type: "open"; toolId: string; symbol?: string; wallet?: string }
  /** Pindah halaman di dalam terminal; ditangani oleh CommandBar (butuh router). */
  | { type: "navigate"; href: string; symbol?: string; coin?: { id: string; symbol: string; name: string } };

export type ResultKind = "ticker" | "tool" | "wallet" | "action" | "coin" | "page";

export interface Result {
  id: string;
  kind: ResultKind;
  title: string;
  detail: string;
  hint?: string;
  action: Action;
}

export interface CommandContext {
  asset: Asset;
  wallet: string | null;
  pinned: string[];
  recents: string[];
}

const unique = <T,>(items: T[]): T[] => Array.from(new Set(items));

function tickerResult(symbol: string, ctx: CommandContext): Result {
  const asset = resolveAsset(symbol);
  return {
    id: `ticker:${asset.symbol}`,
    kind: "ticker",
    title: asset.symbol,
    detail: asset.inferred ? `Ticker manual, ${asset.tv}` : asset.name,
    hint: asset.symbol === ctx.asset.symbol ? "aktif" : undefined,
    action: { type: "setTicker", symbol: asset.symbol },
  };
}

function toolResult(
  tool: Tool,
  asset: Asset,
  wallet: string | null,
  override: { symbol?: string; wallet?: string } = {},
  title = tool.name,
): Result {
  return {
    id: `tool:${tool.id}:${override.symbol ?? ""}:${override.wallet ?? ""}`,
    kind: "tool",
    title,
    detail: describeLink(tool.resolve({ asset, wallet })),
    hint: tool.aliases[0],
    action: { type: "open", toolId: tool.id, ...override },
  };
}

function actionResults(ctx: CommandContext): Result[] {
  const { symbol } = ctx.asset;
  const pinned = ctx.pinned.includes(symbol);
  const results: Result[] = [
    {
      id: "action:pin",
      kind: "action",
      title: pinned ? `Hapus ${symbol} dari watchlist` : `Tambah ${symbol} ke watchlist`,
      detail: pinned ? "Keluarkan dari watchlist" : "Masukkan ke watchlist",
      hint: "pin",
      action: { type: "togglePin", symbol },
    },
  ];
  if (ctx.wallet) {
    results.push({
      id: "action:clear-wallet",
      kind: "action",
      title: "Hapus wallet aktif",
      detail: ctx.wallet,
      hint: "clear",
      action: { type: "clearWallet" },
    });
  }
  return results;
}

const MAX_TICKER_HITS = 8;

/** Urutan prioritas: tersemat dan riwayat, lalu katalog (bawaan, kripto per market cap, IDX). */
function universe(ctx: CommandContext): string[] {
  return unique([...ctx.pinned, ...ctx.recents, ...catalog().map((a) => a.symbol)]);
}

/** `bbca` -> BBCA.JK bila ada di katalog; selain itu huruf besar apa adanya. */
function canonical(token: string, ctx: CommandContext): string {
  const upper = normalizeSymbol(token);
  if (resolveKnown(upper)) return upper;
  return universe(ctx).find((s) => resolveAsset(s).base === upper) ?? upper;
}

function resolveKnown(symbol: string): boolean {
  return !resolveAsset(symbol).inferred;
}

function idle(ctx: CommandContext): Result[] {
  const others = unique([...ctx.pinned, ...ctx.recents])
    .filter((s) => s !== ctx.asset.symbol)
    .slice(0, 8);
  return [
    ...others.map((s) => tickerResult(s, ctx)),
    ...TOOLS.map((t) => toolResult(t, ctx.asset, ctx.wallet)),
    ...actionResults(ctx),
  ];
}

function forWallet(address: string, rest: string[], ctx: CommandContext): Result[] {
  const set: Result = {
    id: `wallet:${address}`,
    kind: "wallet",
    title: "Jadikan wallet aktif",
    detail: address,
    action: { type: "setWallet", address },
  };
  const walletTools = TOOLS.filter(
    (t) => t.resolve({ asset: ctx.asset, wallet: address }).mode === "wallet",
  );
  // `0xabc… db`: tool yang disebut naik ke baris pertama.
  const picked = rest.map((t) => findTool(t)).find((t) => t && walletTools.includes(t));
  const ordered = picked ? [picked, ...walletTools.filter((t) => t !== picked)] : walletTools;
  const opens = ordered.map((t) =>
    toolResult(t, ctx.asset, address, { wallet: address }, `${t.name} untuk ${shortAddress(address)}`),
  );
  return picked ? [...opens, set] : [set, ...opens];
}

/** Dua kata: `sol cg` atau `cg sol` membuka tool untuk ticker itu. */
function forPair(tokens: string[], ctx: CommandContext): Result[] {
  const [a, b] = tokens;
  for (const [sym, toolToken] of [
    [a, b],
    [b, a],
  ]) {
    const tool = findTool(toolToken);
    if (!tool || !looksLikeTicker(sym)) continue;
    const symbol = canonical(sym, ctx);
    const asset = resolveAsset(symbol);
    return [
      toolResult(tool, asset, ctx.wallet, { symbol }, `${tool.name} untuk ${asset.symbol}`),
      tickerResult(symbol, ctx),
    ];
  }
  return [];
}

function forWord(q: string, ctx: CommandContext): Result[] {
  const lower = q.toLowerCase();
  const upper = normalizeSymbol(q);
  const known = universe(ctx);

  // Simbol persis menang atas kode dasar (BBCA -> BBCA.JK), lalu awalan simbol, lalu nama.
  const exact = resolveKnown(upper) ? upper : known.find((s) => resolveAsset(s).base === upper);
  const byPrefix = known.filter((s) => s.startsWith(upper));
  const byName =
    lower.length >= 2 ? known.filter((s) => resolveAsset(s).name.toLowerCase().includes(lower)) : [];
  const tickers = unique([...(exact ? [exact] : []), ...byPrefix, ...byName])
    .slice(0, MAX_TICKER_HITS)
    .map((s) => tickerResult(s, ctx));
  const manual = !exact && looksLikeTicker(upper) ? [tickerResult(upper, ctx)] : [];

  const exactTool = TOOLS.find((t) => t.aliases.includes(lower));
  const tools = TOOLS.filter(
    (t) =>
      t !== exactTool &&
      (t.aliases.some((a) => a.startsWith(lower)) || t.name.toLowerCase().includes(lower)),
  ).map((t) => toolResult(t, ctx.asset, ctx.wallet));
  const top = exactTool ? [toolResult(exactTool, ctx.asset, ctx.wallet)] : [];

  const allActions = actionResults(ctx);
  const exactActions = allActions.filter((r) => r.hint === lower);
  const actions = allActions.filter(
    (r) => r.hint !== lower && r.title.toLowerCase().includes(lower),
  );

  // Ticker yang dikenal menang; lalu kata kunci tool atau aksi yang persis; sisanya ticker dulu.
  if (exact) return [...tickers, ...top, ...exactActions, ...tools, ...actions];
  if (exactTool || exactActions.length) {
    return [...top, ...exactActions, ...tools, ...tickers, ...manual, ...actions];
  }
  return [...tickers, ...manual, ...tools, ...actions];
}

/**
 * Terjemahkan isi command bar menjadi daftar hasil berurutan.
 *   (kosong)       ticker lain, semua tool untuk konteks aktif, aksi
 *   eth            ganti ticker
 *   tv             buka TradingView untuk ticker aktif
 *   sol cg         jadikan SOL aktif lalu buka CoinGlass
 *   0xabc…         jadikan wallet aktif, atau buka DeBank/Arkham/BscScan
 */
export function search(query: string, ctx: CommandContext): Result[] {
  const q = query.trim();
  if (!q) return idle(ctx);

  const tokens = q.split(/\s+/);
  const address = tokens.find(isEvmAddress);
  if (address) return forWallet(address, tokens.filter((t) => t !== address), ctx);

  if (tokens.length >= 2) {
    const pair = forPair(tokens, ctx);
    if (pair.length) return pair;
  }
  return forWord(q, ctx);
}
