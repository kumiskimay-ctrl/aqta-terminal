import { loadIdx } from "./idxData";
import { buildPanel, CODE_VERSION, DEFAULT_CONFIG, FACTORS, runFactorLab, type LabResult, type Px } from "@/lib/stocks/factorLab";
import { rGet, rMget, rSadd, rSet, rSetEx, rSmembers } from "./redis";

/**
 * Riset faktor IDX: harga harian 5 tahun (Yahoo, tidak resmi) per saham disimpan di Redis; hasil dan SEMUA eksperimen diarsipkan permanen.
 * Terisi sendiri saat tab dibuka (bertahap, idempoten) tanpa tindakan pengguna.
 */
const UNIVERSE_N = 150;
const K = {
  px: (c: string) => `aqta:px:v1:${c}`,
  fail: "aqta:px:fail:v1",
  result: "aqta:factor:result:v1",
  full: (v: string) => `aqta:exp:full:v1:${v}`,
  hyps: "aqta:exp:hyp:v1",
  run: (h: string, d: string) => `aqta:exp:run:v1:${h}:${d}`,
  runs: (h: string) => `aqta:exp:runs:v1:${h}`,
  lock: "aqta:factor:lock:v1",
};
const PX_TTL = 22 * 3600;
const template = () => process.env.YAHOO_DAILY_URL || "https://query1.finance.yahoo.com/v8/finance/chart/{sym}?range=5y&interval=1d&includePrePost=false&events=div%7Csplit";

export function parseDaily(body: unknown, code: string, sector: string | null): Px {
  const r = (body as { chart?: { result?: { timestamp?: number[]; indicators?: { quote?: Record<string, (number | null)[]>[]; adjclose?: { adjclose?: (number | null)[] }[] } }[] } })?.chart?.result?.[0];
  const ts = r?.timestamp, q = r?.indicators?.quote?.[0];
  if (!ts || !q?.close) throw new Error("format tidak dikenali");
  const ad = r?.indicators?.adjclose?.[0]?.adjclose;
  const out: Px = { code, sector, t: [], c: [], adj: [], vol: [] };
  ts.forEach((t, i) => {
    const c = q.close[i];
    const a = ad ? ad[i] : c;
    if (typeof c !== "number" || !(c > 0) || typeof a !== "number" || !(a > 0)) return;
    out.t.push(t); out.c.push(+c.toFixed(2)); out.adj.push(+a.toFixed(4)); out.vol.push(typeof q.volume?.[i] === "number" ? (q.volume[i] as number) : 0);
  });
  if (out.t.length < 300) throw new Error(`riwayat hanya ${out.t.length} hari`);
  return out;
}

export async function fetchPx(code: string, sector: string | null): Promise<Px> {
  const res = await fetch(template().replace("{sym}", encodeURIComponent(`${code}.JK`)), { headers: { "user-agent": "Mozilla/5.0 (compatible; AQUANT-CORE/1.0)", accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`Yahoo menjawab ${res.status}`);
  return parseDaily(await res.json(), code, sector);
}

export async function universe(): Promise<{ code: string; sector: string | null }[]> {
  const idx = await loadIdx();
  return idx.value.filter((r) => r.mcap != null && r.price != null).sort((a, b) => (b.mcap as number) - (a.mcap as number)).slice(0, UNIVERSE_N).map((r) => ({ code: r.code, sector: r.sector }));
}

export interface Progress { have: number; need: number; failed: number; building: boolean }
export type FactorState = { status: "ready"; result: LabResult; progress: Progress } | { status: "building"; progress: Progress } | { status: "error"; error: string };

export async function loadPanelPx(u: { code: string; sector: string | null }[]): Promise<{ px: Px[]; missing: typeof u }> {
  const raws = await rMget(u.map((x) => K.px(x.code)));
  const px: Px[] = [];
  const missing: typeof u = [];
  raws.forEach((raw, i) => { if (raw) { try { px.push({ ...(JSON.parse(raw) as Px), code: u[i].code, sector: u[i].sector }); return; } catch { /* data rusak: ambil ulang */ } } missing.push(u[i]); });
  return { px, missing };
}

export async function registerAndRun(px: Px[], asOf = Date.now()): Promise<LabResult> {
  const hyps = FACTORS.map((f) => `${f.id}|h${DEFAULT_CONFIG.horizon}|r${DEFAULT_CONFIG.rebalance}`);
  for (const h of hyps) await rSadd(K.hyps, h);
  const trialsTotal = (await rSmembers(K.hyps)).length;
  const res = runFactorLab(buildPanel(px), DEFAULT_CONFIG, { trialsTotal, asOf });
  const day = new Date(res.universe.to * 1000).toISOString().slice(0, 10);
  await rSet(K.full(res.dataVersion), JSON.stringify(res)); // arsip permanen
  for (const f of res.factors) {
    const h = `${f.id}|h${DEFAULT_CONFIG.horizon}|r${DEFAULT_CONFIG.rebalance}`;
    await rSet(K.run(h, day), JSON.stringify({ asOf, codeVersion: CODE_VERSION, dataVersion: res.dataVersion, n: res.universe.n, ic: f.full.mean, icir: f.full.icir, t: f.full.t, oosIc: f.outSample.mean, status: f.status, reasons: f.reasons }));
    await rSadd(K.runs(h), day);
  }
  await rSet(K.result, JSON.stringify(res)); // beku permanen: hitung sekali, ganti versi kunci bila metode berubah
  return res;
}

/** Menyiapkan panel harga (mengambil yang kurang). Tidak menyentuh hasil lab yang sudah dibekukan. */
async function buildPanelPx(o: { deadline: number }): Promise<{ status: "ready"; px: Px[]; progress: Progress } | { status: "building"; progress: Progress } | { status: "error"; error: string }> {
  let u: { code: string; sector: string | null }[];
  try { u = await universe(); } catch (e) { return { status: "error", error: `Daftar emiten gagal dimuat: ${e instanceof Error ? e.message : "gagal"}` }; }
  const failed = new Set(await rSmembers(K.fail));
  let { px, missing } = await loadPanelPx(u);
  const todo = missing.filter((m) => !failed.has(m.code));
  const locked = await rGet(K.lock);
  if (todo.length && !locked) {
    await rSetEx(K.lock, "1", 45);
    let next = 0;
    const worker = async () => {
      while (Date.now() < o.deadline) {
        const m = todo[next++];
        if (!m) return;
        try { await rSetEx(K.px(m.code), JSON.stringify(await fetchPx(m.code, m.sector)), PX_TTL); }
        catch { await rSadd(K.fail, m.code); }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    ({ px, missing } = await loadPanelPx(u));
  }
  const failedNow = new Set(await rSmembers(K.fail));
  const stillTodo = missing.filter((m) => !failedNow.has(m.code));
  const progress: Progress = { have: px.length, need: u.length - [...failedNow].filter((c) => u.some((x) => x.code === c)).length, failed: failedNow.size, building: stillTodo.length > 0 };
  if (stillTodo.length > 0) return { status: "building", progress };
  if (px.length < 40) return { status: "error", error: `Hanya ${px.length} saham yang riwayatnya berhasil diambil (butuh minimal 40).` };
  return { status: "ready", px, progress };
}


export async function loadFactorState(o: { deadline: number }): Promise<FactorState> {
  const cached = await rGet(K.result);
  if (cached) {
    try { return { status: "ready", result: JSON.parse(cached) as LabResult, progress: { have: UNIVERSE_N, need: UNIVERSE_N, failed: 0, building: false } }; } catch { /* hitung ulang */ }
  }
  const r = await buildPanelPx(o);
  if (r.status !== "ready") return r;
  return { status: "ready", result: await registerAndRun(r.px), progress: r.progress };
}

export interface RunPoint { date: string; ic: number; oosIc: number; t: number; status: string }
export async function loadRunHistory(): Promise<Record<string, RunPoint[]>> {
  const out: Record<string, RunPoint[]> = {};
  for (const f of FACTORS) {
    const h = `${f.id}|h${DEFAULT_CONFIG.horizon}|r${DEFAULT_CONFIG.rebalance}`;
    const dates = (await rSmembers(K.runs(h))).sort().slice(-60);
    const raws = await rMget(dates.map((d) => K.run(h, d)));
    out[f.id] = raws.flatMap((r, i) => (r ? [{ date: dates[i], ...(JSON.parse(r) as { ic: number; oosIc: number; t: number; status: string }) }] : []));
  }
  return out;
}
export async function experimentCount(): Promise<number> { return (await rSmembers(K.hyps)).length; }

/** Panel harga dari cache; hanya valid setelah loadFactorState() berstatus ready. */
export async function readyPanel(deadline: number): Promise<{ status: "ready"; px: Px[]; progress: Progress } | { status: "building"; progress: Progress } | { status: "error"; error: string }> {
  // Selalu memastikan harga segar tersedia; hasil lab yang beku tidak menggantikan panel harga.
  return buildPanelPx({ deadline });
}
export const archiveEvents = (dataVersion: string, body: unknown) => rSet(`aqta:exp:events:v1:${dataVersion}`, JSON.stringify(body));
export const EVENT_CACHE = "aqta:event:result:v1";
export const EVENT_TTL = PX_TTL;

/** Komposit multi-faktor walk-forward: hitung sekali per data baru, arsipkan permanen, cache 22 jam. */
export async function loadCompositeState(deadline: number): Promise<{ status: "ready"; result: import("@/lib/stocks/compositeLab").CompResult } | { status: "building"; progress: Progress } | { status: "error"; error: string }> {
  const cached = await rGet("aqta:quant:result:v2");
  if (cached) { try { return { status: "ready", result: JSON.parse(cached) }; } catch { /* hitung ulang */ } }
  const r = await readyPanel(deadline);
  if (r.status !== "ready") return r;
  const { runComposite } = await import("@/lib/stocks/compositeLab");
  await rSadd(K.hyps, "composite|wf|r21");
  const trialsTotal = (await rSmembers(K.hyps)).length;
  const P = buildPanel(r.px);
  const res = runComposite(P, { trialsTotal });
  await rSet(`aqta:exp:comp:v1:${P.codes.length}:${P.dates[P.dates.length - 1]}:${P.dates.length}`, JSON.stringify(res));
  await rSet("aqta:quant:result:v2", JSON.stringify(res)); // beku permanen
  return { status: "ready", result: res };
}
