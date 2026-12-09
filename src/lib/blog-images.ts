export const blogImageOrigin = "https://www.412ock.dev";
export const storageImagePrefix =
  "https://rpghzgqushnkznqrdbeq.supabase.co/storage/v1/object/public/blog-contents/images/";

export function toBlogImageUrl(value: string | null | undefined) {
  if (!value) return undefined;

  try {
    const url = new URL(value);
    const prefix = new URL(storageImagePrefix);
    if (
      url.origin !== prefix.origin ||
      !url.pathname.startsWith(prefix.pathname)
    ) {
      return value;
    }

    // Keep the editor's cache version; do not forward arbitrary query options.
    const version = url.searchParams.get("v");
    const query = version ? `?${new URLSearchParams({ v: version })}` : "";
    return `/images/${url.pathname.slice(prefix.pathname.length)}${query}`;
  } catch {
    return value;
  }
}
