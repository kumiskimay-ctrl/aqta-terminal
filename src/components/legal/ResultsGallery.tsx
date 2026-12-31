"use client";
import Image from "next/image";
import { useEffect, useRef } from "react";

type Card = { src: string; alt: string; w: number; h: number; tag: string };
const B = { w: 480, h: 657 };
const S = { w: 640, h: 391 };

/** Urut dari yang terbaru. */
const CARDS: Card[] = [
  { src: "magma", alt: "MAGMAUSDT Long 20x, +258,88%", ...B, tag: "Futures" },
  { src: "frax", alt: "FRAXUSDT Long 20x, +35,18%", ...B, tag: "Futures" },
  { src: "btc-short-30x", alt: "BTCUSDT Short 30x, +339,62%", ...B, tag: "Futures" },
  { src: "btc-short-30x-c", alt: "BTCUSDT Short 30x, +203,64%", ...B, tag: "Futures" },
  { src: "btc-short-30x-b", alt: "BTCUSDT Short 30x, +131,42%", ...B, tag: "Futures" },
  { src: "fight", alt: "FIGHTUSDT Long 20x, +127,64%", ...B, tag: "Futures" },
  { src: "strk", alt: "STRKUSDT Short 10x, +26,08%", ...B, tag: "Futures" },
  { src: "btc-short-10x", alt: "BTCUSDT Short 10x, +49,87%", ...B, tag: "Futures" },
  { src: "btc-short-10x-b", alt: "BTCUSDT Short 10x, +29,63%", ...B, tag: "Futures" },
  { src: "btc-long-100x", alt: "BTCUSDT Long 100x, +125,84%", ...B, tag: "Futures" },
  { src: "mega", alt: "MEGAUSDT Long 20x, +75,18%", ...B, tag: "Futures" },
  { src: "btc-short-50x", alt: "BTCUSDT Short 50x, +296,60%", ...B, tag: "Futures" },
  { src: "xmr", alt: "XMRUSDT Long 10x, +54,78%", ...B, tag: "Futures" },
  { src: "bren-54", alt: "Saham BREN, return +54,56%", ...S, tag: "Saham" },
  { src: "bren", alt: "Saham BREN, return +12,94%", ...S, tag: "Saham" },
  { src: "aspr", alt: "Saham ASPR, return +10,32%", ...S, tag: "Saham" },
];

/** Hasil trading pribadi pembuat, apa adanya dari aplikasi bursa dan sekuritas. Bukan hasil pengguna dan bukan janji. */
export function ResultsGallery() {
  const ref = useRef<HTMLUListElement>(null);
  const paused = useRef(false);

  // Geser otomatis pelan dan berulang. Berhenti saat disentuh atau disorot kursor; tetap bisa digeser manual.
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, last = 0, pos = el.scrollLeft, resume = 0;
    const tick = (t: number) => {
      const dt = last ? Math.min(t - last, 50) : 16;
      last = t;
      const half = el.scrollWidth / 2;
      if (paused.current) pos = el.scrollLeft;
      else if (half > el.clientWidth) {
        pos += dt * 0.04;
        if (pos >= half) pos -= half;
        el.scrollLeft = pos;
      }
      raf = requestAnimationFrame(tick);
    };
    const hold = () => { paused.current = true; window.clearTimeout(resume); };
    const free = (delay: number) => { window.clearTimeout(resume); resume = window.setTimeout(() => { paused.current = false; }, delay); };
    const onScroll = () => { const half = el.scrollWidth / 2; if (el.scrollLeft >= half) el.scrollLeft -= half; else if (el.scrollLeft <= 0 && paused.current) el.scrollLeft += half; };
    const enter = () => hold(), leave = () => free(600), down = () => hold(), up = () => free(2500);
    el.addEventListener("mouseenter", enter); el.addEventListener("mouseleave", leave);
    el.addEventListener("touchstart", down, { passive: true }); el.addEventListener("touchend", up);
    el.addEventListener("pointerdown", down); el.addEventListener("pointerup", up);
    el.addEventListener("scroll", onScroll, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(resume); el.removeEventListener("mouseenter", enter); el.removeEventListener("mouseleave", leave); el.removeEventListener("touchstart", down); el.removeEventListener("touchend", up); el.removeEventListener("pointerdown", down); el.removeEventListener("pointerup", up); el.removeEventListener("scroll", onScroll); };
  }, []);

  const go = (dir: 1 | -1) => {
    const el = ref.current; if (!el) return;
    paused.current = true;
    el.scrollBy({ left: dir * 280, behavior: "smooth" });
    window.setTimeout(() => { paused.current = false; }, 3000);
  };

  return (
    <section aria-label="Hasil trading pembuat" className="flex flex-col gap-4">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-fg">Hasil pembuatnya sendiri</h2>
        <p className="mx-auto mt-1 max-w-2xl">Terminal ini dipakai untuk trading oleh pembuatnya. Ini kartu hasil dari akun pribadinya, apa adanya. Bergeser sendiri; sentuh untuk menghentikan dan geser sesukamu.</p>
      </div>
      <div className="relative">
        <ul ref={ref} className="-mx-5 flex gap-4 overflow-x-auto px-5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[...CARDS, ...CARDS].map((c, i) => (
            <li key={`${c.src}-${i}`} aria-hidden={i >= CARDS.length || undefined} className="relative w-[230px] shrink-0 sm:w-[260px]">
              <Image src={`/cuan/${c.src}.webp`} alt={i >= CARDS.length ? "" : c.alt} width={c.w} height={c.h} sizes="260px" unoptimized className="h-auto w-full rounded-2xl border border-line" />
              <span className="absolute left-3 top-3 rounded-full bg-canvas/80 px-2 py-0.5 text-[10.5px] font-semibold text-fg-dim backdrop-blur">{c.tag}</span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => go(-1)} aria-label="Geser ke kiri" className="absolute left-1 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-canvas/85 text-fg backdrop-blur sm:flex">‹</button>
        <button type="button" onClick={() => go(1)} aria-label="Geser ke kanan" className="absolute right-1 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-canvas/85 text-fg backdrop-blur sm:flex">›</button>
      </div>
      <p className="mx-auto max-w-3xl rounded-2xl border border-warn/30 bg-warn/5 px-4 py-3 text-center text-[12.5px] leading-relaxed">
        <b className="text-fg">Baca ini dulu.</b> Ini hasil pribadi pembuat, bukan hasil pengguna AQUANT CORE, dan masa lalu tidak menjamin hasil berikutnya. Persentase di kartu futures dihitung dari margin dengan leverage tinggi; hanya kartu yang dipilih pembuat yang ditampilkan, bukan seluruh trade. Untung besar berarti rugi besar pula bila arah salah, dan banyak trader kehilangan seluruh modalnya. Hanya trading dengan uang yang siap hilang.
      </p>
    </section>
  );
}
