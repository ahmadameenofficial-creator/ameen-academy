"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { IconBan, IconDots, IconLoader2, IconLockOpen, IconTrash } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { API, ApiError, apiDelete, apiPut } from "@/lib/api";

type Ask = "ban" | "unban" | "delete";

export function StudentMenu({ id, name, isBanned, canBan, canDelete }: { id: string; name: string; isBanned: boolean; canBan: boolean; canDelete: boolean }) {
  const router = useRouter();
  const { success, error } = useToast();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (!canBan && !canDelete) return null;

  const copy: Record<Ask, { title: string; body: string; button: string }> = {
    ban: { title: `تحظر ${name}؟`, body: "مش هيقدر يدخل حسابه. بياناته بتفضل محفوظة وتقدر تفك الحظر في أي وقت.", button: "احظر" },
    unban: { title: `تفك الحظر عن ${name}؟`, body: "هيقدر يدخل حسابه تاني على طول.", button: "فك الحظر" },
    delete: { title: `تمسح حساب ${name} نهائي؟`, body: "هيتمسح معاه تقدمه وأعماله وتعليقاته ومدفوعاته وشهاداته. مفيش رجوع بعدها.", button: "امسح نهائي" },
  };
  const open = (kind: Ask) => { setText(""); setAsk(kind); };

  async function run() {
    if (!ask) return;
    setBusy(true);
    try {
      if (ask === "delete") await apiDelete(API.admin.students.delete(id));
      else await apiPut(API.admin.students.update(id), { action: ask, reason: text.trim() || undefined });
      success(ask === "delete" ? "الحساب اتمسح" : ask === "ban" ? "الطالب اتحظر" : "الحظر اتفك");
      setAsk(null);
      if (ask === "delete") router.replace("/admin/students");
      router.refresh();
    } catch (e) {
      error(e instanceof ApiError ? e.message : "العملية متمّتش. جرّب تاني.");
    } finally {
      setBusy(false);
    }
  }

  const item = "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-muted";
  return (
    <>
      <Menu.Root dir="rtl">
        <Menu.Trigger aria-label="خيارات تانية" className="grid size-11 place-items-center rounded-lg border border-border hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><IconDots size={18} /></Menu.Trigger>
        <Menu.Portal>
          <Menu.Content align="end" sideOffset={6} className="z-50 min-w-48 rounded-xl border border-border bg-background p-1 shadow-lg">
            {canBan && <Menu.Item className={item} onSelect={() => open(isBanned ? "unban" : "ban")}>{isBanned ? <IconLockOpen size={17} /> : <IconBan size={17} />}{isBanned ? "فك الحظر…" : "حظر…"}</Menu.Item>}
            {canDelete && <Menu.Item className={`${item} text-red-700`} onSelect={() => open("delete")}><IconTrash size={17} />مسح نهائي…</Menu.Item>}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      <Dialog open={ask !== null} onOpenChange={(o) => !o && !busy && setAsk(null)}>
        {ask && (
          <DialogContent dir="rtl" className="w-[calc(100%-2rem)]">
            <DialogHeader className="text-start sm:text-start">
              <DialogTitle className="pe-8 leading-relaxed">{copy[ask].title}</DialogTitle>
              <DialogDescription className="leading-relaxed">{copy[ask].body}</DialogDescription>
            </DialogHeader>
            {ask !== "unban" && (
              <label className="block space-y-1.5 text-sm font-medium">
                <span>{ask === "ban" ? "السبب (اختياري)" : `اكتب "مسح" للتأكيد`}</span>
                <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} autoComplete="off" className="h-11 w-full rounded-lg border border-input px-3 text-base focus-visible:border-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 md:text-sm" />
              </label>
            )}
            <div className="flex gap-2">
              <Button variant={ask === "unban" ? "default" : "destructive"} onClick={run} disabled={busy || (ask === "delete" && text.trim() !== "مسح")}>
                {busy && <IconLoader2 size={16} className="animate-spin" />}{copy[ask].button}
              </Button>
              <Button variant="ghost" onClick={() => setAsk(null)} disabled={busy}>رجوع</Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
