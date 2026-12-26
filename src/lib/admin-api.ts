import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getOwner, getStaff, type Staff } from "@/lib/admin-guard";
import { can, type Permission } from "@/lib/staff-roles";

/** للـ API: بيرجّع null لو مش من الفريق أو الدور بتاعه مايسمحش */
export async function requireAdminApi(permission: Permission): Promise<{ user: Staff } | null> {
  const staff = await getStaff();
  return staff && can(staff.role, permission) ? { user: staff } : null;
}

/** المتصفح بيبعت Origin مع أي كتابة. لو الطلب جاي من موقع تاني بنرفضه */
async function fromOurSite() {
  const h = await headers();
  const origin = h.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (h.get("x-forwarded-host") ?? h.get("host"));
  } catch {
    return false;
  }
}

export async function requireOwnerApi(): Promise<{ user: Staff } | null> {
  if (!(await fromOurSite())) return null;
  const owner = await getOwner();
  return owner && { user: owner };
}

export function unauthorized() {
  return NextResponse.json({ error: "غير مصرّح" }, { status: 401 });
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}
