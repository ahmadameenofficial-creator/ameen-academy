"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { IconDots, IconExternalLink, IconX } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { ROLE_INFO, type AccessRole } from "@/lib/staff-roles";
import { isActive, mobileItems, navFor } from "./nav-items";

function NavList({ role, owner, onNavigate }: { role: AccessRole; owner: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <div className="space-y-5 lg:space-y-3">
      {navFor(role, owner).map((group) => (
        <div key={group.title ?? "home"}>
          {group.title && <p className="mb-1 px-3 text-xs font-medium text-muted-foreground">{group.title}</p>}
          <ul className="space-y-0.5">
            {group.items.map(({ href, label, icon: ItemIcon, file }) => {
              const active = isActive(pathname, href);
              const Item = file ? "a" : Link;
              return (
                <li key={href}>
                  <Item
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:min-h-[2.125rem]",
                      active ? "bg-brand-500 font-semibold text-white" : "text-foreground/80 hover:bg-brand-100/60 hover:text-foreground"
                    )}
                  >
                    <ItemIcon size={18} stroke={1.75} aria-hidden className={active ? undefined : "text-brand-600"} />
                    {label}
                  </Item>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Account({ name, role }: { name: string; role: AccessRole }) {
  return (
    <div className="flex items-center justify-between gap-2 border-t border-brand-100 pt-3">
      <div className="min-w-0 px-3">
        <p className="truncate text-sm font-semibold">{name}</p>
        <p className="text-xs text-muted-foreground">{ROLE_INFO[role].label}</p>
      </div>
      <Link href="/" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs text-muted-foreground hover:bg-brand-100/60 hover:text-foreground lg:min-h-9">
        <IconExternalLink size={15} aria-hidden /> الموقع
      </Link>
    </div>
  );
}

export function AdminSidebar({ name, role, owner }: { name: string; role: AccessRole; owner: boolean }) {
  return (
    <>
      <nav aria-label="أقسام لوحة التحكم" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"><NavList role={role} owner={owner} /></nav>
      <div className="p-3"><Account name={name} role={role} /></div>
    </>
  );
}

export function AdminBottomBar({ name, role, owner }: { name: string; role: AccessRole; owner: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = mobileItems(role);
  const elsewhere = !items.some((i) => isActive(pathname, i.href));
  const tab = "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
  return (
    <nav aria-label="التنقل السريع" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-background pb-[env(safe-area-inset-bottom)] lg:hidden">
      {items.map(({ href, label, icon: ItemIcon }) => {
        const active = isActive(pathname, href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined} className={cn(tab, active ? "font-bold text-brand-600" : "text-muted-foreground")}>
            <ItemIcon size={22} stroke={active ? 2.1 : 1.6} aria-hidden />
            {label === "أعمال الطلبة" ? "الأعمال" : label}
          </Link>
        );
      })}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className={cn(tab, elsewhere ? "font-bold text-brand-600" : "text-muted-foreground")}>
          <IconDots size={22} aria-hidden /> المزيد
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <Dialog.Content dir="rtl" aria-describedby={undefined} className="fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-3xl bg-background px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 outline-none duration-300 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom motion-reduce:animate-none">
            <div className="mb-2 flex items-center justify-between ps-3">
              <Dialog.Title className="font-bold">كل الأقسام</Dialog.Title>
              <Dialog.Close aria-label="إغلاق" className="grid size-11 place-items-center rounded-lg hover:bg-muted"><IconX size={18} /></Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3"><NavList role={role} owner={owner} onNavigate={() => setOpen(false)} /></div>
            <Account name={name} role={role} />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </nav>
  );
}
