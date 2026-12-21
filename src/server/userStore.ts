import { createHash } from "node:crypto";
import { isEcosystem, type Ecosystem } from "@/lib/ecosystem";
import { rGet, rSet, redisKind } from "./redis";

/**
 * Penyimpanan preferensi per pengguna. Kunci diturunkan dari hash email sesi (bukan dari input klien),
 * sehingga satu pengguna tidak bisa membaca atau menulis data pengguna lain.
 */
export interface UserPrefs {
  lastEco: Ecosystem | null;
  updatedAt: number;
}

const EMPTY: UserPrefs = { lastEco: null, updatedAt: 0 };

export const hashEmail = (email: string): string => createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
export const keyFor = (email: string): string => `aqta:user:${hashEmail(email)}:prefs:v1`;
export const storeKind = redisKind;

function parse(raw: unknown): UserPrefs {
  try {
    const o = JSON.parse(String(raw)) as Partial<UserPrefs>;
    return { lastEco: isEcosystem(o.lastEco) ? o.lastEco : null, updatedAt: typeof o.updatedAt === "number" ? o.updatedAt : 0 };
  } catch {
    return EMPTY;
  }
}

export async function getPrefs(email: string): Promise<UserPrefs> {
  const raw = await rGet(keyFor(email));
  return raw == null ? EMPTY : parse(raw);
}

/** Gabungkan perubahan yang sudah divalidasi ke preferensi pengguna ini saja. */
export async function setPrefs(email: string, patch: { lastEco?: Ecosystem }): Promise<UserPrefs> {
  const next: UserPrefs = { ...(await getPrefs(email)), updatedAt: Date.now() };
  if (isEcosystem(patch.lastEco)) next.lastEco = patch.lastEco;
  await rSet(keyFor(email), JSON.stringify(next));
  return next;
}
