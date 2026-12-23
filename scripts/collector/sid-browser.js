// Kolektor jumlah SID per saham. Jalankan di konsol/javascript_tool pada halaman
// https://www.idx.co.id/id/perusahaan-tercatat/keterbukaan-informasi/
// Mengambil "Laporan Bulanan Registrasi Pemegang Efek" semua emiten, membaca PDF di browser (unpdf),
// lalu mengirim {sid:{period, rows}} bertahap ke /api/cron/ingest-idx dengan INGEST_TOKEN.
// Isi TOKEN dan URL sebelum dijalankan. Progres: window.__sid. Dry-run: set DRY = true (tidak mengirim apa pun).
(async () => {
  const TOKEN = "Bearer ISI_INGEST_TOKEN", URL = "https://aquant-labs.vercel.app/api/cron/ingest-idx", DRY = false;
  const DAYS = 25; // jendela tanggal pengumuman (hari ke belakang)
  const ymd = (d) => d.toISOString().slice(0, 10).replaceAll("-", "");
  const to = new Date(Date.now() + 7 * 3600e3), from = new Date(to.getTime() - DAYS * 864e5);
  const st = (window.__sid = { phase: "daftar", total: 0, done: 0, ok: 0, fail: [], sent: 0, reply: null });
  const api = `/primary/ListedCompany/GetAnnouncement?kodeEmiten=&emitenType=s&indexFrom=0&pageSize=3000&dateFrom=${ymd(from)}&dateTo=${ymd(to)}&lang=id&keyword=Registrasi%20Pemegang%20Efek`;
  const j = await (await fetch(api, { headers: { accept: "application/json" } })).json();
  const byCode = new Map();
  for (const r of j.Replies.slice().sort((a, b) => (a.pengumuman.TglPengumuman < b.pengumuman.TglPengumuman ? -1 : 1))) {
    if (!/Registrasi Pemegang Efek/i.test(r.pengumuman.JudulPengumuman)) continue;
    const pdf = (r.attachments.find((a) => !a.IsAttachment) || r.attachments[0])?.FullSavePath;
    if (pdf) byCode.set(r.pengumuman.Kode_Emiten.trim(), pdf); // yang terbaru menimpa (revisi)
  }
  const list = [...byCode];
  st.total = list.length; st.phase = "baca";
  const { getDocumentProxy, extractText } = await import("https://cdn.jsdelivr.net/npm/unpdf@1.4.0/+esm");
  const num = (s) => Number(s.replace(/[.,]/g, ""));
  const SID = /Jumlah\s+Pemegang\s+Saham\s+Nasabah\s+Pemilik\s+SID\s+Bulan\s+Sebelumnya\s+Bulan\s+Sekarang\s+Perubahan\s+(-?[\d.,]+)\s+(-?[\d.,]+)\s+(-?[\d.,]+)/i;
  const FF = /Persentase\s+Saham\s+Free\s+Float\s+(\d[\d.,]*)\s*%\s+(\d[\d.,]*)\s*%/i;
  const PER = /akhir\s+bulan\s+([A-Za-z]+)\s+(\d{4})/i;
  const MON = { januari: "01", februari: "02", maret: "03", april: "04", mei: "05", juni: "06", juli: "07", agustus: "08", september: "09", oktober: "10", november: "11", desember: "12" };
  const groups = new Map(); let i = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    while (i < list.length) {
      const [c, url] = list[i++];
      try {
        const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
        const { text } = await extractText(await getDocumentProxy(buf), { mergePages: true });
        const m = SID.exec(text), p = PER.exec(text);
        if (!m || !p || !MON[p[1].toLowerCase()]) { st.fail.push(c); continue; }
        const period = `${p[2]}-${MON[p[1].toLowerCase()]}`, ff = FF.exec(text);
        const f = ff ? Number(ff[2].replace(/\./g, "").replace(",", ".")) : null;
        if (!groups.has(period)) groups.set(period, []);
        groups.get(period).push({ c, prev: num(m[1]), cur: num(m[2]), ff: f != null && f >= 0 && f <= 100 ? f : null });
        st.ok++;
      } catch (e) { st.fail.push(c); } finally { st.done++; }
    }
  }));
  st.periods = Object.fromEntries([...groups].map(([k, v]) => [k, v.length]));
  if (DRY) { st.phase = "selesai (dry-run, tidak dikirim)"; return; }
  st.phase = "kirim";
  for (const [period, rows] of groups) {
    for (let k = 0; k < rows.length; k += 150) {
      const r = await fetch(URL, { method: "POST", headers: { "content-type": "application/json", authorization: TOKEN }, body: JSON.stringify({ sid: { period, rows: rows.slice(k, k + 150) } }) });
      st.reply = (await r.text()).slice(0, 120); st.sent += Math.min(150, rows.length - k);
      if (!r.ok) { st.phase = "gagal kirim"; return; }
    }
  }
  st.phase = "selesai";
})();
