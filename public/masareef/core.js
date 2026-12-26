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
  /** الأقسام دي التزامات، فهي برّه سقف المصروف */
  const FIXED = ["دين", "مصاريف ثابتة شهرية"];
  /** المصروف اليومي = اللي فاضل من السقف مقسوم على الأيام الباقية */
  function plan(limit, items, today) {
    const m = today.slice(0, 7), [y, mo] = m.split("-").map(Number), days = new Date(y, mo, 0).getDate();
    const free = items.filter((x) => x.t === "out" && x.d.startsWith(m) && !FIXED.includes(x.c));
    const before = sumA(free.filter((x) => x.d < today)), now = sumA(free.filter((x) => x.d === today));
    const share = Math.max(0, Math.floor((limit - before) / (days - Number(today.slice(8)) + 1) / 100) * 100);
    return { spent: sumA(free), today: share - now, share };
  }
  const inMonth = (m, day) => { const [y, mo] = m.split("-").map(Number); return `${m}-${pad(Math.min(day, new Date(y, mo, 0).getDate()))}`; };
  /**
   * التزامات الشيت ناقص اللي اتدفع ولسه موصلوش. الأقرب ميعاد الأول، وبعده اللي من غير ميعاد.
   * renew = شهر جديد بدأ وقسطه لسه متزودش على المتبقي. الصفوف القديمة محسوبة لحد ديسمبر 2026.
   */
  function dues(list, queue, today) {
    const m = today.slice(0, 7);
    return list.map((d) => {
      const wait = sumA(queue.filter((q) => !q.err && q.due && q.due.name === d.name && q.due.kind === d.kind).map((q) => q.item));
      const monthly = d.repeat === "شهري", last = d.last || "2026-12";
      let when = d.date;
      if (d.day && monthly) when = inMonth(shiftMonth(last, d.status === "مؤجل" ? 1 : 0), d.day);
      else if (d.day) { when = inMonth(m, d.day); if (when < today) when = inMonth(shiftMonth(m, 1), d.day); }
      return { ...d, left: Math.max(0, d.left - wait), when, renew: monthly && m > last ? (d.last ? shiftMonth(last, 1) : m) : "" };
    }).sort((p, q) => (p.when || "9").localeCompare(q.when || "9") || p.left - q.left);
  }
  /** المصاريف اللي اتكررت بنفس المبلغ والقسم والمحفظة في آخر شهرين */
  function usual(items, today) {
    const since = plusDays(today, -60), seen = new Map();
    for (const x of items) {
      if (x.t !== "out" || x.d < since || x.due) continue;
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
  /** نفس الصف؟ الوقت في الشيت "07:50 PM" وعندنا "19:50"، والتحويل ملوش وقت */
  const same = (p, q) => p.t === q.t && p.d === q.d && p.a === q.a && ["c", "w", "n", "to"].every((k) => String(p[k] ?? "").trim() === String(q[k] ?? "").trim()) && (p.t === "move" || clock(p.h) === clock(q.h));
  /** التعديلات والمسح اللي لسه موصلوش الشيت، فوق آخر نسخة منه. item فاضي = مسح */
  function applyFixes(rows, fixes) {
    const list = [...rows];
    for (const f of fixes) {
      let i = f.old.r ? list.findIndex((x) => x.r === f.old.r && same(x, f.old)) : -1;
      if (i < 0) i = list.findIndex((x) => same(x, f.old));
      if (i < 0) continue;
      const { r, due, q } = list[i];
      if (f.item) list[i] = { ...f.item, ...(r && { r }), ...(due && { due }), ...(q && { q }), fix: f };
      else list.splice(i, 1);
    }
    return list;
  }
  /** فرق التعديل في المحافظ: القديم بيرجع والجديد بيتحسب */
  const fixMoney = (fixes) => fixes.flatMap((f) => [{ ...f.old, a: -f.old.a, fee: 0 }, ...(f.item ? [f.item] : [])]);
  /** وفرقه في الالتزامات لو الصف كان سداد */
  const fixDues = (fixes) => fixes.filter((f) => f.old.due).map((f) => ({ due: f.old.due, item: { a: (f.item?.a ?? 0) - f.old.a } }));
  root.Core = { same, applyFixes, fixMoney, fixDues, balances, business, parseAmount, money, signed, dayKey, shiftMonth, totals, inPeriod, byDay, byCategory, week, monthGrid, short, clock, plan, dues, usual, search };
  if (typeof module !== "undefined") module.exports = root.Core;
})(typeof window === "undefined" ? globalThis : window);
