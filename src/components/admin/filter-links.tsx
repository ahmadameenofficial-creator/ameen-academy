import Link from "next/link";
import { num } from "@/lib/admin-format";
import { cn } from "@/lib/utils";

/** فلاتر متسجلة في اللينك نفسه، عشان الرجوع والمشاركة يشتغلوا */
export function FilterLinks({ label, items }: { label: string; items: { href: string; label: string; count?: number; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="-mx-4 flex gap-1 overflow-x-auto border-b border-border px-4 md:mx-0 md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {items.map((i) => (
        <Link key={i.href} href={i.href} scroll={false} aria-current={i.active ? "page" : undefined}
          className={cn("-mb-px inline-flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            i.active ? "border-brand-500 font-semibold text-brand-700" : "border-transparent text-muted-foreground hover:text-foreground")}>
          {i.label}
          {i.count !== undefined && <span className="text-xs tabular-nums text-muted-foreground">{num(i.count)}</span>}
        </Link>
      ))}
    </nav>
  );
}
