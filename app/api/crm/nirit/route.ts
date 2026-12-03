import { prisma } from "@/lib/prisma";
import { isSystemAdmin, requireSession } from "@/lib/session";
import { accountLines, lineMatchesAccount } from "@/modules/crm/nirit";
import { isPaid, PAID, payMonthChoices, UNPAID } from "@/modules/crm/pay-months";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function fieldsOf(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {} as Record<string, string>;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, item == null ? "" : String(item)]));
}

export async function POST(req: Request) {
  const session = await requireSession();
  if (!session || !isSystemAdmin(session)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const month = String(body.month || "").trim();
  if (!payMonthChoices(18).includes(month)) return NextResponse.json({ error: "bad month" }, { status: 400 });
  const lines = accountLines(String(body.accounts || "").slice(0, 20000));
  if (!lines.length) return NextResponse.json({ error: "empty" }, { status: 400 });
  const rows = await prisma.crmClient.findMany({ where: { board: "הוראות קבע וועד" }, orderBy: { name: "asc" } });
  const updated: { name: string; account: string; amount: string }[] = [];
  const already: { name: string; account: string; amount: string }[] = [];
  const pending: { name: string; account: string; amount: string }[] = [];
  const used = new Set<number>();
  function accountOf(fields: Record<string, string>) {
    return Object.entries(fields)
      .filter(([key]) => key !== "Numbers" && /חשבון/i.test(key))
      .map(([, value]) => value)
      .filter(Boolean)
      .join(" ");
  }
  for (const row of rows) {
    const fields = fieldsOf(row.fields);
    const account = accountOf(fields);
    const amount = (fields.Numbers || "").trim();
    const hit = lines.some((line) => lineMatchesAccount(account, line));
    if (hit) lines.forEach((line, index) => { if (lineMatchesAccount(account, line)) used.add(index); });
    if (hit && isPaid(fields[month] || "")) {
      already.push({ name: row.name, account, amount });
      continue;
    }
    if (hit) {
      fields[month] = PAID;
      await prisma.crmClient.update({ where: { id: row.id }, data: { fields } });
      updated.push({ name: row.name, account, amount });
      continue;
    }
    if (!isPaid(fields[month] || UNPAID)) pending.push({ name: row.name, account, amount });
  }
  const unknown = lines.filter((_, index) => !used.has(index));
  return NextResponse.json({ month, updated, already, pending, unknown });
}
