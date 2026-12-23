"use client";

import { BellRing, X } from "lucide-react";
import { useEffect, useState } from "react";
import { DEFAULT_PUSH, PUSH_DISMISS_KEY, pushAutoHeal, pushEnable, pushIsOn, pushSupported } from "@/lib/pushClient";

const SNOOZE = 7 * 86_400_000;

/** Ajakan satu klik untuk mengaktifkan notifikasi. Setelah izin diberikan, semuanya otomatis (langganan dipulihkan sendiri). */
export function PushOnboarding() {
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pushSupported()) return;
    void pushAutoHeal();
    if (Notification.permission !== "default" || pushIsOn()) return;
    try { const t = Number(localStorage.getItem(PUSH_DISMISS_KEY) ?? 0); if (Date.now() - t < SNOOZE) return; } catch { /* tampilkan */ }
    const id = setTimeout(() => setShow(true), 4000);
    return () => clearTimeout(id);
  }, []);

  if (!show) return null;
  const later = () => { try { localStorage.setItem(PUSH_DISMISS_KEY, String(Date.now())); } catch { /* abaikan */ } setShow(false); };
  const enable = async () => {
    setBusy(true);
    const e = await pushEnable(DEFAULT_PUSH);
    setBusy(false);
    if (e) { setMsg(e); return; }
    setShow(false);
  };
  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(92vw,360px)] rounded-2xl border border-tick/30 bg-panel p-4 shadow-2xl" role="dialog" aria-label="Aktifkan notifikasi">
      <button type="button" onClick={later} className="absolute right-2.5 top-2.5 text-fg-faint hover:text-fg" aria-label="Tutup"><X size={16} /></button>
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-tick/15 text-tick"><BellRing size={18} /></span>
        <div className="min-w-0">
          <p className="text-[13.5px] font-semibold">Terima kabar penting otomatis</p>
          <p className="mt-0.5 text-[12px] leading-snug text-fg-dim">Transaksi whale besar, perubahan posisi, kabar influencer, dan alert harga, walau terminal ditutup. Cukup izinkan sekali; setelah itu semuanya jalan sendiri.</p>
          {msg && <p className="mt-1.5 text-[12px] text-warn">{msg}</p>}
          <div className="mt-2.5 flex gap-2">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={enable}>{busy ? "Mengaktifkan..." : "Aktifkan"}</button>
            <button type="button" className="btn" onClick={later}>Nanti</button>
          </div>
        </div>
      </div>
    </div>
  );
}
