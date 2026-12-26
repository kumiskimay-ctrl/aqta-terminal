// Galat untuk pelanggan: pesan teknis (nama host, kode HTTP, galat Redis/fetch)
// hanya masuk log server; yang dikirim ke klien selalu kalimat umum berbahasa Indonesia.
export function logAndSanitize(tag: string, e: unknown, userMessage: string): string {
  console.error(`[${tag}]`, e instanceof Error ? e.message : String(e));
  return userMessage;
}
