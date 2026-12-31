/** Ambil nominal dari teks notifikasi "uang masuk". Ragu = null (biar admin yang memeriksa). */
const INCOMING = /(menerima|diterima|terima pembayaran|pembayaran masuk|dana masuk|uang masuk|sudah masuk|masuk ke saldo|saldo[^.]{0,20}bertambah)/i;
const OUTGOING = /(kamu membayar|anda membayar|pembayaran ke|kirim uang ke|transfer ke|gagal|dibatalkan|refund|pengembalian|meminta|minta uang)/i
/** Angka saldo bukan nominal pembayaran. */
const BALANCE = /\bsaldo(?:\s+(?:dana|bisnis|kamu|anda|sekarang|saat ini))*\s*:?\s*Rp\.?\s*[\d.]+(?:,\d{2})?/gi;

export function parseIncomingAmount(text: string): number | null {
  if (!INCOMING.test(text) || OUTGOING.test(text)) return null;
  const found = new Set<number>();
  for (const m of text.replace(BALANCE, " ").matchAll(/\bRp\.?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?(?!\d)/gi)) found.add(Number(m[1].replace(/\./g, "")));
  return found.size === 1 ? [...found][0] : null;
}
