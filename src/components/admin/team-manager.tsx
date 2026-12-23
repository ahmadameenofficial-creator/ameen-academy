"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconLoader2, IconUserPlus } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { API, ApiError, apiDelete, apiPost, apiPut } from "@/lib/api";
import { ROLE_INFO, STAFF_ROLES, type AccessRole } from "@/lib/staff-roles";
import { getInitials } from "@/lib/utils";

export interface TeamRow {
  id: string;
  name: string;
  email: string;
  role: AccessRole;
  isOwner: boolean;
  isMe: boolean;
  lastSeen: string;
}

const field = "h-11 rounded-lg border border-input bg-background px-3 text-base text-foreground focus-visible:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-60 md:text-sm";
const message = (e: unknown) => (e instanceof ApiError ? e.message : "التغيير متحفظش. جرّب تاني.");

export function AddMember({ iAmOwner }: { iAmOwner: boolean }) {
  const router = useRouter();
  const { success } = useToast();
  const [role, setRole] = useState<AccessRole>("TEACHER");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (role === "ADMIN" && !confirm("الأدمن الكامل بيشوف الفلوس ويقدر يمسح طلاب ويبعت إيميل للكل. تكمّل؟")) return;
    setBusy(true);
    setError("");
    try {
      success((await apiPost<{ message: string }>(API.admin.team.add, { email, role })).message);
      setEmail("");
      router.refresh();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="flex-1 space-y-1.5 text-sm font-medium"><span className="block">إيميله على الموقع</span>
          <input type="email" name="email" autoComplete="off" spellCheck={false} dir="ltr" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} aria-describedby="member-help" className={`${field} w-full`} />
        </label>
        <label className="space-y-1.5 text-sm font-medium"><span className="block">دوره</span>
          <select value={role} onChange={(e) => setRole(e.target.value as AccessRole)} className={`${field} w-full sm:w-44`}>
            {[...STAFF_ROLES, ...(iAmOwner ? (["ADMIN"] as const) : [])].map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
          </select>
        </label>
        <Button type="submit" disabled={busy}>{busy ? <IconLoader2 size={17} className="animate-spin" /> : <IconUserPlus size={17} />}ضيفه للفريق</Button>
      </div>
      <p id="member-help" role={error ? "alert" : undefined} className={`text-sm ${error ? "text-red-700" : "text-muted-foreground"}`}>{error || `${ROLE_INFO[role].label}: ${ROLE_INFO[role].does}.`}</p>
    </form>
  );
}

export function MemberRow({ member, iAmOwner }: { member: TeamRow; iAmOwner: boolean }) {
  const router = useRouter();
  const { success, error } = useToast();
  const [busy, setBusy] = useState(false);
  const locked = member.isOwner || member.isMe || (member.role === "ADMIN" && !iAmOwner);

  async function change(role: AccessRole | null) {
    const question = role ? `تخلي ${member.name} ${ROLE_INFO[role].label}؟\n\n${ROLE_INFO[role].does}.` : `تشيل ${member.name} من الفريق؟ حسابه هيرجع طالب عادي.`;
    if (!confirm(question)) return;
    setBusy(true);
    try {
      const res = role ? await apiPut<{ message: string }>(API.admin.team.update(member.id), { role }) : await apiDelete<{ message: string }>(API.admin.team.remove(member.id));
      success(res.message);
      router.refresh();
    } catch (e) {
      error(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">{getInitials(member.name)}</span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="truncate font-semibold"><bdi>{member.name}</bdi>{member.isMe && <span className="ms-2 text-xs font-normal text-muted-foreground">إنت</span>}</p>
        <p className="truncate text-xs text-muted-foreground"><bdi>{member.email}</bdi></p>
        <p className="text-xs text-muted-foreground">آخر دخول: {member.lastSeen}</p>
      </div>
      {locked ? (
        <p className="text-sm font-medium">{member.isOwner ? "صاحب الأكاديمية" : ROLE_INFO[member.role].label}</p>
      ) : (
        <div className="flex items-center gap-1">
          <select aria-label={`دور ${member.name}`} value={member.role} disabled={busy} onChange={(e) => change(e.target.value as AccessRole)} className={`${field} w-40`}>
            {[...STAFF_ROLES, ...(iAmOwner ? (["ADMIN"] as const) : [])].map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
          </select>
          <Button variant="ghost" className="px-3 text-red-700 hover:bg-red-50" disabled={busy} onClick={() => change(null)}>شيله</Button>
        </div>
      )}
    </li>
  );
}
