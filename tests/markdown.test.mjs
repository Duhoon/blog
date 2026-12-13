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
const { convertPostToHtml } = loadTs("../src/api/utils.ts", {
  "@/lib/blog-images": images,
});

test("renders inline math as MathML while preserving surrounding text", async () => {
  const html = String(await convertPostToHtml("Before $x^2 + y^2$ after."));
  assert.match(html, /Before /);
  assert.match(html, /<math[\s>]/);
  assert.match(html, /<msup>/);
  assert.match(html, / after\./);
  assert.doesNotMatch(html, /katex-error/);
});

test("renders display fractions and matrices as MathML", async () => {
  for (const [formula, tag] of [
    [String.raw`\frac{1}{2}`, "mfrac"],
    [String.raw`\begin{pmatrix}1 & 2 \\ 3 & 4\end{pmatrix}`, "mtable"],
  ]) {
    const html = String(await convertPostToHtml(`$$\n${formula}\n$$`));
    assert.match(html, /display="block"/);
    assert.ok(html.includes(`<${tag}`), html);
    assert.doesNotMatch(html, /katex-error/);
  }
});

test("invalid formulas remain readable without stopping Markdown rendering", async () => {
  const html = String(
    await convertPostToHtml(String.raw`$\frac{1}{$` + "\n\nStill readable."),
  );
  assert.match(html, /katex-error/);
  assert.match(html, /Still readable/);
});

test("math trust restrictions do not emit active links", async () => {
  const html = String(
    await convertPostToHtml(String.raw`$\href{javascript:alert(1)}{click}$`),
  );
  assert.doesNotMatch(html, /<a[\s>]/);
  assert.doesNotMatch(html, /href="javascript:/);
});
