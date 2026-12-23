import { requireAdmin } from "@/lib/admin-guard";
import { ago } from "@/lib/admin-format";
import { ROLE_INFO, STAFF_ROLES } from "@/lib/staff-roles";
import { listTeam } from "@/lib/team";
import { PageHeader } from "@/components/admin/page-header";
import { AddMember, MemberRow } from "@/components/admin/team-manager";

export const dynamic = "force-dynamic";
export const metadata = { title: "الفريق" };

export default async function AdminTeamPage() {
  const me = await requireAdmin("team");
  const team = await listTeam();
  const iAmOwner = team.some((m) => m.isOwner && m.id === me.id);
  return (
    <div className="space-y-10">
      <PageHeader title="الفريق" sub="كل واحد بيشوف شغله بس. التغيير بيشتغل في ساعتها." />
      <AddMember iAmOwner={iAmOwner} />
      <ul aria-label="أعضاء الفريق" className="divide-y divide-border border-y border-border">
        {team.map((m) => <MemberRow key={m.id} iAmOwner={iAmOwner} member={{ id: m.id, name: m.name, email: m.email, role: m.role, isOwner: m.isOwner, isMe: m.id === me.id, lastSeen: m.lastLoginAt ? ago(m.lastLoginAt) : "مدخلش" }} />)}
      </ul>
      <section aria-labelledby="roles-title">
        <h2 id="roles-title" className="mb-2 text-lg font-bold">مين يشوف إيه</h2>
        <dl className="divide-y divide-border border-y border-border text-sm">
          {(["ADMIN", ...STAFF_ROLES] as const).map((r) => <div key={r} className="gap-4 py-3 sm:grid sm:grid-cols-[9rem_1fr]"><dt className="font-semibold">{ROLE_INFO[r].label}</dt><dd className="text-muted-foreground">{ROLE_INFO[r].does}</dd></div>)}
        </dl>
      </section>
    </div>
  );
}
