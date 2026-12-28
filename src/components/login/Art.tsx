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

/** Hero konseptual: analis muda di tengah, terhubung lewat garis digital ke dunia kripto (kiri) dan saham (kanan). Tokoh rekaan, bukan orang sungguhan. */
export function HeroConcept() {
  const bubble = (x: number, y: number, w: number, label: string, color: string, glyph: React.ReactNode, delay = 0) => (
    <g className="art-float" style={{ animationDelay: `${-delay}s` }} transform={`translate(${x} ${y})`}>
      <rect width={w} height="46" rx="23" fill={S} stroke={color} strokeOpacity=".7" strokeWidth="1.6" />
      <rect width={w} height="46" rx="23" fill={color} opacity=".1" />
      <g transform="translate(23 23)">{glyph}</g>
      <text className="art-lbl" x="46" y="28" fontSize="13.5" fontWeight="700" fill="var(--color-fg)">{label}</text>
    </g>
  );
  const flow = (d: string, c: string, delay = 0) => (
    <g>
      <path d={d} fill="none" stroke={c} strokeOpacity=".18" strokeWidth="6" strokeLinecap="round" />
      <path d={d} fill="none" stroke={c} strokeWidth="1.8" strokeLinecap="round" strokeDasharray="5 9" className="art-flow" style={{ animationDelay: `${-delay}s` }} />
    </g>
  );
  return (
    <svg viewBox="0 0 800 420" role="img" aria-label="Seorang analis muda di tengah, terhubung ke pasar kripto di kiri dan saham di kanan lewat garis digital" className="art-scene mx-auto h-auto w-full max-w-4xl">
      <defs>
        <radialGradient id="hc-glow" cx="50%" cy="55%" r="50%"><stop offset="0" stopColor={T} stopOpacity=".35" /><stop offset="1" stopColor={T} stopOpacity="0" /></radialGradient>
        <linearGradient id="hc-suit" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1d2a33" /><stop offset="1" stopColor="#0f161b" /></linearGradient>
        <linearGradient id="hc-skin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#f1c7a6" /><stop offset="1" stopColor="#d9a47f" /></linearGradient>
        <linearGradient id="hc-l" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor={CY} /><stop offset="1" stopColor={VI} /></linearGradient>
      </defs>
      <ellipse cx="400" cy="250" rx="300" ry="190" fill="url(#hc-glow)" />
      {[110, 160, 215].map((r, i) => <circle key={r} cx="400" cy="250" r={r} fill="none" stroke={i % 2 ? CY : T} strokeOpacity={0.2 - i * 0.04} strokeWidth="1.4" strokeDasharray={i === 1 ? "2 8" : "none"} />)}

      {flow("M352 214 C 300 200, 250 120, 196 78", CY, 0)}
      {flow("M340 330 C 290 330, 230 300, 190 262", CY, 1.2)}
      {flow("M342 270 C 280 260, 200 200, 140 170", VI, 2.2)}
      {flow("M448 214 C 500 200, 550 120, 604 78", T, 0.6)}
      {flow("M460 330 C 510 330, 570 300, 610 262", T, 1.8)}
      {flow("M458 270 C 520 260, 600 200, 660 170", WN, 2.8)}

      {bubble(40, 56, 188, "Paus bergerak", CY, <g fill="none" stroke={CY} strokeWidth="2" strokeLinecap="round"><path d="M-9 4c3-9 12-9 15-2l4-5v9c-3 4-14 5-19-2z" /></g>, 0)}
      {bubble(20, 236, 178, "On-chain & DeFi", CY, <g fill="none" stroke={CY} strokeWidth="2.2"><rect x="-10" y="-4" width="12" height="8" rx="4" /><rect x="-2" y="-4" width="12" height="8" rx="4" /></g>, 1.5)}
      {bubble(10, 150, 164, "Likuidasi", VI, <g fill="none" stroke={VI} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M-4-9l-6 11h8l-3 9 10-13h-8z" /></g>, 3)}
      {bubble(570, 56, 190, "Saham BEI", T, <g fill={T}><rect x="-9" y="1" width="4" height="8" rx="1" opacity=".6" /><rect x="-2" y="-5" width="4" height="14" rx="1" opacity=".85" /><rect x="5" y="-10" width="4" height="19" rx="1" /></g>, 0.8)}
      {bubble(584, 236, 190, "Laporan & valuasi", T, <g fill="none" stroke={T} strokeWidth="2" strokeLinecap="round"><rect x="-8" y="-10" width="16" height="20" rx="3" /><path d="M-4-4h8M-4 1h8M-4 6h4" /></g>, 2.1)}
      {bubble(630, 150, 150, "Asing & pemilik", WN, <g fill="none" stroke={WN} strokeWidth="2.2"><circle r="8" /><path d="M0-8v8h8" /></g>, 3.4)}

      <g transform="translate(400 36)" className="art-lbl">
        <rect x="-118" y="-18" width="236" height="36" rx="18" fill={S} stroke={L} />
        <g fontSize="13" fontWeight="800" textAnchor="middle"><text x="-70" y="5" fill={UP}>NAIK</text><text x="0" y="5" fill={WN}>TUNGGU</text><text x="72" y="5" fill={DN}>TURUN</text></g>
        <path d="M-35-8v16M35-8v16" stroke={L} />
      </g>

      <g>
        <path d="M296 420 C296 346, 336 318, 400 312 C464 318, 504 346, 504 420Z" fill="url(#hc-suit)" stroke={T} strokeOpacity=".4" strokeWidth="1.4" />
        <path d="M368 318 L400 372 L432 318 L414 312 L400 330 L386 312Z" fill="#e9f1ee" />
        <path d="M400 330 L394 372 L400 420 L406 372Z" fill={T} opacity=".9" />
        <rect x="383" y="278" width="34" height="40" rx="12" fill="url(#hc-skin)" />
        <ellipse cx="400" cy="238" rx="46" ry="54" fill="url(#hc-skin)" />
        <path d="M352 232 C 348 186, 380 172, 410 176 C 440 178, 458 200, 450 236 C 444 214, 432 204, 408 204 C 388 204, 366 212, 352 232Z" fill="#1b1f27" />
        <path d="M356 214 C 366 190, 392 184, 418 190" fill="none" stroke="#2c3340" strokeWidth="3" strokeLinecap="round" />
        <path d="M382 262 q18 12 36 0" fill="none" stroke="#a5623f" strokeWidth="3" strokeLinecap="round" />
        <circle cx="384" cy="238" r="3.2" fill="#2a1d17" /><circle cx="416" cy="238" r="3.2" fill="#2a1d17" />
        <path d="M352 236 C 346 196, 372 170, 400 170 C 430 170, 456 196, 448 236" fill="none" stroke={T} strokeWidth="5" strokeLinecap="round" />
        <rect x="340" y="226" width="16" height="34" rx="8" fill={T} /><rect x="444" y="226" width="16" height="34" rx="8" fill={T} />
        <path d="M348 258 C 350 282, 372 286, 388 282" fill="none" stroke={T} strokeWidth="3" strokeLinecap="round" /><circle cx="392" cy="282" r="4.5" fill={T} />
      </g>

      {[0, 1, 2].map((i) => <path key={i} d={`M${466 + i * 14} ${210 - i * 8} q ${10 + i * 4} ${22 + i * 8} 0 ${44 + i * 16}`} fill="none" stroke={T} strokeOpacity={0.7 - i * 0.2} strokeWidth="2.4" strokeLinecap="round" className="art-pulse" style={{ animationDelay: `${i * 0.35}s` }} />)}
      <g className="art-float" transform="translate(470 150)"><rect width="74" height="38" rx="14" fill={S} stroke={T} strokeOpacity=".7" strokeWidth="1.6" /><path d="M12 38l-6 10 14-10" fill={S} stroke={T} strokeOpacity=".7" strokeWidth="1.6" /><path d="M22 19h30M22 13h20" stroke={T} strokeWidth="2.6" strokeLinecap="round" opacity=".7" /></g>
      <g className="art-float" style={{ animationDelay: "-2.4s" }} transform="translate(246 120)"><rect width="66" height="36" rx="14" fill={S} stroke={CY} strokeOpacity=".7" strokeWidth="1.6" /><path d="M54 36l6 10-14-10" fill={S} stroke={CY} strokeOpacity=".7" strokeWidth="1.6" /><circle cx="22" cy="18" r="3.4" fill={CY} /><circle cx="34" cy="18" r="3.4" fill={CY} opacity=".7" /><circle cx="46" cy="18" r="3.4" fill={CY} opacity=".4" /></g>
    </svg>
  );
}
