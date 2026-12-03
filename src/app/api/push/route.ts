import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { isPushConfigured } from "@/lib/push";
import { isTrustedPushEndpoint } from "@/lib/push-endpoint";

// ============ تسجيل/إلغاء اشتراك جهاز في الإشعارات ============

const subscribeSchema = z.object({
  userId: z.string().min(1).max(191).optional(),
  endpoint: z.string().url().max(1000).refine(isTrustedPushEndpoint, {
    message: "endpoint مش من خدمة push معروفة",
  }),
  keys: z.object({
    p256dh: z.string().min(1).max(300).regex(/^[A-Za-z0-9_-]+={0,2}$/),
    auth: z.string().min(1).max(100).regex(/^[A-Za-z0-9_-]+={0,2}$/),
  }),
});

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "لازم تسجّل دخول" }, { status: 401 });
  return NextResponse.json({ enabled: isPushConfigured() }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "لازم تسجّل دخول" }, { status: 401 });
  }

  if (!isPushConfigured()) {
    return NextResponse.json({ error: "إشعارات المتصفح مش متاحة دلوقتي" }, { status: 503 });
  }

  try {
    const body: unknown = await req.json().catch(() => null);
    const result = subscribeSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json({ error: "بيانات الاشتراك مش صالحة" }, { status: 400 });
    }

    const { endpoint, keys, userId } = result.data;
    if (userId && userId !== session.user.id) {
      return NextResponse.json({ error: "الحساب اتغيّر. جرّب من الحساب الحالي." }, { status: 409 });
    }
    const userAgent = req.headers.get("user-agent")?.slice(0, 255) || null;

    // upsert بالـ endpoint — لو نفس الجهاز سجّل تاني (أو بمستخدم مختلف) بنحدّث مش بنكرر
    await prisma.pushSubscription.upsert({
      where: { endpoint },
      create: {
        userId: session.user.id,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent,
      },
      update: {
        userId: session.user.id,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent,
      },
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch {
    console.error("[push] could not save subscription");
    return NextResponse.json({ error: "حصل مشكلة، جرّب تاني" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "لازم تسجّل دخول" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint : null;
    if (!endpoint) {
      return NextResponse.json({ error: "endpoint مطلوب" }, { status: 400 });
    }

    // بيمسح اشتراك المستخدم نفسه بس — محدش يقدر يلغي اشتراك غيره
    await prisma.pushSubscription.deleteMany({
      where: { endpoint, userId: session.user.id },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "حصل مشكلة، جرّب تاني" }, { status: 500 });
  }
}
