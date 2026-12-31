import { createHash } from "node:crypto";
import { IDX_STOCKS } from "@/data/idx";
import { batchPrompt, isRoutine, needsAi, NEWS_AI_SYSTEM, parseBatch, routineAnalysis } from "@/lib/stocks/newsAi";
import type { NewsAi, NewsItem } from "@/lib/stocks/newsParse";
import { rGet, rIncrBy, rIncrWindow, rMget, rSet, rSetEx } from "../redis";
import { aiConfig, aiEnabled, wibDate } from "./config";
import { callLlm } from "./llm";

const KNOWN = new Set(IDX_STOCKS.map(([c]) => c));
const id = (link: string) => createHash("sha256").update(link).digest("hex").slice(0, 16);
const aiKey = (link: string) => `aqta:news:ai:v1:${id(link)}`;
const failKey = (link: string) => `aqta:news:aifail:v1:${id(link)}`;
const TTL = 14 * 86_400;
const MAX_FAILS = 2;
let running = false;

/** Analisis tersimpan untuk daftar berita + status. Pengumuman rutin dianalisis dengan aturan (tanpa AI). */
export async function getAnalyses(items: NewsItem[]) {
  const [vals, fails] = await Promise.all([rMget(items.map((i) => aiKey(i.link))).catch(() => items.map(() => null)), rMget(items.map((i) => failKey(i.link))).catch(() => items.map(() => null))]);
  const ai: Record<string, NewsAi> = {};
  let pending = 0;
  let failed = 0;
  items.forEach((i, k) => {
    if (isRoutine(i)) { ai[i.link] = routineAnalysis(i); return; }
    const v = vals[k];
    if (v) {
      try { ai[i.link] = JSON.parse(v) as NewsAi; return; } catch {}
    }
    if (!needsAi(i)) return;
    if (Number(fails[k] ?? 0) >= MAX_FAILS) failed++;
    else pending++;
  });
  const enabled = aiEnabled();
  const error = enabled ? ((await rGet("aqta:news:ai:lasterr").catch(() => null)) ?? undefined) : undefined;
  return { ai, status: { enabled, analyzed: Object.keys(ai).length, pending: enabled ? pending : 0, failed, total: items.length, error } };
}

/**
 * Analisis item yang belum punya hasil, per batch (satu panggilan LLM untuk beberapa item) agar hemat kuota.
 * Dipakai oleh cron dan secara lazy saat halaman berita dibuka. Menghormati anggaran harian dan batas panggilan global.
 */
export async function ensureAnalyses(items: NewsItem[], o: { maxBatches?: number; perBatch?: number; force?: boolean } = {}) {
  const res = { batches: 0, analyzed: 0, skipped: "" };
  if (!aiEnabled()) return { ...res, skipped: "ai nonaktif" };
  if (running) return { ...res, skipped: "sedang berjalan" };
  if (!o.force && (await rIncrWindow("aqta:news:ai:lock", 25).catch(() => 2)) > 1) return { ...res, skipped: "kunci aktif" };
  running = true;
  try {
    const c = aiConfig();
    const per = o.perBatch ?? Number(process.env.NEWS_AI_BATCH || 6);
    const [vals, fails] = await Promise.all([rMget(items.map((i) => aiKey(i.link))), rMget(items.map((i) => failKey(i.link)))]);
    const pending = items.filter((i, k) => needsAi(i) && !vals[k] && Number(fails[k] ?? 0) < MAX_FAILS);
    for (let b = 0; b < (o.maxBatches ?? 2) && pending.length; b++) {
      const day = wibDate();
      if (Number((await rGet(`aqta:ai:cost:${day}`)) ?? 0) / 1e6 >= c.dailyBudgetUsd) return { ...res, skipped: "anggaran harian habis" };
      if (c.globalDaily > 0 && Number((await rGet(`aqta:ai:gcalls:${day}`)) ?? 0) >= c.globalDaily) return { ...res, skipped: "kuota panggilan harian habis" };
      const batch = pending.splice(0, per);
      let cost = 0;
      try {
        let got = new Map<string, NewsAi>();
        let model = c.model;
        for (let attempt = 0; attempt < 2 && got.size === 0; attempt++) {
          const r = await callLlm({ system: NEWS_AI_SYSTEM, user: attempt ? `${batchPrompt(batch)}\n\nJawaban sebelumnya bukan array JSON yang valid. Kembalikan HANYA array JSON.` : batchPrompt(batch), maxTokens: Math.max(c.maxOut, 450 * batch.length) });
          cost += r.costUsd;
          model = r.model;
          got = parseBatch(r.text, batch, KNOWN, model);
        }
        await Promise.all([
          rIncrBy(`aqta:ai:cost:${day}`, Math.round(cost * 1e6), 3 * 86_400),
          rIncrBy(`aqta:ai:calls:${day}:news`, 1, 3 * 86_400),
          rIncrBy(`aqta:ai:gcalls:${day}`, 1, 3 * 86_400),
        ]).catch(() => undefined);
        res.batches++;
        for (let k = 0; k < batch.length; k++) {
          const a = got.get(`a${k + 1}`);
          if (a) { await rSetEx(aiKey(batch[k].link), JSON.stringify(a), TTL); res.analyzed++; }
          else await rIncrBy(failKey(batch[k].link), 1, 86_400);
        }
        await rSet("aqta:news:ai:lasterr", "").catch(() => undefined);
      } catch (e) {
        await rIncrBy(`aqta:ai:cost:${day}`, Math.round(cost * 1e6), 3 * 86_400).catch(() => 0);
        await rSetEx("aqta:news:ai:lasterr", `AI gagal: ${e instanceof Error ? e.message.slice(0, 300) : "tidak diketahui"}`, 3600).catch(() => undefined);
        return { ...res, skipped: "error llm" };
      }
    }
    return res;
  } finally {
    running = false;
  }
}
