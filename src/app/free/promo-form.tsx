"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconLoader2, IconArrowLeft } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiPost, ApiError, API } from "@/lib/api";
import { PhoneGateModal } from "@/components/free-course/phone-gate-modal";

interface PromoFormProps {
  isLoggedIn: boolean;
  alreadyEnrolled: boolean;
  /** مستخدمي جوجل ممكن مايكونش عندهم رقم واتساب */
  hasPhone: boolean;
  userName: string;
  /** الكود لو جاي في اللينك أو راجع من التسجيل */
  initialCode: string;
  priceText: string;
  checkoutUrl: string;
}

const ASK_CODE = "https://wa.me/201090912747?text=" + encodeURIComponent("السلام عليكم، عايز أعرف عن كود كورس التصميم");

export function PromoForm({ isLoggedIn, alreadyEnrolled, hasPhone, userName, initialCode, priceText, checkoutUrl }: PromoFormProps) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [askPhone, setAskPhone] = useState(false);

  if (alreadyEnrolled) {
    return (
      <Button asChild variant="gradient" size="xl" className="w-full sm:w-auto">
        <a href="/start">
          كمّل الكورس
          <IconArrowLeft className="size-5" />
        </a>
      </Button>
    );
  }

  async function enter() {
    setLoading(true);
    setError("");
    try {
      await apiPost(API.enrollments.free, { code: code.trim() });
      window.location.assign("/start");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "حصل مشكلة، جرّب تاني");
      setLoading(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return setError("اكتب الكود الأول");
    // بيسجّل الأول ويرجع هنا والكود مكتوب
    if (!isLoggedIn) {
      const back = `/free?code=${encodeURIComponent(code.trim())}`;
      return router.push(`/register?callbackUrl=${encodeURIComponent(back)}`);
    }
    if (!hasPhone) return setAskPhone(true);
    enter();
  }

  return (
    <div className="mx-auto max-w-md">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
        <Input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="اكتب الكود"
          aria-label="البرومو كود"
          aria-invalid={Boolean(error)}
          autoComplete="off"
          maxLength={30}
          dir="ltr"
          className="h-14 flex-1 text-center text-base font-bold"
        />
        <Button type="submit" disabled={loading} variant="gradient" size="xl" className="w-full sm:w-auto">
          {loading ? <IconLoader2 className="size-5 animate-spin" /> : "ادخل مجانًا"}
        </Button>
      </form>
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
      <p className="mt-4 text-sm leading-7 text-muted-foreground">
        معاكش كود؟{" "}
        <a href={ASK_CODE} target="_blank" rel="noopener noreferrer" className="font-bold text-brand-600 hover:underline">كلمنا على واتساب</a>
        {" "}أو{" "}
        <Link href={checkoutUrl} className="font-bold text-brand-600 hover:underline">اشترك بـ {priceText}</Link>
      </p>

      <PhoneGateModal
        open={askPhone}
        onOpenChange={setAskPhone}
        onSuccess={() => {
          setAskPhone(false);
          enter();
        }}
        name={userName}
      />
    </div>
  );
}
