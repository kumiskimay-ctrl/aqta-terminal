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
}
const when = (t: number) => new Date(t).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium", timeStyle: "short" });

/** Admin: daftar pengguna dan penangguhan akun. Server menolak non-admin (403), halaman ini hanya menampilkan hasilnya. */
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
  return (
    <div className="p-3 sm:p-4">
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
