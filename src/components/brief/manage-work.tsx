"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { IconDots, IconLoader2, IconPencil, IconPhoto, IconTrash } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

export interface ManagedWork {
  id: string;
  imageUrl: string;
  note: string | null;
}

const MAX_IMAGE = 4 * 1024 * 1024; // نفس حد api/upload
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

async function call(url: string, init: RequestInit) {
  const res = await fetch(url, init).catch(() => null);
  if (!res) throw new Error("النت فصل. جرّب تاني.");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "العملية متمّتش. جرّب تاني.");
  return data;
}

/**
 * تعديل ومسح عمل، لصاحبه أو للأدمن.
 * على الكروت: زرار صغير فوق الصورة. في صفحة العمل (buttons): زرارين ظاهرين بأساميهم.
 */
export function ManageWork({ work, buttons, afterDelete }: { work: ManagedWork; buttons?: boolean; afterDelete?: string }) {
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const item = "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-muted";
  return (
    <>
      {buttons ? (
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setOpen("edit")}><IconPencil size={18} aria-hidden />تعديل</Button>
          <Button variant="ghost" className="text-red-700 hover:text-red-700 dark:text-red-400" onClick={() => setOpen("delete")}><IconTrash size={18} aria-hidden />مسح</Button>
        </div>
      ) : (
        <Menu.Root dir="rtl">
          <Menu.Trigger aria-label="تعديل أو مسح العمل" className="absolute left-2 top-2 z-10 grid size-11 place-items-center rounded-full border border-border bg-background/95 text-foreground shadow-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <IconDots size={20} aria-hidden />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align="end" sideOffset={6} collisionPadding={12} className="z-50 min-w-40 rounded-xl border border-border bg-background p-1.5 shadow-xl">
              <Menu.Item className={item} onSelect={() => setOpen("edit")}><IconPencil size={18} aria-hidden />تعديل</Menu.Item>
              <Menu.Item className={cn(item, "text-red-700 dark:text-red-400")} onSelect={() => setOpen("delete")}><IconTrash size={18} aria-hidden />مسح</Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      )}
      <Dialog open={open !== null} onOpenChange={(o) => { if (!o && !busy) setOpen(null); }}>
        {open && (
          <DialogContent dir="rtl" className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto p-5">
            {open === "edit"
              ? <EditWork work={work} busy={busy} setBusy={setBusy} close={() => setOpen(null)} />
              : <DeleteWork work={work} busy={busy} setBusy={setBusy} close={() => setOpen(null)} afterDelete={afterDelete} />}
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

interface StepProps {
  work: ManagedWork;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  close: () => void;
}

function EditWork({ work, busy, setBusy, close }: StepProps) {
  const router = useRouter();
  const { success } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState(work.note ?? "");
  const [picked, setPicked] = useState<{ file: File; preview: string } | null>(null);
  const [error, setError] = useState("");
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.preview); }, [picked]);
  const changed = picked !== null || note.trim() !== (work.note ?? "").trim();

  function pick(file?: File) {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) return setError("اختار صورة JPG أو PNG أو WebP");
    if (file.size > MAX_IMAGE) return setError("الصورة لازم تكون أقل من 4 ميجا");
    setError("");
    setPicked({ file, preview: URL.createObjectURL(file) });
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      let imageUrl: string | undefined;
      if (picked) {
        const body = new FormData();
        body.append("file", picked.file);
        imageUrl = (await call("/api/upload", { method: "POST", body })).url;
      }
      await call(`/api/brief/submissions/${work.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note, imageUrl }),
      });
      success("التعديل اتحفظ");
      close();
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <DialogHeader className="text-start sm:text-start">
        <DialogTitle className="pe-8 leading-relaxed">تعديل العمل</DialogTitle>
        <DialogDescription className="sr-only">غيّر الصورة أو الكلام اللي تحتها</DialogDescription>
      </DialogHeader>
      <div className="overflow-hidden rounded-xl border border-border bg-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={picked?.preview ?? work.imageUrl} alt="صورة العمل" className="mx-auto h-56 w-full object-contain" />
      </div>
      <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => input.current?.click()}><IconPhoto size={18} aria-hidden />{picked ? "اختار صورة تانية" : "غيّر الصورة"}</Button>
      <input ref={input} type="file" accept={IMAGE_TYPES.join(",")} className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
      {picked && <p className="text-xs leading-relaxed text-muted-foreground">الإعجابات والتعليقات هتفضل. تقييم الـ AI هيتشال لو موجود، عشان كان على الصورة القديمة.</p>}
      <label className="block space-y-1.5 text-sm font-medium">
        <span>كلام عن التصميم (اختياري)</span>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} dir="auto" disabled={busy}
          className="w-full resize-none rounded-xl border border-input bg-background px-3 py-2.5 text-base font-normal focus-visible:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 md:text-sm" />
      </label>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={busy || !changed}>{busy && <IconLoader2 size={18} className="animate-spin" aria-hidden />}{busy ? "بنحفظ..." : "احفظ"}</Button>
        <Button type="button" variant="ghost" onClick={close} disabled={busy}>رجوع</Button>
      </div>
    </form>
  );
}

function DeleteWork({ work, busy, setBusy, close, afterDelete }: StepProps & { afterDelete?: string }) {
  const router = useRouter();
  const { success } = useToast();
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await call(`/api/brief/submissions/${work.id}`, { method: "DELETE" });
      success("العمل اتمسح");
      close();
      if (afterDelete) router.replace(afterDelete);
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DialogHeader className="text-start sm:text-start">
        <DialogTitle className="pe-8 leading-relaxed">تمسح العمل ده؟</DialogTitle>
        <DialogDescription className="leading-relaxed">هيتشال من المعرض ومعاه الإعجابات والتعليقات. مفيش رجوع بعدها.</DialogDescription>
      </DialogHeader>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={work.imageUrl} alt="العمل اللي هيتمسح" className="h-40 w-full rounded-xl bg-muted object-contain" />
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      <div className="flex gap-2">
        <Button variant="destructive" className="flex-1" onClick={remove} disabled={busy}>{busy && <IconLoader2 size={18} className="animate-spin" aria-hidden />}{busy ? "بنمسح..." : "امسح"}</Button>
        <Button variant="ghost" onClick={close} disabled={busy}>رجوع</Button>
      </div>
    </>
  );
}
