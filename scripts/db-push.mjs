import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.log("No database URL, skipping table setup");
  process.exit(0);
}
process.env.DATABASE_URL = url;

const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const statements = [
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "videoSlides" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "videoSlides" BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "buildingLogo" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "code" INTEGER`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "revision" INTEGER NOT NULL DEFAULT 1`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "Screen_code_key" ON "Screen"("code")`,
  `CREATE TABLE IF NOT EXISTS "Heartbeat" (
    "screenId" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Heartbeat_pkey" PRIMARY KEY ("screenId")
  )`,
  `DO $$ BEGIN
    ALTER TABLE "Heartbeat"
      ADD CONSTRAINT "Heartbeat_screenId_fkey"
      FOREIGN KEY ("screenId") REFERENCES "Screen"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$`,
  `CREATE INDEX IF NOT EXISTS "Heartbeat_at_idx" ON "Heartbeat"("at")`,
  `ALTER TABLE "Heartbeat" ADD COLUMN IF NOT EXISTS "musicAt" TIMESTAMP(3)`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "totpSecret" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "totpPending" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "passwordCopy" TEXT NOT NULL DEFAULT ''`,
  `CREATE TABLE IF NOT EXISTS "RemoteDesk" (
    "screenId" INTEGER NOT NULL,
    "watchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "frame" BYTEA,
    "frameAt" TIMESTAMP(3),
    "width" INTEGER NOT NULL DEFAULT 0,
    "height" INTEGER NOT NULL DEFAULT 0,
    "apps" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "shellOut" TEXT NOT NULL DEFAULT '',
    "shellUntil" TIMESTAMP(3),
    "logOut" TEXT NOT NULL DEFAULT '',
    "seenAt" TIMESTAMP(3),
    CONSTRAINT "RemoteDesk_pkey" PRIMARY KEY ("screenId")
  )`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "frame" BYTEA`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "frameAt" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "width" INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "height" INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "apps" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "note" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "shellOut" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "shellUntil" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "logOut" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "seenAt" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "upgradeUrl" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "lastApk" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "keeperAt" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "keeper2At" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "mediaPausedUntil" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "wakeUntil" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "revivedAt" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "k2Beat" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "nykAt" TIMESTAMP(3)`,
  `ALTER TABLE "RemoteDesk" ADD COLUMN IF NOT EXISTS "nykBeat" TIMESTAMP(3)`,
  `CREATE TABLE IF NOT EXISTS "RemoteCommand" (
    "id" SERIAL NOT NULL,
    "screenId" INTEGER NOT NULL,
    "op" TEXT NOT NULL,
    "x" INTEGER NOT NULL DEFAULT 0,
    "y" INTEGER NOT NULL DEFAULT 0,
    "x2" INTEGER NOT NULL DEFAULT 0,
    "y2" INTEGER NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RemoteCommand_pkey" PRIMARY KEY ("id")
  )`,
  `CREATE INDEX IF NOT EXISTS "RemoteCommand_screenId_id_idx" ON "RemoteCommand"("screenId", "id")`,
  `CREATE TABLE IF NOT EXISTS "DeviceStatus" (
    "screenId" INTEGER NOT NULL,
    "version" TEXT NOT NULL DEFAULT '',
    "resolution" TEXT NOT NULL DEFAULT '',
    "ip" TEXT NOT NULL DEFAULT '',
    "freeMb" INTEGER NOT NULL DEFAULT 0,
    "bootedAt" TIMESTAMP(3),
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeviceStatus_pkey" PRIMARY KEY ("screenId")
  )`,
  `CREATE TABLE IF NOT EXISTS "ShellAudit" (
    "id" SERIAL NOT NULL,
    "screenId" INTEGER NOT NULL,
    "email" TEXT NOT NULL,
    "command" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ShellAudit_pkey" PRIMARY KEY ("id")
  )`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "floor" TEXT NOT NULL DEFAULT 'לובי'`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "promoUrl" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "promoSeconds" INTEGER NOT NULL DEFAULT 20`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "listSort" INTEGER NOT NULL DEFAULT 0`,
  `UPDATE "Screen" SET "listSort" = "id" WHERE "listSort" = 0`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "newsTicker" TEXT NOT NULL DEFAULT 'on'`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "feedMode" TEXT NOT NULL DEFAULT 'both'`,
  `ALTER TABLE "Slide" ADD COLUMN IF NOT EXISTS "startsOn" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "Slide" ADD COLUMN IF NOT EXISTS "endsOn" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "faultPhone" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "faultLink" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "faultQrUrl" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "faultPhone" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "faultLink" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "faultQrUrl" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "musicDays" TEXT NOT NULL DEFAULT '0,1,2,3,4'`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "musicFrom" TEXT NOT NULL DEFAULT '07:00'`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "musicUntil" TEXT NOT NULL DEFAULT '22:30'`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "floorPace" INTEGER NOT NULL DEFAULT 28`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "floorCaption" TEXT NOT NULL DEFAULT 'name'`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "floorPace" INTEGER NOT NULL DEFAULT 28`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "floorCaption" TEXT NOT NULL DEFAULT 'name'`,
  `ALTER TABLE "Screen" ADD COLUMN IF NOT EXISTS "serviceOn" BOOLEAN NOT NULL DEFAULT true`,
  `ALTER TABLE "ScreenGroup" ADD COLUMN IF NOT EXISTS "serviceOn" BOOLEAN NOT NULL DEFAULT true`,
  `ALTER TABLE "Floor" ALTER COLUMN "groupId" DROP NOT NULL`,
  `ALTER TABLE "Floor" ADD COLUMN IF NOT EXISTS "screenId" INTEGER`,
  `ALTER TABLE "Room" ADD COLUMN IF NOT EXISTS "logoUrl" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "Room" ADD COLUMN IF NOT EXISTS "specialty" TEXT NOT NULL DEFAULT ''`,
  `CREATE INDEX IF NOT EXISTS "Floor_screenId_idx" ON "Floor"("screenId")`,
  `DO $$ BEGIN
    ALTER TABLE "Floor"
      ADD CONSTRAINT "Floor_screenId_fkey"
      FOREIGN KEY ("screenId") REFERENCES "Screen"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$`,
  `CREATE TABLE IF NOT EXISTS "SchemaNote" ("id" TEXT PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS "GroupManager" (
    "groupId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    CONSTRAINT "GroupManager_pkey" PRIMARY KEY ("groupId", "userId")
  )`,
  `CREATE INDEX IF NOT EXISTS "GroupManager_userId_idx" ON "GroupManager"("userId")`,
  `DO $$ BEGIN
    ALTER TABLE "GroupManager"
      ADD CONSTRAINT "GroupManager_groupId_fkey"
      FOREIGN KEY ("groupId") REFERENCES "ScreenGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$`,
  `DO $$ BEGIN
    ALTER TABLE "GroupManager"
      ADD CONSTRAINT "GroupManager_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  EXCEPTION
    WHEN duplicate_object THEN NULL;
  END $$`,
  `CREATE TABLE IF NOT EXISTS "SystemFlag" (
    "id" TEXT NOT NULL,
    "value" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "SystemFlag_pkey" PRIMARY KEY ("id")
  )`,
  
  `CREATE TABLE IF NOT EXISTS "CrmClient" (
    "id" SERIAL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "city" TEXT,
    "status" TEXT,
    "workContent" TEXT,
    "notes" TEXT,
    "oneTimeCharge" DOUBLE PRECISION,
    "monthlyPay" DOUBLE PRECISION,
    "monthlyPay2" DOUBLE PRECISION,
    "internetCost" DOUBLE PRECISION,
    "clientType" TEXT,
    "infrastructure" TEXT,
    "paymentMethod" TEXT,
    "theme" TEXT,
    "installDate" TIMESTAMP(3),
    "screenCount" INTEGER,
    "paidUntil" TEXT,
    "mondayId" TEXT,
    "hotLine" TEXT,
    "ipDns" TEXT,
    "loginUser" TEXT,
    "loginPass" TEXT,
    "modemData" TEXT,
    "subscriberId" TEXT,
    "modemPass" TEXT,
    "dvrType" TEXT,
    "dvrIp" TEXT,
    "dvrPorts" TEXT,
    "dvrUser" TEXT,
    "dvrPass" TEXT,
    "addressCount" INTEGER,
    "bank" TEXT,
    "branch" TEXT,
    "account" TEXT,
    "files" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "hotLine" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "ipDns" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "loginUser" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "loginPass" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "modemData" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "subscriberId" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "modemPass" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "dvrType" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "dvrIp" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "dvrPorts" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "dvrUser" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "dvrPass" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "addressCount" INTEGER`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "bank" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "branch" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "account" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "files" TEXT`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "board" TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "sort" INTEGER NOT NULL DEFAULT 0`,
  `ALTER TABLE "CrmClient" ADD COLUMN IF NOT EXISTS "fields" JSONB`,
  `CREATE TABLE IF NOT EXISTS "CrmEmployee" (
    "id" SERIAL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT UNIQUE,
    "phone" TEXT,
    "role" TEXT NOT NULL DEFAULT 'employee',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS "CrmTask" (
    "id" SERIAL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "dueDate" TIMESTAMP(3),
    "clientId" INTEGER,
    "employeeId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM "SchemaNote" WHERE "id" = 'crm-clear-imported-v1') THEN
      DELETE FROM "CrmTask";
      DELETE FROM "CrmClient";
      DELETE FROM "CrmEmployee";
      INSERT INTO "SchemaNote" ("id") VALUES ('crm-clear-imported-v1');
    END IF;
  END $$`,
  `CREATE TABLE IF NOT EXISTS "FileLink" (
    "token" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "mime" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FileLink_pkey" PRIMARY KEY ("token")
  )`,
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM "SchemaNote" WHERE "id" = 'slide-weekdays-v1') THEN
      UPDATE "Slide" SET "weekdays" = '56' WHERE "weekdays" = '0123456' AND ("templateId" IN ('greet-shabbat', 'weekly-parasha') OR "title" LIKE '%שבת%' OR "title" LIKE '%פרש%');
      UPDATE "Slide" SET "weekdays" = '01234' WHERE "weekdays" = '0123456' AND COALESCE("templateId", '') NOT IN ('greet-shabbat', 'weekly-parasha') AND "title" NOT LIKE '%שבת%' AND "title" NOT LIKE '%פרש%';
      INSERT INTO "SchemaNote" ("id") VALUES ('slide-weekdays-v1');
    END IF;
  END $$`,
];

try {
  for (const sql of statements) await prisma.$executeRawUnsafe(sql);
  const seeded = await prisma.$queryRawUnsafe(
    `SELECT "id" FROM "SchemaNote" WHERE "id" = 'crm-seed-book1-v1'`,
  );
  if (!seeded.length) {
    const { readFileSync } = await import("node:fs");
    const rows = JSON.parse(readFileSync(new URL("../data/crm-seed.json", import.meta.url), "utf8"));
    const money = (value) => {
      const number = Number(String(value || "").replace(/,/g, ""));
      return Number.isFinite(number) ? number : null;
    };
    for (let i = 0; i < rows.length; i += 80) {
      await prisma.crmClient.createMany({
        data: rows.slice(i, i + 80).map((row) => ({
          name: String(row.name || "ללא שם").slice(0, 200),
          board: String(row.board || ""),
          city: row.fields?.["עיר"] || null,
          status: row.fields?.["סטטוס"] || null,
          notes: row.fields?.["הערות"] || null,
          monthlyPay: money(row.fields?.["תשלום חודשי"]),
          fields: row.fields || {},
        })),
      });
    }
    await prisma.$executeRawUnsafe(
      `INSERT INTO "SchemaNote" ("id") VALUES ('crm-seed-book1-v1')`,
    );
    console.log(`Imported ${rows.length} CRM rows`);
  }
  try {
    const videos = await prisma.$queryRawUnsafe(`
      SELECT * FROM (
        SELECT
          s.id AS "screenId",
          COALESCE(s.code, 0) AS code,
          COALESCE(s.street, '') AS street,
          COALESCE(s.number, '') AS number,
          COALESCE(s.city, '') AS city,
          COALESCE(g.name, '') AS "groupName",
          sl.kind,
          COALESCE(sl.title, '') AS title,
          COALESCE(sl."templateId", '') AS "templateId",
          CASE
            WHEN sl.kind = 'video' OR sl."imageUrl" ILIKE '%blob.vercel-storage.com%' THEN 'upload'
            WHEN COALESCE(sl."templateId", '') <> '' THEN 'library'
            ELSE 'youtube'
          END AS source
        FROM "Slide" sl
        JOIN "Screen" s ON s.id = sl."screenId"
        LEFT JOIN "ScreenGroup" g ON g.id = s."groupId"
        WHERE sl.active = true
          AND (sl.kind IN ('video', 'youtube') OR sl."imageUrl" ~* '\\.(mp4|webm|mov)(\\?|$)')
        UNION ALL
        SELECT
          s.id,
          COALESCE(s.code, 0),
          COALESCE(s.street, ''),
          COALESCE(s.number, ''),
          COALESCE(s.city, ''),
          COALESCE(g.name, ''),
          sl.kind,
          COALESCE(sl.title, ''),
          COALESCE(sl."templateId", ''),
          CASE
            WHEN sl.kind = 'video' OR sl."imageUrl" ILIKE '%blob.vercel-storage.com%' THEN 'upload'
            WHEN COALESCE(sl."templateId", '') <> '' THEN 'library'
            ELSE 'youtube'
          END
        FROM "Slide" sl
        JOIN "Screen" s ON s."groupId" = sl."groupId"
        JOIN "ScreenGroup" g ON g.id = sl."groupId"
        WHERE sl."screenId" IS NULL
          AND sl.active = true
          AND (sl.kind IN ('video', 'youtube') OR sl."imageUrl" ~* '\\.(mp4|webm|mov)(\\?|$)')
      ) rows
    `);
    const lines = videos.map((row) => [row.screenId, row.code, row.street, row.number, row.city, row.groupName, row.source, row.title, row.templateId].join("\t"));
    console.log("VIDEO_LIST_START");
    console.log(lines.join("\n"));
    console.log("VIDEO_LIST_END " + lines.length);
  } catch (error) {
    console.log("VIDEO_LIST_FAIL " + (error instanceof Error ? error.message : error));
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
} finally {
  await prisma.$disconnect();
}

const push = spawnSync("npx", ["prisma", "db", "push", "--skip-generate"], {
  encoding: "utf8",
  env: process.env,
});
const output = `${push.stdout || ""}\n${push.stderr || ""}`;
if (output.trim()) console.log(output);
if (push.status !== 0) {
  console.log("Schema push was skipped after the columns were added. Existing tables were not dropped.");
}
process.exit(0);
