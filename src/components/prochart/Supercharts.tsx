"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DrawToolbar, DRAW_COLORS, Glyph } from "./DrawToolbar";
import type { Tool } from "./drawings";
import { MarketSidebar } from "./MarketSidebar";
import { DEFAULT_INDS, OVERLAYS, PANES, ProCell, type CellCfg, type ChartType, type IndId } from "./ProCell";

const TFS = ["1m", "5m", "15m", "30m", "1H", "4H", "1D", "1W"];
const TYPES: [ChartType, string][] = [
  ["candles", "Candle"],
  ["hollow", "Candle kosong"],
  ["bars", "Bar OHLC"],
  ["ha", "Heikin Ashi"],
  ["line", "Garis"],
  ["area", "Area"],
];
const QUICK = ["BTC", "ETH", "SOL", "XRP", "DOGE", "BNB", "HYPE", "SUI"];
const STATE_KEY = "aqta:pro:v1";
const LAYOUTS_KEY = "aqta:pro:layouts:v1";
const FAVS_KEY = "aqta:pro:favs:v1";

type Grid = 1 | 2 | 4;
interface Saved {
  name: string;
  grid: Grid;
  cells: CellCfg[];
}

const cell = (coin: string, tf = "1H"): CellCfg => ({ coin, tf, prefer: "binance", type: "candles", inds: DEFAULT_INDS, compare: [], log: false, pct: false });

function Menu({ open, onClose, children, align = "left", wide = false }: { open: boolean; onClose: () => void; children: React.ReactNode; align?: "left" | "right"; wide?: boolean }) {
  if (!open) return null;
  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        className={`absolute top-full z-50 mt-1 rounded-xl border border-line-strong bg-panel p-1.5 shadow-2xl max-sm:fixed max-sm:top-24 max-sm:right-3 max-sm:left-3 ${align === "right" ? "right-0" : "left-0"} ${wide ? "w-80" : "w-56"} max-sm:w-auto`}
      >
        {children}
      </div>
    </>
  );
}

function TopBtn({ onClick, children, title, on }: { onClick: () => void; children: React.ReactNode; title?: string; on?: boolean }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={on}
      onClick={onClick}
      className="flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12.5px] whitespace-nowrap text-fg-dim transition hover:bg-raised hover:text-fg aria-pressed:text-tick"
    >
      {children}
    </button>
  );
}

const Check = ({ on }: { on: boolean }) => (
  <span className={`grid h-4 w-4 shrink-0 place-items-center rounded border text-[10px] ${on ? "border-tick bg-tick text-canvas" : "border-line-strong"}`}>{on ? "✓" : ""}</span>
);

/**
 * Supercharts AQTA: chart pro bergaya terminal (toolbar gambar, indikator, multi-chart, simpan tata letak)
 * dengan pane derivatif gabungan lintas bursa dan panel pasar di kanan.
 */
export function Supercharts({ initialCoin = "BTC" }: { initialCoin?: string }) {
  const [cells, setCells] = useState<CellCfg[]>([cell(initialCoin), cell("ETH"), cell("SOL"), cell("XRP")]);
  const [grid, setGrid] = useState<Grid>(1);
  const [active, setActive] = useState(0);
  const [sidebar, setSidebar] = useState(true);
  const [tool, setTool] = useState<Tool>("cursor");
  const [color, setColor] = useState(DRAW_COLORS[0]);
  const [magnet, setMagnet] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [clearSig, setClearSig] = useState(0);
  const [menu, setMenu] = useState<null | "symbol" | "type" | "ind" | "compare" | "layout" | "settings" | "grid">(null);
  const [symDraft, setSymDraft] = useState("");
  const [cmpDraft, setCmpDraft] = useState("");
  const [layoutName, setLayoutName] = useState("");
  const [layouts, setLayouts] = useState<Saved[]>([]);
  const [favs, setFavs] = useState<string[]>(["BTC", "ETH", "SOL"]);
  const [loaded, setLoaded] = useState(false);
  const shotRef = useRef<(() => void) | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  // Muat status tersimpan.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STATE_KEY) ?? "null") as { cells: CellCfg[]; grid: Grid; sidebar: boolean } | null;
      if (s?.cells?.length === 4) {
        setCells(s.cells.map((c, i) => ({ ...cell(c.coin), ...c, ...(i === 0 && initialCoin !== "BTC" ? { coin: initialCoin } : {}) })));
        setGrid(s.grid ?? 1);
        setSidebar(s.sidebar ?? true);
      }
      setLayouts(JSON.parse(localStorage.getItem(LAYOUTS_KEY) ?? "[]") as Saved[]);
      const f = JSON.parse(localStorage.getItem(FAVS_KEY) ?? "null") as string[] | null;
      if (f) setFavs(f);
    } catch {}
    setLoaded(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({ cells, grid, sidebar }));
    } catch {}
  }, [cells, grid, sidebar, loaded]);

  const cur = cells[active] ?? cells[0];
  const patch = useCallback((p: Partial<CellCfg>, i = active) => setCells((list) => list.map((c, k) => (k === i ? { ...c, ...p } : c))), [active]);
  const toggleInd = (id: IndId, i = active) =>
    setCells((list) => list.map((c, k) => (k === i ? { ...c, inds: c.inds.includes(id) ? c.inds.filter((x) => x !== id) : [...c.inds, id] } : c)));
  const pickCoin = (c: string) => {
    const coin = c.trim().toUpperCase().replace(/USDT$|[-/]?PERP$/g, "").replace(/[^A-Z0-9]/g, "");
    if (coin) patch({ coin, compare: cur.compare.filter((x) => x !== coin) });
    setMenu(null);
    setSymDraft("");
  };
  const toggleFav = (c: string) =>
    setFavs((f) => {
      const next = f.includes(c) ? f.filter((x) => x !== c) : [...f, c];
      try {
        localStorage.setItem(FAVS_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  const saveLayouts = (next: Saved[]) => {
    setLayouts(next);
    try {
      localStorage.setItem(LAYOUTS_KEY, JSON.stringify(next));
    } catch {}
  };
  const registerShot = useCallback((fn: (() => void) | null) => {
    shotRef.current = fn;
  }, []);
  const fullscreen = () => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  const n = grid;
  const gridCls = n === 1 ? "grid-cols-1" : n === 2 ? "grid-cols-1 lg:grid-cols-2" : "grid-cols-1 lg:grid-cols-2 lg:grid-rows-2";
  const typeLabel = TYPES.find(([t]) => t === cur.type)?.[1] ?? "Candle";
  const indCount = cur.inds.length;

  return (
    <div ref={rootRef} className="flex flex-col gap-2 bg-canvas">
      {/* Bar atas */}
      <div className="panel relative z-30 flex items-center gap-0.5 overflow-x-auto px-1.5 py-1 no-scrollbar sm:overflow-visible sm:flex-wrap">
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenu(menu === "symbol" ? null : "symbol")}
            className="flex h-8 items-center gap-2 rounded-md px-2 text-[13px] font-semibold hover:bg-raised"
          >
            <span className="text-fg-faint">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3" />
              </svg>
            </span>
            {cur.coin}USDT
          </button>
          <Menu open={menu === "symbol"} onClose={() => setMenu(null)} wide>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                pickCoin(symDraft);
              }}
              className="p-1"
            >
              <input autoFocus value={symDraft} onChange={(e) => setSymDraft(e.target.value.toUpperCase())} placeholder="Ketik koin, mis. PEPE lalu Enter" className="input h-8 w-full text-[12.5px] uppercase" />
            </form>
            <div className="flex flex-wrap gap-1 p-1">
              {QUICK.map((c) => (
                <button key={c} type="button" onClick={() => pickCoin(c)} className="chip hover:text-fg">
                  {c}
                </button>
              ))}
            </div>
            <p className="px-2 pb-1 text-[11px] text-fg-faint">Semua perpetual USDT di Binance/OKX. Bisa juga klik dari daftar pasar di kanan.</p>
          </Menu>
        </div>
        <select
          value={cur.prefer}
          onChange={(e) => patch({ prefer: e.target.value as CellCfg["prefer"] })}
          aria-label="Sumber candle"
          className="h-8 shrink-0 rounded-md bg-transparent px-1 text-[12px] text-fg-dim hover:bg-raised"
        >
          <option value="binance">Binance</option>
          <option value="okx">OKX</option>
        </select>
        <span className="mx-1 h-5 w-px shrink-0 bg-line" />
        {TFS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={cur.tf === t}
            onClick={() => patch({ tf: t })}
            className="h-8 shrink-0 rounded-md px-2 font-mono text-[12px] text-fg-dim hover:bg-raised hover:text-fg aria-pressed:bg-raised aria-pressed:text-tick"
          >
            {t}
          </button>
        ))}
        <span className="mx-1 h-5 w-px shrink-0 bg-line" />
        <div className="relative shrink-0">
          <TopBtn onClick={() => setMenu(menu === "type" ? null : "type")} title="Jenis chart">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M7 4v3m0 10v3M17 4v6m0 8v2M5 7h4v10H5zM15 10h4v8h-4z" />
            </svg>
            <span className="hidden md:inline">{typeLabel}</span>
          </TopBtn>
          <Menu open={menu === "type"} onClose={() => setMenu(null)}>
            {TYPES.map(([t, l]) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  patch({ type: t });
                  setMenu(null);
                }}
                className={`block w-full rounded-md px-2.5 py-1.5 text-left text-[12.5px] hover:bg-raised ${cur.type === t ? "text-tick" : ""}`}
              >
                {l}
              </button>
            ))}
          </Menu>
        </div>
        <div className="relative shrink-0">
          <TopBtn onClick={() => setMenu(menu === "ind" ? null : "ind")} title="Indikator">
            <span className="font-serif text-[15px] italic">fx</span>
            Indikator
            {indCount > 0 && <span className="rounded bg-raised px-1 font-mono text-[10.5px]">{indCount}</span>}
          </TopBtn>
          <Menu open={menu === "ind"} onClose={() => setMenu(null)} wide>
            <p className="px-2 pt-1 pb-1 text-[10.5px] font-semibold tracking-wider text-fg-faint uppercase">Data derivatif & pane bawah</p>
            {PANES.map((p) => (
              <button key={p.id} type="button" onClick={() => toggleInd(p.id)} className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-raised">
                <Check on={cur.inds.includes(p.id)} />
                <span>
                  <span className="block text-[12.5px]">{p.label}</span>
                  <span className="block text-[11px] text-fg-faint">{p.desc}</span>
                </span>
              </button>
            ))}
            <p className="px-2 pt-2 pb-1 text-[10.5px] font-semibold tracking-wider text-fg-faint uppercase">Di atas harga</p>
            {OVERLAYS.map((o) => (
              <button key={o.id} type="button" onClick={() => toggleInd(o.id)} className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[12.5px] hover:bg-raised">
                <Check on={cur.inds.includes(o.id)} />
                <span className="h-0.5 w-3 rounded" style={{ background: o.color }} />
                {o.label}
              </button>
            ))}
            <div className="mt-1 flex gap-1 border-t border-line/70 px-1 pt-1.5">
              <button type="button" onClick={() => patch({ inds: DEFAULT_INDS })} className="chip hover:text-fg">
                Bawaan
              </button>
              <button type="button" onClick={() => patch({ inds: [] })} className="chip hover:text-fg">
                Kosongkan
              </button>
            </div>
          </Menu>
        </div>
        <div className="relative shrink-0">
          <TopBtn onClick={() => setMenu(menu === "compare" ? null : "compare")} title="Bandingkan simbol" on={cur.compare.length > 0}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span className="hidden md:inline">Bandingkan</span>
          </TopBtn>
          <Menu open={menu === "compare"} onClose={() => setMenu(null)}>
            <form
              className="p-1"
              onSubmit={(e) => {
                e.preventDefault();
                const c = cmpDraft.trim().toUpperCase().replace(/USDT$/, "");
                if (c && c !== cur.coin && !cur.compare.includes(c) && cur.compare.length < 4) patch({ compare: [...cur.compare, c] });
                setCmpDraft("");
              }}
            >
              <input autoFocus value={cmpDraft} onChange={(e) => setCmpDraft(e.target.value.toUpperCase())} placeholder="Tambah koin, Enter" className="input h-8 w-full text-[12.5px] uppercase" />
            </form>
            {cur.compare.map((c) => (
              <div key={c} className="flex items-center justify-between px-2 py-1 text-[12.5px]">
                {c}
                <button type="button" onClick={() => patch({ compare: cur.compare.filter((x) => x !== c) })} className="text-fg-faint hover:text-down">
                  ×
                </button>
              </div>
            ))}
            <p className="px-2 pt-1 pb-1 text-[11px] text-fg-faint">Skala berubah ke persen supaya pergerakan bisa dibandingkan langsung.</p>
          </Menu>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          <div className="relative">
            <TopBtn onClick={() => setMenu(menu === "grid" ? null : "grid")} title="Tata letak multi-chart">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
              </svg>
              <span className="font-mono text-[11px]">{grid}</span>
            </TopBtn>
            <Menu open={menu === "grid"} onClose={() => setMenu(null)} align="right">
              {([1, 2, 4] as Grid[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGrid(g);
                    if (active >= g) setActive(0);
                    setMenu(null);
                  }}
                  className={`block w-full rounded-md px-2.5 py-1.5 text-left text-[12.5px] hover:bg-raised ${grid === g ? "text-tick" : ""}`}
                >
                  {g === 1 ? "1 chart" : g === 2 ? "2 chart berdampingan" : "4 chart (2 × 2)"}
                </button>
              ))}
            </Menu>
          </div>
          <div className="relative">
            <TopBtn onClick={() => setMenu(menu === "layout" ? null : "layout")} title="Simpan & muat tata letak">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6" />
              </svg>
              <span className="hidden lg:inline">Tata letak</span>
            </TopBtn>
            <Menu open={menu === "layout"} onClose={() => setMenu(null)} align="right" wide>
              <form
                className="flex gap-1 p-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = layoutName.trim() || `Tata letak ${layouts.length + 1}`;
                  saveLayouts([...layouts.filter((l) => l.name !== name), { name, grid, cells }]);
                  setLayoutName("");
                }}
              >
                <input value={layoutName} onChange={(e) => setLayoutName(e.target.value)} placeholder="Nama tata letak" className="input h-8 min-w-0 flex-1 text-[12.5px]" />
                <button type="submit" className="btn h-8 px-3 text-[12px]">
                  Simpan
                </button>
              </form>
              {layouts.length === 0 && <p className="px-2 py-1.5 text-[11.5px] text-fg-faint">Belum ada. Simpan koin, timeframe, indikator, dan jumlah chart saat ini.</p>}
              {layouts.map((l) => (
                <div key={l.name} className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-raised">
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left text-[12.5px]"
                    onClick={() => {
                      setCells(l.cells);
                      setGrid(l.grid);
                      setActive(0);
                      setMenu(null);
                    }}
                  >
                    {l.name}
                    <span className="ml-2 font-mono text-[10.5px] text-fg-faint">
                      {l.cells
                        .slice(0, l.grid)
                        .map((c) => `${c.coin} ${c.tf}`)
                        .join(" · ")}
                    </span>
                  </button>
                  <button type="button" aria-label={`Hapus ${l.name}`} onClick={() => saveLayouts(layouts.filter((x) => x !== l))} className="text-fg-faint hover:text-down">
                    ×
                  </button>
                </div>
              ))}
            </Menu>
          </div>
          <TopBtn onClick={() => shotRef.current?.()} title="Unduh screenshot chart aktif">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
            </svg>
          </TopBtn>
          <div className="relative">
            <TopBtn onClick={() => setMenu(menu === "settings" ? null : "settings")} title="Pengaturan">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0-1.2-2.9H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 2.9-1.2V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
              </svg>
            </TopBtn>
            <Menu open={menu === "settings"} onClose={() => setMenu(null)} align="right">
              {(
                [
                  ["Skala logaritmik", cur.log, () => patch({ log: !cur.log, pct: false })],
                  ["Skala persen", cur.pct, () => patch({ pct: !cur.pct, log: false })],
                  ["Panel pasar di kanan", sidebar, () => setSidebar(!sidebar)],
                ] as [string, boolean, () => void][]
              ).map(([l, on, fn]) => (
                <button key={l} type="button" onClick={fn} className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[12.5px] hover:bg-raised">
                  <Check on={on} />
                  {l}
                </button>
              ))}
              <p className="px-2 pt-1 pb-1 text-[11px] text-fg-faint">Waktu ditampilkan dalam WIB. Tekan Esc untuk batal menggambar, Delete untuk menghapus gambar terakhir.</p>
            </Menu>
          </div>
          <TopBtn onClick={fullscreen} title="Layar penuh">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            </svg>
          </TopBtn>
          <TopBtn onClick={() => setSidebar(!sidebar)} title="Panel pasar" on={sidebar}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M4 4h16v16H4zM15 4v16" />
            </svg>
          </TopBtn>
        </div>
      </div>

      {/* Area kerja */}
      <div className={`grid gap-2 ${sidebar ? "xl:grid-cols-[minmax(0,1fr)_300px]" : ""}`}>
        <div className="flex min-w-0 overflow-hidden rounded-lg border border-line bg-panel max-lg:flex-col">
          <DrawToolbar
            tool={tool}
            setTool={setTool}
            color={color}
            setColor={setColor}
            magnet={magnet}
            setMagnet={setMagnet}
            locked={locked}
            setLocked={setLocked}
            hidden={hidden}
            setHidden={setHidden}
            onClear={() => setClearSig((x) => x + 1)}
          />
          <div className={`grid min-w-0 flex-1 gap-1 p-1 ${gridCls} h-[82dvh] min-h-[600px] max-lg:h-auto max-lg:min-h-0`}>
            {cells.slice(0, n).map((c, i) => (
              <div key={i} className={`flex min-h-0 ${n === 1 ? "max-lg:h-[78dvh] max-lg:min-h-[520px]" : "max-lg:h-[70dvh] max-lg:min-h-[460px]"}`}>
                <div className="flex min-h-0 w-full flex-col [&>div]:flex-1">
                  <ProCell
                    cfg={c}
                    active={i === active}
                    onActivate={() => setActive(i)}
                    tool={i === active ? tool : "cursor"}
                    setTool={setTool}
                    color={color}
                    magnet={magnet}
                    locked={locked}
                    hidden={hidden}
                    clearSig={clearSig}
                    onToggleInd={(id) => toggleInd(id, i)}
                    registerShot={registerShot}
                    compact={n > 1}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
        {sidebar && (
          <div className="h-[82dvh] min-h-[600px] max-xl:h-[640px]">
            <MarketSidebar coin={cur.coin} onPick={pickCoin} favs={favs} toggleFav={toggleFav} />
          </div>
        )}
      </div>
      <p className="px-1 text-[11px] text-fg-faint">
        Candle: Binance Futures (cadangan OKX). CVD & delta: volume taker beli − jual dari Binance dan OKX. Open interest gabungan Binance, OKX, Bybit. Funding
        ditimbang dengan OI. Bursa yang tidak terjangkau dilewati, sumber aktif tertulis di judul tiap pane. Gambar tersimpan per koin di browser ini.
      </p>
    </div>
  );
}
