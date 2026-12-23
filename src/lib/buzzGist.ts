/** Parser murni hasil LLM untuk "inti" berita buzz. */
export function parseGists(text: string, ids: string[]): Map<string, string> {
  const out = new Map<string, string>();
  const m = /\[[\s\S]*\]/.exec(text);
  if (!m) return out;
  try {
    for (const r of JSON.parse(m[0]) as { id?: unknown; inti?: unknown }[]) {
      if (typeof r?.id === "string" && ids.includes(r.id) && typeof r.inti === "string") {
        const t = r.inti.replace(/\s+/g, " ").trim().slice(0, 160);
        if (t.length >= 8) out.set(r.id, t);
      }
    }
  } catch { /* JSON rusak: tidak ada hasil */ }
  return out;
}
