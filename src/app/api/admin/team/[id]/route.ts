import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi, unauthorized, badRequest } from "@/lib/admin-api";
import { STAFF_ROLES, ROLE_INFO, type AccessRole } from "@/lib/staff-roles";
import { setMemberRole, TeamError } from "@/lib/team";

const schema = z.object({ role: z.enum(["ADMIN", ...STAFF_ROLES]) });
type Context = { params: Promise<{ id: string }> };

async function change(params: Context["params"], role: AccessRole | null) {
  const session = await requireAdminApi("team");
  if (!session) return unauthorized();
  try {
    const name = await setMemberRole(session.user, { id: (await params).id }, role);
    return NextResponse.json({ message: role ? `${name} دلوقتي ${ROLE_INFO[role].label}` : `${name} رجع طالب عادي` });
  } catch (error) {
    if (error instanceof TeamError) return badRequest(error.message);
    throw error;
  }
}

export async function PUT(req: Request, { params }: Context) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  return parsed.success ? change(params, parsed.data.role) : badRequest("الدور مش معروف");
}

export async function DELETE(_req: Request, { params }: Context) {
  return change(params, null);
}
