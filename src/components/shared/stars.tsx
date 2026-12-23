import { IconStar, IconStarFilled } from "@tabler/icons-react";

export function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} من 5 نجوم`} className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) =>
        star <= rating ? (
          <IconStarFilled key={star} aria-hidden className="h-4 w-4 text-amber-500" />
        ) : (
          <IconStar key={star} aria-hidden className="h-4 w-4 text-amber-500" />
        )
      )}
    </span>
  );
}
