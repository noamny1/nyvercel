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
  if (body.mode === "companies") return companyQuote(String(body.names || ""), String(body.method || ""));
  if (body.mode === "users") return userLookup(String(body.users || ""));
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

function companyKey(value: string) {
  return value.replace(/["'״׳.]/g, "").replace(/\s+/g, " ").trim();
}

function monthlyAmount(fields: Record<string, string>) {
  const number = (value: string | undefined) => {
    const amount = Number(String(value || "").replace(/[^\d.-]/g, ""));
    return Number.isFinite(amount) ? amount : 0;
  };
  return number(fields["תשלום חודשי"]) + number(fields["תשלום חודשי 2"]);
}

function methodMatches(value: string, filter: string) {
  const method = companyKey(value);
  const wanted = companyKey(filter);
  if (!wanted || wanted === "הכל") return true;
  if (wanted === "אשראי") return method.includes("אשראי");
  if (wanted === "מסב") return method.includes("מסב") || method.includes("מס״ב");
  return method === wanted || method.startsWith(`${wanted} `) || wanted.startsWith(`${method} `);
}

async function companyQuote(raw: string, methodFilter = "") {
  const names = raw.split(/\n|,|;/).map((name) => name.trim()).filter(Boolean).slice(0, 80);
  if (!names.length) return NextResponse.json({ error: "empty" }, { status: 400 });
  const active = await prisma.crmClient.findMany({ where: { board: "כתובות פעילות" }, select: { fields: true } });
  const totals = new Map<string, { amount: number; count: number }>();
  for (const row of active) {
    const fields = fieldsOf(row.fields);
    if (/ניתוק|לא פעיל|בוטל|סירוב/.test(fields["סטטוס"] || "")) continue;
    if (!methodMatches(fields["אמצעי תשלום"] || "", methodFilter)) continue;
    const kind = companyKey(fields["סוג לקוח"] || "");
    if (!kind) continue;
    const current = totals.get(kind) || { amount: 0, count: 0 };
    current.amount += monthlyAmount(fields);
    current.count += 1;
    totals.set(kind, current);
  }
  const rows = names.map((name) => {
    const key = companyKey(name);
    const exact = totals.get(key);
    let amount = exact?.amount || 0;
    let count = exact?.count || 0;
    if (!count && key) {
      for (const [kind, bucket] of totals) {
        if (kind.startsWith(`${key} `) || key.startsWith(`${kind} `)) {
          amount += bucket.amount;
          count += bucket.count;
        }
      }
    }
    return { name, amount: Math.round(amount * 100) / 100, count, found: count > 0 };
  });
  const total = Math.round(rows.reduce((sum, row) => sum + row.amount, 0) * 100) / 100;
  const method = methodFilter.trim() || "הכל";
  return NextResponse.json({ rows, total, method });
}

function userKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

async function userLookup(raw: string) {
  const lines = raw
    .split(/[\n,;|\t]+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 500);
  if (!lines.length) return NextResponse.json({ error: "empty" }, { status: 400 });
  const rows = await prisma.crmClient.findMany({
    select: { name: true, board: true, fields: true, loginUser: true },
  });
  const index = new Map<string, { name: string; board: string }[]>();
  const add = (user: string, place: { name: string; board: string }) => {
    const key = userKey(user);
    if (key.length < 2) return;
    const list = index.get(key) || [];
    if (!list.some((item) => item.name === place.name && item.board === place.board)) list.push(place);
    index.set(key, list);
  };
  for (const row of rows) {
    const fields = fieldsOf(row.fields);
    const place = { name: row.name, board: row.board || "ללא לשונית" };
    for (const value of [fields.User || "", row.loginUser || ""]) {
      value.split(/[\n,;|]+/).forEach((part) => add(part, place));
    }
  }
  const seen = new Set<string>();
  const found: { user: string; places: { name: string; board: string }[] }[] = [];
  const missing: string[] = [];
  for (const line of lines) {
    const key = userKey(line);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const places = index.get(key);
    if (places?.length) found.push({ user: line, places });
    else missing.push(line);
  }
  return NextResponse.json({ found, missing });
}
