"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { WhaleData } from "@/app/api/whales/route";
import { Icon } from "@/components/icons";
import { Notice, Panel, Pills, SkeletonRows, useApi } from "@/components/ui";
import { usd } from "@/lib/format";
import type { WhaleEvent } from "@/server/whales";
import { ago } from "./time";

type Kind = "all" | "position" | "trade" | "onchain";
const PREF_KEY = "aqta:alerts:v1";

const STYLE: Record<WhaleEvent["side"], { dot: string; chip: string; label: string }> = {
  long: { dot: "bg-up", chip: "text-up", label: "LONG" },
  short: { dot: "bg-down", chip: "text-down", label: "SHORT" },
  buy: { dot: "bg-up", chip: "text-up", label: "BELI" },
  sell: { dot: "bg-down", chip: "text-down", label: "JUAL" },
  transfer: { dot: "bg-wallet", chip: "text-wallet", label: "TRANSFER" },
};

const KIND_LABEL: Record<WhaleEvent["kind"], string> = { position: "Posisi whale", trade: "Trade besar", onchain: "On-chain" };

/** Feed alert whale real-time + notifikasi browser untuk event di atas ambang. */
export function LiveFeed() {
  const { data, error } = useApi<WhaleData>("/api/whales", 15_000);
  const [kind, setKind] = useState<Kind>("all");
  const [min, setMin] = useState("1000000");
  const [coin, setCoin] = useState("");
  const [notify, setNotify] = useState(false);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREF_KEY) ?? "{}") as { min?: string; notify?: boolean };
      if (p.min) setMin(p.min);
      if (p.notify && typeof Notification !== "undefined" && Notification.permission === "granted") setNotify(true);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ min, notify }));
    } catch {}
  }, [min, notify]);

  const events = useMemo(
    () =>
      (data?.events ?? []).filter(
        (e) => (kind === "all" || e.kind === kind) && e.usd >= Number(min) && (!coin || e.coin.toLowerCase().includes(coin.toLowerCase())),
      ),
    [data, kind, min, coin],
  );

  // Notifikasi untuk event baru sejak muat terakhir.
  useEffect(() => {
    if (!data) return;
    if (!seen.current) {
      seen.current = new Set(data.events.map((e) => e.id));
      return;
    }
    const fresh = events.filter((e) => !seen.current!.has(e.id));
    data.events.forEach((e) => seen.current!.add(e.id));
    if (notify && fresh.length && typeof Notification !== "undefined" && Notification.permission === "granted") {
      for (const e of fresh.slice(0, 3)) new Notification(`🐋 ${e.title}`, { body: e.detail, tag: e.id });
    }
  }, [data, events, notify]);

  const toggleNotify = async () => {
    if (notify) return setNotify(false);
    if (typeof Notification === "undefined") return alertUnsupported();
    const p = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    setNotify(p === "granted");
  };

  const sums = useMemo(() => {
    const hour = Date.now() - 3600_000;
    const recent = (data?.events ?? []).filter((e) => e.t > hour);
    const buy = recent.filter((e) => e.side === "buy" || e.side === "long").reduce((a, b) => a + b.usd, 0);
    const sell = recent.filter((e) => e.side === "sell" || e.side === "short").reduce((a, b) => a + b.usd, 0);
    return { buy, sell, n: recent.length };
  }, [data]);

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel
        title="Live whale feed"
        meta={data?.warming ? "memanaskan pengawas… event pertama muncul dalam 1–2 menit" : `${events.length} event`}
        className="min-h-[70dvh]"
      >
        <div className="flex flex-col gap-2 border-b border-line/70 px-3 py-2.5">
          <div className="flex flex-col gap-2 md:flex-row md:items-center">
            <Pills
              options={[
                ["all", "Semua"],
                ["position", "Posisi long/short"],
                ["trade", "Trade besar"],
                ["onchain", "On-chain"],
              ]}
              value={kind}
              onChange={setKind}
            />
            <input value={coin} onChange={(e) => setCoin(e.target.value)} placeholder="Filter koin…" className="input h-8 md:ml-auto md:w-36" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Pills
              options={[
                ["300000", "≥ $300K"],
                ["1000000", "≥ $1M"],
                ["5000000", "≥ $5M"],
                ["10000000", "≥ $10M"],
              ]}
              value={min}
              onChange={setMin}
            />
            <button type="button" onClick={toggleNotify} className={`btn ml-auto h-8 text-[12px] ${notify ? "btn-primary" : ""}`}>
              {notify ? "🔔 Notifikasi aktif" : "🔕 Aktifkan notifikasi"}
            </button>
          </div>
        </div>
        {error && !data ? (
          <Notice error>{error}</Notice>
        ) : !data ? (
          <SkeletonRows rows={10} />
        ) : events.length === 0 ? (
          <Notice>
            {data.warming
              ? "Pengawas baru mulai. Ia mencatat posisi awal dulu, lalu melaporkan setiap perubahan besar. Biarkan halaman terbuka beberapa menit."
              : "Belum ada event di atas ambang. Turunkan ambang atau tunggu sebentar."}
          </Notice>
        ) : (
          <ul className="min-h-0 flex-1 divide-y divide-line/50 overflow-y-auto">
            {events.map((e) => {
              const s = STYLE[e.side];
              return (
                <li key={e.id} className="flex gap-3 px-4 py-3 transition hover:bg-raised/40">
                  <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${s.dot} shadow-[0_0_10px_currentColor]`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{e.title}</span>
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-fg-dim">{e.detail}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className={`chip ${s.chip}`}>{s.label}</span>
                      <span className="chip">{KIND_LABEL[e.kind]}</span>
                      <span className="chip">{e.venue}</span>
                      <span className="text-[11px] text-fg-faint">{ago(e.t)}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-mono text-[15px] font-semibold">{usd(e.usd)}</span>
                    {e.link && (
                      <a href={e.link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[11px] text-fg-dim hover:text-tick">
                        Detail <Icon name="external" size={12} />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <div className="flex flex-col gap-3">
        <Panel title="Arus whale 1 jam terakhir">
          <div className="space-y-3 px-4 py-3">
            <div>
              <div className="flex justify-between text-[12px]">
                <span className="text-up">Beli / long {usd(sums.buy)}</span>
                <span className="text-down">Jual / short {usd(sums.sell)}</span>
              </div>
              <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-raised">
                <div className="bg-up" style={{ width: `${sums.buy + sums.sell ? (sums.buy / (sums.buy + sums.sell)) * 100 : 50}%` }} />
                <div className="flex-1 bg-down" />
              </div>
            </div>
            <p className="text-[12px] text-fg-dim">{sums.n} event whale dalam 1 jam terakhir.</p>
          </div>
        </Panel>
        <Panel title="Sumber yang dipantau">
          <ul className="space-y-2 px-4 py-3 text-[12px] text-fg-dim">
            <li>• <b className="text-fg">Hyperliquid</b>: {data?.whales ?? 0} akun terbesar, dicek tiap ±1 menit (buka, tambah, kurangi, balik, tutup posisi ≥ $1M).</li>
            <li>• <b className="text-fg">OKX perp</b>: market order besar BTC, ETH, SOL, XRP, DOGE, SUI, PEPE, HYPE.</li>
            <li>• <b className="text-fg">Coinbase spot</b>: beli/jual besar BTC, ETH, SOL (arus institusi AS).</li>
            <li>• <b className="text-fg">On-chain</b>: transfer USDT/USDC ≥ $2M di Ethereum, BNB Chain, Arbitrum, Base; ETH & BTC besar. Label bursa dikenali otomatis.</li>
          </ul>
          {data && Object.keys(data.errors).length > 0 && (
            <p className="border-t border-line/50 px-4 py-2 text-[11px] text-down">Sedang gagal: {Object.keys(data.errors).join(", ")}</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

function alertUnsupported() {
  // Safari iOS hanya mendukung notifikasi bila web dipasang ke layar utama.
  window.alert("Browser ini belum mendukung notifikasi. Di iPhone, tambahkan AQUANT LABS ke Layar Utama dulu.");
}
