"use client";

import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { IconMessageCircle, IconX } from "@tabler/icons-react";
import { ShareWork } from "@/components/brief/share-work";
import { WorkComments } from "@/components/brief/work-comments";

/** تعليق ومشاركة من المعرض من غير ما تسيب الصفحة: من تحت على الموبايل، ونافذة على الكمبيوتر */
export function WorkCardActions({ workId, title, comments, onClose }: { workId: string; title: string; comments: number; onClose?: () => void }) {
  const [count, setCount] = useState(comments);
  return (
    <div className="flex items-center justify-between border-t border-border px-2 py-1">
      <DialogPrimitive.Root onOpenChange={(open) => { if (!open) onClose?.(); }}>
        <DialogPrimitive.Trigger className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold hover:bg-muted">
          <IconMessageCircle size={18} aria-hidden />
          {count ? `${count} تعليق` : "علّق"}
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0" />
          <DialogPrimitive.Content
            dir="rtl"
            aria-describedby={undefined}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto flex h-[82dvh] max-w-lg flex-col rounded-t-3xl bg-background p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl outline-none duration-300 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom sm:bottom-6 sm:h-[70dvh] sm:rounded-3xl"
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <DialogPrimitive.Title className="line-clamp-1 font-bold">{title}</DialogPrimitive.Title>
              <DialogPrimitive.Close aria-label="إغلاق" className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-muted"><IconX size={18} /></DialogPrimitive.Close>
            </div>
            <WorkComments workId={workId} onCount={setCount} />
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <ShareWork workId={workId} title={title} />
    </div>
  );
}
