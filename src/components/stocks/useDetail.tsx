"use client";

import { useEffect, useState } from "react";
import type { loadDetail } from "@/server/stockDetail";
import { useIdx } from "./shared";

export type Detail = NonNullable<Awaited<ReturnType<typeof loadDetail>>>;

/** Ambil semua data satu saham dari sistem. `code` kosong = tidak memuat apa pun. */
export function useDetail(code: string) {
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setData(null);
    setError(null);
    if (!/^[A-Z]{4}$/.test(code)) return;
    let alive = true;
    setLoading(true);
    fetch(`/api/stocks/detail?code=${code}`)
      .then(async (r) => {
        if (r.status === 401) { window.location.href = "/login"; return; }
        const b = await r.json();
        if (!alive) return;
        if (!r.ok || b.error) setError(b.error ?? `Permintaan gagal (${r.status})`);
        else setData(b);
      })
      .catch(() => alive && setError("Tidak bisa menghubungi server."))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [code]);
  return { data, error, loading };
}

/** Pemilih kode saham: satu-satunya input yang dibutuhkan pengguna. */
export function CodePicker({ value, onChange, label = "Kode saham" }: { value: string; onChange: (c: string) => void; label?: string }) {
  const { data } = useIdx();
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="block max-w-xs">
      <span className="mb-1 block text-[11.5px] text-fg-dim">{label}</span>
      <input
        list="idx-codes"
        value={text}
        onChange={(e) => {
          const v = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
          setText(v);
          if (v.length === 4 || v === "") onChange(v);
        }}
        placeholder="mis. BBCA"
        aria-label={label}
        className="h-9 w-full rounded-lg border border-line-strong bg-canvas/60 px-2.5 font-mono text-[13px] uppercase outline-none transition focus:border-tick"
      />
      <datalist id="idx-codes">{(data?.rows ?? []).slice(0, 900).map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}</datalist>
    </label>
  );
}
