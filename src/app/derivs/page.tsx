"use client";

import { ChartPanel } from "@/components/ChartPanel";
import { DataTable, Notice, Panel, Spark, Stat, freshness, useApi, type Column } from "@/components/ui";
import { pct, price, timeWib, tone, usd } from "@/lib/format";
import { useTerminal } from "@/lib/store";
import type { BoardRow, DerivsBoard, DerivsDetail, Point } from "@/lib/types";

/** Funding per 8 jam -> persen setahun */
const annual = (rate: number) => rate * 3 * 365 * 100;
const last = (points: Point[]) => points.at(-1)?.v ?? null;

function Trend({ title, points, format, tone: color }: { title: string; points: Point[]; format: (v: number) => string; tone?: string }) {
  const latest = last(points);
  const first = points[0]?.v;
  return (
    <Panel title={title} meta={points.length ? `${points.length} titik` : undefined}>
      {points.length < 2 || latest == null || first == null ? (
        <Notice>Binance tidak mengirim riwayat untuk metrik ini.</Notice>
      ) : (
        <div className="px-2.5 py-2">
          <p className="font-mono text-[15px] font-semibold">{format(latest)}</p>
          <p className={`text-[11px] ${tone(latest - first)}`}>
            {pct(first ? ((latest - first) / Math.abs(first)) * 100 : null)} sejak awal rentang
          </p>
          <Spark values={points.map((p) => p.v)} className={color} />
        </div>
      )}
    </Panel>
  );
}

/** Derivatif ticker aktif (funding, open interest, rasio long/short) dan papan funding semua perp Binance. */
export default function DerivsPage() {
  const { asset, run } = useTerminal();
  const pair = asset.cls === "crypto" ? asset.binance : undefined;
  const detail = useApi<DerivsDetail>(pair ? `/api/derivs?symbol=${pair}` : null, 30_000);
  const board = useApi<DerivsBoard>("/api/derivs", 30_000);
  const d = detail.data;

  const columns: Column<BoardRow>[] = [
    {
      key: "base",
      label: "Perp",
      value: (r) => r.base,
      render: (r) => <span className={`font-mono text-[11.5px] font-semibold ${r.symbol === pair ? "text-tick" : ""}`}>{r.base}</span>,
    },
    { key: "price", label: "Harga", align: "right", value: (r) => r.price, render: (r) => price(r.price) },
    { key: "ch24h", label: "24j", align: "right", value: (r) => r.ch24h, render: (r) => <span className={tone(r.ch24h)}>{pct(r.ch24h)}</span> },
    {
      key: "funding",
      label: "Funding 8j",
      align: "right",
      value: (r) => r.funding,
      render: (r) => <span className={tone(r.funding)}>{pct(r.funding * 100, 4)}</span>,
    },
    {
      key: "annual",
      label: "Setahun",
      align: "right",
      value: (r) => r.funding,
      render: (r) => <span className={tone(r.funding)}>{pct(annual(r.funding), 1)}</span>,
    },
    { key: "volume", label: "Volume 24j", align: "right", value: (r) => r.volume, render: (r) => usd(r.volume) },
  ];

  return (
    <div className="grid grid-cols-1 gap-1.5 p-1.5 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,44%)]">
      <div className="flex min-h-0 flex-col gap-1.5 lg:overflow-y-auto">
        <Panel title={`Perp ${pair ?? asset.symbol}`} meta={pair ? freshness(d, detail.error) : undefined} className="shrink-0">
          {!pair ? (
            <Notice>{asset.symbol} bukan kripto, jadi tidak punya kontrak perpetual. Pilih perp dari papan di kanan.</Notice>
          ) : detail.error && !d ? (
            <Notice error>{detail.error}. Pilih perp lain dari papan di kanan.</Notice>
          ) : !d ? (
            <Notice>Mengambil data {pair} dari Binance Futures.</Notice>
          ) : (
            <div className="grid grid-cols-2 divide-x divide-line sm:grid-cols-3 xl:grid-cols-6">
              <Stat label="Mark price" value={price(d.mark)} sub={`indeks ${price(d.index)}`} />
              <Stat
                label="Funding 8 jam"
                value={pct(d.funding * 100, 4)}
                valueClass={tone(d.funding)}
                sub={`${pct(annual(d.funding), 1)} setahun`}
              />
              <Stat label="Funding berikutnya" value={timeWib(d.nextFunding)} sub="WIB" />
              <Stat label="Open interest" value={usd(d.oi)} />
              <Stat label="Volume 24 jam" value={usd(d.volume24h)} sub={<span className={tone(d.price24h)}>{pct(d.price24h)} harga</span>} />
              <Stat
                label="Long/short akun"
                value={last(d.longShort)?.toFixed(2) ?? "–"}
                sub={last(d.longShort) != null ? `${((last(d.longShort)! / (1 + last(d.longShort)!)) * 100).toFixed(0)}% long` : undefined}
              />
            </div>
          )}
        </Panel>

        {d && (
          <div className="grid shrink-0 grid-cols-1 gap-1.5 sm:grid-cols-2">
            <Trend title="Open interest, 72 jam" points={d.oiHist} format={usd} />
            <Trend title="Rasio long/short akun, 72 jam" points={d.longShort} format={(v) => v.toFixed(3)} tone="text-wallet" />
            <Trend title="Rasio taker beli/jual, 72 jam" points={d.takerRatio} format={(v) => v.toFixed(3)} tone="text-up" />
            <Trend title="Riwayat funding, 60 periode" points={d.fundingHist} format={(v) => pct(v * 100, 4)} tone="text-fg" />
          </div>
        )}
        <ChartPanel className="h-[60dvh] shrink-0 lg:h-auto lg:min-h-72 lg:flex-1" />
      </div>

      <Panel title="Papan funding" meta={`${board.data?.rows.length ?? 0} perp, ${freshness(board.data, board.error)}`} className="h-[75dvh] lg:h-auto">
        {board.error && !board.data ? (
          <Notice error>Binance Futures gagal dimuat: {board.error}</Notice>
        ) : !board.data ? (
          <Notice>Mengambil funding semua perp USDT.</Notice>
        ) : (
          <DataTable
            rows={board.data.rows}
            columns={columns}
            rowKey={(r) => r.symbol}
            initialSort={{ key: "volume", dir: -1 }}
            onSelect={(r) => run({ type: "setTicker", symbol: r.base })}
          />
        )}
      </Panel>
    </div>
  );
}
