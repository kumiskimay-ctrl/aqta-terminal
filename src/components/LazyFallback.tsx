/** Kerangka ringan selagi bagian halaman dimuat (kode tiap tab diunduh hanya saat dibuka). */
export function LazyFallback() {
  return <div className="panel h-48 animate-pulse" aria-busy="true" aria-label="Memuat" />;
}
