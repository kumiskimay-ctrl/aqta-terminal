import { peek } from "@/server/cache";
import { MARKETS_KEY } from "@/server/markets";
import { pct } from "@/lib/format";
import type { MarketRow } from "@/lib/types";

const usd = (n: number | null) => (n == null ? "-" : n >= 1 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `$${n.toPrecision(3)}`);

/** Cuplikan pasar untuk pengunjung yang belum login: 8 koin teratas dari salinan cron di Redis. Tanpa AI, tanpa data pengguna. */
export async function MarketPreview() {
  const m = await peek<MarketRow[]>(MARKETS_KEY).catch(() => null);
  if (!m || Date.now() - m.at > 60 * 60_000) return null; // data lebih dari satu jam tidak ditampilkan
  const rows = m.value.filter((r) => r.rank != null && !/^(USDT|USDC|DAI|USDE|FDUSD|TUSD|USDS|PYUSD)$/i.test(r.symbol) && /^[A-Za-z0-9]{2,8}$/.test(r.symbol)).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999)).slice(0, 8);
  if (rows.length < 4) return null;
  const mins = Math.max(1, Math.round((Date.now() - m.at) / 60_000));
  return (
    <section aria-label="Cuplikan pasar" className="mx-auto w-full max-w-2xl">
      <div className="overflow-hidden rounded-2xl border border-line bg-panel/80">
        <table className="w-full text-[13px]">
          <thead className="text-left text-[11.5px] text-fg-faint">
            <tr><th className="px-4 py-2 font-medium">Koin</th><th className="px-2 py-2 text-right font-medium">Harga</th><th className="px-4 py-2 text-right font-medium">24 jam</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-line/60">
                <td className="px-4 py-2 text-fg"><span className="font-semibold">{r.symbol.toUpperCase()}</span> <span className="text-fg-faint">{r.name}</span></td>
                <td className="px-2 py-2 text-right tabular-nums text-fg">{usd(r.price)}</td>
                <td className={`px-4 py-2 text-right tabular-nums ${(r.ch24h ?? 0) >= 0 ? "text-up" : "text-down"}`}>{pct(r.ch24h)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-center text-[11.5px] text-fg-faint">Data pasar nyata, diperbarui {mins} menit lalu. Bukan saran investasi.</p>
    </section>
  );
}
