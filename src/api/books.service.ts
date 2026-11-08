import "server-only";
import { unstable_cache } from "next/cache";
import { supabase } from "./supabase.server";

export type Book = {
  isbn13: string;
  title: string;
  author: string;
  publisher: string;
  publishDate: string;
  cover: string;
  link: string;
};

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

const fetchBook = unstable_cache(
  async (isbn: string): Promise<Book> => {
    const response = await fetch(
      `https://apis.yes24.com/v1/goods/itemDetail?searchType=ISBN13&query=${isbn}&detail=N`,
      {
        headers: { "X-Api-Key": process.env.YES24_API_KEY! },
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      },
    );
    if (!response.ok) throw new Error(`YES24 HTTP ${response.status}`);
    const body = await response.json();
    const item =
      body.success && Array.isArray(body.data?.items)
        ? body.data.items.find((entry: Book) => entry?.isbn13 === isbn)
        : null;
    if (!item || typeof item.title !== "string")
      throw new Error("Invalid YES24 response");
    const text = (key: string) =>
      typeof item[key] === "string" ? item[key] : "";
    const cover = text("cover");
    const link = text("addOnLink");
    return {
      isbn13: isbn,
      title: item.title,
      author: text("author"),
      publisher: text("publisher"),
      publishDate: text("publishDate"),
      cover: /^https:\/\/image\.yes24\.com\/goods\//.test(cover) ? cover : "",
      link: isHttpsUrl(link) ? link : "",
    };
  },
  ["yes24-book-v2"],
  { revalidate: 86400 },
);

export async function getPostBooks(postId: number): Promise<Book[]> {
  try {
    const { data, error } = await supabase
      .from("post_resources")
      .select("metadata")
      .eq("post_id", postId);
    if (error) {
      console.warn("Book resources unavailable", { postId, code: error.code });
      return [];
    }
    const isbns = [
      ...new Set(
        (data ?? []).flatMap(({ metadata }) => {
          const raw = metadata?.isbn;
          const isbn =
            typeof raw === "string" || typeof raw === "number"
              ? String(raw).replace(/[\s-]/g, "")
              : "";
          return /^\d{13}$/.test(isbn) ? [isbn] : [];
        }),
      ),
    ].sort();
    if (!isbns.length) return [];
    if (!process.env.YES24_API_KEY) throw new Error("YES24_API_KEY is missing");
    const results = await Promise.all(
      isbns.map(async (isbn) => {
        try {
          return await fetchBook(isbn);
        } catch {
          console.warn("Book lookup failed", { isbn });
          return null;
        }
      }),
    );
    return results.filter((book): book is Book => book !== null);
  } catch {
    console.warn("Book metadata unavailable", { postId });
    return [];
  }
}
