"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { ECO_META, isStocksPath } from "@/lib/ecosystem";
import { MODULES, moduleFor } from "@/lib/modules";
import { useTerminal } from "@/lib/store";
import { TOOLS } from "@/lib/tools";
import { GlobalStrip } from "./GlobalStrip";
import { CommandPalette } from "./nav/CommandPalette";
import { MobileNav } from "./nav/MobileNav";
import { NavProvider, useNav } from "./nav/NavContext";
import { Sidebar } from "./nav/Sidebar";
import { useModKey } from "./nav/useNavHooks";

const LEADER_TIMEOUT_MS = 1500;

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const fmt = (timeZone: string, seconds: boolean) =>
    now
      ? new Intl.DateTimeFormat("en-GB", {
          timeZone,
          hour: "2-digit",
          minute: "2-digit",
          second: seconds ? "2-digit" : undefined,
          hour12: false,
        }).format(now)
      : "--:--";
  return (
    <div className="hidden shrink-0 items-baseline gap-3 font-mono text-[11.5px] text-fg-dim xl:flex">
      <span>
        WIB <span className="text-fg">{fmt("Asia/Jakarta", true)}</span>
      </span>
      <span>
        UTC <span className="text-fg">{fmt("UTC", false)}</span>
      </span>
    </div>
  );
}

export function TerminalShell({ children, email, admin }: { children: ReactNode; email: string | null; admin?: boolean }) {
  return (
    <NavProvider>
      <Shell email={email} admin={admin}>{children}</Shell>
    </NavProvider>
  );
}

function Shell({ children, email, admin }: { children: ReactNode; email: string | null; admin?: boolean }) {
  const { message, run } = useTerminal();
  const { paletteOpen, setPaletteOpen } = useNav();
  const mod = useModKey();
  const pathname = usePathname();
  const router = useRouter();
  const stocks = isStocksPath(pathname);
  const current = stocks ? { name: ECO_META.stocks.label, desc: ECO_META.stocks.tagline } : moduleFor(pathname);

  const [leader, setLeader] = useState(false);
  const leaderRef = useRef(false);
  const leaderTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const arm = (on: boolean) => {
      leaderRef.current = on;
      setLeader(on);
      clearTimeout(leaderTimer.current);
      if (on) leaderTimer.current = setTimeout(() => arm(false), LEADER_TIMEOUT_MS);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === "k") {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (leaderRef.current) {
        arm(false);
        const tool = TOOLS.find((t) => t.key === key);
        if (tool) {
          e.preventDefault();
          run({ type: "open", toolId: tool.id });
        }
        return;
      }
      if (key === "/") {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (key === "g" && !isStocksPath(window.location.pathname)) arm(true);
      else if (isStocksPath(window.location.pathname)) return; // pintasan modul dan ticker khusus ekosistem Crypto
      else if (key === "[") run({ type: "cycle", dir: -1 });
      else if (key === "]") run({ type: "cycle", dir: 1 });
      else if (/^[0-9]$/.test(key)) {
        const m = MODULES[key === "0" ? 9 : Number(key) - 1];
        if (m) router.push(m.href);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(leaderTimer.current);
    };
  }, [run, router, setPaletteOpen]);

  return (
    <div className="flex h-dvh">
      {/* Sidebar desktop dan tablet: menu bertingkat, rail ikon, profil dan pengaturan di dasar */}
      <Suspense fallback={<aside aria-hidden className="hidden w-16 shrink-0 border-r border-line bg-panel/80 md:block xl:w-64" />}>
        <Sidebar email={email} admin={admin} />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-canvas/70 px-3 backdrop-blur-xl sm:gap-3 sm:px-4">
          <Link href="/" className="shrink-0 md:hidden" aria-label="AQUANT LABS">
            <LogoMark size={32} />
          </Link>
          <div className="hidden min-w-0 shrink-0 md:block lg:w-auto">
            <p className="text-[11px] leading-none text-fg-dim">{current.desc}</p>
            <h1 className="mt-0.5 text-[15px] font-semibold leading-none tracking-tight">{current.name}</h1>
          </div>
          <div className="min-w-0 flex-1" />
          <div className="hidden items-baseline gap-3 sm:flex">
            <Clock />
          </div>
          <button type="button" onClick={() => setPaletteOpen(true)} aria-label="Cari" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-fg-dim transition hover:bg-raised hover:text-fg md:hidden">
            <Search size={19} aria-hidden />
          </button>
        </header>

        {!stocks && <GlobalStrip />}

        <main className="min-h-0 flex-1 overflow-y-auto pb-20 md:pb-0">
          {children}
          <p className="px-4 py-3 text-[11px] text-fg-faint lg:hidden">
            <a href="https://www.coingecko.com" target="_blank" rel="noreferrer">Data kripto oleh CoinGecko</a>
          </p>
        </main>

        <footer className="hidden h-7 shrink-0 items-center justify-between gap-4 border-t border-line bg-panel/60 px-4 text-[11.5px] text-fg-dim lg:flex">
          <p role="status" aria-live="polite" className="min-w-0 truncate">
            {leader ? (
              <span className="text-tick">g ditekan, lanjutkan dengan huruf tool</span>
            ) : (
              (message ?? "")
            )}
          </p>
          <ul className="flex shrink-0 items-center gap-4">
            <li><a href="https://www.coingecko.com" target="_blank" rel="noreferrer" className="hover:text-fg">Data kripto oleh CoinGecko</a></li>
            <li className="flex items-center gap-1">
              <kbd className="kbd">{mod}</kbd>
              <kbd className="kbd">K</kbd>
              <span className="ml-0.5">cari</span>
            </li>
            {!stocks && <><li className="flex items-center gap-1">
              <kbd className="kbd">1</kbd>
              <kbd className="kbd">0</kbd>
              <span className="ml-0.5">modul</span>
            </li>
            <li className="flex items-center gap-1">
              <kbd className="kbd">[</kbd>
              <kbd className="kbd">]</kbd>
              <span className="ml-0.5">ganti ticker</span>
            </li></>}
          </ul>
        </footer>
      </div>

      {/* Navigasi bawah dan drawer untuk HP */}
      <Suspense fallback={null}>
        <MobileNav email={email} admin={admin} />
      </Suspense>

      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}
