import { NextResponse } from "next/server";
import { loadBrokerDays } from "@/server/idxBrokerHistory";

export const dynamic = "force-dynamic";

export async function GET() {
  const days = await loadBrokerDays(40);
  return NextResponse.json({ days });
}
