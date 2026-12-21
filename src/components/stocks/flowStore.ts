import type { Day } from "@/lib/stocks/flow";

/** Riwayat ringkasan harian di IndexedDB browser (terlalu besar untuk localStorage). */
function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open("aqta-flow", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("days", { keyPath: "date" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
}
async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await open();
  return new Promise((ok, fail) => {
    const tx = db.transaction("days", mode);
    const req = op(tx.objectStore("days"));
    tx.oncomplete = () => { db.close(); ok((req ? req.result : undefined) as T); };
    tx.onerror = () => { db.close(); fail(tx.error); };
  });
}
export const loadDays = () => run<Day[]>("readonly", (s) => s.getAll());
export const saveDays = (days: Day[]) => run<void>("readwrite", (s) => { days.forEach((d) => s.put(d)); });
export const clearDays = () => run<void>("readwrite", (s) => { s.clear(); });
