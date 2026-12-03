"use client";

import { useEffect, useRef, useState } from "react";
import { MentionTextarea } from "./mention-textarea";
import Link from "next/link";
import { IconBrush, IconSend, IconLoader2, IconPhoto, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/shared/avatar";
import { useToast } from "@/components/ui/toast";
import { API } from "@/lib/api";

interface PostComposerProps {
  userName: string;
  userImage?: string | null;
  isLoggedIn: boolean;
  onPost: (content: string, image?: string, mentions?: string[]) => Promise<void>;
}

export function PostComposer({ userName, userImage, isLoggedIn, onPost }: PostComposerProps) {
  const [content, setContent] = useState("");
  const [mentions, setMentions] = useState<string[]>([]);
  const [posting, setPosting] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { error } = useToast();

  useEffect(() => {
    const field = textareaRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = Math.min(field.scrollHeight, 240) + "px";
  }, [content]);

  // نص ٣ حروف على الأقل، أو صورة لوحدها — نفس قاعدة السيرفر
  const canPost = !posting && !uploading && (content.trim().length >= 3 || !!image);

  async function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // عشان اختيار نفس الملف تاني يشتغل
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      error("الصورة لازم تكون أقل من 4 ميجا");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(API.upload, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error);
      setImage(data.url);
    } catch (err) {
      error(err instanceof Error && err.message ? err.message : "معرفناش نرفع الصورة، جرّب تاني");
    }
    setUploading(false);
  }

  async function handlePost() {
    if (!canPost) return;
    setPosting(true);
    try {
      await onPost(content.trim(), image || undefined, mentions);
      setContent("");
      setMentions([]);
      setImage(null);
      if (textareaRef.current) textareaRef.current.style.height = "auto";
    } catch {
      error("معرفناش ننشر المنشور، جرّب تاني");
    }
    setPosting(false);
  }

  if (!isLoggedIn) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] border-border p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-500/10 text-brand-600"><IconBrush aria-hidden="true" className="size-5" /></span>
          <div><p className="text-sm font-bold text-foreground">شارك شغلك</p><p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">سجّل دخولك عشان تنشر أو تعلّق.</p></div>
        </div>
        <Button variant="gradient" asChild className="min-h-11 rounded-full px-4">
          <Link href="/login">تسجيل الدخول</Link>
        </Button>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden rounded-[1.5rem] border-border">
      <div className="p-4">
        <div className="flex items-start gap-3">
          <Avatar name={userName} image={userImage} />
          <MentionTextarea
            scope="community"
            ref={textareaRef}
            value={content}
            onChange={setContent}
            onMentionsChange={setMentions}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) handlePost();
            }}
            aria-label="اكتب منشور"
            placeholder="شارك تصميم أو اطلب رأي زمايلك…"
            rows={2}
            className="min-w-0 flex-1 bg-muted/50 rounded-2xl px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 resize-none transition-colors border-0"
            maxLength={2000}
          />
        </div>

        {/* معاينة الصورة قبل النشر */}
        {(image || uploading) && (
          <div className="relative mt-3 sm:ms-12">
            {uploading ? (
              <div className="flex items-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-6 justify-center text-sm text-muted-foreground">
                <IconLoader2 className="h-4 w-4 animate-spin text-brand-500" />
                بنرفع الصورة…
              </div>
            ) : (
              image && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image}
                    alt="معاينة الصورة"
                    className="w-full max-h-72 bg-muted/50 object-contain rounded-xl border border-border"
                  />
                  <button
                    onClick={() => setImage(null)}
                    aria-label="شيل الصورة"
                    className="absolute top-2 left-2 h-8 w-8 flex items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
                  >
                    <IconX className="h-4 w-4" />
                  </button>
                </>
              )
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between px-4 py-2.5 border-t border-border bg-muted/20">
        <div className="flex items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={handlePickImage}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || !!image}
            className="flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand-500 hover:bg-brand-50 rounded-lg px-2.5 py-1.5 transition-colors disabled:opacity-40"
          >
            <IconPhoto className="h-5 w-5" />
            صورة
          </button>
          {content.length > 1800 && (
            <span className="text-xs text-muted-foreground">{content.length}/2000</span>
          )}
        </div>
        <Button size="sm" onClick={handlePost} disabled={!canPost} className="min-h-11 rounded-full px-4">
          {posting ? (
            <IconLoader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              <IconSend className="h-4 w-4" /> انشر
            </>
          )}
        </Button>
      </div>
    </Card>
  );
}
