import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi, unauthorized, badRequest } from "@/lib/admin-api";
import { readYouTubeVideoId, YOUTUBE_FREE_COURSE_SLUG } from "@/lib/lesson-youtube";
import { z } from "zod";

const input = z.object({ link: z.string().trim().max(500).nullable() }).strict();

export async function PUT(req: Request, context: { params: Promise<{ lessonId: string }> }) {
  if (!await requireAdminApi()) return unauthorized();
  const result = input.safeParse(await req.json().catch(() => null));
  if (!result.success) return badRequest("حط رابط فيديو يوتيوب صحيح.");
  const link = result.data.link;
  const youtubeVideoId = link === null ? null : readYouTubeVideoId(link);
  if (link !== null && !youtubeVideoId) return badRequest("حط رابط فيديو يوتيوب صحيح.");
  try {
    const { lessonId } = await context.params;
    const updated = await prisma.lesson.updateMany({
      where: {
        id: lessonId,
        isFree: true,
        course: { is: { slug: YOUTUBE_FREE_COURSE_SLUG, price: 0 } },
      },
      data: { youtubeVideoId },
    });
    if (!updated.count) {
      return NextResponse.json({ error: "الخيار ده متاح لدروس الكورس المجاني فقط." }, { status: 404 });
    }
    return NextResponse.json({ youtubeVideoId });
  } catch {
    return NextResponse.json({ error: "معرفناش نحفظ رابط الفيديو، جرّب تاني." }, { status: 500 });
  }
}
