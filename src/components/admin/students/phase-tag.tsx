import { PHASE_LABEL, type Phase } from "@/lib/student-phase";
import { num } from "@/lib/admin-format";

const DOT: Record<Phase, string> = {
  "no-course": "border border-muted-foreground/60",
  "not-started": "bg-muted-foreground/50",
  active: "bg-brand-500",
  stalled: "bg-amber-500",
  done: "bg-green-600",
};

export function PhaseTag({ phase, done, total }: { phase: Phase; done?: number; total?: number }) {
  const showCount = (phase === "active" || phase === "stalled") && !!total;
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-sm">
      <span aria-hidden className={`size-2 rounded-full ${DOT[phase]}`} />
      {PHASE_LABEL[phase]}
      {showCount && <span className="text-xs tabular-nums text-muted-foreground">{num(done ?? 0)} من {num(total)}</span>}
    </span>
  );
}
