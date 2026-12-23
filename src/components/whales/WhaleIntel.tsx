"use client";

import { useEffect, useRef, useState } from "react";
import { LiveFeed } from "@/components/alerts/LiveFeed";
import { askPermission, showNote } from "@/lib/notify";
import { ago } from "@/components/alerts/time";
import { Notice, Panel, Pills, freshness, useApi } from "@/components/ui";
import { price, usd } from "@/lib/format";
import { useLocal } from "@/lib/useLocal";
import type { HolderData, WalletData, BoardData, IntelData } from "./types";
import { WhaleVerdictCard } from "./WhaleVerdictCard";

type View = "ai" | "board" | "wallet" | "holders" | "feed";
const VIEWS: [View, string][] = [["ai", "Ringkasan AI"], ["board", "Dashboard whale"], ["wallet", "Wallet tracker"], ["holders", "Holder token"], ["feed", "Live feed"]];
const CHAINS: [string, string][] = [["ethereum", "Ethereum"], ["base", "Base"], ["arbitrum", "Arbitrum"], ["optimism", "Optimism"], ["polygon", "Polygon"]];
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const pn = (x: number | null | undefined) => (x == null || x === 0 ? "text-fg-dim" : x > 0 ? "text-up" : "text-down");
const sg = (x: number) => `${x > 0 ? "+" : x < 0 ? "-" : ""}${usd(Math.abs(x))}`;
const P = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "–" : `${(x * 100).toFixed(d)}%`);

function Tile({ label, value, sub, cls = "" }: { label: string; value: string; sub?: string; cls?: string }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line/40 bg-raised/40 px-3 py-2">
      <p className="truncate text-[11px] text-fg-dim">{label}</p>
      <p className={`truncate font-mono text-[16px] font-semibold ${cls}`}>{value}</p>
      {sub && <p className="truncate text-[11px] text-fg-faint">{sub}</p>}
    </div>
  );
}
const Th = ({ children, right }: { children?: React.ReactNode; right?: boolean }) => <th className={`px-3 py-2 font-medium ${right ? "text-right" : "text-left"}`}>{children}</th>;
const Td = ({ children, right, cls = "" }: { children?: React.ReactNode; right?: boolean; cls?: string }) => <td className={`px-3 py-2 ${right ? "text-right font-mono" : ""} ${cls}`}>{children}</td>;
const Table = ({ head, children }: { head: React.ReactNode; children: React.ReactNode }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-[12.5px]">
      <thead><tr className="border-b border-line/70 text-[11px] text-fg-dim">{head}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);

/* ---------------- Ringkasan AI ---------------- */
function AiView({ coin: initial }: { coin: string }) {
  const [coin, setCoin] = useState(initial);
  const [draft, setDraft] = useState("");
  useEffect(() => setCoin(initial), [initial]);
  const { data, error, loading } = useApi<IntelData>(`/api/whales/intel?coin=${encodeURIComponent(coin)}`, 60_000);
  return (
    <Panel title={`Whale → pasar: ${coin}`} meta={data ? `${data.quant ? `Quant ${data.quant.decision} · ` : ""}${freshness({ at: data.at, stale: false }, error)}` : ""}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-4 py-2.5">
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); const c = draft.trim().toUpperCase().replace(/USDT$/, ""); if (c) setCoin(c); setDraft(""); }}>
          <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Koin lain (SOL, HYPE…)" className="input h-8 w-44" />
          <button className="btn" type="submit">Analisis</button>
        </form>
        <Pills options={["BTC", "ETH", "SOL", "XRP", "DOGE", "HYPE"].map((c) => [c, c] as [string, string])} value={coin} onChange={setCoin} />
        {loading && <span className="text-[11.5px] text-fg-dim">mengumpulkan data whale…</span>}
      </div>
      {error && <Notice error>{error}</Notice>}
      {!data && !error && <Notice>Memanaskan watcher whale dan mengambil konteks pasar dari Quant. Pertama kali bisa 10–30 detik.</Notice>}
      {data && <WhaleVerdictCard w={data} confluence={data.confluence} />}
    </Panel>
  );
}

/* ---------------- Dashboard ---------------- */
function Dir({ e }: { e: BoardData["top"][number] }) {
  if (e.kind === "position") return <span className={e.side === "long" ? "text-up" : "text-down"}>{e.action?.toUpperCase()} {e.side.toUpperCase()}</span>;
  if (e.kind === "trade") return <span className={e.side === "buy" ? "text-up" : "text-down"}>{e.side === "buy" ? "BELI" : "JUAL"} (taker)</span>;
  if (e.toCex || e.flow === "cex_in") return <span className="text-down">Masuk CEX</span>;
  if (e.fromCex || e.flow === "cex_out") return <span className="text-up">Keluar CEX</span>;
  if (e.flow === "internal") return <span className="text-fg-dim">Internal bursa</span>;
  if (e.flow === "mint") return <span className="text-wallet">Mint</span>;
  if (e.flow === "burn") return <span className="text-wallet">Burn</span>;
  return <span className="text-wallet">Transfer</span>;
}

function BoardView() {
  const { data, error } = useApi<BoardData>("/api/whales/board", 60_000);
  const [minUsd, setMinUsd] = useState("0");
  const [net, setNet] = useState("all");
  if (error) return <Panel title="Dashboard whale"><Notice error>{error}</Notice></Panel>;
  if (!data) return <Panel title="Dashboard whale"><Notice>Memuat dashboard whale…</Notice></Panel>;
  const top = data.top.filter((e) => e.usd >= Number(minUsd) && (net === "all" || e.venue === net));
  const acc = [...data.coins].filter((c) => c.posNet > 0 || c.accWallets > 0).sort((a, b) => b.posNet - a.posNet).slice(0, 8);
  const dist = [...data.coins].filter((c) => c.posNet < 0 || c.distWallets > 0).sort((a, b) => a.posNet - b.posNet).slice(0, 8);
  const venues = [...new Set(data.top.map((e) => e.venue))];
  const sinceMin = Math.round(data.exchange.coverage.sinceMs / 60000);
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Top transaksi whale (24 jam)" meta={`${top.length} event · diperbarui ${ago(data.at)}`}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line/70 px-4 py-2.5 text-[12px]">
          <span className="text-fg-dim">Minimal</span>
          <Pills options={[["0", "Semua"], ["1000000", "$1M"], ["5000000", "$5M"], ["20000000", "$20M"]]} value={minUsd} onChange={setMinUsd} />
          <span className="ml-2 text-fg-dim">Jaringan/venue</span>
          <Pills options={[["all", "Semua"], ...venues.map((v) => [v, v] as [string, string])]} value={net} onChange={setNet} />
        </div>
        <Table head={<><Th>Waktu</Th><Th>Venue</Th><Th>Aset</Th><Th right>Nilai</Th><Th>Arah</Th><Th>Dari → Ke</Th><Th>Catatan</Th><Th>Tx</Th></>}>
          {top.map((e) => (
            <tr key={e.id} className="border-b border-line/40 align-top">
              <Td cls="whitespace-nowrap text-fg-dim">{ago(e.t)}</Td>
              <Td>{e.venue}</Td>
              <Td cls="font-semibold">{e.coin}</Td>
              <Td right>{usd(e.usd)}</Td>
              <Td><Dir e={e} /></Td>
              <Td cls="text-fg-dim">
                {e.kind === "onchain" ? <>{e.fromLabel ?? (e.from ? short(e.from) : "?")} → {e.toLabel ?? (e.to ? short(e.to) : "?")}<span className="block text-[10.5px] text-fg-faint">label: {e.fromLabel || e.toLabel ? e.labelSource : "tidak terverifikasi"}</span></> : e.address ? <>{short(e.address)} <span className="text-fg-faint">· {e.venue}</span></> : <span className="text-fg-faint">{e.venue} · pelaku tidak diketahui</span>}
              </Td>
              <Td cls="text-fg-dim">{e.dormant ? <span className="chip text-tick">{e.dormant}</span> : e.kind === "position" ? e.detail : ""}</Td>
              <Td>{e.link ? <a className="text-tick hover:underline" href={e.link} target="_blank" rel="noreferrer">buka</a> : "–"}</Td>
            </tr>
          ))}
          {!top.length && <tr><td colSpan={8} className="px-4 py-4 text-fg-dim">Belum ada event pada filter ini. Watcher baru berjalan ±{sinceMin} menit.</td></tr>}
        </Table>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        {([["Akumulasi whale (24 jam)", acc, "text-up"], ["Distribusi whale (24 jam)", dist, "text-down"]] as const).map(([title, rows, cls]) => (
          <Panel key={title} title={title} meta="perubahan posisi perp Hyperliquid">
            <Table head={<><Th>Koin</Th><Th right>Net posisi</Th><Th right>Akun acc/dist</Th><Th right>Long vs Short kini</Th><Th right>Market order net</Th></>}>
              {rows.map((c) => (
                <tr key={c.coin} className="border-b border-line/40">
                  <Td cls="font-semibold">{c.coin}</Td>
                  <Td right cls={cls}>{sg(c.posNet)}</Td>
                  <Td right>{c.accWallets}/{c.distWallets}</Td>
                  <Td right>{usd(c.longUsd)} / {usd(c.shortUsd)}</Td>
                  <Td right cls={pn(c.buyUsd - c.sellUsd)}>{sg(c.buyUsd - c.sellUsd)}</Td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5} className="px-4 py-4 text-fg-dim">Belum ada perubahan posisi yang terdeteksi.</td></tr>}
            </Table>
            <p className="px-4 py-2 text-[11px] text-fg-faint">Net posisi = (tambah − kurangi LONG) − (tambah − kurangi SHORT). Hanya perubahan ≥ $1 juta.</p>
          </Panel>
        ))}
      </div>

      <Panel title="Exchange flow monitor" meta={`on-chain · cakupan ±${sinceMin} menit`}>
        <div className="grid gap-3 p-4 lg:grid-cols-2">
          <Table head={<><Th>Aset</Th><Th right>Net 1j</Th><Th right>Net 6j</Th><Th right>Net 24j</Th><Th right>Masuk / keluar 24j</Th></>}>
            {data.exchange.assets.map((a) => (
              <tr key={a.asset} className="border-b border-line/40">
                <Td cls="font-semibold">{a.asset}</Td>
                {[1, 6, 24].map((h) => { const n = a.w[h].inUsd - a.w[h].outUsd; return <Td key={h} right cls={a.asset === "ETH" ? pn(-n) : pn(n)}>{sg(n)}</Td>; })}
                <Td right>{usd(a.w[24].inUsd)} / {usd(a.w[24].outUsd)}</Td>
              </tr>
            ))}
            {!data.exchange.assets.length && <tr><td colSpan={5} className="px-3 py-4 text-fg-dim">Belum ada transfer berlabel bursa.</td></tr>}
          </Table>
          <Table head={<><Th>Bursa</Th><Th right>Masuk 24j</Th><Th right>Keluar 24j</Th><Th right>Net</Th></>}>
            {data.exchange.venues.map((v) => (
              <tr key={v.cex} className="border-b border-line/40"><Td>{v.cex}</Td><Td right>{usd(v.inUsd)}</Td><Td right>{usd(v.outUsd)}</Td><Td right cls={pn(v.inUsd - v.outUsd)}>{sg(v.inUsd - v.outUsd)}</Td></tr>
            ))}
            {!data.exchange.venues.length && <tr><td colSpan={4} className="px-3 py-4 text-fg-dim">–</td></tr>}
          </Table>
        </div>
        <p className="px-4 pb-3 text-[11px] leading-relaxed text-fg-faint">
          Net stablecoin positif ke bursa = daya beli masuk (condong bullish); net ETH positif ke bursa = potensi tekanan jual (warna dibalik untuk ETH). Transfer antar-alamat bursa ({usd(data.exchange.internalUsd)}) dikeluarkan. {data.exchange.note}
        </p>
      </Panel>

      <Panel title="Smart money leaderboard (Hyperliquid)" meta={data.smart ? `${data.smart.universe} akun ≥ $1M dipindai` : ""}>
        {!data.smart ? <Notice>Leaderboard Hyperliquid tidak dapat dimuat saat ini.</Notice> : (
          <>
            <Table head={<><Th>Akun</Th><Th right>Nilai akun</Th><Th right>PnL 7h</Th><Th right>PnL 30h</Th><Th right>PnL semua</Th><Th right>ROI 30h</Th><Th right>Win rate</Th><Th right>PF</Th><Th>Posisi kini</Th></>}>
              {data.smart.traders.map((t) => (
                <tr key={t.address} className="border-b border-line/40 align-top">
                  <Td><a className="font-mono text-tick hover:underline" href={`https://app.hyperliquid.xyz/explorer/address/${t.address}`} target="_blank" rel="noreferrer">{t.name ?? short(t.address)}</a></Td>
                  <Td right>{usd(t.accountValue)}</Td>
                  <Td right cls={pn(t.week?.pnl)}>{t.week ? sg(t.week.pnl) : "–"}</Td>
                  <Td right cls={pn(t.month?.pnl)}>{t.month ? sg(t.month.pnl) : "–"}</Td>
                  <Td right cls={pn(t.allTime?.pnl)}>{t.allTime ? sg(t.allTime.pnl) : "–"}</Td>
                  <Td right cls={pn(t.month?.roi)}>{t.month ? P(t.month.roi, 0) : "–"}</Td>
                  <Td right>{t.fills?.winRate != null ? <>{P(t.fills.winRate, 0)}<span className="block text-[10px] text-fg-faint">n={t.fills.closes}</span></> : "–"}</Td>
                  <Td right>{t.fills?.profitFactor != null ? t.fills.profitFactor.toFixed(2) : "–"}</Td>
                  <Td cls="text-fg-dim">{t.positions.map((p) => <span key={p.coin} className={`mr-2 ${p.side === "long" ? "text-up" : "text-down"}`}>{p.coin} {p.side === "long" ? "L" : "S"} {usd(p.usd)}</span>)}</Td>
                </tr>
              ))}
              {!data.smart.traders.length && <tr><td colSpan={9} className="px-4 py-4 text-fg-dim">Tidak ada akun yang lolos filter konsistensi.</td></tr>}
            </Table>
            <p className="px-4 py-3 text-[11px] leading-relaxed text-fg-faint">{data.smart.certainty} Sumber: {data.smart.source}. Win rate dan profit factor dihitung dari fill penutupan posisi terakhir (sampel n ditampilkan); performa lalu tidak menjamin hasil berikutnya.</p>
          </>
        )}
      </Panel>
    </div>
  );
}

/* ---------------- Wallet tracker ---------------- */
interface Watch { address: string; chain: string; note: string }
const KIND: Record<string, [string, string]> = { swap: ["SWAP", "text-tick"], stable_swap: ["SWAP STABLE", "text-fg-dim"], transfer_in: ["TRANSFER MASUK", "text-wallet"], transfer_out: ["TRANSFER KELUAR", "text-wallet"], none: ["–", "text-fg-dim"] };
const VERDICT_CLS: Record<string, string> = { kuat: "border-up/50 bg-up/10", indikatif: "border-tick/50 bg-tick/10", "belum-cukup": "border-line bg-raised/50", negatif: "border-down/50 bg-down/10" };

function WatchPanel({ onOpen }: { onOpen: (w: Watch) => void }) {
  const [watch, setWatch] = useLocal<Watch[]>("aqta:whale:watch:v1", []);
  const [seen, setSeen] = useLocal<Record<string, string>>("aqta:whale:seen:v1", {});
  const [fresh, setFresh] = useState<Record<string, { n: number; summary: string }>>({});
  const [notify, setNotify] = useState(false);
  const seenRef = useRef(seen);
  seenRef.current = seen;

  useEffect(() => {
    let dead = false;
    const check = async () => {
      for (const w of watch.slice(0, 10)) {
        try {
          const r = await fetch(`/api/whales/wallet?address=${w.address}&chain=${w.chain}`, { cache: "no-store" });
          if (!r.ok) continue;
          const d = (await r.json()) as WalletData;
          const key = `${w.chain}:${w.address}`, top = d.history[0];
          if (!top || dead) continue;
          const prev = seenRef.current[key];
          if (!prev) { setSeen((s) => ({ ...s, [key]: top.hash })); continue; }
          if (prev !== top.hash) {
            const idx = d.history.findIndex((h) => h.hash === prev);
            const n = idx < 0 ? d.history.length : idx;
            setFresh((f) => ({ ...f, [key]: { n, summary: top.summary } }));
            if (notify && !(document.visibilityState === "visible" && document.hasFocus())) void showNote(`Aktivitas baru: ${w.note || short(w.address)}`, top.summary, `wallet-${key}`, "/");
          }
        } catch {}
      }
    };
    void check();
    const id = setInterval(check, 120_000);
    return () => { dead = true; clearInterval(id); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch.length, notify]);

  return (
    <Panel title="Watchlist & alert wallet" meta={`${watch.length}/10 · cek tiap 2 menit saat halaman terbuka`}>
      <div className="space-y-2 p-4">
        {watch.map((w) => {
          const key = `${w.chain}:${w.address}`, f = fresh[key];
          return (
            <div key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line/40 bg-raised/40 px-3 py-2 text-[12.5px]">
              <button className="text-left hover:underline" onClick={() => onOpen(w)}>
                <span className="font-semibold">{w.note || short(w.address)}</span>
                <span className="ml-2 font-mono text-[11px] text-fg-dim">{short(w.address)} · {w.chain}</span>
              </button>
              <span className="flex items-center gap-2">
                {f && <span className="chip text-tick" title={f.summary}>{f.n} aktivitas baru</span>}
                {f && <button className="btn" onClick={() => { setFresh((x) => { const c = { ...x }; delete c[key]; return c; }); setSeen((s) => { const c = { ...s }; delete c[key]; return c; }); }}>tandai dibaca</button>}
                <button className="text-down hover:underline" onClick={() => setWatch((l) => l.filter((x) => `${x.chain}:${x.address}` !== key))}>hapus</button>
              </span>
            </div>
          );
        })}
        {!watch.length && <p className="text-[12.5px] text-fg-dim">Belum ada wallet. Analisis sebuah alamat lalu klik “Pantau wallet ini”.</p>}
        <label className="flex items-center gap-2 pt-1 text-[12px] text-fg-dim">
          <input type="checkbox" checked={notify} onChange={async (e) => { if (e.target.checked) { const p = await askPermission(); setNotify(p === "granted"); } else setNotify(false); }} />
          Notifikasi browser untuk aktivitas baru
        </label>
        <p className="text-[11px] text-fg-faint">Alert berjalan di browser Anda (tersimpan lokal) dan hanya aktif saat aplikasi terbuka, dan notifikasi tidak muncul saat Anda sedang melihat halaman ini.</p>
      </div>
    </Panel>
  );
}

function WalletView() {
  const [chain, setChain] = useState("ethereum");
  const [draft, setDraft] = useState("");
  const [target, setTarget] = useState<{ address: string; chain: string } | null>(null);
  const [watch, setWatch] = useLocal<Watch[]>("aqta:whale:watch:v1", []);
  const { data, error, loading } = useApi<WalletData>(target ? `/api/whales/wallet?address=${target.address}&chain=${target.chain}` : null, 180_000);
  const watched = !!target && watch.some((w) => w.address.toLowerCase() === target.address.toLowerCase() && w.chain === target.chain);
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Wallet tracker" meta="EVM · data on-chain Blockscout">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const a = draft.trim(); if (/^0x[a-fA-F0-9]{40}$/.test(a)) setTarget({ address: a, chain }); }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Alamat wallet 0x…" className="input h-8 w-[22rem] max-w-full font-mono" />
            <button className="btn" type="submit">Analisis</button>
          </form>
          <Pills options={CHAINS} value={chain} onChange={setChain} />
        </div>
        {!target && <p className="px-4 pb-4 text-[12px] text-fg-dim">Tempel alamat untuk melihat portofolio, swap terverifikasi, harga beli rata-rata, PnL, win rate, dan lawan transaksi. Hanya data yang bisa diverifikasi on-chain yang dihitung.</p>}
        {target && loading && !data && <Notice>Mengambil riwayat transfer, swap, dan saldo dari {target.chain}… (10–25 detik)</Notice>}
        {error && <Notice error>{error}</Notice>}
      </Panel>

      {data && target && (
        <>
          <Panel title={data.ens ?? short(data.address)} meta={<a className="text-tick hover:underline" href={data.explorer} target="_blank" rel="noreferrer">{data.chainName} explorer ↗</a>}>
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                {data.labels.length ? data.labels.map((l) => <span key={l} className="chip text-up">{l}</span>) : <span className="chip text-fg-dim">tanpa label publik</span>}
                {data.isContract && <span className="chip text-tick">kontrak</span>}
                {data.dormancy && <span className="chip text-tick">{data.dormancy.note}</span>}
                {data.early.map((e) => <span key={e.symbol} className="chip text-up">early buyer {e.symbol}: {e.hoursAfterLaunch} jam setelah launch</span>)}
                <button className="btn ml-auto" disabled={watched} onClick={() => setWatch((l) => (l.length >= 10 || watched ? l : [...l, { address: data.address, chain: data.chain, note: data.ens ?? "" }]))}>{watched ? "Sudah dipantau" : "Pantau wallet ini"}</button>
              </div>
              <div className={`rounded-xl border px-3 py-2.5 text-[13px] ${VERDICT_CLS[data.verdict.level]}`}>
                <span className="font-semibold">{data.verdict.label}. </span>{data.verdict.reason}
                <span className="block text-[11px] text-fg-faint">Penilaian dari riwayat yang tersedia saja; bukan klaim identitas atau jaminan performa.</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                <Tile label="Nilai portofolio" value={usd(data.portfolio.totalUsd)} sub="harga sekarang" />
                <Tile label="Realized PnL" value={sg(data.pnl.realized)} cls={pn(data.pnl.realized)} sub="swap vs stablecoin" />
                <Tile label="Unrealized PnL" value={sg(data.pnl.unrealized)} cls={pn(data.pnl.unrealized)} />
                <Tile label="ROI" value={data.pnl.roi == null ? "–" : P(data.pnl.roi, 0)} cls={pn(data.pnl.roi)} sub={`modal ${usd(data.pnl.invested)}`} />
                <Tile label="Win rate" value={data.pnl.winRate == null ? "–" : P(data.pnl.winRate, 0)} sub={`${data.pnl.sells} penjualan`} />
                <Tile label="Swap / transfer" value={`${data.counts.swaps} / ${data.counts.transfersIn + data.counts.transfersOut}`} />
                <Tile label="Kirim ke CEX" value={String(data.counts.toCex)} cls={data.counts.toCex ? "text-down" : ""} />
                <Tile label="Terima dari CEX" value={String(data.counts.fromCex)} cls={data.counts.fromCex ? "text-up" : ""} />
              </div>
              <p className="rounded-lg bg-raised/50 px-3 py-2 text-[11.5px] leading-relaxed text-fg-dim">
                <b className="text-fg">Cakupan data:</b> {data.coverage.transactions} transaksi dibaca{data.coverage.oldestAt ? ` (terlama ${new Date(data.coverage.oldestAt).toLocaleDateString("id-ID")})` : ""}{data.coverage.truncated ? ", riwayat lebih lama TIDAK ikut (dibatasi halaman terbaru), jadi PnL hanya untuk jendela ini" : ""}.
                {" "}{data.coverage.pricedSwaps} swap berkuotasi stablecoin masuk PnL; {data.coverage.unpricedSwaps} swap berkuotasi aset lain tidak dihitung karena harga historis tidak tersedia. Transfer satu arah TIDAK dihitung beli/jual. {data.coverage.partial ? "Sebagian endpoint gagal dimuat, hasil bisa kurang lengkap. " : ""}
                Sumber: {data.source} · {data.freshness}.
              </p>
            </div>
          </Panel>

          <div className="grid gap-3 xl:grid-cols-2">
            <Panel title="Holdings" meta={`${data.portfolio.rows.length} aset`}>
              <Table head={<><Th>Aset</Th><Th right>Jumlah</Th><Th right>Nilai</Th><Th right>Alokasi</Th></>}>
                {data.portfolio.rows.map((r) => (
                  <tr key={r.token} className="border-b border-line/40">
                    <Td cls="font-semibold">{r.symbol}</Td>
                    <Td right>{r.amount.toLocaleString("en-US", { maximumFractionDigits: 4 })}</Td>
                    <Td right>{usd(r.usd)}</Td>
                    <Td right>{r.pct == null ? "–" : P(r.pct, 0)}</Td>
                  </tr>
                ))}
              </Table>
            </Panel>
            <Panel title="Lawan transaksi (wallet-to-wallet)" meta="transfer langsung, bukan swap">
              <Table head={<><Th>Alamat</Th><Th right>Masuk/keluar</Th><Th right>Nilai (harga kini)</Th></>}>
                {data.counterparties.map((c) => (
                  <tr key={c.address} className="border-b border-line/40">
                    <Td><span className="font-mono">{short(c.address)}</span>{c.label && <span className="chip ml-2 text-up">{c.label}</span>}</Td>
                    <Td right>{c.inN}/{c.outN}</Td>
                    <Td right>{usd(c.usd)}</Td>
                  </tr>
                ))}
                {!data.counterparties.length && <tr><td colSpan={3} className="px-3 py-4 text-fg-dim">Tidak ada transfer langsung dalam jendela data.</td></tr>}
              </Table>
            </Panel>
          </div>

          <Panel title="Kinerja per token (dari swap terverifikasi)" meta="harga beli rata-rata, PnL, fase akumulasi/distribusi">
            <Table head={<><Th>Token</Th><Th right>Beli/Jual</Th><Th right>Dibeli</Th><Th right>Dijual</Th><Th right>Harga beli rata-rata</Th><Th right>Cost basis sisa</Th><Th right>Realized</Th><Th right>Unrealized</Th><Th>Fase (7 hari)</Th></>}>
              {data.pnl.tokens.map((t) => (
                <tr key={t.token} className="border-b border-line/40">
                  <Td cls="font-semibold">{t.symbol}</Td>
                  <Td right>{t.buys}/{t.sells}</Td>
                  <Td right>{usd(t.boughtUsd)}</Td>
                  <Td right>{usd(t.soldUsd)}</Td>
                  <Td right>{t.avgBuy == null ? "–" : `$${price(t.avgBuy)}`}</Td>
                  <Td right>{t.avgCost == null ? "–" : `$${price(t.avgCost)}`}</Td>
                  <Td right cls={pn(t.realized)}>{sg(t.realized)}</Td>
                  <Td right cls={pn(t.unrealized)}>{t.unrealized == null ? "n/a" : sg(t.unrealized)}</Td>
                  <Td><span className={`chip ${t.phase === "akumulasi" ? "text-up" : t.phase === "distribusi" ? "text-down" : "text-fg-dim"}`}>{t.phase}</span></Td>
                </tr>
              ))}
              {!data.pnl.tokens.length && <tr><td colSpan={9} className="px-4 py-4 text-fg-dim">Tidak ada swap berkuotasi stablecoin dalam jendela data, jadi PnL tidak bisa dihitung.</td></tr>}
            </Table>
          </Panel>

          <Panel title="Riwayat transaksi" meta={`${data.history.length} terbaru`}>
            <Table head={<><Th>Waktu</Th><Th>Jenis</Th><Th>Ringkasan</Th><Th right>Nilai</Th><Th>Lawan</Th><Th>Tx</Th></>}>
              {data.history.map((h) => (
                <tr key={h.hash + h.summary} className="border-b border-line/40 align-top">
                  <Td cls="whitespace-nowrap text-fg-dim">{ago(h.t)}</Td>
                  <Td><span className={`chip ${KIND[h.kind][1]}`}>{KIND[h.kind][0]}</span></Td>
                  <Td>{h.summary}{(h.toCex || h.fromCex) && <span className="chip ml-2 text-tick">{h.toCex ? "ke CEX" : "dari CEX"}</span>}</Td>
                  <Td right>{h.usd == null ? "–" : usd(h.usd)}{h.usdIsNow && h.usd != null && <span className="block text-[10px] text-fg-faint">harga kini</span>}</Td>
                  <Td cls="text-fg-dim">{h.counterpartyLabel ?? (h.counterparty ? short(h.counterparty) : "–")}</Td>
                  <Td><a className="text-tick hover:underline" href={`${data.txBase}${h.hash}`} target="_blank" rel="noreferrer">buka</a></Td>
                </tr>
              ))}
            </Table>
          </Panel>
        </>
      )}
      <WatchPanel onOpen={(w) => { setChain(w.chain); setDraft(w.address); setTarget({ address: w.address, chain: w.chain }); }} />
    </div>
  );
}

/* ---------------- Holder token ---------------- */
function HoldersView() {
  const [chain, setChain] = useState("ethereum");
  const [draft, setDraft] = useState("");
  const [target, setTarget] = useState<{ token: string; chain: string } | null>(null);
  const { data, error, loading } = useApi<HolderData>(target ? `/api/whales/holders?token=${target.token}&chain=${target.chain}` : null, 120_000);
  return (
    <div className="flex flex-col gap-3">
      <Panel title="Distribusi holder token" meta="ERC-20 · Blockscout">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const a = draft.trim(); if (/^0x[a-fA-F0-9]{40}$/.test(a)) setTarget({ token: a, chain }); }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Alamat kontrak token 0x…" className="input h-8 w-[22rem] max-w-full font-mono" />
            <button className="btn" type="submit">Analisis</button>
          </form>
          <Pills options={CHAINS} value={chain} onChange={setChain} />
        </div>
        {!target && <p className="px-4 pb-4 text-[12px] text-fg-dim">Tempel alamat kontrak token untuk melihat konsentrasi kepemilikan, jenis holder (wallet, kontrak, bursa), dan perubahannya.</p>}
        {target && loading && !data && <Notice>Mengambil daftar holder…</Notice>}
        {error && <Notice error>{error}</Notice>}
      </Panel>
      {data && (
        <Panel title={`${data.symbol ?? "Token"} · ${data.name ?? ""}`} meta={`${data.chainName} · ${data.holdersCount != null ? data.holdersCount.toLocaleString("en-US") + " holder" : ""}`}>
          <div className="space-y-3 p-4">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Tile label="Holder #1" value={P(data.concentration.top1)} />
              <Tile label="Top 5" value={P(data.concentration.top5)} />
              <Tile label="Top 10" value={P(data.concentration.top10)} cls={data.concentration.top10 > 0.5 ? "text-down" : ""} />
              <Tile label="Top 25" value={P(data.concentration.top25)} />
              <Tile label="Top 50" value={P(data.concentration.top50)} />
              <Tile label="Top 10 non-kontrak" value={P(data.concentration.nonContractTop10)} sub="wallet biasa" />
            </div>
            <p className="rounded-lg bg-raised/50 px-3 py-2 text-[11.5px] text-fg-dim">
              {data.delta ? <>Perubahan sejak {Math.round(data.delta.sinceMs / 60000)} menit lalu: top 10 {data.delta.top10 >= 0 ? "+" : ""}{(data.delta.top10 * 100).toFixed(2)} poin, holder #1 {data.delta.top1 >= 0 ? "+" : ""}{(data.delta.top1 * 100).toFixed(2)} poin. </> : "Belum ada snapshot pembanding ≥ 30 menit untuk token ini: perubahan konsentrasi belum bisa dihitung (muat ulang nanti). "}
              {data.note} {data.freshness}
            </p>
            <Table head={<><Th>#</Th><Th>Alamat</Th><Th>Jenis</Th><Th right>Jumlah</Th><Th right>Nilai</Th><Th right>Porsi</Th></>}>
              {data.rows.map((r, i) => (
                <tr key={r.address} className="border-b border-line/40">
                  <Td cls="text-fg-dim">{i + 1}</Td>
                  <Td><span className="font-mono">{short(r.address)}</span>{r.label && <span className="ml-2 text-fg-dim">{r.label}</span>}</Td>
                  <Td><span className={`chip ${r.kind === "cex" ? "text-tick" : r.kind === "contract" ? "text-fg-dim" : "text-up"}`}>{r.kind}</span></Td>
                  <Td right>{r.amount.toLocaleString("en-US", { maximumFractionDigits: 0 })}</Td>
                  <Td right>{usd(r.usd)}</Td>
                  <Td right>{P(r.share, 2)}</Td>
                </tr>
              ))}
            </Table>
          </div>
        </Panel>
      )}
    </div>
  );
}

/** Whale Intelligence: arus uang whale, wallet tracker, smart money, dan hubungannya dengan sinyal Quant. */
export function WhaleIntel({ coin }: { coin: string }) {
  const [view, setView] = useState<View>("ai");
  return (
    <div className="flex flex-col gap-3">
      <Pills options={VIEWS} value={view} onChange={setView} />
      {view === "ai" && <AiView coin={coin} />}
      {view === "board" && <BoardView />}
      {view === "wallet" && <WalletView />}
      {view === "holders" && <HoldersView />}
      {view === "feed" && <LiveFeed />}
    </div>
  );
}
