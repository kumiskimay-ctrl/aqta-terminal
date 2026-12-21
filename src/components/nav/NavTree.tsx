"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { isParent, locate, navFor, type NavCategory, type NavEntry, type NavLink, type NavLocation, type NavParent } from "@/lib/nav";
import { useNav } from "./NavContext";

export function NavAnchor({ link, active, nested, onNavigate }: { link: NavLink; active: boolean; nested?: boolean; onNavigate?: () => void }) {
  const Icon = link.icon;
  return (
    <Link
      href={link.href}
      title={link.desc}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`group flex items-center gap-2.5 rounded-lg px-2.5 text-fg-dim outline-none transition hover:bg-raised hover:text-fg focus-visible:ring-2 focus-visible:ring-tick aria-[current=page]:bg-raised aria-[current=page]:text-fg aria-[current=page]:shadow-[inset_2px_0_0_var(--color-tick)] ${nested ? "h-8 text-[12.5px]" : "h-9 text-[13px]"}`}
    >
      {Icon && <Icon size={16} aria-hidden className="shrink-0 group-aria-[current=page]:text-tick" />}
      <span className="min-w-0 flex-1 truncate">{link.label}</span>
    </Link>
  );
}

function ParentBlock({ parent, loc, open, onToggle, expandAll, onNavigate }: { parent: NavParent; loc: NavLocation; open: boolean; onToggle: (id: string) => void; expandAll: boolean; onNavigate?: () => void }) {
  const Icon = parent.icon;
  const active = loc.parentId === parent.id;
  const children = (
    <ul id={`nav-${parent.id}`} className={expandAll ? "flex flex-col gap-0.5" : "ml-[1.15rem] mt-0.5 flex flex-col gap-0.5 border-l border-line pl-2"}>
      {parent.children.map((c) => (
        <li key={c.id}>
          <NavAnchor link={c} nested active={loc.linkId === c.id} onNavigate={onNavigate} />
        </li>
      ))}
    </ul>
  );
  if (expandAll)
    return (
      <li>
        <p className="flex h-8 items-center gap-2.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-fg-faint">
          <Icon size={14} aria-hidden />
          {parent.label}
        </p>
        {children}
      </li>
    );
  return (
    <li>
      <button
        type="button"
        onClick={() => onToggle(parent.id)}
        aria-expanded={open}
        aria-controls={`nav-${parent.id}`}
        className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] outline-none transition hover:bg-raised hover:text-fg focus-visible:ring-2 focus-visible:ring-tick ${active ? "text-fg" : "text-fg-dim"}`}
      >
        <Icon size={16} aria-hidden className={`shrink-0 ${active ? "text-tick" : ""}`} />
        <span className="min-w-0 flex-1 truncate">{parent.label}</span>
        <ChevronDown size={14} aria-hidden className={`shrink-0 text-fg-faint transition ${open ? "" : "-rotate-90"}`} />
      </button>
      {open && children}
    </li>
  );
}

/** Daftar entri satu kategori. `expandAll` dipakai flyout rail: semua grup langsung terbuka. */
export function EntryList({ entries, loc, open, onToggle, expandAll = false, onNavigate }: { entries: NavEntry[]; loc: NavLocation; open: string[]; onToggle: (id: string) => void; expandAll?: boolean; onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {entries.map((e) =>
        isParent(e) ? (
          <ParentBlock key={e.id} parent={e} loc={loc} open={open.includes(e.id)} onToggle={onToggle} expandAll={expandAll} onNavigate={onNavigate} />
        ) : (
          <li key={e.id}>
            <NavAnchor link={e} active={loc.linkId === e.id} onNavigate={onNavigate} />
          </li>
        ),
      )}
    </ul>
  );
}

function CategorySection({ cat, loc, open, onToggle, onNavigate }: { cat: NavCategory; loc: NavLocation; open: string[]; onToggle: (id: string) => void; onNavigate?: () => void }) {
  const Icon = cat.icon;
  const isOpen = open.includes(cat.id);
  const active = loc.catId === cat.id;
  return (
    <section>
      <button
        type="button"
        onClick={() => onToggle(cat.id)}
        aria-expanded={isOpen}
        aria-controls={`nav-${cat.id}`}
        className={`flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[11.5px] font-semibold uppercase tracking-wider outline-none transition hover:text-fg focus-visible:ring-2 focus-visible:ring-tick ${active ? "text-fg" : "text-fg-faint"}`}
      >
        <Icon size={16} aria-hidden className={`shrink-0 ${active ? "text-tick" : ""}`} />
        <span className="min-w-0 flex-1 truncate">{cat.label}</span>
        <ChevronDown size={14} aria-hidden className={`shrink-0 transition ${isOpen ? "" : "-rotate-90"}`} />
      </button>
      {isOpen && (
        <div id={`nav-${cat.id}`} className="pb-1.5">
          <EntryList entries={cat.entries} loc={loc} open={open} onToggle={onToggle} onNavigate={onNavigate} />
        </div>
      )}
    </section>
  );
}

/** Menu bertingkat dengan kategori yang bisa dilipat. Dipakai di sidebar lebar dan drawer HP. */
export function NavTree({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const tab = useSearchParams().get("tab");
  const { open, toggleOpen, revealOnly, resetEpoch } = useNav();
  const loc = useMemo(() => locate(pathname, tab), [pathname, tab]);

  // Saat berpindah halaman (atau menu diatur ulang), hanya kategori dan grup berisi halaman aktif yang terbuka.
  useEffect(() => {
    revealOnly([loc.catId, loc.parentId].filter((x): x is string => !!x));
  }, [loc.catId, loc.parentId, revealOnly, resetEpoch]);

  return (
    <div className="flex flex-col gap-0.5">
      {navFor(pathname).map((cat) => (
        <CategorySection key={cat.id} cat={cat} loc={loc} open={open} onToggle={toggleOpen} onNavigate={onNavigate} />
      ))}
    </div>
  );
}
