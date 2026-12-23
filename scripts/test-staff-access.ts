// npx tsx scripts/test-staff-access.ts
import assert from "node:assert/strict";
import { can, resolveAccess, PERMISSIONS, STAFF_ROLES } from "../src/lib/staff-roles";
import { studentPhase } from "../src/lib/student-phase";
import { ago, plural } from "../src/lib/admin-format";

assert.equal(resolveAccess("STUDENT", "MANAGER"), null, "طالب مايدخلش حتى لو له صف قديم");
assert.equal(resolveAccess("ADMIN", undefined), "ADMIN");
assert.equal(resolveAccess("INSTRUCTOR", undefined), "TEACHER", "من غير صف = أقل صلاحية");
assert.equal(resolveAccess("INSTRUCTOR", "ADMIN"), "TEACHER", "الجدول ميقدرش يدّي أدمن كامل");
for (const p of PERMISSIONS) assert.ok(can("ADMIN", p));
for (const r of STAFF_ROLES) for (const p of ["team", "delete", "activity"] as const) assert.equal(can(r, p), false, `${r} ${p}`);
for (const r of ["MANAGER", "CONTENT", "SUPPORT", "TEACHER"] as const) assert.equal(can(r, "payments"), false, `${r} مايشوفش الفلوس`);
assert.equal(can("TEACHER", "contacts"), false);

const now = Date.now(), d = (n: number) => new Date(now - n * 86_400_000);
const s = { enrolled: true, completed: false, completedLessons: 0, totalLessons: 33, lastActivity: null as Date | null };
assert.equal(studentPhase({ ...s, enrolled: false }, now), "no-course");
assert.equal(studentPhase(s, now), "not-started");
assert.equal(studentPhase({ ...s, lastActivity: d(6) }, now), "active");
assert.equal(studentPhase({ ...s, lastActivity: d(8) }, now), "stalled");
assert.equal(studentPhase({ ...s, completedLessons: 33, lastActivity: d(90) }, now), "done");

const lesson: [string, string, string] = ["درس", "درسين", "دروس"];
assert.deepEqual([1, 2, 3, 11, 103].map((n) => plural(n, lesson)), ["درس واحد", "درسين", "3 دروس", "11 درس", "103 دروس"]);
assert.equal(ago(d(1), now), "من يوم");
assert.equal(ago(new Date(now - 3_600_000), now), "من ساعة");
console.log("ok");
