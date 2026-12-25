"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconUserStar } from "@tabler/icons-react";
import { ManageWork } from "@/components/brief/manage-work";
import { WorkCardActions } from "@/components/brief/work-card-actions";
import { canResizeImage } from "@/lib/work-image";

export interface WorkTileData {
  id: string;
  imageUrl: string;
  note: string | null;
  briefTitle: string;
  studentName: string;
  when: string;
  comments: number;
  asked: boolean;
  focus: string | null;
}

/** عمل طالب بالتعليق من مكانه. لما النافذة تتقفل القايمة بتتحدّث والعمل اللي اتردّ عليه يخرج منها */
export function WorkTile({ work, priority, canManage }: { work: WorkTileData; priority?: boolean; canManage?: boolean }) {
  const router = useRouter();
  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-background">
      <Link href={`/brief/submissions/${work.id}`} className="relative block aspect-[4/5] bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <Image src={work.imageUrl} alt={`تصميم ${work.studentName}: ${work.briefTitle}`} fill priority={priority} unoptimized={!canResizeImage(work.imageUrl)}
          sizes="(min-width: 1024px) 260px, (min-width: 640px) 33vw, 70vw" className="object-contain" />
        {work.asked && <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-brand-500 px-2.5 py-1 text-xs font-bold text-white shadow-sm"><IconUserStar size={14} aria-hidden />طالب تقييم أحمد</span>}
      </Link>
      {canManage && <ManageWork work={work} />}
      <div className="flex-1 px-3 pb-2 pt-3">
        <p dir="auto" className="truncate text-right text-sm font-semibold">{work.studentName}</p>
        <p className="line-clamp-1 text-xs text-muted-foreground">{work.briefTitle}</p>
        <p className="text-xs text-muted-foreground">{work.when}</p>
        {work.focus && <p className="mt-1 line-clamp-3 break-words text-xs font-medium text-brand-700">عايز رأيك في: {work.focus}</p>}
      </div>
      <WorkCardActions short workId={work.id} imageUrl={work.imageUrl} hint={work.focus ? `عايز رأيك في: ${work.focus}` : work.briefTitle} title={`تصميم ${work.studentName}`} comments={work.comments} onClose={() => router.refresh()} />
    </article>
  );
}
