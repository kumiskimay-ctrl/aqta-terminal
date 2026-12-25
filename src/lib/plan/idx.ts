/** Fraksi harga saham IDX (kelipatan harga yang boleh dipasang). Level rencana dibulatkan agar bisa langsung dipakai di order. */
export function idxTick(price: number): number {
  return price < 200 ? 1 : price < 500 ? 2 : price < 2000 ? 5 : price < 5000 ? 10 : 25;
}
export function idxRound(x: number, mode: "floor" | "ceil"): number {
  const t = idxTick(x);
  const r = mode === "floor" ? Math.floor(x / t + 1e-9) * t : Math.ceil(x / t - 1e-9) * t;
  return Math.max(r, 1);
}
