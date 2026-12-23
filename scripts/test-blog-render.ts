// npx tsx scripts/test-blog-render.ts
import assert from "node:assert/strict";
import { renderContent } from "../src/lib/blog-render";
import { safePath } from "../src/lib/safe-path";
const html = renderContent("- نقطة\n| الشركة | المرتب |\n|---|---|\n| صغيرة | 4,000 — 7,000 |\n| <b>x</b> | **1** |\n\nفقرة\n## عنوان");
assert.equal((html.match(/<table/g) ?? []).length, 1);
assert.equal((html.match(/<tr/g) ?? []).length, 3);
assert.ok(html.includes("</ul><div") && !html.includes("|") && !html.includes("---") && !html.includes("<b>"));
assert.ok(html.includes('id="h-7"'), "فهرس العناوين ثابت");
for (const bad of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "/\t/evil.com", "", null]) assert.equal(safePath(bad, "/start"), "/start", String(bad));
assert.equal(safePath("/offline/claim?code=1", "/x"), "/offline/claim?code=1");
console.log("ok");
