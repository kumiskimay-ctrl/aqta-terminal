import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { LockedView } from "@/components/LockedView";
import { PushOnboarding } from "@/components/PushOnboarding";
import { TerminalShell } from "@/components/TerminalShell";
import { AlertWatcher } from "@/components/tools/AlertWatcher";
import { TerminalProvider } from "@/lib/store";
import { isAdmin } from "@/server/users";

/** Area aplikasi hanya untuk pengguna masuk: jangan diindeks mesin pencari. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function TerminalLayout({ children }: { children: ReactNode }) {
  // Proxy sudah memverifikasi sesi dan menaruh emailnya di header ini.
  const h = await headers();
  const raw = h.get("x-aqta-user");
  const locked = h.get("x-aqta-locked") === "1";
  const email = raw ? decodeURIComponent(raw) : null;
  return (
    <TerminalProvider>
      <TerminalShell email={email} admin={isAdmin(email)}>{locked ? <LockedView /> : children}</TerminalShell>
      {!locked && <AlertWatcher />}
      {!locked && <PushOnboarding />}
    </TerminalProvider>
  );
}
