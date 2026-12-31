import { keyFor as prefsKey } from "./userStore";
import { rGet, rSet } from "./redis";
import { DEFAULT_ACCT, cleanAcct, mergeAcct, type Acct } from "@/lib/paper";

/** Akun paper trading per pengguna. Kunci dari hash email sesi, bukan dari input klien. Riwayat hanya bertambah (digabung), tidak pernah dihapus oleh klien. */
export const paperKey = (email: string) => prefsKey(email).replace(/:prefs:v1$/, ":paper:v1");

export async function getPaper(email: string): Promise<Acct | null> {
  const raw = await rGet(paperKey(email));
  if (raw == null) return null;
  try {
    return cleanAcct(JSON.parse(String(raw)));
  } catch {
    return null;
  }
}

export async function putPaper(email: string, incoming: Acct): Promise<Acct> {
  const existing = await getPaper(email);
  const merged = existing ? mergeAcct(existing, incoming) : mergeAcct(DEFAULT_ACCT, incoming);
  await rSet(paperKey(email), JSON.stringify(merged));
  return merged;
}
