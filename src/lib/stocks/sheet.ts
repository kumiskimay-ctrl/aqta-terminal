/** Pembaca XLSX/CSV minimal tanpa dependensi (cukup untuk unduhan tabel sederhana seperti Ringkasan Saham IDX). */
export type Cell = string | number | null;

async function inflate(data: Uint8Array): Promise<string> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}

/** Isi berkas zip yang namanya diminta. */
async function unzip(buf: ArrayBuffer, want: RegExp): Promise<Map<string, string>> {
  const v = new DataView(buf);
  let end = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65_557); i--) if (v.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error("Berkas XLSX rusak.");
  const out = new Map<string, string>();
  let p = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0; n--) {
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const local = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, nameLen));
    if (want.test(name)) {
      if (v.getUint32(p + 24, true) > 20_000_000) throw new Error("Berkas terlalu besar.");
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const data = new Uint8Array(buf, start, size);
      out.set(name, method === 0 ? new TextDecoder().decode(data) : await inflate(data));
    }
    p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const textOf = (xml: string) => decode([...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => m[1]).join(""));
const column = (ref: string) => [...ref.replace(/\d+/g, "")].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

export async function readXlsx(buf: ArrayBuffer): Promise<Cell[][]> {
  const files = await unzip(buf, /^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/);
  const sheet = files.get("xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("Lembar pertama tidak ditemukan.");
  const shared = [...(files.get("xl/sharedStrings.xml") ?? "").matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => textOf(m[1]));
  return [...sheet.matchAll(/<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)].map((r) => {
    const row: Cell[] = [];
    let next = 0;
    for (const c of (r[1] ?? "").matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const ref = c[1].match(/\br="([A-Z]+\d+)"/)?.[1];
      const i = ref ? column(ref) : next;
      next = i + 1;
      const type = c[1].match(/\bt="(\w+)"/)?.[1];
      const raw = c[2]?.match(/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];
      row[i] = type === "inlineStr" ? textOf(c[2] ?? "") : raw === undefined ? null : type === "s" ? (shared[Number(raw)] ?? null) : type === "str" ? decode(raw) : Number(raw);
    }
    return Array.from(row, (x) => x ?? null);
  });
}

export function readCsv(text: string): Cell[][] {
  const head = text.slice(0, 2000).split("\n")[0];
  const sep = [";", "\t", ","].find((s) => head.includes(s)) ?? ",";
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const row = rows[rows.length - 1];
    if (quoted) {
      if (c !== '"') row[row.length - 1] += c;
      else if (text[i + 1] === '"') { row[row.length - 1] += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows;
}
