import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { screenToken } from "@/modules/player/stamp";
import { scheduleKey } from "@/lib/schedule";

export const dynamic = "force-dynamic";

let musicColumn: Promise<void> | null = null;

function ensureMusicColumn() {
  musicColumn ??= Promise.all([
    prisma.$executeRaw`ALTER TABLE "Heartbeat" ADD COLUMN IF NOT EXISTS "musicAt" TIMESTAMP(3)`,
    prisma.$executeRaw`ALTER TABLE "Heartbeat" ADD COLUMN IF NOT EXISTS "musicState" TEXT NOT NULL DEFAULT ''`,
  ]).then(() => undefined).catch(() => {
    musicColumn = null;
  });
  return musicColumn;
}

async function beat(request: Request) {
  const params = new URL(request.url).searchParams;
  const key = Number(params.get("code") || params.get("id"));
  if (!key) return NextResponse.json({ status: "error" }, { status: 400 });
  const screen = await prisma.screen.findUnique({ where: { code: key }, select: { id: true, active: true, revision: true } })
    ?? (key < 100000 ? await prisma.screen.findUnique({ where: { id: key }, select: { id: true, active: true, revision: true } }) : null);
  if (!screen?.active) return NextResponse.json({ status: "error" }, { status: 404 });
  if (params.get("beat") === "1") {
    const at = new Date();
    await ensureMusicColumn();
    const music = params.get("music");
    const musicAt = music === "1" ? at : undefined;
    const musicState = music === "1" ? "play" : music === "2" ? "stuck" : music === "0" ? "off" : undefined;
    await prisma.heartbeat.upsert({
      where: { screenId: screen.id },
      update: musicState ? { at, ...(musicAt ? { musicAt } : {}), musicState } : { at },
      create: { screenId: screen.id, at, musicAt: music === "1" ? at : null, musicState: musicState || "" },
    });
    if (params.get("nyk") === "1") {
      await prisma.remoteDesk.upsert({
        where: { screenId: screen.id },
        update: { nykBeat: at, k2Beat: null },
        create: { screenId: screen.id, nykBeat: at },
      }).catch(() => null);
    } else if (params.get("k2") === "1") {
      const link = await prisma.remoteDesk.findUnique({ where: { screenId: screen.id }, select: { nykAt: true, nykBeat: true } }).catch(() => null);
      const recent = Math.max(link?.nykAt?.getTime() || 0, link?.nykBeat?.getTime() || 0);
      if (Date.now() - recent > 16 * 60 * 1000) {
        await prisma.remoteDesk.upsert({
          where: { screenId: screen.id },
          update: { k2Beat: at, nykBeat: null },
          create: { screenId: screen.id, k2Beat: at },
        }).catch(() => null);
      }
    } else {
      const link = await prisma.remoteDesk.findUnique({
        where: { screenId: screen.id },
        select: { nykAt: true, nykBeat: true, keeper2At: true, k2Beat: true },
      }).catch(() => null);
      const nykStamp = Math.max(link?.nykAt?.getTime() || 0, link?.nykBeat?.getTime() || 0);
      const keeper2Stamp = Math.max(link?.keeper2At?.getTime() || 0, link?.k2Beat?.getTime() || 0);
      if (nykStamp > 0 && nykStamp >= keeper2Stamp) {
        await prisma.remoteDesk.update({
          where: { screenId: screen.id },
          data: { nykBeat: at },
        }).catch(() => null);
      }
    }
    const desk = await prisma.remoteDesk.findUnique({ where: { screenId: screen.id }, select: { wakeUntil: true } }).catch(() => null);
    const wake = !!desk?.wakeUntil && desk.wakeUntil.getTime() > Date.now();
    return NextResponse.json({ status: "success", r: screenToken(screen.revision), wake, d: scheduleKey().split(":")[0] }, {
      headers: { "Cache-Control": "no-store" },
    });
  }
  return NextResponse.json({ status: "success", r: screenToken(screen.revision) }, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(request: Request) {
  return beat(request);
}

export async function POST(request: Request) {
  return beat(request);
}
