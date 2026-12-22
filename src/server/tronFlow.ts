import { createHash } from "node:crypto";
import type { Entity, EntityKind, Transfer } from "@/lib/onchainFlow";
import { cached, getJson } from "./cache";

/**
 * Tron (TRX). Graf aliran memakai alamat heksa huruf kecil ("0x" + 20 byte) seperti EVM supaya mesin graf yang sama
 * bisa dipakai; alamat base58 (T...) hanya dipakai saat memanggil API dan menampilkan hasil.
 * Sumber: TronGrid (transfer) dan Tronscan (label alamat, pemegang USDT). Opsional: TRONGRID_API_KEY, TRONSCAN_API_KEY.
 * CATATAN: bentuk respons API di bawah ditulis dari dokumentasi publik; parser bersifat defensif.
 */

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const sha = (b: Buffer) => createHash("sha256").update(b).digest();

export function tronToBase58(hex: string): string {
  const body = Buffer.concat([Buffer.from([0x41]), Buffer.from(hex.replace(/^0x/, ""), "hex")]);
  const full = Buffer.concat([body, sha(sha(body)).subarray(0, 4)]);
  let n = BigInt("0x" + full.toString("hex"));
  let out = "";
  while (n > 0n) {
    out = B58[Number(n % 58n)] + out;
    n /= 58n;
  }
  for (const byte of full) {
    if (byte === 0) out = "1" + out;
    else break;
  }
  return out;
}

/** Base58Check Tron -> "0x" + 20 byte huruf kecil; null bila bukan alamat Tron yang valid. */
export function tronToHex(b58: string): string | null {
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(b58)) return null;
  let n = 0n;
  for (const ch of b58) n = n * 58n + BigInt(B58.indexOf(ch));
  const hex = n.toString(16).padStart(50, "0");
  const raw = Buffer.from(hex, "hex");
  const body = raw.subarray(0, 21);
  if (!sha(sha(body)).subarray(0, 4).equals(raw.subarray(21)) || body[0] !== 0x41) return null;
  return "0x" + body.subarray(1).toString("hex");
}

/** Alamat dari API (base58 atau heksa berawalan 41) menjadi bentuk internal. */
export function tronInternal(a: string | undefined | null): string | null {
  if (!a) return null;
  if (/^41[0-9a-f]{40}$/i.test(a)) return "0x" + a.slice(2).toLowerCase();
  return tronToHex(a);
}

export const TRON_USDT = "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
export const TRON_USDC = "TEkxiTehnzSmSe2XqrBj4w32RUN966rdz8";
/** Stablecoin TRC20 yang dipatok $1 (kunci = alamat internal). */
export const TRON_STABLE = new Set([tronToHex(TRON_USDT), tronToHex(TRON_USDC)].filter((x): x is string => !!x));

const GRID = "https://api.trongrid.io";
const SCAN = "https://apilist.tronscanapi.com/api";
const gridHeaders = (): HeadersInit => (process.env.TRONGRID_API_KEY ? { "TRON-PRO-API-KEY": process.env.TRONGRID_API_KEY } : {});
const scanHeaders = (): HeadersInit => (process.env.TRONSCAN_API_KEY ? { "TRON-PRO-API-KEY": process.env.TRONSCAN_API_KEY } : {});

let gate: Promise<void> = Promise.resolve();
const throttle = () => {
  const run = gate.then(() => new Promise<void>((r) => setTimeout(r, process.env.TRONGRID_API_KEY ? 120 : 350)));
  gate = run;
  return run;
};

interface Trc20Row {
  transaction_id: string;
  block_timestamp: number;
  from: string;
  to: string;
  value: string;
  type?: string;
  token_info?: { symbol?: string; address?: string; decimals?: number | string };
}
interface TxRow {
  txID: string;
  block_timestamp: number;
  ret?: { contractRet?: string }[];
  raw_data?: { contract?: { type?: string; parameter?: { value?: { owner_address?: string; to_address?: string; amount?: number } } }[] };
}

async function pages<T>(path: string, since: number, maxPages: number): Promise<{ rows: T[]; truncated: boolean }> {
  const rows: T[] = [];
  let fingerprint = "";
  for (let p = 0; p < maxPages; p++) {
    await throttle();
    const url = `${GRID}${path}${path.includes("?") ? "&" : "?"}limit=200&only_confirmed=true&order_by=block_timestamp,desc&min_timestamp=${since}${fingerprint ? `&fingerprint=${fingerprint}` : ""}`;
    const body = await getJson<{ data?: T[]; meta?: { fingerprint?: string }; success?: boolean }>(url, { headers: gridHeaders() });
    const data = body.data ?? [];
    rows.push(...data);
    fingerprint = body.meta?.fingerprint ?? "";
    if (data.length < 200 || !fingerprint) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

export interface TronRaw {
  transfers: Transfer[];
  truncated: boolean;
  partial: boolean;
}

/** Transfer TRX dan TRC20 satu alamat (internal hex) sejak `since`. `trxPx` = harga TRX saat ini (USD). */
export async function tronRaw(addrHex: string, since: number, maxPages: number, trxPx: number | null): Promise<TronRaw> {
  const b58 = tronToBase58(addrHex);
  const [tok, nat] = await Promise.allSettled([pages<Trc20Row>(`/v1/accounts/${b58}/transactions/trc20`, since, maxPages), pages<TxRow>(`/v1/accounts/${b58}/transactions`, since, maxPages)]);
  if (tok.status === "rejected" && nat.status === "rejected") throw tok.reason;
  const transfers: Transfer[] = [];
  let truncated = false;
  if (tok.status === "fulfilled") {
    truncated ||= tok.value.truncated;
    for (const r of tok.value.rows) {
      if (r.type && r.type !== "Transfer") continue;
      const from = tronInternal(r.from);
      const to = tronInternal(r.to);
      const contract = tronInternal(r.token_info?.address);
      const dec = Number(r.token_info?.decimals ?? 6);
      const amount = Number(r.value) / 10 ** dec;
      if (!from || !to || !contract || !(amount > 0)) continue;
      transfers.push({ hash: r.transaction_id, t: r.block_timestamp, from, to, symbol: (r.token_info?.symbol ?? "?").replace(/[^\w.$-]/g, "").slice(0, 12) || "?", token: contract, amount, usd: TRON_STABLE.has(contract) ? amount : null, kind: "erc20" });
    }
  }
  if (nat.status === "fulfilled") {
    truncated ||= nat.value.truncated;
    for (const r of nat.value.rows) {
      const c = r.raw_data?.contract?.[0];
      if (c?.type !== "TransferContract" || (r.ret?.[0]?.contractRet && r.ret[0].contractRet !== "SUCCESS")) continue;
      const v = c.parameter?.value;
      const from = tronInternal(v?.owner_address);
      const to = tronInternal(v?.to_address);
      const amount = (v?.amount ?? 0) / 1e6;
      if (!from || !to || !(amount > 0)) continue;
      transfers.push({ hash: r.txID, t: r.block_timestamp, from, to, symbol: "TRX", token: "native", amount, usd: trxPx != null ? amount * trxPx : null, kind: "native" });
    }
  }
  return { transfers, truncated, partial: tok.status === "rejected" || nat.status === "rejected" };
}

/* ------------------------------------------------------------------ label */

const KIND_BY_TAG: [RegExp, EntityKind][] = [
  [/binance|okx|okex|huobi|htx|bybit|kucoin|kraken|bitget|gate\.?io|mexc|bitfinex|coinbase|bitstamp|crypto\.com|upbit|bithumb|bingx|exchange|hot wallet|cold wallet/i, "cex"],
  [/sunswap|justswap|swap|dex|uniswap|pancake/i, "dex"],
  [/bridge|wormhole|layerzero|stargate|allbridge/i, "bridge"],
  [/tether|circle|issuer|treasury/i, "issuer"],
  [/burn|black ?hole|null/i, "burn"],
];

export function kindFromTag(tag: string | null | undefined): EntityKind | null {
  if (!tag) return null;
  for (const [re, k] of KIND_BY_TAG) if (re.test(tag)) return k;
  return null;
}

interface ScanAccount {
  addressTag?: string;
  publicTag?: string;
  name?: string;
  accountType?: number;
}

/** Label dan jenis alamat dari Tronscan (di-cache 24 jam; gagal = alamat dianggap wallet biasa). */
export async function tronEntity(addrHex: string): Promise<Entity> {
  try {
    const { value } = await cached(`tron:tag:${addrHex}`, 86_400_000, async () => {
      await throttle();
      return getJson<ScanAccount>(`${SCAN}/accountv2?address=${tronToBase58(addrHex)}`, { headers: scanHeaders() });
    });
    const tag = value.addressTag || value.publicTag || value.name || null;
    const kind = kindFromTag(tag);
    // accountType 2 = kontrak pintar di Tronscan
    const contract = value.accountType === 2;
    return { label: tag && tag.length < 40 ? tag : null, kind: kind ?? (contract ? "contract" : "wallet"), contract: contract || kind === "contract" };
  } catch {
    return { label: null, kind: "wallet", contract: false };
  }
}

/** Pemegang USDT-TRC20 terbesar (alamat internal + saldo USD). */
export async function tronTopHolders(limit = 60): Promise<{ address: string; usd: number }[]> {
  const body = await getJson<{ trc20_tokens?: { holder_address?: string; balance?: string | number }[] }>(`${SCAN}/token_trc20/holders?contract_address=${TRON_USDT}&start=0&limit=${limit}`, { headers: scanHeaders() });
  return (body.trc20_tokens ?? []).flatMap((h) => {
    const a = tronInternal(h.holder_address);
    const usd = Number(h.balance) / 1e6;
    return a && usd > 0 ? [{ address: a, usd }] : [];
  });
}
