import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
function loadTs(relativePath, dependencies = {}) {
  const source = readFileSync(new URL(relativePath, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const module = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (name) => dependencies[name] ?? require(name),
    module,
    module.exports,
  );
  return module.exports;
}
const images = loadTs("../src/lib/blog-images.ts");
const route = loadTs("../src/app/images/[...path]/route.ts", {
  "@/lib/blog-images": images,
});
const context = (path = ["example", "thumbnail.webp"]) => ({
  params: Promise.resolve({ path }),
});
const request = (method = "GET") =>
  new Request(
    "https://www.412ock.dev/images/example/thumbnail.webp?v=123&other=ignored",
    { method },
  );

test("maps only our public images, preserving cache version and other sources", () => {
  assert.equal(
    images.toBlogImageUrl(
      `${images.storageImagePrefix}example/thumbnail.webp?v=123&other=ignored`,
    ),
    "/images/example/thumbnail.webp?v=123",
  );
  for (const url of [
    "https://example.com/pic.jpg",
    "https://evil.test/storage/v1/object/public/blog-contents/images/pic.jpg",
    "/images/example/thumbnail.webp",
    images.storageImagePrefix.replace("blog-contents", "other") + "pic.jpg",
  ]) {
    assert.equal(images.toBlogImageUrl(url), url);
  }
  assert.equal(images.toBlogImageUrl(null), undefined);
});

test("streams the image without upstream indexing restrictions or cookies", async (t) => {
  const bytes = new Uint8Array([1, 2, 3]);
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(bytes, {
        headers: {
          "Content-Type": "image/webp",
          "X-Robots-Tag": "none",
          "Set-Cookie": "secret=value",
        },
      }),
  );
  const response = await route.GET(request(), context());
  assert.equal(response.status, 200);
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes);
  assert.equal(response.headers.get("X-Robots-Tag"), null);
  assert.equal(response.headers.get("Set-Cookie"), null);
  assert.equal(response.headers.get("Content-Type"), "image/webp");
  assert.match(response.headers.get("Cache-Control"), /s-maxage=3600/);
  assert.equal(
    String(mock.mock.calls[0].arguments[0]),
    `${images.storageImagePrefix}example/thumbnail.webp?v=123`,
  );
  assert.equal(mock.mock.calls[0].arguments[1].redirect, "manual");
  assert.equal(mock.mock.calls[0].arguments[1].headers, undefined);
});

test("rejects traversal and encoded separators before contacting storage", async (t) => {
  const mock = t.mock.method(globalThis, "fetch", async () => {
    throw new Error("must not fetch");
  });
  for (const path of [
    ["..", "secret"],
    ["."],
    ["%2e%2e"],
    ["a/b"],
    ["a\\b"],
    ["bad\u0000"],
    [],
  ]) {
    assert.equal((await route.GET(request(), context(path))).status, 400);
  }
  assert.equal(mock.mock.callCount(), 0);
});

test("HEAD provides image headers without a response body", async (t) => {
  const mock = t.mock.method(
    globalThis,
    "fetch",
    async () =>
      new Response(null, {
        headers: { "Content-Type": "image/webp", "X-Robots-Tag": "none" },
      }),
  );
  const response = await route.HEAD(request("HEAD"), context());
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "");
  assert.equal(mock.mock.calls[0].arguments[1].method, "HEAD");
  assert.equal(response.headers.get("X-Robots-Tag"), null);
});

test("does not cache upstream errors, follow redirects, or serve non-images", async (t) => {
  for (const [upstream, expected] of [
    [new Response(null, { status: 400 }), 404],
    [new Response(null, { status: 404 }), 404],
    [new Response(null, { status: 500 }), 502],
    [
      new Response(null, {
        status: 302,
        headers: { Location: "https://evil.test" },
      }),
      502,
    ],
    [
      new Response("<html>bad</html>", {
        headers: { "Content-Type": "text/html" },
      }),
      502,
    ],
  ]) {
    const mock = t.mock.method(globalThis, "fetch", async () => upstream);
    const response = await route.GET(request(), context());
    assert.equal(response.status, expected);
    assert.equal(response.headers.get("Cache-Control"), "no-store");
    mock.mock.restore();
  }
});

test("handles network failures and timeouts without leaking upstream errors", async (t) => {
  for (const [error, expected] of [
    [new Error("private error"), 502],
    [new DOMException("timeout", "TimeoutError"), 504],
  ]) {
    const mock = t.mock.method(globalThis, "fetch", async () => {
      throw error;
    });
    const response = await route.GET(request(), context());
    assert.equal(response.status, expected);
    assert.equal(await response.text(), "");
    mock.mock.restore();
  }
});

test("rewrites Markdown images without changing unrelated hosts", async () => {
  const { convertPostToHtml } = loadTs("../src/api/utils.ts", {
    "@/lib/blog-images": images,
  });
  const html = String(
    await convertPostToHtml(
      `![photo](${images.storageImagePrefix}example/photo.webp?v=123)\n\n![external](https://example.com/photo.png)`,
    ),
  );
  assert.match(html, /src="\/images\/example\/photo.webp\?v=123"/);
  assert.match(html, /src="https:\/\/example.com\/photo.png"/);
});
