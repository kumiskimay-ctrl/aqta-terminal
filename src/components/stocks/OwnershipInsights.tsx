"use client";

import type { ReactNode } from "react";
import { Archive, Globe2, Layers, Lock, Users, ArrowLeftRight } from "lucide-react";
import { TYPE_LABEL, type Change, type InvType } from "@/lib/stocks/ownership";
import type { Insights } from "@/lib/stocks/ownershipInsights";
import { BarRow } from "./OwnershipParts";

const n0 = new Intl.NumberFormat("id-ID");
const pc = (x: number, d = 1) => `${x.toFixed(d)}%`;

function Card({ icon, title, why, children }: { icon: ReactNode; title: string; why: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-panel">
      <header className="flex items-start gap-3 border-b border-line px-4 py-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-raised text-fg-dim">{icon}</span>
        <div className="min-w-0">
          <h3 className="text-[13.5px] font-semibold leading-tight">{title}</h3>
          <p className="mt-1 text-[12px] leading-snug text-fg-dim">{why}</p>
        </div>
      </header>
      <div className="p-2">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) { return <p className="px-3 py-4 text-[12px] text-fg-faint">{children}</p>; }

function Moves({ title, items, tone, onOpen }: { title: string; items: Change[]; tone: "up" | "down"; onOpen: (c: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="px-1 pb-1">
      <p className="px-2 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-wider text-fg-faint">{title}</p>
      <ul>
        {items.map((c, i) => (
          <li key={`${c.code}${c.inv}${i}`}>
            <button type="button" onClick={() => onOpen(c.code)} className="grid w-full grid-cols-[3.2rem_minmax(0,1fr)_auto] items-baseline gap-x-3 rounded-lg px-2 py-1.5 text-left hover:bg-raised/60">
              <span className="font-mono text-[13px] font-semibold">{c.code}</span>
              <span className="truncate text-[12px] text-fg-dim">{c.inv}{c.lf === "A" ? " · asing" : ""}</span>
              <span className={`font-mono text-[12px] ${tone === "up" ? "text-up" : "text-down"}`}>{c.prevPct == null ? "baru" : c.prevPct.toFixed(1)} → {c.curPct == null ? "keluar" : c.curPct.toFixed(1)}%</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Temuan lintas pasar dari laporan ≥1% terbaru: siapa menguasai, mana yang tipis di publik, ke mana uang bergerak. */
export function OwnershipInsights({ ins, date, typeColor, onIssuer, onInvestor }: { ins: Insights; date: string; typeColor: Record<InvType, string>; onIssuer: (code: string) => void; onInvestor: (key: string) => void }) {
  const c = ins.concentration;
  const share = (n: number) => (ins.issuers ? (n / ins.issuers) * 100 : 0);
  const maxType = Math.max(...ins.typeAvg.map((t) => t.avg), 1);
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-line bg-panel p-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-fg-faint">Gambaran pasar per {date}</p>
        <p className="mt-1.5 text-[15px] font-semibold leading-snug">
          Dari {n0.format(ins.issuers)} emiten, {n0.format(c.over50)} ({pc(share(c.over50), 0)}) dikuasai satu pemegang di atas 50%.
        </p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-fg-dim">
          {c.over75 > 0 ? `${n0.format(c.over75)} emiten di atas 75% dan ${n0.format(c.over90)} di atas 90%: di saham seperti ini harga mudah bergerak karena sedikit saham yang benar-benar diperdagangkan. ` : "Tidak ada emiten dengan satu pemegang di atas 75%. "}
          Rata-rata pemegang asing memegang {pc(ins.foreignAvg)} per emiten.
        </p>
        <div className="mt-3 space-y-1.5">
          {[["Di atas 50%", c.over50], ["Di atas 75%", c.over75], ["Di atas 90%", c.over90]].map(([l, v]) => (
            <div key={l as string} className="grid grid-cols-[6rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-[12px]">
              <span className="text-fg-dim">{l}</span>
              <span className="h-2 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full bg-tick/70" style={{ width: `${share(v as number)}%` }} /></span>
              <span className="text-right font-mono text-fg-dim">{n0.format(v as number)}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Card icon={<Users size={15} />} title="Siapa memegang apa" why="Rata-rata bagian yang dipegang tiap jenis pemegang dalam satu emiten (hanya pemegang ≥1%, tanpa bobot nilai pasar).">
          <ul className="space-y-1 px-2 py-1">
            {ins.typeAvg.map((t) => (
              <li key={t.type} className="grid grid-cols-[8.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 text-[12px]">
                <span className="truncate text-fg-dim">{TYPE_LABEL[t.type]}</span>
                <span className="h-2 overflow-hidden rounded-full bg-raised"><span className="block h-full rounded-full" style={{ width: `${(t.avg / maxType) * 100}%`, background: typeColor[t.type] }} /></span>
                <span className="text-right font-mono">{pc(t.avg)}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card icon={<Lock size={15} />} title="Saham dengan sisa publik paling tipis" why="Bagian di luar pemegang ≥1% paling kecil. Ini bukan free float resmi, hanya petunjuk: makin kecil, makin sedikit saham yang bebas dibeli publik.">
          <ul>{ins.thin.map((s) => <BarRow key={s.code} code={s.code} name={s.issuer} sub={`terbesar ${pc(s.top1)}`} pct={s.rest} max={Math.max(ins.thin[ins.thin.length - 1]?.rest ?? 1, 1)} color="#e0a458" onOpen={() => onIssuer(s.code)} valueLabel={pc(s.rest)} />)}</ul>
        </Card>

        <Card icon={<Layers size={15} />} title="Investor paling tersebar" why="Nama yang muncul di paling banyak emiten. Klik untuk melihat peta hubungannya.">
          {ins.widest.length ? (
            <ul>{ins.widest.map((i) => <BarRow key={i.key} code={String(i.n)} name={i.name} sub={`${TYPE_LABEL[i.type]}${i.lf === "A" ? " · asing" : ""} · ${i.items.slice(0, 3).map((x) => x.c).join(", ")}`} pct={i.n} max={ins.widest[0].n} color={typeColor[i.type]} onOpen={() => onInvestor(i.key)} valueLabel="emiten" />)}</ul>
          ) : <Empty>Tidak ada investor yang muncul di lebih dari satu emiten.</Empty>}
        </Card>

        <Card icon={<Globe2 size={15} />} title="Dominasi pemegang asing" why="Emiten dengan jumlah persen pemegang asing (di antara pemegang ≥1%) terbesar.">
          {ins.foreign.length ? <ul>{ins.foreign.map((s) => <BarRow key={s.code} code={s.code} name={s.issuer} sub={`terbesar ${pc(s.top1)}`} pct={s.foreignPct} max={ins.foreign[0].foreignPct} color="#5aa9e6" onOpen={() => onIssuer(s.code)} valueLabel={pc(s.foreignPct)} />)}</ul> : <Empty>Tidak ada pemegang asing yang tercatat.</Empty>}
        </Card>

        <Card icon={<Archive size={15} />} title="Saham treasuri terbesar" why="Baris yang namanya sama dengan emiten: kemungkinan saham beli kembali (buyback). Ini dugaan dari nama, bukan label resmi.">
          {ins.treasury.length ? <ul>{ins.treasury.map((s) => <BarRow key={s.code} code={s.code} name={s.issuer} pct={s.treasury?.pct ?? 0} max={ins.treasury[0].treasury?.pct ?? 1} color="#7bc47f" onOpen={() => onIssuer(s.code)} valueLabel={pc(s.treasury?.pct ?? 0, 2)} />)}</ul> : <Empty>Tidak ada treasuri terdeteksi.</Empty>}
        </Card>

        <Card icon={<Archive size={15} />} title="Saham warkat (fisik) tertinggi" why="Bagian saham pemegang ≥1% yang masih berbentuk warkat, bukan tanpa warkat di KSEI. Saham fisik lebih sulit diperdagangkan.">
          {ins.scrip.length ? <ul>{ins.scrip.map((s) => <BarRow key={s.code} code={s.code} name={s.issuer} pct={s.scripPct} max={ins.scrip[0].scripPct} color="#b58ae0" onOpen={() => onIssuer(s.code)} valueLabel={pc(s.scripPct)} />)}</ul> : <Empty>Tidak ada saham warkat pada pemegang ≥1%.</Empty>}
        </Card>
      </div>

      <Card icon={<ArrowLeftRight size={15} />} title="Pergerakan terbesar sejak laporan sebelumnya" why="Pemegang ≥1% yang menambah, mengurangi, baru masuk, atau tidak lagi tercatat. Keluar bisa berarti dijual habis atau turun di bawah 1%.">
        {ins.moves ? (
          <div className="grid gap-x-3 lg:grid-cols-2">
            <Moves title="Menambah" items={ins.moves.up} tone="up" onOpen={onIssuer} />
            <Moves title="Mengurangi" items={ins.moves.down} tone="down" onOpen={onIssuer} />
            <Moves title="Baru masuk ≥1%" items={ins.moves.fresh} tone="up" onOpen={onIssuer} />
            <Moves title="Tidak lagi tercatat ≥1%" items={ins.moves.exits} tone="down" onOpen={onIssuer} />
          </div>
        ) : <Empty>Unggah laporan bulan lain (sebelum atau sesudah {date}) untuk melihat siapa menambah dan mengurangi.</Empty>}
      </Card>
    </div>
  );
}
