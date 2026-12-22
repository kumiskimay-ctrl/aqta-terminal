"use client";

import { useMemo, useState } from "react";
import type { IdxRow } from "@/app/api/idx/route";
import { CoinIcon } from "@/components/ui";
import { SCORE_PARTS, opportunities, type Opportunity, type ScorePart } from "@/lib/stocks/market";
import { DISCLAIMER, Gate, SourceBar, rp, sign, toneCls, useIdx } from "./shared";

const TAGS = ["Semua", "Value", "Momentum", "Dividen", "Rebound"] as const;
type Tag = (typeof TAGS)[number];
type Liq = "2" | "10" | "50";
type Sort = "score" | "m1" | "dy" | "pe";
type Item = Opportunity & { row: IdxRow };

const PART_COLOR: Record<ScorePart, string> = {
  value: "bg-tick",
  momentum: "bg-wallet",
  dividend: "bg-violet",
  liquidity: "bg-fg-dim",
  technical: "bg-warn",
};
const SORTS: Record<Sort, { label: string; cmp: (a: Item, b: Item) => number }> = {
  score: { label: "Skor tertinggi", cmp: (a, b) => b.score - a.score },
  m1: { label: "Naik 1 bulan", cmp: (a, b) => (b.row.m1 ?? -Infinity) - (a.row.m1 ?? -Infinity) },
  dy: { label: "Dividen terbesar", cmp: (a, b) => (b.row.dy ?? -1) - (a.row.dy ?? -1) },
  pe: { label: "PER terendah", cmp: (a, b) => posPe(a) - posPe(b) },
};
const posPe = (x: Item) => (x.row.pe != null && x.row.pe > 0 ? x.row.pe : Infinity);
const price = (n: number | null) => (n == null ? "–" : n.toLocaleString("id-ID"));
const ratio = (n: number | null, d = 1) => (n == null || n <= 0 ? "–" : `${n.toFixed(d)}×`);
const PAGE = 20;
/** Kolom yang sama untuk judul dan baris di layar lebar. */
const GRID = "lg:grid lg:grid-cols-[minmax(0,1fr)_6.5rem_4rem_4rem_4.5rem_4.5rem_13rem] lg:items-center lg:gap-3";

/** Lima ruas selebar bobotnya; isi ruas = poin yang didapat. */
function ScoreBar({ parts }: { parts: Opportunity["parts"] }) {
  const text = SCORE_PARTS.map((p) => `${p.label} ${Math.max(0, parts[p.key])}/${p.max}`).join(", ");
  return (
    <span className="flex h-1.5 w-full gap-0.5" role="img" aria-label={text} title={text}>
      {SCORE_PARTS.map((p) => (
        <span key={p.key} className="overflow-hidden rounded-full bg-line-strong" style={{ flexGrow: p.max, flexBasis: 0 }}>
          <span className={`block h-full ${PART_COLOR[p.key]}`} style={{ width: `${(Math.max(0, parts[p.key]) / p.max) * 100}%` }} />
        </span>
      ))}
    </span>
  );
}

function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string, number?][] }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-2xl border border-line bg-panel p-1">
      {options.map(([id, text, count]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className="shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-fg-dim transition hover:text-fg aria-pressed:bg-raised aria-pressed:text-fg aria-pressed:shadow-[inset_0_-2px_0_var(--color-tick)]"
        >
          {text}
          {count != null && <span className="ml-1.5 text-[11px] text-fg-faint">{count}</span>}
        </button>
      ))}
    </div>
  );
}

function Detail({ o }: { o: Item }) {
  const r = o.row;
  const facts: [string, string, string?][] = [
    ["PER", ratio(r.pe)],
    ["Median PER sektor", ratio(o.sectorPe)],
    ["PBV", ratio(r.pb, 2)],
    ["Nilai transaksi", rp(r.value)],
    ["Kapitalisasi pasar", rp(r.mcap)],
    ["3 bulan", sign(r.m3), toneCls(r.m3)],
    ["Sejak awal tahun", sign(r.ytd), toneCls(r.ytd)],
    ["RSI", r.rsi == null ? "–" : r.rsi.toFixed(0)],
  ];
  return (
    <div className="grid gap-5 border-t border-line/70 bg-canvas/50 px-4 py-4 md:grid-cols-[1.3fr_1fr_1fr]">
      <div>
        <h4 className="mb-2 text-[12.5px] font-semibold">Alasan masuk daftar</h4>
        <ul className="space-y-1.5 text-[12.5px] text-fg-dim">
          {o.reasons.map((x) => (
            <li key={x} className="flex gap-2"><span aria-hidden className="text-tick">✓</span>{x}</li>
          ))}
        </ul>
        <h4 className="mt-4 mb-2 text-[12.5px] font-semibold">Perlu diwaspadai</h4>
        {o.risks.length ? (
          <ul className="space-y-1.5 text-[12.5px] text-warn">
            {o.risks.map((x) => (
              <li key={x} className="flex gap-2"><span aria-hidden>!</span>{x}</li>
            ))}
          </ul>
        ) : (
          <p className="text-[12.5px] text-fg-faint">Aturan otomatis tidak menandai risiko. Ini bukan berarti tanpa risiko.</p>
        )}
      </div>
      <div>
        <h4 className="mb-2 text-[12.5px] font-semibold">Asal skor {o.score}</h4>
        <dl className="space-y-2 text-[12px]">
          {SCORE_PARTS.map((p) => (
            <div key={p.key} className="flex items-center gap-2">
              <span aria-hidden className={`size-2 rounded-full ${PART_COLOR[p.key]}`} />
              <dt className="flex-1 text-fg-dim">{p.label}</dt>
              <dd className="font-mono">{o.parts[p.key]}<span className="text-fg-faint">/{p.max}</span></dd>
            </div>
          ))}
        </dl>
      </div>
      <dl className="space-y-1.5 self-start text-[12px]">
        {facts.map(([k, v, c]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-line/50 pb-1.5">
            <dt className="text-fg-dim">{k}</dt>
            <dd className={`font-mono ${c ?? ""}`}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Row({ o, open, onToggle }: { o: Item; open: boolean; onToggle: () => void }) {
  const r = o.row;
  const cell = "hidden text-right font-mono text-[12.5px] lg:block";
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={onToggle} className={`w-full px-4 py-3 text-left transition-colors hover:bg-raised/60 aria-expanded:bg-raised/60 ${GRID}`}>
        <span className="flex min-w-0 items-center gap-3">
          <CoinIcon src={r.logo} symbol={o.code} size={32} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="text-[14px] font-semibold">{o.code}</span>
              {o.risks.length > 0 && <span className="chip text-warn">{o.risks.length} risiko</span>}
            </span>
            <span className="block truncate text-[12px] text-fg-dim">{o.name}</span>
            <span className="block truncate text-[11px] text-fg-faint">{o.sector ?? "Sektor tidak tersedia"}</span>
          </span>
          <span className="text-right font-mono lg:hidden">
            <span className="block text-[13px]">{price(r.price)}</span>
            <span className={`block text-[12px] ${toneCls(r.ch)}`}>{sign(r.ch, 2)}</span>
          </span>
        </span>
        <span className="hidden text-right font-mono lg:block">
          <span className="block text-[13px]">{price(r.price)}</span>
          <span className={`block text-[12px] ${toneCls(r.ch)}`}>{sign(r.ch, 2)}</span>
        </span>
        <span className={cell}>{ratio(r.pe)}</span>
        <span className={cell}>{ratio(r.pb, 2)}</span>
        <span className={cell}>{r.dy == null ? "–" : `${r.dy.toFixed(1)}%`}</span>
        <span className={`${cell} ${toneCls(r.m1)}`}>{sign(r.m1)}</span>
        <span className="mt-2.5 flex items-center gap-3 lg:mt-0">
          <span className="w-8 text-right font-mono text-[20px] font-semibold leading-none">{o.score}</span>
          <span className="flex-1"><ScoreBar parts={o.parts} /></span>
          <span aria-hidden className={`text-fg-faint transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}>▾</span>
        </span>
      </button>
      {open && <Detail o={o} />}
    </li>
  );
}

/** Opportunity Finder: skor transparan dari kolom screener. Setiap skor disertai alasan dan risiko. */
export function OpportunityView() {
  const { data, error } = useIdx();
  const [tag, setTag] = useState<Tag>("Semua");
  const [liq, setLiq] = useState<Liq>("2");
  const [sort, setSort] = useState<Sort>("score");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const all = useMemo<Item[]>(() => {
    if (!data) return [];
    const rows = new Map(data.rows.map((r) => [r.code, r]));
    return opportunities(data.rows, { minValue: Number(liq) * 1e9, minMcap: 1e12 }).map((o) => ({ ...o, row: rows.get(o.code)! }));
  }, [data, liq]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter((o) => (tag === "Semua" || o.tags.includes(tag)) && (!q || `${o.code} ${o.name} ${o.sector ?? ""}`.toLowerCase().includes(q)))
      .sort(SORTS[sort].cmp);
  }, [all, tag, sort, query]);
  const reset = () => { setLimit(PAGE); setOpen(null); };

  return (
    <Gate data={data} error={error}>
      <div className="flex flex-col gap-3">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-1">
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight">Saham yang layak diriset</h1>
            <p className="text-fg-dim">Skor 0–100 dari lima komponen. Ketuk saham untuk melihat alasan dan risikonya.</p>
          </div>
          <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-fg-dim" aria-label="Warna komponen skor">
            {SCORE_PARTS.map((p) => (
              <li key={p.key} className="flex items-center gap-1.5">
                <span aria-hidden className={`size-2 rounded-full ${PART_COLOR[p.key]}`} />
                {p.label} {p.max}
              </li>
            ))}
          </ul>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <Segmented<Tag> label="Strategi" value={tag} onChange={(v) => { setTag(v); reset(); }} options={TAGS.map((t) => [t, t, t === "Semua" ? all.length : all.filter((o) => o.tags.includes(t)).length])} />
          <Segmented<Liq> label="Nilai transaksi minimum per hari" value={liq} onChange={(v) => { setLiq(v); reset(); }} options={[["2", "≥ Rp2M/hari"], ["10", "≥ Rp10M"], ["50", "≥ Rp50M"]]} />
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); reset(); }} placeholder="Cari kode, nama, atau sektor" aria-label="Cari saham" className="input w-full sm:w-auto sm:min-w-40 sm:flex-1" />
          <select value={sort} onChange={(e) => { setSort(e.target.value as Sort); reset(); }} aria-label="Urutkan" className="input w-full sm:w-40">
            {(Object.keys(SORTS) as Sort[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
          </select>
        </div>

        <section aria-label="Kandidat" className="panel">
          <div className={`hidden border-b border-line px-4 py-2 text-right text-[11.5px] text-fg-faint ${GRID}`}>
            <span className="text-left">{list.length} saham</span>
            <span>Harga</span><span>PER</span><span>PBV</span><span>Dividen</span><span>1 bulan</span><span className="text-left">Skor</span>
          </div>
          {list.length === 0 ? (
            <p className="px-4 py-8 text-center text-fg-dim">Tidak ada saham yang cocok. Coba kata kunci lain, strategi Semua, atau batas transaksi yang lebih rendah.</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {list.slice(0, limit).map((o) => <Row key={o.code} o={o} open={open === o.code} onToggle={() => setOpen(open === o.code ? null : o.code)} />)}
            </ul>
          )}
          {list.length > limit && (
            <div className="border-t border-line/70 p-3 text-center">
              <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>Tampilkan {Math.min(PAGE, list.length - limit)} saham lagi</button>
            </div>
          )}
        </section>

        <p className="max-w-[80ch] px-1 text-[12px] text-fg-faint">
          Hanya saham dengan kapitalisasi ≥ Rp1T dan transaksi harian sesuai filter. Skor menyaring kandidat untuk diriset, bukan rekomendasi. {DISCLAIMER}
        </p>
        <SourceBar data={data} error={error} />
      </div>
    </Gate>
  );
}
