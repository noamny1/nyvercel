import { NextResponse } from "next/server";
import { denyCron } from "@/lib/cron-auth";
import { saveBackup } from "@/modules/backup/store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const denied = denyCron(request);
  if (denied) return denied;
  try {
    const saved = await saveBackup();
    return NextResponse.json({ ok: true, ...saved });
  } catch (error) {
    const message = error instanceof Error ? error.message : "backup";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
