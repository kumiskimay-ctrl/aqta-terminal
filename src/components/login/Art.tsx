/** Ilustrasi halaman login. Murni gambar konsep (tanpa angka pasar), warna mengikuti token tema. */

const T = "var(--color-tick)";
const L = "var(--color-line)";
const S = "var(--color-surface)";
const UP = "var(--color-up)";
const DN = "var(--color-down)";
const WN = "var(--color-warn)";

const Defs = ({ id }: { id: string }) => (
  <defs>
    <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={T} stopOpacity="0.35" /><stop offset="1" stopColor={T} stopOpacity="0.04" /></linearGradient>
    <radialGradient id={`${id}-r`} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor={T} stopOpacity="0.45" /><stop offset="1" stopColor={T} stopOpacity="0" /></radialGradient>
  </defs>
);

/** Hero: dua pasar dan konteks bertemu di satu inti. */
export function HeroArt() {
  const node = (x: number, y: number, label: string, kind: "coin" | "bars" | "globe") => (
    <g transform={`translate(${x} ${y})`}>
      <circle r="34" fill={S} stroke={T} strokeOpacity="0.5" strokeWidth="1.5" />
      <circle r="34" fill="url(#hero-g)" />
      {kind === "coin" && <g fill="none" stroke={T} strokeWidth="2" strokeLinecap="round"><circle r="12" /><path d="M-4 -5h6a3 3 0 0 1 0 6h-6m0 0h7a3 3 0 0 1 0 6h-7M-1 -9v3M-1 7v3" /></g>}
      {kind === "bars" && <g fill={T}><rect x="-14" y="2" width="6" height="12" rx="1.5" opacity=".6" /><rect x="-4" y="-6" width="6" height="20" rx="1.5" opacity=".85" /><rect x="6" y="-14" width="6" height="28" rx="1.5" /></g>}
      {kind === "globe" && <g fill="none" stroke={T} strokeWidth="2" strokeLinecap="round"><circle r="13" /><ellipse rx="5.5" ry="13" /><path d="M-13 0h26" /></g>}
      <text y="54" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--color-fg)">{label}</text>
    </g>
  );
  return (
    <svg viewBox="0 0 720 260" role="img" aria-label="Kripto, saham, dan konteks pasar bertemu menjadi satu keputusan" className="mx-auto h-auto w-full max-w-3xl">
      <Defs id="hero" />
      <ellipse cx="360" cy="120" rx="170" ry="110" fill="url(#hero-r)" />
      {[[110, 90], [360, 38], [610, 90]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y + 36} C ${x} 160, 330 150, 360 168`} fill="none" stroke={T} strokeOpacity="0.55" strokeWidth="1.6" strokeDasharray="4 6" />
      ))}
      {node(110, 80, "Kripto", "coin")}
      {node(360, 34, "Konteks", "globe")}
      {node(610, 80, "Saham BEI", "bars")}
      <g transform="translate(360 182)">
        <circle r="30" fill={S} stroke={T} strokeWidth="2" />
        <circle r="30" fill="url(#hero-g)" />
        <path d="M-11 0l7 7 15-15" fill="none" stroke={T} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <text y="52" textAnchor="middle" fontSize="13" fontWeight="800" fill={T}>Satu keputusan</text>
      </g>
    </svg>
  );
}

/** Kenapa: kekacauan belasan jendela menjadi satu jendela tertata. */
export function OrderArt() {
  return (
    <svg viewBox="0 0 360 150" role="img" aria-label="Belasan jendela terpisah menjadi satu terminal" className="h-auto w-full max-w-[360px]">
      <Defs id="ord" />
      {[[8, 20, -9], [44, 8, 6], [20, 62, 4], [70, 50, -5], [38, 100, 8], [86, 92, -4]].map(([x, y, r], i) => (
        <g key={i} transform={`rotate(${r} ${x + 34} ${y + 22})`} opacity={0.5}>
          <rect x={x} y={y} width="68" height="44" rx="7" fill={S} stroke={L} strokeWidth="1.5" />
          <path d={`M${x + 8} ${y + 14}h30M${x + 8} ${y + 24}h44M${x + 8} ${y + 34}h22`} stroke={L} strokeWidth="2" strokeLinecap="round" />
        </g>
      ))}
      <path d="M170 76h44" stroke={T} strokeWidth="2.5" strokeLinecap="round" strokeDasharray="2 7" />
      <path d="M208 66l12 10-12 10" fill="none" stroke={T} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <g>
        <rect x="236" y="22" width="116" height="106" rx="12" fill={S} stroke={T} strokeOpacity="0.6" strokeWidth="1.8" />
        <rect x="236" y="22" width="116" height="106" rx="12" fill="url(#ord-g)" />
        <circle cx="250" cy="36" r="3" fill={DN} opacity=".8" /><circle cx="261" cy="36" r="3" fill={WN} opacity=".8" /><circle cx="272" cy="36" r="3" fill={UP} opacity=".8" />
        <rect x="248" y="50" width="44" height="30" rx="6" fill={T} opacity=".18" /><rect x="298" y="50" width="42" height="30" rx="6" fill={T} opacity=".10" />
        <rect x="248" y="88" width="92" height="9" rx="4.5" fill={T} opacity=".28" /><rect x="248" y="104" width="62" height="9" rx="4.5" fill={T} opacity=".16" />
        <path d="M252 72l10-8 9 5 11-12" fill="none" stroke={T} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** Cara menilai: tiga aliran menjadi satu inti, lalu tiga kemungkinan hasil. */
export function ConvergeArt() {
  return (
    <svg viewBox="0 0 420 200" role="img" aria-label="Tiga pemeriksaan bergabung lalu menghasilkan naik, turun, atau tunggu" className="h-auto w-full max-w-[420px]">
      <Defs id="cv" />
      {[28, 84, 140].map((y, i) => (
        <g key={y}>
          <rect x="6" y={y - 15} width="78" height="30" rx="15" fill={S} stroke={T} strokeOpacity="0.5" />
          <circle cx="24" cy={y} r="5" fill={T} opacity={0.5 + i * 0.2} />
          <rect x="36" y={y - 3} width={34 - i * 4} height="6" rx="3" fill={T} opacity=".35" />
          <path d={`M84 ${y} C 130 ${y}, 140 84, 178 84`} fill="none" stroke={T} strokeOpacity="0.55" strokeWidth="1.6" strokeDasharray="3 5" />
        </g>
      ))}
      <circle cx="206" cy="84" r="46" fill="url(#cv-r)" />
      <circle cx="206" cy="84" r="27" fill={S} stroke={T} strokeWidth="2" />
      <circle cx="206" cy="84" r="27" fill="url(#cv-g)" />
      <path d="M195 84l8 8 15-17" fill="none" stroke={T} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      {([[30, UP, "M338 36l10-12 10 12M348 26v-0"], [84, WN, "M337 84h22"], [138, DN, "M338 132l10 12 10-12"]] as [number, string, string][]).map(([y, c, d]) => (
        <g key={y}>
          <path d={`M233 84 C 280 84, 290 ${y}, 322 ${y}`} fill="none" stroke={c} strokeOpacity="0.6" strokeWidth="1.6" />
          <circle cx="348" cy={y} r="22" fill={S} stroke={c} strokeOpacity="0.7" strokeWidth="1.8" />
          <path d={d} transform={`translate(0 ${y === 30 ? 6 : y === 138 ? -6 : 0})`} fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ))}
    </svg>
  );
}

/** Bukti: data dibagi, bagian terbaru disimpan untuk ujian akhir. */
export function SplitArt() {
  return (
    <svg viewBox="0 0 420 150" role="img" aria-label="Data masa lalu dipakai untuk belajar, bagian terbaru disimpan untuk ujian akhir" className="h-auto w-full max-w-[420px]">
      <Defs id="sp" />
      <rect x="10" y="40" width="250" height="44" rx="10" fill={S} stroke={L} strokeWidth="1.5" />
      <rect x="10" y="40" width="250" height="44" rx="10" fill={T} opacity=".07" />
      {Array.from({ length: 12 }).map((_, i) => <rect key={i} x={20 + i * 20} y={62 - ((i * 7) % 16) - 6} width="8" height={((i * 7) % 16) + 12} rx="2" fill={T} opacity=".35" />)}
      <rect x="268" y="40" width="142" height="44" rx="10" fill={S} stroke={T} strokeWidth="2" strokeDasharray="5 4" />
      <rect x="268" y="40" width="142" height="44" rx="10" fill="url(#sp-g)" />
      {Array.from({ length: 6 }).map((_, i) => <rect key={i} x={280 + i * 22} y={64 - ((i * 5) % 14) - 6} width="8" height={((i * 5) % 14) + 12} rx="2" fill={T} opacity=".8" />)}
      <path d="M10 100h250" stroke={L} strokeWidth="2" strokeLinecap="round" /><path d="M268 100h142" stroke={T} strokeWidth="2" strokeLinecap="round" />
      <text x="135" y="122" textAnchor="middle" fontSize="12" fill="var(--color-fg-dim)">dipakai untuk belajar</text>
      <text x="339" y="122" textAnchor="middle" fontSize="12" fontWeight="700" fill={T}>disimpan untuk ujian akhir</text>
      <g transform="translate(339 18)"><rect x="-9" y="-2" width="18" height="14" rx="3" fill={T} /><path d="M-5 -2v-4a5 5 0 0 1 10 0v4" fill="none" stroke={T} strokeWidth="2" /></g>
    </svg>
  );
}
