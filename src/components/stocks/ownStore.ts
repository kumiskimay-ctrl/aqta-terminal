import type { Snapshot } from "@/lib/stocks/ownership";

/** Riwayat laporan kepemilikan di IndexedDB browser (satu laporan ±7.000 baris). */
function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open("aqta-own1", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("snaps", { keyPath: "date" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await open();
  return new Promise((ok, fail) => {
    const tx = db.transaction("snaps", mode);
    const req = op(tx.objectStore("snaps"));
    tx.oncomplete = () => { db.close(); ok((req ? req.result : undefined) as T); };
    tx.onerror = () => { db.close(); fail(tx.error); };
  });
}
export const loadSnaps = () => run<Snapshot[]>("readonly", (s) => s.getAll());
export const saveSnaps = (x: Snapshot[]) => run<void>("readwrite", (s) => { x.forEach((v) => s.put(v)); });
export const clearSnaps = () => run<void>("readwrite", (s) => { s.clear(); });
