import { prisma } from "@/lib/prisma";
import { auditLog } from "@/lib/audit";
import { getOwnerId, isMissingTable, type Staff } from "@/lib/admin-guard";
import { resolveAccess, ROLE_INFO, type AccessRole } from "@/lib/staff-roles";

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: AccessRole;
  isOwner: boolean;
  lastLoginAt: Date | null;
}

async function staffRoles(userIds: string[]): Promise<Map<string, string>> {
  try {
    const rows = await prisma.staffAccess.findMany({ where: { userId: { in: userIds } } });
    return new Map(rows.map((r) => [r.userId, r.role]));
  } catch (error) {
    if (isMissingTable(error)) return new Map();
    throw error;
  }
}

export async function listTeam(): Promise<TeamMember[]> {
  const [users, ownerId] = await Promise.all([
    prisma.user.findMany({
      where: { role: { in: ["ADMIN", "INSTRUCTOR"] } },
      select: { id: true, name: true, email: true, image: true, role: true, lastLoginAt: true },
      orderBy: { createdAt: "asc" },
    }),
    getOwnerId(),
  ]);
  const roles = await staffRoles(users.filter((u) => u.role === "INSTRUCTOR").map((u) => u.id));
  return users
    .map((u) => ({ ...u, name: u.name || u.email, role: resolveAccess(u.role, roles.get(u.id))!, isOwner: u.id === ownerId }))
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || Number(b.role === "ADMIN") - Number(a.role === "ADMIN"));
}

export class TeamError extends Error {}

/** role = null معناها يرجع طالب عادي */
export async function setMemberRole(actor: Staff, target: { id: string } | { email: string }, role: AccessRole | null) {
  const user = await prisma.user.findUnique({ where: target, select: { id: true, name: true, email: true, role: true, isBanned: true } });
  if (!user) throw new TeamError("مفيش حساب بالإيميل ده. لازم يسجّل على الموقع الأول.");
  const ownerId = await getOwnerId();
  if (user.id === actor.id) throw new TeamError("مينفعش تغيّر صلاحيتك إنت.");
  if (user.id === ownerId) throw new TeamError("ده صاحب الأكاديمية، وصلاحيته ثابتة.");
  if (user.isBanned && role) throw new TeamError("الحساب ده محظور. فك الحظر الأول.");
  if ((role === "ADMIN" || user.role === "ADMIN") && actor.id !== ownerId) {
    throw new TeamError("صاحب الأكاديمية بس اللي يقدر يضيف أو يشيل أدمن كامل.");
  }

  if (role && role !== "ADMIN") {
    try {
      await prisma.$transaction([
        prisma.staffAccess.upsert({ where: { userId: user.id }, create: { userId: user.id, role }, update: { role } }),
        prisma.user.update({ where: { id: user.id }, data: { role: "INSTRUCTOR" } }),
      ]);
    } catch (error) {
      if (isMissingTable(error)) throw new TeamError("جدول الصلاحيات لسه متعملش في قاعدة البيانات.");
      throw error;
    }
  } else {
    await prisma.user.update({ where: { id: user.id }, data: { role: role ?? "STUDENT" } });
    await prisma.staffAccess.deleteMany({ where: { userId: user.id } }).catch((error) => {
      if (!isMissingTable(error)) throw error;
    });
  }

  const name = user.name || user.email;
  auditLog({
    userId: actor.id,
    action: role ? "team.role" : "team.remove",
    target: user.id,
    details: role ? `${name}: ${ROLE_INFO[role].label}` : name,
  });
  return name;
}
