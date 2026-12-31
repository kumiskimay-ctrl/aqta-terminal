"use client";

import { useState } from "react";
import { publicSource } from "@/lib/sourceLabel";
import { DataTable, Panel, useApi, type Column } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { Field, fmt, num } from "./shared";

export interface PriceAlert {
  id: number;
  coin: string;
  dir: "above" | "below";
  price: number;
  created: number;
  hit?: number;
  hitPrice?: number;
}
export const ALERTS_KEY = "aqta:price-alerts:v1"; // JANGAN "aqta:alerts:v1": dipakai LiveFeed untuk pengaturan feed whale (objek)

/** Price alert: dipantau oleh AlertWatcher selama terminal terbuka di browser Anda. */
export function Alerts() {
  const [alerts, setAlerts] = useLocal<PriceAlert[]>(ALERTS_KEY, []);
  const [f, setF] = useState({ coin: "BTC", dir: "above" as "above" | "below", price: "" });
  const coins = [...new Set(alerts.filter((a) => !a.hit).map((a) => a.coin))].sort().join(",");
  const { data } = useApi<{ prices: Record<string, number | null>; source: string; at: number }>(coins ? `/api/analyst/prices?coins=${coins}` : null, 30_000);

  const add = async () => {
    const p = num(f.price);
    const coin = f.coin.trim().toUpperCase().replace(/USDT$/, "");
    if (!p || !coin) return;
    if (typeof Notification !== "undefined" && Notification.permission === "default") await Notification.requestPermission();
    setAlerts((a) => [{ id: Date.now(), coin, dir: f.dir, price: p, created: Date.now() }, ...a]);
    setF({ ...f, price: "" });
  };

  const cols: Column<PriceAlert>[] = [
    { key: "coin", label: "Koin", value: (r) => r.coin, render: (r) => <span className="font-semibold">{r.coin}</span> },
    { key: "cond", label: "Kondisi", value: (r) => r.dir, render: (r) => <span>{r.dir === "above" ? "naik ke ≥" : "turun ke ≤"} <span className="font-mono">{fmt(r.price, 6)}</span></span> },
    { key: "now", label: "Harga kini", align: "right", value: (r) => data?.prices[r.coin] ?? null, render: (r) => <span className="font-mono">{data?.prices[r.coin] != null ? fmt(data.prices[r.coin]!, 6) : "–"}</span> },
    { key: "st", label: "Status", value: (r) => (r.hit ? 1 : 0), render: (r) => (r.hit ? <span className="text-tick">tercapai {new Date(r.hit).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })} @ {fmt(r.hitPrice ?? 0, 6)}</span> : <span className="text-fg-dim">aktif</span>) },
    { key: "del", label: "", value: () => null, render: (r) => <button type="button" className="text-fg-faint hover:text-down" onClick={(e) => { e.stopPropagation(); setAlerts((a) => a.filter((x) => x.id !== r.id)); }}>hapus</button> },
  ];

  return (
    <div className="flex flex-col gap-3">
      <Panel title="Buat alert harga" meta={data ? `harga: ${publicSource(data.source)}` : ""}>
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
          <Field label="Koin" value={f.coin} onChange={(v) => setF({ ...f, coin: v })} />
          <label className="block text-[11.5px] text-fg-dim">
            Kondisi
            <select className="input mt-1 h-9 w-full" value={f.dir} onChange={(e) => setF({ ...f, dir: e.target.value as "above" | "below" })}>
              <option value="above">Harga naik ke ≥</option>
              <option value="below">Harga turun ke ≤</option>
            </select>
          </label>
          <Field label="Harga target" value={f.price} onChange={(v) => setF({ ...f, price: v })} />
          <div className="flex items-end">
            <button type="button" className="btn btn-primary h-9 w-full" onClick={add}>Buat alert</button>
          </div>
        </div>
        <p className="border-t border-line/70 px-4 py-2.5 text-[11px] leading-relaxed text-fg-dim">
          Alert dicek tiap 20 detik selama terminal terbuka di browser ini (tab mana pun). Notifikasi muncul sebagai popup browser dan banner di terminal. Aktifkan "Notifikasi latar belakang" di menu Alert whale supaya alert tetap dikirim walau browser ditutup.
        </p>
      </Panel>
      <Panel title="Daftar alert">
        <DataTable rows={alerts} columns={cols} rowKey={(r) => String(r.id)} empty="Belum ada alert." />
      </Panel>
    </div>
  );
}
