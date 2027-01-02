import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { sessionUser } from "@/server/auth";
import { isAdmin } from "@/server/users";
import { sanitizeControl, type Control } from "@/server/bot/config";
import { renderPage, type Tab } from "@/server/bot/view";

/** Halaman bot latihan untuk pengguna yang login (langganan dijaga proxy). Kendali hanya untuk admin. */
export const dynamic = "force-dynamic";
const dir = () => process.env.BOT_VIEW_DIR || "/botdata";
const controlDir = () => process.env.BOT_CONTROL_DIR || "/botcontrol";
const read = async (f: string) => readFile(path.join(/*turbopackIgnore: true*/ dir(), f), "utf8").catch(() => null);
const TABS: Tab[] = ["ringkasan", "futures", "pindai", "riwayat", "strategi", "atur"];
const tabOf = (v: unknown): Tab => TABS.find((t) => t === v) ?? "ringkasan";

const readControl = async () => {
  const raw = await readFile(path.join(/*turbopackIgnore: true*/ controlDir(), "control.json"), "utf8").catch(() => null);
  try { return sanitizeControl(raw ? JSON.parse(raw) : {}); } catch { return sanitizeControl({}); }
};

export async function POST(req: Request) {
  const user = await sessionUser(req);
  if (!isAdmin(user)) return new Response("Khusus admin.", { status: 403 });
  const origin = req.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== req.headers.get("host")) return new Response("Permintaan ditolak.", { status: 403 });
  const f = await req.formData().catch(() => null);
  if (!f) return new Response("Isi tidak valid.", { status: 400 });
  const action = String(f.get("action") ?? "");
  const c: Control = await readControl();
  if (action === "save") {
    Object.assign(c, sanitizeControl({
      ...c, capital: f.get("capital"), tf: f.get("tf"), universe: f.get("universe"), futures: f.get("futures") ?? c.futures, futuresScan: f.get("futuresScan") ?? c.futuresScan, maxLeverage: f.get("maxLeverage") ?? c.maxLeverage, compounding: f.get("compounding") !== null,
      riskPerTrade: Number(f.get("riskPerTrade")) / 100, dailyLossLimit: Number(f.get("dailyLossLimit")) / 100, maxDrawdown: Number(f.get("maxDrawdown")) / 100,
    }));
  } else if (action === "pause" || action === "resume") c.running = action === "resume";
  else if (action === "stop" || action === "unstop") c.emergency = action === "stop";
  else if (action === "reset") c.resetAt = Date.now();
  else if (action === "scan") c.scanAt = Date.now();
  else return new Response("Aksi tidak dikenal.", { status: 400 });
  await mkdir(/*turbopackIgnore: true*/ controlDir(), { recursive: true });
  const target = path.join(/*turbopackIgnore: true*/ controlDir(), "control.json");
  await writeFile(target + ".tmp", JSON.stringify(c));
  await rename(target + ".tmp", target);
  return new Response(null, { status: 303, headers: { location: `/api/bot?tab=${tabOf(f.get("tab"))}` } });
}

export async function GET(req: Request) {
  const user = await sessionUser(req);
  if (!user) return new Response("Silakan login.", { status: 401 });
  const [stateRaw, ledgerRaw, testRaw, lab, status, liveRaw, control, research, journal] = await Promise.all([read("state-paper.json"), read("ledger-paper.jsonl"), read("backtest.json"), read("lab.json"), read("status.json"), read("state-live.json"), readControl(), read("research.json"), read("decisions.jsonl")]);
  const [futuresRaw, futuresLedger, testnetRaw] = await Promise.all([read("state-futures.json"), read("ledger-futures.jsonl"), read("state-testnet.json")]);
  const scan = await read("scan.json");
  const query = new URL(req.url).searchParams;
  const admin = isAdmin(user);
  const html = renderPage({
    admin, control, tab: tabOf(query.get("tab")), scan, page: Number(query.get("page")) || 1, now: Date.now(),
    state: stateRaw ? JSON.parse(stateRaw) : null, live: liveRaw ? JSON.parse(liveRaw) : null,
    fills: (ledgerRaw ?? "").trim().split("\n").filter(Boolean).slice(-600).reverse().map((l) => JSON.parse(l)),
    futures: futuresRaw ? JSON.parse(futuresRaw) : null, testnet: admin && testnetRaw ? JSON.parse(testnetRaw) : null,
    futuresFills: (futuresLedger ?? "").trim().split("\n").filter(Boolean).slice(-100).reverse().map((l) => JSON.parse(l)),
    status, lab, liveRaw: admin ? liveRaw : null, research: admin ? research : null, journal: admin ? journal : null,
    test: testRaw && (JSON.parse(testRaw) as { version?: number }).version === 4 ? testRaw : null,
  });
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
