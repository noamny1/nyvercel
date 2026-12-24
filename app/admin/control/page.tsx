import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/AdminNav";
import { prisma } from "@/lib/prisma";
import { screenWhere } from "@/lib/access";
import { isSystemAdmin, requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

const ONLINE_MS = 18 * 60 * 1000;

function stateOf(screen: { active: boolean; serviceOn: boolean; group: { serviceOn: boolean } | null; heartbeat: { at: Date } | null }, now: number) {
  if (!screen.active || !screen.serviceOn || screen.group?.serviceOn === false) return "inactive";
  if (screen.heartbeat && now - screen.heartbeat.at.getTime() <= ONLINE_MS) return "online";
  return "offline";
}

export default async function ControlPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const session = await requireSession();
  if (!session) redirect("/admin/login");
  if (!isSystemAdmin(session)) redirect("/admin/buildings");
  const { status, q } = await searchParams;
  const filter = status || "all";
  const query = (q || "").trim();
  const now = Date.now();
  const where = await screenWhere(session);
  const cutoff = new Date(now - ONLINE_MS);
  const suspended = {
    OR: [
      { active: false },
      { serviceOn: false },
      { group: { is: { serviceOn: false } } },
    ],
  };
  const serving = {
    active: true,
    serviceOn: true,
    NOT: { group: { is: { serviceOn: false } } },
  };
  const statusWhere =
    filter === "online"
      ? { ...serving, heartbeat: { is: { at: { gte: cutoff } } } }
      : filter === "inactive"
        ? suspended
        : filter === "offline"
          ? {
              ...serving,
              OR: [{ heartbeat: { is: null } }, { heartbeat: { is: { at: { lt: cutoff } } } }],
            }
          : {};
  const [total, inactive, online, screens] = await Promise.all([
    prisma.screen.count({ where }),
    prisma.screen.count({ where: { AND: [where, suspended] } }),
    prisma.screen.count({ where: { AND: [where, serving, { heartbeat: { is: { at: { gte: cutoff } } } }] } }),
    prisma.screen.findMany({
      where: { AND: [where, statusWhere] },
      orderBy: { id: "desc" },
      include: { heartbeat: true, deviceStatus: true, remoteDesk: { select: { keeperAt: true, keeper2At: true, k2Beat: true, nykAt: true, nykBeat: true } }, group: { include: { building: true } } },
    }),
  ]);
  const rows = screens.map((screen) => ({ screen, state: stateOf(screen, now) }));
  const counts = { total, inactive, online, offline: Math.max(0, total - inactive - online) };
  const needle = query.toLowerCase();
  const visible = needle
    ? rows.filter(({ screen }) => {
        const hay = [
          screen.name,
          screen.street,
          screen.number,
          screen.city,
          screen.floor,
          screen.code ? String(screen.code) : "",
          String(screen.id),
          screen.group?.name,
          screen.group?.street,
          screen.group?.number,
          screen.group?.city,
          screen.group?.building?.name,
        ].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(needle);
      })
    : rows;
  const link = (next: string) => {
    const params = new URLSearchParams();
    if (next !== "all") params.set("status", next);
    if (query) params.set("q", query);
    const value = params.toString();
    return value ? `/admin/control?${value}` : "/admin/control";
  };

  return (
    <main className="admin">
      <AdminNav />
      <h1>לוח בקרה</h1>
      <form className="card search-jump" action="/admin/control">
        {filter !== "all" ? <input type="hidden" name="status" value={filter} /> : null}
        <label>
          חיפוש מסך
          <input name="q" defaultValue={query} placeholder="כתובת, עיר, קומה או מספר מסך" autoFocus />
        </label>
        <button type="submit">חיפוש</button>
      </form>
      <p>מסך תקין אם שלח אות ב-18 הדקות האחרונות. התימה שולחת אות כל 5 דקות, אז אות אחד שנכשל לא מסמן תקלה. כבוי הוא כתובת או קבוצה שהשירות שלה הושבת.</p>
      <div className="stats">
        <Link className={filter === "all" ? "stat on" : "stat"} href={link("all")}><span>סה״כ</span><b>{counts.total}</b></Link>
        <Link className={filter === "online" ? "stat on" : "stat"} href={link("online")}><span>תקין</span><b>{counts.online}</b></Link>
        <Link className={filter === "offline" ? "stat on" : "stat"} href={link("offline")}><span>לא תקין</span><b>{counts.offline}</b></Link>
        <Link className={filter === "inactive" ? "stat on" : "stat"} href={link("inactive")}><span>כבוי</span><b>{counts.inactive}</b></Link>
      </div>
      <div className="screens">
        {visible.length === 0 ? <p>אין מסך שמתאים לחיפוש.</p> : null}
        {visible.map(({ screen, state }) => {
          const nykStamp = Math.max(screen.remoteDesk?.nykAt?.getTime() || 0, screen.remoteDesk?.nykBeat?.getTime() || 0);
          const keeper2Stamp = Math.max(screen.remoteDesk?.keeper2At?.getTime() || 0, screen.remoteDesk?.k2Beat?.getTime() || 0);
          const nyk = nykStamp > 0 && (now - nykStamp < 16 * 60 * 1000 || (state === "online" && nykStamp >= keeper2Stamp));
          const keeper2 = !nyk && (!!screen.remoteDesk?.keeper2At && now - screen.remoteDesk.keeper2At.getTime() < 75000
            || !!screen.remoteDesk?.k2Beat && now - screen.remoteDesk.k2Beat.getTime() < 16 * 60 * 1000);
          const fresh = !!screen.heartbeat?.musicAt && now - screen.heartbeat.musicAt.getTime() <= 8 * 60 * 1000;
          const musicState = screen.heartbeat?.musicState || "";
          const musicTone = musicState === "off" ? "off" : musicState === "stuck" || (musicState === "play" && !fresh) ? "stuck" : fresh || musicState === "play" ? "on" : "stuck";
          const musicLabel = musicTone === "on" ? "מוזיקה" : musicTone === "off" ? "שקט לפי שעות" : "מוזיקה תקועה";
          const musicColor = musicTone === "on" ? "#1faa4a" : musicTone === "off" ? "#8d8d8d" : "#e0922a";
          return (
          <div key={screen.id} className={state}>
            <span>
              <span className={`status ${state === "online" ? "online" : "offline"}`} title={state === "online" ? "תקין" : state === "offline" ? "לא תקין" : "כבוי"} aria-label={state === "online" ? "תקין" : state === "offline" ? "לא תקין" : "כבוי"}><i /></span>
              {" "}{state === "online" ? "תקין" : state === "offline" ? "לא תקין" : "כבוי"} · <Link href={`/admin/screens/${screen.id}`}>{screen.name} · {screen.floor || "לובי"}</Link>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <i
                className="dot"
                title={musicLabel}
                style={{
                  width: 14,
                  height: 14,
                  margin: 0,
                  background: musicColor,
                  boxShadow: `0 0 8px ${musicColor}`,
                }}
              />
              {musicLabel}
              {" · "}
              <i
                className="dot"
                style={{
                  width: 14,
                  height: 14,
                  margin: 0,
                  background: screen.remoteDesk?.keeperAt && now - screen.remoteDesk.keeperAt.getTime() < 75000 ? "#1faa4a" : "#d12626",
                  boxShadow: `0 0 8px ${screen.remoteDesk?.keeperAt && now - screen.remoteDesk.keeperAt.getTime() < 75000 ? "#1faa4a" : "#d12626"}`,
                }}
              />
              {screen.remoteDesk?.keeperAt && now - screen.remoteDesk.keeperAt.getTime() < 75000 ? "גישה פעילה" : "אין גישה"}
              {" · "}
              <i
                className="dot"
                style={{
                  width: 14,
                  height: 14,
                  margin: 0,
                  background: keeper2 ? "#1faa4a" : "#d12626",
                  boxShadow: `0 0 8px ${keeper2 ? "#1faa4a" : "#d12626"}`,
                }}
              />
              {keeper2 ? "NYKEEPER2" : "בלי NYKEEPER2"}
              {" · "}
              <i
                className="dot"
                style={{
                  width: 14,
                  height: 14,
                  margin: 0,
                  background: nyk ? "#1faa4a" : "#d12626",
                  boxShadow: `0 0 8px ${nyk ? "#1faa4a" : "#d12626"}`,
                }}
              />
              {nyk ? "NYK" : "בלי NYK"}
            </span>
            <span>
              {screen.group?.building?.name || screen.group?.name || "בלי קבוצה"}
              {" · "}
              {screen.heartbeat ? screen.heartbeat.at.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" }) : "אין אות"}
              {" · "}
              <a href={`/s/${screen.code || screen.id}`} target="_blank">/s/{screen.code || screen.id}</a>
            </span>
            {screen.deviceStatus ? (
              <span>
                {`${screen.deviceStatus.version || "—"} · ${screen.deviceStatus.resolution || "—"} · ${screen.deviceStatus.ip || "—"} · ${screen.deviceStatus.freeMb}MB פנוי · עלה ${screen.deviceStatus.bootedAt ? screen.deviceStatus.bootedAt.toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" }) : "—"}`}
              </span>
            ) : null}
          </div>
          );
        })}
      </div>
    </main>
  );
}
