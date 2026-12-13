import type { PostList } from "@/api/post";

export type HomePost = Pick<
  PostList,
  "slug" | "title" | "category" | "thumbnail"
>;

export function selectHomePosts(
  posts: HomePost[],
  random: () => number = Math.random,
): HomePost[] {
  const unique = new Map(
    posts.map((post) => [`${post.category}/${post.slug}`, post]),
  );
  const shuffled = [...unique.values()];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled.slice(0, 30);
}

export function splitHomePosts(posts: HomePost[], count: number): HomePost[][] {
  const columns: HomePost[][] = Array.from(
    { length: Math.min(Math.max(1, count), posts.length) },
    () => [],
  );
  posts.forEach((post, index) => columns[index % columns.length].push(post));
  return columns;
}
