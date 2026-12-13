import "server-only";

import { toBlogImageUrl } from "@/lib/blog-images";

import { notFound } from "next/navigation";
import { convertPostToHtml, getDescription } from "./utils";
import {
  PostCategoryType,
  PostList,
  PostListResult,
  PostMetadata,
} from "./post";
import { PostCategory } from "./constants";
import { supabase } from "./supabase.server";
import type { HomePost } from "@/lib/home-posts";

export async function getHomePosts(locale: string): Promise<HomePost[]> {
  const posts: HomePost[] = [];
  const batchSize = 1000;
  for (let from = 0; ; from += batchSize) {
    const { data, error } = await supabase
      .from("posts")
      .select("slug,title,category,thumbnail")
      .eq("locale", locale)
      .eq("is_published", true)
      .in("category", [...PostCategory])
      .order("published_at", { ascending: false })
      .order("category")
      .order("slug")
      .range(from, from + batchSize - 1);
    if (error) throw new Error(error.message);
    const rows = data ?? [];
    posts.push(
      ...rows.map((row) => ({
        slug: row.slug,
        title: row.title,
        category: row.category as PostCategoryType,
        thumbnail: toBlogImageUrl(row.thumbnail),
      })),
    );
    if (rows.length < batchSize) return posts;
  }
}

type PostListRow = {
  slug: string;
  title: string;
  category: PostCategoryType;
  thumbnail: string | null;
  published_at: string;
};

type PostDetailRow = PostListRow & {
  id: number;
  brief: string | null;
  content: string;
  original_image?: string | null;
};

export type PostStaticParam = {
  locale: string;
  category: PostCategoryType;
  slug: string;
};

export type PostSitemapEntry = PostStaticParam & {
  updatedAt: Date;
};

type PostRouteRow = {
  locale: string;
  category: PostCategoryType | null;
  slug: string;
  updated_at: string;
};

export async function getPostList(
  locale: string,
  category?: PostCategoryType,
  page = 1,
  limit = 6,
  searchQuery?: string,
): Promise<PostListResult> {
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  const normalizedSearchQuery = searchQuery?.trim();

  let query = supabase
    .from("posts")
    .select("slug,title,category,thumbnail,published_at", { count: "exact" })
    .eq("locale", locale)
    .eq("is_published", true)
    .not("category", "is", null)
    .order("published_at", { ascending: false })
    .range(from, to);

  if (category) {
    query = query.eq("category", category);
  }

  if (normalizedSearchQuery) {
    query = query.ilike("title", `%${normalizedSearchQuery}%`);
  }

  const { data, error, count } = await query;

  if (error) {
    throw new Error(error.message);
  }

  const metadatas = ((data ?? []) as PostListRow[]).map(mapPostListRow);

  return {
    total: count ?? metadatas.length,
    metadatas,
  };
}

export async function getPostDetailed(
  locale: string,
  category: PostCategoryType,
  slug: string,
) {
  const { data, error } = await supabase
    .from("posts")
    .select("*")
    .eq("locale", locale)
    .eq("category", category)
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    notFound();
  }

  const row = data as PostDetailRow;
  const post2html = await convertPostToHtml(row.content);
  const content = post2html.value.toString();
  const metadata = (post2html.data.frontmatter ?? {}) as Partial<PostMetadata>;

  return {
    id: row.id,
    title: row.title,
    description: await getDescription(content),
    published: new Date(row.published_at),
    tags: metadata.tags,
    content,
    originalImage: toBlogImageUrl(row.original_image ?? row.thumbnail),
  };
}

export async function getPostStaticParams(): Promise<PostStaticParam[]> {
  const rows = await getPublishedRouteRows();

  return rows.map(({ locale, category, slug }) => ({
    locale,
    category,
    slug,
  }));
}

export async function getPostSitemapEntries(): Promise<PostSitemapEntry[]> {
  const rows = await getPublishedRouteRows();

  return rows.map(({ locale, category, slug, updated_at }) => ({
    locale,
    category,
    slug,
    updatedAt: new Date(updated_at),
  }));
}

async function getPublishedRouteRows(): Promise<
  Array<PostRouteRow & { category: PostCategoryType }>
> {
  const { data, error } = await supabase
    .from("posts")
    .select("locale,category,slug,updated_at")
    .eq("is_published", true)
    .not("category", "is", null)
    .order("published_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as PostRouteRow[]).filter(
    (row): row is PostRouteRow & { category: PostCategoryType } =>
      row.category != null && isPostCategory(row.category),
  );
}

function isPostCategory(value: string): value is PostCategoryType {
  return (PostCategory as readonly string[]).includes(value);
}

function mapPostListRow(row: PostListRow): PostList {
  return {
    slug: row.slug,
    title: row.title,
    category: row.category,
    thumbnail: toBlogImageUrl(row.thumbnail),
    published: new Date(row.published_at),
  };
}
