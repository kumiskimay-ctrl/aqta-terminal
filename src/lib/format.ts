const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });

const DASH = "–";

/** 1234567 -> $1.23M */
export function usd(n: number | null | undefined): string {
  return n == null || !Number.isFinite(n) ? DASH : `$${compact.format(n)}`;
}

/** Harga dengan presisi mengikuti besarnya: 67,412 | 3.4521 | 0.00001234 */
export function price(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return DASH;
  const abs = Math.abs(n);
  if (abs >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (abs >= 1) return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return n.toLocaleString("en-US", { maximumSignificantDigits: 4 });
}

export function amount(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 2 : 6 });
}

/** 2.345 -> +2.35% */
export function pct(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return DASH;
  return `${n > 0 ? "+" : ""}${n.toFixed(digits)}%`;
}

/** Kelas warna untuk angka bertanda */
export function tone(n: number | null | undefined): string {
  if (n == null || n === 0) return "text-fg-dim";
  return n > 0 ? "text-up" : "text-down";
}

const hm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false });
const dm = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });

export const timeWib = (at: number) => hm.format(at);
export const dateWib = (at: number) => dm.format(at);
