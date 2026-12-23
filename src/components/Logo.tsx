/** Tanda AQUANT CORE: huruf A hijau dengan gelombang (file: public/logo-mark.png). */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/logo-mark.png" width={size} height={size} alt="AQUANT CORE" className={`shrink-0 object-contain ${className}`} />
  );
}

/** Tulisan nama: AQUANT berspasi lebar dengan garis tipis dan CORE kecil. */
export function LogoWordmark({ size = 15 }: { size?: number }) {
  return (
    <span className="leading-none">
      <span className="block font-bold uppercase text-fg" style={{ fontSize: size, letterSpacing: "0.42em" }}>Aquant</span>
      <span className="mt-1.5 flex items-center gap-2 text-tick">
        <span className="h-px w-6 bg-tick/70" />
        <span className="text-[9px] font-bold uppercase tracking-[0.32em]">Core</span>
      </span>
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
