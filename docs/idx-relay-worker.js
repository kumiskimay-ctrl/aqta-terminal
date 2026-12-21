// Cloudflare Worker gratis: meneruskan permintaan ke idx.co.id dari jaringan Cloudflare (bukan IP Vercel).
// Pasang: dash.cloudflare.com > Workers & Pages > Create > Hello World > Edit code > tempel ini > Settings > Variables:
//   RELAY_KEY = (kata sandi acak panjang). Lalu di Vercel isi IDX_RELAY_URL = https://<nama>.<akun>.workers.dev dan IDX_RELAY_KEY = kata sandi yang sama.
export default {
  async fetch(req, env) {
    if (req.headers.get("x-relay-key") !== env.RELAY_KEY || !env.RELAY_KEY) return new Response("forbidden", { status: 403 });
    const u = new URL(req.url).searchParams.get("u");
    if (!u || !/^https:\/\/www\.idx\.co\.id\//.test(u)) return new Response("bad url", { status: 400 });
    const r = await fetch(u, { headers: {
      "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      accept: "application/json, text/plain, */*", "accept-language": "id-ID,id;q=0.9",
      referer: "https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi/" } });
    return new Response(r.body, { status: r.status, headers: { "content-type": r.headers.get("content-type") || "application/json" } });
  },
};
