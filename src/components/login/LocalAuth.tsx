"use client";
import { useState } from "react";

/** Daftar dan masuk dengan ID + kata sandi, untuk pelanggan yang tidak mau memakai Google. */
export function LocalAuth() {
  const [mode, setMode] = useState<"masuk" | "daftar">("masuk");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <div id="akun" className="mx-auto mt-7 w-full max-w-sm scroll-mt-24 text-left">
      <form onSubmit={submit} className="flex flex-col gap-3 rounded-2xl border border-line/50 bg-canvas/60 p-5 backdrop-blur">
        <p className="text-center text-[15px] font-bold text-fg">{mode === "daftar" ? "Buat akun baru" : "Masuk ke terminal"}</p>
        <input aria-label="ID pengguna" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false} required minLength={4} maxLength={24} placeholder="ID pengguna" className={input} />
        <input aria-label="Kata sandi" value={password} onChange={(e) => setPassword(e.target.value)} type="password" autoComplete={mode === "daftar" ? "new-password" : "current-password"} required minLength={8} maxLength={100} placeholder={mode === "daftar" ? "Kata sandi, minimal 8 karakter" : "Kata sandi"} className={input} />
        {error && <p role="alert" className="rounded-xl border border-down/30 bg-down/10 px-3 py-2 text-[12.5px] text-down">{error}</p>}
        <button disabled={busy} className="h-11 rounded-full bg-tick text-[14px] font-bold text-[#04130c] transition hover:brightness-110 disabled:opacity-60">
          {busy ? "Memproses..." : mode === "daftar" ? "Buat akun dan masuk" : "Masuk"}
        </button>
        {mode === "daftar" && <p className="text-[11px] leading-snug text-fg-faint">Tanpa email. Catat ID dan kata sandi Anda: kata sandi yang lupa hanya bisa diatur ulang lewat pemilik terminal (kontak di <a href="/harga" className="underline">halaman harga</a>). Dengan mendaftar Anda menyetujui <a href="/terms" className="underline">ketentuan</a> dan <a href="/privacy" className="underline">kebijakan privasi</a>.</p>}
      </form>
      <p className="mt-2.5 text-center text-[11.5px] text-fg-faint">
        {mode === "masuk" ? "Belum punya akun? " : "Sudah punya akun? "}
        <button type="button" onClick={() => { setMode(mode === "masuk" ? "daftar" : "masuk"); setError(null); }} className="font-semibold text-fg-dim underline underline-offset-2 hover:text-fg">{mode === "masuk" ? "Daftar" : "Masuk"}</button>
      </p>
    </div>
  );
}
