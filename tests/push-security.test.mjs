import test from "node:test";
import assert from "node:assert/strict";
import { isPushEndpoint } from "../src/server/push.ts";
import { isPublic } from "../src/lib/publicPaths.ts";

test("endpoint push: hanya layanan browser", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/abc", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-par02p.notify.windows.com/w/?token=1", "https://web.push.apple.com/Qx"])
    assert.equal(isPushEndpoint(ok), true, ok);
  for (const bad of ["https://evil.example.com/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.com/x", "https://user:p@fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://169.254.169.254/", "https://localhost/x", "notaurl", 5, null])
    assert.equal(isPushEndpoint(bad), false, String(bad));
});

test("jalur publik: batas segmen", () => {
  for (const p of ["/login", "/harga", "/privacy", "/terms", "/api/auth/google/callback", "/api/cron/push", "/api/billing/notify", "/harga/x"]) assert.equal(isPublic(p), true, p);
  for (const p of ["/hargaX", "/login-apa-saja", "/termsx", "/api/billing/notifyx", "/api/billing/checkout", "/api/ai", "/"]) assert.equal(isPublic(p), false, p);
});

test("penolakan push memakai kelas aman-tampil, galat sistem tidak", async () => {
  const { PushRejected, upsertSub } = await import("../src/server/push.ts");
  await assert.rejects(upsertSub({ endpoint: "https://evil.example/x", keys: { p256dh: "a", auth: "b" } }, {}, []), PushRejected);
});
