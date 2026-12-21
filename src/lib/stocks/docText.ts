/** Utilitas teks dokumen (murni, tanpa I/O): pemecahan kalimat dari tempelan PDF/web. */
export function sentences(text: string): string[] {
  return text
    .replace(/\r/g, "")
    // baris kosong dan butir daftar memisahkan kalimat; ganti baris biasa (hasil salin PDF) disambung
    .split(/\n\s*\n|\n(?=\s*(?:[•●▪‣*-]|\d{1,2}[.)])\s)/)
    .flatMap((p) => p.replace(/\s+/g, " ").split(/(?<=[.!?;])(?<!\b(?:Tbk|PT|Rp|No|Dr|Ir|Jl|dll|dsb)\.)\s+(?=["“(]?[A-Z0-9•])/))
    .map((s) => s.replace(/^\s*(?:[•●▪‣*-]|\d{1,2}[.)])\s+/, "").trim())
    .filter((s) => s.length >= 15 && s.length <= 700);
}

export const squash = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** Kalimat pilihan AI yang benar-benar ada di dokumen; selain itu dibuang. */
export function quotesIn(answer: string, doc: string): string[] {
  let list: unknown;
  try {
    list = (JSON.parse(answer.slice(answer.indexOf("{"), answer.lastIndexOf("}") + 1)) as { kalimat?: unknown }).kalimat;
  } catch {
    return [];
  }
  const hay = squash(doc);
  return (Array.isArray(list) ? list : []).filter((q): q is string => typeof q === "string" && q.length >= 15 && hay.includes(squash(q))).slice(0, 40);
}
