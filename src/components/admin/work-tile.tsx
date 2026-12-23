"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { WorkCardActions } from "@/components/brief/work-card-actions";
import { canResizeImage } from "@/lib/work-image";

export interface WorkTileData {
  id: string;
  imageUrl: string;
  briefTitle: string;
  studentName: string;
  when: string;
  comments: number;
}

/** عمل طالب بالتعليق من مكانه. لما النافذة تتقفل القايمة بتتحدّث والعمل اللي اتردّ عليه يخرج منها */
export function WorkTile({ work, priority }: { work: WorkTileData; priority?: boolean }) {
  const router = useRouter();
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-background">
      <Link href={`/brief/submissions/${work.id}`} className="relative block aspect-[4/5] bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        <Image src={work.imageUrl} alt={`تصميم ${work.studentName}: ${work.briefTitle}`} fill priority={priority} unoptimized={!canResizeImage(work.imageUrl)}
          sizes="(min-width: 1024px) 260px, (min-width: 640px) 33vw, 70vw" className="object-contain" />
      </Link>
      <div className="flex-1 px-3 pb-2 pt-3">
        <p dir="auto" className="truncate text-right text-sm font-semibold">{work.studentName}</p>
        <p className="line-clamp-1 text-xs text-muted-foreground">{work.briefTitle}</p>
        <p className="text-xs text-muted-foreground">{work.when}</p>
      </div>
      <WorkCardActions workId={work.id} title={`تصميم ${work.studentName}`} comments={work.comments} onClose={() => router.refresh()} />
    </article>
  );
}
