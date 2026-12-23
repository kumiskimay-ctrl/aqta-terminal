/** Tanda AQUANT CORE: huruf A hijau dengan gelombang (file: public/logo-mark.png). */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo-mark.png" width={size} height={size} alt="AQUANT CORE" className={`shrink-0 object-contain ${className}`} />
  );
}

/** Tulisan nama: AQUANT tebal dan CORE di lencana hijau, satu baris. */
export function LogoWordmark({ size = 15 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2 leading-none" style={{ fontFamily: "var(--font-brand), var(--font-sans)" }}>
      <span className="font-bold uppercase text-fg" style={{ fontSize: size + 3, letterSpacing: "0.06em" }}>Aquant</span>
      <span className="rounded bg-tick px-1.5 py-1 font-bold uppercase text-canvas" style={{ fontSize: Math.max(9, Math.round(size * 0.6)), letterSpacing: "0.2em" }}>Core</span>
    </span>
  );
}

/** Logo lengkap: tanda + tulisan. */
export function LogoFull({ size = 36 }: { size?: number }) {
  return (
    <span className="flex items-center gap-3">
      <LogoMark size={size} />
      <LogoWordmark size={17} />
    </span>
  );
}
