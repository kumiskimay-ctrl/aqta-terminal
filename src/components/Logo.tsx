import { useId } from "react";

/** Logo AQUANT LABS: huruf A dengan garis harga naik dan titik harga terakhir. */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  const id = `aqta-g-${useId().replace(/:/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`shrink-0 ${className}`} role="img" aria-label="AQUANT LABS">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb84a" />
          <stop offset="1" stopColor="#ff5a2e" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${id})`} />
      <path d="M13 49 L28.5 17 Q32 10.5 35.5 17 L51 49" fill="none" stroke="#0b0d12" strokeWidth="6.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 40 L25 34 L31 37.5 L41 29" fill="none" stroke="#0b0d12" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="45.5" cy="26" r="3.6" fill="#0b0d12" />
    </svg>
  );
}

/** Logo lengkap: tanda + tulisan AQUANT / LABS. */
export function LogoFull({ size = 36 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="leading-none">
        <span className="block text-[17px] font-extrabold tracking-[0.14em] text-fg">AQUANT</span>
        <span className="mt-1 block font-mono text-[8.5px] font-semibold tracking-[0.5em] text-fg-dim">LABS</span>
      </span>
    </span>
  );
}
