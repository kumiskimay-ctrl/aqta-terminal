"use client";

import { useState } from "react";
import type { Tool } from "./drawings";

/** Ikon garis 24x24 untuk alat gambar. */
const I: Record<string, string> = {
  cursor: "M5 3l14 8-6 2-2 6z",
  trend: "M4 20 20 4M4 20h.01M20 4h.01",
  ray: "M4 18 20 6M4 18h.01",
  extended: "M2 19 22 5M8 15h.01M16 9h.01",
  hline: "M3 12h18M12 12h.01",
  hray: "M8 12h13M8 12h.01",
  vline: "M12 3v18M12 12h.01",
  channel: "M3 15 15 4M9 20 21 9",
  rect: "M4 6h16v12H4z",
  brush: "M4 20c3 0 4-2 4-4s2-3 3-3 3 1 3 3M14 13 20 4",
  fib: "M3 5h18M3 9h18M3 13h18M3 19h18",
  long: "M4 6h16v6H4zM4 12h16v6H4zM8 12h.01",
  short: "M4 6h16v6H4zM4 12h16v6H4zM8 12h.01",
  text: "M5 5h14M12 5v14M9 19h6",
  measure: "M4 20 20 4M7 17l2 2M10 14l2 2M13 11l2 2M16 8l2 2",
  zoom: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4M8 11h6M11 8v6",
  magnet: "M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4",
  lock: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3",
  unlock: "M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  eyeOff: "M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3 3.6M6.6 6.6C3.8 8.3 2 12 2 12s4 7 10 7c1.8 0 3.3-.5 4.6-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2",
  eraser: "M8 20h12M5 15l9-9 5 5-8 8H8z",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
};

export function Glyph({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={I[name] ?? ""} />
    </svg>
  );
}

const GROUPS: { id: string; tools: [Tool, string][] }[] = [
  { id: "cursor", tools: [["cursor", "Kursor"]] },
  {
    id: "lines",
    tools: [
      ["trend", "Garis tren"],
      ["ray", "Ray"],
      ["extended", "Garis diperpanjang"],
      ["hline", "Garis horizontal"],
      ["hray", "Ray horizontal"],
      ["vline", "Garis vertikal"],
      ["channel", "Kanal paralel"],
    ],
  },
  { id: "fib", tools: [["fib", "Fibonacci retracement"]] },
  {
    id: "shapes",
    tools: [
      ["rect", "Persegi"],
      ["brush", "Kuas"],
    ],
  },
  {
    id: "pos",
    tools: [
      ["long", "Posisi long"],
      ["short", "Posisi short"],
    ],
  },
  { id: "text", tools: [["text", "Teks"]] },
  { id: "measure", tools: [["measure", "Ukur harga & waktu"]] },
  { id: "zoom", tools: [["zoom", "Zoom area"]] },
];

export const DRAW_COLORS = ["#38d4f5", "#ffab2e", "#22d39a", "#ff4f6b", "#a78bfa", "#e8edf4"];

function Btn({
  on,
  title,
  onClick,
  children,
  danger,
}: {
  on?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={on}
      onClick={onClick}
      className={`grid h-8 w-8 shrink-0 place-items-center rounded-md transition hover:bg-raised ${
        on ? "bg-tick/15 text-tick" : danger ? "text-fg-dim hover:text-down" : "text-fg-dim hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}

/** Toolbar gambar di sisi kiri (vertikal di desktop, horizontal di HP). */
export function DrawToolbar({
  tool,
  setTool,
  color,
  setColor,
  magnet,
  setMagnet,
  locked,
  setLocked,
  hidden,
  setHidden,
  onClear,
}: {
  tool: Tool;
  setTool: (t: Tool) => void;
  color: string;
  setColor: (c: string) => void;
  magnet: boolean;
  setMagnet: (v: boolean) => void;
  locked: boolean;
  setLocked: (v: boolean) => void;
  hidden: boolean;
  setHidden: (v: boolean) => void;
  onClear: () => void;
}) {
  const [last, setLast] = useState<Record<string, Tool>>({});
  const [open, setOpen] = useState<string | null>(null);
  const [palette, setPalette] = useState(false);

  return (
    <div className="relative z-20 flex shrink-0 gap-0.5 overflow-x-auto border-line/70 p-1 no-scrollbar lg:flex-col lg:overflow-visible lg:border-r max-lg:border-b">
      {GROUPS.map((g) => {
        const cur = last[g.id] ?? g.tools[0][0];
        const active = g.tools.some(([t]) => t === tool);
        const shown = active ? tool : cur;
        const label = g.tools.find(([t]) => t === shown)?.[1] ?? "";
        return (
          <div key={g.id} className="relative flex shrink-0">
            <Btn on={active} title={label} onClick={() => setTool(active && shown !== "cursor" ? "cursor" : shown)}>
              <span className={shown === "short" ? "rotate-180" : ""}>
                <Glyph name={shown} />
              </span>
            </Btn>
            {g.tools.length > 1 && (
              <button
                type="button"
                aria-label={`Pilihan ${label}`}
                onClick={() => setOpen(open === g.id ? null : g.id)}
                className="absolute right-0 bottom-0 h-3 w-3 text-[7px] leading-none text-fg-faint hover:text-fg"
              >
                ◢
              </button>
            )}
            {open === g.id && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setOpen(null)} />
                <div className="absolute top-full left-0 z-40 mt-1 w-52 max-lg:fixed max-lg:top-1/3 max-lg:left-1/2 max-lg:-translate-x-1/2 rounded-lg border border-line-strong bg-panel p-1 shadow-xl lg:top-0 lg:left-full lg:mt-0 lg:ml-1">
                  {g.tools.map(([t, l]) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setLast((s) => ({ ...s, [g.id]: t }));
                        setTool(t);
                        setOpen(null);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[12.5px] hover:bg-raised ${t === tool ? "text-tick" : "text-fg"}`}
                    >
                      <span className={t === "short" ? "rotate-180" : ""}>
                        <Glyph name={t} size={16} />
                      </span>
                      {l}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        );
      })}
      <div className="mx-1 my-1 shrink-0 bg-line max-lg:w-px lg:h-px" />
      <div className="relative flex shrink-0">
        <Btn title="Warna gambar" onClick={() => setPalette(!palette)}>
          <span className="h-4 w-4 rounded-full border border-white/20" style={{ background: color }} />
        </Btn>
        {palette && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setPalette(false)} />
            <div className="absolute top-full left-0 z-40 mt-1 max-lg:fixed max-lg:top-1/3 max-lg:left-1/2 max-lg:-translate-x-1/2 flex gap-1.5 rounded-lg border border-line-strong bg-panel p-2 shadow-xl lg:top-0 lg:left-full lg:mt-0 lg:ml-1">
              {DRAW_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Warna ${c}`}
                  onClick={() => {
                    setColor(c);
                    setPalette(false);
                  }}
                  className={`h-5 w-5 rounded-full ${c === color ? "ring-2 ring-white/70" : ""}`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </>
        )}
      </div>
      <Btn on={magnet} title="Magnet: tempel ke OHLC candle" onClick={() => setMagnet(!magnet)}>
        <Glyph name="magnet" />
      </Btn>
      <Btn on={locked} title={locked ? "Buka kunci gambar" : "Kunci semua gambar"} onClick={() => setLocked(!locked)}>
        <Glyph name={locked ? "lock" : "unlock"} />
      </Btn>
      <Btn on={hidden} title={hidden ? "Tampilkan gambar" : "Sembunyikan gambar"} onClick={() => setHidden(!hidden)}>
        <Glyph name={hidden ? "eyeOff" : "eye"} />
      </Btn>
      <Btn on={tool === "eraser"} title="Penghapus: klik gambar untuk menghapus" onClick={() => setTool(tool === "eraser" ? "cursor" : "eraser")}>
        <Glyph name="eraser" />
      </Btn>
      <Btn danger title="Hapus semua gambar di chart ini" onClick={onClear}>
        <Glyph name="trash" />
      </Btn>
    </div>
  );
}
