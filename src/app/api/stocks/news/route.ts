import { NextResponse } from "next/server";
import { IDX_STOCKS } from "@/data/idx";
import { stockNews } from "@/server/stockNews";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await stockNews(new Set(IDX_STOCKS.map(([c]) => c))));
}
