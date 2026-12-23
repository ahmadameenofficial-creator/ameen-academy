import Link from "next/link";
import { IconChevronRight } from "@tabler/icons-react";

/** عنوان موحّد لكل صفحات لوحة التحكم */
export function PageHeader({ title, sub, back, children }: { title: React.ReactNode; sub?: React.ReactNode; back?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        {back && (
          <Link href={back.href} className="-ms-1 mb-1 inline-flex min-h-8 items-center gap-0.5 text-sm text-muted-foreground hover:text-foreground">
            <IconChevronRight size={16} aria-hidden /> {back.label}
          </Link>
        )}
        <h1 className="text-balance break-words text-2xl font-bold leading-snug text-foreground md:text-[1.75rem]">{title}</h1>
        {sub && <p className="mt-1 max-w-prose text-sm text-muted-foreground">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="border-y border-border py-14 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}
