import Link from "next/link";

/** 404 berbahasa Indonesia dan sesuai tampilan aplikasi, bukan halaman bawaan Next. */
export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-5">
      <div className="panel w-full space-y-3 p-6 text-center">
        <p className="text-[12px] font-semibold text-fg-faint">404</p>
        <h1 className="text-[17px] font-semibold text-fg">Halaman tidak ditemukan</h1>
        <p className="text-[13px] leading-relaxed text-fg-dim">Alamatnya mungkin salah atau halaman sudah dipindah.</p>
        <Link href="/" className="btn btn-primary inline-flex">Ke beranda</Link>
      </div>
    </main>
  );
}
