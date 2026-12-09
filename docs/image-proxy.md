# Blog image URLs

Supabase Storage remains the image store. The blog maps public images in its `blog-contents/images/` directory to `/images/...` at render time, including post details, list thumbnails, Markdown image elements, Open Graph and Twitter images. Stored URLs and uploaded files do not change. Other image hosts and buckets remain unchanged.

`src/app/images/[...path]/route.ts` fetches only from the fixed public storage prefix, rejects traversal and encoded separators, and refuses redirects and non-image responses. It serves image bytes with an explicit response-header allowlist, omitting upstream `X-Robots-Tag` and cookies. SVGs are served with a sandbox content security policy. No service-role keys or caller credentials are forwarded.

Successful images use a five-minute browser cache, one-hour CDN cache and one-day stale-while-revalidate window. The editor's `v` query is preserved for cache busting; use a new version or revision path when replacing image bytes. Errors are not cached. `/images` is excluded from locale middleware, including extensionless object names.

Run `pnpm test:images`, `pnpm lint`, and `pnpm build`. After deploying, verify a public `/images/...` GET/HEAD returns image content with no `X-Robots-Tag: none`, no login/locale redirect, and that post image metadata uses an absolute blog URL. DNS changes and Supabase Custom Domain add-ons are not required. Hosting and storage traffic still count toward their existing usage limits. Search-result image display remains Google's decision.
