import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi, unauthorized, badRequest } from "@/lib/admin-api";
import { STAFF_ROLES, ROLE_INFO } from "@/lib/staff-roles";
import { listTeam, setMemberRole, TeamError } from "@/lib/team";

const schema = z.object({
  email: z.string().trim().toLowerCase().email("اكتب إيميل صحيح"),
  role: z.enum(["ADMIN", ...STAFF_ROLES]),
});

export async function GET() {
  if (!(await requireAdminApi("team"))) return unauthorized();
  return NextResponse.json({ team: await listTeam() });
}

export async function POST(req: Request) {
  const session = await requireAdminApi("team");
  if (!session) return unauthorized();
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.errors[0].message);
  try {
    const name = await setMemberRole(session.user, { email: parsed.data.email }, parsed.data.role);
    return NextResponse.json({ message: `${name} دلوقتي ${ROLE_INFO[parsed.data.role].label}` });
  } catch (error) {
    if (error instanceof TeamError) return badRequest(error.message);
    throw error;
  }
}
