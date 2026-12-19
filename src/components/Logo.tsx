/** Logo AQUANT LAB: huruf A hijau dengan gelombang harga. Berkas gambar di /public/aquant-mark.png. */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/aquant-mark.png" width={size} height={size} alt="AQUANT LAB" className={`shrink-0 select-none object-contain ${className}`} draggable={false} />
  );
}

/** Logo lengkap: tanda + tulisan AQUANT LAB. */
export function LogoFull({ size = 36 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="leading-none">
        <span className="block text-[16px] font-extrabold tracking-[0.1em] text-fg">AQUANT LAB</span>
        <span className="mt-1 block font-mono text-[8px] font-semibold tracking-[0.34em] text-fg-dim">RESEARCH TERMINAL</span>
      </span>
    </span>
  );
}
