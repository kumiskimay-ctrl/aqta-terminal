"use client";

import { useEffect, useRef } from "react";
import { CommandBar } from "@/components/CommandBar";
import { useModKey } from "./useNavHooks";

/**
 * Command bar yang sudah ada, dibuka sebagai palet di tengah layar (Ctrl/⌘ K atau tombol cari di menu).
 * Palet menutup sendiri saat hasil dipilih, saat Esc ditekan, atau saat fokus keluar dari kotaknya.
 */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const mod = useModKey();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Pencarian dan perintah">
      <div className="absolute inset-0 bg-canvas/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative mx-auto mt-3 w-full max-w-2xl px-2 sm:mt-[12vh]"
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onClose();
        }}
      >
        <CommandBar inputRef={inputRef} mod={mod} />
      </div>
    </div>
  );
}
