import { ratingsDb } from "@/lib/db";
import { firstName } from "@/lib/review";
import { Stars } from "./stars";

/** رأي أو اتنين شكلهم ضعيف، فالقسم بيستنى لحد 3 */
export const MIN_REVIEWS = 3;

export async function StudentReviews({ className = "" }: { className?: string }) {
  const reviews = await ratingsDb.findPublicReviews(6).catch((error) => {
    console.error("[StudentReviews]", error);
    return [];
  });
  if (reviews.length < MIN_REVIEWS) return null;

  return (
    <section aria-labelledby="reviews-title" className={className}>
      <h2 id="reviews-title" className="text-2xl font-extrabold text-foreground">طلبة خلّصوا الكورس المجاني</h2>
      <ul className="mt-5 grid gap-4 sm:grid-cols-2">
        {reviews.map((r) => (
          <li key={r.id} className="rounded-2xl border border-border bg-card p-5">
            <Stars rating={r.rating} />
            <p dir="auto" className="mt-3 whitespace-pre-line break-words text-sm leading-7 text-foreground">{r.comment}</p>
            <p dir="auto" className="mt-3 text-right text-sm font-bold text-muted-foreground">{firstName(r.user.name)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
