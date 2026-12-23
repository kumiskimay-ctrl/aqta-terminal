/** Nama dari KSEI/IDX ditulis HURUF BESAR semua; untuk tampilan diubah ke huruf judul tanpa mengubah data. */
const KEEP = new Set(["PT", "CV", "UD", "LTD", "LLC", "LP", "BV", "NV", "AG", "SA", "PTE", "PLC", "INC", "CO", "DJS", "BPJS", "OJK", "KSEI", "BNI", "BRI", "BCA", "BTN", "UOB", "HSBC", "DBS", "JP", "UBS", "II", "III", "IV", "ETF", "SRE", "USA", "UK", "DKI", "TNI", "POLRI", "ASN", "RI"]);
const LOW = new Set(["dan", "of", "the", "for", "and", "di", "untuk"]);
const SPECIAL: Record<string, string> = { TBK: "Tbk", "TBK.": "Tbk.", PERSERO: "(Persero)", "(PERSERO)": "(Persero)" };

export function niceName(raw: string): string {
  const s = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!s) return s;
  // sudah campuran huruf besar-kecil: biarkan apa adanya
  if (/[a-z]/.test(s) && /[A-Z]/.test(s.replace(/\bTbk\b/g, ""))) return s;
  return s.split(" ").map((w, i) => {
    const u = w.toUpperCase();
    if (SPECIAL[u]) return SPECIAL[u];
    if (KEEP.has(u.replace(/[.,]/g, ""))) return u.replace(/[,]$/, ",");
    if (/^[A-Z]\.?$/.test(u)) return u;
    if (/\d/.test(w) || /^[^A-Z]*$/.test(u)) return w;
    const lower = w.toLowerCase();
    if (i > 0 && LOW.has(lower)) return lower;
    return lower.replace(/(^|[-'/(.])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());
  }).join(" ");
}
