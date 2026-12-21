import { usd as fmtUsd } from "./format";

/**
 * On-Chain Flow: membangun graf aliran dana multi-hop dari daftar transfer asli.
 * File ini murni (tanpa jaringan) supaya bisa dipakai di server dan diuji terpisah.
 * Kolom graf, kiri ke kanan: 0 = sumber dana, 1 = wallet yang dilacak, 2+ = cabang lanjutan.
 */

export type EntityKind = "cex" | "dex" | "bridge" | "mm" | "fund" | "issuer" | "whale" | "burn" | "contract" | "wallet" | "others";
export interface Entity {
  label: string | null;
  kind: EntityKind;
  contract: boolean;
}

export type TransferKind = "native" | "erc20" | "internal";
export interface Transfer {
  hash: string;
  /** ms epoch */
  t: number;
  /** alamat huruf kecil */
  from: string;
  to: string;
  symbol: string;
  /** "native" atau alamat kontrak token (huruf kecil) */
  token: string;
  amount: number;
  /** nilai USD pada harga sekarang; null bila token tak punya harga */
  usd: number | null;
  kind: TransferKind;
}

export type FlowWindow = "24h" | "7d" | "30d";
export type FlowAsset = "all" | "native" | "erc20";
export interface FlowParams {
  address: string;
  chain: string;
  window: FlowWindow;
  depth: 1 | 2 | 3;
  asset: FlowAsset;
  minUsd: number;
}

const DAY = 86_400_000;
export const WINDOWS: Record<FlowWindow, number> = { "24h": DAY, "7d": 7 * DAY, "30d": 30 * DAY };

const SRC_MAX = 8;
const K_ROOT = 8;
const K_DEEP = 5;
const TX_PER_EDGE = 25;
/** Jumlah node yang boleh diperluas (dicari transaksi keluarnya) pada tiap kolom. Kunci = level node. */
const EXPAND_PER_LEVEL: Record<number, number> = { 2: 6, 3: 5 };
/** Jenis yang dianggap muara: tidak diikuti lebih jauh (bursa, DEX, bridge, kontrak, dst). Hanya "wallet" yang diperluas. */
const EXPANDABLE: EntityKind[] = ["wallet"];

export interface FlowTx {
  hash: string;
  t: number;
  from: string;
  to: string;
  fromLabel: string | null;
  toLabel: string | null;
  symbol: string;
  amount: number;
  usd: number;
  kind: TransferKind;
  /** arah relatif terhadap wallet yang dilacak */
  dir: "IN" | "OUT";
  /** 0 = masuk ke wallet yang dilacak, 1 = hop pertama keluar, dst */
  hop: number;
}

export interface FlowNode {
  id: string;
  address: string | null;
  level: number;
  label: string | null;
  kind: EntityKind;
  contract: boolean;
  /** jumlah alamat yang digabung (node "+N lainnya") */
  virtual: number;
  inUsd: number;
  outUsd: number;
  /** porsi dana wallet yang dilacak yang akhirnya sampai di node ini (USD, dihitung proporsional sepanjang jalur) */
  flow: number;
  txCount: number;
  firstT: number | null;
  lastT: number | null;
  parents: number;
  /** true bila beberapa cabang bermuara di node ini */
  converge: boolean;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  hop: number;
  usd: number;
  count: number;
  /** porsi dari seluruh dana yang keluar dari node asal (untuk edge masuk: porsi dari seluruh dana masuk) */
  pct: number;
  /** porsi dari seluruh dana keluar wallet yang dilacak yang melewati edge ini */
  flowPct: number;
  tokens: { symbol: string; usd: number }[];
  firstT: number;
  lastT: number;
  txs: FlowTx[];
}

export interface Destination {
  nodeId: string;
  address: string | null;
  label: string | null;
  kind: EntityKind;
  usd: number;
  flowUsd: number;
  pct: number;
  branches: number;
  firstT: number | null;
  lastT: number | null;
}

export interface FlowPattern {
  id: "fan-out" | "fan-in" | "peel" | "loop";
  label: string;
  detail: string;
}

export type RiskLevel = "Low" | "Medium" | "High";

export interface FlowGraph {
  params: FlowParams;
  chainName: string;
  explorer: string;
  nativeSymbol: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
  destinations: Destination[];
  summary: {
    totalIn: number;
    totalOut: number;
    net: number;
    topTokens: { symbol: string; usd: number; pct: number }[];
    sources: number;
    recipients: number;
    cexShare: number;
    dexShare: number;
    bridgeShare: number;
    firstT: number | null;
    lastT: number | null;
    loopUsd: number;
    loopCount: number;
  };
  patterns: FlowPattern[];
  primaryPattern: string;
  risk: { level: RiskLevel; reasons: string[] };
  conclusion: string;
  coverage: { unpriced: number; truncated: boolean; partial: boolean; failed: number; expanded: number; notes: string[] };
}

export interface BuildInput {
  params: FlowParams;
  now: number;
  chainName: string;
  explorer: string;
  nativeSymbol: string;
  /** transfer yang masuk ke wallet yang dilacak */
  inflows: Transfer[];
  /** transfer keluar per alamat (kunci = alamat huruf kecil). Alamat yang belum ada di sini masuk daftar `needs`. */
  out: Map<string, Transfer[]>;
  entity: (address: string) => Entity;
  /** batas jumlah wallet yang diperluas per kolom (mode ringan) */
  expandCap?: number;
}

const sum = (xs: { usd: number }[]) => xs.reduce((s, x) => s + x.usd, 0);
const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

function group<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    const cur = m.get(k);
    if (cur) cur.push(x);
    else m.set(k, [x]);
  }
  return m;
}

export function spanText(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 90) return `${min} menit`;
  const h = ms / 3_600_000;
  if (h < 48) return `${Math.round(h)} jam`;
  return `${Math.round(h / 24)} hari`;
}

const pctText = (x: number) => `${Math.round(x * 100)}%`;
const nameOf = (n: { label: string | null; address: string | null }) => n.label ?? (n.address ? shortAddr(n.address) : "alamat tak dikenal");

export function buildFlow(inp: BuildInput): { graph: FlowGraph; needs: string[] } {
  const { params, now } = inp;
  const root = params.address.toLowerCase();
  const since = now - WINDOWS[params.window];
  const depth = params.depth;

  const inScope = (x: Transfer, after: number) => {
    if (x.t < after || x.t > now + 120_000) return false;
    if (x.from === x.to || !(x.amount > 0)) return false;
    if (params.asset === "native" && x.kind === "erc20") return false;
    if (params.asset === "erc20" && x.kind !== "erc20") return false;
    return true;
  };
  const keep = (x: Transfer, after: number) => inScope(x, after) && x.usd != null && x.usd >= params.minUsd;

  // transfer tanpa harga (umumnya token spam) tidak bisa ditimbang, jadi disembunyikan dan dilaporkan
  const rootOutAll = inp.out.get(root) ?? [];
  const unpriced = [...inp.inflows.filter((x) => x.to === root), ...rootOutAll.filter((x) => x.from === root)].filter((x) => inScope(x, since) && x.usd == null).length;

  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const needs = new Set<string>();
  const loops: { usd: number; t: number }[] = [];

  const mkNode = (id: string, address: string | null, level: number, virtual = 0): FlowNode => {
    const e: Entity = address ? inp.entity(address) : { label: null, kind: "others", contract: false };
    return { id, address, level, label: virtual ? `+${virtual} lainnya` : e.label, kind: virtual ? "others" : e.kind, contract: e.contract, virtual, inUsd: 0, outUsd: 0, flow: 0, txCount: 0, firstT: null, lastT: null, parents: 0, converge: false };
  };
  const lbl = (a: string) => inp.entity(a).label;
  const mkEdge = (source: string, target: string, list: Transfer[], hop: number, dir: "IN" | "OUT"): FlowEdge => {
    const usdSum = list.reduce((s, x) => s + (x.usd ?? 0), 0);
    const byTok = new Map<string, number>();
    for (const x of list) byTok.set(x.symbol, (byTok.get(x.symbol) ?? 0) + (x.usd ?? 0));
    const sorted = [...list].sort((a, b) => b.t - a.t);
    const ts = list.map((x) => x.t);
    return {
      id: `${source}>${target}`,
      source,
      target,
      hop,
      usd: usdSum,
      count: list.length,
      pct: 0,
      flowPct: 0,
      tokens: [...byTok.entries()].map(([symbol, u]) => ({ symbol, usd: u })).sort((a, b) => b.usd - a.usd).slice(0, 3),
      firstT: Math.min(...ts),
      lastT: Math.max(...ts),
      txs: sorted.slice(0, TX_PER_EDGE).map((x) => ({ hash: x.hash, t: x.t, from: x.from, to: x.to, fromLabel: lbl(x.from), toLabel: lbl(x.to), symbol: x.symbol, amount: x.amount, usd: x.usd ?? 0, kind: x.kind, dir, hop })),
    };
  };

  nodes.set("r", mkNode("r", root, 1));

  // ---- Level 0: sumber dana (siapa yang mengirim ke wallet yang dilacak)
  const inKept = inp.inflows.filter((x) => x.to === root && keep(x, since));
  const bySrc = [...group(inKept, (x) => x.from)].map(([a, ts]) => ({ a, ts, usd: sum(ts.map((x) => ({ usd: x.usd ?? 0 }))) })).sort((x, y) => y.usd - x.usd);
  const srcAddrs = new Set(bySrc.map((s) => s.a));
  for (const s of bySrc.slice(0, SRC_MAX)) {
    const id = `s:${s.a}`;
    nodes.set(id, mkNode(id, s.a, 0));
    edges.push(mkEdge(id, "r", s.ts, 0, "IN"));
  }
  const srcRest = bySrc.slice(SRC_MAX);
  if (srcRest.length) {
    nodes.set("s:others", mkNode("s:others", null, 0, srcRest.length));
    edges.push(mkEdge("s:others", "r", srcRest.flatMap((s) => s.ts), 0, "IN"));
  }

  // ---- Level 1..: cabang keluar (BFS per kolom)
  const addrNode = new Map<string, string>([[root, "r"]]);
  let frontier: { id: string; addr: string; level: number; t0: number }[] = [{ id: "r", addr: root, level: 1, t0: since }];
  let expanded = 0;
  let roundTripUsd = 0;
  let roundTripCount = 0;

  for (let level = 1; level <= depth; level++) {
    for (const p of frontier) {
      const data = inp.out.get(p.addr);
      if (!data) {
        needs.add(p.addr);
        continue;
      }
      expanded++;
      const rows = data.filter((x) => x.from === p.addr && keep(x, Math.max(since, p.t0)));
      const arr = [...group(rows, (x) => x.to)].map(([to, ts]) => ({ to, ts, usd: ts.reduce((s, x) => s + (x.usd ?? 0), 0) })).sort((a, b) => b.usd - a.usd);
      const K = level === 1 ? K_ROOT : K_DEEP;
      for (const c of arr.slice(0, K)) {
        const existing = addrNode.get(c.to);
        if (existing) {
          const ex = nodes.get(existing)!;
          if (ex.level === level + 1) edges.push(mkEdge(p.id, existing, c.ts, level, "OUT"));
          else if (ex.level <= level && existing !== "r" && (!EXPANDABLE.includes(ex.kind) || ex.contract)) {
            // muara akhir (bursa/DEX/bridge/kontrak) yang sudah dicapai lebih dangkal tapi juga dicapai lewat perantara:
            // pindahkan ke kolom yang lebih dalam supaya semua jalur bertemu di satu titik kumpul, bukan dianggap putar balik
            ex.level = level + 1;
            edges.push(mkEdge(p.id, existing, c.ts, level, "OUT"));
          } else loops.push({ usd: c.usd, t: Math.max(...c.ts.map((x) => x.t)) });
          continue;
        }
        if (level === 1 && srcAddrs.has(c.to)) {
          roundTripUsd += c.usd;
          roundTripCount++;
        }
        const id = `n:${c.to}`;
        nodes.set(id, mkNode(id, c.to, level + 1));
        addrNode.set(c.to, id);
        edges.push(mkEdge(p.id, id, c.ts, level, "OUT"));
      }
      const rest = arr.slice(K);
      if (rest.length) {
        const id = `o:${p.id}`;
        nodes.set(id, mkNode(id, null, level + 1, rest.length));
        edges.push(mkEdge(p.id, id, rest.flatMap((c) => c.ts), level, "OUT"));
      }
    }
    // pilih node kolom berikutnya yang layak diikuti
    const nextLevel = level + 1;
    if (nextLevel > depth) break;
    const rootOutSoFar = sum(edges.filter((e) => e.source === "r"));
    const floor = Math.max(params.minUsd, rootOutSoFar * 0.005, 500);
    const cand = [...nodes.values()]
      .filter((n) => n.level === nextLevel && n.address && !n.virtual && EXPANDABLE.includes(n.kind) && !n.contract)
      .map((n) => {
        const inc = edges.filter((e) => e.target === n.id);
        return { n, usd: sum(inc), t0: Math.min(...inc.map((e) => e.firstT)) };
      })
      .filter((c) => c.usd >= floor)
      .sort((a, b) => b.usd - a.usd)
      .slice(0, Math.min(EXPAND_PER_LEVEL[nextLevel] ?? 4, inp.expandCap ?? Infinity));
    frontier = cand.map((c) => ({ id: c.n.id, addr: c.n.address!, level: nextLevel, t0: c.t0 }));
    if (!frontier.length) break;
  }

  // ---- statistik node & edge
  const outEdges = new Map<string, FlowEdge[]>();
  const inEdges = new Map<string, FlowEdge[]>();
  for (const e of edges) {
    (outEdges.get(e.source) ?? outEdges.set(e.source, []).get(e.source)!).push(e);
    (inEdges.get(e.target) ?? inEdges.set(e.target, []).get(e.target)!).push(e);
  }
  for (const n of nodes.values()) {
    const ins = inEdges.get(n.id) ?? [];
    const outs = outEdges.get(n.id) ?? [];
    n.inUsd = sum(ins);
    n.outUsd = sum(outs);
    const all = [...ins, ...outs];
    n.txCount = all.reduce((s, e) => s + e.count, 0);
    n.firstT = all.length ? Math.min(...all.map((e) => e.firstT)) : null;
    n.lastT = all.length ? Math.max(...all.map((e) => e.lastT)) : null;
    n.parents = new Set(ins.map((e) => e.source)).size;
    n.converge = n.level >= 2 && !n.virtual && n.parents >= 2;
  }
  const rootNode = nodes.get("r")!;
  const totalIn = rootNode.inUsd;
  const totalOut = rootNode.outUsd;

  // porsi per edge, lalu aliran efektif (dana dibagi proporsional sepanjang jalur)
  for (const e of edges) {
    const base = e.target === "r" ? totalIn : nodes.get(e.source)!.outUsd;
    e.pct = base > 0 ? e.usd / base : 0;
  }
  rootNode.flow = totalOut;
  const byLevel = [...edges].filter((e) => e.target !== "r").sort((a, b) => nodes.get(a.source)!.level - nodes.get(b.source)!.level);
  for (const e of byLevel) {
    const src = nodes.get(e.source)!;
    const share = src.outUsd > 0 ? src.flow * (e.usd / src.outUsd) : 0;
    e.flowPct = totalOut > 0 ? share / totalOut : 0;
    nodes.get(e.target)!.flow += share;
  }

  // ---- muara (leaf) dan titik kumpul
  const leaves = [...nodes.values()].filter((n) => n.level >= 2 && !(outEdges.get(n.id)?.length));
  // "cabang" = anak langsung wallet yang dilacak (hop 1) yang dilewati jalur menuju muara; jalur langsung dihitung 1 cabang
  const ancestors2 = (id: string): Set<string> => {
    const found = new Set<string>();
    const seen = new Set<string>();
    const walk = (x: string) => {
      if (seen.has(x)) return;
      seen.add(x);
      for (const e of inEdges.get(x) ?? []) {
        if (e.source === "r") found.add(x);
        else walk(e.source);
      }
    };
    walk(id);
    return found;
  };
  const destinations: Destination[] = leaves
    .filter((n) => !n.virtual && n.flow > 0)
    .sort((a, b) => b.flow - a.flow)
    .slice(0, 5)
    .map((n) => ({
      nodeId: n.id,
      address: n.address,
      label: n.label,
      kind: n.kind,
      usd: n.inUsd,
      flowUsd: n.flow,
      pct: totalOut > 0 ? n.flow / totalOut : 0,
      branches: ancestors2(n.id).size,
      firstT: n.firstT,
      lastT: n.lastT,
    }));
  const leafShare = (kinds: EntityKind[]) => (totalOut > 0 ? leaves.filter((n) => kinds.includes(n.kind)).reduce((s, n) => s + n.flow, 0) / totalOut : 0);
  const cexShare = leafShare(["cex"]);
  const dexShare = leafShare(["dex"]);
  const bridgeShare = leafShare(["bridge"]);

  // ---- ringkasan token di sekitar wallet yang dilacak
  const tokenTotals = new Map<string, number>();
  for (const e of edges.filter((x) => x.source === "r" || x.target === "r")) for (const t of e.tokens) tokenTotals.set(t.symbol, (tokenTotals.get(t.symbol) ?? 0) + t.usd);
  const tokenSum = [...tokenTotals.values()].reduce((s, x) => s + x, 0);
  const topTokens = [...tokenTotals.entries()].map(([symbol, u]) => ({ symbol, usd: u, pct: tokenSum > 0 ? u / tokenSum : 0 })).sort((a, b) => b.usd - a.usd).slice(0, 4);

  const allT = edges.flatMap((e) => [e.firstT, e.lastT]);
  const firstT = allT.length ? Math.min(...allT) : null;
  const lastT = allT.length ? Math.max(...allT) : null;
  const loopUsd = loops.reduce((s, l) => s + l.usd, 0) + roundTripUsd;
  const loopCount = loops.length + roundTripCount;

  // ---- deteksi pola
  const patterns: FlowPattern[] = [];
  const rootOuts = outEdges.get("r") ?? [];
  const realRecipients = rootOuts.filter((e) => !nodes.get(e.target)!.virtual).length + (nodes.get("o:r")?.virtual ?? 0);
  const topOutShare = rootOuts.length ? Math.max(...rootOuts.map((e) => e.pct)) : 0;
  const srcCount = bySrc.length;

  if (loopCount > 0 && loopUsd >= 0.1 * Math.min(totalIn || Infinity, totalOut || Infinity)) {
    patterns.push({ id: "loop", label: "Wash/Loop", detail: `${loopCount} jalur dana kembali ke wallet yang sama atau ke pengirim awal (${fmtUsd(loopUsd)}). Pola putar-balik seperti ini kerap dipakai untuk mengaburkan jejak atau menggelembungkan volume.` });
  }
  // peel chain: tiap hop meneruskan sebagian besar dana dan menyisihkan potongan kecil
  let peel = 0;
  {
    let cur = "r";
    const seen = new Set<string>([cur]);
    for (;;) {
      const outs = outEdges.get(cur) ?? [];
      if (outs.length < 2) break;
      const top = [...outs].sort((x, y) => y.usd - x.usd)[0];
      if (top.pct < 0.7) break;
      peel++;
      if (seen.has(top.target)) break;
      seen.add(top.target);
      cur = top.target;
    }
  }
  if (peel >= 2) patterns.push({ id: "peel", label: "Peel Chain", detail: `${peel} hop berturut-turut: tiap wallet meneruskan ≥70% dana ke wallet berikutnya dan menyisihkan potongan kecil ke alamat lain (cicil bertahap).` });
  const topConverge = [...nodes.values()].filter((n) => n.converge).sort((a, b) => b.flow - a.flow)[0];
  if ((srcCount >= 4 && topOutShare >= 0.6) || (topConverge && topConverge.parents >= 3)) {
    patterns.push({
      id: "fan-in",
      label: "Fan-in (mengumpul)",
      detail: topConverge && topConverge.parents >= 3 ? `${topConverge.parents} cabang bermuara di ${nameOf(topConverge)}.` : `${srcCount} sumber berbeda masuk, lalu dana keluar terkonsentrasi (${pctText(topOutShare)} ke satu tujuan).`,
    });
  }
  if (realRecipients >= 4 && topOutShare < 0.6) patterns.push({ id: "fan-out", label: "Fan-out (menyebar)", detail: `Dana keluar menyebar ke ${realRecipients} alamat; tujuan terbesar hanya ${pctText(topOutShare)}.` });
  const primaryPattern = patterns[0]?.label ?? (totalOut > 0 || totalIn > 0 ? "Tidak ada pola dominan" : "Belum ada aliran");

  // ---- skor risiko (heuristik transparan, bukan prediksi harga)
  let score = 0;
  const reasons: string[] = [];
  const cexLeaf = leaves.filter((n) => n.kind === "cex").sort((a, b) => b.flow - a.flow)[0];
  if (cexShare >= 0.6) {
    score += 3;
    reasons.push(`${pctText(cexShare)} dana berakhir di bursa${cexLeaf ? ` (${nameOf(cexLeaf)})` : ""}`);
  } else if (cexShare >= 0.3) {
    score += 2;
    reasons.push(`${pctText(cexShare)} dana berakhir di bursa`);
  } else if (cexShare >= 0.1) {
    score += 1;
    reasons.push(`${pctText(cexShare)} dana berakhir di bursa`);
  }
  if (patterns.some((p) => p.id === "peel")) {
    score += 1;
    reasons.push("pola peel chain (cicil bertahap)");
  }
  if (patterns.some((p) => p.id === "loop")) {
    score += 2;
    reasons.push("dana berputar kembali (loop)");
  }
  if (patterns.some((p) => p.id === "fan-out") && cexShare < 0.1) {
    score += 1;
    reasons.push("penyebaran ke banyak alamat tanpa ke bursa");
  }
  if (topConverge && topConverge.kind === "wallet" && totalOut > 0 && topConverge.flow / totalOut >= 0.5) {
    score += 1;
    reasons.push("dana mengumpul di wallet tak berlabel");
  }
  if (Math.max(totalIn, totalOut) >= 1_000_000) {
    score += 1;
    reasons.push(`nilai aliran besar (${fmtUsd(Math.max(totalIn, totalOut))})`);
  }
  const level: RiskLevel = score >= 4 ? "High" : score >= 2 ? "Medium" : "Low";
  if (!reasons.length) reasons.push("Tidak ada sinyal risiko menonjol pada data yang tersedia.");

  // ---- kesimpulan satu kalimat
  const topDest = destinations[0];
  const spanOf = (n: Destination | undefined) => (n && n.firstT != null && n.lastT != null ? spanText(Math.max(n.lastT - n.firstT, 60_000)) : lastT != null && firstT != null ? spanText(Math.max(lastT - firstT, 60_000)) : "periode ini");
  let conclusion: string;
  if (!edges.length) {
    conclusion = "Tidak ada aliran dana yang memenuhi filter pada periode ini. Coba periode lebih panjang, nominal minimum lebih kecil, atau jenis aset \"Semua\".";
  } else if (totalOut === 0) {
    conclusion = `Wallet ini hanya menerima ${fmtUsd(totalIn)} dari ${srcCount} sumber dan belum mengeluarkan dana pada periode ini. Indikasi dana ditahan atau diakumulasi.`;
  } else if (cexShare >= 0.5 && cexLeaf) {
    const br = ancestors2(cexLeaf.id).size;
    conclusion =
      br >= 2
        ? `${pctText(cexShare)} dana dari ${br} cabang wallet berkumpul di ${nameOf(cexLeaf)} dalam rentang ${spanOf(destinations.find((d) => d.nodeId === cexLeaf.id))}. Indikasi ${cexShare >= 0.6 ? "kuat" : "cukup"} potensi tekanan jual.`
        : `${pctText(cexShare)} dana keluar langsung ke ${nameOf(cexLeaf)} dalam rentang ${spanOf(destinations.find((d) => d.nodeId === cexLeaf.id))}. Indikasi setoran ke bursa (potensi jual).`;
  } else if (bridgeShare >= 0.5) {
    conclusion = `${pctText(bridgeShare)} dana dipindahkan lewat bridge. Dana kemungkinan pindah chain; lacak alamat tujuan di chain lain untuk melihat kelanjutannya.`;
  } else if (dexShare >= 0.5) {
    conclusion = `${pctText(dexShare)} dana dialirkan ke DEX/swap. Indikasi dana dikonversi ke aset lain, bukan ditarik ke bursa.`;
  } else if (topDest && topDest.pct >= 0.5 && topDest.branches >= 3) {
    conclusion = `${pctText(topDest.pct)} dana dari ${topDest.branches} cabang wallet berkumpul di ${nameOf(topDest)} dalam rentang ${spanOf(topDest)}. Indikasi konsolidasi ke satu alamat${topDest.label ? "" : " tak berlabel (cek apakah itu wallet milik orang yang sama)"}.`;
  } else if (patterns.some((p) => p.id === "loop")) {
    conclusion = `${fmtUsd(loopUsd)} dana berputar kembali ke wallet ini atau ke pengirim awalnya (${loopCount} jalur). Indikasi wash/loop untuk mengaburkan jejak atau menggelembungkan volume.`;
  } else if (peel >= 2) {
    conclusion = `Dana dipindah bertahap lewat ${peel} hop berturut-turut (peel chain)${topDest ? `; ${pctText(topDest.pct)} berakhir di ${nameOf(topDest)}` : ""}. Indikasi upaya memecah dan mengaburkan jejak, atau penjualan dicicil.`;
  } else if (patterns.some((p) => p.id === "fan-out") && cexShare < 0.1) {
    conclusion = `Dana menyebar ke ${realRecipients} wallet tanpa masuk ke bursa (terbesar ${pctText(topOutShare)}). Indikasi akumulasi/distribusi tersembunyi.`;
  } else if (totalIn > 0 && totalOut / totalIn < 0.2) {
    conclusion = `Wallet menerima ${fmtUsd(totalIn)} tetapi hanya mengeluarkan ${fmtUsd(totalOut)} (${pctText(totalOut / totalIn)}). Indikasi akumulasi.`;
  } else if (topDest) {
    conclusion = `Aliran dana tersebar tanpa titik kumpul dominan. Muara terbesar: ${nameOf(topDest)} (${pctText(topDest.pct)} dari dana keluar).`;
  } else {
    conclusion = `Dana keluar ${fmtUsd(totalOut)} ke ${realRecipients} alamat; belum ada muara yang jelas pada kedalaman ${depth} hop.`;
  }

  const notes: string[] = [];
  if (depth === 1) notes.push("Pola peel chain butuh Depth ≥ 2 hop.");
  if (unpriced > 0) notes.push(`${unpriced} transfer token tanpa harga disembunyikan (umumnya token spam).`);
  notes.push("Nilai USD memakai harga saat ini, bukan harga saat transaksi.");

  const graph: FlowGraph = {
    params,
    chainName: inp.chainName,
    explorer: inp.explorer,
    nativeSymbol: inp.nativeSymbol,
    nodes: [...nodes.values()],
    edges,
    destinations,
    summary: {
      totalIn,
      totalOut,
      net: totalIn - totalOut,
      topTokens,
      sources: srcCount,
      recipients: realRecipients,
      cexShare,
      dexShare,
      bridgeShare,
      firstT,
      lastT,
      loopUsd,
      loopCount,
    },
    patterns,
    primaryPattern,
    risk: { level, reasons },
    conclusion,
    coverage: { unpriced, truncated: false, partial: false, failed: 0, expanded, notes },
  };
  return { graph, needs: [...needs] };
}

export { shortAddr };
