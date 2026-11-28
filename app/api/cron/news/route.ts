import { NextResponse } from "next/server";
import { denyCron } from "@/lib/cron-auth";
import { refreshNews } from "@/lib/news";

export async function GET(request: Request) {
  const denied = denyCron(request);
  if (denied) return denied;
  await refreshNews();
  return NextResponse.json({ ok: true });
}
