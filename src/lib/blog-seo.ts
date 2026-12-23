/** العناوين الفرعية (##) في المقال — للفهرس */
export function articleHeadings(content: string) {
  return content.split("\n").flatMap((line, index) => {
    const text = line.trim();
    return text.startsWith("## ") ? [{ id: "h-" + index, text: clean(text.slice(3)) }] : [];
  });
}

/** أي عنوان بينتهي بعلامة استفهام + أول فقرة تحته = سؤال وجواب (FAQ) */
export function articleFaqs(content: string) {
  const lines = content.split("\n").map((l) => l.trim());
  return lines.flatMap((line, i) => {
    const heading = line.match(/^#{2,3}\s+(.+[؟?])$/);
    if (!heading) return [];
    const answer = lines.slice(i + 1).find(Boolean);
    return answer && !answer.startsWith("#") ? [{ q: clean(heading[1]), a: clean(answer) }] : [];
  });
}

function clean(text: string) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/^[-*>\d.]+\s+/, "").replace(/[*`]/g, "").trim();
}
