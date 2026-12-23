// npx tsx scripts/test-watch-tracker.ts
import assert from "node:assert/strict";
import { readPlayerMessage, WatchTracker } from "../src/lib/watch-tracker";

const play = (t: WatchTracker, from: number, to: number, step = 0.25) => { for (let s = from; s <= to; s += step) t.update(s, 300); };

const normal = new WatchTracker(); play(normal, 0, 239);
assert.equal(normal.isComplete, false); play(normal, 239, 241); assert.equal(normal.isComplete, true, "80%");

const fast = new WatchTracker(); play(fast, 0, 245, 2); assert.equal(fast.isComplete, true, "سرعة 2x");

const skip = new WatchTracker(); play(skip, 0, 5); play(skip, 280, 300);
assert.equal(skip.isComplete, false, "التقديم للآخر مبيتحسبش"); assert.equal(skip.resumeAt, 0);

const loop = new WatchTracker(); for (let i = 0; i < 10; i++) { loop.update(0, 300); play(loop, 0, 30); }
assert.equal(loop.session, 30, "الإعادة مبتتحسبش مرتين");

const resumed = new WatchTracker(200); resumed.update(200, 300); assert.equal(resumed.isComplete, false, "مجرد الفتح مبيكملش");
play(resumed, 200, 241); assert.equal(resumed.isComplete, true, "تكملة من زيارة قبلها");

const redo = new WatchTracker(290); play(redo, 0, 20); assert.equal(redo.isComplete, false, "لغى الإكمال وبيعيده");

assert.deepEqual(readPlayerMessage('{"event":"infoDelivery","info":{"currentTime":4.5}}'), { time: 4.5, duration: undefined });
assert.deepEqual(readPlayerMessage('{"context":"player.js","event":"timeupdate","value":{"seconds":7,"duration":60}}'), { time: 7, duration: 60 });
for (const bad of ["x", null, 5, "{}", '{"event":"infoDelivery","info":null}', { event: "onReady" }]) assert.equal(readPlayerMessage(bad), null);
console.log("ok");
