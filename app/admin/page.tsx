import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { groupWhere } from "@/lib/access";
import { isSystemAdmin, requireSession } from "@/lib/session";
import { GroupTools } from "@/components/admin/GroupTools";
import { createGroup, deleteGroup, removeGroupUser, setGroupLogo, setGroupPromo, clearGroupPromo, setGroupUser, syncGroupLogos } from "./actions";
import { AdminNav } from "@/components/admin/AdminNav";

export const dynamic = "force-dynamic";

function memberName(user: { email: string }) {
  return user.email;
}

export default async function AdminHome() {
  const session = await requireSession();
  if (!session) redirect("/admin/login");
  const owner = isSystemAdmin(session);
  if (!owner) redirect("/admin/buildings");
  const where = await groupWhere(session);
  const [listed, clients, starter] = await Promise.all([
    prisma.screenGroup.findMany({
      where,
      orderBy: { id: "asc" },
      include: {
        _count: { select: { screens: true } },
        screens: { select: { users: { where: { role: "client" }, select: { id: true } } } },
        groupLinks: {
          where: { user: { role: "client" } },
          select: { user: { select: { id: true, name: true, email: true } } },
        },
      },
    }).catch(() => null),
    prisma.user.findMany({ where: { role: "client" }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true } }),
    prisma.screen.findFirst({
      where: { OR: [{ name: "נועם בדיקה 33" }, { name: { startsWith: "נועם בדיקה 33," } }, { street: "נועם בדיקה", number: "33" }] },
      select: { logoUrl: true, group: { select: { logoUrl: true } } },
    }),
  ]);
  const groups = listed || (await prisma.screenGroup.findMany({
    where,
    orderBy: { id: "asc" },
    include: {
      _count: { select: { screens: true } },
      screens: { select: { users: { where: { role: "client" }, select: { id: true } } } },
    },
  })).map((group) => ({ ...group, groupLinks: [] as { user: { id: number; name: string; email: string } }[] }));
  const fallback = starter?.logoUrl || starter?.group?.logoUrl || "";
  if (fallback) {
    const missing = groups.filter((group) => !group.logoUrl).map((group) => group.id);
    if (missing.length) {
      await prisma.screenGroup.updateMany({ where: { id: { in: missing } }, data: { logoUrl: fallback } });
      for (const group of groups) if (!group.logoUrl) group.logoUrl = fallback;
    }
  }
  for (const group of groups) {
    const total = group.screens.length;
    const coverage = new Map<number, number>();
    for (const screen of group.screens) {
      for (const user of screen.users) coverage.set(user.id, (coverage.get(user.id) || 0) + 1);
    }
    const drop = total > 1
      ? group.groupLinks
          .filter((link) => {
            const count = coverage.get(link.user.id) || 0;
            return count > 0 && count < total;
          })
          .map((link) => link.user.id)
      : [];
    if (drop.length) {
      await prisma.groupManager.deleteMany({ where: { groupId: group.id, userId: { in: drop } } });
      const gone = new Set(drop);
      group.groupLinks.splice(0, group.groupLinks.length, ...group.groupLinks.filter((link) => !gone.has(link.user.id)));
    }
    group.groupLinks.sort((a, b) => memberName(a.user).localeCompare(memberName(b.user), "he"));
  }
  await syncGroupLogos(groups.map((group) => ({ id: group.id, logoUrl: group.logoUrl })));

  return (
    <main className="admin">
      <AdminNav />
      <h1>ניהול קבוצות מסכים</h1>
      <p>נכנסים לשם הקבוצה כדי לשנות אותו. כאן מגדירים לוגו, סרטון תדמית ומשתמש.</p>
      <div className="screens">
        {groups.map((group) => (
            <div className="group-row" key={group.id}>
              <Link className="screen-title" href={`/admin/groups/${group.id}`}>
                <b>{group.name || "קבוצה ללא שם"}</b>
                <small>{group._count.screens} מסכים{group.serviceOn === false ? " · שירות מושבת" : ""}</small>
              </Link>
              {owner ? (
                <span className="group-tools">
                  <GroupTools
                    groupId={group.id}
                    logoUrl={group.logoUrl}
                    promoUrl={group.promoUrl}
                    members={group.groupLinks.map((link) => ({ id: link.user.id, email: link.user.email }))}
                    clients={clients}
                    saveLogo={setGroupLogo}
                    savePromo={setGroupPromo}
                    clearPromo={clearGroupPromo}
                    saveUser={setGroupUser}
                    removeUser={removeGroupUser}
                  />
                  <form action={deleteGroup}>
                    <input type="hidden" name="id" value={group.id} />
                    <button className="light" type="submit">מחיקת קבוצה</button>
                  </form>
                </span>
              ) : null}
            </div>
        ))}
      </div>
      {owner ? (
        <form className="card" action={createGroup}>
          <h2>קבוצה חדשה</h2>
          <div className="row">
            <label>שם הקבוצה<input name="name" required placeholder="דיין אחזקות" /></label>
            <button type="submit">יצירה</button>
          </div>
        </form>
      ) : null}
    </main>
  );
}