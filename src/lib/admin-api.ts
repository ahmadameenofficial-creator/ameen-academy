import { NextResponse } from "next/server";
import { getOwner, getStaff, type Staff } from "@/lib/admin-guard";
import { can, type Permission } from "@/lib/staff-roles";

/** للـ API: بيرجّع null لو مش من الفريق أو الدور بتاعه مايسمحش */
export async function requireAdminApi(permission: Permission): Promise<{ user: Staff } | null> {
  const staff = await getStaff();
  return staff && can(staff.role, permission) ? { user: staff } : null;
}

export async function requireOwnerApi(): Promise<{ user: Staff } | null> {
  const owner = await getOwner();
  return owner && { user: owner };
}

export function unauthorized() {
  return NextResponse.json({ error: "غير مصرّح" }, { status: 401 });
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}
