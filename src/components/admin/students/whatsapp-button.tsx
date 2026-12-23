"use client";

import { IconBrandWhatsapp } from "@tabler/icons-react";
import { waLink } from "@/lib/offline-utils";
import { cn } from "@/lib/utils";

export function WhatsAppButton({ studentId, name, phone, withLabel }: { studentId: string; name: string; phone: string; withLabel?: boolean }) {
  const record = () => {
    fetch("/api/admin/contact", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ studentId }) }).catch(() => {});
  };
  return (
    <a href={waLink(phone, `أهلاً ${name.split(" ")[0]}، معاك أكاديمية أمين.`)} target="_blank" rel="noopener noreferrer" onClick={record} aria-label={`كلم ${name} على واتساب`}
      className={cn("inline-flex min-h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-green-700 hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        withLabel ? "bg-green-50 px-4 hover:bg-green-100" : "w-11")}>
      <IconBrandWhatsapp size={20} aria-hidden /> {withLabel && "واتساب"}
    </a>
  );
}
