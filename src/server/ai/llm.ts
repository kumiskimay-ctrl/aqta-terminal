import { headers } from "next/headers";
import { aiConfig } from "./config";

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
  const res = await fetch(anthropic ? `${c.base}/v1/messages` : `${c.base}/chat/completions`, {
    method: "POST",
    headers: anthropic ? { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" } : { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify(anthropic ? { model: c.model, max_tokens: max, system: o.system, messages: [{ role: "user", content: o.user }] } : { model: c.model, max_tokens: max, temperature: 0.2, messages: [{ role: "system", content: o.system }, { role: "user", content: o.user }] }),
    cache: "no-store",
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 600);
    if (c.provider === "gateway" && res.status === 403 && /credit card/i.test(detail)) throw new Error("Vercel AI Gateway meminta kartu kredit didaftarkan dulu (dashboard Vercel > AI Gateway).");
    throw new Error(`LLM menjawab ${res.status}${detail ? `: ${detail}` : ""}`);
  }
  const body = (await res.json()) as {
    content?: { type: string; text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number; prompt_tokens?: number; completion_tokens?: number };
    choices?: { message?: { content?: string } }[];
  };
  const text = anthropic ? (body.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("") : (body.choices?.[0]?.message?.content ?? "");
  const inTok = body.usage?.input_tokens ?? body.usage?.prompt_tokens ?? 0;
  const outTok = body.usage?.output_tokens ?? body.usage?.completion_tokens ?? 0;
  const costUsd = (inTok * c.priceInPerMTok + outTok * c.priceOutPerMTok) / 1e6;
  return { text, inTok, outTok, costUsd, model: c.model };
}
