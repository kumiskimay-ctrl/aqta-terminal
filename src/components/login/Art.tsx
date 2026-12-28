import type * as React from "react";

/** Ilustrasi halaman login. Murni gambar konsep (tanpa angka pasar), warna mengikuti token tema. */

const T = "var(--color-tick)";
const L = "var(--color-line)";
const S = "var(--color-panel)";
const UP = "var(--color-up)";
const DN = "var(--color-down)";
const WN = "var(--color-warn)";

const Defs = ({ id }: { id: string }) => (
  <defs>
    <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={T} stopOpacity="0.35" /><stop offset="1" stopColor={T} stopOpacity="0.04" /></linearGradient>
    <radialGradient id={`${id}-r`} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor={T} stopOpacity="0.45" /><stop offset="1" stopColor={T} stopOpacity="0" /></radialGradient>
  </defs>
);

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

const CY = "var(--color-wallet)";
const VI = "var(--color-violet)";

/** Adegan kripto: koin inti dengan orbit, token melayang, paus yang muncul dari ombak, dan rantai blok. */
export function CryptoScene() {
  return (
    <svg viewBox="0 0 360 240" role="img" aria-label="Ilustrasi kripto: koin dengan orbit token, paus, dan rantai blok" className="art-scene h-auto w-full">
      <defs>
        <linearGradient id="cs-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={VI} stopOpacity="0.28" /><stop offset="1" stopColor={CY} stopOpacity="0.08" /></linearGradient>
        <radialGradient id="cs-core" cx="40%" cy="35%" r="70%"><stop offset="0" stopColor={CY} /><stop offset="1" stopColor={VI} /></radialGradient>
        <radialGradient id="cs-glow" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor={CY} stopOpacity="0.5" /><stop offset="1" stopColor={CY} stopOpacity="0" /></radialGradient>
        <clipPath id="cs-clip"><rect width="360" height="240" rx="24" /></clipPath>
      </defs>
      <g clipPath="url(#cs-clip)">
        <rect width="360" height="240" fill="url(#cs-bg)" />
        {[[30, 30], [300, 24], [334, 90], [70, 80], [250, 56], [20, 140], [210, 22]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.8 : 1.1} fill="#fff" className="art-twinkle" style={{ animationDelay: `${i * 0.5}s` }} opacity=".7" />)}
        <circle cx="180" cy="100" r="86" fill="url(#cs-glow)" />
        <g transform="rotate(-16 180 100)"><ellipse cx="180" cy="100" rx="128" ry="36" fill="none" stroke={CY} strokeOpacity=".55" strokeWidth="1.4" strokeDasharray="3 6" /></g>
        <g transform="rotate(22 180 100)"><ellipse cx="180" cy="100" rx="104" ry="28" fill="none" stroke={VI} strokeOpacity=".6" strokeWidth="1.4" strokeDasharray="3 6" /></g>
        <g className="art-float"><circle cx="64" cy="124" r="10" fill={S} stroke={CY} strokeWidth="1.6" /><path d="M60 124h8M64 120v8" stroke={CY} strokeWidth="1.6" strokeLinecap="round" /></g>
        <g className="art-float" style={{ animationDelay: "-2s" }}><circle cx="292" cy="72" r="9" fill={S} stroke={VI} strokeWidth="1.6" /><path d="M292 66l4 6-4 6-4-6z" fill={VI} opacity=".8" /></g>
        <g className="art-float" style={{ animationDelay: "-4s" }}><circle cx="132" cy="168" r="7" fill={S} stroke={CY} strokeWidth="1.5" /><circle cx="132" cy="168" r="2.5" fill={CY} /></g>
        <g className="art-pulse" transform="translate(180 100)">
          <path d="M0-36l31 18v36L0 36l-31-18v-36z" fill="url(#cs-core)" stroke="#fff" strokeOpacity=".35" strokeWidth="1.5" />
          <path d="M0-20l17 10v20L0 20l-17-10v-20z" fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="2" strokeLinejoin="round" />
          <path d="M0-9l7 4v10l-7 4-7-4v-10z" fill="#fff" fillOpacity=".9" />
        </g>
        <path d="M0 196 C 40 186, 70 206, 110 196 S 180 186, 220 196 S 300 206, 360 194 V240 H0Z" fill={CY} opacity=".16" />
        <path d="M0 212 C 50 204, 80 220, 130 212 S 210 204, 250 212 S 320 220, 360 210 V240 H0Z" fill={VI} opacity=".22" />
        <g className="art-rise">
          <path d="M262 214 C 262 192, 266 176, 270 164 C 258 162, 246 154, 242 142 C 254 150, 264 152, 272 152 C 280 152, 290 150, 302 142 C 298 154, 286 162, 274 164 C 278 176, 282 192, 282 214 Z" fill={S} stroke={CY} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M262 214 C 262 192, 266 176, 270 164 C 258 162, 246 154, 242 142 C 254 150, 264 152, 272 152 C 280 152, 290 150, 302 142 C 298 154, 286 162, 274 164 C 278 176, 282 192, 282 214 Z" fill={CY} opacity=".22" />
        </g>
        <ellipse cx="272" cy="214" rx="26" ry="5" fill="none" stroke={CY} strokeOpacity=".7" strokeWidth="1.4" /><ellipse cx="272" cy="214" rx="40" ry="8" fill="none" stroke={CY} strokeOpacity=".35" strokeWidth="1.2" />
        <g transform="translate(40 206)" fill="none" stroke={VI} strokeWidth="3" strokeLinecap="round"><rect x="0" y="0" width="30" height="16" rx="8" /><rect x="22" y="0" width="30" height="16" rx="8" stroke={CY} /></g>
      </g>
    </svg>
  );
}

/** Adegan saham BEI: cakrawala gedung dengan lilin harga, kaca pembesar di laporan keuangan, dan donat kepemilikan. */
export function StocksScene() {
  const bars: [number, number, number][] = [[18, 70, 40], [62, 110, 34], [100, 84, 30], [134, 138, 40], [178, 98, 34], [216, 124, 30], [250, 92, 36], [290, 66, 30]];
  return (
    <svg viewBox="0 0 360 240" role="img" aria-label="Ilustrasi saham: gedung bursa, grafik harga, laporan keuangan, dan struktur pemilik" className="art-scene h-auto w-full">
      <defs>
        <linearGradient id="ss-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={T} stopOpacity="0.22" /><stop offset="1" stopColor={WN} stopOpacity="0.08" /></linearGradient>
        <radialGradient id="ss-sun" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor={WN} stopOpacity=".55" /><stop offset="1" stopColor={WN} stopOpacity="0" /></radialGradient>
        <linearGradient id="ss-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={T} stopOpacity=".5" /><stop offset="1" stopColor={T} stopOpacity=".06" /></linearGradient>
        <clipPath id="ss-clip"><rect width="360" height="240" rx="24" /></clipPath>
      </defs>
      <g clipPath="url(#ss-clip)">
        <rect width="360" height="240" fill="url(#ss-bg)" />
        <circle cx="262" cy="64" r="56" fill="url(#ss-sun)" />
        <circle cx="262" cy="64" r="20" fill={WN} opacity=".85" className="art-pulse" />
        {bars.map(([x, h, w], i) => (
          <g key={x}>
            <rect x={x} y={214 - h} width={w} height={h} rx="3" fill="url(#ss-b)" stroke={T} strokeOpacity=".45" />
            {Array.from({ length: Math.floor(h / 18) }).map((_, r) => (
              <g key={r}>{[0, 1].map((c) => <rect key={c} x={x + 7 + c * (w / 2 - 3)} y={214 - h + 9 + r * 18} width="6" height="7" rx="1.5" fill={(i + r + c) % 5 === 0 ? WN : T} opacity={(i + r + c) % 3 === 0 ? 0.9 : 0.3} />)}</g>
            ))}
          </g>
        ))}
        <rect x="150" y="62" width="4" height="14" fill={T} /><path d="M152 62v-10" stroke={T} strokeWidth="2" strokeLinecap="round" />
        <path d="M14 168 L 70 150 L 112 158 L 160 120 L 204 132 L 252 90 L 306 54" fill="none" stroke={T} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="art-draw" />
        <circle cx="306" cy="54" r="5" fill={T} className="art-pulse" />
        <rect x="0" y="214" width="360" height="26" fill="var(--color-canvas)" opacity=".55" />
        <g transform="translate(36 40)">
          <circle r="22" fill={S} stroke={L} strokeWidth="1.5" />
          <circle r="14" fill="none" stroke={T} strokeWidth="9" strokeDasharray="38 88" transform="rotate(-90)" />
          <circle r="14" fill="none" stroke={WN} strokeWidth="9" strokeDasharray="22 88" strokeDashoffset="-40" transform="rotate(-90)" />
          <circle r="14" fill="none" stroke={CY} strokeWidth="9" strokeDasharray="20 88" strokeDashoffset="-64" transform="rotate(-90)" />
        </g>
        <g className="art-float" transform="translate(300 160)">
          <rect x="-32" y="-30" width="48" height="62" rx="6" fill={S} stroke={L} strokeWidth="1.5" /><path d="M-24-18h28M-24-8h20M-24 2h26M-24 12h14" stroke={L} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="12" cy="14" r="17" fill={S} fillOpacity=".7" stroke={T} strokeWidth="3" /><path d="M24 26l12 12" stroke={T} strokeWidth="4" strokeLinecap="round" /><path d="M5 14l5 5 9-10" fill="none" stroke={T} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
    </svg>
  );
}
