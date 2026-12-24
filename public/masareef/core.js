// الحسابات بس، من غير أي واجهة، عشان تتجرب لوحدها. المبالغ متخزنة بالقرش عشان الكسور متغلطش
(function (root) {
  const latin = (s) => String(s).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d));

  /** "١٢٫٥" أو "1,250.75" → قرش. أي حاجة غلط → null */
  function parseAmount(text) {
    const s = latin(text).replace(/[\s٬,،]/g, "").replace("٫", ".");
    if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(s)) return null;
    const v = Math.round(Number(s) * 100);
    return v > 0 && v <= 1e10 ? v : null;
  }
  const money = (v) => (Math.abs(v) / 100).toLocaleString("en-US", { minimumFractionDigits: v % 100 ? 2 : 0, maximumFractionDigits: 2 });
  const signed = (v) => `${v < 0 ? "−" : v > 0 ? "+" : ""}${money(v)}`;
  const pad = (n) => String(n).padStart(2, "0");
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  function shiftMonth(m, by) {
    const [y, mo] = m.split("-").map(Number);
    return dayKey(new Date(y, mo - 1 + by, 1)).slice(0, 7);
  }
  function totals(list) {
    const r = { in: 0, out: 0 };
    for (const x of list) r[x.t] += x.a;
    return { ...r, net: r.in - r.out };
  }
  const inPeriod = (list, prefix) => list.filter((x) => x.d.startsWith(prefix));
  /** آخر صف في الشيت هو الأحدث، واللي لسه متبعتش فوقه */
  function byDay(list) {
    const days = new Map();
    for (const x of [...list].sort((p, q) => q.d.localeCompare(p.d) || (q.r || 1e9) - (p.r || 1e9))) days.set(x.d, [...(days.get(x.d) || []), x]);
    return [...days];
  }
  function byCategory(list) {
    const sums = new Map();
    for (const x of list) if (x.t === "out") sums.set(x.c || "من غير قسم", (sums.get(x.c || "من غير قسم") || 0) + x.a);
    return [...sums].sort((p, q) => q[1] - p[1]);
  }
  /** "07:50 PM" أو "٧:٥٠ م" → "19:50" */
  function clock(h) {
    const m = /^(\d{1,2}):(\d\d)(?::\d\d)?\s*(am|pm|ص|م)?/i.exec(latin(h || "").trim());
    if (!m) return "";
    const p = (m[3] || "").toLowerCase(), n = Number(m[1]);
    return `${pad(p === "pm" || p === "م" ? (n % 12) + 12 : p ? n % 12 : n)}:${m[2]}`;
  }
  const plusDays = (d, n) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return dayKey(x); };
  /** أسبوع مصر: من السبت للجمعة */
  function week(d) {
    const start = plusDays(d, -((new Date(`${d}T12:00:00`).getDay() + 1) % 7));
    return Array.from({ length: 7 }, (_, i) => plusDays(start, i));
  }
  /** خانات الشهر: null قبل أول يوم عشان كل يوم ينزل تحت اسمه */
  function monthGrid(m) {
    const first = `${m}-01`, [y, mo] = m.split("-").map(Number);
    return [...Array(week(first).indexOf(first)).fill(null), ...Array.from({ length: new Date(y, mo, 0).getDate() }, (_, i) => `${m}-${pad(i + 1)}`)];
  }
  /** للخانة الصغيرة: 12,500 تبقى 12.5k */
  const short = (v) => (v >= 1e6 ? `${(v / 1e5).toFixed(v < 1e7 ? 1 : 0).replace(/\.0$/, "")}k` : Math.round(v / 100).toLocaleString("en-US"));
  const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  root.Core = { parseAmount, money, signed, dayKey, shiftMonth, totals, inPeriod, byDay, byCategory, week, monthGrid, short, clock, isEmail };
  if (typeof module !== "undefined") module.exports = root.Core;
})(typeof window === "undefined" ? globalThis : window);
