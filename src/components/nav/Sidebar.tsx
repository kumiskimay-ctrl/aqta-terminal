"use client";

import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LogoMark, LogoWordmark } from "@/components/Logo";
import { locate, navFor, type NavCategory } from "@/lib/nav";
import { ECO_META, ecoOfPath } from "@/lib/ecosystem";
import { AccountMenu } from "./AccountMenu";
import { EcoSwitch } from "./EcoSwitch";
import { useNav } from "./NavContext";
import { EntryList, NavTree } from "./NavTree";
import { useModKey, useWide } from "./useNavHooks";

interface Tip {
  label: string;
  top: number;
}
interface Fly {
  cat: NavCategory;
  top: number;
  /** Halaman saat flyout dibuka; flyout menghilang sendiri begitu pengguna berpindah halaman. */
  at: string;
}

/** Posisi atas flyout: sejajar tombolnya, tetapi cukup tinggi untuk memuat menu atau bisa di-scroll. */
const flyTop = (top: number) => Math.max(8, Math.min(top, window.innerHeight - 360));

const RAIL_BTN = "grid h-10 w-10 place-items-center rounded-xl text-fg-dim outline-none transition hover:bg-raised hover:text-fg focus-visible:ring-2 focus-visible:ring-tick";

/**
 * Sidebar desktop dan tablet.
 * - Layar lebar: menu bertingkat penuh, bisa diciutkan menjadi rail ikon.
 * - Tablet dan layar sempit: selalu rail ikon; klik kategori membuka flyout berisi seluruh menunya.
 */
export function Sidebar({ email, admin }: { email: string | null; admin?: boolean }) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const { collapsed, toggleCollapsed, setPaletteOpen, open, toggleOpen } = useNav();
  const wide = useWide();
  const mod = useModKey();
  const expanded = wide && !collapsed;
  const loc = useMemo(() => locate(pathname, tab), [pathname, tab]);
  const [tip, setTip] = useState<Tip | null>(null);
  const [flyRaw, setFly] = useState<Fly | null>(null);
  const here = `${pathname}?${tab ?? ""}`;
  const fly = flyRaw && flyRaw.at === here && !expanded ? flyRaw : null;

  useEffect(() => {
    if (!fly) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFly(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fly]);

  const showTip = useCallback((label: string | null, el?: HTMLElement) => {
    if (!label || !el) return setTip(null);
    const r = el.getBoundingClientRect();
    setTip({ label, top: r.top + r.height / 2 });
  }, []);
  const tipProps = (label: string) => ({
    onMouseEnter: (e: React.MouseEvent<HTMLElement>) => showTip(label, e.currentTarget),
    onFocus: (e: React.FocusEvent<HTMLElement>) => showTip(label, e.currentTarget),
    onMouseLeave: () => showTip(null),
    onBlur: () => showTip(null),
  });

  return (
    <aside aria-label="Sidebar" className={`hidden shrink-0 flex-col border-r border-line bg-panel/80 transition-[width] duration-200 md:flex ${expanded ? "w-64" : "w-16"}`}>
      <div className={`flex h-14 shrink-0 items-center ${expanded ? "justify-between pl-4 pr-2" : "justify-center"}`}>
        <Link href={ECO_META[ecoOfPath(pathname)].home} className="flex items-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-tick" aria-label="AQUANT LABS, ke beranda">
          <LogoMark size={expanded ? 32 : 36} className="drop-shadow-[0_6px_16px_rgba(0,230,138,0.25)]" />
          {expanded && <LogoWordmark size={14} />}
        </Link>
        {expanded && (
          <button type="button" onClick={toggleCollapsed} aria-label="Ciutkan sidebar" className="grid h-8 w-8 place-items-center rounded-lg text-fg-faint outline-none transition hover:bg-raised hover:text-fg focus-visible:ring-2 focus-visible:ring-tick">
            <PanelLeftClose size={17} aria-hidden />
          </button>
        )}
      </div>

      {expanded ? (
        <div className="space-y-2 px-3 pb-2">
          <EcoSwitch />
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 w-full items-center gap-2 rounded-xl border border-line-strong bg-canvas/50 px-3 text-left text-[13px] text-fg-faint outline-none transition hover:border-tick/50 focus-visible:ring-2 focus-visible:ring-tick"
          >
            <Search size={15} aria-hidden className="shrink-0" />
            <span className="min-w-0 flex-1 truncate">Cari koin, modul, tool…</span>
            <kbd className="kbd">{mod}</kbd>
            <kbd className="kbd">K</kbd>
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1 pb-1">
          <EcoSwitch compact />
          <button type="button" onClick={() => setPaletteOpen(true)} aria-label={`Cari (${mod} K)`} className={RAIL_BTN} {...tipProps(`Cari (${mod} K)`)}>
            <Search size={19} aria-hidden />
          </button>
        </div>
      )}

      <nav aria-label="Navigasi utama" className={`min-h-0 flex-1 overflow-y-auto ${expanded ? "px-2 pb-2" : "px-3 py-1"}`}>
        {expanded ? (
          <NavTree />
        ) : (
          <ul className="flex flex-col items-center gap-1">
            {navFor(pathname).map((cat) => {
              const Icon = cat.icon;
              const active = loc.catId === cat.id;
              const isOpen = fly?.cat.id === cat.id;
              return (
                <li key={cat.id}>
                  <button
                    type="button"
                    aria-label={cat.label}
                    aria-haspopup="true"
                    aria-expanded={isOpen}
                    {...tipProps(cat.label)}
                    onClick={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      setTip(null);
                      setFly(isOpen ? null : { cat, top: r.top, at: here });
                    }}
                    className={`${RAIL_BTN} ${active || isOpen ? "bg-raised text-fg shadow-[inset_2px_0_0_var(--color-tick)]" : ""}`}
                  >
                    <Icon size={19} aria-hidden className={active ? "text-tick" : ""} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      <div className="shrink-0 space-y-1 border-t border-line p-2">
        {!expanded && wide && (
          <div className="flex justify-center">
            <button type="button" onClick={toggleCollapsed} aria-label="Lebarkan sidebar" className={RAIL_BTN} {...tipProps("Lebarkan sidebar")}>
              <PanelLeftOpen size={19} aria-hidden />
            </button>
          </div>
        )}
        <AccountMenu email={email} admin={admin} expanded={expanded} onTip={showTip} />
        {expanded && <p className="px-2 pb-1 pt-0.5 text-[10.5px] leading-snug text-fg-faint">Data: API publik gratis. Bukan saran investasi.</p>}
      </div>

      {tip && !fly && (
        <div role="tooltip" className="pointer-events-none fixed left-[4.25rem] z-[70] -translate-y-1/2 whitespace-nowrap rounded-lg border border-line-strong bg-raised px-2.5 py-1.5 text-[12px] shadow-[0_8px_24px_rgb(3_8_14/0.5)]" style={{ top: tip.top }}>
          {tip.label}
        </div>
      )}

      {fly && (
        <>
          <div aria-hidden className="fixed inset-0 z-40" onClick={() => setFly(null)} />
          <div
            className="fixed left-[4.25rem] z-50 w-72 overflow-y-auto rounded-xl border border-line-strong bg-panel p-2 shadow-[0_20px_48px_rgb(3_8_14/0.65)]"
            style={{ top: flyTop(fly.top), maxHeight: `calc(100dvh - ${flyTop(fly.top)}px - 0.5rem)` }}
          >
            <p className="px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">{fly.cat.label}</p>
            <EntryList entries={fly.cat.entries} loc={loc} open={open} onToggle={toggleOpen} expandAll onNavigate={() => setFly(null)} />
          </div>
        </>
      )}
    </aside>
  );
}
