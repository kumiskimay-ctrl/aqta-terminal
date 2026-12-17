import { useId } from "react";

/** Tanda AQUANT LABS: huruf A satu goresan, garis harga naik berakhir di titik harga. */
export function LogoMark({ size = 32, className = "" }: { size?: number; className?: string }) {
  const id = `aq-${useId().replace(/:/g, "")}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={`shrink-0 ${className}`} role="img" aria-label="AQUANT LABS">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#9ff2d4" />
          <stop offset="0.55" stopColor="#04b486" />
          <stop offset="1" stopColor="#038c65" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="61" height="61" rx="17" fill="#011a11" stroke={`url(#${id})`} strokeWidth="1.5" />
      <path d="M19.5 47 L32 15.5 L44.5 47" fill="none" stroke={`url(#${id})`} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M23.5 39 L42.5 29.5" fill="none" stroke={`url(#${id})`} strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="46.5" cy="27.5" r="2.8" fill="#9ff2d4" />
    </svg>
  );
}

/** Tulisan nama: AQUANT berspasi lebar dengan garis tipis dan LABS kecil. */
export function LogoWordmark({ size = 15 }: { size?: number }) {
  return (
    <span className="leading-none">
      <span className="block font-medium uppercase text-fg" style={{ fontSize: size, letterSpacing: "0.34em" }}>Aquant</span>
      <span className="mt-1.5 flex items-center gap-2 text-tick">
        <span className="h-px w-5 bg-tick/60" />
        <span className="font-mono text-[8px] font-semibold uppercase tracking-[0.5em]">Labs</span>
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
