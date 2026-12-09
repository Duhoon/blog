import { blogImageOrigin } from "@/lib/blog-images";
import { getPostBooks } from "@/api/books.service";
import BookCards from "@/components/book/book-cards";
import { Metadata } from "next";
import Link from "next/link";
import dayjs from "dayjs";
import { OpenGraph } from "next/dist/lib/metadata/types/opengraph-types";
import { getPostDetailed, getPostStaticParams } from "@/api/posts.service";
import "highlight.js/styles/github-dark.css";
import { PostCategoryType } from "@/api/post";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import ResponsiveImage from "@/components/utils/ResponsiveImage";

type Params = {
  locale: string;
  category: PostCategoryType;
  slug: string;
};
type Props = {
  params: Promise<Params>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export async function generateStaticParams() {
  return getPostStaticParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, category, slug } = await params;

  const { title, description, tags, originalImage } = await getPostDetailed(
    locale,
    category,
    slug,
  );

  const imageUrl = originalImage
    ? new URL(originalImage, blogImageOrigin).href
    : undefined;

  const openGraph: OpenGraph = {
    title,
    description,
    siteName: "ALROCK Blog",
    tags,
    images: imageUrl,
    type: "article",
    locale: locale,
  };

  return {
    title: `${title} - ALROCK Blog`,
    description,
    keywords: tags,
    openGraph,
    robots: {
      index: true,
      follow: true,
    },
    twitter: {
      title,
      images: imageUrl,
    },
    publisher: "412ock",
    alternates: {
      canonical: `https://412ock.dev/${locale}/post/${category}/${slug}`,
    },
  };
}

export default async function PostPage({ params }: Props) {
  const { locale, category, slug } = await params;
  const { id, title, published, content, originalImage, tags } =
    await getPostDetailed(locale, category, slug);

  const books = category === "book" ? await getPostBooks(id) : [];

  return (
    <article className="flex justify-center">
      <div className="w-full lg:w-256 p-8">
        <div className="text-center">
          <Link href={`/${locale}/list/${category}`}>Go to Board</Link>
        </div>
        <div className="w-full flex flex-wrap gap-1 my-2">
          {tags ? (
            tags.map((tag, idx) => <Badge key={idx}>{tag}</Badge>)
          ) : (
            <></>
          )}
        </div>
        <h1 className="text-center font-bold text-4xl py-4">{title}</h1>
        <p className="text-center">
          {dayjs(published).format("MMMM DD, YYYY")}
        </p>
        <BookCards books={books} />
        <Separator className="my-4" />
        {originalImage ? (
          <ResponsiveImage src={originalImage} alt={title} />
        ) : null}
        <div dangerouslySetInnerHTML={{ __html: content }}></div>
      </div>
    </article>
  );
}
