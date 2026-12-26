// Galat di sisi klien: pesan bawaan browser ("Failed to fetch", "Unexpected token <",
// kode HTTP) tidak boleh tampil ke pelanggan. Hanya kalimat Indonesia dari server kita
// yang diteruskan; selain itu diganti kalimat umum.
const TECH = /failed to fetch|load failed|networkerror|network request|unexpected (token|end)|json|is not|undefined|\bnull\b|econn|abort|timeout|\bhttp\b|\(\s*\d{3}\s*\)|\b[45]\d{2}\b|stack|typeerror|syntaxerror/i;

export function friendlyError(e: unknown, fallback: string): string {
  if (!(e instanceof Error)) return fallback;
  if (e instanceof TypeError || e instanceof SyntaxError || e.name === "AbortError") return fallback;
  const m = (e.message ?? "").trim();
  if (!m || TECH.test(m)) return fallback;
  return m;
}
