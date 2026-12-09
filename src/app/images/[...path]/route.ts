import { storageImagePrefix } from "@/lib/blog-images";

export const runtime = "nodejs";

type Context = { params: Promise<{ path: string[] }> };
const imageTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "image/bmp",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/svg+xml",
]);

function failure(status: number) {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

async function serveImage(request: Request, { params }: Context) {
  const { path } = await params;
  // Next decodes route parameters. Reject traversal, encoded separators, and
  // control characters before constructing a URL on the fixed storage origin.
  if (
    !path?.length ||
    path.join("/").length > 2048 ||
    path.some(
      (part) =>
        !part ||
        part === "." ||
        part === ".." ||
        /[/\\%\x00-\x1f\x7f]/.test(part),
    )
  ) {
    return failure(400);
  }

  const upstreamUrl = new URL(
    path.map(encodeURIComponent).join("/"),
    storageImagePrefix,
  );
  const version = new URL(request.url).searchParams.get("v");
  if (version) upstreamUrl.searchParams.set("v", version);

  try {
    const upstream = await fetch(upstreamUrl, {
      method: request.method === "HEAD" ? "HEAD" : "GET",
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    if (!upstream.ok) {
      await upstream.body?.cancel();
      return failure([400, 404].includes(upstream.status) ? 404 : 502);
    }

    const contentType = upstream.headers
      .get("Content-Type")
      ?.split(";")[0]
      .trim()
      .toLowerCase();
    if (!contentType || !imageTypes.has(contentType)) {
      await upstream.body?.cancel();
      return failure(502);
    }

    // Construct a new header allowlist: never forward upstream robots directives,
    // cookies, or authentication headers. Cache successful images at the CDN.
    return new Response(request.method === "HEAD" ? null : upstream.body, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control":
          "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    return failure(
      error instanceof Error && error.name === "TimeoutError" ? 504 : 502,
    );
  }
}

export const GET = serveImage;
export const HEAD = serveImage;
