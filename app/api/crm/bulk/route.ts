import { prisma } from "@/lib/prisma";
import { isSystemAdmin, requireSession } from "@/lib/session";
import { BOARDS } from "@/modules/crm/boards";
import { CHOICE_FIELDS } from "@/modules/crm/query";
import { NextResponse } from "next/server";

const EXTRA = ["תשלום חודשי", "הערות"];

function fieldsOf(value: unknown, name: string) {
  const fields: Record<string, string> = {};
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item == null) continue;
      fields[key] = String(item);
    }
  }
  if (!fields.Name) fields.Name = name;
  return fields;
}

function money(value: string | undefined) {
  const number = Number(String(value || "").replace(/,/g, ""));
  return Number.isFinite(number) ? number : null;
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!session || !isSystemAdmin(session)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await req.json().catch(() => ({})) as { ids?: unknown; board?: unknown; fields?: unknown; clone?: unknown; remove?: unknown };
  const list = Array.isArray(body.ids) ? body.ids : [];
  const ids = [...new Set(list.map((item) => Number(item)).filter((id) => Number.isInteger(id) && id > 0))].slice(0, 300);
  if (!ids.length) return NextResponse.json({ error: "empty" }, { status: 400 });
  if (body.clone === true) {
    const rows = await prisma.crmClient.findMany({ where: { id: { in: ids } } });
    if (!rows.length) return NextResponse.json({ error: "empty" }, { status: 400 });
    await prisma.crmClient.createMany({
      data: rows.map((row) => ({
        name: row.name,
        board: row.board,
        city: row.city,
        status: row.status,
        notes: row.notes,
        workContent: row.workContent,
        monthlyPay: row.monthlyPay,
        clientType: row.clientType,
        fields: fieldsOf(row.fields, row.name),
      })),
    });
    return NextResponse.json({ ok: true, count: rows.length });
  }
  if (body.remove === true) {
    const result = await prisma.crmClient.deleteMany({ where: { id: { in: ids } } });
    return NextResponse.json({ ok: true, count: result.count });
  }
  const board = String(body.board || "").trim().slice(0, 80);
  if (board && !(BOARDS as readonly string[]).includes(board)) return NextResponse.json({ error: "board" }, { status: 400 });
  const patch: Record<string, string> = {};
  const incoming = body.fields && typeof body.fields === "object" && !Array.isArray(body.fields) ? body.fields as Record<string, unknown> : {};
  for (const key of [...CHOICE_FIELDS, ...EXTRA]) {
    const value = String(incoming[key] ?? "").trim().slice(0, 500);
    if (value) patch[key] = value;
  }
  if (!board && !Object.keys(patch).length) return NextResponse.json({ error: "empty" }, { status: 400 });
  const rows = await prisma.crmClient.findMany({ where: { id: { in: ids } } });
  await prisma.$transaction(rows.map((row) => {
    const fields = fieldsOf(row.fields, row.name);
    Object.assign(fields, patch);
    return prisma.crmClient.update({
      where: { id: row.id },
      data: {
        board: board || row.board,
        city: fields["עיר"] || null,
        status: fields["סטטוס"] || null,
        notes: fields["הערות"] || null,
        clientType: fields["סוג לקוח"] || null,
        monthlyPay: money(fields["תשלום חודשי"]),
        fields,
      },
    });
  }));
  return NextResponse.json({ ok: true, count: rows.length });
}
