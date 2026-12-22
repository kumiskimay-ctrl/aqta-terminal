/**
 * Laporan KSEI "Pemegang Efek di atas 1%" terbit sebagai PDF (tanpa Excel). Berkas ini mengubah teks PDF bertata letak menjadi tabel
 * yang dibaca `parseOwnership`. Murni: menerima potongan teks berposisi, tidak membuka PDF sendiri.
 */
import type { Cell } from "./sheet";

export interface PdfItem { s: string; x: number; y: number }
export const HEAD = ["DATE", "SHARE_CODE", "ISSUER_NAME", "INVESTOR_NAME", "INVESTOR_TYPE", "LOCAL_FOREIGN", "NATIONALITY", "DOMICILE", "HOLDINGS_SCRIPLESS", "HOLDINGS_SCRIP", "TOTAL_HOLDING_SHARES", "PERCENTAGE"];

const DATE = /^\d{1,2}-[A-Za-z]{3}-\d{4}$/;
const CODE = /^[A-Z]{4}$/;
const INT = /^\d{1,3}(\.\d{3})*$/;
const PCT = /^\d{1,3},\d{1,4}$/;
const TYPE = /^[A-Z]{2}$/;

/** Kelompokkan item per baris (y berdekatan), urut dari atas ke bawah dan kiri ke kanan. */
export function lines(items: PdfItem[], tol = 2.5): PdfItem[][] {
  const sorted = items.filter((i) => i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const out: PdfItem[][] = [];
  for (const it of sorted) {
    const cur = out[out.length - 1];
    if (cur && Math.abs(cur[0].y - it.y) <= tol) cur.push(it);
    else out.push([it]);
  }
  return out.map((l) => l.sort((a, b) => a.x - b.x));
}

/** Posisi awal header NATIONALITY dan DOMICILE pada halaman, untuk membedakan keduanya saat salah satunya kosong. */
export interface Cols { nat: number; dom: number }
export const DEFAULT_COLS: Cols = { nat: 500, dom: 561 };
export function colsOf(page: PdfItem[]): Cols {
  const n = page.find((i) => i.s.trim() === "NATIONALITY"), d = page.find((i) => i.s.trim() === "DOMICILE");
  return n && d ? { nat: n.x, dom: d.x } : DEFAULT_COLS;
}

/** Satu baris data: tanggal, kode, penerbit, investor, jenis, [lokal/asing], [kewarganegaraan], [domisili], tiga angka, persen.
 *  Sel kosong tidak punya teks, jadi lokal/asing, kewarganegaraan, dan domisili dibedakan dari posisi horizontalnya. */
export function parseLine(l: PdfItem[], cols: Cols = DEFAULT_COLS): Cell[] | null {
  const t = l.map((i) => i.s.trim());
  if (t.length < 8 || !DATE.test(t[0]) || !CODE.test(t[1])) return null;
  let p = -1;
  for (let i = 2; i + 3 < t.length; i++) if (INT.test(t[i]) && INT.test(t[i + 1]) && INT.test(t[i + 2]) && PCT.test(t[i + 3])) { p = i; break; }
  if (p < 0) return null;
  let typeIdx = -1;
  for (let i = p - 1; i >= 4; i--) if (TYPE.test(t[i])) { typeIdx = i; break; }
  // Rekening warkat khusus: jenis, lokal/asing, kewarganegaraan, dan domisili semuanya kosong.
  if (typeIdx < 4) return p > 3 ? [t[0], t[1], t[2], t.slice(3, p).join(" "), "", "", "", "", t[p], t[p + 1], t[p + 2], t[p + 3]] : null;
  let lf = "", nat = "", dom = "";
  for (let i = typeIdx + 1; i < p; i++) {
    if (t[i] === "L" || t[i] === "A") lf = t[i];
    else if (Math.abs(l[i].x - cols.nat) <= Math.abs(l[i].x - cols.dom)) nat = t[i];
    else dom = t[i];
  }
  return [t[0], t[1], t[2], t.slice(3, typeIdx).join(" "), t[typeIdx], lf, nat, dom, t[p], t[p + 1], t[p + 2], t[p + 3]];
}

export function tableFromPages(pages: PdfItem[][]): Cell[][] {
  const out: Cell[][] = [HEAD];
  let cols = DEFAULT_COLS;
  for (const page of pages) { cols = page.some((i) => i.s.trim() === "NATIONALITY") ? colsOf(page) : cols; for (const l of lines(page)) { const r = parseLine(l, cols); if (r) out.push(r); } }
  return out;
}

/** Baca PDF dengan unpdf (pdf.js). Dipanggil di browser, server, dan kolektor. */
export async function extractPdfPages(data: Uint8Array): Promise<PdfItem[][]> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(data);
  const pages: PdfItem[][] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const tc = await (await pdf.getPage(n)).getTextContent();
    pages.push((tc.items as { str?: string; transform?: number[] }[]).filter((i) => typeof i.str === "string" && i.transform).map((i) => ({ s: i.str!, x: i.transform![4], y: i.transform![5] })));
  }
  return pages;
}
