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
    for (const x of list) if (x.t in r) r[x.t] += x.a; // التحويل بين المحافظ مش دخل ولا مصروف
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
  const sumA = (list) => list.reduce((s, x) => s + x.a, 0);
  /**
   * خطة الشهر الحالي: الالتزام بيتعرف إنه اتدفع من مصروف في الشيت ملاحظته نفس اسم الالتزام.
   * المصروف اليومي = اللي فاضل من السقف مقسوم على الأيام الباقية، والالتزامات برّه السقف.
   */
  function plan(p, items, today) {
    const m = today.slice(0, 7), [y, mo] = m.split("-").map(Number), days = new Date(y, mo, 0).getDate();
    const out = items.filter((x) => x.t === "out" && x.d.startsWith(m)), name = (x) => String(x.n || "").trim();
    const bills = p.bills.filter((b) => !b.until || b.until >= m).map((b) => {
      const [uy, um] = (b.until || m).split("-").map(Number);
      return { ...b, due: `${m}-${pad(Math.min(b.day, days))}`, left: Math.max(0, b.a - sumA(out.filter((x) => name(x) === b.name))), months: b.until ? (uy - y) * 12 + um - mo + 1 : 0 };
    }).sort((q, r) => q.due.localeCompare(r.due));
    const free = out.filter((x) => !p.bills.some((b) => b.name === name(x)));
    const before = sumA(free.filter((x) => x.d < today)), now = sumA(free.filter((x) => x.d === today));
    const share = Math.max(0, Math.floor((p.limit - before) / (days - Number(today.slice(8)) + 1) / 100) * 100);
    return { bills, owed: sumA(bills.map((b) => ({ a: b.left }))), spent: sumA(free), today: share - now, share };
  }
  /** المصاريف اللي اتكررت بنفس المبلغ والقسم والمحفظة في آخر شهرين */
  function usual(items, today, skip = []) {
    const since = plusDays(today, -60), seen = new Map();
    for (const x of items) {
      if (x.t !== "out" || x.d < since || skip.includes(x.n)) continue;
      const k = [x.a, x.c, x.w, x.n].join("|"), o = seen.get(k) || { a: x.a, c: x.c, w: x.w, n: x.n, times: 0 };
      o.times++;
      seen.set(k, o);
    }
    return [...seen.values()].filter((o) => o.times > 1).sort((p, q) => q.times - p.times).slice(0, 5);
  }
  /** عشان «اكل» تلاقي «أكل» */
  const plain = (s) => latin(s).toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim();
  function search(items, text) {
    const words = plain(text).split(/\s+/).filter(Boolean);
    return items.filter((x) => { const s = plain([x.n, x.c, x.w, x.to && `${x.to} تحويل`, x.a / 100].join(" ")); return words.every((w) => s.includes(w)); });
  }
  /** البيع = دخل ملاحظته فيها إيميل أو موبايل العميل. قصاده اللي اتصرف على الإعلانات */
  function business(list) {
    const sales = list.filter((x) => x.t === "in" && /@|1\d{9}/.test(latin(x.n || "").replace(/[\s-]/g, "")));
    const ads = sumA(list.filter((x) => x.t === "out" && x.c === "إعلانات")), sold = sumA(sales);
    return { count: sales.length, sold, ads, left: sold - ads };
  }
  /** الأرصدة بعد اللي لسه موصلش للشيت */
  function balances(list, items) {
    const extra = {}, add = (w, v) => (extra[w] = (extra[w] || 0) + v);
    for (const x of items) {
      add(x.w, x.t === "in" ? x.a : -x.a - (x.fee || 0));
      if (x.t === "move") add(x.to, x.a);
    }
    return list.map(([w, v]) => [w, v + (extra[w] || 0)]);
  }
  root.Core = { balances, business, parseAmount, money, signed, dayKey, shiftMonth, totals, inPeriod, byDay, byCategory, week, monthGrid, short, clock, plan, usual, search };
  if (typeof module !== "undefined") module.exports = root.Core;
})(typeof window === "undefined" ? globalThis : window);
