// مرحلة الطالب في الكورس المجاني. كود بحت من غير قاعدة بيانات عشان يتختبر لوحده.
export const PHASES = ["no-course", "not-started", "active", "stalled", "done"] as const;
export type Phase = (typeof PHASES)[number];

export const PHASE_LABEL: Record<Phase, string> = {
  "no-course": "سجّل بس",
  "not-started": "لسه مبدأش",
  active: "ماشي",
  stalled: "واقف",
  done: "خلّص",
};

const WEEK = 7 * 86_400_000;

export function studentPhase(
  s: { enrolled: boolean; completed: boolean; completedLessons: number; totalLessons: number; lastActivity: Date | null },
  now = Date.now()
): Phase {
  if (!s.enrolled) return "no-course";
  if (s.completed || (s.totalLessons > 0 && s.completedLessons >= s.totalLessons)) return "done";
  if (!s.lastActivity) return "not-started";
  return now - s.lastActivity.getTime() > WEEK ? "stalled" : "active";
}
