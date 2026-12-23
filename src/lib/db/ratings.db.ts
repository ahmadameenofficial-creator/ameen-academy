import { prisma } from "@/lib/prisma";

export function getAverageRatingsByCourse() {
  return prisma.rating.groupBy({
    by: ["courseId"],
    _avg: { rating: true },
  });
}

export function getAverageRating() {
  return prisma.rating.aggregate({ _avg: { rating: true } });
}

/** المتوسط من كل التقييمات، مش من اللي وافقنا على نشرها بس */
export async function getCourseRating(courseId: string) {
  const r = await prisma.rating.aggregate({ where: { courseId }, _avg: { rating: true } });
  return r._avg?.rating ?? 0;
}

export function findRating(userId: string, courseId: string) {
  return prisma.rating.findUnique({
    where: { userId_courseId: { userId, courseId } },
    select: { rating: true, comment: true },
  });
}

/** isPinned = الأدمن وافق إن الرأي يظهر في الموقع */
export const PUBLIC_REVIEW = { isPinned: true, comment: { not: null } };

export function findPublicReviews(take: number) {
  return prisma.rating.findMany({
    where: { ...PUBLIC_REVIEW, user: { isBanned: false } },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, rating: true, comment: true, user: { select: { name: true } } },
  });
}
