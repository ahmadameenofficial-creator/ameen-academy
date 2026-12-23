export const BLOG_TOPICS = [
  { key: "design", label: "تصميم", categories: ["تصميم"], tags: [] },
  { key: "freelance", label: "فريلانس", categories: ["فريلانس"], tags: [] },
  { key: "skills", label: "مهارات", categories: ["مهارات"], tags: [] },
  { key: "ai", label: "ذكاء اصطناعي", categories: ["AI", "Claude", "Codex", "GPT Image"], tags: [] },
  { key: "tools", label: "أدوات", categories: ["أدوات"], tags: [] },
  { key: "claude", label: "Claude", categories: ["Claude"], tags: ["Claude", "claude", "Claude Design"] },
  { key: "codex", label: "Codex", categories: ["Codex"], tags: ["Codex", "codex"] },
  { key: "images", label: "GPT Image", categories: ["GPT Image"], tags: ["GPT Image", "GPT Image 2", "GPT Image 2.6", "ChatGPT Images"] },
] as const;

export const BLOG_CATEGORIES = ["مهارات", "AI", "Claude", "Codex", "GPT Image", "فريلانس", "تصميم", "أدوات"] as const;
export const BLOG_FEED_CACHE_TAG = "public-blog-feed";
