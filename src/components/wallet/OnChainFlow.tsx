"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { friendlyError } from "@/lib/clientError";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Icon } from "@/components/icons";
import { Notice, Panel, SkeletonRows, Tabs } from "@/components/ui";
import { shortAddress } from "@/lib/assets";
import { amount, dateWib, timeWib, usd } from "@/lib/format";
import type { Destination, EntityKind, FlowEdge, FlowGraph, FlowNode, FlowTx, RiskLevel } from "@/lib/onchainFlow";
import { buildBrief, buildTrail, type BriefTone, type TrailNode } from "@/lib/walletBrief";
import type { SnapWallet, Snapshot } from "@/server/flowSnapshot";

/**
 * Tab "On-Chain Flow": membaca snapshot bersama (dibuat cron tiap 30 menit) dan menampilkan radar wallet besar
 * serta graf aliran dana multi-hop-nya. Tidak pernah memanggil Blockscout dari klien.
 */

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

const nodeName = (n: Pick<FlowNode, "label" | "address">) => n.label ?? (n.address ? shortAddress(n.address) : "–");

function Seg<T extends string>({ options, value, onChange, label }: { options: [T, string][]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[11px] text-fg-faint">{label}</span>
      <div className="flex gap-0.5 rounded-xl border border-line/40 bg-panel/80 p-0.5">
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

const CHAIN_TABS: [string, string][] = [["ethereum", "Ethereum"], ["bsc", "BNB Chain"], ["tron", "Tron"], ["base", "Base"], ["arbitrum", "Arbitrum"], ["polygon", "Polygon"], ["optimism", "Optimism"]];
const chainName = (id: string) => CHAIN_TABS.find(([c]) => c === id)?.[1] ?? id;

export default function OnChainFlow() {
  const [chain, setChain] = useState("ethereum");
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [onlyActive, setOnlyActive] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [sel, setSel] = useState<Sel>(null);
  const [side, setSide] = useState<Side>("ai");
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });

  // baca snapshot dari API internal (murah); segarkan senyap tiap 5 menit untuk mengambil snapshot baru
  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const res = await fetch(`/api/onchain-flow?chain=${encodeURIComponent(chain)}`);
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const body = await readJson<Snapshot & { error?: string }>(res);
      if (!res.ok || body.error) throw new Error(body.error ?? `Permintaan gagal (${res.status})`);
      setSnap(body);
      setError(null);
    } catch (e) {
      if (!silent) setError(friendlyError(e, "Data belum bisa dimuat. Coba lagi sebentar lagi."));
    } finally {
      setLoading(false);
    }
  }, [chain]);

  useEffect(() => {
    setSnap(null);
    setPickedId(null);
    setSel(null);
    void load();
    const id = setInterval(() => {
      if (!document.hidden) void load(true);
    }, 300_000);
    return () => clearInterval(id);
  }, [load]);

  const picked = snap?.wallets.find((w) => w.item.id === pickedId) ?? null;
  const graph = picked?.graph ?? null;
  const dataQuery = picked ? picked.item.id : null;

  /* ------------------------------------------------------------ layout graf */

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
  const ageMin = snap ? Math.round((Date.now() - snap.lastUpdated) / 60_000) : 0;

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="Pilih chain" className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-line/40 bg-panel p-1">
        {CHAIN_TABS.map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={chain === id} onClick={() => setChain(id)} className="shrink-0 rounded-lg px-3 py-1.5 text-[12.5px] font-medium whitespace-nowrap text-fg-dim transition hover:text-fg aria-selected:bg-raised aria-selected:text-fg aria-selected:shadow-[inset_0_-2px_0_var(--color-tick)]">
            {name}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {picked && (
          <button
            type="button"
            className="btn h-8 text-[12px]"
            onClick={() => {
              setPickedId(null);
              setSel(null);
            }}
          >
            ← Radar wallet besar
          </button>
        )}
        <p className="text-[11.5px] text-fg-faint">
          Auto-update every 30 min • Last updated: {snap ? `${dateWib(snap.lastUpdated)} WIB` : "–"}
          {snap && ageMin > 90 && <span className="ml-1.5 text-[#f0b90b]">(data {Math.round(ageMin / 60)} jam lalu, pembaruan terjadwal mungkin tertunda)</span>}
        </p>
        <button type="button" className="btn ml-auto h-8 text-[12px]" disabled={loading} onClick={() => void load()}>
          <span className={loading ? "inline-block animate-spin" : ""}>⟳</span> Muat ulang
        </button>
      </div>

      {!picked ? (
        <RadarView chain={chain} snap={snap} loading={loading} error={error} onlyActive={onlyActive} setOnlyActive={setOnlyActive} onRetry={() => void load()} onPick={(w) => setPickedId(w.item.id)} />
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
          <Panel title="Peta aliran dana" meta={g ? `${picked.item.label ?? shortAddress(picked.item.address)} · ${g.nodes.length} node · ${g.edges.length} jalur` : ""}>
            {!g || !hasFlow ? (
              <div className="flex min-h-[320px] flex-col items-start justify-center gap-2 p-6">
                <p className="font-semibold">Tidak ada aliran dana ≥$10K dalam 24 jam terakhir.</p>
                <p className="max-w-lg text-fg-dim">{picked.analysis.conclusion}</p>
              </div>
            ) : (
            <div className="relative">
              {(g.coverage.truncated || g.coverage.partial) && <p className="border-b border-line/60 bg-[#f0b90b]/5 px-4 py-2 text-[11.5px] text-[#f0b90b]">Data sebagian: {g.coverage.notes[0]}</p>}
              <div
                ref={boxRef}
                className={`relative h-[64dvh] min-h-[440px] cursor-grab touch-none overflow-hidden active:cursor-grabbing `}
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
                        const share = e.target === "r" ? e.pct : e.flowPct;
                        const label = `${fmtPct(share)} · ${usd(e.usd)} ${e.tokens[0]?.symbol ?? ""}${e.tokens.length > 1 ? "+" : ""}`;
                        const tw = label.length * 6.1;
                        const pw = tw + 16;
                        const mx = (x1 + x2) / 2;
                        const my = (y1 + y2) / 2;
                        const picked = selValid?.type === "edge" && selValid.id === e.id;
                        return (
                          <g key={e.id} opacity={dim(e.id, "edge")} className="transition-opacity">
                            <path d={`M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`} fill="none" stroke={color} strokeWidth={w} strokeOpacity={picked ? 0.85 : 0.42} strokeLinecap="round" />
                            <path d={`M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`} fill="none" stroke="transparent" strokeWidth={Math.max(w, 16)} className="cursor-pointer" onClick={click(() => choose({ type: "edge", id: e.id }))}>
                              <title>{`${nodeName(nodeById.get(e.source)!)} → ${nodeName(tgt)}\n${usd(e.usd)} · ${e.count} tx · ${fmtPct(e.pct)} dari dana node asal`}</title>
                            </path>
                            {(showLabels || picked || hl?.edges.has(e.id)) && (
                              <g className="cursor-pointer" onClick={click(() => choose({ type: "edge", id: e.id }))}>
                                <rect x={mx - pw / 2} y={my - 10} width={pw} height={20} rx={10} fill="var(--color-canvas)" stroke={color} strokeOpacity={0.6} />
                                <text x={mx - pw / 2 + 8 + tw / 2} y={my + 4} textAnchor="middle" fontSize={10.5} className="fill-fg font-mono">
                                  {label}
                                </text>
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

          <div className="flex flex-col gap-3 lg:sticky lg:top-3 lg:max-h-[calc(100dvh-1.5rem)] lg:self-start lg:overflow-y-auto [&>*]:shrink-0">
            <Tabs tabs={[["ai", "Kesimpulan AI"], ["tx", `Detail Tx${selValid ? ` (${pathTotals.count})` : ""}`]] as [Side, string][]} value={side} onChange={setSide} className="max-w-full self-start" />
            {!g ? (
              <Panel title="Kesimpulan">
                <Notice>Wallet ini tidak punya aliran dana pada periode snapshot.</Notice>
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

function RadarView({ chain, snap, loading, error, onlyActive, setOnlyActive, onRetry, onPick }: { chain: string; snap: Snapshot | null; loading: boolean; error: string | null; onlyActive: boolean; setOnlyActive: (v: boolean) => void; onRetry: () => void; onPick: (w: SnapWallet) => void }) {
  const items = (snap?.wallets ?? []).filter((w) => !onlyActive || w.active);
  return (
    <Panel title="Radar wallet besar" meta={snap ? `${chainName(chain)} · ${snap.wallets.length} wallet` : chainName(chain)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line/60 px-4 py-3">
        <p className="min-w-[min(100%,300px)] max-w-3xl flex-1 text-[12px] text-fg-dim">
          {`Wallet berdana sangat besar di ${chainName(chain)} (bursa, kontrak, dan alamat super-ramai disaring) beserta ke mana dananya bergerak dalam 24 jam terakhir. Tiap baris menampilkan jejak dana dari hulu (asal) ke hilir (tujuan akhir) dan kesimpulan otomatis di sisi kanan. Klik tombol untuk graf multi-hop lengkap.`}
        </p>
        <Seg label="Tampilkan" options={[["all", "Semua"], ["active", "Aktif 24 jam"]] as [string, string][]} value={onlyActive ? "active" : "all"} onChange={(v) => setOnlyActive(v === "active")} />
      </div>
      {error && !snap ? (
        <div className="flex min-h-[260px] flex-col items-start justify-center gap-3 p-6">
          <Notice error>{error}</Notice>
          <button type="button" className="btn h-8 text-[12px]" onClick={onRetry}>
            Coba lagi
          </button>
        </div>
      ) : !snap ? (
        <div className="min-h-[320px]">
          <p className="px-4 pt-4 text-fg-dim">{loading ? "Memuat snapshot terbaru…" : "Menunggu snapshot…"}</p>
          <SkeletonRows rows={8} />
        </div>
      ) : items.length === 0 ? (
        <div className="p-6">
          <p className="font-semibold">{onlyActive ? "Tidak ada wallet besar yang bergerak dalam 24 jam terakhir." : `Belum ada wallet besar yang terdeteksi di ${chainName(chain)}.`}</p>
          {onlyActive && <p className="mt-1 text-fg-dim">Pilih Semua untuk melihat wallet yang sedang diam.</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-3 p-3 sm:p-4">
          {items.map((w) => (
            <RadarRow key={w.item.id} w={w} behind={w.asOf < snap.lastUpdated - 120_000} onPick={() => onPick(w)} />
          ))}
        </div>
      )}
      {snap && (
        <ul className="space-y-1 border-t border-line/60 px-4 py-3 text-[11px] text-fg-faint">
          {snap.notes.map((n) => (
            <li key={n}>• {n}</li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const TONE_CLS: Record<BriefTone, string> = { up: "border-up/40 bg-up/5 text-up", down: "border-down/40 bg-down/5 text-down", warn: "border-[#f0b90b]/40 bg-[#f0b90b]/5 text-[#f0b90b]", neutral: "border-line-strong bg-panel/60 text-fg-dim" };

const KIND_DOT: Record<string, string> = { wallet: "bg-fg-faint", cex: "bg-down", dex: "bg-violet", bridge: "bg-[#f0b90b]" };
const KIND_BAR: Record<string, string> = { wallet: "bg-fg-faint/15", cex: "bg-down/20", dex: "bg-violet/20", bridge: "bg-[#f0b90b]/20" };

/** Satu node jejak dana dalam satu baris: titik jenis, nama, persen, nilai; batang latar = porsi dari tahap itu. */
function TrailRow({ n }: { n: TrailNode }) {
  const tip = [n.address ?? n.name, KIND_LABEL[n.kind], fmtPct(n.pct), n.from ? `dari ${n.from}` : null, n.terminal ? "muara" : null].filter(Boolean).join(" · ");
  return (
    <div className="relative overflow-hidden rounded-md bg-panel/60" title={tip}>
      <span aria-hidden className={`absolute inset-y-0 left-0 ${KIND_BAR[n.kind] ?? KIND_BAR.wallet}`} style={{ width: `${Math.max(4, Math.min(100, n.pct * 100))}%` }} />
      <div className="relative flex h-7 items-center gap-1.5 px-2">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${KIND_DOT[n.kind] ?? KIND_DOT.wallet}`} />
        <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium">{n.name}</span>
        <span className="shrink-0 font-mono text-[10px] text-fg-faint">{fmtPct(n.pct)}</span>
        <span className="shrink-0 font-mono text-[11px] text-tick">{usd(n.usd)}</span>
      </div>
    </div>
  );
}

function RadarRow({ w, behind, onPick }: { w: SnapWallet; behind: boolean; onPick: () => void }) {
  const { item: it, analysis: a, active } = w;
  const brief = useMemo(() => buildBrief({ active, balanceUsd: it.balanceUsd, analysis: a, graph: w.graph }), [active, it.balanceUsd, a, w.graph]);
  const trail = useMemo(() => buildTrail(w.graph), [w.graph]);
  const net = a.net;
  return (
    <div className="grid gap-3 rounded-2xl border border-line/40 bg-raised/40 p-3 transition hover:border-line-strong lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
      <div className="flex min-w-0 flex-col gap-2.5">
      {/* atas: identitas, angka ringkas, aksi */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-[180px] flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-[14px] font-semibold">{it.label ?? shortAddress(it.address)}</p>
            {active ? <RiskBadge level={a.risk} /> : <span className="chip">Diam 24 jam</span>}
          </div>
          <p className="flex items-center gap-1 font-mono text-[11px] text-fg-faint">
            {shortAddress(it.address)} <CopyBtn value={it.address} />
          </p>
        </div>
        {active && (
          <dl className="flex items-center divide-x divide-line/70 rounded-lg bg-panel/70 text-center">
            {[
              ["In", usd(a.totalIn), "text-wallet"],
              ["Out", usd(a.totalOut), "text-tick"],
              ["Net", `${net > 0 ? "+" : net < 0 ? "−" : ""}${usd(Math.abs(net))}`, net > 0 ? "text-up" : net < 0 ? "text-down" : "text-fg-dim"],
            ].map(([k, v, c]) => (
              <div key={k} className="px-3 py-1">
                <dt className="text-[9.5px] leading-none tracking-wide text-fg-faint uppercase">{k}</dt>
                <dd className={`mt-0.5 font-mono text-[12.5px] leading-none font-semibold ${c}`}>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {active && (
          <button type="button" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong px-3 text-[12px] font-medium transition hover:border-tick hover:text-tick" onClick={onPick}>
            Graf lengkap <ArrowRight size={13} />
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {it.kind !== "wallet" && <span className="chip">{KIND_LABEL[it.kind]}</span>}
        {it.balanceUsd != null && <span className="chip text-fg">Saldo ≈ {usd(it.balanceUsd)}</span>}
        {it.holdings.slice(0, 2).map((h) => (
          <span key={h.symbol} className="chip">{h.symbol} {usd(h.usd)}</span>
        ))}
        {behind && <span className="chip text-fg-faint">data {dateWib(w.asOf)}</span>}
        {it.signal && <span className="chip border-violet/30 text-violet">Sinyal: {it.signal.text} · {timeWib(it.signal.t)} WIB</span>}
      </div>

      {/* jejak hulu ke hilir, ringkas: satu baris per node dengan batang proporsional */}
      <div className="min-w-0">
        {trail.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line px-3 py-2 text-[12px] text-fg-dim">Tidak ada aliran ≥$10K dalam 24 jam, jadi belum ada jejak.</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10.5px] font-semibold tracking-wider text-fg-faint uppercase">Jejak dana · hulu → hilir</p>
              <ul className="flex items-center gap-2.5 text-[10px] text-fg-faint">
                {(["wallet", "cex", "dex", "bridge"] as const).map((k) => <li key={k} className="flex items-center gap-1"><span className={`h-1.5 w-1.5 rounded-full ${KIND_DOT[k]}`} />{KIND_LABEL[k]}</li>)}
              </ul>
            </div>
            <div className="mt-1.5 flex gap-1 overflow-x-auto pb-1">
              {trail.map((st, i) => (
                <div key={st.level} className="flex min-w-[176px] flex-1 items-stretch gap-1">
                  {i > 0 && <ChevronRight size={14} className="self-center text-fg-faint" aria-hidden />}
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <p className="mb-0.5 truncate text-[10.5px] font-semibold text-fg-dim">
                      {st.title} <span className="font-mono font-normal text-fg-faint">· {usd(st.totalUsd)}</span>
                    </p>
                    {st.nodes.map((n) => (
                      <TrailRow key={n.id} n={n} />
                    ))}
                    {st.more > 0 && <p className="px-1 text-[10px] text-fg-faint">+{st.more} lainnya</p>}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {w.graph && Math.max(0, ...w.graph.nodes.map((n) => n.level)) < 3 && trail.length > 0 && <p className="mt-1 text-[10px] text-fg-faint">Kartu ini menampilkan sampai hop {Math.max(0, ...w.graph.nodes.map((n) => n.level)) - 1}; wallet teraktif dilacak 2 hop.</p>}
      </div>

      </div>

      {/* kanan: kesimpulan otomatis */}
      <aside className={`flex min-w-0 flex-col gap-2 rounded-xl border p-3 ${TONE_CLS[brief.tone]}`} aria-label="Kesimpulan otomatis">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold tracking-wider uppercase">Kesimpulan otomatis</span>
          <span className="rounded-full border border-current px-2 py-0.5 text-[11px] font-bold">{brief.verdict}</span>
        </div>
        <p className="text-[12.5px] leading-snug font-semibold text-fg">{brief.headline}</p>
        <ul className="list-disc space-y-1 pl-4 text-[11.5px] leading-snug text-fg-dim">
          {brief.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        {brief.watch.length > 0 && (
          <div className="mt-auto border-t border-current/20 pt-2">
            <p className="mb-0.5 text-[10.5px] font-semibold tracking-wider uppercase">Pantau</p>
            <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-fg-dim">
              {brief.watch.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        )}
        <p className="text-[10px] text-fg-faint">Dihitung otomatis dari data transaksi; bukan nasihat investasi.</p>
      </aside>
    </div>
  );
}

/* ---------------------------------------------------------------------- panel kesimpulan */

function AiPanel({ g, pick }: { g: FlowGraph; pick: (id: string) => void }) {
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

function TxPanel({ g, sel, nodeById, txs, totals, clear }: { g: FlowGraph; sel: Sel; nodeById: Map<string, FlowNode>; txs: FlowTx[]; totals: { count: number; usd: number }; clear: () => void }) {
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
                    <a href={`${g.explorer}/${g.explorer.includes("tronscan") ? "transaction" : "tx"}/${t.hash}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-wallet hover:underline" title={t.hash}>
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
