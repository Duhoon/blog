import { getTranslations } from "next-intl/server";
import type { Book } from "@/api/books.service";
import BookCover from "./book-cover";
export default async function BookCards({ books }: { books: Book[] }) {
  const t = await getTranslations("Book");
  if (!books.length) return null;
  return (
    <section aria-label={t("heading")} className="my-6 space-y-4">
      {books.map((book) => (
        <article
          key={book.isbn13}
          className="flex flex-col sm:flex-row gap-6 rounded-lg border bg-background p-6"
        >
          <BookCover
            src={book.cover}
            title={book.title}
            fallback={t("noCover")}
          />
          <div className="min-w-0 space-y-3">
            <h2 className="text-xl font-semibold">{book.title}</h2>
            <dl className="space-y-2 text-sm">
              {(["author", "publisher", "publishDate", "isbn13"] as const).map(
                (key) =>
                  book[key] ? (
                    <div key={key} className="flex flex-wrap gap-2">
                      <dt className="text-muted-foreground">{t(key)}</dt>
                      <dd>{book[key]}</dd>
                    </div>
                  ) : null,
              )}
            </dl>
            {book.link && (
              <a
                href={book.link}
                className="inline-block underline underline-offset-4"
              >
                {t("link")}
              </a>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}
