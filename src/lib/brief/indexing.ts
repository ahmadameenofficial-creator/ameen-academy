import type { Prisma } from "@prisma/client";

/**
 * البريفات اللي تستاهل تظهر في جوجل: عليها حل طالب، أو مكتوبة مخصوص، أو جزء من تحدي.
 * بريفات القوالب شبه بعض، وكترتها في البحث بتقلل تقييم الموقع كله. هي شغالة عادي للزوار.
 */
export const INDEXABLE_BRIEF: Prisma.BriefWhereInput = {
  isPublished: true,
  OR: [
    { source: "AI" },
    { isFeatured: true },
    { challengeId: { not: null } },
    { submissions: { some: { status: "PUBLISHED" } } },
  ],
};
