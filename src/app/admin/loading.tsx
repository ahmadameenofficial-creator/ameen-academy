import { Skeleton } from "@/components/ui/skeleton";

export default function AdminLoading() {
  return (
    <div role="status" aria-label="بنحمّل" className="space-y-8">
      <Skeleton className="h-9 w-56" />
      <div className="divide-y divide-border border-y border-border">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex h-14 items-center gap-3"><Skeleton className="size-9 rounded-full" /><Skeleton className="h-4 w-40" /><Skeleton className="ms-auto h-4 w-20" /></div>
        ))}
      </div>
    </div>
  );
}
