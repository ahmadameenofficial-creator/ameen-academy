import { cache } from "react";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { can, resolveAccess, type AccessRole, type Permission } from "@/lib/staff-roles";

export interface Staff {
  id: string;
  name: string;
  email: string;
  role: AccessRole;
}

/** لحد ما جدول StaffAccess يتعمل في قاعدة البيانات، المدرس بياخد أقل صلاحية */
export function isMissingTable(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === "P2021";
}

/** الصلاحية بتتقري من قاعدة البيانات كل طلب، فاللي يتشال من الفريق بيقف في ساعتها */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const session = await auth();
  if (!session?.user?.id) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, isBanned: true },
  });
  if (!user || user.isBanned || user.role === "STUDENT") return null;
  const access =
    user.role === "INSTRUCTOR"
      ? await prisma.staffAccess.findUnique({ where: { userId: user.id } }).catch((error) => {
          if (isMissingTable(error)) return null;
          throw error;
        })
      : null;
  const role = resolveAccess(user.role, access?.role);
  return role && { id: user.id, name: user.name || user.email, email: user.email, role };
});

/** أول أدمن اتسجل هو صاحب الأكاديمية، ومحدش يقدر يغيّر صلاحيته */
export const getOwnerId = cache(async (): Promise<string | null> => {
  const owner = await prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return owner?.id ?? null;
});

/** صاحب الأكاديمية بس، مش أي أدمن */
export async function getOwner(): Promise<Staff | null> {
  const staff = await getStaff();
  return staff && staff.id === (await getOwnerId()) ? staff : null;
}

/** للصفحات: من غير permission بيكفي إنه يكون من الفريق */
export async function requireAdmin(permission: Permission | null): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/");
  if (permission && !can(staff.role, permission)) redirect("/admin");
  return staff;
}
