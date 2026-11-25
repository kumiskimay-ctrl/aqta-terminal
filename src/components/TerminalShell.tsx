"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { shortAddress } from "@/lib/assets";
import { MODULES, moduleFor } from "@/lib/modules";
import { useTerminal } from "@/lib/store";
import { TOOLS } from "@/lib/tools";
import { CommandBar } from "./CommandBar";
import { GlobalStrip } from "./GlobalStrip";
import { Icon } from "./icons";

const LEADER_TIMEOUT_MS = 1500;
const MOBILE_TABS = [0, 1, 2, 5];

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

function UserMenu({ email }: { email: string | null }) {
  const [open, setOpen] = useState(false);
  if (!email) return null;
  const initial = email[0]?.toUpperCase() ?? "?";
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Akun"
        className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-wallet/80 to-violet/80 text-[12px] font-bold text-canvas"
      >
        {initial}
      </button>
      {open && (
        <>
          <div aria-hidden className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="panel absolute right-0 top-10 z-50 w-64 p-3">
            <p className="text-[11px] text-fg-dim">Masuk sebagai</p>
            <p className="truncate font-medium">{email}</p>
            <form action="/api/auth/logout" method="post" className="mt-3">
              <button type="submit" className="btn w-full">
                <Icon name="logout" size={16} />
                Keluar
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}

export function TerminalShell({ children, email }: { children: ReactNode; email: string | null }) {
  const { state, asset, message, run } = useTerminal();
  const pathname = usePathname();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [mod, setMod] = useState("Ctrl");
  const [sheet, setSheet] = useState(false);
  const current = moduleFor(pathname);

  const [leader, setLeader] = useState(false);
  const leaderRef = useRef(false);
  const leaderTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setMod("⌘");
  }, []);

  useEffect(() => setSheet(false), [pathname]);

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
  }, [run, router]);

  const isActive = (href: string) => current.href === href;

  return (
    <div className="flex h-dvh">
      {/* Sidebar desktop */}
      <aside className="hidden w-16 shrink-0 flex-col border-r border-line bg-panel/60 backdrop-blur lg:flex xl:w-56">
        <Link href="/" className="flex h-14 items-center gap-2.5 px-4">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-tick to-tick-2 font-mono text-[13px] font-bold text-canvas shadow-[0_6px_20px_-6px_var(--color-tick)]">
            A
          </span>
          <span className="hidden text-[15px] font-semibold tracking-tight xl:block">
            AQTA <span className="font-normal text-fg-dim">Terminal</span>
          </span>
        </Link>
        <nav aria-label="Modul" className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 py-2">
          {MODULES.map((m, i) => (
            <Link
              key={m.href}
              href={m.href}
              title={m.name}
              aria-current={isActive(m.href) ? "page" : undefined}
              className="group flex h-10 items-center gap-3 rounded-xl px-3 text-fg-dim transition hover:bg-raised hover:text-fg aria-[current=page]:bg-raised aria-[current=page]:text-fg aria-[current=page]:shadow-[inset_2px_0_0_var(--color-tick)]"
            >
              <Icon name={m.icon} className="shrink-0 group-aria-[current=page]:text-tick" />
              <span className="hidden min-w-0 flex-1 truncate xl:block">{m.name}</span>
              <kbd className="kbd hidden xl:inline-flex">{(i + 1) % 10}</kbd>
            </Link>
          ))}
        </nav>
        <div className="hidden border-t border-line p-3 text-[11px] text-fg-faint xl:block">
          Data: API publik gratis. Bukan saran investasi.
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-canvas/70 px-3 backdrop-blur-xl sm:gap-3 sm:px-4">
          <Link
            href="/"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-tick to-tick-2 font-mono text-[13px] font-bold text-canvas lg:hidden"
          >
            A
          </Link>
          <div className="hidden min-w-0 shrink-0 md:block lg:w-auto">
            <p className="text-[11px] leading-none text-fg-dim">{current.desc}</p>
            <h1 className="mt-0.5 text-[15px] font-semibold leading-none tracking-tight">{current.name}</h1>
          </div>
          <div className="min-w-0 flex-1 md:px-4">
            <CommandBar inputRef={inputRef} mod={mod} />
          </div>
          <div className="hidden items-baseline gap-3 sm:flex">
            <span className="flex items-baseline gap-2">
              <span className="font-mono text-[12.5px] font-semibold text-tick">{asset.symbol}</span>
              {state.wallet && (
                <span className="font-mono text-[11.5px] text-wallet">{shortAddress(state.wallet)}</span>
              )}
            </span>
            <Clock />
          </div>
          <UserMenu email={email} />
        </header>

        <GlobalStrip />

        <main className="min-h-0 flex-1 overflow-y-auto pb-20 lg:pb-0">{children}</main>

        <footer className="hidden h-7 shrink-0 items-center justify-between gap-4 border-t border-line bg-panel/60 px-4 text-[11.5px] text-fg-dim lg:flex">
          <p role="status" aria-live="polite" className="min-w-0 truncate">
            {leader ? (
              <span className="text-tick">g ditekan, lanjutkan dengan huruf tool</span>
            ) : (
              (message ?? `Tekan ${mod} K, lalu ketik ticker, nama koin, atau alamat 0x.`)
            )}
          </p>
          <ul className="flex shrink-0 items-center gap-4">
            <li className="flex items-center gap-1">
              <kbd className="kbd">{mod}</kbd>
              <kbd className="kbd">K</kbd>
              <span className="ml-0.5">perintah</span>
            </li>
            <li className="flex items-center gap-1">
              <kbd className="kbd">1</kbd>
              <kbd className="kbd">0</kbd>
              <span className="ml-0.5">modul</span>
            </li>
            <li className="flex items-center gap-1">
              <kbd className="kbd">[</kbd>
              <kbd className="kbd">]</kbd>
              <span className="ml-0.5">ganti ticker</span>
            </li>
          </ul>
        </footer>
      </div>

      {/* Navigasi bawah untuk HP dan tablet */}
      <nav
        aria-label="Modul utama"
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/85 backdrop-blur-xl lg:hidden"
      >
        <div className="mx-auto grid h-16 max-w-xl grid-cols-5">
          {MOBILE_TABS.map((i) => {
            const m = MODULES[i];
            return (
              <Link
                key={m.href}
                href={m.href}
                aria-current={isActive(m.href) ? "page" : undefined}
                className="flex flex-col items-center justify-center gap-1 text-[10.5px] text-fg-dim aria-[current=page]:text-tick"
              >
                <Icon name={m.icon} size={20} />
                {m.short}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-expanded={sheet}
            className={`flex flex-col items-center justify-center gap-1 text-[10.5px] ${
              MOBILE_TABS.some((i) => isActive(MODULES[i].href)) ? "text-fg-dim" : "text-tick"
            }`}
          >
            <Icon name="menu" size={20} />
            Lainnya
          </button>
        </div>
      </nav>

      {sheet && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Semua modul">
          <div className="absolute inset-0 bg-canvas/70 backdrop-blur-sm" onClick={() => setSheet(false)} />
          <div className="pb-safe absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-line-strong bg-panel p-4">
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" />
            <div className="grid grid-cols-3 gap-2">
              {MODULES.map((m) => (
                <Link
                  key={m.href}
                  href={m.href}
                  aria-current={isActive(m.href) ? "page" : undefined}
                  className="flex flex-col items-center gap-2 rounded-2xl bg-raised px-2 py-4 text-center text-[12px] text-fg-dim aria-[current=page]:text-tick aria-[current=page]:ring-1 aria-[current=page]:ring-tick/50"
                >
                  <Icon name={m.icon} size={22} />
                  {m.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
