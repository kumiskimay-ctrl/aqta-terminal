"use client";

import { Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { LogoMark, LogoWordmark } from "@/components/Logo";
import { ECO_META, ecoOfPath } from "@/lib/ecosystem";
import { locate, navFor } from "@/lib/nav";
import { EcoSwitch } from "./EcoSwitch";
import { AccountPanel } from "./AccountMenu";
import { useNav } from "./NavContext";
import { NavTree } from "./NavTree";
import { useModKey } from "./useNavHooks";

/** Pintasan di bar bawah HP: id kategori, tujuan, dan label pendek. Seluruh menu ada di drawer. */
const BAR: { cat: string; href: string; label: string }[] = [
  { cat: "overview", href: "/", label: "Home" },
  { cat: "markets", href: "/markets?tab=screener", label: "Pasar" },
  { cat: "derivs", href: "/derivs?tab=overview", label: "Derivatif" },
  { cat: "ai", href: "/analyst?tab=analyst", label: "AI" },
];
const BAR_STOCKS: { cat: string; href: string; label: string }[] = [
  { cat: "s-overview", href: "/stocks?tab=ringkasan", label: "Home" },
  { cat: "s-markets", href: "/stocks?tab=screener", label: "Pasar" },
  { cat: "s-research", href: "/stocks?tab=peluang", label: "Riset" },
  { cat: "s-roadmap", href: "/stocks?tab=modul", label: "Modul" },
];

/** Navigasi HP: bar bawah dengan empat pintasan, dan drawer berisi seluruh menu, pencarian, serta akun. */
export function MobileNav({ email, admin }: { email: string | null; admin?: boolean }) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const { setPaletteOpen } = useNav();
  const mod = useModKey();
  const loc = useMemo(() => locate(pathname, tab), [pathname, tab]);
  const eco = ecoOfPath(pathname);
  const bar = eco === "stocks" ? BAR_STOCKS : BAR;
  const nav = navFor(pathname);
  // Drawer terbuka untuk satu halaman saja; berpindah halaman menutupnya tanpa efek tambahan.
  const here = `${pathname}?${tab ?? ""}`;
  const [openAt, setOpenAt] = useState<string | null>(null);
  const drawer = openAt === here;
  const setDrawer = (v: boolean) => setOpenAt(v ? here : null);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenAt(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const onBar = bar.some((b) => b.cat === loc.catId);
  const initial = email?.[0]?.toUpperCase();

  return (
    <>
      <nav aria-label="Navigasi bawah" className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-canvas/85 backdrop-blur-xl md:hidden">
        <div className={`mx-auto grid h-16 max-w-xl grid-cols-5`}>
          {bar.map((b) => {
            const cat = nav.find((c) => c.id === b.cat)!;
            const Icon = cat.icon;
            const active = loc.catId === b.cat;
            return (
              <Link key={b.cat} href={b.href} aria-current={active ? "page" : undefined} className="flex flex-col items-center justify-center gap-1 text-[10.5px] text-fg-dim outline-none focus-visible:text-fg aria-[current=page]:text-tick">
                <Icon size={20} aria-hidden />
                {b.label}
              </Link>
            );
          })}
          <button type="button" onClick={() => setDrawer(true)} aria-expanded={drawer} className={`flex flex-col items-center justify-center gap-1 text-[10.5px] outline-none ${loc.catId && !onBar ? "text-tick" : "text-fg-dim"}`}>
            <Menu size={20} aria-hidden />
            Menu
          </button>
        </div>
      </nav>

      {drawer && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu navigasi">
          <div className="absolute inset-0 bg-canvas/70 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[min(22rem,88vw)] flex-col border-r border-line-strong bg-panel">
            <div className="flex h-14 shrink-0 items-center justify-between pl-4 pr-2">
              <Link href={ECO_META[eco].home} onClick={() => setDrawer(false)} className="flex items-center gap-2.5" aria-label="AQUANT CORE, ke beranda">
                <LogoMark size={32} />
                <LogoWordmark size={14} />
              </Link>
              <button type="button" onClick={() => setDrawer(false)} aria-label="Tutup menu" className="grid h-10 w-10 place-items-center rounded-lg text-fg-dim hover:bg-raised hover:text-fg">
                <X size={20} aria-hidden />
              </button>
            </div>
            <div className="space-y-2 px-3 pb-2">
              <EcoSwitch />
              <button
                type="button"
                onClick={() => {
                  setDrawer(false);
                  setPaletteOpen(true);
                }}
                className="flex h-10 w-full items-center gap-2 rounded-xl border border-line-strong bg-canvas/50 px-3 text-left text-[13px] text-fg-faint"
              >
                <Search size={16} aria-hidden />
                <span className="flex-1">Cari koin, modul, tool…</span>
                <span className="sr-only">{mod} K</span>
              </button>
            </div>
            <nav aria-label="Semua menu" className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
              <NavTree onNavigate={() => setDrawer(false)} />
            </nav>
            <details className="shrink-0 border-t border-line p-2 pb-safe">
              <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-xl p-1.5 [&::-webkit-details-marker]:hidden">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-wallet/80 to-violet/80 text-[12px] font-bold text-canvas">{initial ?? "•"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium">{email ?? "Pengaturan"}</span>
                  <span className="block text-[11px] text-fg-faint">Profil & pengaturan</span>
                </span>
              </summary>
              <div className="pt-1">
                <AccountPanel email={email} admin={admin} onDone={() => setDrawer(false)} />
              </div>
            </details>
          </div>
        </div>
      )}
    </>
  );
}
