import type { FlowGraph } from "@/lib/onchainFlow";
import { discover, type RadarAnalysis, type RadarItem, summarize } from "./flowRadar";
import { flowReport, withDeadline } from "./onchainFlow";

/**
 * Snapshot On-Chain Flow (Ethereum) yang dibuat cron tiap 30 menit dan dibaca semua pengunjung.
 * Penyimpanan: Upstash Redis (REST, tanpa dependensi). Snapshot lama TIDAK pernah ditimpa bila pembaruan gagal.
 */

/** Kunci Ethereum dipertahankan agar snapshot lama tetap terbaca. */
const keyOf = (chain: string) => `onchain-flow:${chain}:v1`;
export const SNAPSHOT_CHAINS = ["ethereum", "bsc", "tron", "base", "arbitrum", "polygon", "optimism"] as const;
export type SnapChain = (typeof SNAPSHOT_CHAINS)[number];
export const isSnapChain = (x: string): x is SnapChain => (SNAPSHOT_CHAINS as readonly string[]).includes(x);
const BUDGET_MS = 48_000; // sisakan ruang dari batas 60 detik fungsi
const MAX_BYTES = 800_000; // batas aman < 1 MB per permintaan Upstash

export interface SnapWallet {
  item: RadarItem;
  active: boolean;
  analysis: RadarAnalysis;
  /** graf 2 hop (24 jam); null bila wallet diam */
  graph: FlowGraph | null;
  /** kapan wallet ini terakhir berhasil dianalisis */
  asOf: number;
}
export interface Snapshot {
  v: 1;
  chain: string;
  lastUpdated: number;
  wallets: SnapWallet[];
  notes: string[];
}

export class StoreError extends Error {}

async function redis<T>(command: unknown[]): Promise<T> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new StoreError("Penyimpanan snapshot belum dikonfigurasi (isi UPSTASH_REDIS_REST_URL dan UPSTASH_REDIS_REST_TOKEN di Vercel).");
  const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(command), cache: "no-store", signal: AbortSignal.timeout(10_000) });
  const body = (await res.json().catch(() => ({}))) as { result?: T; error?: string };
  if (!res.ok || body.error) throw new StoreError(`Upstash: ${body.error ?? res.status}`);
  return body.result as T;
}

export async function readSnapshot(chain: string = "ethereum"): Promise<Snapshot | null> {
  const raw = await redis<string | null>(["GET", keyOf(chain)]);
  return raw ? (JSON.parse(raw) as Snapshot) : null;
}

/** Pangkas daftar tx per garis sampai muat di batas ukuran penyimpanan. */
function fit(snap: Snapshot): string {
  for (const cap of [10, 5, 2]) {
    const slim: Snapshot = { ...snap, wallets: snap.wallets.map((w) => (w.graph ? { ...w, graph: { ...w.graph, edges: w.graph.edges.map((e) => ({ ...e, txs: e.txs.slice(0, cap) })) } } : w)) };
    const json = JSON.stringify(slim);
    if (json.length <= MAX_BYTES) return json;
  }
  throw new StoreError("Snapshot terlalu besar untuk disimpan.");
}

const RISK = { High: 2, Medium: 1, Low: 0 } as const;
const size = (w: SnapWallet) => Math.max(w.analysis.totalIn, w.analysis.totalOut);

export interface RefreshResult {
  status: "updated" | "kept";
  lastUpdated: number | null;
  wallets: number;
  refreshed: number;
  /** ringkasan isi snapshot untuk pemantauan di log cron */
  active?: number;
  tookMs?: number;
  /** catatan penyebab (mis. sumber data gagal) untuk diagnosis di log cron */
  notes?: string[];
  top?: { wallet: string; risk: string; text: string }[];
  error?: string;
}

/**
 * Bangun snapshot baru dari Blockscout. Wallet yang gagal dianalisis memakai data lamanya;
 * bila seluruh pembaruan gagal, snapshot lama dibiarkan utuh dan dikembalikan apa adanya.
 */
export async function refreshSnapshot(chain: SnapChain = "ethereum"): Promise<RefreshResult> {
  if (chain !== "tron" && !process.env.ETHERSCAN_API_KEY) {
    // diagnosis salah konfigurasi: hanya status dan nama variabel mirip (tanpa nilai rahasia)
    const state = process.env.ETHERSCAN_API_KEY === undefined ? "tidak ada" : "kosong";
    const similar = Object.keys(process.env).filter((n) => /ETHER|SCAN/i.test(n)).join(", ") || "tidak ada";
    throw new Error(`ETHERSCAN_API_KEY ${state} di deployment ini (env=${process.env.VERCEL_ENV ?? "-"}, deploy=${process.env.VERCEL_DEPLOYMENT_ID?.slice(-6) ?? "-"}). Nama mirip yang terbaca: ${similar}. Buat kunci gratis di etherscan.io/apis, isi di Environment Variables Vercel (Production), lalu deploy ulang.`);
  }
  const started = Date.now();
  const prev = await readSnapshot(chain); // gagal baca penyimpanan = berhenti, jangan menimpa apa pun
  const kept = (error: string): RefreshResult => {
    console.error("[onchain-flow cron] snapshot lama dipertahankan:", error);
    return { status: "kept", lastUpdated: prev?.lastUpdated ?? null, wallets: prev?.wallets.length ?? 0, refreshed: 0, error };
  };

  let list;
  try {
    list = await discover(chain);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!prev) throw e;
    return kept(`penemuan wallet gagal: ${msg}`);
  }

  if (list.items.length === 0) {
    // chain sepi: simpan snapshot kosong (bukan error) agar tampilan menjelaskan, tanpa menghapus data lama yang masih ada
    if (prev && prev.wallets.length) return kept("tidak ada kandidat wallet baru; data lama dipertahankan");
    const empty: Snapshot = { v: 1, chain, lastUpdated: Date.now(), wallets: [], notes: [...list.notes, "Belum ada wallet besar yang terdeteksi di chain ini pada pembaruan terakhir."] };
    await redis(["SET", keyOf(chain), JSON.stringify(empty)]);
    return { status: "updated", lastUpdated: empty.lastUpdated, wallets: 0, refreshed: 0, active: 0, tookMs: Date.now() - started, notes: list.notes.slice(0, 4) };
  }

  const old = new Map((prev?.wallets ?? []).map((w) => [w.item.address, w]));
  const fresh = new Map<string, SnapWallet>();
  const lastErr: string[] = [];
  const analyze = async (item: RadarItem, depth: 1 | 2): Promise<SnapWallet> => {
    const g = await withDeadline(flowReport({ address: item.address, chain, window: "24h", depth, asset: "all", minUsd: 10_000 }, { fast: true, maxExpand: 4 }), 25_000);
    const active = g.edges.length > 0;
    return { item, active, analysis: summarize(g), graph: active ? g : null, asOf: Date.now() };
  };

  // fase A: semua wallet, 1 hop (murah: Etherscan dibatasi beberapa panggilan per detik)
  let i = 0;
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (i < list.items.length) {
        const item = list.items[i++];
        if (Date.now() - started > BUDGET_MS * 0.6) return;
        try {
          fresh.set(item.address, await analyze(item, 1));
        } catch (e) {
          lastErr.push(e instanceof Error ? e.message : String(e));
        }
      }
    }),
  );
  // fase B: 3 wallet teraktif diperdalam jadi 2 hop (graf multi-hop); gagal = tetap pakai hasil 1 hop
  const top = [...fresh.values()].filter((w) => w.active).sort((a, b) => size(b) - size(a)).slice(0, 3);
  for (const w of top) {
    if (Date.now() - started > BUDGET_MS) break;
    try {
      fresh.set(w.item.address, await analyze(w.item, 2));
    } catch {
      /* pertahankan hasil 1 hop */
    }
  }

  if (fresh.size === 0) {
    if (!prev) throw new Error(`semua analisis gagal${lastErr[0] ? `: ${lastErr[0]}` : ""}`);
    return kept(`semua analisis gagal${lastErr[0] ? `: ${lastErr[0]}` : ""}`);
  }

  const wallets = list.items
    .map((it) => fresh.get(it.address) ?? (old.get(it.address) ? { ...old.get(it.address)!, item: it } : null))
    .filter((w): w is SnapWallet => !!w)
    .sort((a, b) => Number(b.active) - Number(a.active) || RISK[b.analysis.risk] - RISK[a.analysis.risk] || size(b) - size(a) || (b.item.balanceUsd ?? 0) - (a.item.balanceUsd ?? 0));

  const notes = [...list.notes];
  const stale = wallets.length - fresh.size;
  if (stale > 0) notes.push(`${stale} wallet memakai data pembaruan sebelumnya (analisis ulang gagal atau waktu habis).`);

  const snap: Snapshot = { v: 1, chain, lastUpdated: Date.now(), wallets, notes };
  await redis(["SET", keyOf(chain), fit(snap)]);
  const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
  return {
    status: "updated",
    lastUpdated: snap.lastUpdated,
    wallets: wallets.length,
    refreshed: fresh.size,
    active: wallets.filter((w) => w.active).length,
    tookMs: Date.now() - started,
    top: wallets.filter((w) => w.active).slice(0, 3).map((w) => ({ wallet: w.item.label ?? short(w.item.address), risk: w.analysis.risk, text: w.analysis.conclusion.slice(0, 110) })),
  };
}
