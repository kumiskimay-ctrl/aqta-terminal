/** Tampilan halaman bot (HTML di server, tanpa JavaScript di browser). */
import { DEFAULT_CONFIG, LIMITS, TIMEFRAMES, type Control, type Tf } from "./config";
import type { Position, State } from "./portfolio";
import type { Summary } from "./report";
import type { LabRow } from "./lab";
import type { Bench, EngineVerdict, Row } from "./research";

const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: number) => v.toLocaleString("id-ID", { maximumFractionDigits: 2 });
/** harga koin murah tidak boleh tampil sebagai 0 */
const price = (v: number) => (Math.abs(v) >= 100 || v === 0 ? n(v) : v.toLocaleString("id-ID", { maximumSignificantDigits: 5 }));
const pct = (v: number) => `${v > 0 ? "+" : ""}${(v * 100 + 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
const day = (t: number) => new Date(t).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const tone = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "");
const card = (label: string, value: string, cls = "", note = "") => `<div class="card"><span>${label}</span><b class="${cls}">${value}</b>${note ? `<small>${note}</small>` : ""}</div>`;

const when = (t: number) => new Date(t).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const speed = (tf: string) => TIMEFRAMES[tf as Tf]?.label ?? tf;

/** Grafik pertumbuhan 1 modal, skala logaritma supaya naik-turun awal dan akhir sama terbaca. */
function chart(b: Summary, free: Summary) {
  const W = 700, H = 240, series = [["hold", b.hold], ["free", free.equity], ["brake", b.equity]] as const;
  const all = series.flatMap(([, v]) => v).map((v) => Math.log(Math.max(v, 1)));
  const lo = Math.min(...all), hi = Math.max(...all), step = Math.max(1, Math.floor(b.equity.length / 350));
  const line = (v: number[]) => v.map((x, i) => [i, x]).filter(([i]) => i % step === 0 || i === v.length - 1)
    .map(([i, x]) => `${((i / (v.length - 1)) * W).toFixed(1)},${(H - ((Math.log(Math.max(x, 1)) - lo) / (hi - lo || 1)) * (H - 10) - 5).toFixed(1)}`).join(" ");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pertumbuhan modal pada data lama">${series.map(([c, v]) => `<polyline class="${c}" points="${line(v)}"/>`).join("")}</svg>
<div class="axis"><span>${day(b.t[0])}</span><span>${day(b.t[b.t.length - 1])}</span></div>
<div class="legend"><span><i class="brake"></i>Bot dengan rem</span><span><i class="free"></i>Bot tanpa rem</span><span><i class="hold"></i>Beli BTC lalu diam</span></div>`;
}

interface Compare { tf: string; days: number; ret: number; maxDd: number; trades: number; fees: number; killed: boolean }
function history(raw: string | null, tf: string) {
  if (!raw) return `<p class="muted">Hasil uji belum tersedia.</p>`;
  const j = JSON.parse(raw) as { tf: string; universe: string; brake: Summary; free: Summary; compare: Compare[] };
  const { brake: b, free } = j;
  const row = (name: string, ret: number, dd: number, trades: number | string) => `<tr><td>${name}</td><td class="${tone(ret)}">${pct(ret)}</td><td>${pct(-dd)}</td><td>${trades}</td></tr>`;
  return `${j.tf === tf ? "" : `<p class="warn">Ini hasil untuk kecepatan ${speed(j.tf)}. Uji untuk ${speed(tf)} sedang disiapkan.</p>`}
<h2>Makin sering, makin untung?</h2><div class="scroll"><table><tr><th>Keputusan tiap</th><th>Lama uji</th><th>Transaksi</th><th>Biaya bursa</th><th>Hasil</th><th>Turun terdalam</th></tr>${[...j.compare].sort((x, y) => TIMEFRAMES[x.tf as Tf].ms - TIMEFRAMES[y.tf as Tf].ms).map((c) => `<tr><td>${speed(c.tf)}${c.killed ? " (kena rem)" : ""}</td><td>${n(c.days)} hari</td><td>${n(c.trades)}</td><td>${pct(c.fees).replace("+", "")}</td><td class="${tone(c.ret)}">${pct(c.ret)}</td><td>${pct(-c.maxDd)}</td></tr>`).join("")}</table></div>
<p class="muted small">Biaya dan hasil dihitung terhadap modal awal. Lama uji tiap baris berbeda, jadi bandingkan dengan hati-hati.</p>
<h2>Grafik ${speed(j.tf)}</h2>
${b.killedAt ? `<p class="warn">Dalam uji ini, rem pengaman menghentikan bot pada <b>${day(b.killedAt)}</b>. Setelah itu modalnya diam, tidak diperdagangkan.</p>` : ""}
${chart(b, free)}
<div class="scroll"><table><tr><th>Cara</th><th>Hasil</th><th>Turun terdalam</th><th>Transaksi</th></tr>
${row("Bot dengan rem", b.ret, b.maxDd, b.trades)}${row("Bot tanpa rem", free.ret, free.maxDd, free.trades)}${row("Beli BTC lalu diam", b.buyHold, b.buyHoldDd, "-")}</table></div>
<p class="muted">${n(b.days)} hari data lama, biaya sudah dihitung. "Bot tanpa rem" hanya pembanding. ${j.universe === "all" ? "Koin yang diuji adalah yang ramai saat ini, jadi hasilnya bisa terlalu bagus." : "Koin yang diuji: BTC dan ETH."}</p>`;
}

/** Rincian strategi hanya untuk admin; pengguna lain hanya melihat jumlah yang lulus. */
function laboratory(raw: string | null, admin: boolean) {
  if (!raw) return `<p class="muted">Pengujian strategi belum dijalankan.</p>`;
  const j = JSON.parse(raw) as { at: number; done: boolean; total: number; rows: LabRow[] };
  const tested = j.rows.filter((r) => !r.error).length, passed = j.rows.filter((r) => r.passed).length;
  const head = `<p class="note">${j.done ? "" : "Sedang berjalan. "}<b>${passed} dari ${tested}</b> strategi yang teruji lulus syarat ketat (${day(j.at)}).${passed ? "" : " Belum ada yang layak dipakai uang asli."}</p>`;
  if (!admin) return head;
  const num = (v: number | undefined) => (v === undefined ? "-" : n(v));
  return `${head}<div class="scroll"><table><tr><th>Strategi</th><th>Aset</th><th>Vonis</th><th>Sharpe</th><th>Per tahun</th><th>Turun</th><th>Catatan</th></tr>${j.rows.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.coin)}</td><td class="${r.passed ? "up" : "down"}">${r.error ? "gagal diuji" : r.passed ? "LULUS" : "gugur"}</td><td>${num(r.sharpe)}</td><td>${r.cagr === undefined ? "-" : pct(r.cagr)}</td><td>${r.mdd === undefined ? "-" : pct(-Math.abs(r.mdd))}</td><td>${esc(r.error ?? [...r.failed, r.note].filter(Boolean).join(", "))}</td></tr>`).join("")}</table></div>`;
}

/** Riset keunggulan pada data asli, khusus admin. */
function researchView(raw: string | null) {
  if (!raw) return `<h2>Riset keunggulan</h2><p class="muted">Riset belum selesai dijalankan di server.</p>`;
  const j = JSON.parse(raw) as { at: number; done: boolean; trials: number; engine: Record<string, EngineVerdict>; scanner?: Record<string, EngineVerdict & { coins: number; dead: number }>; futures?: Record<string, EngineVerdict>; rows: Row[]; bench: Bench[]; notTested: string[][]; errors: string[] };
  const order = (a: string, b: string) => TIMEFRAMES[a as Tf].ms - TIMEFRAMES[b as Tf].ms;
  const passed = j.rows.filter((r) => r.passed).length;
  const verdicts = (v: Record<string, EngineVerdict>) => Object.values(v).sort((a, b) => order(a.tf, b.tf)).map((e) => `<tr><td>${speed(e.tf)}</td><td class="${e.passed ? "up" : "down"}">${e.passed ? "LULUS" : `gugur ${e.checks.filter((c) => !c.ok).length}/${e.checks.length}`}</td><td class="${tone(e.base.ret)}">${pct(e.base.ret)}</td><td>${pct(-e.base.maxDd)}</td><td>${n(e.roundTrips)}</td><td>${esc(e.checks.filter((c) => !c.ok).map((c) => c.label.replace("Uji: ", "")).join(", "))}</td></tr>`).join("");
  const engine = verdicts(j.engine), futures = verdicts(j.futures ?? {});
  const sc = Object.values(j.scanner ?? {})[0];
  const rows = [...j.rows].sort((a, b) => order(a.tf, b.tf)).map((r) => `<tr><td>${esc(r.family)}</td><td>${speed(r.tf)}</td><td class="${r.passed ? "up" : "down"}">${r.passed ? "LULUS" : "gugur"}</td><td class="${tone(r.oos.ret)}">${pct(r.oos.ret)}</td><td>${n(r.oos.sharpe)}</td><td>${pct(-r.oos.maxDd)}</td><td>${n(r.trades)}</td><td>${r.dsr === null ? "-" : n(r.dsr)}</td><td>${r.pbo === null ? "-" : n(r.pbo)}</td><td>${esc([...r.checks.filter((c) => !c.ok).map((c) => c.label), r.note].filter(Boolean).join(", "))}</td></tr>`).join("");
  const bench = [...j.bench].sort((a, b) => order(a.tf, b.tf)).map((b) => `<tr><td>${speed(b.tf)}</td><td>${day(b.from)} – ${day(b.to)}</td>${[b.btc, b.eth, b.half, b.cash, b.combined].map((s) => `<td class="${tone(s?.ret ?? 0)}">${s ? pct(s.ret) : "-"}</td>`).join("")}</tr>`).join("");
  const hypo = [...new Map(j.rows.map((r) => [r.family, r])).values()].map((r) => `<li><b>${esc(r.family)}</b>: ${esc(r.hypothesis)} Gagal bila: ${esc(r.fails)}</li>`).join("");
  return `<h2>Riset keunggulan</h2><p class="note">${j.done ? "" : "Sedang berjalan. "}${n(j.trials)} percobaan dicatat, <b>${passed} dari ${j.rows.length}</b> strategi lulus (${day(j.at)}). Angka sudah memakai biaya dobel. Tidak ada strategi yang dipakai otomatis.</p>
<h2>Pemindai seluruh koin</h2>${sc ? `<div class="scroll"><table><tr><th>Tiap</th><th>Vonis</th><th>Hasil</th><th>Turun</th><th>Transaksi</th><th>Yang gagal</th></tr>${verdicts(j.scanner!)}</table></div>
<p class="muted small">Diuji pada ${n(sc.coins)} koin yang pernah teramai (${n(sc.dead)} sudah dihapus bursa), harga spot, tiap 1 jam. Tanpa 5m, 15m, minat terbuka, buku order, dan funding asli, jadi bukan salinan persis pemindai langsung.</p>` : `<p class="muted small">Belum ada hasil uji pemindai.</p>`}
<h2>Mesin yang dipakai bot</h2><div class="scroll"><table><tr><th>Tiap</th><th>Vonis</th><th>Hasil</th><th>Turun</th><th>Transaksi</th><th>Yang gagal</th></tr>${engine}</table></div>
${futures ? `<h2>Mesin futures (long dan short)</h2><div class="scroll"><table><tr><th>Tiap</th><th>Vonis</th><th>Hasil</th><th>Turun</th><th>Transaksi</th><th>Yang gagal</th></tr>${futures}</table></div>` : ""}
<h2>Kandidat strategi</h2><div class="scroll"><table><tr><th>Strategi</th><th>Tiap</th><th>Vonis</th><th>Hasil</th><th>Sharpe</th><th>Turun</th><th>Transaksi</th><th>DSR</th><th>PBO</th><th>Alasan</th></tr>${rows}</table></div>
<h2>Pembanding</h2><div class="scroll"><table><tr><th>Tiap</th><th>Rentang</th><th>Beli BTC</th><th>Beli ETH</th><th>Separuh-separuh</th><th>Diam (uang tunai)</th><th>Gabungan strategi</th></tr>${bench}</table></div>
<ul class="muted small">${hypo}${j.notTested.map(([a, b]) => `<li><b>${esc(a)}</b>: tidak diuji, ${esc(b)}.</li>`).join("")}</ul>${j.errors.length ? `<p class="warn">${esc(j.errors.join("; "))}</p>` : ""}`;
}

interface ScanRow { coin: string; price: number; funding: number; volume24h: number; side: string | null; why: string; score?: number; gain?: number; loss?: number; netR?: number; oiChange?: number | null; tf?: Record<string, number>; tags?: string[] }
const PER_PAGE = 30;
/** Seluruh kontrak dari bursa dengan status kelayakannya. Posisi terbuka ditampilkan terpisah di tab Futures. */
function scannerView(d: PageData) {
  if (d.control.futuresScan !== "all") return `<p class="note">Pemindai seluruh pasar sedang dimatikan di Pengaturan.</p>`;
  if (!d.scan) return `<div class="panel empty">Pemindai belum melapor. Pindaian pertama butuh beberapa menit.</div>`;
  const j = JSON.parse(d.scan) as { at: number; error: string; source: string; total: number; active: number; analyzed: number; eligible: number; reference: string; rows: ScanRow[] };
  const pages = Math.max(1, Math.ceil(j.rows.length / PER_PAGE)), page = Math.min(pages, Math.max(1, Math.floor(d.page ?? 1)));
  const old = d.now - j.at > 30 * 60_000;
  const held = d.futures?.positions ?? {};
  const share = (v: number | undefined) => (v === undefined ? "-" : pct(v));
  const score = (v: number | undefined) => (v === undefined ? "-" : `<span class="${tone(v)}">${Math.round(v * 100)}</span>`);
  const link = (to: number, text: string) => `<a class="chip" href="/api/bot?tab=pindai&page=${to}">${text}</a>`;
  return `${j.error ? `<p class="warn">Data futures bermasalah: ${esc(j.error)}</p>` : ""}${old && j.at ? `<p class="warn">Hasil di bawah sudah lama dan tidak dipakai memutuskan.</p>` : ""}
<div class="cards">${card("Kontrak terdeteksi", n(j.total))}${card("Dianalisis", n(j.analyzed))}${card("Layak sekarang", n(j.eligible))}${card("Posisi terbuka", n(Object.keys(held).length))}</div>
<p class="muted small">${j.at ? `Diperbarui ${when(j.at)} WIB` : "Belum selesai"} · harga: ${esc(j.source)} · acuan arah pasar: ${esc(j.reference || "-")}</p>
<div class="scroll"><table><tr><th>#</th><th>Koin</th><th>Status</th><th>Sinyal</th><th>Harga</th><th>Volume 24j</th><th>Keyakinan (skor)</th><th>Bersih bila target</th><th>Rugi bila stop</th><th>Imbal/risiko</th><th>Funding</th><th>Minat terbuka 6j</th><th>5m</th><th>15m</th><th>1j</th><th>4j</th><th>1h</th><th>Tanda</th></tr>${j.rows.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((r, i) => `<tr><td>${(page - 1) * PER_PAGE + i + 1}</td><td>${esc(r.coin)}</td><td class="${held[r.coin] ? "up" : r.side ? "" : "muted"}">${held[r.coin] ? "Dipegang" : r.side ? "Layak" : `Tidak: ${esc(r.why)}`}</td><td class="${r.side === "LONG" ? "up" : r.side === "SHORT" ? "down" : "muted"}">${esc(r.side ?? "-")}</td><td>${r.price ? price(r.price) : "-"}</td><td>${n(Math.round(r.volume24h / 1e6))} jt</td><td>${r.score === undefined ? "-" : Math.round(Math.abs(r.score) * 100)}</td><td>${share(r.gain)}</td><td>${share(r.loss === undefined ? undefined : -r.loss)}</td><td>${r.netR === undefined ? "-" : n(r.netR)}</td><td>${(r.funding * 100).toLocaleString("id-ID", { maximumFractionDigits: 3 })}%</td><td>${r.oiChange === null || r.oiChange === undefined ? "-" : pct(r.oiChange)}</td>${["5m", "15m", "1h", "4h", "1d"].map((t) => `<td>${score(r.tf?.[t])}</td>`).join("")}<td>${esc((r.tags ?? []).join(", "))}</td></tr>`).join("")}</table></div>
<div class="actions">${page > 1 ? link(page - 1, "‹ Sebelumnya") : ""}<span class="muted small">Halaman ${page} dari ${pages}</span>${page < pages ? link(page + 1, "Berikutnya ›") : ""}</div>
<p class="muted small">Keyakinan adalah kekuatan sinyal 0–100, bukan peluang menang. "Bersih bila target" sudah dipotong biaya, selisih harga, dan perkiraan funding, tetapi belum memperhitungkan seberapa sering target tercapai. Aturan ini belum terbukti menguntungkan.</p>`;
}

/** Satu akun futures: saldo, posisi beserta leverage dan likuidasi, biaya. */
function account(s: State) {
  const open = Object.entries(s.positions);
  const unrealized = open.reduce((a, [, p]) => a + p.qty * (p.mark - p.entry), 0);
  const margin = open.reduce((a, [, p]) => a + (Math.abs(p.qty) * p.mark) / (p.leverage ?? 1), 0);
  return `<div class="cards">${card("Saldo", `${n(s.equity)} USDT`, tone(s.equity - s.capital), `${pct(s.equity / s.capital - 1)} dari ${n(s.capital)}`)}
${card("Margin terpakai", n(margin))}${card("Margin bebas", n(Math.max(0, s.equity - margin)))}
${card("Hasil terkunci", signed(s.realized ?? 0), tone(s.realized ?? 0))}${card("Belum terkunci", signed(unrealized), tone(unrealized))}
${card("Biaya bursa", n(s.fees ?? 0))}${card("Funding dibayar", n(s.funding ?? 0), "", "angka minus = diterima")}</div>
${s.killed ? `<p class="warn">Berhenti: ${esc(s.killed)}</p>` : ""}${spark(s.curve ?? [])}
${open.length ? `<div class="scroll"><table><tr><th>Koin</th><th>Arah</th><th>Masuk</th><th>Harga mark</th><th>Likuidasi</th><th>Leverage</th><th>Margin</th><th>Belum terkunci</th><th>Terkunci</th><th>Batas rugi</th><th>Target</th></tr>${open.map(([k, p]) => { const u = p.qty * (p.mark - p.entry); return `<tr><td>${esc(k)}</td><td class="${p.qty > 0 ? "up" : "down"}">${p.qty > 0 ? "LONG" : "SHORT"}</td><td>${price(p.entry)}</td><td>${price(p.mark)}</td><td>${p.liq ? price(p.liq) : "jauh"}</td><td>Leverage ${n(p.leverage ?? 1)}x</td><td>${n((Math.abs(p.qty) * p.mark) / (p.leverage ?? 1))}</td><td class="${tone(u)}">${signed(u)}</td><td class="${tone(p.realized ?? 0)}">${signed(p.realized ?? 0)}</td><td>${price(p.stop)}</td><td>${p.partial ? "separuh diambil" : price(p.target)}</td></tr>`; }).join("")}</table></div><p class="muted small">Semua margin terisolasi.</p>` : `<div class="panel empty">Tidak ada posisi.</div>`}`;
}

function futuresView(d: PageData) {
  const fills = d.futuresFills ?? [];
  const st = d.status ? (JSON.parse(d.status) as Status & { testnet?: string }) : null;
  return `<p class="note">Latihan futures: bisa untung dari harga naik (long) maupun turun (short). Memakai uang bohongan. Leverage maksimal ${n(d.control.maxLeverage)}x${d.control.futures ? "" : ", sedang dimatikan"}. <b>Uang asli futures tidak tersedia.</b></p>
${d.futures ? account(d.futures) : `<div class="panel empty">Akun latihan futures belum dibuat bot.</div>`}
<h2>Riwayat futures</h2>${fills.length ? `<div class="scroll"><table><tr><th>Waktu</th><th>Koin</th><th>Aksi</th><th>Alasan</th><th>Harga</th><th>Hasil</th></tr>${fills.map((f) => `<tr><td>${when(f.t)}</td><td>${esc(f.coin)}</td><td>${f.side === "buy" ? "Beli" : "Jual"}</td><td>${esc(f.reason)}</td><td>${price(f.price)}</td><td class="${tone(f.pnl ?? 0)}">${f.pnl === undefined ? "-" : signed(f.pnl)}</td></tr>`).join("")}</table></div>` : `<div class="panel empty">Belum ada transaksi.</div>`}
${d.admin ? `<h2>Testnet Binance</h2><p class="muted small">Order dikirim ke bursa percobaan Binance (uang mainan) untuk menguji eksekusi. Status: ${esc(st?.testnet || "belum diatur (isi kunci testnet di server)")}.</p>${d.testnet ? account(d.testnet) : ""}` : ""}`;
}

/** Tombol dan pengaturan, khusus admin. Uang asli TIDAK bisa dinyalakan dari sini (hanya dari server). */
export function panel(c: Control) {
  const field = (name: keyof typeof LIMITS, label: string, value: number, factor: number, step: string) =>
    `<label>${label}<input type="number" name="${name}" step="${step}" min="${LIMITS[name][0] * factor}" max="${LIMITS[name][1] * factor}" value="${+(value * factor).toFixed(2)}" required></label>`;
  return `<h2>Pengaturan</h2><form method="post" action="/api/bot"><input type="hidden" name="tab" value="atur">
<div class="cards">${field("capital", "Modal (USDT)", c.capital, 1, "1")}${field("riskPerTrade", "Rugi maks per transaksi (%)", c.riskPerTrade, 100, "0.1")}${field("dailyLossLimit", "Batas rugi harian (%)", c.dailyLossLimit, 100, "0.5")}${field("maxDrawdown", "Berhenti bila turun (%)", c.maxDrawdown, 100, "1")}</div>
<label style="margin-top:12px">Kecepatan keputusan (jumlah transaksi tidak dibatasi)<select name="tf">${Object.entries(TIMEFRAMES).map(([k, v]) => `<option value="${k}"${k === c.tf ? " selected" : ""}>Tiap ${v.label}</option>`).join("")}</select></label>
<label style="margin-top:12px">Koin yang ditradingkan<select name="universe"><option value="majors"${c.universe === "majors" ? " selected" : ""}>BTC dan ETH</option><option value="all"${c.universe === "all" ? " selected" : ""}>Semua koin ramai (hanya latihan, belum teruji)</option></select></label>
<label style="margin-top:12px">Koin futures<select name="futuresScan"><option value="all"${c.futuresScan === "all" ? " selected" : ""}>Semua koin USDT-M (dipindai otomatis, belum teruji)</option><option value="majors"${c.futuresScan === "majors" ? " selected" : ""}>BTC dan ETH saja</option></select></label>
<label style="margin-top:12px">Latihan futures (long dan short)<select name="futures"><option value="1"${c.futures ? " selected" : ""}>Nyala</option><option value="0"${c.futures ? "" : " selected"}>Mati (posisi lama tetap dijaga)</option></select></label>
<div style="margin-top:12px">${field("maxLeverage", "Leverage maksimal futures (x)", c.maxLeverage, 1, "1")}</div>
<p class="muted small">Makin sering berarti makin banyak biaya. Mengganti kecepatan atau daftar koin mengulang hitungan 90 hari latihan.</p>
<label class="check"><input type="checkbox" name="compounding" ${c.compounding ? "checked" : ""}> Keuntungan ikut diputar</label>
<div class="actions"><button name="action" value="save">Simpan pengaturan</button></div>
<p class="muted">Perubahan berlaku dalam sekitar 1 menit. Modal latihan baru berlaku setelah diulang.</p></form>
<form method="post" action="/api/bot"><input type="hidden" name="tab" value="atur"><label class="check"><input type="checkbox" required> Ya, hapus catatan latihan (hitungan 90 hari mulai dari nol)</label><div class="actions"><button name="action" value="reset">Ulang modal latihan</button></div></form>`;
}

/** Keadaan mesin saat ini: pasar, keputusan per koin, dan kunci uang asli. Khusus admin. */
function engineView(raw: string | null, liveRaw: string | null) {
  if (!raw) return `<p class="muted">Bot belum melapor.</p>`;
  const st = JSON.parse(raw) as { at: number; market: { regime: string; pStress: number } | null; decisions: { coin: string; action: string; why: string }[]; gate: { label: string; ok: boolean }[]; note: string; error: string };
  const stale = Date.now() - st.at > 5 * 60_000;
  const live = liveRaw ? JSON.parse(liveRaw) : null;
  return `<h2>Keputusan mesin</h2>${stale ? `<p class="warn">Bot tidak melapor lebih dari 5 menit.</p>` : ""}${st.error ? `<p class="warn">${esc(st.error)}</p>` : ""}
<p class="muted">Pasar: ${st.market ? `${esc(st.market.regime)}${st.market.pStress > 0.3 ? ", bergejolak" : ""}` : "-"}</p>
<div class="scroll"><table><tr><th>Koin</th><th>Keputusan</th><th>Alasan</th></tr>${st.decisions.map((d) => `<tr><td>${esc(d.coin)}</td><td><em class="${d.action === "LONG" ? "up" : d.action === "SHORT" || d.action === "EXIT" ? "down" : ""}">${esc(d.action)}</em></td><td>${esc(d.why)}</td></tr>`).join("")}</table></div>
<h2>Uang asli</h2>${live ? `<p class="note">Akun asli: <b>${n(live.equity)} USDT</b> dari ${n(live.capital)}. Posisi: ${Object.keys(live.positions).map(esc).join(", ") || "tidak ada"}.${live.killed ? ` <b>BERHENTI: ${esc(live.killed)}</b>` : ""}</p>` : `<p class="note"><b>Terkunci.</b> Bot hanya latihan. Terbuka bila semua syarat ini terpenuhi:</p>`}
<ul class="gate">${st.gate.map((g) => `<li class="${g.ok ? "up" : "muted"}">${g.ok ? "✓" : "✗"} ${esc(g.label)}</li>`).join("")}</ul>${st.note ? `<p class="warn">${esc(st.note)}</p>` : ""}`;
}

export type Tab = "ringkasan" | "futures" | "pindai" | "riwayat" | "strategi" | "atur";
export interface Fill { t: number; coin: string; side: string; price: number; fee: number; reason: string; pnl?: number }
export interface Status { startedAt?: number; telegram?: boolean; at: number; scannedAt?: number; scanned?: number; market: { regime: string; pStress: number } | null; decisions: { coin: string; action: string; why: string }[] }
export interface PageData {
  admin: boolean; tab: Tab; control: Control; state: State | null; live: State | null; fills: Fill[];
  status: string | null; test: string | null; lab: string | null; liveRaw: string | null; now: number; research?: string | null; journal?: string | null;
  futures?: State | null; testnet?: State | null; futuresFills?: Fill[]; scan?: string | null; page?: number;
}

/** Detak pekerja: kapan terakhir melapor dan sejak kapan menyala. */
function heartbeat(st: Status | null, now: number, online: boolean) {
  if (!st) return `<p class="muted small">Pekerja belum pernah melapor.</p>`;
  const age = Math.max(0, Math.round((now - st.at) / 1000));
  return `<p class="muted small">Detak terakhir ${age < 120 ? `${age} detik` : `${n(Math.round(age / 60))} menit`} lalu${online && st.startedAt ? ` · menyala sejak ${when(st.startedAt)} WIB` : ""}${st.scannedAt ? ` · pindai terakhir ${when(st.scannedAt)} WIB` : ""} · Telegram ${st.telegram ? "tersambung" : "belum diatur"}</p>`;
}

/** Keputusan terakhir yang dicatat pekerja (khusus admin). */
function journalView(raw: string | null | undefined) {
  const rows = (raw ?? "").trim().split("\n").slice(-30).reverse().flatMap((line) => {
    try { const j = JSON.parse(line) as { at: number; mode: string; decisions: { coin: string; action: string; why: string }[] }; return j.decisions.map((d) => `<tr><td>${when(j.at)}</td><td>${esc(j.mode)}</td><td>${esc(d.coin)}</td><td>${esc(d.action)}</td><td>${esc(d.why)}</td></tr>`); } catch { return []; }
  }).slice(0, 60);
  return `<h2>Log eksekusi</h2>${rows.length ? `<div class="scroll"><table><tr><th>Waktu</th><th>Akun</th><th>Koin</th><th>Keputusan</th><th>Alasan</th></tr>${rows.join("")}</table></div>` : `<div class="panel empty">Belum ada keputusan tercatat.</div>`}`;
}

const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${n(Math.abs(v))}`;
const clock = (t: number) => new Date(t).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }) + " WIB";
const button = (action: string, text: string, cls = "", tab: Tab = "ringkasan") =>
  `<form method="post" action="/api/bot"><input type="hidden" name="tab" value="${tab}"><button name="action" value="${action}" class="${cls}">${text}</button></form>`;

/** Garis saldo sejak latihan dimulai. */
function spark(curve: [number, number][]) {
  if (curve.length < 2) return `<div class="empty">Grafik saldo muncul setelah bot jalan beberapa jam.</div>`;
  const W = 600, H = 110, v = curve.map((p) => p[1]), lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const t0 = curve[0][0], dt = curve[curve.length - 1][0] - t0 || 1;
  const pts = curve.map(([t, x]) => `${(((t - t0) / dt) * W).toFixed(1)},${(H - 6 - ((x - lo) / span) * (H - 12)).toFixed(1)}`).join(" ");
  const cls = v[v.length - 1] >= v[0] ? "gain" : "loss";
  return `<svg class="spark ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Grafik saldo"><polygon points="0,${H} ${pts} ${W},${H}"/><polyline points="${pts}"/></svg>`;
}

/** Letak harga sekarang di antara batas rugi dan target. */
function position(coin: string, p: Position) {
  const dir = Math.sign(p.qty), move = dir * (p.mark / p.entry - 1), target = p.target || p.entry;
  const lo = Math.min(p.stop, target, p.mark, p.entry), hi = Math.max(p.stop, target, p.mark, p.entry);
  const at = (x: number) => (((x - lo) / (hi - lo || 1)) * 100).toFixed(1);
  return `<div class="pos"><div class="row"><b>${esc(coin)} <em class="${dir > 0 ? "up" : "down"}">${dir > 0 ? "long" : "short"}</em></b><b class="${tone(move)}">${pct(move)} (${signed(dir * Math.abs(p.qty) * (p.mark - p.entry))})</b></div>
<div class="bar"><i class="m stop" style="left:${at(p.stop)}%"></i><i class="m entry" style="left:${at(p.entry)}%"></i>${p.partial ? "" : `<i class="m goal" style="left:${at(target)}%"></i>`}<i class="dot" style="left:${at(p.mark)}%"></i></div>
<div class="row muted small">${((ends) => (dir > 0 ? ends : [ends[2], ends[1], ends[0]]).join(""))([`<span>Batas rugi ${price(p.stop)}</span>`, `<span>Masuk ${price(p.entry)}</span>`, `<span>${p.partial ? "Separuh sudah diambil" : `Target ${price(target)}`}</span>`])}</div></div>`;
}

function summary(d: PageData) {
  const s = d.state;
  if (!s) return `<div class="panel empty">Bot belum melapor. Beberapa menit setelah dinyalakan, saldo latihan muncul di sini.</div>`;
  const st = d.status ? (JSON.parse(d.status) as Status) : null;
  const today = s.equity - s.dayStart, used = Object.values(s.positions).reduce((a, p) => a + Math.abs(p.qty) * p.mark, 0);
  const loss = s.dayStart > 0 ? Math.max(0, -today / s.dayStart) : 0, limit = d.control.dailyLossLimit;
  const gauge = Math.min(100, Math.round((loss / limit) * 100));
  const positions = Object.entries(s.positions);
  const picks = (st?.decisions ?? []).slice(0, 6);
  const recent = d.fills.filter((f) => d.now - f.t < 86_400_000);
  return `<div class="grid">
<section class="panel equity"><span class="muted">Saldo latihan</span><div class="big">${n(s.equity)} <small>USDT</small></div>
<div class="${tone(today)}">${signed(today)} hari ini (${pct(s.dayStart > 0 ? today / s.dayStart : 0)})</div><div class="muted small">Sejak mulai: ${pct(s.equity / s.capital - 1)} dari ${n(s.capital)}</div>
<div class="muted small">24 jam terakhir: ${n(recent.length)} order, biaya ${n(recent.reduce((a, f) => a + f.fee, 0))} USDT</div>
${spark(s.curve ?? [])}
<div class="three"><div><span>Tersedia</span><b>${n(s.cash)}</b></div><div><span>Terpakai</span><b>${n(used)}</b></div><div><span>Porsi terpakai</span><b>${pct(s.equity > 0 ? used / s.equity : 0).replace("+", "")}</b></div></div></section>
<section class="panel"><b>Batas rugi harian</b>
<div class="gauge" style="--v:${gauge}"><div><b>${pct(loss).replace("+", "")}</b><small>dari ${pct(limit).replace("+", "")}</small></div></div>
<p class="muted small">${st ? `${st.scanned ?? 0} koin dipindai pukul ${clock(st.scannedAt ?? st.at)}. Keputusan baru tiap lilin ${speed(d.control.tf)} tutup, posisi dijaga tiap menit. Jumlah transaksi tidak dibatasi.` : "Belum ada pemindaian."}</p>
${d.admin ? `<div class="actions">${d.control.running ? button("pause", "Jeda") : button("resume", "Aktifkan", "primary")}${button("scan", "Pindai sekarang", "primary")}</div>` : ""}</section></div>
<h2>Posisi aktif <span class="count">${positions.length} / ${DEFAULT_CONFIG.maxPositions}</span></h2>
<div class="panel">${positions.length ? positions.map(([k, p]) => position(k, p)).join("") : `<div class="empty">Tidak ada posisi. Bot menunggu arah yang jelas.</div>`}</div>
${d.admin && picks.length ? `<h2>Sinyal teratas <span class="count">khusus admin</span></h2><div class="panel">${picks.map((p) => `<div class="row line"><b>${esc(p.coin)}</b><em class="tag ${p.action === "LONG" ? "up" : p.action === "EXIT" || p.action === "SHORT" ? "down" : ""}">${esc(p.action)}</em><span class="muted small">${esc(p.why)}</span></div>`).join("")}</div>` : ""}`;
}

function records(d: PageData) {
  const closed = d.fills.slice(0, 100).filter((f) => f.pnl !== undefined), total = closed.reduce((a, f) => a + f.pnl!, 0), won = closed.filter((f) => f.pnl! > 0).length;
  return `<div class="cards">${card("Hasil terkunci", `${signed(total)} USDT`, tone(total))}${card("Transaksi selesai", n(closed.length))}${card("Yang untung", closed.length ? pct(won / closed.length).replace("+", "") : "-")}</div>
<h2>Riwayat</h2><p class="muted small">100 order terakhir.</p>${d.fills.length ? `<div class="scroll"><table><tr><th>Tanggal</th><th>Koin</th><th>Aksi</th><th>Alasan</th><th>Harga</th><th>Hasil</th></tr>${d.fills.slice(0, 100).map((f) => `<tr><td>${when(f.t)}</td><td>${esc(f.coin)}</td><td>${f.side === "buy" ? "Beli" : "Jual"}</td><td>${esc(f.reason)}</td><td>${price(f.price)}</td><td class="${tone(f.pnl ?? 0)}">${f.pnl === undefined ? "-" : signed(f.pnl)}</td></tr>`).join("")}</table></div>` : `<div class="panel empty">Belum ada transaksi.</div>`}`;
}

const CSS = `:root{color-scheme:dark;--bg:#080b0d;--panel:#11171a;--line:#222d31;--text:#eaf1ef;--muted:#8a9a97;--up:#2ee59d;--down:#ff6b6b;--warn:#f5b942}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(90% 50% at 10% 0,#0f2a22 0,transparent 60%),var(--bg);color:var(--text);font:15px/1.5 system-ui}main{max-width:880px;margin:auto;padding:18px 14px 48px}a{color:var(--up);text-decoration:none}
h1{font-size:30px;margin:6px 0}h2{font-size:16px;margin:26px 0 10px}.note,.warn{border:1px solid var(--line);border-left:3px solid var(--warn);background:var(--panel);border-radius:8px;padding:10px 12px}
header{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}.chips{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.chip{border:1px solid var(--line);background:var(--panel);border-radius:99px;padding:6px 12px;font-size:13px;color:var(--text)}.chip.on::before{content:"";display:inline-block;width:8px;height:8px;border-radius:9px;background:var(--up);margin-right:7px}.chip.off::before{content:"";display:inline-block;width:8px;height:8px;border-radius:9px;background:var(--down);margin-right:7px}
nav{display:flex;gap:4px;margin:14px 0;background:var(--panel);border:1px solid var(--line);border-radius:99px;padding:4px;width:max-content;max-width:100%;overflow-x:auto}nav a{color:var(--muted);padding:7px 14px;border-radius:99px;font-size:14px;white-space:nowrap}nav a[aria-current]{background:#223034;color:var(--text);font-weight:600}
.grid{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:12px}@media(max-width:640px){.grid{grid-template-columns:minmax(0,1fr)}}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:16px 18px;min-width:0}.big{font-size:44px;font-weight:700;line-height:1.2}.big small{font-size:16px;color:var(--muted)}
.spark{width:100%;height:110px;margin:12px 0 6px;display:block}.spark polyline{fill:none;stroke-width:2;vector-effect:non-scaling-stroke}.spark polygon{stroke:none;opacity:.12}.spark.gain polyline{stroke:var(--up)}.spark.gain polygon{fill:var(--up)}.spark.loss polyline{stroke:var(--down)}.spark.loss polygon{fill:var(--down)}
.three{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;border-top:1px solid var(--line);padding-top:10px}.three span{display:block;font-size:12px;color:var(--muted)}
.gauge{width:132px;height:132px;border-radius:50%;margin:16px auto;display:grid;place-items:center;background:conic-gradient(var(--warn) calc(var(--v)*1%),var(--line) 0)}.gauge div{width:106px;height:106px;border-radius:50%;background:var(--panel);display:grid;place-content:center;text-align:center}.gauge b{font-size:22px}.gauge small{color:var(--muted)}
.count{font-size:12px;color:var(--muted);border:1px solid var(--line);border-radius:99px;padding:2px 8px;font-weight:400;margin-left:6px}.empty{color:var(--muted);text-align:center;padding:22px 8px}
.row{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center}.line{justify-content:flex-start;padding:6px 0;border-bottom:1px solid var(--line)}.line b{width:64px}.line:last-child{border:0}.small{font-size:12px}
.pos{padding:10px 0;border-bottom:1px solid var(--line)}.pos:last-child{border:0}.bar{position:relative;height:6px;background:var(--line);border-radius:9px;margin:12px 6px}.bar i{position:absolute;top:50%;transform:translate(-50%,-50%);margin:0}.bar .m{width:3px;height:14px}.bar .m.stop{background:var(--down)}.bar .m.entry{background:var(--muted)}.bar .m.goal{background:var(--up)}.bar .dot{width:12px;height:12px;border-radius:9px;background:#fff}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-top:16px}.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px;display:grid}
.card span,.card small,.muted,th,.axis{color:var(--muted)}.card b{font-size:22px}.up{color:var(--up)}.down{color:var(--down)}em{font-style:normal;font-weight:600}.tag{width:52px;font-size:13px}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;background:var(--panel);border-radius:12px}td,th{border-bottom:1px solid var(--line);padding:8px 10px;text-align:left;white-space:nowrap}
.scroll svg{width:100%;height:auto}main>svg{width:100%;height:auto;background:var(--panel);border:1px solid var(--line);border-radius:12px}main>svg polyline{fill:none;stroke-width:2;vector-effect:non-scaling-stroke}
.brake{stroke:var(--up);background:var(--up)}.free{stroke:var(--warn);background:var(--warn)}.hold{stroke:#6aa8ff;background:#6aa8ff}
.axis{display:flex;justify-content:space-between;font-size:12px}.legend{display:flex;gap:16px;flex-wrap:wrap;margin:8px 0 14px;font-size:13px}.legend i{display:inline-block;width:12px;height:3px;margin-right:6px;vertical-align:middle}
label{display:grid;gap:4px;font-size:13px;color:var(--muted)}label.check{display:flex;gap:8px;margin-top:12px}select,input[type=number]{background:var(--bg);border:1px solid var(--line);border-radius:8px;color:var(--text);padding:9px;font:15px system-ui;width:100%}
form{margin:0}.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.actions form{flex:1}.actions form button{width:100%}button{background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:99px;padding:10px 16px;font:600 14px system-ui;cursor:pointer}button.primary{background:var(--text);color:var(--bg);border-color:var(--text)}button.danger{border-color:var(--down);color:var(--down)}ul.gate{list-style:none;padding:0}`;

export function renderPage(d: PageData) {
  const st = d.status ? (JSON.parse(d.status) as Status) : null;
  const online = !!st && d.now - st.at < 5 * 60_000;
  const state = d.control.emergency ? "Darurat terpasang" : d.state?.killed ? "Berhenti" : !online ? "Bot tidak aktif" : d.control.running ? "Bot aktif" : "Bot dijeda";
  const ok = online && d.control.running && !d.control.emergency && !d.state?.killed;
  const tabs: [Tab, string][] = [["ringkasan", "Ringkasan"], ["futures", "Futures"], ["pindai", "Pindai pasar"], ["riwayat", "Riwayat"], ["strategi", "Strategi"], ...(d.admin ? [["atur", "Pengaturan"] as [Tab, string]] : [])];
  const tab = tabs.some(([k]) => k === d.tab) ? d.tab : "ringkasan";
  const body = tab === "futures" ? futuresView(d) : tab === "pindai" ? scannerView(d) : tab === "riwayat" ? records(d) + (d.admin ? journalView(d.journal) : "")
    : tab === "strategi" ? `${d.admin ? engineView(d.status, d.liveRaw) + researchView(d.research ?? null) : ""}<h2>Laboratorium strategi</h2>${laboratory(d.lab, d.admin)}<h2>Uji data lama</h2>${history(d.test, d.control.tf)}`
    : tab === "atur" ? panel(d.control)
    : summary(d);
  // hanya ringkasan yang menyegarkan diri, agar isian pengaturan tidak hilang
  const refresh = tab === "ringkasan" || tab === "futures" ? `<meta http-equiv="refresh" content="60">` : "";
  return `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${refresh}<title>Bot otomatis</title><style>${CSS}</style><main><a href="/">&larr; Kembali</a>
<header><h1>Bot Otomatis</h1><div class="chips"><span class="chip ${online ? "on" : "off"}">${online ? "ONLINE" : "OFFLINE"}</span><span class="chip ${ok ? "on" : "off"}">${state}</span><span class="chip">Mode: <b>Latihan</b></span><span class="chip">Uang asli: ${d.live ? "ada" : "terkunci"}</span>${d.admin ? (d.control.emergency ? button("unstop", "Lepas darurat", "danger", tab) : button("stop", "Darurat: tutup semua", "danger", tab)) : ""}</div></header>
${heartbeat(st, d.now, online)}
${d.state?.killed ? `<p class="warn">Bot berhenti: ${esc(d.state.killed)}</p>` : ""}
<nav>${tabs.map(([k, label]) => `<a href="/api/bot?tab=${k}"${k === tab ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
${body}
<p class="note small"><b>Simulasi dengan uang bohongan, bukan saran beli atau jual.</b> Aturannya masih diuji dan belum terbukti menguntungkan. Hasil masa lalu tidak menjamin hasil nanti.</p></main></html>`;
}
