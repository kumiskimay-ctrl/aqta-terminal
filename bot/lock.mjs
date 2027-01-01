// Kunci satu-pekerja: hanya satu proses yang boleh trading pada satu folder data.
// Kunci basi (pemiliknya mati) boleh diambil alih setelah STALE; pekerja kedua yang datang saat pemilik hidup hanya menunggu.
import { readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";

export const STALE = 45_000;
const read = (file) => {
  try { return JSON.parse(readFileSync(file, "utf8")); } catch (e) {
    if (e.code === "ENOENT") return null;
    return { id: "?", at: statSync(file).mtimeMs }; // berkas setengah jadi
  }
};
export const owns = (file, id) => read(file)?.id === id;

export function tryLock(file, id, now = Date.now()) {
  const create = () => {
    try { writeFileSync(file, JSON.stringify({ id, at: now }), { flag: "wx" }); return true; }
    catch (e) { if (e.code === "EEXIST") return false; throw e; }
  };
  if (create()) return true;
  const cur = read(file);
  if (!cur) return create();
  if (cur.id === id) return true;
  if (now - cur.at < STALE) return false;
  const dead = `${file}.${id}`;
  try { renameSync(file, dead); unlinkSync(dead); } catch { return false; } // hanya satu yang berhasil memindahkan
  return create();
}

/** Perpanjang kunci. false = sudah diambil proses lain, pemanggil harus berhenti. */
export function refresh(file, id, now = Date.now()) {
  if (!owns(file, id)) return false;
  writeFileSync(`${file}.tmp-${id}`, JSON.stringify({ id, at: now }));
  renameSync(`${file}.tmp-${id}`, file);
  return true;
}
export function release(file, id) { if (owns(file, id)) unlinkSync(file); }
