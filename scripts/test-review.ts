// npx tsx scripts/test-review.ts
import assert from "node:assert/strict";
import { firstName, reviewSchema, REVIEW_MAX } from "../src/lib/review";

assert.equal(firstName("Ahmed Mohamed Ali"), "Ahmed");
assert.equal(firstName("عبد الرحمن حسن"), "عبد الرحمن");
assert.equal(firstName("  "), "طالب");
assert.equal(firstName(null), "طالب");
assert.deepEqual(reviewSchema.parse({ rating: 5, comment: "   " }), { rating: 5, comment: null }, "كلام فاضي = نجوم بس");
for (const bad of [{ rating: 0, comment: "" }, { rating: 6, comment: "" }, { rating: 4.5, comment: "" }, { rating: 5, comment: "x".repeat(REVIEW_MAX + 1) }, null])
  assert.equal(reviewSchema.safeParse(bad).success, false);
console.log("ok");
