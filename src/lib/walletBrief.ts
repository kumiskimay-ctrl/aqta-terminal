import type { EntityKind, FlowGraph, FlowNode } from "./onchainFlow";

/**
 * Ringkasan otomatis satu wallet radar dan jejak dananya dari hulu (asal) ke hilir (tujuan akhir).
 * Murni dan deterministik: hanya membaca graf aliran yang sudah ada, tidak menambah data.
 */

export type BriefTone = "up" | "down" | "warn" | "neutral";
export interface BriefIn {
  active: boolean;
  balanceUsd: number | null;
  analysis: { risk: "Low" | "Medium" | "High"; totalIn: number; totalOut: number; net: number; cexShare: number; dexShare: number; bridgeShare: number; pattern: string; truncated: boolean };
  graph: FlowGraph | null;
}
export interface Brief {
  verdict: string;
  tone: BriefTone;
  headline: string;
  bullets: string[];
  /** hal yang perlu dipantau berikutnya */
  watch: string[];
}

const KIND_ID: Record<EntityKind, string> = { cex: "bursa", dex: "DEX", bridge: "bridge", mm: "market maker", fund: "dana/institusi", issuer: "penerbit stablecoin", whale: "whale", burn: "alamat burn", contract: "kontrak", wallet: "wallet pribadi", others: "alamat lain" };
const pct = (x: number) => `${Math.round(x * 100)}%`;
const money = (n: number) => (n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(0)}K` : `$${n.toFixed(0)}`);
const nm = (n: Pick<FlowNode, "label" | "address">) => n.label ?? (n.address ? `${n.address.slice(0, 6)}…${n.address.slice(-4)}` : "alamat tak dikenal");

export function buildBrief(w: BriefIn): Brief {
  const a = w.analysis;
  if (!w.active || !w.graph) {
    return {
      verdict: "Diam",
      tone: "neutral",
      headline: "Tidak ada pergerakan ≥$10K dalam 24 jam terakhir.",
      bullets: [w.balanceUsd != null ? `Saldo terdeteksi ≈ ${money(w.balanceUsd)} dan tidak berpindah.` : "Saldo tidak berpindah.", "Dana diam bisa berarti simpanan jangka panjang; belum ada sinyal jual maupun beli."],
      watch: ["Pantau bila muncul transfer keluar besar ke bursa."],
    };
  }
  const g = w.graph;
  const bullets: string[] = [];
  const watch: string[] = [];
  const outBase = Math.max(a.totalOut, 1);
  const flowSize = Math.max(a.totalIn, a.totalOut);
  let verdict = "Berpindah";
  let tone: BriefTone = "neutral";

  // Arah utama
  if (a.cexShare >= 0.5 && a.totalOut > 0) {
    verdict = "Potensi jual";
    tone = "down";
    bullets.push(`${pct(a.cexShare)} dana keluar (${money(a.totalOut * a.cexShare)}) berakhir di bursa. Pola ini lazim sebelum penjualan, tetapi bisa juga pemindahan antarakun.`);
    watch.push("Bila dana bursa itu disusul transaksi jual atau transfer lanjut, tekanan jual meningkat.");
  } else if (a.net > flowSize * 0.3 && a.totalIn > a.totalOut) {
    verdict = "Akumulasi";
    tone = "up";
    bullets.push(`Dana masuk ${money(a.totalIn)} jauh melebihi yang keluar ${money(a.totalOut)} (net +${money(a.net)}). Wallet menambah kepemilikan.`);
  } else if (a.net < -flowSize * 0.3) {
    verdict = "Distribusi";
    tone = "warn";
    bullets.push(`Dana keluar ${money(a.totalOut)} melebihi masuk ${money(a.totalIn)} (net −${money(Math.abs(a.net))}). Wallet mengurangi kepemilikan.`);
  } else {
    bullets.push(`Dana masuk ${money(a.totalIn)} dan keluar ${money(a.totalOut)}: relatif seimbang, wallet sedang memindahkan dana, bukan jelas menambah atau mengurangi.`);
  }

  // Tujuan utama
  const dest = g.destinations[0];
  if (dest) bullets.push(`Tujuan terbesar: ${nm(dest)} (${KIND_ID[dest.kind]}) ${pct(dest.pct)} dari dana keluar${dest.branches > 1 ? `, lewat ${dest.branches} jalur` : ""}.`);
  if (a.dexShare >= 0.2) bullets.push(`${pct(a.dexShare)} dana masuk ke DEX/kontrak (swap atau likuiditas), jadi dana ditukar atau diputar, belum tentu dijual ke fiat.`);
  if (a.bridgeShare >= 0.1) {
    bullets.push(`${pct(a.bridgeShare)} dana menyeberang lewat bridge ke chain lain; pantau di chain tujuan.`);
    watch.push("Lanjutkan pelacakan di chain tujuan bridge.");
    if (tone === "neutral") verdict = "Pindah chain";
  }

  // Hulu: dari mana dana datang
  const srcEdges = g.edges.filter((e) => e.target === "r");
  const srcTotal = srcEdges.reduce((s, e) => s + e.usd, 0);
  if (srcTotal > 0) {
    const bySrc = srcEdges.map((e) => ({ e, n: g.nodes.find((x) => x.id === e.source)! })).filter((x) => x.n).sort((x, y) => y.e.usd - x.e.usd);
    const top = bySrc[0];
    const cexIn = bySrc.filter((x) => x.n.kind === "cex").reduce((s, x) => s + x.e.usd, 0) / srcTotal;
    bullets.push(`Hulu: ${pct(top.e.usd / srcTotal)} dana masuk berasal dari ${nm(top.n)} (${KIND_ID[top.n.kind]}); total ${bySrc.length} sumber.`);
    if (cexIn >= 0.5 && verdict !== "Potensi jual") bullets.push("Sebagian besar dana masuk berasal dari penarikan bursa, indikasi pengumpulan ke wallet pribadi.");
  }

  // Pola
  for (const p of g.patterns.slice(0, 2)) bullets.push(`${p.label}: ${p.detail}`);
  if (g.summary.loopCount > 0) watch.push("Ada dana yang berputar kembali ke wallet; kemungkinan pengaburan jejak atau penggelembungan volume.");
  if (g.risk.level !== "Low") for (const r of g.risk.reasons.slice(0, 2)) bullets.push(`Risiko: ${r}`);
  if (a.truncated) watch.push("Wallet sangat aktif, riwayat dipangkas; angka bisa lebih kecil dari aslinya.");
  const hops = Math.max(0, ...g.nodes.map((n) => n.level)) - 1;
  if (hops < 2 && g.destinations.some((d) => d.kind === "wallet")) watch.push("Ada tujuan berupa wallet pribadi yang belum dilacak lebih jauh; buka graf multi-hop untuk kelanjutannya.");
  if (!watch.length) watch.push("Pantau transfer berikutnya dari tujuan teratas.");

  const headline = `${verdict}: ${money(a.totalOut)} keluar, ${money(a.totalIn)} masuk dalam 24 jam${dest ? `, tujuan utama ${nm(dest)}` : ""}.`;
  void outBase;
  return { verdict, tone, headline, bullets, watch };
}

/* ------------------------------------------------------------------ jejak hulu ke hilir */

export interface TrailNode {
  id: string;
  name: string;
  address: string | null;
  kind: EntityKind;
  usd: number;
  /** porsi terhadap dana pada kolom ini */
  pct: number;
  txCount: number;
  lastT: number | null;
  /** nama node induk pada kolom sebelumnya (kolom hilir) */
  from: string | null;
  /** muara: bursa/DEX/bridge/kontrak, tidak diikuti lebih jauh */
  terminal: boolean;
}
export interface TrailStage {
  level: number;
  title: string;
  nodes: TrailNode[];
  /** jumlah node lain yang tidak ditampilkan */
  more: number;
  totalUsd: number;
}

const TERMINAL: EntityKind[] = ["cex", "dex", "bridge", "burn", "contract", "issuer"];
const PER_STAGE = 4;

export function buildTrail(g: FlowGraph | null): TrailStage[] {
  if (!g || g.edges.length === 0) return [];
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const levels = [...new Set(g.nodes.map((n) => n.level))].sort((a, b) => a - b);
  const stages: TrailStage[] = [];
  for (const lv of levels) {
    const ns = g.nodes.filter((n) => n.level === lv);
    const rows: TrailNode[] = ns
      .map((n) => {
        const incoming = g.edges.filter((e) => e.target === n.id);
        const parent = incoming.sort((x, y) => y.usd - x.usd)[0];
        // dana pada node: hulu = yang dikirim ke wallet; wallet = total masuk; hilir = yang diterima dari induknya
        const usd = lv === 0 ? n.outUsd : lv === 1 ? Math.max(n.inUsd, n.outUsd) : n.inUsd;
        return {
          id: n.id,
          name: n.virtual > 0 ? `+${n.virtual} alamat lain` : nm(n),
          address: n.address,
          kind: n.kind,
          usd,
          pct: 0,
          txCount: n.txCount,
          lastT: n.lastT,
          from: parent && lv >= 2 ? (byId.get(parent.source) ? (parent.source === "r" ? "wallet dilacak" : nm(byId.get(parent.source)!)) : null) : null,
          terminal: lv < 2 || n.virtual > 0 ? false : TERMINAL.includes(n.kind) || n.contract,
        };
      })
      .sort((x, y) => y.usd - x.usd);
    const total = rows.reduce((s, r) => s + r.usd, 0);
    for (const r of rows) r.pct = total > 0 ? r.usd / total : 0;
    const shown = lv === 1 ? rows : rows.slice(0, PER_STAGE);
    stages.push({ level: lv, title: lv === 0 ? "Hulu · sumber dana" : lv === 1 ? "Wallet dilacak" : lv === 2 ? "Hop 1 · tujuan langsung" : `Hop ${lv - 1} · lanjutan`, nodes: shown, more: rows.length - shown.length, totalUsd: total });
  }
  return stages;
}
