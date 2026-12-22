import { IDX_STOCKS } from "@/data/idx";
import { rGet, rMget, rSet } from "./redis";

/** Profil emiten dan anak usaha dari idx.co.id (dikirim browser admin). Dasar Peta Grup / Conglomerate Mapping. */
export type Anak = { n: string; p: number | null; b: string; a: number | null; l: string };
export type Group = { code: string; name: string; industri: string; sub: string; anak: Anak[]; at: number };
export type Link = { code: string; pct: number | null };
export type Edges = { children: Record<string, Link[]>; parents: Record<string, Link[]> };

const KEY = (c: string) => `aqta:group:v1:${c}`;
const EDGES = "aqta:group:edges:v1";
const META = "aqta:group:meta:v1";
export const loadGroupMeta = async () => { const r = await rGet(META); return r ? (JSON.parse(r) as { at: number; companies: number; links: number }) : null; };
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown, max = 120) => (typeof v === "string" ? v.slice(0, max) : "");

/** Samakan penulisan nama badan usaha: tanpa PT/Tbk/Persero, tanda baca, dan huruf besar-kecil. */
export const normName = (s: string) => s.toLowerCase().replace(/\(persero\)|\bpersero\b|\btbk\b|\bpt\b|[.,()]/g, " ").replace(/\s+/g, " ").trim();
const LISTED = new Map(IDX_STOCKS.map(([c, n]) => [normName(n), c]));

export function sanitizeGroups(input: unknown, now = Date.now()): Group[] {
  const list = Array.isArray(input) ? input.slice(0, 200) : [];
  const out: Group[] = [];
  for (const g of list) {
    const r = g as Record<string, unknown>;
    if (typeof r.code !== "string" || !/^[A-Z]{4}$/.test(r.code)) continue;
    const anak = (Array.isArray(r.anak) ? r.anak.slice(0, 150) : []).map((x) => {
      const a = x as Record<string, unknown>;
      return { n: str(a.n), p: num(a.p), b: str(a.b, 80), a: num(a.a), l: str(a.l, 60) };
    }).filter((a) => a.n);
    out.push({ code: r.code, name: str(r.name), industri: str(r.industri, 80), sub: str(r.sub, 80), anak, at: now });
  }
  return out;
}

export const saveGroups = (gs: Group[]) => Promise.all(gs.map((g) => rSet(KEY(g.code), JSON.stringify(g)))).then(() => undefined);

/** Hubungkan induk ke anak usaha yang juga emiten IDX, dengan mencocokkan nama. Dipanggil setelah semua kiriman masuk. */
export async function buildEdges(): Promise<{ companies: number; links: number }> {
  const codes = IDX_STOCKS.map(([c]) => c);
  const children: Edges["children"] = {}, parents: Edges["parents"] = {};
  let companies = 0, links = 0;
  for (let i = 0; i < codes.length; i += 150) {
    const batch = codes.slice(i, i + 150);
    const raws = await rMget(batch.map(KEY));
    raws.forEach((raw, k) => {
      if (!raw) return;
      companies++;
      const g = JSON.parse(raw) as Group, parent = batch[k];
      for (const a of g.anak) {
        const child = LISTED.get(normName(a.n));
        if (!child || child === parent) continue;
        (children[parent] ??= []).push({ code: child, pct: a.p });
        (parents[child] ??= []).push({ code: parent, pct: a.p });
        links++;
      }
    });
  }
  await rSet(EDGES, JSON.stringify({ children, parents } satisfies Edges));
  await rSet(META, JSON.stringify({ at: Date.now(), companies, links }));
  return { companies, links };
}

export async function loadGroup(code: string) {
  const [raw, edgesRaw] = await Promise.all([rGet(KEY(code)), rGet(EDGES)]);
  const e: Edges = edgesRaw ? (JSON.parse(edgesRaw) as Edges) : { children: {}, parents: {} };
  return { group: raw ? (JSON.parse(raw) as Group) : null, listedChildren: e.children[code] ?? [], parents: e.parents[code] ?? [], edgesReady: !!edgesRaw };
}
