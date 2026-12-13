import { getHomePosts } from "@/api/posts.service";
import HomePostColumns from "@/components/home/home-post-columns";
import type { HomePost } from "@/lib/home-posts";

export const dynamic = "force-dynamic";

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  let posts: HomePost[] = [];
  let failed = false;
  try {
    posts = await getHomePosts(locale);
  } catch {
    failed = true;
  }
  return <HomePostColumns posts={posts} failed={failed} locale={locale} />;
}
