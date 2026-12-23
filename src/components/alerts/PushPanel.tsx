"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { DEFAULT_PUSH, PUSH_PREFS_KEY, pushDisable, pushEnable, pushIsOn, pushSupported, pushTest, type PushPrefsUi } from "@/lib/pushClient";

const LEVELS: [number, string][] = [[3_000_000, "$3 juta"], [5_000_000, "$5 juta"], [10_000_000, "$10 juta"], [25_000_000, "$25 juta"]];

/** Notifikasi latar belakang: tetap masuk ke HP atau laptop walau terminal ditutup. */
export function PushPanel() {
  const [on, setOn] = useState(false);
  const [prefs, setPrefs] = useState<PushPrefsUi>(DEFAULT_PUSH);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(true);

  useEffect(() => {
    setOk(pushSupported());
    setOn(pushIsOn());
    try { setPrefs({ ...DEFAULT_PUSH, ...JSON.parse(localStorage.getItem(PUSH_PREFS_KEY) ?? "{}") }); } catch { /* default */ }
  }, []);

  const apply = async (next: PushPrefsUi) => {
    setPrefs(next);
    if (!on) return;
    setBusy(true);
    setMsg(await pushEnable(next));
    setBusy(false);
  };
  const toggle = async () => {
    setBusy(true);
    setMsg(null);
    if (on) { await pushDisable(); setOn(false); }
    else { const e = await pushEnable(prefs); setMsg(e); setOn(!e); }
    setBusy(false);
  };
  const [test, setTest] = useState<{ ok: boolean; msg: string } | null>(null);
  const runTest = async () => { setBusy(true); setTest(null); setTest(await pushTest()); setBusy(false); };
  const sw = (label: string, v: boolean, f: (b: boolean) => PushPrefsUi) => (
    <label className="flex cursor-pointer items-center gap-2 text-[13px]">
      <input type="checkbox" checked={v} disabled={busy} onChange={(e) => void apply(f(e.target.checked))} /> {label}
    </label>
  );

  return (
    <div className="rounded-2xl bg-gradient-to-br from-tick/10 to-transparent px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <BellRing className="size-5 text-tick" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">Notifikasi latar belakang {on && <span className="ml-1 rounded-md bg-up/15 px-1.5 py-0.5 text-[11px] font-medium text-up">aktif di perangkat ini</span>}</p>
          <p className="text-[12.5px] text-fg-dim">Tetap masuk walau terminal ditutup. Berupa ringkasan santai, paling cepat satu per kategori tiap 15 menit; alert harga dikirim segera.</p>
        </div>
        {on && <button type="button" className="btn" disabled={busy} onClick={runTest}>Kirim notifikasi uji</button>}
        <button type="button" className={`btn ${on ? "" : "btn-primary"}`} disabled={busy || !ok} onClick={toggle}>{on ? "Matikan" : "Aktifkan"}</button>
      </div>
      {!ok && <p className="mt-2 text-[12.5px] text-warn">Browser ini belum mendukung. Di iPhone, buka terminal di Safari, pilih Bagikan, lalu Tambahkan ke Layar Utama, dan aktifkan dari aplikasi itu.</p>}
      {on && <p className="mt-2 text-[11.5px] text-fg-faint">Jika notifikasi tidak muncul sebagai popup: matikan Do Not Disturb / Focus Assist di Windows (Fokus di macOS) dan pastikan notifikasi browser diizinkan. Notifikasi yang tertahan tetap ada di Notification Center.</p>}
      {test && <p className={`mt-2 text-[12.5px] ${test.ok ? "text-up" : "text-warn"}`}>{test.msg}</p>}
      {msg && <p className="mt-2 text-[12.5px] text-warn">{msg}</p>}
      {on && (
        <div className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
          {sw("Transaksi whale", prefs.whale.on, (b) => ({ ...prefs, whale: { ...prefs.whale, on: b } }))}
          {sw("Perubahan posisi whale", prefs.positions.on, (b) => ({ ...prefs, positions: { ...prefs.positions, on: b } }))}
          {sw("Berita penting", prefs.buzz.on, (b) => ({ ...prefs, buzz: { on: b } }))}
          <label className="flex items-center gap-2 text-[13px]">Nilai minimal
            <select className="input h-8" value={prefs.whale.minUsd} disabled={busy} onChange={(e) => { const n = Number(e.target.value); void apply({ ...prefs, whale: { ...prefs.whale, minUsd: n }, positions: { ...prefs.positions, minUsd: n } }); }}>
              {LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
      )}
      <p className="mt-2 text-[11.5px] text-fg-faint">Anti-spam: whale dan posisi hanya dikirim bila nilainya minimal $10 juta dan termasuk 5% terbesar belakangan ini (janggal). Paling banyak 1 notifikasi per jam dan 5 per hari; bila ada beberapa kejadian besar, yang dikirim adalah yang terbesar. Berita: paling banyak 1 per jam dan 5 per hari, hanya yang penting (peretasan, listing, atau dibahas banyak tokoh). Hari dihitung menurut WIB.</p>
      <p className="mt-2 text-[11.5px] text-fg-faint">Alert harga dari menu Tools ikut terkirim otomatis begitu notifikasi ini aktif.</p>
    </div>
  );
}
