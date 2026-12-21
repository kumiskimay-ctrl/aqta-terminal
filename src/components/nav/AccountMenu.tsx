"use client";

import { LogOut, PanelLeftClose, PanelLeftOpen, RotateCcw, Repeat, Settings, ShieldCheck, FileText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useNav } from "./NavContext";
import { useWide } from "./useNavHooks";

const ITEM = "flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[13px] text-fg-dim outline-none transition hover:bg-raised hover:text-fg focus-visible:ring-2 focus-visible:ring-tick";

/** Isi menu akun: identitas, pengaturan tampilan menu, tautan legal, dan keluar. */
export function AccountPanel({ email, onDone, admin = false }: { email: string | null; onDone?: () => void; admin?: boolean }) {
  const { collapsed, toggleCollapsed, resetOpen } = useNav();
  const wide = useWide();
  return (
    <div className="flex flex-col gap-0.5">
      {email && (
        <div className="px-2.5 pb-2 pt-1">
          <p className="text-[11px] text-fg-dim">Masuk sebagai</p>
          <p className="truncate text-[13px] font-medium">{email}</p>
        </div>
      )}
      <p className="px-2.5 pb-0.5 pt-1 text-[10.5px] font-semibold uppercase tracking-wider text-fg-faint">Pengaturan menu</p>
      {wide && (
        <button type="button" className={ITEM} onClick={() => { toggleCollapsed(); onDone?.(); }}>
          {collapsed ? <PanelLeftOpen size={16} aria-hidden /> : <PanelLeftClose size={16} aria-hidden />}
          {collapsed ? "Lebarkan sidebar" : "Ciutkan sidebar"}
        </button>
      )}
      <button type="button" className={ITEM} onClick={() => { resetOpen(); onDone?.(); }}>
        <RotateCcw size={16} aria-hidden />
        Atur ulang menu
      </button>
      <div className="my-1 border-t border-line" />
      <Link href="/ecosystem" className={ITEM} onClick={onDone}>
        <Repeat size={16} aria-hidden />
        Semua ekosistem
      </Link>
      {admin && (
        <Link href="/admin" className={ITEM} onClick={onDone}>
          <ShieldCheck size={16} aria-hidden />
          Admin: pengguna
        </Link>
      )}
      <Link href="/privacy" className={ITEM} onClick={onDone}>
        <ShieldCheck size={16} aria-hidden />
        Kebijakan privasi
      </Link>
      <Link href="/terms" className={ITEM} onClick={onDone}>
        <FileText size={16} aria-hidden />
        Syarat & ketentuan
      </Link>
      {email && (
        <form action="/api/auth/logout" method="post" className="mt-1 border-t border-line pt-1">
          <button type="submit" className={`${ITEM} hover:text-down`}>
            <LogOut size={16} aria-hidden />
            Keluar
          </button>
        </form>
      )}
    </div>
  );
}

/** Profil dan pengaturan di dasar sidebar. Popover membuka ke atas. */
export function AccountMenu({ email, admin, expanded, onTip }: { email: string | null; admin?: boolean; expanded: boolean; onTip?: (label: string | null, el?: HTMLElement) => void }) {
  const [open, setOpen] = useState(false);
  const initial = email?.[0]?.toUpperCase();
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Profil dan pengaturan"
        onMouseEnter={(e) => !expanded && !open && onTip?.("Profil & pengaturan", e.currentTarget)}
        onFocus={(e) => !expanded && !open && onTip?.("Profil & pengaturan", e.currentTarget)}
        onMouseLeave={() => onTip?.(null)}
        onBlur={() => onTip?.(null)}
        className={`flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left outline-none transition hover:bg-raised focus-visible:ring-2 focus-visible:ring-tick ${expanded ? "" : "justify-center"}`}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-wallet/80 to-violet/80 text-[12px] font-bold text-canvas">
          {initial ?? <Settings size={15} aria-hidden />}
        </span>
        {expanded && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12.5px] font-medium">{email ?? "Pengaturan"}</span>
            <span className="block text-[11px] text-fg-faint">Profil & pengaturan</span>
          </span>
        )}
        {expanded && <Settings size={15} aria-hidden className="shrink-0 text-fg-faint" />}
      </button>
      {open && (
        <>
          <div aria-hidden className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div role="menu" className="panel absolute bottom-full left-0 z-50 mb-2 w-64 p-2" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
            <AccountPanel email={email} admin={admin} onDone={() => setOpen(false)} />
          </div>
        </>
      )}
    </div>
  );
}
