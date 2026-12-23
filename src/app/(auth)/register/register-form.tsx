"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { IconLoader2, IconMail, IconLock, IconUser, IconEye, IconEyeOff } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Logo } from "@/components/shared/logo";
import { GoogleButton } from "@/components/auth/google-button";
import { registerSchema, type RegisterInput } from "@/lib/validations/auth";
import { apiPost, ApiError, API } from "@/lib/api";
import { safePath } from "@/lib/safe-path";
import { trackSignUp } from "@/components/analytics/google-analytics";
import { REFERRAL_STORAGE_KEY } from "@/components/referral-capture";

export function RegisterForm({ googleEnabled = false }: { googleEnabled?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = safePath(searchParams.get("callbackUrl"), "/start");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterInput) => {
    setIsLoading(true);
    setError("");

    try {
      // كود الإحالة المحفوظ (لو المستخدم جه عن طريق لينك إحالة)
      let ref: string | undefined;
      try {
        ref = localStorage.getItem(REFERRAL_STORAGE_KEY) || undefined;
      } catch {}

      await apiPost(API.auth.register, { ...data, ref });
      try {
        localStorage.removeItem(REFERRAL_STORAGE_KEY);
      } catch {}
      trackSignUp();
      // يدخل على طول من غير ما يكتب الباسورد تاني. لو الدخول فشل، صفحة الدخول بترجّعه لنفس المكان
      const result = await signIn("credentials", { email: data.email, password: data.password, redirect: false }).catch(() => null);
      window.location.assign(
        result && !result.error ? callbackUrl : `/login?registered=1&callbackUrl=${encodeURIComponent(callbackUrl)}`
      );
      return; // الزرار يفضل بيحمّل لحد ما الصفحة تتفتح
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "حصل مشكلة، جرّب تاني");
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md space-y-8">
      <div className="flex flex-col items-center gap-4">
        <Logo variant="full" href="/" />
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground">إنشاء حساب</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            دقيقة واحدة وتبقى في أول درس
          </p>
        </div>
      </div>

      {googleEnabled && (
        <>
          <GoogleButton callbackUrl={callbackUrl} label="سجّل بحساب جوجل" />
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">أو بالإيميل</span>
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-destructive/10 border border-destructive/20 p-3 text-sm text-destructive text-center">
            {error}
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="name" className="text-sm font-medium text-foreground">
            الاسم
          </label>
          <div className="relative">
            <IconUser className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              id="name"
              type="text"
              placeholder="اسمك بالكامل"
              className="pr-10"
              {...register("name")}
            />
          </div>
          {errors.name && (
            <p className="text-xs text-destructive">{errors.name.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="email" className="text-sm font-medium text-foreground">
            الإيميل
          </label>
          <div className="relative">
            <IconMail className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              id="email"
              type="email"
              placeholder="example@email.com"
              className="pr-10"
              dir="ltr"
              {...register("email")}
            />
          </div>
          {errors.email && (
            <p className="text-xs text-destructive">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="phone" className="text-sm font-medium text-foreground">
            رقم الواتساب
          </label>
          <Controller
            name="phone"
            control={control}
            render={({ field }) => (
              <PhoneInput
                id="phone"
                value={field.value}
                onChange={field.onChange}
                placeholder="رقم الواتساب"
              />
            )}
          />
          {errors.phone && (
            <p className="text-xs text-destructive">{errors.phone.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="password" className="text-sm font-medium text-foreground">
            الباسورد
          </label>
          <div className="relative">
            <IconLock className="absolute right-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="8 حروف، فيهم حرف كبير ورقم"
              autoComplete="new-password"
              className="pr-10 pl-10"
              {...register("password")}
            />
            <button
              type="button"
              tabIndex={-1}
              onClick={() => setShowPassword(!showPassword)}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            >
              {showPassword ? <IconEyeOff className="h-5 w-5" /> : <IconEye className="h-5 w-5" />}
            </button>
          </div>
          {errors.password && (
            <p className="text-xs text-destructive">{errors.password.message}</p>
          )}
        </div>

        <Button
          type="submit"
          variant="gradient"
          size="lg"
          className="w-full"
          disabled={isLoading}
        >
          {isLoading ? (
            <IconLoader2 className="h-5 w-5 animate-spin" />
          ) : (
            "إنشاء حساب"
          )}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        عندك حساب؟{" "}
        <Link href="/login" className="font-medium text-brand-600 hover:underline">
          سجّل دخولك
        </Link>
      </p>
    </div>
  );
}
