import { prisma } from "@/lib/prisma";
import { isSystemAdmin, requireSession } from "@/lib/session";
import { recentPayMonths, UNPAID } from "@/modules/crm/pay-months";
import { loadBoard, loadCounts, searchClients } from "@/modules/crm/query";
import { NextResponse } from "next/server";

async function denied() {
  const session = await requireSession();
  if (!session || !isSystemAdmin(session)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  return null;
}

function clean(fields: unknown) {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields as Record<string, unknown>)) {
    const name = key.trim().slice(0, 80);
    if (!name) continue;
    out[name] = value == null ? "" : String(value).slice(0, 2000);
  }
  return out;
}

function money(value: string | undefined) {
  const number = Number(String(value || "").replace(/,/g, ""));
  return Number.isFinite(number) ? number : null;
}

export const dynamic = "force-dynamic";

const noStore = { headers: { "Cache-Control": "no-store" } };

export async function GET(req: Request) {
  const block = await denied();
  if (block) return block;
  const params = new URL(req.url).searchParams;
  if (params.get("counts")) return NextResponse.json({ counts: await loadCounts() }, noStore);
  const q = params.get("q") || "";
  if (q.trim()) return NextResponse.json({ rows: await searchClients(q) }, noStore);
  const board = params.get("board") || "";
  if (!board) return NextResponse.json({ error: "missing board" }, { status: 400 });
  return NextResponse.json({ rows: await loadBoard(board) }, noStore);
}

export async function PUT(req: Request) {
  const block = await denied();
  if (block) return block;
  const body = await req.json().catch(() => ({}));
  const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map(Number).filter((id: number) => Number.isInteger(id) && id > 0))].slice(0, 5000);
  if (!ids.length) return NextResponse.json({ error: "empty" }, { status: 400 });
  const values = ids.map((id, index) => `(${id}::int, ${index + 1}::int)`).join(",");
  await prisma.$executeRawUnsafe(`UPDATE "CrmClient" AS c SET sort = v.sort FROM (VALUES ${values}) AS v(id, sort) WHERE c.id = v.id`);
  return NextResponse.json({ ok: true });
}

export async function POST(req: Request) {
  const block = await denied();
  if (block) return block;
  const body = await req.json();
  const fields = clean(body.fields);
  const name = String(body.name || fields.Name || "").trim().slice(0, 200);
  if (!name) return NextResponse.json({ error: "missing name" }, { status: 400 });
  fields.Name = name;
  const board = String(body.board || "").slice(0, 80);
  if (board === "הוראות קבע וועד") {
    const current = recentPayMonths().at(-1);
    if (current && !String(fields[current] || "").trim()) fields[current] = UNPAID;
  }
  const client = await prisma.crmClient.create({
    data: {
      name,
      board,
      city: fields["עיר"] || null,
      status: fields["סטטוס"] || null,
      notes: fields["הערות"] || null,
      workContent: fields["תכולת העבודה"] || null,
      monthlyPay: money(fields["תשלום חודשי"]),
      clientType: fields["סוג לקוח"] || null,
      fields,
    },
  });
  return NextResponse.json({ id: client.id });
}
