/**
 * Penjadwal notifikasi latar belakang (gratis, Cloudflare Workers Cron).
 * Cron GitHub Actions sering tertunda sampai sejam; Cloudflare menjalankan tiap 2 menit tepat waktu.
 *
 * Cara pasang (sekali saja, ±3 menit):
 * 1. dash.cloudflare.com → Workers & Pages → Create → Worker → beri nama "aquant-push-scheduler" → Deploy,
 *    lalu "Edit code", tempel isi file ini, Deploy.
 * 2. Settings → Variables and Secrets → tambahkan:
 *      APP_URL      = https://aquant-labs.vercel.app        (Text)
 *      CRON_SECRET  = (nilai yang SAMA dengan CRON_SECRET di Vercel)   (Secret)
 * 3. Settings → Triggers → Cron Triggers → Add → "*\/2 * * * *"  (tiap 2 menit; hapus backslash) → Save.
 * Selesai. Server tetap membatasi satu notifikasi per kategori tiap 15 menit, alert harga segera.
 */
export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      fetch(`${env.APP_URL || "https://aquant-labs.vercel.app"}/api/cron/push`, {
        headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
      }).then(async (r) => console.log("push-cron", r.status, (await r.text()).slice(0, 200))),
    );
  },
  async fetch() {
    return new Response("aquant push scheduler: aktif (dijalankan oleh Cron Trigger)", { status: 200 });
  },
};
