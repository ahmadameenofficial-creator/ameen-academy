import assert from "node:assert/strict";
import { allowsYouTubeLesson, readYouTubeVideoId, youtubeLessonLinks, YOUTUBE_FREE_COURSE_SLUG } from "../src/lib/lesson-youtube";

const id = "Ab0_cdEf-89";
for (const link of [
  id,
  `  https://www.youtube.com/watch?v=${id}&t=40  `,
  `https://m.youtube.com/watch?v=${id}`,
  `https://youtu.be/${id}?si=shared`,
  `https://www.youtube.com/shorts/${id}`,
  `https://www.youtube.com/live/${id}`,
  `https://www.youtube-nocookie.com/embed/${id}`,
]) assert.equal(readYouTubeVideoId(link), id);
for (const link of [
  "", "https://www.youtube.com/playlist?list=anything",
  `https://youtube.com.evil.test/watch?v=${id}`,
  `https://www.youtube.com@evil.test/watch?v=${id}`,
  `https://evil@www.youtube.com/watch?v=${id}`,
  `http://youtu.be/${id}`,
  `javascript:${id}`,
  `https://youtu.be:9000/${id}`,
  `https://www.youtube.com/watch?v=${id}&v=${id}`,
  `https://youtu.be/${id}/child`,
  `https://youtu.be/${id}%22`,
]) assert.equal(readYouTubeVideoId(link), null, link);
assert.equal(allowsYouTubeLesson({ slug: YOUTUBE_FREE_COURSE_SLUG, price: 0 }), true);
assert.equal(allowsYouTubeLesson({ slug: YOUTUBE_FREE_COURSE_SLUG, price: 9900 }), false);
assert.equal(allowsYouTubeLesson({ slug: "another-free-course", price: 0 }), false);
assert.equal(youtubeLessonLinks(id, 95.8)?.embed, `https://www.youtube-nocookie.com/embed/${id}?rel=0&start=95`);
assert.equal(youtubeLessonLinks("untrusted/path", 95), null);
assert.equal(youtubeLessonLinks(id, -5)?.watch, `https://www.youtube.com/watch?v=${id}`);
console.log("YouTube link validation, source scope and embed parameters passed.");
