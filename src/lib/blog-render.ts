// تحويل محتوى المقال (Markdown مبسّط) لـ HTML آمن
export function renderContent(content: string) {
  const lines = content.split("\n");
  let inList = false;
  let listType = "ul" as string;

  const html = lines
    .map((line, i) => {
      const trimmed = line.trim();

      // بداية أو نهاية قائمة
      const isBullet = trimmed.startsWith("- ") || trimmed.startsWith("* ");
      const isOrdered = /^\d+\.\s/.test(trimmed);
      const isListItem = isBullet || isOrdered;

      let prefix = "";
      let suffix = "";

      if (isListItem && !inList) {
        listType = isOrdered ? "ol" : "ul";
        prefix = listType === "ol" ? '<ol class="list-decimal pr-6 space-y-2 my-4">' : '<ul class="list-disc pr-6 space-y-2 my-4">';
        inList = true;
      } else if (!isListItem && inList) {
        suffix = listType === "ol" ? "</ol>" : "</ul>";
        inList = false;
      }

      // جدول: الصفوف اللي ورا بعض بتترسم مرة واحدة عند أول صف
      if (isTableRow(trimmed)) {
        if (i > 0 && isTableRow(lines[i - 1].trim())) return "";
        const rows: string[] = [];
        for (let j = i; j < lines.length && isTableRow(lines[j].trim()); j++) rows.push(lines[j].trim());
        return suffix + renderTable(rows);
      }

      // Headings
      if (trimmed.startsWith("### ")) {
        const text = applyInline(trimmed.slice(4));
        return `${suffix}<h3 class="text-lg md:text-xl font-bold text-foreground mt-10 mb-4">${text}</h3>`;
      }
      if (trimmed.startsWith("## ")) {
        const text = applyInline(trimmed.slice(3));
        return `${suffix}<h2 id="h-${i}" class="scroll-mt-24 text-xl md:text-2xl font-bold text-foreground mt-12 mb-5 pb-3 border-b border-border">${text}</h2>`;
      }
      if (trimmed.startsWith("# ")) {
        const text = applyInline(trimmed.slice(2));
        // عنوان الصفحة هو الـH1 الوحيد
        return `${suffix}<h2 class="text-2xl md:text-3xl font-bold text-foreground mt-12 mb-6">${text}</h2>`;
      }

      // Blockquote
      if (trimmed.startsWith("> ")) {
        const text = applyInline(trimmed.slice(2));
        return `${suffix}<blockquote class="border-r-4 border-brand-500 pr-4 my-6 text-muted-foreground italic">${text}</blockquote>`;
      }

      // Horizontal rule
      if (trimmed === "---" || trimmed === "***") {
        return `${suffix}<hr class="my-8 border-border" />`;
      }

      // List items
      if (isBullet) {
        const text = applyInline(trimmed.slice(2));
        return `${prefix}<li class="text-muted-foreground leading-relaxed">${text}</li>`;
      }
      if (isOrdered) {
        const text = applyInline(trimmed.replace(/^\d+\.\s/, ""));
        return `${prefix}<li class="text-muted-foreground leading-relaxed">${text}</li>`;
      }

      // Empty line
      if (trimmed === "") {
        return suffix || "<br/>";
      }

      // Paragraph
      const text = applyInline(trimmed);
      return `${suffix}<p class="text-muted-foreground leading-[1.9] mb-4 text-base md:text-lg">${text}</p>`;
    })
    .join("\n");

  // لو كان فيه قائمة مفتوحة في الآخر
  const closingTag = inList ? (listType === "ol" ? "</ol>" : "</ul>") : "";
  return html + closingTag;
}

/** تنظيف HTML خطير — حماية من XSS */
function escapeHtml(str: string) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/** التأكد إن الرابط آمن (مفيش javascript:) */
function sanitizeUrl(url: string) {
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith("javascript:") || trimmed.startsWith("data:") || trimmed.startsWith("vbscript:")) {
    return "#";
  }
  return url;
}

function applyInline(text: string) {
  // تنظيف HTML أولاً — قبل أي تحويل
  text = escapeHtml(text);
  // Bold
  text = text.replace(/\*\*(.*?)\*\*/g, '<strong class="text-foreground font-semibold">$1</strong>');
  // Italic
  text = text.replace(/\*(.*?)\*/g, "<em>$1</em>");
  // Inline code
  text = text.replace(/`(.*?)`/g, '<code class="bg-muted px-1.5 py-0.5 rounded text-sm text-brand-600 font-mono">$1</code>');
  // Links — مع sanitize URL
  text = text.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_match, label, url) => `<a href="${sanitizeUrl(url)}" rel="noopener noreferrer" class="text-brand-600 underline underline-offset-2 hover:text-brand-700 transition-colors">${label}</a>`
  );
  return text;
}

const isTableRow = (line: string) => /^\|.+\|$/.test(line);

function renderTable(rows: string[]) {
  const cells = (row: string) => row.slice(1, -1).split("|").map((c) => applyInline(c.trim()));
  const divider = /^\|[\s:|-]+\|$/;
  const hasHead = rows.length > 1 && divider.test(rows[1]);
  const body = rows.slice(hasHead ? 1 : 0).filter((row) => !divider.test(row));
  const th = 'class="px-4 py-3 text-right font-bold text-foreground"';
  const head = hasHead ? `<thead class="bg-muted"><tr>${cells(rows[0]).map((c) => `<th scope="col" ${th}>${c}</th>`).join("")}</tr></thead>` : "";
  const trs = body
    .map((row) => `<tr class="border-t border-border">${cells(row).map((c, k) => (k === 0 ? `<th scope="row" ${th}>${c}</th>` : `<td class="px-4 py-3 text-muted-foreground">${c}</td>`)).join("")}</tr>`)
    .join("");
  return `<div class="my-6 overflow-x-auto rounded-xl border border-border"><table class="w-full min-w-[24rem] text-sm md:text-base">${head}<tbody>${trs}</tbody></table></div>`;
}
