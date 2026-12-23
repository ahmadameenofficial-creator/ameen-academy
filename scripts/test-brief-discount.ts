// npx tsx scripts/test-brief-discount.ts
import assert from "node:assert/strict";
import { alignDiscount } from "../src/lib/brief/discount";
const make = (keyMessage: string, ...headlines: string[]) => ({ keyMessage, campaign: { theme: "", hashtag: "", posts: headlines.map((headline) => ({ role: "", headline, subline: "", cta: "" })) } });
const heads = (d: ReturnType<typeof make>) => alignDiscount(d).campaign.posts.map((p) => p.headline);
assert.deepEqual(heads(make("خصم 25% على أول طلب", "مش أي سمك", "خصم 20% على أول أوردر")), ["مش أي سمك", "خصم 25% على أول أوردر"]);
assert.deepEqual(heads(make("خصم 25%", "20%", "30%")), ["20%", "30%"], "خصم متدرّج");
assert.deepEqual(heads(make("افتتاح", "خصم 20%")), ["خصم 20%"], "الرسالة من غير رقم");
assert.equal(alignDiscount({ keyMessage: "خصم 25%" }).keyMessage, "خصم 25%");
console.log("ok");
