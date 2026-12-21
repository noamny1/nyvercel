import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, unlinkSync } from "node:fs";

const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");
const { put, del } = require("@vercel/blob");

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url || !process.env.BLOB_READ_WRITE_TOKEN) {
  console.log("SHRINK_SKIP no database or blob token");
  process.exit(0);
}
process.env.DATABASE_URL = url;
const prisma = new PrismaClient();

function ffmpegBin() {
  if (existsSync("/usr/bin/ffmpeg")) return "/usr/bin/ffmpeg";
  const dest = "/tmp/ffmpeg-lite";
  if (existsSync(dest)) return dest;
  const packed = spawnSync("curl", ["-fL", "--retry", "3", "-o", "/tmp/ffmpeg-lite.gz", "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-linux-x64.gz"], { stdio: "inherit", timeout: 180000 });
  if (packed.status !== 0) throw new Error("ffmpeg download failed");
  const open = spawnSync("sh", ["-c", "gzip -dc /tmp/ffmpeg-lite.gz > /tmp/ffmpeg-lite && chmod +x /tmp/ffmpeg-lite"], { stdio: "inherit" });
  if (open.status !== 0 || !existsSync(dest)) throw new Error("ffmpeg unpack failed");
  return dest;
}

function shrink(bin, source, target) {
  const run = spawnSync(bin, [
    "-y", "-i", source,
    "-an",
    "-vf", "scale='min(960,iw)':-2",
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "32",
    "-maxrate", "700k",
    "-bufsize", "1400k",
    "-movflags", "+faststart",
    "-pix_fmt", "yuv420p",
    target,
  ], { stdio: "inherit", timeout: 180000 });
  return run.status === 0 && existsSync(target);
}

try {
  const rows = await prisma.$queryRawUnsafe(`
    SELECT url FROM (
      SELECT "promoUrl" AS url FROM "ScreenGroup" WHERE COALESCE("promoUrl", '') <> ''
      UNION
      SELECT "imageUrl" AS url FROM "Slide" WHERE "templateId" = 'group-promo' AND COALESCE("imageUrl", '') <> ''
    ) sources
    WHERE url ~* '\\.mp4(\\?|$)' AND url NOT ILIKE '%/promo-lite-%'
  `);
  if (!rows.length) {
    console.log("SHRINK_NONE");
  } else {
    const bin = ffmpegBin();
    let done = 0;
    for (const row of rows) {
      const old = String(row.url || "");
      if (!old) continue;
      const source = `/tmp/promo-in-${done}.mp4`;
      const target = `/tmp/promo-out-${done}.mp4`;
      const fetched = spawnSync("curl", ["-fL", "--retry", "2", "-o", source, old], { stdio: "inherit", timeout: 180000 });
      if (fetched.status !== 0 || !existsSync(source)) {
        console.log("SHRINK_FETCH_FAIL");
        continue;
      }
      const before = statSync(source).size;
      if (before < 1_800_000) {
        console.log(`SHRINK_ALREADY ${Math.round(before / 1024)}KB`);
        unlinkSync(source);
        continue;
      }
      if (!shrink(bin, source, target)) {
        console.log("SHRINK_ENCODE_FAIL");
        continue;
      }
      const after = statSync(target).size;
      if (after >= before * 0.85) {
        console.log(`SHRINK_KEEP ${Math.round(before / 1024)}KB`);
        unlinkSync(source);
        unlinkSync(target);
        continue;
      }
      const blob = await put(`promos/promo-lite-${Date.now()}-${done}.mp4`, readFileSync(target), {
        access: "public",
        contentType: "video/mp4",
        cacheControlMaxAge: 60 * 60 * 24 * 365,
      });
      await prisma.$executeRawUnsafe(`UPDATE "Slide" SET "imageUrl" = $1 WHERE "imageUrl" = $2`, blob.url, old);
      await prisma.$executeRawUnsafe(`UPDATE "ScreenGroup" SET "promoUrl" = $1 WHERE "promoUrl" = $2`, blob.url, old);
      await prisma.$executeRawUnsafe(
        `UPDATE "Screen" SET revision = revision + 1 WHERE id IN (SELECT "screenId" FROM "Slide" WHERE "imageUrl" = $1 AND "screenId" IS NOT NULL)`,
        blob.url,
      );
      await del(old).catch(() => undefined);
      console.log(`SHRINK_OK ${Math.round(before / 1024)}KB -> ${Math.round(after / 1024)}KB`);
      unlinkSync(source);
      unlinkSync(target);
      done += 1;
    }
  }
} catch (error) {
  console.log("SHRINK_FAIL " + (error instanceof Error ? error.message : error));
} finally {
  await prisma.$disconnect();
}
