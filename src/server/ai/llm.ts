import { headers } from "next/headers";
import { aiConfig, aiFallback } from "./config";

export interface LlmResult {
  text: string;
  inTok: number;
  outTok: number;
  costUsd: number;
  model: string;
}

/** Panggilan LLM lewat fetch (tanpa SDK): Anthropic Messages API atau Chat Completions berformat OpenAI. Biaya dihitung dari token yang dilaporkan API. */
export async function callLlm(o: { system: string; user: string; maxTokens?: number }): Promise<LlmResult> {
  const c = aiConfig();
  const max = o.maxTokens ?? c.maxOut;
  const anthropic = c.provider === "anthropic";
  // Di Vercel, token OIDC dikirim lewat header permintaan dan berganti berkala, jadi dibaca setiap kali.
  const key = c.provider === "gateway" ? ((await headers()).get("x-vercel-oidc-token") ?? process.env.VERCEL_OIDC_TOKEN ?? "") : c.key;
  const t0 = Date.now();
  /** Model cadangan opsional (AI_MODEL_FALLBACK, dipisah koma) dicoba bila model utama terus sibuk. */
  const fallbacks = (process.env.AI_MODEL_FALLBACK ?? "").split(",").map((x) => x.trim()).filter((x) => x && x !== c.model);
  type Step = { model: string; base: string; key: string; openai: boolean };
  const main = (model: string): Step => ({ model, base: c.base, key, openai: !anthropic });
  const plan: Step[] = [main(c.model), main(c.model), ...fallbacks.map(main)];
  // Penyedia cadangan gratis (mis. Groq/OpenRouter): terakhir dicoba, supaya AI tetap jalan saat kuota utama habis.
  const alt = aiFallback();
  if (alt) plan.push({ model: alt.model, base: alt.base, key: alt.key, openai: true });
  const transient = (st: number) => st === 429 || st === 500 || st === 502 || st === 503 || st === 504;
  let res: Response | null = null;
  let usedModel = c.model;
  let usedAnthropic = false;
  let usedAlt = false;
  let lastErr: Error | null = null;
  for (let i = 0; i < plan.length; i++) {
    const { model, base, key: stepKey, openai } = plan[i];
    const useAnthropic = anthropic && openai === false;
    // Dua kali percobaan pada model utama dengan jeda singkat (lonjakan 503 biasanya sebentar), lalu cadangan.
    if (i > 0) {
      if (Date.now() - t0 > 35_000) break;
      await new Promise((r) => setTimeout(r, i === 1 ? 2500 : 500));
    }
    try {
      const r = await fetch(useAnthropic ? `${base}/v1/messages` : `${base}/chat/completions`, {
        method: "POST",
        headers: useAnthropic ? { "x-api-key": stepKey, "anthropic-version": "2023-06-01", "content-type": "application/json" } : { authorization: `Bearer ${stepKey}`, "content-type": "application/json" },
        body: JSON.stringify(useAnthropic ? { model, max_tokens: max, system: o.system, messages: [{ role: "user", content: o.user }] } : { model, max_tokens: max, temperature: 0.2, messages: [{ role: "system", content: o.system }, { role: "user", content: o.user }] }),
        cache: "no-store",
        signal: AbortSignal.timeout(i === 0 ? 30_000 : 20_000),
      });
      if (r.ok) { res = r; usedModel = model; usedAnthropic = useAnthropic; usedAlt = !!alt && i === plan.length - 1 && base === alt.base && model === alt.model; break; }
      const detail = (await r.text().catch(() => "")).slice(0, 600);
      if (c.provider === "gateway" && r.status === 403 && /credit card/i.test(detail)) throw new Error("Vercel AI Gateway meminta kartu kredit didaftarkan dulu (dashboard Vercel > AI Gateway).");
      lastErr = new Error(`LLM menjawab ${r.status}${detail ? `: ${detail}` : ""}`);
      if (!transient(r.status)) throw lastErr;
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error("LLM gagal");
      // Kesalahan permanen (mis. kunci salah, 4xx selain 429) langsung dilempar; waktu habis/jaringan dicoba lagi.
      if (/^LLM menjawab \d+/.test(lastErr.message) && !transient(Number(lastErr.message.match(/\d+/)?.[0]))) throw lastErr;
      if (/kartu kredit/.test(lastErr.message)) throw lastErr;
    }
  }
  if (!res) throw lastErr ?? new Error("LLM tidak menjawab");
  const body = (await res.json()) as {
    content?: { type: string; text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
    choices?: { message?: { content?: string } }[];
  };
  const text = usedAnthropic ? (body.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("") : (body.choices?.[0]?.message?.content ?? "");
  const inTok = body.usage?.input_tokens ?? body.usage?.prompt_tokens ?? 0;
  const outTok = body.usage?.output_tokens ?? body.usage?.completion_tokens ?? 0;
  const costUsd = usedAlt ? 0 : (inTok * c.priceInPerMTok + outTok * c.priceOutPerMTok) / 1e6;
  return { text, inTok, outTok, costUsd, model: usedModel };
}
