const num = (v: string | undefined, d: number) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);

export type Provider = "anthropic" | "openai";

/**
 * Pengaturan AI dari env. Dua jenis penyedia:
 *  - anthropic: ANTHROPIC_API_KEY (berbayar per token)
 *  - openai: AI_API_KEY + AI_BASE_URL + AI_MODEL, untuk penyedia berformat OpenAI-compatible (banyak yang punya tingkat gratis)
 * AI_PROVIDER memaksa pilihan; bila kosong dipilih yang kuncinya terisi (anthropic lebih dulu).
 * Harga adalah PERKIRAAN untuk pemantauan; penyedia gratis diberi harga 0 kecuali diatur.
 */
export const aiConfig = () => {
  const forced = process.env.AI_PROVIDER === "openai" || process.env.AI_PROVIDER === "anthropic" ? process.env.AI_PROVIDER : null;
  const provider: Provider = forced ?? (process.env.ANTHROPIC_API_KEY ? "anthropic" : process.env.AI_API_KEY ? "openai" : "anthropic");
  const free = provider === "openai";
  return {
    provider,
    key: provider === "anthropic" ? (process.env.ANTHROPIC_API_KEY ?? "") : (process.env.AI_API_KEY ?? ""),
    base: (provider === "anthropic" ? process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com" : process.env.AI_BASE_URL || "").replace(/\/+$/, ""),
    model: process.env.AI_MODEL || (provider === "anthropic" ? "claude-haiku-5-5" : ""),
    userDaily: Math.floor(num(process.env.AI_USER_DAILY_LIMIT, 20)),
    /** batas panggilan LLM baru per hari untuk seluruh aplikasi; melindungi kuota tingkat gratis. 0 = tanpa batas */
    globalDaily: Math.floor(num(process.env.AI_DAILY_CALL_LIMIT, free ? 200 : 0)),
    dailyBudgetUsd: num(process.env.AI_DAILY_BUDGET_USD, free ? 1e9 : 2),
    priceInPerMTok: num(process.env.AI_PRICE_IN_PER_MTOK, free ? 0 : 1),
    priceOutPerMTok: num(process.env.AI_PRICE_OUT_PER_MTOK, free ? 0 : 5),
    maxOut: Math.floor(num(process.env.AI_MAX_OUTPUT_TOKENS, 1600)),
  };
};
export const aiEnabled = () => {
  const c = aiConfig();
  return c.key.length > 0 && (c.provider === "anthropic" || (c.base.length > 0 && c.model.length > 0));
};

/** Tanggal WIB (UTC+7) format YYYY-MM-DD */
export const wibDate = (ms = Date.now()) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
