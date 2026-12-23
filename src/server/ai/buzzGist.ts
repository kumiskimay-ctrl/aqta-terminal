import { createHash } from "node:crypto";
import { rGet, rIncrBy, rIncrWindow, rMget, rSetEx } from "../redis";
import { aiConfig, aiEnabled, wibDate } from "./config";
import { parseGists } from "@/lib/buzzGist";
import { callLlm } from "./llm";

/** "Inti" satu baris per judul berita buzz (Indonesia). Dibuat AI sekali per judul lalu disimpan, jadi biaya tidak berulang. */
const key = (title: string) => `aqta:buzz:gist:v1:${createHash("sha256").update(title.toLowerCase().slice(0, 160)).digest("hex").slice(0, 16)}`;
const TTL = 10 * 86_400;
const MAX_NEW = 24;

const SYSTEM = `Anda editor berita kripto. Untuk tiap judul, tulis "inti" dalam bahasa Indonesia: satu kalimat padat (maksimal 16 kata) tentang apa isi beritanya dan arah dampak ke pasar bila jelas dari judul.
Aturan: hanya berdasarkan judul, jangan menambah fakta, angka, atau nama yang tidak ada di judul. Jangan mengulang judul kata demi kata. Tanpa tanda kutip dan tanpa emoji.
Balas HANYA array JSON: [{"id":"g1","inti":"..."}].`;

/** Inti yang sudah tersimpan (murah: satu MGET, tanpa LLM) dan daftar judul yang belum punya. */
export async function cachedGists(titles: string[]): Promise<{ gists: Record<string, string>; pending: string[] }> {
  const gists: Record<string, string> = {};
  const pending: string[] = [];
  if (!titles.length) return { gists, pending };
  const vals = await rMget(titles.map(key)).catch(() => titles.map(() => null));
  titles.forEach((t, i) => { if (vals[i]) gists[t] = vals[i] as string; else pending.push(t); });
  return { gists, pending };
}

/** Ringkas judul baru (maks 24 per panggilan, satu panggilan LLM) lalu simpan. Dipanggil di latar belakang setelah respons terkirim. */
export async function generateGists(pending: string[]): Promise<number> {
  if (!pending.length || !aiEnabled()) return 0;
  try {
    // Kunci singkat: satu instans saja yang meringkas pada satu waktu, supaya pembaruan cepat tidak memicu panggilan ganda.
    if ((await rIncrWindow("aqta:buzz:gist:lock", 20).catch(() => 2)) > 1) return 0;
    const c = aiConfig();
    const day = wibDate();
    if (Number((await rGet(`aqta:ai:cost:${day}`)) ?? 0) / 1e6 >= c.dailyBudgetUsd) return 0;
    if (c.globalDaily > 0 && Number((await rGet(`aqta:ai:gcalls:${day}`)) ?? 0) >= c.globalDaily) return 0;
    const batch = pending.slice(0, MAX_NEW);
    const ids = batch.map((_, i) => `g${i + 1}`);
    const r = await callLlm({ system: SYSTEM, user: `JUDUL:\n${JSON.stringify(batch.map((t, i) => ({ id: ids[i], judul: t })))}`, maxTokens: 1400 });
    await Promise.all([
      rIncrBy(`aqta:ai:cost:${day}`, Math.round(r.costUsd * 1e6), 3 * 86_400),
      rIncrBy(`aqta:ai:calls:${day}:buzz`, 1, 3 * 86_400),
      rIncrBy(`aqta:ai:gcalls:${day}`, 1, 3 * 86_400),
    ]).catch(() => undefined);
    const got = parseGists(r.text, ids);
    await Promise.all(batch.map((t, i) => (got.get(ids[i]) ? rSetEx(key(t), got.get(ids[i]) as string, TTL).catch(() => undefined) : undefined)));
    return got.size;
  } catch { return 0; /* AI gagal: berita tetap tampil tanpa inti */ }
}
