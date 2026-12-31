import { snapshot, failure } from "@/server/cache";
import { CATEGORIES_KEY, loadCategories } from "@/server/snapshots";

/** Semua sektor/kategori kripto dengan market cap, volume, dan perubahan 24 jam. Cache 10 menit. */
export const dynamic = "force-dynamic";

export interface CategoryRow {
  id: string;
  name: string;
  mcap: number | null;
  ch24h: number | null;
  volume: number | null;
  top: string[];
}
export interface CategoriesData {
  at: number;
  stale: boolean;
  rows: CategoryRow[];
}

export async function GET() {
  try {
    const { value, at, stale } = await snapshot(CATEGORIES_KEY, 180000, loadCategories);
    return Response.json({ rows: value, at, stale } satisfies CategoriesData);
  } catch (error) {
    return failure(error);
  }
}
