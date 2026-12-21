"use client";

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

const KEY = "aqta:nav:v1";

// Preferensi ciut/lebar disimpan di browser lewat store kecil, supaya terbaca tanpa setState di dalam effect.
const listeners = new Set<() => void>();
let memory = false;
const readCollapsed = (): boolean => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as { collapsed?: unknown } | null;
    return typeof s?.collapsed === "boolean" ? s.collapsed : memory;
  } catch {
    return memory;
  }
};
const writeCollapsed = (v: boolean) => {
  memory = v;
  try {
    localStorage.setItem(KEY, JSON.stringify({ collapsed: v }));
  } catch {}
  listeners.forEach((l) => l());
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
};

interface NavState {
  /** Sidebar diciutkan menjadi rail ikon (hanya berlaku di layar lebar) */
  collapsed: boolean;
  toggleCollapsed: () => void;
  /** Id kategori dan grup yang sedang terbuka (hanya selama sesi; yang disimpan cuma preferensi ciut/lebar) */
  open: string[];
  toggleOpen: (id: string) => void;
  /** Buka hanya kategori dan grup berisi halaman aktif, tutup sisanya */
  revealOnly: (ids: string[]) => void;
  /** Naik setiap kali pengguna meminta "Atur ulang menu" */
  resetEpoch: number;
  resetOpen: () => void;
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;
}

const Ctx = createContext<NavState | null>(null);

export function useNav(): NavState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useNav harus dipakai di dalam NavProvider");
  return v;
}

/** Status navigasi: sidebar ciut atau lebar (disimpan di browser), grup yang terbuka, dan command palette. */
export function NavProvider({ children }: { children: ReactNode }) {
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const [open, setOpen] = useState<string[]>(["overview"]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [resetEpoch, setResetEpoch] = useState(0);

  const toggleCollapsed = useCallback(() => writeCollapsed(!readCollapsed()), []);
  const toggleOpen = useCallback((id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id])), []);
  const revealOnly = useCallback((ids: string[]) => setOpen((o) => (o.length === ids.length && ids.every((i) => o.includes(i)) ? o : ids)), []);
  const resetOpen = useCallback(() => setResetEpoch((n) => n + 1), []);

  const value = useMemo(
    () => ({ collapsed, toggleCollapsed, open, toggleOpen, revealOnly, resetEpoch, resetOpen, paletteOpen, setPaletteOpen }),
    [collapsed, toggleCollapsed, open, toggleOpen, revealOnly, resetEpoch, resetOpen, paletteOpen],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
