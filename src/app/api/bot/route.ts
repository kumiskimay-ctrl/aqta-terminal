import { readFile } from "node:fs/promises";
import path from "node:path";
import { sessionUser } from "@/server/auth";
import { isAdmin } from "@/server/users";
import type { Summary } from "@/server/bot/report";
import type { LabRow } from "@/server/bot/lab";

/** Halaman simulasi bot latihan untuk pengguna yang login (langganan dijaga proxy). Hanya baca. */
export const dynamic = "force-dynamic";
const dir = () => process.env.BOT_VIEW_DIR || "/botdata";
const read = async (f: string) => readFile(path.join(/*turbopackIgnore: true*/ dir(), f), "utf8").catch(() => null);
const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const pct = (v: number) => `${v > 0 ? "+" : ""}${(v * 100).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
const day = (t: number) => new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "");
const card = (label: string, value: string, cls = "", note = "") => `<div class="card"><span>${label}</span><b class="${cls}">${value}</b>${note ? `<small>${note}</small>` : ""}</div>`;

/** Grafik pertumbuhan 1 modal, skala logaritma supaya naik-turun awal dan akhir sama terbaca. */
function chart(b: Summary, free: Summary) {
  const W = 700, H = 240, series = [["hold", b.hold], ["free", free.equity], ["brake", b.equity]] as const;
  const all = series.flatMap(([, v]) => v).map((v) => Math.log(Math.max(v, 1)));
  const lo = Math.min(...all), hi = Math.max(...all), step = Math.max(1, Math.floor(b.equity.length / 350));
  const line = (v: number[]) => v.map((x, i) => [i, x]).filter(([i]) => i % step === 0 || i === v.length - 1)
    .map(([i, x]) => `${((i / (v.length - 1)) * W).toFixed(1)},${(H - ((Math.log(Math.max(x, 1)) - lo) / (hi - lo || 1)) * (H - 10) - 5).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pertumbuhan modal pada data lama">${series.map(([c, v]) => `<polyline class="${c}" points="${line(v)}"/>`).join("")}</svg>
<div class="axis"><span>${day(b.t[0])}</span><span>${day(b.t[b.t.length - 1])}</span></div>
<div class="legend"><span><i class="brake"></i>Bot dengan rem</span><span><i class="free"></i>Bot tanpa rem</span><span><i class="hold"></i>Beli lalu diam</span></div>`;
}

function history(raw: string | null) {
  if (!raw) return `<p class="muted">Hasil uji belum tersedia.</p>`;
  const { brake: b, free } = JSON.parse(raw) as { brake: Summary; free: Summary };
  const row = (name: string, ret: number, dd: number, trades: number | string) => `<tr><td>${name}</td><td class="${tone(ret)}">${pct(ret)}</td><td>${pct(-dd)}</td><td>${trades}</td></tr>`;
  return `${b.killedAt ? `<p class="warn">Dalam uji ini, rem pengaman menghentikan bot pada <b>${day(b.killedAt)}</b>. Setelah itu modalnya diam, tidak diperdagangkan.</p>` : ""}
${chart(b, free)}
<div class="scroll"><table><tr><th>Cara</th><th>Hasil</th><th>Turun terdalam</th><th>Transaksi</th></tr>
${row("Bot dengan rem", b.ret, b.maxDd, b.trades)}${row("Bot tanpa rem", free.ret, free.maxDd, free.trades)}${row("Beli lalu diam", b.buyHold, b.buyHoldDd, "-")}</table></div>
<p class="muted">${n(b.days)} hari data lama, biaya sudah dihitung. "Bot tanpa rem" hanya pembanding, tidak dijalankan.</p>`;
}

/** Rincian strategi hanya untuk admin; pengguna lain hanya melihat jumlah yang lulus. */
function laboratory(raw: string | null, admin: boolean) {
  if (!raw) return `<p class="muted">Pengujian strategi belum dijalankan.</p>`;
  const j = JSON.parse(raw) as { at: number; done: boolean; total: number; rows: LabRow[] };
  const tested = j.rows.filter((r) => !r.error).length, passed = j.rows.filter((r) => r.passed).length;
  const head = `<p class="note">${j.done ? "" : "Sedang berjalan. "}<b>${passed} dari ${tested}</b> strategi yang teruji lulus syarat ketat (${day(j.at)}).${passed ? "" : " Belum ada yang layak dipakai uang asli."}</p>`;
  if (!admin) return head;
  const num = (v: number | undefined) => (v === undefined ? "-" : n(v));
  return `${head}<div class="scroll"><table><tr><th>Strategi</th><th>Aset</th><th>Vonis</th><th>Sharpe</th><th>Per tahun</th><th>Turun</th><th>Catatan</th></tr>${j.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.coin)}</td><td class="${r.passed ? "up" : "down"}">${r.error ? "gagal diuji" : r.passed ? "LULUS" : "gugur"}</td><td>${num(r.sharpe)}</td><td>${r.cagr === undefined ? "-" : pct(r.cagr)}</td><td>${r.mdd === undefined ? "-" : pct(-Math.abs(r.mdd))}</td><td>${esc(r.error ?? [...r.failed, r.note].filter(Boolean).join(", "))}</td></tr>`).join("")}</table></div>`;
}

export async function GET(req: Request) {
  const user = await sessionUser(req);
  if (!user) return new Response("Silakan login.", { status: 401 });
  const [stateRaw, ledgerRaw, test, labRaw] = await Promise.all([read("state.json"), read("ledger.jsonl"), read("backtest.json"), read("lab.json")]);
  const s = stateRaw ? JSON.parse(stateRaw) : null;
  const fills = (ledgerRaw ?? "").trim().split("\n").filter(Boolean).slice(-30).reverse().map((l) => JSON.parse(l));
  const positions = Object.entries((s?.positions ?? {}) as Record<string, { qty: number; entry: number; stop: number }>);
  const table = (head: string[], rows: string[]) => `<div class="scroll"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.join("")}</table></div>`;
  const now = s
    ? `<div class="cards">${card("Modal latihan", `${n(s.equity)} USDT`, "", "awal 10.000")}${card("Hasil", pct(s.equity / 10_000 - 1), tone(s.equity / 10_000 - 1))}${card("Status", s.killed ? "Berhenti" : "Jalan", s.killed ? "down" : "up", s.killed ? esc(s.killed) : s.lastT ? `data ${day(s.lastT)}` : "")}</div>
<h2>Posisi terbuka</h2>${positions.length ? table(["Koin", "Arah", "Harga masuk", "Batas rugi"], positions.map(([k, p]) => `<tr><td>${esc(k)}</td><td><em class="${p.qty > 0 ? "up" : "down"}">${p.qty > 0 ? "long" : "short"}</em></td><td>${n(p.entry)}</td><td>${n(p.stop)}</td></tr>`)) : `<p class="muted">Tidak ada posisi. Bot menunggu arah yang jelas.</p>`}
<h2>Transaksi terakhir</h2>${fills.length ? table(["Tanggal", "Koin", "Alasan", "Harga", "Hasil"], fills.map((f) => `<tr><td>${day(f.t)}</td><td>${esc(f.coin)}</td><td>${esc(f.reason)}</td><td>${n(f.price)}</td><td class="${tone(f.pnl ?? 0)}">${f.pnl === undefined ? "-" : n(f.pnl)}</td></tr>`)) : `<p class="muted">Belum ada transaksi.</p>`}`
    : `<p class="muted">Belum ada data simulasi.</p>`;
  const css = `:root{color-scheme:dark;--bg:#0b0f10;--panel:#141a1c;--line:#253033;--text:#e8eeed;--muted:#8b9a98;--up:#2ee59d;--down:#ff6b6b;--warn:#f5b942}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui}main{max-width:760px;margin:auto;padding:20px 16px 48px}a{color:var(--up);text-decoration:none}
h1{font-size:24px;margin:12px 0 4px}h2{font-size:16px;margin:28px 0 10px}.note,.warn{border:1px solid var(--line);border-left:3px solid var(--warn);background:var(--panel);border-radius:8px;padding:10px 12px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-top:16px}.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;display:grid}
.card span,.card small,.muted,th,.axis{color:var(--muted)}.card b{font-size:22px}.up{color:var(--up)}.down{color:var(--down)}em{font-style:normal;font-weight:600}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;background:var(--panel);border-radius:12px}td,th{border-bottom:1px solid var(--line);padding:8px 10px;text-align:left;white-space:nowrap}
svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px}polyline{fill:none;stroke-width:2;vector-effect:non-scaling-stroke}
.brake{stroke:var(--up);background:var(--up)}.free{stroke:var(--warn);background:var(--warn)}.hold{stroke:#6aa8ff;background:#6aa8ff}
.axis{display:flex;justify-content:space-between;font-size:12px}.legend{display:flex;gap:16px;flex-wrap:wrap;margin:8px 0 14px;font-size:13px}i{display:inline-block;width:12px;height:3px;margin-right:6px;vertical-align:middle}`;
  return new Response(
    `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bot latihan</title><style>${css}</style><main><a href="/">&larr; Kembali</a><h1>Bot latihan</h1><p class="note"><b>Simulasi dengan uang bohongan, bukan saran beli atau jual.</b> Aturannya masih diuji dan belum terbukti menguntungkan. Hasil masa lalu tidak menjamin hasil nanti.</p>${now}<h2>Laboratorium strategi</h2>${laboratory(labRaw, isAdmin(user))}<h2>Uji data lama</h2>${history(test)}</main></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}
