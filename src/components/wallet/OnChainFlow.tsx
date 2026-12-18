"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OnChainRadar, OnChainRadarAnalysis } from "@/app/api/onchain-flow/radar/route";
import type { OnChainFlowData } from "@/app/api/onchain-flow/route";
import { Icon } from "@/components/icons";
import { Notice, Panel, SkeletonRows, Tabs } from "@/components/ui";
import { isEvmAddress, shortAddress } from "@/lib/assets";
import { amount, dateWib, timeWib, usd } from "@/lib/format";
import { ADDRESS_LABELS } from "@/lib/labels";
import type { Destination, EntityKind, FlowAsset, FlowEdge, FlowNode, FlowTx, FlowWindow, RiskLevel } from "@/lib/onchainFlow";
import type { RadarAnalysis, RadarItem } from "@/server/flowRadar";

/**
 * Tab "On-Chain Flow": graf aliran dana multi-hop (sumber → wallet dilacak → cabang → titik kumpul)
 * dari transaksi asli, dengan Live Update dan panel kesimpulan.
 */

const CHAINS: [string, string][] = [
  ["ethereum", "Ethereum"],
  ["base", "Base"],
  ["arbitrum", "Arbitrum"],
  ["optimism", "Optimism"],
  ["polygon", "Polygon"],
  ["bsc", "BNB Chain"],
];
const WINDOWS: [FlowWindow, string][] = [["24h", "24H"], ["7d", "7D"], ["30d", "30D"]];
const DEPTHS: [string, string][] = [["1", "1 Hop"], ["2", "2 Hop"], ["3", "3 Hop"]];
const ASSETS: [FlowAsset, string][] = [["all", "Semua"], ["native", "Native"], ["erc20", "ERC-20"]];
const MINS: [string, string][] = [["0", "Semua"], ["10000", ">$10K"], ["50000", ">$50K"], ["100000", ">$100K"]];
const LIVE_SECONDS: [string, string][] = [["30", "30 dtk"], ["60", "60 dtk"]];

const NODE_W = 176;
const NODE_H = 46;
const GAP = 24;
const COL_W = 360;
const PAD = 40;

const KIND_LABEL: Record<EntityKind, string> = { cex: "CEX", dex: "DEX", bridge: "Bridge", mm: "Market maker", fund: "Dana", issuer: "Penerbit", whale: "Whale", burn: "Burn", contract: "Kontrak", wallet: "Wallet", others: "Lainnya" };
const KIND_COLOR: Record<EntityKind, string> = {
  cex: "var(--color-down)",
  dex: "var(--color-violet)",
  bridge: "#f0b90b",
  mm: "var(--color-violet)",
  fund: "var(--color-violet)",
  issuer: "var(--color-violet)",
  whale: "var(--color-wallet)",
  burn: "var(--color-fg-faint)",
  contract: "var(--color-fg-dim)",
  wallet: "var(--color-line-strong)",
  others: "var(--color-line-strong)",
};

type Sel = { type: "node" | "edge"; id: string } | null;
type Applied = { address: string; chain: string };
type Side = "ai" | "tx";

const fmtPct = (x: number) => (x >= 0.995 ? "100%" : x > 0 && x < 0.01 ? "<1%" : `${Math.round(x * 100)}%`);
/** Membaca JSON dengan aman: bila server (atau platform) membalas teks biasa karena timeout/crash, tampilkan pesan yang jelas. */
async function readJson<T>(res: Response): Promise<T> {
  const raw = await res.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(res.status === 504 || res.status === 500 || /timeout|error occurred/i.test(raw) ? "Server terlalu lama menjawab (timeout). Tekan Refresh sebentar lagi." : `Server membalas format tak dikenal (status ${res.status}).`);
  }
}

type Ana = { state: "pending" } | { state: "fail" } | { state: "ok"; a: RadarAnalysis; active: boolean; at: number };

const nodeName = (n: Pick<FlowNode, "label" | "address">) => n.label ?? (n.address ? shortAddress(n.address) : "–");

function Seg<T extends string>({ options, value, onChange, label }: { options: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] text-fg-faint">{label}</span>
      <div className="flex gap-0.5 rounded-lg border border-line bg-panel/80 p-0.5">
        {options.map(([id, text]) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className="rounded-md px-2.5 py-1 text-[11.5px] font-medium whitespace-nowrap text-fg-dim transition hover:text-fg aria-pressed:bg-raised aria-pressed:text-tick"
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function RiskBadge({ level }: { level: RiskLevel }) {
  const cls = level === "High" ? "border-down/50 bg-down/10 text-down" : level === "Medium" ? "border-[#f0b90b]/50 bg-[#f0b90b]/10 text-[#f0b90b]" : "border-up/40 bg-up/10 text-up";
  return <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${cls}`}>Risk: {level}</span>;
}

function CopyBtn({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label="Salin alamat"
      title="Salin alamat"
      className={`shrink-0 ${done ? "text-up" : "text-fg-faint hover:text-fg"}`}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        } catch {}
      }}
    >
      {done ? <span className="text-[10px] font-semibold">✓</span> : <Icon name="copy" size={12} />}
    </button>
  );
}

export default function OnChainFlow({ initial = "" }: { initial?: string }) {
  const [addr, setAddr] = useState(initial);
  const [chain, setChain] = useState("ethereum");
  const [applied, setApplied] = useState<Applied | null>(null);
  const [addrError, setAddrError] = useState<string | null>(null);
  const [win, setWin] = useState<FlowWindow>("7d");
  const [depth, setDepth] = useState("2");
  const [asset, setAsset] = useState<FlowAsset>("all");
  const [minUsd, setMinUsd] = useState("0");
  const [live, setLive] = useState(false);
  const [liveSec, setLiveSec] = useState("30");

  const [data, setData] = useState<OnChainFlowData | null>(null);
  const [dataQuery, setDataQuery] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<{ edges: Set<string>; nodes: Set<string> } | null>(null);

  const [radar, setRadar] = useState<OnChainRadar | null>(null);
  const [radarLoading, setRadarLoading] = useState(false);
  const [radarError, setRadarError] = useState<string | null>(null);
  const [onlyActive, setOnlyActive] = useState(false);
  const radarSeq = useRef(0);
  const [ana, setAna] = useState<Record<string, Ana>>({});
  const anaRef = useRef<Record<string, Ana>>({});
  const anaBusy = useRef(new Set<string>());

  const [sel, setSel] = useState<Sel>(null);
  const [side, setSide] = useState<Side>("ai");
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });

  const query = useMemo(() => {
    if (!applied) return null;
    const p = new URLSearchParams({ address: applied.address, chain: applied.chain, window: win, depth, asset, min: minUsd });
    return `/api/onchain-flow?${p.toString()}`;
  }, [applied, win, depth, asset, minUsd]);

  const queryRef = useRef<string | null>(null);
  queryRef.current = query;
  const seq = useRef(0);
  const lastTrack = useRef("");
  const prevSnap = useRef<{ key: string; edges: Map<string, string>; nodes: Set<string> } | null>(null);
  const freshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchNow = useCallback(async (kind: "load" | "refresh" | "poll") => {
    const q = queryRef.current;
    if (!q) return;
    const id = ++seq.current;
    if (kind === "load") {
      setLoading(true);
      setError(null);
      setPollError(null);
    } else setRefreshing(true);
    try {
      const res = await fetch(q);
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const body = await readJson<OnChainFlowData & { error?: string }>(res);
      if (id !== seq.current) return;
      if (!res.ok || body.error) throw new Error(body.error ?? `Permintaan gagal (${res.status})`);

      // tandai cabang/nilai yang baru bergerak sejak pembaruan sebelumnya (hanya untuk query yang sama)
      const edges = new Map(body.edges.map((e) => [e.id, `${e.count}:${e.lastT}`]));
      const nodes = new Set(body.nodes.map((n) => n.id));
      const prev = prevSnap.current;
      if (kind !== "load" && prev && prev.key === q) {
        const fe = new Set(body.edges.filter((e) => prev.edges.get(e.id) !== edges.get(e.id)).map((e) => e.id));
        const fn = new Set(body.nodes.filter((n) => !prev.nodes.has(n.id)).map((n) => n.id));
        if (fe.size || fn.size) {
          setFresh({ edges: fe, nodes: fn });
          if (freshTimer.current) clearTimeout(freshTimer.current);
          freshTimer.current = setTimeout(() => setFresh(null), 25_000);
        }
      } else setFresh(null);
      prevSnap.current = { key: q, edges, nodes };

      setData(body);
      setDataQuery(q);
      setError(null);
      setPollError(null);
    } catch (e) {
      if (id !== seq.current) return;
      const msg = e instanceof Error ? e.message : "Server terminal tidak menjawab.";
      if (kind === "load") {
        setData(null);
        setDataQuery(null);
        setError(msg);
      } else setPollError(msg);
    } finally {
      if (id === seq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Radar: sistem mencari sendiri wallet berdana besar lalu menelusuri pergerakannya (tanpa perlu alamat)
  const loadRadar = useCallback(async (chainId: string, silent = false) => {
    const id = ++radarSeq.current;
    if (!silent) {
      setRadarLoading(true);
      setRadarError(null);
    }
    try {
      const res = await fetch(`/api/onchain-flow/radar?chain=${chainId}`);
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const body = await readJson<OnChainRadar & { error?: string }>(res);
      if (id !== radarSeq.current) return;
      if (!res.ok || body.error) throw new Error(body.error ?? `Permintaan gagal (${res.status})`);
      setRadar(body);
      setRadarError(null);
    } catch (e) {
      if (id !== radarSeq.current) return;
      const msg = e instanceof Error ? e.message : "Server terminal tidak menjawab.";
      if (!silent) setRadarError(msg);
    } finally {
      if (id === radarSeq.current) setRadarLoading(false);
    }
  }, []);

  const putAna = useCallback((id: string, v: Ana) => {
    anaRef.current = { ...anaRef.current, [id]: v };
    setAna(anaRef.current);
  }, []);

  // Tahap 2: telusuri tiap wallet secara paralel (4 sekaligus); kartu terisi satu per satu
  const analyzeOne = useCallback(
    async (it: RadarItem) => {
      if (anaBusy.current.has(it.id)) return;
      anaBusy.current.add(it.id);
      if (anaRef.current[it.id]?.state !== "ok") putAna(it.id, { state: "pending" });
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const res = await fetch(`/api/onchain-flow/radar?chain=${it.chain}&address=${it.address}`);
            const body = await readJson<OnChainRadarAnalysis & { error?: string }>(res);
            if (!res.ok || body.error) throw new Error(body.error ?? `status ${res.status}`);
            putAna(it.id, { state: "ok", a: body.analysis, active: body.active, at: Date.now() });
            return;
          } catch {
            if (attempt === 0) await new Promise((r) => setTimeout(r, 900));
          }
        }
        if (anaRef.current[it.id]?.state !== "ok") putAna(it.id, { state: "fail" });
      } finally {
        anaBusy.current.delete(it.id);
      }
    },
    [putAna],
  );

  const analyzeAll = useCallback(
    async (items: RadarItem[]) => {
      const todo = items.filter((it) => {
        const cur = anaRef.current[it.id];
        return !cur || cur.state === "fail" || (cur.state === "ok" && Date.now() - cur.at > 150_000);
      });
      let i = 0;
      await Promise.all(
        Array.from({ length: Math.min(4, todo.length) }, async () => {
          while (i < todo.length) await analyzeOne(todo[i++]);
        }),
      );
    },
    [analyzeOne],
  );

  useEffect(() => {
    if (!applied) void loadRadar(chain);
  }, [applied, chain, loadRadar]);

  useEffect(() => {
    if (!applied && radar) void analyzeAll(radar.items);
  }, [applied, radar, analyzeAll]);

  useEffect(() => {
    if (applied || !live) return;
    const id = setInterval(() => {
      if (!document.hidden) void loadRadar(chain, true);
    }, Math.max(Number(liveSec), 60) * 1000);
    return () => clearInterval(id);
  }, [applied, live, liveSec, chain, loadRadar]);

  const backToRadar = () => {
    seq.current++;
    setApplied(null);
    setData(null);
    setDataQuery(null);
    setError(null);
    setPollError(null);
    setSel(null);
    setFresh(null);
    prevSnap.current = null;
    lastTrack.current = "";
  };

  // muat saat alamat/chain/filter berubah; data lama tetap tampil bila masih wallet yang sama
  useEffect(() => {
    if (!query) return;
    const track = `${applied?.chain}:${applied?.address}`;
    if (track !== lastTrack.current) {
      lastTrack.current = track;
      setData(null);
      setDataQuery(null);
      setSel(null);
      setFresh(null);
      prevSnap.current = null;
    }
    void fetchNow("load");
  }, [query, applied, fetchNow]);

  // Live Update: polling berkala, berhenti saat tab browser tidak terlihat
  useEffect(() => {
    if (!live || !query) return;
    const id = setInterval(() => {
      if (!document.hidden) void fetchNow("poll");
    }, Number(liveSec) * 1000);
    return () => clearInterval(id);
  }, [live, liveSec, query, fetchNow]);

  useEffect(
    () => () => {
      if (freshTimer.current) clearTimeout(freshTimer.current);
    },
    [],
  );

  const track = (value: string, chainId: string) => {
    const a = value.trim();
    if (!isEvmAddress(a)) {
      setAddrError("Alamat EVM tidak valid. Format: 0x diikuti 40 karakter heksadesimal.");
      return;
    }
    setAddrError(null);
    setAddr(a);
    setApplied({ address: a.toLowerCase(), chain: chainId });
  };

  /* ------------------------------------------------------------ layout graf */

  const graph = data;
  const orderRef = useRef<{ key: string | null; seq: number; map: Map<string, number> }>({ key: null, seq: 0, map: new Map() });
  const layout = useMemo(() => {
    if (!graph) return null;
    const ord = orderRef.current;
    if (ord.key !== dataQuery) {
      ord.key = dataQuery;
      ord.seq = 0;
      ord.map = new Map();
    }
    const cols = new Map<number, FlowNode[]>();
    for (const n of graph.nodes) (cols.get(n.level) ?? cols.set(n.level, []).get(n.level)!).push(n);
    // urutan kolom dijaga stabil antar pembaruan: node lama tetap di tempatnya, node baru ditambahkan di bawah
    for (const list of cols.values()) {
      list
        .filter((n) => !ord.map.has(n.id))
        .sort((a, b) => Math.max(b.inUsd, b.outUsd) - Math.max(a.inUsd, a.outUsd))
        .forEach((n) => ord.map.set(n.id, ord.seq++));
      list.sort((a, b) => ord.map.get(a.id)! - ord.map.get(b.id)!);
    }
    const levels = [...cols.keys()].sort((a, b) => a - b);
    const maxCount = Math.max(...[...cols.values()].map((l) => l.length), 1);
    const innerH = maxCount * (NODE_H + GAP) - GAP;
    const pos = new Map<string, { x: number; y: number }>();
    for (const [level, list] of cols) {
      const h = list.length * (NODE_H + GAP) - GAP;
      const top = PAD + (innerH - h) / 2;
      list.forEach((n, i) => pos.set(n.id, { x: PAD + level * COL_W, y: top + i * (NODE_H + GAP) }));
    }
    const maxLevel = levels.length ? levels[levels.length - 1] : 0;
    return { pos, width: PAD * 2 + maxLevel * COL_W + NODE_W, height: PAD * 2 + innerH };
  }, [graph, dataQuery]);

  const nodeById = useMemo(() => new Map((graph?.nodes ?? []).map((n) => [n.id, n])), [graph]);
  const maxEdgeUsd = useMemo(() => Math.max(...(graph?.edges ?? []).map((e) => e.usd), 1), [graph]);

  // sorot seluruh jalur dari hulu ke hilir untuk node/garis yang dipilih
  const selValid = sel && graph && (sel.type === "node" ? nodeById.has(sel.id) : graph.edges.some((e) => e.id === sel.id)) ? sel : null;
  const hl = useMemo(() => {
    if (!graph || !selValid) return null;
    const bySrc = new Map<string, FlowEdge[]>();
    const byTgt = new Map<string, FlowEdge[]>();
    for (const e of graph.edges) {
      (bySrc.get(e.source) ?? bySrc.set(e.source, []).get(e.source)!).push(e);
      (byTgt.get(e.target) ?? byTgt.set(e.target, []).get(e.target)!).push(e);
    }
    const nodes = new Set<string>();
    const edges = new Set<string>();
    const up = (id: string) => {
      for (const e of byTgt.get(id) ?? []) {
        edges.add(e.id);
        if (!nodes.has(e.source)) {
          nodes.add(e.source);
          up(e.source);
        }
      }
    };
    const down = (id: string) => {
      for (const e of bySrc.get(id) ?? []) {
        edges.add(e.id);
        if (!nodes.has(e.target)) {
          nodes.add(e.target);
          down(e.target);
        }
      }
    };
    if (selValid.type === "node") {
      nodes.add(selValid.id);
      up(selValid.id);
      down(selValid.id);
    } else {
      const e = graph.edges.find((x) => x.id === selValid.id)!;
      edges.add(e.id);
      nodes.add(e.source);
      nodes.add(e.target);
      up(e.source);
      down(e.target);
    }
    return { nodes, edges };
  }, [graph, selValid]);

  const pathTxs = useMemo(() => {
    if (!graph || !hl) return [] as FlowTx[];
    return graph.edges
      .filter((e) => hl.edges.has(e.id))
      .flatMap((e) => e.txs)
      .sort((a, b) => b.t - a.t)
      .slice(0, 200);
  }, [graph, hl]);
  const pathTotals = useMemo(() => {
    const es = graph?.edges.filter((e) => hl?.edges.has(e.id)) ?? [];
    return { count: es.reduce((s, e) => s + e.count, 0), usd: es.reduce((s, e) => s + e.usd, 0) };
  }, [graph, hl]);

  const choose = (next: Sel) => {
    setSel(next);
    if (next) setSide("tx");
  };

  /* ------------------------------------------------------------ zoom & pan */

  const boxRef = useRef<HTMLDivElement>(null);
  const suppressClick = useRef(false);
  const fitKey = useRef<string | null>(null);

  const fit = useCallback(() => {
    const box = boxRef.current;
    if (!box || !layout) return;
    const cw = box.clientWidth;
    const ch = box.clientHeight;
    const k = Math.min(cw / layout.width, ch / layout.height, 1.15) * 0.96;
    setView({ k, x: (cw - layout.width * k) / 2, y: (ch - layout.height * k) / 2 });
  }, [layout]);

  // pas-kan tampilan hanya saat hasil baru (alamat/filter berubah), tidak saat Live Update
  useEffect(() => {
    if (layout && dataQuery && fitKey.current !== dataQuery) {
      fitKey.current = dataQuery;
      fit();
    }
  }, [layout, dataQuery, fit]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = box.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      setView((v) => {
        const k = Math.min(3, Math.max(0.15, v.k * Math.exp(-e.deltaY * 0.0015)));
        const r = k / v.k;
        return { k, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
      });
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [layout]);

  const zoomBy = (f: number) =>
    setView((v) => {
      const box = boxRef.current;
      const cx = (box?.clientWidth ?? 0) / 2;
      const cy = (box?.clientHeight ?? 0) / 2;
      const k = Math.min(3, Math.max(0.15, v.k * f));
      const r = k / v.k;
      return { k, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r };
    });

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const sx = e.clientX;
    const sy = e.clientY;
    const origin = view;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      moved = true;
      setView({ k: origin.k, x: origin.x + dx, y: origin.y + dy });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (moved) {
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 0);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const click = (fn: () => void) => () => {
    if (!suppressClick.current) fn();
  };

  /* ------------------------------------------------------------ tampilan */

  const g = graph;
  const showLabels = (g?.edges.length ?? 0) <= 40 || view.k >= 0.7;
  const hasFlow = !!g && g.edges.length > 0;
  const dim = (id: string, kind: "node" | "edge") => (hl && !(kind === "node" ? hl.nodes : hl.edges).has(id) ? 0.12 : 1);

  const statusBadge = !applied ? (
    live ? (
      <span className="chip border border-tick/40 text-tick">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-tick" /> LIVE · radar
      </span>
    ) : (
      <span className="chip">Live off</span>
    )
  ) : loading && !g ? (
    <span className="chip text-fg-dim">Memuat…</span>
  ) : pollError ? (
    <span className="chip border border-down/40 text-down">Update gagal</span>
  ) : live ? (
    <span className="chip border border-tick/40 text-tick">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-tick" /> LIVE · {liveSec} dtk
    </span>
  ) : (
    <span className="chip">Live off</span>
  );

  const example = Object.entries(ADDRESS_LABELS).find(([, l]) => l.kind === "whale");

  return (
    <div className="flex flex-col gap-3">
      {/* ---------------------------------------------------------- filter bar */}
      <div className="panel flex flex-col gap-3 p-3 sm:p-4">
        <form
          className="flex flex-col gap-2 md:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            track(addr, chain);
          }}
        >
          <input value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="Atau tempel alamat EVM untuk dilacak manual (0x…)" className="input h-10 flex-1 font-mono text-[12.5px]" spellCheck={false} aria-label="Alamat EVM" />
          <select value={chain} onChange={(e) => setChain(e.target.value)} className="input h-10 md:w-40" aria-label="Chain">
            {CHAINS.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary h-10">
            <Icon name="search" size={16} /> Track
          </button>
        </form>
        {addrError && <p className="text-[12px] text-down">{addrError}</p>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Seg label="Periode" options={WINDOWS} value={win} onChange={setWin} />
          <Seg label="Depth" options={DEPTHS} value={depth} onChange={setDepth} />
          <Seg label="Aset" options={ASSETS} value={asset} onChange={setAsset} />
          <Seg label="Min / tx" options={MINS} value={minUsd} onChange={setMinUsd} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line/60 pt-3">
          <button
            type="button"
            role="switch"
            aria-checked={live}
            onClick={() => setLive((v) => !v)}
            className={`flex h-8 items-center gap-2 rounded-lg border px-3 text-[12px] font-semibold transition ${live ? "border-tick/50 bg-tick/10 text-tick" : "border-line-strong bg-raised text-fg-dim hover:text-fg"}`}
          >
            <span className={`h-2 w-2 rounded-full ${live ? "animate-pulse bg-tick" : "bg-fg-faint"}`} />
            Live Update
          </button>
          {live && <Seg label="Setiap" options={LIVE_SECONDS} value={liveSec} onChange={setLiveSec} />}
          <button type="button" className="btn h-8 text-[12px]" disabled={applied ? loading || refreshing : radarLoading} onClick={() => (applied ? void fetchNow(g ? "refresh" : "load") : void loadRadar(chain))}>
            <span className={refreshing || (!applied && radarLoading) ? "inline-block animate-spin" : ""}>⟳</span> Refresh
          </button>
          {applied && (
            <button type="button" className="btn h-8 text-[12px]" onClick={backToRadar}>
              ← Radar wallet besar
            </button>
          )}
          {statusBadge}
          <span className="ml-auto text-[11.5px] text-fg-faint">{applied ? (g ? `Last updated ${timeWib(g.at)} WIB${g.stale ? " (data lama)" : ""}` : "") : radar && radar.chain === chain ? `Last updated ${timeWib(radar.at)} WIB${radar.stale ? " (data lama)" : ""}` : ""}</span>
        </div>
        {pollError && g && <p className="text-[12px] text-down">Update otomatis gagal: {pollError}. Menampilkan data terakhir yang berhasil dimuat.</p>}
      </div>

      {/* ---------------------------------------------------------- isi */}
      {!applied ? (
        <RadarView
          radar={radar && radar.chain === chain ? radar : null}
          loading={radarLoading}
          error={radarError}
          onlyActive={onlyActive}
          setOnlyActive={setOnlyActive}
          ana={ana}
          onRetry={() => void loadRadar(chain)}
          onRetryOne={(it) => void analyzeOne(it)}
          onPick={(it) => {
            setChain(it.chain);
            track(it.address, it.chain);
          }}
        />
      ) : (
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
        <Panel
          title="Peta aliran dana"
          meta={g ? `${g.chainName} · ${g.nodes.length} node · ${g.edges.length} jalur` : ""}
        >
          {error && !g ? (
            <div className="flex min-h-[320px] flex-col items-start justify-center gap-3 p-6">
              <Notice error>{error}</Notice>
              <button type="button" className="btn h-8 text-[12px]" onClick={() => void fetchNow("load")}>
                Coba lagi
              </button>
            </div>
          ) : !g ? (
            <div className="min-h-[420px]">
              <p className="px-4 pt-4 text-fg-dim">Menelusuri aliran dana sampai {depth} hop… untuk wallet yang sangat aktif ini bisa memakan 10–30 detik.</p>
              <SkeletonRows rows={9} />
            </div>
          ) : !hasFlow ? (
            <div className="flex min-h-[320px] flex-col items-start justify-center gap-2 p-6">
              <p className="font-semibold">Belum ada aliran dana yang cocok.</p>
              <p className="max-w-lg text-fg-dim">{g.conclusion}</p>
            </div>
          ) : (
            <div className="relative">
              {(g.coverage.truncated || g.coverage.partial) && <p className="border-b border-line/60 bg-[#f0b90b]/5 px-4 py-2 text-[11.5px] text-[#f0b90b]">Data sebagian: {g.coverage.notes[0]}</p>}
              <div
                ref={boxRef}
                className={`relative h-[64dvh] min-h-[440px] cursor-grab touch-none overflow-hidden active:cursor-grabbing ${loading ? "opacity-60" : ""}`}
                onPointerDown={onPointerDown}
              >
                {layout && (
                  <svg width="100%" height="100%" role="img" aria-label="Graf aliran dana on-chain">
                    <rect width="100%" height="100%" fill="transparent" onClick={click(() => setSel(null))} />
                    <g transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
                      {[...new Set(g.nodes.map((n) => n.level))]
                        .sort((a, b) => a - b)
                        .map((lv) => (
                          <text key={lv} x={PAD + lv * COL_W} y={PAD - 16} className="fill-fg-faint" fontSize={11} fontWeight={600} letterSpacing={1}>
                            {lv === 0 ? "SUMBER DANA" : lv === 1 ? "WALLET DILACAK" : `HOP ${lv - 1}`}
                          </text>
                        ))}
                      {/* garis */}
                      {g.edges.map((e) => {
                        const a = layout.pos.get(e.source);
                        const b = layout.pos.get(e.target);
                        if (!a || !b) return null;
                        const tgt = nodeById.get(e.target)!;
                        const x1 = a.x + NODE_W;
                        const y1 = a.y + NODE_H / 2;
                        const x2 = b.x;
                        const y2 = b.y + NODE_H / 2;
                        const dx = (x2 - x1) / 2;
                        const w = Math.min(18, Math.max(1.5, 1.5 + 16 * Math.sqrt(e.usd / maxEdgeUsd)));
                        const color = e.target === "r" ? "var(--color-wallet)" : tgt.kind === "cex" ? "var(--color-down)" : tgt.kind === "dex" ? "var(--color-violet)" : tgt.kind === "bridge" ? "#f0b90b" : "var(--color-tick)";
                        const isNew = fresh?.edges.has(e.id);
                        const share = e.target === "r" ? e.pct : e.flowPct;
                        const label = `${fmtPct(share)} · ${usd(e.usd)} ${e.tokens[0]?.symbol ?? ""}${e.tokens.length > 1 ? "+" : ""}`;
                        const tw = label.length * 6.1;
                        const pw = tw + 16 + (isNew ? 34 : 0);
                        const mx = (x1 + x2) / 2;
                        const my = (y1 + y2) / 2;
                        const picked = selValid?.type === "edge" && selValid.id === e.id;
                        return (
                          <g key={e.id} opacity={dim(e.id, "edge")} className="transition-opacity">
                            <path d={`M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`} fill="none" stroke={color} strokeWidth={w} strokeOpacity={picked ? 0.85 : 0.42} strokeLinecap="round" className={isNew ? "animate-pulse" : ""} />
                            <path d={`M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`} fill="none" stroke="transparent" strokeWidth={Math.max(w, 16)} className="cursor-pointer" onClick={click(() => choose({ type: "edge", id: e.id }))}>
                              <title>{`${nodeName(nodeById.get(e.source)!)} → ${nodeName(tgt)}\n${usd(e.usd)} · ${e.count} tx · ${fmtPct(e.pct)} dari dana node asal`}</title>
                            </path>
                            {(showLabels || picked || hl?.edges.has(e.id)) && (
                              <g className="cursor-pointer" onClick={click(() => choose({ type: "edge", id: e.id }))}>
                                <rect x={mx - pw / 2} y={my - 10} width={pw} height={20} rx={10} fill="var(--color-canvas)" stroke={color} strokeOpacity={0.6} />
                                <text x={mx - pw / 2 + 8 + tw / 2} y={my + 4} textAnchor="middle" fontSize={10.5} className="fill-fg font-mono">
                                  {label}
                                </text>
                                {isNew && (
                                  <text x={mx + pw / 2 - 8} y={my + 3.5} textAnchor="end" fontSize={9} fontWeight={700} className="fill-tick">
                                    NEW
                                  </text>
                                )}
                              </g>
                            )}
                          </g>
                        );
                      })}
                      {/* node */}
                      {g.nodes.map((n) => {
                        const p = layout.pos.get(n.id);
                        if (!p) return null;
                        const isRoot = n.id === "r";
                        const stroke = isRoot ? "var(--color-tick)" : n.converge ? "var(--color-tick)" : KIND_COLOR[n.kind];
                        const picked = selValid?.type === "node" && selValid.id === n.id;
                        const isNew = fresh?.nodes.has(n.id);
                        return (
                          <g
                            key={n.id}
                            transform={`translate(${p.x},${p.y})`}
                            opacity={dim(n.id, "node")}
                            className="cursor-pointer transition-opacity"
                            role="button"
                            tabIndex={0}
                            aria-label={nodeName(n)}
                            onClick={click(() => choose({ type: "node", id: n.id }))}
                            onKeyDown={(ev) => ev.key === "Enter" && choose({ type: "node", id: n.id })}
                          >
                            {(n.converge || isRoot) && <rect x={-4} y={-4} width={NODE_W + 8} height={NODE_H + 8} rx={14} fill="none" stroke="var(--color-tick)" strokeOpacity={0.35} strokeWidth={2} />}
                            <rect width={NODE_W} height={NODE_H} rx={10} fill="var(--color-panel)" stroke={stroke} strokeWidth={picked ? 2.5 : isRoot || n.converge ? 1.8 : 1.2} />
                            <text x={10} y={19} fontSize={12} fontWeight={600} className="fill-fg">
                              {(isRoot && !n.label ? "Wallet dilacak" : nodeName(n)).slice(0, 23)}
                            </text>
                            <text x={10} y={35} fontSize={10.5} className="fill-fg-dim font-mono">
                              {isRoot && !n.label && n.address ? shortAddress(n.address) : KIND_LABEL[n.kind]} · {usd(Math.max(n.inUsd, n.outUsd))}
                            </text>
                            {n.converge && (
                              <g transform={`translate(0,-16)`}>
                                <rect width={92} height={14} rx={7} fill="var(--color-tick)" />
                                <text x={46} y={10.5} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#03140c">
                                  TITIK KUMPUL · {n.parents}
                                </text>
                              </g>
                            )}
                            {isNew && (
                              <g transform={`translate(${NODE_W - 34},-9)`} className="animate-pulse">
                                <rect width={34} height={14} rx={7} fill="var(--color-tick)" />
                                <text x={17} y={10.5} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#03140c">
                                  NEW
                                </text>
                              </g>
                            )}
                            <title>{`${nodeName(n)}${n.address ? `\n${n.address}` : ""}\nMasuk ${usd(n.inUsd)} · Keluar ${usd(n.outUsd)} · ${n.txCount} tx`}</title>
                          </g>
                        );
                      })}
                    </g>
                  </svg>
                )}
                <div className="absolute right-3 bottom-3 flex flex-col gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
                  <button type="button" className="btn h-8 w-8 px-0" onClick={() => zoomBy(1.25)} aria-label="Perbesar">
                    +
                  </button>
                  <button type="button" className="btn h-8 w-8 px-0" onClick={() => zoomBy(0.8)} aria-label="Perkecil">
                    −
                  </button>
                  <button type="button" className="btn h-8 w-8 px-0 text-[11px]" onClick={fit} aria-label="Pas-kan tampilan">
                    Fit
                  </button>
                </div>
                {loading && <div className="pointer-events-none absolute top-3 left-3 chip text-tick">Memperbarui…</div>}
                <div className="pointer-events-none absolute bottom-3 left-3 hidden flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-fg-faint sm:flex">
                  <span>Scroll = zoom · seret = geser · klik node/garis = sorot jalur</span>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line/60 px-4 py-2 text-[11px] text-fg-dim">
                {[
                  ["var(--color-wallet)", "Masuk"],
                  ["var(--color-tick)", "Keluar"],
                  ["var(--color-down)", "Ke bursa (CEX)"],
                  ["var(--color-violet)", "Ke DEX"],
                  ["#f0b90b", "Ke bridge"],
                ].map(([c, t]) => (
                  <span key={t} className="flex items-center gap-1.5">
                    <span className="h-1.5 w-4 rounded-full" style={{ background: c }} />
                    {t}
                  </span>
                ))}
              </div>
            </div>
          )}
        </Panel>

        {/* ---------------------------------------------------------- panel kanan */}
        <div className="flex flex-col gap-3 lg:sticky lg:top-3 lg:max-h-[calc(100dvh-1.5rem)] lg:self-start lg:overflow-y-auto">
          <Tabs tabs={[["ai", "Kesimpulan AI"], ["tx", `Detail Tx${selValid ? ` (${pathTotals.count})` : ""}`]] as [Side, string][]} value={side} onChange={setSide} className="self-start max-w-full" />
          {!g ? (
            <Panel title={side === "ai" ? "Kesimpulan" : "Detail transaksi"}>
              <Notice>{applied ? (error ? "Menunggu data yang berhasil dimuat." : "Menunggu hasil penelusuran…") : "Track sebuah alamat untuk melihat kesimpulan dan transaksinya."}</Notice>
            </Panel>
          ) : side === "ai" ? (
            <AiPanel g={g} pick={(id) => choose({ type: "node", id })} />
          ) : (
            <TxPanel g={g} sel={selValid} nodeById={nodeById} txs={pathTxs} totals={pathTotals} clear={() => setSel(null)} />
          )}
        </div>
      </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- radar wallet besar */

const RISK_RANK: Record<RiskLevel, number> = { High: 2, Medium: 1, Low: 0 };

function RadarView({ radar, loading, error, onlyActive, setOnlyActive, ana, onRetry, onRetryOne, onPick }: { radar: OnChainRadar | null; loading: boolean; error: string | null; onlyActive: boolean; setOnlyActive: (v: boolean) => void; ana: Record<string, Ana>; onRetry: () => void; onRetryOne: (it: RadarItem) => void; onPick: (it: RadarItem) => void }) {
  const all = radar?.items ?? [];
  const total = all.length;
  const done = all.filter((i) => ana[i.id]?.state === "ok" || ana[i.id]?.state === "fail").length;
  const settled = total > 0 && done === total;
  // urutan tetap selama masih menelusuri (kartu tidak berpindah-pindah); setelah selesai: yang aktif & berisiko paling atas
  const sorted = settled
    ? [...all].sort((a, b) => {
        const x = ana[a.id];
        const y = ana[b.id];
        const ax = x?.state === "ok" && x.active;
        const ay = y?.state === "ok" && y.active;
        if (ax !== ay) return Number(ay) - Number(ax);
        if (ax && ay && x?.state === "ok" && y?.state === "ok") return RISK_RANK[y.a.risk] - RISK_RANK[x.a.risk] || Math.max(y.a.totalIn, y.a.totalOut) - Math.max(x.a.totalIn, x.a.totalOut);
        return (b.balanceUsd ?? 0) - (a.balanceUsd ?? 0);
      })
    : all;
  const items = sorted.filter((i) => {
    if (!onlyActive) return true;
    const st = ana[i.id];
    return !(st?.state === "ok" && !st.active);
  });
  return (
    <Panel title="Radar wallet besar" meta={radar ? `${radar.chainName} · ${total} wallet · ${done}/${total} ditelusuri` : ""}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/60 px-4 py-3">
        <p className="max-w-3xl flex-1 text-[12px] text-fg-dim">
          Sistem mencari sendiri wallet berdana sangat besar (saldo native dan USDT/USDC terbesar, bursa dan kontrak disaring), lalu menelusuri otomatis ke mana dananya bergerak dalam 24 jam terakhir. Klik kartu untuk melihat graf multi-hop-nya.
        </p>
        <Seg label="Tampilkan" options={[["all", "Semua"], ["active", "Aktif 24 jam"]] as [string, string][]} value={onlyActive ? "active" : "all"} onChange={(v) => setOnlyActive(v === "active")} />
      </div>
      {radar && !settled && <div className="h-0.5 bg-raised"><div className="h-full bg-tick transition-all" style={{ width: `${Math.max(6, (done / total) * 100)}%` }} /></div>}
      {error && !radar ? (
        <div className="flex min-h-[260px] flex-col items-start justify-center gap-3 p-6">
          <Notice error>{error}</Notice>
          <button type="button" className="btn h-8 text-[12px]" onClick={onRetry}>
            Coba lagi
          </button>
        </div>
      ) : !radar ? (
        <div className="min-h-[320px]">
          <p className="px-4 pt-4 text-fg-dim">{loading ? "Mencari wallet berdana besar…" : "Menunggu hasil pemindaian…"}</p>
          <SkeletonRows rows={8} />
        </div>
      ) : total === 0 ? (
        <div className="p-6">
          <p className="font-semibold">Belum ada wallet besar yang ditemukan.</p>
          <p className="mt-1 text-fg-dim">Coba chain lain atau tekan Refresh.</p>
        </div>
      ) : items.length === 0 ? (
        <div className="p-6">
          <p className="font-semibold">Tidak ada wallet besar yang bergerak dalam 24 jam terakhir.</p>
          <p className="mt-1 text-fg-dim">Pilih Semua untuk melihat wallet yang sedang diam, atau coba chain lain.</p>
        </div>
      ) : (
        <div className={`grid grid-cols-1 gap-3 p-3 sm:p-4 md:grid-cols-2 xl:grid-cols-3 ${loading ? "opacity-60" : ""}`}>
          {items.map((it) => (
            <RadarCard key={it.id} it={it} st={ana[it.id]} onPick={() => onPick(it)} onRetry={() => onRetryOne(it)} />
          ))}
        </div>
      )}
      {radar && (
        <ul className="space-y-1 border-t border-line/60 px-4 py-3 text-[11px] text-fg-faint">
          {radar.notes.map((n) => (
            <li key={n}>• {n}</li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function RadarCard({ it, st, onPick, onRetry }: { it: RadarItem; st: Ana | undefined; onPick: () => void; onRetry: () => void }) {
  const pending = !st || st.state === "pending";
  const failed = st?.state === "fail";
  const a = st?.state === "ok" ? st.a : null;
  const active = st?.state === "ok" && st.active;
  const net = a ? a.net : 0;
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-line bg-raised/40 p-3.5 transition hover:border-line-strong hover:bg-raised/70">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{it.label ?? shortAddress(it.address)}</p>
          <p className="flex items-center gap-1 font-mono text-[11px] text-fg-faint">
            {shortAddress(it.address)} <CopyBtn value={it.address} />
          </p>
        </div>
        {pending ? (
          <span className="chip animate-pulse text-fg-dim">Menelusuri…</span>
        ) : failed ? (
          <span className="chip border border-[#f0b90b]/40 text-[#f0b90b]">Belum teranalisis</span>
        ) : a && active ? (
          <RiskBadge level={a.risk} />
        ) : (
          <span className="chip">Diam 24 jam</span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <span className="chip">{it.chainName}</span>
        {it.kind !== "wallet" && <span className="chip">{KIND_LABEL[it.kind]}</span>}
        {it.balanceUsd != null && <span className="chip text-fg">Saldo ≈ {usd(it.balanceUsd)}</span>}
        {it.holdings.slice(0, 2).map((h) => (
          <span key={h.symbol} className="chip">
            {h.symbol} {usd(h.usd)}
          </span>
        ))}
      </div>
      {it.signal && (
        <p className="rounded-lg border border-violet/30 bg-violet/5 px-2.5 py-1.5 text-[11.5px] text-violet">
          Sinyal: {it.signal.text} · {timeWib(it.signal.t)} WIB
        </p>
      )}
      {pending ? (
        <div className="space-y-1.5" aria-hidden>
          <div className="h-3 w-11/12 animate-pulse rounded bg-raised" />
          <div className="h-3 w-8/12 animate-pulse rounded bg-raised" />
          <div className="h-9 animate-pulse rounded-lg bg-raised" />
        </div>
      ) : failed ? (
        <div className="flex flex-col items-start gap-2">
          <p className="text-[12px] text-fg-dim">Analisis pergerakan gagal dimuat (kemungkinan batas API).</p>
          <button type="button" className="btn h-7 text-[11.5px]" onClick={onRetry}>
            Coba lagi
          </button>
        </div>
      ) : a && active ? (
        <>
          <p className="text-[12.5px] leading-snug">{a.conclusion}</p>
          <div className="grid grid-cols-3 gap-1.5 text-center">
            {[
              ["In", usd(a.totalIn), "text-wallet"],
              ["Out", usd(a.totalOut), "text-tick"],
              ["Net", `${net > 0 ? "+" : net < 0 ? "−" : ""}${usd(Math.abs(net))}`, net > 0 ? "text-up" : net < 0 ? "text-down" : "text-fg-dim"],
            ].map(([k, v, c]) => (
              <div key={k} className="rounded-lg bg-panel/70 px-2 py-1.5">
                <p className="text-[10px] text-fg-faint">{k}</p>
                <p className={`font-mono text-[12.5px] font-semibold ${c}`}>{v}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {a.topDest && (
              <span className="chip">
                → {a.topDest.name} {fmtPct(a.topDest.pct)}
              </span>
            )}
            {a.cexShare > 0 && <span className="chip border border-down/40 text-down">Bursa {fmtPct(a.cexShare)}</span>}
            {a.dexShare > 0 && <span className="chip border border-violet/40 text-violet">DEX {fmtPct(a.dexShare)}</span>}
            {a.pattern !== "Tidak ada pola dominan" && a.pattern !== "Belum ada aliran" && <span className="chip">{a.pattern}</span>}
            {a.truncated && <span className="chip text-fg-faint">riwayat dipangkas</span>}
          </div>
        </>
      ) : (
        <p className="text-[12px] text-fg-dim">Tidak ada pergerakan ≥$10K dalam 24 jam terakhir. Dana diam; bisa jadi simpanan jangka panjang.</p>
      )}
      <button type="button" className="btn btn-primary mt-auto h-8 text-[12px]" onClick={onPick}>
        Lihat aliran multi-hop →
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------------- panel kesimpulan */

function AiPanel({ g, pick }: { g: OnChainFlowData; pick: (id: string) => void }) {
  const s = g.summary;
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-xl border border-tick/40 bg-tick/5 p-3.5">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-wider text-tick uppercase">Kesimpulan utama</span>
          <RiskBadge level={g.risk.level} />
        </div>
        <p className="text-[14px] leading-snug font-semibold">{g.conclusion}</p>
        <p className="mt-2 text-[10.5px] text-fg-faint">Disusun otomatis dari aturan pola pada data on-chain. Ini indikasi, bukan kepastian maupun saran investasi.</p>
      </div>

      <Panel title="Peta titik kumpul" meta="muara terbesar">
        {g.destinations.length === 0 ? (
          <Notice>Belum ada muara akhir. Naikkan Depth atau tunggu dana bergerak.</Notice>
        ) : (
          <ul className="divide-y divide-line/50">
            {g.destinations.map((d) => (
              <DestRow key={d.nodeId} d={d} onClick={() => pick(d.nodeId)} />
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Net flow & pola" meta={g.primaryPattern}>
        <div className="grid grid-cols-3 gap-2 p-3">
          {[
            ["Total In", usd(s.totalIn), "text-wallet"],
            ["Total Out", usd(s.totalOut), "text-tick"],
            ["Net Flow", `${s.net > 0 ? "+" : s.net < 0 ? "−" : ""}${usd(Math.abs(s.net))}`, s.net > 0 ? "text-up" : s.net < 0 ? "text-down" : "text-fg-dim"],
          ].map(([k, v, c]) => (
            <div key={k} className="rounded-lg bg-raised/60 px-2.5 py-2">
              <p className="text-[10.5px] text-fg-faint">{k}</p>
              <p className={`font-mono text-[14px] font-semibold ${c}`}>{v}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5 px-3 pb-2">
          {s.topTokens.length === 0 ? <span className="text-fg-faint">Tidak ada token.</span> : s.topTokens.map((t) => (
            <span key={t.symbol} className="chip">
              {t.symbol} {fmtPct(t.pct)} · {usd(t.usd)}
            </span>
          ))}
        </div>
        <div className="space-y-2 border-t border-line/50 px-3 py-3">
          {g.patterns.length === 0 ? (
            <p className="text-fg-dim">Tidak ada pola khusus (fan-out, fan-in, peel chain, atau loop) yang terdeteksi.</p>
          ) : (
            g.patterns.map((p) => (
              <div key={p.id}>
                <span className="chip border border-violet/40 text-violet">{p.label}</span>
                <p className="mt-1 text-[12px] text-fg-dim">{p.detail}</p>
              </div>
            ))
          )}
        </div>
        <ul className="space-y-1 border-t border-line/50 px-3 py-3 text-[12px] text-fg-dim">
          {g.risk.reasons.map((r) => (
            <li key={r} className="flex gap-1.5">
              <span className="text-fg-faint">•</span>
              {r}
            </li>
          ))}
        </ul>
      </Panel>

      <ul className="space-y-1 px-1 text-[11px] text-fg-faint">
        {g.coverage.notes.map((n) => (
          <li key={n}>• {n}</li>
        ))}
        <li>• Pelacakan {g.params.depth} hop, {g.coverage.expanded} wallet ditelusuri.</li>
      </ul>
    </div>
  );
}

function DestRow({ d, onClick }: { d: Destination; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="block w-full px-3.5 py-2.5 text-left hover:bg-raised/50">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate font-medium">{d.label ?? (d.address ? shortAddress(d.address) : "–")}</span>
          <span className="chip shrink-0" style={{ color: KIND_COLOR[d.kind] === "var(--color-line-strong)" ? undefined : KIND_COLOR[d.kind] }}>
            {KIND_LABEL[d.kind]}
          </span>
          <span className="shrink-0 font-mono text-[13px] font-semibold">{fmtPct(d.pct)}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised">
          <div className="h-full rounded-full bg-tick" style={{ width: `${Math.max(2, d.pct * 100)}%` }} />
        </div>
        <p className="mt-1 text-[11px] text-fg-faint">
          {usd(d.flowUsd)} · {d.branches} cabang
        </p>
      </button>
    </li>
  );
}

/* ---------------------------------------------------------------------- panel detail transaksi */

function TxPanel({ g, sel, nodeById, txs, totals, clear }: { g: OnChainFlowData; sel: Sel; nodeById: Map<string, FlowNode>; txs: FlowTx[]; totals: { count: number; usd: number }; clear: () => void }) {
  if (!sel) {
    return (
      <Panel title="Detail transaksi">
        <Notice>Klik sebuah node atau garis pada graf untuk melihat transaksi asli di jalur tersebut.</Notice>
      </Panel>
    );
  }
  const title =
    sel.type === "node"
      ? nodeName(nodeById.get(sel.id) ?? { label: null, address: null })
      : (() => {
          const [a, b] = sel.id.split(">");
          return `${nodeName(nodeById.get(a) ?? { label: null, address: null })} → ${nodeName(nodeById.get(b) ?? { label: null, address: null })}`;
        })();
  const who = (a: string, l: string | null) => l ?? shortAddress(a);
  return (
    <Panel
      title="Detail transaksi"
      meta={
        <button type="button" className="text-fg-faint hover:text-fg" onClick={clear}>
          Hapus pilihan ✕
        </button>
      }
    >
      <div className="border-b border-line/60 px-3.5 py-2.5">
        <p className="truncate font-semibold">Jalur: {title}</p>
        <p className="text-[11.5px] text-fg-dim">
          {totals.count.toLocaleString("en-US")} tx · {usd(totals.usd)}
          {txs.length < totals.count ? ` · menampilkan ${txs.length} terbaru` : ""}
        </p>
      </div>
      {txs.length === 0 ? (
        <Notice>Tidak ada transaksi pada jalur ini.</Notice>
      ) : (
        <div className="max-h-[56dvh] overflow-auto">
          <table className="w-full min-w-[560px] text-[11.5px]">
            <thead className="sticky top-0 bg-panel text-left text-fg-faint">
              <tr className="border-b border-line/60">
                <th className="px-3 py-2 font-medium">Waktu</th>
                <th className="px-2 py-2 font-medium">Arah</th>
                <th className="px-2 py-2 font-medium">Token</th>
                <th className="px-2 py-2 text-right font-medium">USD</th>
                <th className="px-2 py-2 font-medium">Dari → Ke</th>
                <th className="px-2 py-2 font-medium">Hop</th>
                <th className="px-3 py-2 font-medium">Tx</th>
              </tr>
            </thead>
            <tbody>
              {txs.map((t, i) => (
                <tr key={`${t.hash}-${i}`} className="border-b border-line/40 align-top">
                  <td className="px-3 py-2 whitespace-nowrap text-fg-dim">{dateWib(t.t)}</td>
                  <td className="px-2 py-2">
                    <span className={`font-semibold ${t.dir === "IN" ? "text-wallet" : "text-tick"}`}>{t.dir}</span>
                  </td>
                  <td className="px-2 py-2 font-mono whitespace-nowrap">
                    {amount(t.amount)} {t.symbol}
                    {t.kind === "internal" && <span className="ml-1 text-[10px] text-fg-faint">internal</span>}
                  </td>
                  <td className="px-2 py-2 text-right font-mono whitespace-nowrap">{usd(t.usd)}</td>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-1">
                      <span className="max-w-28 truncate" title={t.from}>{who(t.from, t.fromLabel)}</span>
                      <CopyBtn value={t.from} />
                    </div>
                    <div className="flex items-center gap-1 text-fg-dim">
                      <span className="text-fg-faint">→</span>
                      <span className="max-w-28 truncate" title={t.to}>{who(t.to, t.toLabel)}</span>
                      <CopyBtn value={t.to} />
                    </div>
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap text-fg-dim">{t.hop === 0 ? "masuk" : `hop ${t.hop}`}</td>
                  <td className="px-3 py-2">
                    <a href={`${g.explorer}/tx/${t.hash}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-wallet hover:underline" title={t.hash}>
                      {t.hash.slice(0, 8)}… <Icon name="external" size={11} />
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
