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

const { selectHomePosts, splitHomePosts } = loadTs("../src/lib/home-posts.ts");
const post = (slug, category = "development") => ({
  slug,
  category,
  title: slug,
});

test("samples at most 30 unique post routes without mutating the input", () => {
  const posts = Array.from({ length: 45 }, (_, i) => post(`post-${i}`));
  posts.push(post("post-0"));
  const original = posts.slice();
  const selected = selectHomePosts(posts, () => 0);
  assert.equal(selected.length, 30);
  assert.equal(
    new Set(selected.map((p) => `${p.category}/${p.slug}`)).size,
    30,
  );
  assert.deepEqual(posts, original);
  assert.notDeepEqual(selected, posts.slice(0, 30));
});

test("retains small collections and distinct categories sharing a slug", () => {
  assert.deepEqual(selectHomePosts([]), []);
  const first = post("same");
  assert.deepEqual(selectHomePosts([first]), [first]);
  assert.equal(selectHomePosts([first, post("same", "book")]).length, 2);
});

test("responsive repartition preserves every selected route and balances columns", () => {
  const selected = selectHomePosts(
    Array.from({ length: 29 }, (_, i) => post(`${i}`)),
  );
  for (const count of [1, 2, 3]) {
    const columns = splitHomePosts(selected, count);
    assert.equal(columns.length, count);
    assert.equal(new Set(columns.flat()).size, selected.length);
    assert.ok(
      Math.max(...columns.map((c) => c.length)) -
        Math.min(...columns.map((c) => c.length)) <=
        1,
    );
    assert.deepEqual(
      columns[0],
      selected.filter((_, i) => i % count === 0),
    );
  }
});

test("does not create empty columns for empty or small collections", () => {
  assert.deepEqual(splitHomePosts([], 3), []);
  assert.deepEqual(splitHomePosts([post("a")], 3), [[post("a")]]);
  assert.equal(splitHomePosts([post("a"), post("b")], 3).length, 2);
});
