"use client";

import { useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import {
  IconBrandFacebook, IconBrandLinkedin, IconBrandWhatsapp, IconBrandX, IconCheck, IconDots, IconLink, IconShare2,
} from "@tabler/icons-react";
import { cn } from "@/lib/utils";

const itemClass =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-muted";

export function ShareWork({ workId, title, className }: { workId: string; title: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const url = `https://ameen.academy/brief/submissions/${workId}`;
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const networks = [
    { label: "واتساب", href: `https://wa.me/?text=${t}%0A${u}`, Icon: IconBrandWhatsapp },
    { label: "فيسبوك", href: `https://www.facebook.com/sharer/sharer.php?u=${u}`, Icon: IconBrandFacebook },
    { label: "لينكدإن", href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`, Icon: IconBrandLinkedin },
    { label: "إكس", href: `https://twitter.com/intent/tweet?text=${t}&url=${u}`, Icon: IconBrandX },
  ];

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("انسخ اللينك", url);
    }
  }

  return (
    <DropdownMenu.Root modal={false} dir="rtl">
      <DropdownMenu.Trigger className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold hover:bg-muted", className)}>
        {copied ? <IconCheck size={18} aria-hidden /> : <IconShare2 size={18} aria-hidden />}
        {copied ? "اتنسخ" : "شارك"}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={12}
          className="z-50 min-w-48 rounded-xl border border-border bg-background p-1.5 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95">
          {networks.map(({ label, href, Icon }) => (
            <DropdownMenu.Item key={label} asChild className={itemClass}>
              <a href={href} target="_blank" rel="noopener noreferrer"><Icon size={18} aria-hidden />{label}</a>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Item className={itemClass} onSelect={copy}><IconLink size={18} aria-hidden />نسخ اللينك</DropdownMenu.Item>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <DropdownMenu.Item className={itemClass} onSelect={() => { navigator.share({ title, url }).catch(() => {}); }}>
              <IconDots size={18} aria-hidden />تطبيقات تانية
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
