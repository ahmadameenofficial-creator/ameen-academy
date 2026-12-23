// قالب الإيميل الجماعي — بيتستخدم في المعاينة وفي الإرسال الفعلي بنفس الشكل
export interface CampaignContent {
  subject: string;
  preview: string;
  body: string; // سطر فاضي = فقرة جديدة، "- " = نقطة
  buttonText: string;
  buttonUrl: string;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"'{}]/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderCampaignHtml(c: CampaignContent, unsubscribeUrl: string) {
  const blocks = c.body
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split("\n");
      if (lines.every((l) => l.startsWith("- "))) {
        const items = lines
          .map((l) => `<li style="margin:0 0 8px;">${escapeHtml(l.slice(2))}</li>`)
          .join("");
        return `<ul style="margin:0 0 20px;padding:0 20px 0 0;color:#333;font-size:16px;line-height:1.8;">${items}</ul>`;
      }
      return `<p style="margin:0 0 20px;color:#333;font-size:16px;line-height:1.9;">${lines.map(escapeHtml).join("<br />")}</p>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<body style="margin:0;padding:0;background:#faf9ff;">
  <div dir="rtl" style="font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;max-width:600px;margin:0 auto;padding:32px 16px;text-align:right;">
    <div style="background:#ffffff;border-radius:16px;padding:32px 24px;">
      <p style="margin:0 0 24px;color:#A002FF;font-size:20px;font-weight:700;">أكاديمية أمين</p>
      ${blocks}
      <p style="margin:28px 0;text-align:center;">
        <a href="${escapeHtml(c.buttonUrl)}" style="background:#A002FF;color:#ffffff;padding:14px 36px;border-radius:12px;text-decoration:none;font-size:16px;font-weight:600;display:inline-block;">${escapeHtml(c.buttonText)}</a>
      </p>
    </div>
    <p style="margin:20px 0 0;color:#888;font-size:12px;line-height:1.8;text-align:center;">
      وصلك الإيميل ده عشان عندك حساب على ameen.academy<br />
      <a href="${unsubscribeUrl}" style="color:#888;">إلغاء الاشتراك</a>
    </p>
  </div>
</body>
</html>`;
}
