/**
 * Struktur kepemilikan dari laporan KSEI "Pemegang Efek di atas 1%" (diunduh dari idx.co.id).
 * Murni dan deterministik: hanya mengolah baris yang ada di berkas. Tidak ada angka yang ditebak.
 */
import { parseDate } from "./flow";
import { parseNumber } from "./promises";
import type { Cell } from "./sheet";

export type InvType = "ID" | "CP" | "MF" | "IB" | "SC" | "IS" | "PF" | "OT";
export const TYPE_LABEL: Record<InvType, string> = { ID: "Perorangan", CP: "Korporasi", MF: "Reksa dana", IB: "Lembaga keuangan", SC: "Perusahaan efek", IS: "Asuransi", PF: "Dana pensiun", OT: "Lainnya" };
/** Tipe yang lazim menjadi pengendali/pemilik strategis (bukan rekening dana atau perantara). */
export const STRATEGIC: InvType[] = ["ID", "CP"];

export interface Holding { c: string; iss: string; inv: string; type: InvType; lf: "L" | "A" | ""; nat: string; dom: string; sl: number; sc: number; tot: number; pct: number }
export interface Snapshot { date: string; rows: Holding[] }

const ALIAS = {
  date: ["date", "tanggal"],
  c: ["sharecode", "kodesaham", "stockcode", "kode"],
  iss: ["issuername", "namaemiten", "namaperusahaan"],
  inv: ["investorname", "namainvestor"],
  type: ["investortype", "investorclassification", "klasifikasiinvestor"],
  lf: ["localforeign", "lokalasing"],
  nat: ["nationality", "kewarganegaraan"],
  dom: ["domicile", "domisili"],
  sl: ["holdingsscripless", "tanpawarkat"],
  sc: ["holdingsscrip", "warkat"],
  tot: ["totalholdingshares", "totalsaham"],
  pct: ["percentage", "persentase"],
} as const;
const norm = (s: Cell) => String(s ?? "").toLowerCase().replace(/[^a-z]/g, "");

const TYPE_WORDS: [RegExp, InvType][] = [
  [/^id$|individual|perorangan/i, "ID"], [/^cp$|corporat|perseroan/i, "CP"], [/^mf$|mutual|reksa/i, "MF"],
  [/^ib$|financial|bank/i, "IB"], [/^sc$|securities|sekuritas/i, "SC"], [/^is$|insurance|asuransi/i, "IS"], [/^pf$|pension|pensiun/i, "PF"],
];
const typeOf = (c: Cell): InvType => TYPE_WORDS.find(([re]) => re.test(String(c ?? "").trim()))?.[1] ?? "OT";
const count = (c: Cell) => {
  if (typeof c === "number") return c;
  const s = String(c ?? "").trim();
  if (!s || s === "-") return 0;
  const n = /^\d{1,3}(,\d{3})+$/.test(s) ? Number(s.replace(/,/g, "")) : parseNumber(s);
  return Number.isFinite(n) ? n : 0;
};
const pctOf = (c: Cell) => (typeof c === "number" ? c : parseNumber(String(c ?? "").replace("%", "").trim()));

export function parseOwnership(table: Cell[][], fileName: string): Snapshot {
  const h = table.slice(0, 15).findIndex((r) => r.some((c) => (ALIAS.c as readonly string[]).includes(norm(c))) && r.some((c) => (ALIAS.inv as readonly string[]).includes(norm(c))));
  if (h < 0) throw new Error("Kolom SHARE_CODE dan INVESTOR_NAME tidak ditemukan. Pakai laporan “pemegang saham di atas 1%” dari KSEI/IDX.");
  const head = table[h].map(norm);
  const at = Object.fromEntries(Object.entries(ALIAS).map(([k, names]) => [k, head.findIndex((x) => (names as readonly string[]).includes(x))])) as Record<keyof typeof ALIAS, number>;
  if (at.pct < 0 || (at.tot < 0 && at.sl < 0)) throw new Error("Kolom PERCENTAGE dan TOTAL_HOLDING_SHARES tidak ditemukan.");
  const rows: Holding[] = [];
  const dates = new Map<string, number>();
  for (const r of table.slice(h + 1)) {
    const c = String(r[at.c] ?? "").trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(c)) continue;
    const sl = at.sl < 0 ? 0 : count(r[at.sl]);
    const sc = at.sc < 0 ? 0 : count(r[at.sc]);
    const tot = at.tot < 0 ? sl + sc : count(r[at.tot]) || sl + sc;
    const pct = pctOf(r[at.pct]);
    const inv = String(r[at.inv] ?? "").replace(/\s+/g, " ").trim();
    if (!inv || tot <= 0 || !Number.isFinite(pct)) continue;
    const lf = String(r[at.lf] ?? "").trim().toUpperCase();
    rows.push({ c, iss: at.iss < 0 ? c : String(r[at.iss] ?? c).trim(), inv, type: typeOf(r[at.type]), lf: lf.startsWith("A") ? "A" : lf.startsWith("L") ? "L" : "", nat: String(r[at.nat] ?? "").trim(), dom: String(r[at.dom] ?? "").trim(), sl, sc, tot, pct });
    const d = at.date < 0 ? null : parseDate(r[at.date]);
    if (d) dates.set(d, (dates.get(d) ?? 0) + 1);
  }
  if (!rows.length) throw new Error("Tidak ada baris pemegang saham di berkas ini.");
  // Excel kadang menyimpan persen sebagai pecahan (0,0136); semua pemegang ≥1% sehingga nilai maksimum ≤1 tidak mungkin persen biasa.
  if (Math.max(...rows.map((r) => r.pct)) <= 1) rows.forEach((r) => { r.pct *= 100; });
  const byFile = fileName.match(/(20\d{2})-?(\d{2})-?(\d{2})/);
  const date = [...dates].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (byFile ? `${byFile[1]}-${byFile[2]}-${byFile[3]}` : null);
  if (!date) throw new Error("Tanggal tidak terbaca. Beri nama berkas seperti kepemilikan_20260227.csv.");
  return { date, rows };
}

/** Nama dinormalkan agar “ALAMTRI RESOURCES INDONESIA TBK PT” dan “PT Alamtri Resources Indonesia Tbk” dianggap sama. Hanya kesamaan persis setelah normalisasi. */
export const normName = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, " ").replace(/\b(PT|TBK|PERSERO|THE)\b/g, " ").replace(/\s+/g, " ").trim();

const TREASURY = /\b(TREASURI|TREASURY|TRESURI)\b/i;

// ───────────── Struktur satu emiten ─────────────
export interface Structure {
  code: string; issuer: string; holders: Holding[];
  disclosed: number; rest: number; top1: number; top3: number; top5: number; hhi: number;
  foreignPct: number; byType: Partial<Record<InvType, number>>;
  /** warkat sebagai % dari saham yang tercatat pada pemegang ≥1% */
  scripOfDisclosed: number; scripPct: number;
  listedEst: number | null;
  treasury: Holding | null;
}

export function structureOf(code: string, list: Holding[]): Structure {
  const holders = [...list].sort((a, b) => b.pct - a.pct);
  const sum = (f: (h: Holding) => number, xs = holders) => xs.reduce((a, h) => a + f(h), 0);
  const disclosed = Math.min(100, sum((h) => h.pct));
  const tot = sum((h) => h.tot);
  const sc = sum((h) => h.sc);
  const byType: Partial<Record<InvType, number>> = {};
  for (const h of holders) byType[h.type] = (byType[h.type] ?? 0) + h.pct;
  const issuer = holders[0]?.iss ?? code;
  const own = normName(issuer);
  const top = holders[0];
  return {
    code, issuer, holders, disclosed, rest: Math.max(0, 100 - disclosed),
    top1: holders[0]?.pct ?? 0, top3: sum((h) => h.pct, holders.slice(0, 3)), top5: sum((h) => h.pct, holders.slice(0, 5)),
    hhi: sum((h) => h.pct * h.pct), foreignPct: sum((h) => (h.lf === "A" ? h.pct : 0)), byType,
    scripOfDisclosed: tot > 0 ? (sc / tot) * 100 : 0, scripPct: sum((h) => (h.tot > 0 ? (h.pct * h.sc) / h.tot : 0)),
    listedEst: top && top.pct > 0 ? Math.round(top.tot / (top.pct / 100)) : null,
    treasury: holders.find((h) => TREASURY.test(h.inv) || normName(h.inv) === own) ?? null,
  };
}

export function groupByCode(rows: Holding[]): Map<string, Holding[]> {
  const m = new Map<string, Holding[]>();
  for (const r of rows) (m.get(r.c) ?? m.set(r.c, []).get(r.c)!).push(r);
  return m;
}
export const allStructures = (snap: Snapshot) => [...groupByCode(snap.rows)].map(([c, l]) => structureOf(c, l));

// ───────────── Investor lintas emiten ─────────────
export interface InvAgg { key: string; name: string; type: InvType; lf: "L" | "A" | ""; n: number; sumPct: number; items: { c: string; pct: number; tot: number }[] }
export function investors(snap: Snapshot): InvAgg[] {
  const m = new Map<string, InvAgg>();
  for (const r of snap.rows) {
    const k = normName(r.inv);
    if (!k) continue;
    const a = m.get(k) ?? m.set(k, { key: k, name: r.inv, type: r.type, lf: r.lf, n: 0, sumPct: 0, items: [] }).get(k)!;
    a.items.push({ c: r.c, pct: r.pct, tot: r.tot });
    a.n = a.items.length;
    a.sumPct += r.pct;
  }
  return [...m.values()].map((a) => ({ ...a, items: a.items.sort((x, y) => y.pct - x.pct) }));
}

// ───────────── Grup pemilik ─────────────
export interface OwnerGroup { id: string; owners: string[]; issuers: string[]; chain: boolean }
/** Emiten digabung bila dimiliki pemilik strategis yang sama dengan porsi ≥ minPct, atau pemiliknya adalah emiten lain. Ini heuristik, bukan struktur grup resmi. */
export function ownerGroups(snap: Snapshot, minPct = 20): OwnerGroup[] {
  const parent = new Map<string, string>();
  const find = (x: string): string => { let r = x; while ((parent.get(r) ?? r) !== r) r = parent.get(r)!; parent.set(x, r); return r; };
  const union = (a: string, b: string) => { if (!parent.has(a)) parent.set(a, a); if (!parent.has(b)) parent.set(b, b); parent.set(find(a), find(b)); };
  const issuerByName = new Map<string, string>();
  for (const r of snap.rows) issuerByName.set(normName(r.iss), r.c);
  const display = new Map<string, string>();
  const chained = new Set<string>();
  for (const r of snap.rows) {
    if (!STRATEGIC.includes(r.type) || r.pct < minPct) continue;
    const k = normName(r.inv);
    display.set(k, r.inv);
    union(`H:${k}`, `I:${r.c}`);
    const parentIssuer = issuerByName.get(k);
    if (parentIssuer && parentIssuer !== r.c) { union(`H:${k}`, `I:${parentIssuer}`); chained.add(k); }
  }
  const comps = new Map<string, { owners: string[]; issuers: string[]; chain: boolean }>();
  for (const k of parent.keys()) {
    const g = comps.get(find(k)) ?? comps.set(find(k), { owners: [], issuers: [], chain: false }).get(find(k))!;
    if (k.startsWith("I:")) g.issuers.push(k.slice(2));
    else { g.owners.push(display.get(k.slice(2)) ?? k.slice(2)); if (chained.has(k.slice(2))) g.chain = true; }
  }
  return [...comps.values()].filter((g) => g.issuers.length >= 2).map((g) => ({ ...g, issuers: g.issuers.sort(), id: g.issuers.slice().sort()[0] })).sort((a, b) => b.issuers.length - a.issuers.length);
}

// ───────────── Jaringan (bubble) ─────────────
export interface GNode { id: string; kind: "issuer" | "holder"; label: string; sub: string; r: number; x: number; y: number; type?: InvType; foreign?: boolean; ring: 0 | 1 | 2; key: string }
export interface GEdge { a: string; b: string; pct: number }
export interface Focus { kind: "issuer" | "holder"; key: string }

const VIEW = 680;
const radius = (pct: number, base: number, cap: number) => Math.min(cap, base + 3.4 * Math.sqrt(Math.max(0, pct)));

/** Jaringan dua lompatan di sekitar satu emiten atau satu pemilik. Dibatasi agar terbaca. */
export function ego(snap: Snapshot, focus: Focus, cap1 = 14, cap2 = 22): { nodes: GNode[]; edges: GEdge[]; hidden: number } {
  const byCode = groupByCode(snap.rows);
  const byHolder = new Map<string, Holding[]>();
  for (const r of snap.rows) (byHolder.get(normName(r.inv)) ?? byHolder.set(normName(r.inv), []).get(normName(r.inv))!).push(r);
  const centerRows = focus.kind === "issuer" ? byCode.get(focus.key) : byHolder.get(focus.key);
  if (!centerRows?.length) return { nodes: [], edges: [], hidden: 0 };
  const cx = VIEW / 2, cy = VIEW / 2;
  const nodes: GNode[] = [];
  const edges: GEdge[] = [];
  const idOf = (h: Holding, side: "issuer" | "holder") => (side === "issuer" ? `I:${h.c}` : `H:${normName(h.inv)}`);
  const first = centerRows[0];
  nodes.push({ id: focus.kind === "issuer" ? `I:${focus.key}` : `H:${focus.key}`, kind: focus.kind, key: focus.key, label: focus.kind === "issuer" ? focus.key : first.inv, sub: focus.kind === "issuer" ? first.iss : TYPE_LABEL[first.type], r: 34, x: cx, y: cy, ring: 0, type: focus.kind === "holder" ? first.type : undefined });
  const near = [...centerRows].sort((a, b) => b.pct - a.pct);
  const ring1 = near.slice(0, cap1);
  const side1: "issuer" | "holder" = focus.kind === "issuer" ? "holder" : "issuer";
  const angle1 = new Map<string, number>();
  ring1.forEach((h, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / ring1.length;
    const id = idOf(h, side1);
    angle1.set(id, a);
    nodes.push({ id, kind: side1, key: side1 === "issuer" ? h.c : normName(h.inv), label: side1 === "issuer" ? h.c : h.inv, sub: side1 === "issuer" ? h.iss : TYPE_LABEL[h.type], r: radius(h.pct, 9, 30), x: cx + 150 * Math.cos(a), y: cy + 150 * Math.sin(a), ring: 1, type: side1 === "holder" ? h.type : undefined, foreign: h.lf === "A" });
    edges.push({ a: nodes[0].id, b: id, pct: h.pct });
  });
  // lompatan kedua: tetangga lain dari tiap node cincin 1
  const cand = new Map<string, { h: Holding; best: number; links: { from: string; pct: number }[] }>();
  for (const h1 of ring1) {
    const rows = side1 === "holder" ? byHolder.get(normName(h1.inv)) ?? [] : byCode.get(h1.c) ?? [];
    const from = idOf(h1, side1);
    for (const h2 of [...rows].sort((a, b) => b.pct - a.pct).slice(0, 4)) {
      const id = idOf(h2, side1 === "holder" ? "issuer" : "holder");
      if (id === nodes[0].id || angle1.has(id)) continue;
      const c = cand.get(id) ?? cand.set(id, { h: h2, best: 0, links: [] }).get(id)!;
      c.best = Math.max(c.best, h2.pct);
      c.links.push({ from, pct: h2.pct });
    }
  }
  const ranked = [...cand].sort((a, b) => b[1].links.length - a[1].links.length || b[1].best - a[1].best);
  const keep = ranked.slice(0, cap2);
  const placed = keep.map(([id, c]) => {
    const sx = c.links.reduce((s, l) => s + Math.cos(angle1.get(l.from)!), 0), sy = c.links.reduce((s, l) => s + Math.sin(angle1.get(l.from)!), 0);
    return { id, c, a: Math.atan2(sy, sx) };
  }).sort((x, y) => x.a - y.a);
  for (let i = 1; i < placed.length; i++) if (placed[i].a - placed[i - 1].a < 0.17) placed[i].a = placed[i - 1].a + 0.17;
  const side2: "issuer" | "holder" = side1 === "holder" ? "issuer" : "holder";
  for (const p of placed) {
    const h = p.c.h;
    nodes.push({ id: p.id, kind: side2, key: side2 === "issuer" ? h.c : normName(h.inv), label: side2 === "issuer" ? h.c : h.inv, sub: side2 === "issuer" ? h.iss : TYPE_LABEL[h.type], r: radius(p.c.best, 6, 20), x: cx + 275 * Math.cos(p.a), y: cy + 275 * Math.sin(p.a), ring: 2, type: side2 === "holder" ? h.type : undefined, foreign: h.lf === "A" });
    for (const l of p.c.links) edges.push({ a: l.from, b: p.id, pct: l.pct });
  }
  return { nodes, edges, hidden: Math.max(0, near.length - ring1.length) + Math.max(0, ranked.length - keep.length) };
}
export const GRAPH_SIZE = VIEW;

// ───────────── Riwayat posisi ─────────────
export interface Hist { dates: string[]; series: { key: string; name: string; type: InvType; pct: (number | null)[]; tot: (number | null)[] }[] }
export function history(snaps: Snapshot[], code: string): Hist {
  const sorted = [...snaps].sort((a, b) => a.date.localeCompare(b.date));
  const m = new Map<string, Hist["series"][number]>();
  sorted.forEach((s, i) => {
    for (const r of s.rows) {
      if (r.c !== code) continue;
      const k = normName(r.inv);
      const e = m.get(k) ?? m.set(k, { key: k, name: r.inv, type: r.type, pct: Array(sorted.length).fill(null), tot: Array(sorted.length).fill(null) }).get(k)!;
      e.pct[i] = r.pct;
      e.tot[i] = r.tot;
    }
  });
  const last = (s: Hist["series"][number]) => [...s.pct].reverse().find((x) => x != null) ?? 0;
  return { dates: sorted.map((s) => s.date), series: [...m.values()].sort((a, b) => last(b) - last(a)) };
}

export type ChangeKind = "BARU" | "KELUAR" | "NAIK" | "TURUN" | "PERSEN";
export interface Change { code: string; inv: string; type: InvType; lf: "L" | "A" | ""; kind: ChangeKind; dTot: number; dPct: number; prevPct: number | null; curPct: number | null }
/** Selisih dua laporan. KELUAR berarti tidak lagi tercatat ≥1%: bisa dijual habis atau turun di bawah 1%. PERSEN berarti lembar tetap tetapi persen berubah (penerbitan atau penghapusan saham). */
export function changes(prev: Snapshot, cur: Snapshot): Change[] {
  const key = (r: Holding) => `${r.c}|${normName(r.inv)}`;
  const p = new Map(prev.rows.map((r) => [key(r), r]));
  const out: Change[] = [];
  for (const r of cur.rows) {
    const o = p.get(key(r));
    p.delete(key(r));
    if (!o) { out.push({ code: r.c, inv: r.inv, type: r.type, lf: r.lf, kind: "BARU", dTot: r.tot, dPct: r.pct, prevPct: null, curPct: r.pct }); continue; }
    const dTot = r.tot - o.tot;
    const dPct = r.pct - o.pct;
    if (dTot !== 0) out.push({ code: r.c, inv: r.inv, type: r.type, lf: r.lf, kind: dTot > 0 ? "NAIK" : "TURUN", dTot, dPct, prevPct: o.pct, curPct: r.pct });
    else if (Math.abs(dPct) >= 0.05) out.push({ code: r.c, inv: r.inv, type: r.type, lf: r.lf, kind: "PERSEN", dTot: 0, dPct, prevPct: o.pct, curPct: r.pct });
  }
  for (const o of p.values()) out.push({ code: o.c, inv: o.inv, type: o.type, lf: o.lf, kind: "KELUAR", dTot: -o.tot, dPct: -o.pct, prevPct: o.pct, curPct: null });
  return out.sort((a, b) => Math.abs(b.dPct) - Math.abs(a.dPct));
}


/**
 * Laporan ≥5% (daftar lama) sering tertukar dengan laporan ≥1%. Bila hampir semua baris ≥5% dan tak ada pemegang di bawah ~4,9%,
 * berkas hampir pasti laporan ≥5%: struktur pemilik, treasuri, dan warkat dari berkas itu akan salah dibaca sebagai data ≥1%.
 */
export function looksLikeFivePercent(s: { rows: { pct: number }[] }, fileName = ""): { yes: boolean; min: number } {
  const ps = s.rows.map((r) => r.pct).filter((x) => Number.isFinite(x) && x > 0);
  const min = ps.length ? Math.min(...ps) : 0;
  const byName = /(?:di\s*atas|>|≥)\s*5\s*%|\b5\s*(?:persen|%)/i.test(fileName) && !/1\s*%/.test(fileName);
  return { yes: ps.length >= 30 && (min >= 4.9 || byName && min >= 3), min };
}
