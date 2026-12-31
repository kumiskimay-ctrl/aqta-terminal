"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { WhaleData } from "@/app/api/whales/route";
import { Icon } from "@/components/icons";
import { Notice, Panel, Pills, SkeletonRows, useApi } from "@/components/ui";
import { usd } from "@/lib/format";
import { analyzeWhales } from "@/lib/whaleAnalysis";
import type { WhaleEvent } from "@/server/whales";
import { askPermission, notifyState, showNote } from "@/lib/notify";
import { ago } from "./time";
import { WhaleAnalysisPanel } from "./WhaleAnalysis";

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
  const [kind, setKind] = useState<Kind>("all");
  const [min, setMin] = useState("1000000");
  const [coin, setCoin] = useState("");
  const [notify, setNotify] = useState(false);
  // Bila notifikasi di halaman ini aktif, tetap ambil data walau tab tersembunyi.
  const { data, error } = useApi<WhaleData>("/api/whales", 30_000, notify);
  const [nMin, setNMin] = useState("5000000");
  const [msg, setMsg] = useState<string | null>(null);
  const pending = useRef<WhaleEvent[]>([]);
  const lastSent = useRef(0);
  const [win, setWin] = useState("1");
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(PREF_KEY) ?? "{}") as { min?: string; notify?: boolean; nMin?: string };
      if (p.min) setMin(p.min);
      if (p.nMin) setNMin(p.nMin);
      if (p.notify && notifyState() === "granted") setNotify(true);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ min, notify, nMin }));
    } catch {}
  }, [min, notify, nMin]);

  const events = useMemo(
    () =>
      (data?.events ?? []).filter(
        (e) => (kind === "all" || e.kind === kind) && e.usd >= Number(min) && (!coin || e.coin.toLowerCase().includes(coin.toLowerCase())),
      ),
    [data, kind, min, coin],
  );

  // Notifikasi santai: hanya event besar, digabung jadi satu, maksimal sekali per 3 menit, dan tidak muncul saat halaman ini sedang dilihat.
  useEffect(() => {
    if (!data) return;
    if (!seen.current) { seen.current = new Set(data.events.map((e) => e.id)); return; }
    const fresh = data.events.filter((e) => !seen.current!.has(e.id));
    data.events.forEach((e) => seen.current!.add(e.id));
    if (!notify) { pending.current = []; return; }
    pending.current.push(...fresh.filter((e) => e.usd >= Number(nMin)));
    const viewing = document.visibilityState === "visible" && document.hasFocus();
    if (viewing) { pending.current = []; return; }
    if (!pending.current.length || Date.now() - lastSent.current < 180_000) return;
    const list = [...pending.current].sort((a, b) => b.usd - a.usd); pending.current = []; lastSent.current = Date.now();
    const top = list[0];
    const title = list.length === 1 ? top.title : `${list.length} event whale baru`;
    const body = list.length === 1 ? top.detail : `Terbesar: ${top.title}${list[1] ? `. Lalu: ${list[1].title}` : ""}${list.length > 2 ? ` dan ${list.length - 2} lainnya` : ""}.`;
    void showNote(title, body, "whale-digest", "/");
  }, [data, notify, nMin]);

  const toggleNotify = async () => {
    setMsg(null);
    if (notify) return setNotify(false);
    const p = await askPermission();
    if (p === "unsupported") return setMsg("Browser ini belum mendukung notifikasi. Di iPhone, tambahkan AQUANT CORE ke Layar Utama dulu.");
    if (p === "denied") return setMsg("Notifikasi diblokir di browser. Buka pengaturan situs (ikon gembok di bilah alamat), izinkan Notifikasi, lalu coba lagi.");
    if (p !== "granted") return setMsg("Izin notifikasi belum diberikan.");
    setNotify(true);
    const ok = await showNote("Notifikasi whale aktif", `Anda hanya akan diberi tahu untuk event ≥ ${usd(Number(nMin))}, digabung dan paling sering sekali per 3 menit.`, "whale-test", "/");
    if (!ok) setMsg("Izin sudah diberikan, tetapi browser menolak menampilkan notifikasi. Periksa mode Jangan Ganggu atau pengaturan sistem.");
  };
  const sendTest = async () => {
    setMsg(null);
    const ok = await showNote("Tes notifikasi", "Jika Anda melihat ini, notifikasi berfungsi.", "whale-test", "/");
    setMsg(ok ? "Tes terkirim. Cek pojok layar atau pusat notifikasi." : "Tes gagal. Pastikan izin notifikasi aktif dan mode Jangan Ganggu mati.");
  };

  const analysis = useMemo(() => analyzeWhales(data?.events ?? [], data?.positions ?? [], Number(win)), [data, win]);

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_28rem]">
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
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {notify && (
                <select value={nMin} onChange={(e) => setNMin(e.target.value)} className="input h-8 text-[12px]" aria-label="Ambang notifikasi">
                  <option value="3000000">Beri tahu ≥ $3M</option>
                  <option value="5000000">Beri tahu ≥ $5M</option>
                  <option value="10000000">Beri tahu ≥ $10M</option>
                  <option value="25000000">Beri tahu ≥ $25M</option>
                </select>
              )}
              {notify && <button type="button" onClick={sendTest} className="btn h-8 text-[12px]">Tes</button>}
              <button type="button" onClick={toggleNotify} className={`btn inline-flex h-8 items-center gap-1.5 text-[12px] ${notify ? "btn-primary" : ""}`}>
                {notify ? <Bell className="size-3.5" aria-hidden /> : <BellOff className="size-3.5" aria-hidden />}
                {notify ? "Notifikasi aktif" : "Aktifkan notifikasi"}
              </button>
            </div>
          </div>
          {(notify || msg) && <p className="text-[11.5px] leading-snug text-fg-faint">{msg ?? `Mode tenang: hanya event ≥ ${usd(Number(nMin))}, digabung jadi satu pemberitahuan, paling sering sekali per 3 menit, tanpa suara, dan tidak muncul saat halaman ini sedang Anda lihat. Berfungsi selama aplikasi terbuka di tab atau latar belakang; belum bisa saat browser ditutup.`}</p>}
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
      <div className="flex flex-col gap-3 xl:sticky xl:top-3 xl:max-h-[calc(100dvh-7rem)] xl:self-start xl:overflow-y-auto">
        <Panel title={`Arus whale ${win} jam terakhir`}>
          <div className="space-y-3 px-4 py-3">
            <Pills
              options={[
                ["1", "1 jam"],
                ["6", "6 jam"],
                ["24", "24 jam"],
              ]}
              value={win}
              onChange={setWin}
            />
            <div>
              <div className="flex justify-between text-[12px]">
                <span className="text-up">Beli / long {usd(analysis.flowBull)}</span>
                <span className="text-down">Jual / short {usd(analysis.flowBear)}</span>
              </div>
              <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-raised">
                <div className="bg-up" style={{ width: `${analysis.flowBull + analysis.flowBear ? (analysis.flowBull / (analysis.flowBull + analysis.flowBear)) * 100 : 50}%` }} />
                <div className="flex-1 bg-down" />
              </div>
            </div>
            <p className="text-[12px] text-fg-dim">
              {analysis.total} event whale, {analysis.directionalN} di antaranya punya arah jelas.
              {analysis.unknown.n > 0 && ` ${analysis.unknown.n} transfer (${usd(analysis.unknown.usd)}) tanpa arah tidak dihitung.`}
              {analysis.roundTrips.pairs > 0 && ` ${analysis.roundTrips.pairs} pasang transfer bolak-balik dibuang.`}
            </p>
          </div>
        </Panel>
        <WhaleAnalysisPanel a={analysis} activeCoin={coin} onPickCoin={setCoin} />
      </div>
    </div>
  );
}
