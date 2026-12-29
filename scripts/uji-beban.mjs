/**
 * Uji beban menu asli. Jalankan dari laptop, SEBELUM PAYWALL dinyalakan dan saat ALLOWED_EMAILS=*.
 *   AUTH_SECRET=... node scripts/uji-beban.mjs https://aquantcore.com
 * Bertahap 10 -> 42 -> 84 permintaan per detik (42 = perkiraan 500 pengguna). Berhenti bila gagal > 5%.
 * Hanya untuk server milik sendiri.
 */
import { SignJWT } from "jose";

const base = process.argv[2]?.replace(/\/+$/, "");
const secret = process.env.AUTH_SECRET;
if (!base || !secret) {
  console.error("Pakai: AUTH_SECRET=... node scripts/uji-beban.mjs https://domain-anda");
  process.exit(1);
}
const key = new TextEncoder().encode(secret);
const cookies = await Promise.all(Array.from({ length: 500 }, (_, i) =>
  new SignJWT({ name: `uji${i}` }).setProtectedHeader({ alg: "HS256" }).setSubject(`uji${i}@uji.test`).setIssuedAt().setExpirationTime("1h").sign(key)));
const paths = ["/api/markets", "/api/whales", "/api/analyst/prices?coins=BTC", "/api/news", "/api/buzz", "/api/global"];

const first = await fetch(base + paths[0], { headers: { cookie: `aqta_session=${cookies[0]}` }, redirect: "manual" });
if (first.status !== 200) {
  console.error(`Permintaan percobaan dijawab ${first.status}. Periksa AUTH_SECRET, ALLOWED_EMAILS=* dan PAYWALL=0.`);
  process.exit(1);
}

for (const rate of [10, 42, 84]) {
  const times = [], codes = {}, jobs = [];
  let failed = 0;
  const total = rate * 60;
  for (let i = 0; i < total; i++) {
    const t = performance.now();
    jobs.push(fetch(base + paths[i % paths.length], { headers: { cookie: `aqta_session=${cookies[i % 500]}` }, redirect: "manual", signal: AbortSignal.timeout(15_000) })
      .then(async (r) => { await r.arrayBuffer(); codes[r.status] = (codes[r.status] ?? 0) + 1; if (r.status !== 200) failed++; times.push(performance.now() - t); })
      .catch(() => { failed++; codes.putus = (codes.putus ?? 0) + 1; }));
    await new Promise((r) => setTimeout(r, 1000 / rate));
  }
  await Promise.all(jobs);
  times.sort((a, b) => a - b);
  const p = (q) => Math.round(times[Math.floor(q * (times.length - 1))] ?? 0);
  console.log(`${rate}/detik: ${total} permintaan, gagal ${failed}, tengah ${p(0.5)} ms, 95% ${p(0.95)} ms`, codes);
  if (failed / total > 0.05) { console.log("Berhenti: terlalu banyak gagal."); break; }
}
