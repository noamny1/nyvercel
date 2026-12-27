import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const TOKEN = "S59vfKUkIST79NZVLSXiXjANhdyabJxh";

export async function GET(request: Request) {
  if (request.headers.get("authorization") !== `Bearer ${TOKEN}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const desks = await prisma.remoteDesk.findMany({
    where: {
      OR: [
        { keeperAt: { not: null } },
        { keeper2At: { not: null } },
        { k2Beat: { not: null } },
      ],
    },
    select: {
      screenId: true,
      keeperAt: true,
      keeper2At: true,
      k2Beat: true,
      nykAt: true,
      nykBeat: true,
      note: true,
      apps: true,
    },
  });
  const screens = await prisma.screen.findMany({
    where: { id: { in: desks.map((desk) => desk.screenId) } },
    select: {
      id: true,
      name: true,
      street: true,
      number: true,
      city: true,
      code: true,
      active: true,
      group: { select: { name: true } },
    },
  });
  return NextResponse.json({ at: new Date().toISOString(), desks, screens });
}
