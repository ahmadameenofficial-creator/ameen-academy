import Image from "next/image";
import { cn } from "@/lib/utils";
import type { LibraryBook } from "@/lib/data/library-books";
import { BOOK_COVERS } from "@/lib/data/book-covers";

// ============ كتاب 3D بالغلاف الحقيقي ============
// ست وجوه CSS 3D: الغلاف، الكعب (شمال زي الكتب الإنجليزي)، الورق، والضهر.
// نسبة الغلاف من الصورة، وتخانة الكتاب من عدد صفحاته.
// الكتاب اللي مالوش غلاف مطبوع بياخد غلاف مصمّم من تدرّج لونه.

export function BookCover({
  book,
  className,
}: {
  book: LibraryBook;
  className?: string;
}) {
  const real = BOOK_COVERS[book.slug];
  const ratio = real?.ratio ?? 0.7;
  const width = Math.min(84, 126 * ratio);
  const depth = 5 + Math.min(book.pages || 160, 450) / 36;
  const spine = real?.spine ?? book.cover.to;
  const ink = real && !real.dark ? "#1c1917" : "#ffffff";

  return (
    <div
      dir="ltr"
      className={cn("book-3d relative aspect-[3/4] w-full", className)}
    >
      <div
        className="book-3d__body"
        style={
          {
            width: `${width}%`,
            aspectRatio: ratio,
            "--d": `${depth}cqw`,
          } as React.CSSProperties
        }
      >
        <div className="book-3d__back" style={{ backgroundColor: spine }} aria-hidden />
        <div className="book-3d__pages" aria-hidden />
        <div
          className="book-3d__spine"
          style={{ backgroundColor: spine, color: ink }}
          aria-hidden
        >
          <span>{book.title}</span>
        </div>
        <div className="book-3d__front">
          {real ? (
            <Image
              src={`/images/books/${book.slug}.webp`}
              alt={`غلاف كتاب ${book.title}`}
              fill
              sizes="(max-width: 640px) 42vw, 260px"
              className="object-cover"
            />
          ) : (
            <div
              className="flex h-full flex-col p-[9cqw] text-left text-white"
              style={{
                backgroundImage: `linear-gradient(145deg, ${book.cover.from}, ${book.cover.to})`,
              }}
            >
              <span className="text-[10cqw] font-extrabold leading-tight">
                {book.title}
              </span>
              <span className="mt-auto text-[6cqw] font-medium text-white/80">
                {book.author}
              </span>
            </div>
          )}
          <span className="book-3d__light" aria-hidden />
        </div>
      </div>
    </div>
  );
}
