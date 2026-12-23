"use client";

import { useCallback, useEffect, useState } from "react";
import { Notice, Panel } from "@/components/ui";

interface U {
  email: string;
  name: string;
  firstSeen: number;
  lastSeen: number;
  logins: number;
  blocked: boolean;
  role: "admin" | "user";
  paidUntil: number;
}
const when = (t: number) => new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

/** Admin: daftar pengguna dan penangguhan akun. Server menolak non-admin (403), halaman ini hanya menampilkan hasilnya. */
interface AiUsage {
  usage: { day: string; enabled: boolean; provider: string; model: string; globalCalls: number; globalDailyLimit: number; spentUsd: number; budgetUsd: number; userDailyLimit: number; calls: Record<string, number>; priceNote: string };
  history: { snapshots: number; latest: string | null; oldest: string | null };
  news: { at: number; total: number; newCount: number; materialCount: number } | null;
}

function AiPanel() {
  const [d, setD] = useState<AiUsage | null>(null);
  useEffect(() => {
    void fetch("/api/admin/ai", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => setD(null));
  }, []);
  if (!d) return null;
  const pct = d.usage.budgetUsd > 0 ? Math.min(100, (d.usage.spentUsd / d.usage.budgetUsd) * 100) : 0;
  return (
    <Panel title="Pemakaian AI hari ini" meta={`${d.usage.day} · ${d.usage.enabled ? d.usage.model : "AI nonaktif"}`}>
      <div className="space-y-2 p-4 text-[13px] text-fg-dim">
        <p>Biaya: <b className="font-mono text-fg">${d.usage.spentUsd.toFixed(4)}</b> dari anggaran ${d.usage.budgetUsd.toFixed(2)} ({pct.toFixed(0)}%). Batas {d.usage.userDailyLimit} analisis baru/pengguna/hari.</p>
        <p>Panggilan LLM baru hari ini: {d.usage.globalCalls}{d.usage.globalDailyLimit > 0 ? ` dari batas ${d.usage.globalDailyLimit}` : ""} ({d.usage.provider}).</p>
        <p>Per fitur: {Object.entries(d.usage.calls).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(", ") || "belum ada"}</p>
        <p>Riwayat penutupan IDX: {d.history.snapshots} hari tersimpan{d.history.latest ? `, terbaru ${d.history.latest}` : ""}. Berita: {d.news ? `${d.news.newCount} baru, ${d.news.materialCount} material pada pemeriksaan terakhir` : "belum diperiksa"}.</p>
        <p className="text-[12px] text-fg-faint">{d.usage.priceNote} Biaya adalah perkiraan dari jumlah token; periksa tagihan sebenarnya di konsol penyedia.</p>
      </div>
    </Panel>
  );
}

export default function AdminPage() {
  const [users, setUsers] = useState<U[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const res = await fetch("/api/admin/users", { cache: "no-store" });
    const body = (await res.json()) as { users?: U[]; error?: string };
    if (!res.ok) return setError(body.error ?? "Gagal memuat.");
    setUsers(body.users ?? []);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const toggle = async (u: U) => {
    await fetch("/api/admin/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: u.email, blocked: !u.blocked }) });
    await load();
  };
  const addMonth = async (u: U) => {
    if (!window.confirm(`Tambah 30 hari untuk ${u.email}?`)) return;
    await fetch("/api/admin/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: u.email, addDays: 30 }) });
    await load();
  };
  return (
    <div className="flex flex-col gap-3 p-3 sm:p-4">
      <AiPanel />
      <Panel title="Pengguna" meta={users ? `${users.length} akun` : ""}>
        {error ? (
          <Notice error>{error}</Notice>
        ) : !users ? (
          <Notice>Memuat...</Notice>
        ) : users.length === 0 ? (
          <Notice>Belum ada pengguna tercatat. Pengguna tercatat saat login berikutnya.</Notice>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="text-fg-faint">
                <tr>
                  <th className="px-4 py-2 font-medium">Email</th>
                  <th className="px-2 py-2 font-medium">Peran</th>
                  <th className="px-2 py-2 font-medium">Login</th>
                  <th className="px-2 py-2 font-medium">Terakhir</th>
                  <th className="px-2 py-2 font-medium">Aktif sampai</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {users.map((u) => (
                  <tr key={u.email}>
                    <td className="px-4 py-2">{u.email}{u.blocked && <span className="chip ml-2 text-down">ditangguhkan</span>}</td>
                    <td className="px-2 py-2 text-fg-dim">{u.role}</td>
                    <td className="px-2 py-2 text-fg-dim">{u.logins}×</td>
                    <td className="px-2 py-2 text-fg-dim">{when(u.lastSeen)}</td>
                    <td className="px-2 py-2 text-fg-dim">
                      {u.paidUntil > Date.now() ? when(u.paidUntil) : "-"}
                      <button type="button" onClick={() => addMonth(u)} className="ml-2 rounded-lg border border-line-strong px-2 py-0.5 hover:bg-raised hover:text-fg">+30 hari</button>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button type="button" onClick={() => toggle(u)} className="rounded-lg border border-line-strong px-2.5 py-1 text-fg-dim transition hover:bg-raised hover:text-fg">
                        {u.blocked ? "Aktifkan" : "Tangguhkan"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
