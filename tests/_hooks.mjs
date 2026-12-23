// Loader untuk tes: menerima impor tanpa ekstensi (.ts) dan alias "@/" ke src/ agar modul TS yang saling mengimpor bisa diuji.
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export async function resolve(spec, ctx, next) {
  if (spec === "next/headers") return next("next/headers.js", ctx);
  let p = null;
  if (spec.startsWith("@/")) p = path.join(root, "src", spec.slice(2));
  else if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL?.startsWith("file:")) p = path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec);
  if (p && !path.extname(p)) for (const e of [".ts", ".tsx", "/index.ts"]) if (existsSync(p + e)) return next(pathToFileURL(p + e).href, ctx);
  return next(spec, ctx);
}
