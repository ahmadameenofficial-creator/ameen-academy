// قالب الإيميل — بيتستخدم في المعاينة وفي الإرسال الفعلي بنفس الشكل
export const EMAIL_DESIGNS = ["classic", "banner", "letter"] as const;
export type EmailDesign = (typeof EMAIL_DESIGNS)[number];

/** كارت لمحتوى من الموقع: مقال أو كورس أو بريف */
export interface EmailItem {
  title: string;
  text: string;
  url: string;
  image: string; // فاضي = كارت من غير صورة
}

export interface EmailFile {
  name: string;
  url: string;
  size: number;
}

export interface CampaignContent {
  subject: string;
  preview: string;
  body: string; // سطر فاضي = فقرة جديدة، "- " = نقطة
  buttonText: string; // فاضي = من غير زرار
  buttonUrl: string;
  design?: EmailDesign;
  hero?: string; // صورة أول الإيميل في شكل "بصورة"، فاضي = من غير صورة
  items?: EmailItem[];
  files?: EmailFile[];
  protect?: boolean; // كل PDF بيوصل نسخة عليها إيميل المستلم
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"'{}]/g, (c) => `&#${c.charCodeAt(0)};`);

export function fileSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const ASSETS = "https://ameen.academy/images/email";

/** صور جاهزة لأول الإيميل */
export const EMAIL_HEROES = [
  { url: `${ASSETS}/course.jpg`, label: "الكورس" },
  { url: `${ASSETS}/article.jpg`, label: "مقال" },
  { url: `${ASSETS}/brief.jpg`, label: "بريف" },
  { url: `${ASSETS}/library.jpg`, label: "المكتبة" },
  { url: `${ASSETS}/book-red.jpg`, label: "كتاب هدية" },
];

// Gmail مش بيحمّل خطوط من بره، فبعد خط الموقع بنرتّب أحسن خط عربي موجود على كل جهاز
const FONT = "font-family:'IBM Plex Sans Arabic','SF Arabic',-apple-system,'Segoe UI','Noto Sans Arabic',Roboto,Tahoma,Arial,sans-serif;";
const INK = "#1d1029";
const TEXT = "#453b50";
const MUTED = "#766c80";
const LINE = "#ece6f2";

const fontFace = (weight: number, file: string) =>
  `@font-face{font-family:'IBM Plex Sans Arabic';font-weight:${weight};src:url(https://ameen.academy/fonts/IBMPlexSansArabic-${file}.ttf) format('truetype');}`;

const table = (rows: string, style = "") =>
  `<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;${style}">${rows}</table>`;

function heading(text: string, color = INK) {
  return `<h1 style="margin:0;color:${color};${FONT}font-size:26px;font-weight:700;line-height:1.5;">${escapeHtml(text)}</h1>`;
}

function signature(lines: string[]) {
  return table(
    `<tr>
      <td width="56" style="padding:20px 0 0;border-top:1px solid ${LINE};"><img src="${ASSETS}/ahmed.jpg" alt="" width="56" height="56" style="display:block;border-radius:28px;" /></td>
      <td style="padding:20px 14px 0 0;border-top:1px solid ${LINE};text-align:right;${FONT}">
        <span style="color:${INK};font-size:16px;font-weight:700;line-height:1.6;">${escapeHtml(lines[0])}</span>
        ${lines.slice(1).map((l) => `<br /><span style="color:${MUTED};font-size:14px;line-height:1.6;">${escapeHtml(l)}</span>`).join("")}
      </td>
    </tr>`,
    "margin:28px 0 0;",
  );
}

function bullets(lines: string[]) {
  const rows = lines
    .map(
      (l) => `<tr>
        <td width="24" valign="top" style="padding:12px 0 0;"><div style="width:8px;height:8px;border-radius:4px;background:#A002FF;font-size:0;line-height:0;">&nbsp;</div></td>
        <td style="padding:0 0 8px;color:${TEXT};${FONT}font-size:17px;line-height:1.8;text-align:right;">${escapeHtml(l.slice(2))}</td>
      </tr>`,
    )
    .join("");
  return table(rows, "margin:0 0 14px;");
}

function itemCard(item: EmailItem) {
  const url = escapeHtml(item.url);
  return table(
    `${item.image ? `<tr><td><a href="${url}"><img src="${escapeHtml(item.image)}" alt="" width="536" style="display:block;width:100%;height:auto;border-radius:19px 19px 0 0;" /></a></td></tr>` : ""}
    <tr><td style="padding:18px 20px 20px;text-align:right;${FONT}">
      <a href="${url}" style="color:${INK};font-size:19px;font-weight:700;line-height:1.6;text-decoration:none;">${escapeHtml(item.title)}</a>
      ${item.text ? `<p style="margin:6px 0 0;color:${TEXT};font-size:15px;line-height:1.8;">${escapeHtml(item.text)}</p>` : ""}
      <p style="margin:12px 0 0;"><a href="${url}" style="color:#8501DC;font-size:15px;font-weight:700;text-decoration:underline;">افتح</a></p>
    </td></tr>`,
    `margin:8px 0 16px;border:1px solid ${LINE};border-radius:20px;`,
  );
}

function fileLink(file: EmailFile) {
  return table(
    `<tr>
      <td style="padding:14px 18px;text-align:right;color:${INK};${FONT}font-size:15px;font-weight:700;line-height:1.6;">${escapeHtml(file.name)}<br /><span style="color:${MUTED};font-size:13px;font-weight:400;"><bdi>${fileSize(file.size)}</bdi></span></td>
      <td width="70" style="padding:14px 0 14px 18px;text-align:left;${FONT}"><a href="${escapeHtml(file.url)}?download=1" style="color:#8501DC;font-size:15px;font-weight:700;">تحميل</a></td>
    </tr>`,
    `margin:0 0 10px;border:1px solid ${LINE};border-radius:20px;`,
  );
}

/**
 * unsubscribeUrl = null للرسايل اللي رايحة لناس ملهمش حساب.
 * fileLinks = true لما الملفات تتحط روابط تحميل جوه الإيميل بدل مرفقات (الإرسال للكل).
 */
export function renderCampaignHtml(c: CampaignContent, unsubscribeUrl: string | null, fileLinks = false) {
  const design = c.design ?? "classic";
  const paragraphs = c.body
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  // آخر فقرة لو بتبدأ باسم أحمد بتبقى توقيع بصورته
  const last = paragraphs.at(-1)?.split("\n") ?? [];
  const signed = paragraphs.length > 1 && last.length <= 3 && /^أحمد أمين$/.test(last[0].trim());
  if (signed) paragraphs.pop();

  const blocks = paragraphs
    .map((block) => {
      const lines = block.split("\n");
      return lines.every((l) => l.startsWith("- "))
        ? bullets(lines)
        : `<p style="margin:0 0 20px;color:${TEXT};${FONT}font-size:17px;line-height:1.9;">${lines.map(escapeHtml).join("<br />")}</p>`;
    })
    .join("");

  const button = c.buttonText && c.buttonUrl
    ? `<table role="presentation" dir="rtl" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 8px;"><tr><td bgcolor="#A002FF" style="border-radius:28px;">
        <a href="${escapeHtml(c.buttonUrl)}" style="display:inline-block;padding:15px 34px;color:#ffffff;${FONT}font-size:17px;font-weight:700;line-height:1.4;text-decoration:none;border-radius:28px;">${escapeHtml(c.buttonText)}</a>
      </td></tr></table>`
    : "";
  const content = [
    blocks,
    ...(c.items ?? []).map(itemCard),
    ...(fileLinks ? (c.files ?? []).map(fileLink) : []),
    button,
    signed ? signature(last) : "",
  ].join("");

  const logo = (white = false) =>
    `<a href="https://ameen.academy"><img src="${ASSETS}/logo${white ? "-white" : ""}.png" alt="أكاديمية أمين" width="82" height="56" style="display:block;color:${white ? "#ffffff" : "#A002FF"};${FONT}font-size:16px;font-weight:700;" /></a>`;
  const pad = "padding:32px;";

  const main = {
    classic: `<tr><td style="padding:24px 32px;">${logo()}</td></tr>
      ${c.hero ? `<tr><td style="padding:0 16px;"><img src="${escapeHtml(c.hero)}" alt="" width="568" style="display:block;width:100%;height:auto;border-radius:24px;" /></td></tr>` : ""}
      <tr><td style="${c.hero ? pad : "padding:8px 32px 32px;"}text-align:right;">${heading(c.subject)}<div style="height:18px;line-height:18px;font-size:0;">&nbsp;</div>${content}</td></tr>`,
    banner: `<tr><td style="padding:16px 16px 0;">${table(`<tr><td bgcolor="#8501DC" style="padding:28px 24px 32px;border-radius:24px;text-align:right;">${logo(true)}<div style="height:28px;line-height:28px;font-size:0;">&nbsp;</div>${heading(c.subject, "#ffffff")}</td></tr>`)}</td></tr>
      <tr><td style="${pad}text-align:right;">${content}</td></tr>`,
    letter: `<tr><td style="padding:24px 32px;">${logo()}</td></tr><tr><td style="padding:8px 32px 32px;text-align:right;">${content}</td></tr>`,
  }[design];

  const link = (href: string, label: string) => `<a href="${href}" style="color:${MUTED};text-decoration:underline;">${label}</a>`;
  const footer = `${link("https://ameen.academy/courses", "الكورسات")} &nbsp;&nbsp; ${link("https://ameen.academy/blog", "المدونة")} &nbsp;&nbsp; ${link("https://ameen.academy/brief", "البريفات")}<br />
      ${unsubscribeUrl ? `وصلك الإيميل ده عشان عندك حساب على أكاديمية أمين. ${link(unsubscribeUrl, "إلغاء الاشتراك")}` : "أكاديمية أمين"}`;

  // الإرسال للكل بيبعت السطر ده لـ Resend لوحده، وهنا بنحطه مخفي أول الرسالة
  const preheader = !fileLinks && c.preview ? `<div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(c.preview)}</div>` : "";

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width" />
  <meta name="color-scheme" content="light" />
  <title>${escapeHtml(c.subject)}</title>
  <style>@media screen{${fontFace(400, "Regular")}${fontFace(700, "Bold")}}</style>
</head>
<body style="margin:0;padding:0;background:#f5f2f8;">
  ${preheader}<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f5f2f8"><tr><td align="center" style="padding:24px 12px;">
    <div style="max-width:600px;margin:0 auto;">
      ${table(main, "background:#ffffff;border-radius:32px;overflow:hidden;")}
      <p style="margin:24px 0 0;color:${MUTED};${FONT}font-size:13px;line-height:2;text-align:center;">
        ${footer}
      </p>
    </div>
  </td></tr></table>
</body>
</html>`;
}
