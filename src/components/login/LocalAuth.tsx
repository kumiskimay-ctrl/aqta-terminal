"use client";
import { useEffect, useState } from "react";

/** Daftar dan masuk dengan ID + kata sandi, untuk pelanggan yang tidak mau memakai Google. */
export function LocalAuth() {
  const [mode, setMode] = useState<"masuk" | "daftar">("daftar");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => { if (window.location.hash === "#akun") setOpen(true); };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/auth/akun", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: mode, username, password }) });
      const d = (await r.json().catch(() => ({}))) as { error?: string; to?: string };
      if (!r.ok) { setError(d.error ?? "Gagal. Coba lagi."); setBusy(false); return; }
      window.location.href = d.to ?? "/";
    } catch {
      setError("Koneksi bermasalah. Coba lagi.");
      setBusy(false);
    }
  }

  const input = "h-11 w-full rounded-xl border border-line-strong bg-canvas/70 px-3.5 text-[14px] text-fg placeholder:text-fg-faint focus:border-tick/60 focus:outline-none";
  return (
    <div id="akun" className="mx-auto mt-6 max-w-sm scroll-mt-24 text-center">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="akun-form" className="text-[13px] font-semibold text-fg-dim underline decoration-line-strong underline-offset-4 transition hover:text-fg">
        {open ? "Tutup" : "Masuk atau daftar dengan ID dan kata sandi"}
      </button>
      {open && (
    <div id="akun-form" className="mt-4 rounded-2xl border border-line/50 bg-canvas/50 p-5 text-left">
      <div role="tablist" aria-label="Akun situs" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface/70 p-1 text-[13px] font-semibold">
        {(["daftar", "masuk"] as const).map((m) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); }} className={`rounded-xl py-2 transition ${mode === m ? "bg-tick/15 text-tick ring-1 ring-tick/40" : "text-fg-dim hover:text-fg"}`}>
            {m === "daftar" ? "Buat akun" : "Sudah punya akun"}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <label className="text-[12px] font-semibold text-fg-dim">ID pengguna
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={4} maxLength={24} placeholder="contoh: budi.trader" className={`${input} mt-1`} />
        </label>
        <label className="text-[12px] font-semibold text-fg-dim">Kata sandi
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete={mode === "daftar" ? "new-password" : "current-password"} required minLength={8} maxLength={100} placeholder={mode === "daftar" ? "minimal 8 karakter" : "kata sandi Anda"} className={`${input} mt-1`} />
        </label>
        {error && <p role="alert" className="rounded-xl border border-down/30 bg-down/10 px-3 py-2 text-[12.5px] text-down">{error}</p>}
        <button disabled={busy} className="h-11 rounded-full bg-tick text-[14px] font-bold text-[#04130c] transition hover:brightness-110 disabled:opacity-60">
          {busy ? "Memproses..." : mode === "daftar" ? "Buat akun dan masuk" : "Masuk"}
        </button>
        {mode === "daftar" ? (
          <p className="text-[11.5px] leading-snug text-fg-faint">Tanpa email. Catat ID dan kata sandi Anda: karena tidak ada email, kata sandi yang lupa hanya bisa diatur ulang lewat pemilik terminal (kontak ada di halaman harga). Dengan mendaftar Anda menyetujui <a href="/terms" className="underline">ketentuan</a> dan <a href="/privacy" className="underline">kebijakan privasi</a>.</p>
        ) : (
          <p className="text-[11.5px] leading-snug text-fg-faint">Lupa kata sandi? Hubungi pemilik terminal lewat kontak di <a href="/harga" className="underline">halaman harga</a>.</p>
        )}
      </form>
    </div>
      )}
    </div>
  );
}
