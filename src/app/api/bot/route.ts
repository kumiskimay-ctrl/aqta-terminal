import { readFile } from "node:fs/promises";
import path from "node:path";
import { sessionUser } from "@/server/auth";

/** Halaman simulasi bot latihan untuk pengguna yang login (langganan dijaga proxy). Hanya baca. */
export const dynamic = "force-dynamic";
const dir = () => process.env.BOT_VIEW_DIR || "/botdata";
const read = async (f: string) => readFile(path.join(/*turbopackIgnore: true*/ dir(), f), "utf8").catch(() => null);
const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

export async function GET(req: Request) {
  if (!(await sessionUser(req))) return new Response("Silakan login.", { status: 401 });
  const [stateRaw, ledgerRaw, test] = await Promise.all([read("state.json"), read("ledger.jsonl"), read("backtest.txt")]);
  const s = stateRaw ? JSON.parse(stateRaw) : null;
  const fills = (ledgerRaw ?? "").trim().split("\n").filter(Boolean).slice(-50).reverse().map((l) => JSON.parse(l));
  const table = (head: string[], rows: unknown[][]) =>
    rows.length ? `<table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</table>` : "<p>Belum ada.</p>";
  const body = s
    ? `<p>Modal latihan: <b>${n(s.equity)} USDT</b> (puncak ${n(s.peak)})<br>Status: <b>${s.killed ? `BERHENTI: ${esc(s.killed)}` : "jalan"}</b><br>Data terakhir: ${s.lastT ? day(s.lastT) : "-"}</p>
<h2>Posisi terbuka</h2>${table(["Koin", "Arah", "Harga masuk", "Stop loss"], Object.entries(s.positions as Record<string, { qty: number; entry: number; stop: number }>).map(([k, p]) => [k, p.qty > 0 ? "long" : "short", n(p.entry), n(p.stop)]))}
<h2>Transaksi terakhir</h2>${table(["Tanggal", "Koin", "Alasan", "Harga", "Hasil"], fills.map((f) => [day(f.t), f.coin, f.reason, n(f.price), f.pnl === undefined ? "-" : n(f.pnl)]))}`
    : "<p>Belum ada data simulasi.</p>";
  return new Response(
    `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bot latihan</title><style>body{font:15px system-ui;margin:16px;max-width:720px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #8884;padding:4px;text-align:left}pre{white-space:pre-wrap}:root{color-scheme:light dark}</style><p><a href="/">&larr; Kembali</a></p><h1>Bot latihan (uang bohongan)</h1><p><b>Simulasi, bukan saran beli atau jual.</b> Aturannya masih diuji dan belum terbukti menguntungkan. Hasil simulasi tidak menjamin hasil nyata.</p>${body}<h2>Uji data lama</h2><pre>${esc(test ?? "Belum ada.")}</pre></html>`,
    { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
  );
}
