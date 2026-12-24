"use client";

import { useMemo, useState } from "react";
import { useIdx } from "./shared";

/** Cari saham dengan kode atau nama perusahaan, lalu langsung buka. `popular` menampilkan saham teramai sebagai tombol. */
export function StockSearch({ onPick, popular = false }: { onPick: (code: string) => void; popular?: boolean }) {
  const { data } = useIdx();
  const [text, setText] = useState("");
  const q = text.trim().toUpperCase();
  const byValue = useMemo(() => [...(data?.rows ?? [])].sort((a, b) => (b.value ?? 0) - (a.value ?? 0)), [data]);
  const matches = q ? [...byValue.filter((r) => r.code.startsWith(q)), ...byValue.filter((r) => !r.code.startsWith(q) && r.name.toUpperCase().includes(q))].slice(0, 8) : [];
  const pick = (code: string) => { setText(""); onPick(code); };

  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex max-w-xl gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const code = matches[0]?.code ?? (/^[A-Z]{4}$/.test(q) ? q : "");
          if (code) pick(code);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ketik kode atau nama saham, mis. BBCA atau Bank Central"
          aria-label="Cari saham"
          autoComplete="off"
          className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-canvas/60 px-3.5 text-[14px] outline-none transition focus:border-tick"
        />
        <button type="submit" className="h-11 rounded-xl bg-tick px-5 text-[13.5px] font-semibold text-canvas transition hover:opacity-90">Buka</button>
      </form>
      {q && (
        <ul className="max-w-xl overflow-hidden rounded-xl border border-line bg-surface">
          {matches.map((r) => (
            <li key={r.code}>
              <button type="button" onClick={() => pick(r.code)} className="flex w-full items-baseline gap-3 px-3.5 py-2 text-left transition hover:bg-raised">
                <span className="w-12 shrink-0 font-mono text-[13.5px] font-semibold text-tick">{r.code}</span>
                <span className="truncate text-[13px] text-fg-dim">{r.name}</span>
              </button>
            </li>
          ))}
          {!matches.length && <li className="px-3.5 py-2 text-[12.5px] text-fg-faint">{data ? "Tidak ketemu. Kalau tahu kodenya (4 huruf), tekan Buka." : "Memuat daftar saham..."}</li>}
        </ul>
      )}
      {popular && !q && byValue.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[12px] text-fg-faint">Paling ramai:</span>
          {byValue.slice(0, 10).map((r) => <button key={r.code} type="button" onClick={() => pick(r.code)} className="chip cursor-pointer font-mono">{r.code}</button>)}
        </div>
      )}
    </div>
  );
}
