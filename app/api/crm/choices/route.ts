import { prisma } from "@/lib/prisma";
import { isSystemAdmin, requireSession } from "@/lib/session";
import { NextResponse } from "next/server";

const FIELD = "סוג לקוח";

export async function POST(req: Request) {
  const session = await requireSession();
  if (!session || !isSystemAdmin(session)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await req.json().catch(() => ({})) as { from?: unknown; to?: unknown; remove?: unknown };
  const from = String(body.from || "").trim().slice(0, 200);
  if (!from) return NextResponse.json({ error: "empty" }, { status: 400 });
  if (body.remove === true) {
    const count = await prisma.$executeRaw`
      UPDATE "CrmClient"
      SET fields = COALESCE(fields::jsonb, '{}'::jsonb) - ${FIELD},
          "clientType" = NULL
      WHERE fields->>${FIELD} = ${from}
    `;
    return NextResponse.json({ ok: true, count });
  }
  const to = String(body.to || "").trim().slice(0, 200);
  if (!to || to === from) return NextResponse.json({ error: "empty" }, { status: 400 });
  const count = await prisma.$executeRaw`
    UPDATE "CrmClient"
    SET fields = jsonb_set(COALESCE(fields::jsonb, '{}'::jsonb), '{סוג לקוח}', to_jsonb(${to}::text), true),
        "clientType" = ${to}
    WHERE fields->>'סוג לקוח' = ${from}
  `;
  return NextResponse.json({ ok: true, count });
}
