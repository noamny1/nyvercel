import { prisma } from "@/lib/prisma";
import { isSystemAdmin, requireSession } from "@/lib/session";
import { accountNumbers, accountsMatch, rowMatchesAccounts } from "@/modules/crm/nirit";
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
  const incoming = accountNumbers(String(body.accounts || "").slice(0, 20000));
  if (!incoming.length) return NextResponse.json({ error: "empty" }, { status: 400 });
  const rows = await prisma.crmClient.findMany({ where: { board: "הוראות קבע וועד" }, orderBy: { name: "asc" } });
  const updated: { name: string; account: string }[] = [];
  const already: { name: string; account: string }[] = [];
  const pending: { name: string; account: string }[] = [];
  const matched = new Set<string>();
  for (const row of rows) {
    const fields = fieldsOf(row.fields);
    const account = fields["מס חשבון בנק"] || fields["מספר חשבון"] || "";
    const hit = rowMatchesAccounts(account, incoming);
    if (hit) accountNumbers(account).forEach((item) => matched.add(item));
    if (hit && isPaid(fields[month] || "")) {
      already.push({ name: row.name, account });
      continue;
    }
    if (hit) {
      fields[month] = PAID;
      await prisma.crmClient.update({ where: { id: row.id }, data: { fields } });
      updated.push({ name: row.name, account });
      continue;
    }
    if (!isPaid(fields[month] || UNPAID)) pending.push({ name: row.name, account });
  }
  const unknown = incoming.filter((item) => ![...matched].some((account) => accountsMatch(account, item)));
  return NextResponse.json({ month, updated, already, pending, unknown });
}
