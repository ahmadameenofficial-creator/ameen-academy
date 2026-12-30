import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { enrollmentService } from "@/lib/services";
import { handleApiError, RateLimitError, UnauthorizedError, ValidationError } from "@/lib/errors";
import { rateLimit, RATE_LIMITS } from "@/lib/rate-limit";

const schema = z.object({ code: z.string().max(30).optional(), courseId: z.string().max(60).optional() });

// دخول الكورس من غير دفع: كورس مجاني أو كود بيغطي السعر كله
export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) throw new UnauthorizedError();
    if (!rateLimit(`enroll:${session.user.id}`, RATE_LIMITS.freeEnrollment).success) {
      throw new RateLimitError("محاولات كتير، جرّب بعد 10 دقايق");
    }

    const body = schema.safeParse(await req.json().catch(() => ({})));
    if (!body.success) throw new ValidationError("الكود مش صحيح");

    const result = await enrollmentService.enrollWithoutPayment(session.user.id, body.data.code, body.data.courseId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
