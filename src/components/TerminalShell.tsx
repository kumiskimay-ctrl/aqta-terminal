"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { shortAddress } from "@/lib/assets";
import { useTerminal } from "@/lib/store";
import { TOOLS } from "@/lib/tools";
import { CommandBar } from "./CommandBar";

/** Modul terminal; urutannya = tombol angka 1 sampai 6. */
const MODULES: { name: string; href: string }[] = [
  { name: "Launchpad", href: "/" },
  { name: "Pasar", href: "/markets" },
  { name: "Derivatif", href: "/derivs" },
  { name: "DeFi & on-chain", href: "/defi" },
  { name: "Wallet", href: "/wallet" },
  { name: "Makro", href: "/macro" },
];

const LEADER_TIMEOUT_MS = 1500;

function Clock() {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const format = (timeZone: string, seconds: boolean) =>
    now
      ? new Intl.DateTimeFormat("en-GB", {
          timeZone,
          hour: "2-digit",
          minute: "2-digit",
          second: seconds ? "2-digit" : undefined,
          hour12: false,
        }).format(now)
      : seconds
        ? "--:--:--"
        : "--:--";

  return (
    <div className="hidden shrink-0 items-baseline gap-3 font-mono text-[11px] text-fg-dim lg:flex">
      <span>
        WIB <span className="text-fg">{format("Asia/Jakarta", true)}</span>
      </span>
      <span>
        UTC <span className="text-fg">{format("UTC", false)}</span>
      </span>
    </div>
  );
}

export function TerminalShell({ children }: { children: ReactNode }) {
  const { state, asset, message, run } = useTerminal();
  const pathname = usePathname();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [mod, setMod] = useState("Ctrl");

  // Leader `g`: tekan g, lalu huruf tool, untuk membuka tanpa lewat command bar.
  const [leader, setLeader] = useState(false);
  const leaderRef = useRef(false);
  const leaderTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setMod("⌘");
  }, []);

  useEffect(() => {
    const arm = (on: boolean) => {
      leaderRef.current = on;
      setLeader(on);
      clearTimeout(leaderTimer.current);
      if (on) leaderTimer.current = setTimeout(() => arm(false), LEADER_TIMEOUT_MS);
    };

    const focusCommand = () => {
      inputRef.current?.focus();
      inputRef.current?.select();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();

      if ((e.ctrlKey || e.metaKey) && key === "k") {
        e.preventDefault();
        focusCommand();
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
        focusCommand();
      } else if (key === "g") arm(true);
      else if (key === "[") run({ type: "cycle", dir: -1 });
      else if (key === "]") run({ type: "cycle", dir: 1 });
      else if (/^[1-9]$/.test(key) && MODULES[Number(key) - 1]) router.push(MODULES[Number(key) - 1].href);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(leaderTimer.current);
    };
  }, [run, router]);

  return (
    <div className="grid h-dvh grid-rows-[auto_auto_minmax(0,1fr)_auto]">
      <header className="relative z-30 grid h-10 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-1 border-b border-line bg-panel px-1.5">
        <Link href="/" className="flex h-6 items-center rounded-md bg-tick px-2 font-mono text-[12px] font-bold text-canvas">
          AQTA
        </Link>

        <div className="min-w-0 px-2">
          <CommandBar inputRef={inputRef} mod={mod} />
        </div>

        <div className="hidden items-baseline gap-3 pr-2 sm:flex">
          <span className="flex items-baseline gap-2">
            <span className="font-mono text-[12px] font-semibold text-tick">{asset.symbol}</span>
            {state.wallet && (
              <span className="font-mono text-[11px] text-wallet">{shortAddress(state.wallet)}</span>
            )}
          </span>
          <Clock />
        </div>
      </header>

      {/* Strip modul: tekan angkanya untuk pindah. */}
      <nav
        aria-label="Modul"
        className="flex h-7 items-center gap-0.5 overflow-x-auto border-b border-line bg-panel px-1.5 text-[11.5px]"
      >
        {MODULES.map((m, i) => (
          <Link
            key={m.href}
            href={m.href}
            aria-current={pathname === m.href ? "page" : undefined}
            className="flex h-5 shrink-0 items-center gap-1.5 rounded-md px-2 text-fg-dim hover:text-fg aria-[current=page]:bg-raised aria-[current=page]:font-semibold aria-[current=page]:text-tick"
          >
            <kbd className="kbd">{i + 1}</kbd>
            {m.name}
          </Link>
        ))}
      </nav>

      <main className="min-h-0 overflow-y-auto">{children}</main>

      <footer className="flex h-6 items-center justify-between gap-4 border-t border-line bg-panel px-3 text-[11px] text-fg-dim">
        <p role="status" aria-live="polite" className="min-w-0 truncate">
          {leader ? (
            <span className="text-tick">g ditekan, lanjutkan dengan huruf tool</span>
          ) : (
            (message ?? `Tekan ${mod} K, lalu ketik ticker atau nama tool.`)
          )}
        </p>
        <ul className="hidden shrink-0 items-center gap-4 md:flex">
          <li className="flex items-center gap-1">
            <kbd className="kbd">{mod}</kbd>
            <kbd className="kbd">K</kbd>
            <span className="ml-0.5">perintah</span>
          </li>
          <li className="flex items-center gap-1">
            <kbd className="kbd">1</kbd>
            <kbd className="kbd">6</kbd>
            <span className="ml-0.5">modul</span>
          </li>
          <li className="flex items-center gap-1">
            <kbd className="kbd">g</kbd>
            <span className="ml-0.5">lalu huruf, buka tool</span>
          </li>
          <li className="flex items-center gap-1">
            <kbd className="kbd">[</kbd>
            <kbd className="kbd">]</kbd>
            <span className="ml-0.5">ganti ticker</span>
          </li>
        </ul>
      </footer>
    </div>
  );
}
