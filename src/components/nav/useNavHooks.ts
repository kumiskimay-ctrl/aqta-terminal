"use client";

import { useSyncExternalStore } from "react";

const WIDE = "(min-width: 1280px)";

/** Layar lebar (xl) tempat sidebar boleh dilebarkan. Di bawahnya sidebar selalu berupa rail ikon. */
export function useWide(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

/** Label tombol pengubah: Ctrl, atau ⌘ di perangkat Apple. */
export function useModKey(): string {
  return useSyncExternalStore(
    () => () => {},
    () => (/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl"),
    () => "Ctrl",
  );
}
