"use client";

import { Bell, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocal } from "@/lib/useLocal";
import { pushIsOn, pushSyncAlerts } from "@/lib/pushClient";
import { ALERTS_KEY, STOCK_ALERTS_KEY, type PriceAlert } from "./Alerts";

/** Pemantau alert harga global: berjalan di semua halaman terminal selama ada alert aktif. */
export function AlertWatcher() {
  const [alerts, setAlerts] = useLocal<PriceAlert[]>(ALERTS_KEY, []);
  const [stock, setStock] = useLocal<PriceAlert[]>(STOCK_ALERTS_KEY, []);
  const sref = useRef(stock);
  sref.current = stock;
  const stockKey = stock.filter((a) => !a.hit).map((a) => `${a.id}`).join(",");
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const ref = useRef(alerts);
  ref.current = alerts;
  const activeKey = alerts.filter((a) => !a.hit).map((a) => `${a.id}`).join(",");

  useEffect(() => { void pushSyncAlerts(); }, [activeKey, stockKey]);

  useEffect(() => {
    if (!stockKey) return;
    let alive = true;
    const tick = async () => {
      const active = sref.current.filter((a) => !a.hit);
      if (!active.length) return;
      try {
        const res = await fetch(`/api/stocks/prices?codes=${[...new Set(active.map((a) => a.coin))].join(",")}`);
        if (!res.ok || !alive) return;
        const { prices } = (await res.json()) as { prices: Record<string, number | null> };
        const fired: PriceAlert[] = [];
        for (const a of active) { const p = prices[a.coin]; if (p != null && (a.dir === "above" ? p >= a.price : p <= a.price)) fired.push({ ...a, hit: Date.now(), hitPrice: p }); }
        if (!fired.length) return;
        setStock((cur) => cur.map((a) => fired.find((f) => f.id === a.id) ?? a));
        for (const a of fired) {
          const text = `${a.coin} ${a.dir === "above" ? "naik ke ≥" : "turun ke ≤"} Rp${a.price} (harga Rp${a.hitPrice})`;
          setToasts((t) => [...t, { id: a.id, text }]);
          if (!pushIsOn() && typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Alert harga saham AQUANT CORE", { body: text, tag: `alert-${a.id}` });
        }
      } catch { /* coba lagi pada putaran berikutnya */ }
    };
    void tick();
    const id = setInterval(tick, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, [stockKey, setStock]);

  useEffect(() => {
    if (!activeKey) return;
    let alive = true;
    const tick = async () => {
      const active = ref.current.filter((a) => !a.hit);
      if (!active.length) return;
      const coins = [...new Set(active.map((a) => a.coin))].join(",");
      try {
        const res = await fetch(`/api/analyst/prices?coins=${coins}`);
        if (!res.ok || !alive) return;
        const { prices } = (await res.json()) as { prices: Record<string, number | null> };
        const fired: PriceAlert[] = [];
        for (const a of active) {
          const p = prices[a.coin];
          if (p == null) continue;
          if (a.dir === "above" ? p >= a.price : p <= a.price) fired.push({ ...a, hit: Date.now(), hitPrice: p });
        }
        if (!fired.length) return;
        setAlerts((cur) => cur.map((a) => fired.find((f) => f.id === a.id) ?? a));
        for (const a of fired) {
          const text = `${a.coin} ${a.dir === "above" ? "naik ke ≥" : "turun ke ≤"} ${a.price} (harga ${a.hitPrice})`;
          setToasts((t) => [...t, { id: a.id, text }]);
          if (!pushIsOn() && typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Alert harga AQUANT CORE", { body: text, tag: `alert-${a.id}` });
        }
      } catch {
        /* coba lagi pada putaran berikutnya */
      }
    };
    void tick();
    const id = setInterval(tick, 20_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [activeKey, setAlerts]);

  if (!toasts.length) return null;
  return (
    <div className="fixed top-16 right-3 z-[60] flex w-[min(92vw,22rem)] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="panel flex items-start gap-3 border-tick/50 px-3.5 py-3 shadow-xl">
          <Bell className="mt-0.5 size-4 shrink-0 text-tick" aria-hidden />
          <p className="min-w-0 flex-1 text-[12.5px]">{t.text}</p>
          <button type="button" aria-label="Tutup" className="text-fg-dim hover:text-fg" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><X className="size-4" aria-hidden /></button>
        </div>
      ))}
    </div>
  );
}
