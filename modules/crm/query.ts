import { prisma } from "@/lib/prisma";
import { BOARDS } from "@/modules/crm/boards";

export const TASKS = ["משימות נירית", "משימות נועם", "משימות יובל"];
export const HISTORY = "היסטורית משימות";
export const CREDIT_10 = "אשראי 10 לחודש";
export const CREDIT_16 = "אשראי 16 לחודש";
export const CREDIT_BOARDS: string[] = [CREDIT_10, CREDIT_16];
export const CHOICE_FIELDS = ["עיר", "סטטוס", "סוג לקוח", "תימה", "אמצעי תשלום", "תשתית"];

function isClosed(fields: Record<string, string>) {
  return fields["סטטוס משימה"] === "נסגרה";
}

function fieldsOf(value: unknown, name: string) {
  const fields: Record<string, string> = {};
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (item == null || item === "") continue;
      fields[key] = String(item);
    }
  }
  if (!fields.Name) fields.Name = name;
  return fields;
}

export async function loadBoard(board: string) {
  try {
    return await loadBoardRows(board, true);
  } catch (error) {
    const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    if (code !== "P2022") throw error;
    return loadBoardRows(board, false);
  }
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

async function withCurrentCompanyPay(rows: { name: string; fields: Record<string, string>; livePay?: string }[]) {
  const active = await prisma.crmClient.findMany({
    where: { board: "כתובות פעילות" },
    select: { fields: true },
  });
  const totals = new Map<string, number>();
  for (const row of active) {
    const fields = fieldsOf(row.fields, "");
    const status = fields["סטטוס"] || "";
    if (/ניתוק|לא פעיל|בוטל|סירוב/.test(status)) continue;
    const kind = companyKey(fields["סוג לקוח"] || "");
    if (!kind) continue;
    totals.set(kind, (totals.get(kind) || 0) + monthlyAmount(fields));
  }
  for (const row of rows) {
    const key = companyKey(row.name);
    let total = totals.get(key) || 0;
    if (!total && key) {
      for (const [kind, amount] of totals) {
        if (kind.startsWith(`${key} `) || key.startsWith(`${kind} `)) total += amount;
      }
    }
    row.livePay = String(Math.round(total * 100) / 100);
  }
}

async function loadBoardRows(board: string, withSort: boolean) {
  if (CREDIT_BOARDS.includes(board)) return loadCreditRows(board, withSort);
  const rows = await prisma.crmClient.findMany({
    where: board === HISTORY ? { board: { in: [...TASKS, HISTORY] } } : { board },
    select: { id: true, name: true, board: true, createdAt: true, fields: true, ...(withSort ? { sort: true } : {}) },
  });
  const mapped = rows
    .map((client) => ({
      id: client.id,
      board: client.board || "כתובות פעילות",
      name: client.name,
      sort: "sort" in client ? Number(client.sort) || 0 : 0,
      createdAt: client.createdAt.toISOString(),
      fields: fieldsOf(client.fields, client.name),
    }))
    .filter((row) => {
      if (board === HISTORY) return row.board === HISTORY || (TASKS.includes(row.board) && isClosed(row.fields));
      if (TASKS.includes(board)) return !isClosed(row.fields);
      return true;
    });
  if (board === "העברות בנקאיות חברות ניהול") await withCurrentCompanyPay(mapped);
  return mapped;
}

function creditBucket(method: string) {
  if (!method.includes("אשראי")) return "";
  if (method.includes("16")) return CREDIT_16;
  if (method.includes("10")) return CREDIT_10;
  return "";
}

async function loadCreditRows(board: string, withSort: boolean) {
  const rows = withSort
    ? await prisma.$queryRaw<{ id: number; name: string; board: string; createdAt: Date; fields: unknown; sort: number }[]>`
        SELECT id, name, board, "createdAt", fields, sort
        FROM "CrmClient"
        WHERE board = 'כתובות פעילות'
          AND COALESCE(fields->>'אמצעי תשלום', '') LIKE '%אשראי%'
      `
    : await prisma.$queryRaw<{ id: number; name: string; board: string; createdAt: Date; fields: unknown; sort?: number }[]>`
        SELECT id, name, board, "createdAt", fields
        FROM "CrmClient"
        WHERE board = 'כתובות פעילות'
          AND COALESCE(fields->>'אמצעי תשלום', '') LIKE '%אשראי%'
      `;
  return rows
    .map((client) => ({
      id: client.id,
      board: client.board || "כתובות פעילות",
      name: client.name,
      sort: Number(client.sort) || 0,
      createdAt: client.createdAt.toISOString(),
      fields: fieldsOf(client.fields, client.name),
    }))
    .filter((row) => creditBucket(row.fields["אמצעי תשלום"] || "") === board);
}

export async function loadCounts() {
  const [grouped, taskRows] = await Promise.all([
    prisma.crmClient.groupBy({ by: ["board"], _count: { _all: true } }),
    prisma.crmClient.findMany({ where: { board: { in: TASKS } }, select: { board: true, fields: true } }),
  ]);
  const counts: Record<string, number> = Object.fromEntries([...BOARDS, HISTORY].map((name) => [name, 0]));
  for (const row of grouped) counts[row.board] = (counts[row.board] || 0) + row._count._all;
  for (const row of taskRows) {
    if (!isClosed(fieldsOf(row.fields, ""))) continue;
    counts[row.board] = Math.max(0, (counts[row.board] || 0) - 1);
    counts[HISTORY] += 1;
  }
  const credit = await prisma.$queryRaw<{ method: string | null }[]>`
    SELECT fields->>'אמצעי תשלום' AS method
    FROM "CrmClient"
    WHERE board = 'כתובות פעילות'
      AND COALESCE(fields->>'אמצעי תשלום', '') LIKE '%אשראי%'
  `;
  counts[CREDIT_10] = 0;
  counts[CREDIT_16] = 0;
  for (const row of credit) {
    const bucket = creditBucket(row.method || "");
    if (bucket) counts[bucket] += 1;
  }
  return counts;
}

export async function searchClients(q: string) {
  const needle = q.trim().slice(0, 80);
  if (needle.length < 2) return [];
  const like = `%${needle.replace(/[%_\\]/g, "")}%`;
  const rows = await prisma.$queryRaw<{ id: number; name: string; board: string; createdAt: Date; fields: unknown }[]>`
    SELECT id, name, board, "createdAt", fields
    FROM "CrmClient"
    WHERE name ILIKE ${like}
       OR COALESCE(city, '') ILIKE ${like}
       OR COALESCE(notes, '') ILIKE ${like}
       OR COALESCE(status, '') ILIKE ${like}
       OR COALESCE("clientType", '') ILIKE ${like}
       OR COALESCE("workContent", '') ILIKE ${like}
       OR COALESCE(fields::text, '') ILIKE ${like}
    ORDER BY name
    LIMIT 80
  `;
  return rows.map((client) => ({
    id: client.id,
    board: client.board || "כתובות פעילות",
    name: client.name,
    createdAt: client.createdAt.toISOString(),
    fields: fieldsOf(client.fields, client.name),
  }));
}

export async function loadChoices() {
  const entries = await Promise.all(CHOICE_FIELDS.map(async (key) => {
    const rows = await prisma.$queryRaw<{ value: string }[]>`
      SELECT DISTINCT fields->>${key} AS value
      FROM "CrmClient"
      WHERE COALESCE(fields->>${key}, '') <> ''
    `;
    return [key, rows.map((row) => row.value).filter(Boolean)] as const;
  }));
  return Object.fromEntries(entries) as Record<string, string[]>;
}
