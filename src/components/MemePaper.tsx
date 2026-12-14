"use client";

import type { Quotes } from "@/app/api/dex/price/route";
import { Notice, Panel, useApi } from "@/components/ui";
import { execCost } from "@/lib/paperExec";
import { usd } from "@/lib/format";
import { useLocal } from "@/lib/useLocal";
import type { Alpha } from "@/server/alpha";

interface Position { id: string; symbol: string; qty: number; cost: number }
interface Account { cash: number; realized: number; open: Position[] }
const START: Account = { cash: 10_000, realized: 0, open: [] };

/** Nilai jual setelah dampak harga AMM: likuiditas habis berarti nilainya mendekati nol. */
const proceeds = (qty: number, q: { price: number; liquidity: number }) => {
  const v = qty * q.price;
  return q.liquidity > 0 ? (v / (1 + (2 * v) / q.liquidity)) * 0.999 : 0;
};

export function useMemePaper() {
  const [acct, setAcct] = useLocal<Account>("aqta:paper-meme:v1", START);
  /** Mengembalikan pesan untuk ditampilkan. */
  const buy = (t: Alpha, amount: number) => {
    if (t.security?.critical) return "Ditolak: kontrak terindikasi tidak bisa dijual.";
    if (!t.price || !(amount > 0)) return "Isi nominal yang valid.";
    if (amount > acct.cash) return "Saldo tidak cukup.";
    const { bps, refuse } = execCost({ venue: "dex", perp: false, liquidityUsd: t.liquidity, volumeUsd: t.vol24h }, amount);
    if (refuse) return refuse;
    const id = `${t.network}:${t.address}`;
    const qty = amount / (t.price * (1 + bps / 10_000));
    setAcct((a) => {
      const old = a.open.find((p) => p.id === id);
      const next = { id, symbol: t.base.symbol, qty: qty + (old?.qty ?? 0), cost: amount + (old?.cost ?? 0) };
      return { ...a, cash: a.cash - amount, open: [...a.open.filter((p) => p.id !== id), next] };
    });
    return `Terbeli ${t.base.symbol} ${usd(amount)}, slippage ${(bps / 100).toFixed(2)}%.`;
  };
  const close = (id: string, value: number) =>
    setAcct((a) => {
      const p = a.open.find((x) => x.id === id);
      if (!p) return a;
      return { cash: a.cash + value, realized: a.realized + value - p.cost, open: a.open.filter((x) => x.id !== id) };
    });
  return { acct, buy, close, reset: () => setAcct(START) };
}

export function MemePortfolio({ paper }: { paper: ReturnType<typeof useMemePaper> }) {
  const { acct, close, reset } = paper;
  const { data, error } = useApi<Quotes>(acct.open.length ? `/api/dex/price?ids=${acct.open.map((p) => p.id).join(",")}` : null, 60_000);
  const signed = (v: number) => <span className={v >= 0 ? "text-up" : "text-down"}>{v >= 0 ? "+" : "-"}{usd(Math.abs(v))}</span>;
  return (
    <Panel title="Paper trade meme" meta="Simulasi, tanpa order sungguhan">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
        <span>Saldo <b className="font-mono">{usd(acct.cash)}</b></span>
        <span>PnL terealisasi <b className="font-mono">{signed(acct.realized)}</b></span>
        <button type="button" onClick={reset} className="ml-auto text-fg-faint underline">Reset akun</button>
      </div>
      {error && <Notice>{error}</Notice>}
      {!acct.open.length && <p className="px-4 pb-3 text-sm text-fg-dim">Belum ada posisi. Buka token di bawah, lalu pilih Beli simulasi.</p>}
      {acct.open.map((p) => {
        const q = data?.[p.id];
        const value = q ? proceeds(p.qty, q) : null;
        return (
          <div key={p.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line/70 px-4 py-2 text-sm">
            <b className="min-w-20">{p.symbol}</b>
            <span className="text-fg-dim">Modal {usd(p.cost)}</span>
            <span className="font-mono">{value == null ? "Harga belum ada" : <>{usd(value)} ({signed(value - p.cost)})</>}</span>
            <button type="button" disabled={value == null} onClick={() => value != null && close(p.id, value)} className="ml-auto rounded-lg bg-raised px-3 py-1 disabled:opacity-40">Jual semua</button>
          </div>
        );
      })}
      <p className="border-t border-line/70 px-4 py-2 text-xs text-fg-faint">Sudah menghitung dampak harga pool. Gas, pajak token dan MEV belum dihitung, jadi hasil asli bisa lebih buruk.</p>
    </Panel>
  );
}
