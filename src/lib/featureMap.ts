import { NAV, STOCKS_NAV, links, type NavCategory, type NavLink } from "@/lib/nav";

/** Pintasan "Saya ingin…" untuk pengguna baru. Setiap href harus ada di menu (dijaga tes). */
export interface Goal {
  eco: "stocks" | "crypto";
  text: string;
  href: string;
}
export const GOALS: Goal[] = [
  { eco: "stocks", text: "Melihat kondisi pasar saham hari ini", href: "/stocks?tab=ringkasan" },
  { eco: "stocks", text: "Mencari saham yang layak dilirik", href: "/stocks?tab=peluang" },
  { eco: "stocks", text: "Membedah satu saham yang sudah saya punya kodenya", href: "/stocks?tab=saham" },
  { eco: "stocks", text: "Melihat ke mana uang besar bergerak", href: "/stocks?tab=aliran" },
  { eco: "stocks", text: "Tahu siapa pemilik sebuah perusahaan", href: "/stocks?tab=kepemilikan" },
  { eco: "stocks", text: "Menghitung berapa lot yang aman", href: "/stocks?tab=meja" },
  { eco: "crypto", text: "Melihat kondisi pasar kripto hari ini", href: "/" },
  { eco: "crypto", text: "Memantau pembelian dan penjualan whale", href: "/alerts?tab=feed" },
  { eco: "crypto", text: "Mengecek risiko leverage dan likuidasi", href: "/derivs?tab=overview" },
  { eco: "crypto", text: "Meminta AI membaca satu koin", href: "/analyst?tab=analyst" },
  { eco: "crypto", text: "Menguji strategi dengan data masa lalu", href: "/quant?tab=lab" },
  { eco: "crypto", text: "Menghitung ukuran posisi dan risiko", href: "/tools?tab=calc" },
];

export interface FeatureGroup {
  id: string;
  label: string;
  desc?: string;
  /** Nama induk (mis. "Whale", "Quant Lab") bila tautannya berada di bawah submenu. */
  items: (NavLink & { parent?: string })[];
}

/** Peta fitur diturunkan langsung dari menu, jadi tidak pernah berbeda dengan sidebar. */
export function featureGroups(eco: "stocks" | "crypto"): FeatureGroup[] {
  const cats: NavCategory[] = eco === "stocks" ? STOCKS_NAV : NAV;
  return cats.map((c) => ({
    id: c.id,
    label: c.label,
    desc: c.desc,
    items: c.entries.flatMap((e) => ("children" in e ? e.children.map((l) => ({ ...l, parent: e.label })) : [e])),
  }));
}

export const countFeatures = (eco: "stocks" | "crypto"): number => (eco === "stocks" ? STOCKS_NAV : NAV).reduce((n, c) => n + links(c).length, 0);

/** Cocokkan teks pencarian dengan nama, deskripsi, atau induk submenu (tanpa memperhatikan huruf besar-kecil). */
export function matches(l: NavLink & { parent?: string }, q: string): boolean {
  const t = q.trim().toLowerCase();
  if (!t) return true;
  return [l.label, l.desc ?? "", l.parent ?? ""].some((x) => x.toLowerCase().includes(t));
}
