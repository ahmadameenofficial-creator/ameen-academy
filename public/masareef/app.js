const C = window.Core;
const $ = (id) => document.getElementById(id);
const WALLETS = ["ورقي", "إنستا", "فودافون كاش", "إنستا المشرق", "الورشة"];
const CATS = ["أكل", "أكل الشغل", "طلبات البيت", "مواصلات", "مشتريات", "إعلانات", "اشتراكات", "مصاريف ثابتة شهرية", "دين", "رسوم", "هدايا", "صدقة", "صحة", "مصروف شخصي", "أهل"];
const API = "/api/admin/money";
const LOGIN = "/login?callbackUrl=/masareef/index.html";

const read = (k, f) => { try { return JSON.parse(localStorage.getItem(`masareef.${k}`)) ?? f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(`masareef.${k}`, JSON.stringify(v)); return true; } catch { return false; } };

// الشيت هو الأصل. data = آخر نسخة منه، queue = اللي اتسجل ولسه موصلش
let data = read("data", { items: [], balances: [], cats: [] });
let queue = read("queue", []);
let prefs = read("prefs", {});
let month = C.dayKey().slice(0, 7);
let picked = C.dayKey(); // اليوم المختار في الكالندر
let view = prefs.view ?? "cal";
let out = false; // مش مسجّل دخوله
let trouble = "";
let editing = null;
let draft = {};
let openCat = ""; // القسم المفتوح في «راحت فين؟»
let more = false; // «احفظ وسجّل كمان»
const from = () => `${C.shiftMonth(C.dayKey().slice(0, 7), -12)}-01`;

// ---------- الكلام مع الشيت ----------
async function call(action, body = {}) {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), 45000);
  try {
    // الموقع هو اللي بيكلم الشيت، بحساب أحمد المفتوح على الموبايل
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, action }), signal: stop.signal });
    if (r.status === 401) { signedOut(); return { ok: false, error: "login" }; }
    out = false;
    return await r.json();
  } catch {
    return { ok: false, error: "net" };
  } finally {
    clearTimeout(t);
  }
}
/** الأرقام متفضلش ظاهرة على جهاز مش مسجّل دخوله. اللي لسه متبعتش بيفضل */
function signedOut() {
  out = true;
  data = { items: [], balances: [], cats: [] };
  localStorage.removeItem("masareef.data");
}
const WHY = {
  key: "المفتاح السري في الموقع غلط.",
  login: "سجّل دخولك الأول.",
  net: "مش قادر أوصل للشيت دلوقتي.",
  retry: "الشيت مردش. هجرّب تاني لوحدي.",
  gone: "الصف ده اتغير في الشيت. حدّثت البيانات، جرّب تاني.",
  locked: "دي بيعة متسجلة في الشيتين. عدّلها من الشيت.",
};
const why = (r) => (r.error === "layout" || r.error === "bad" ? r.detail : WHY[r.error]) || "حصلت مشكلة، جرّب تاني.";

let busy = null;
/** نسخة واحدة شغالة في المرة. أي طلب وهي شغالة بيستناها وبعدين يلف تاني */
function sync() {
  if (busy) { busy.again = true; return busy.done; }
  const run = { again: false };
  busy = run;
  run.done = (async () => {
    do { run.again = false; await flush(); } while (run.again);
    busy = null;
    render();
  })();
  render();
  return run.done;
}
async function flush() {
  trouble = "";
  for (const q of queue.filter((x) => !x.err)) {
    if (!queue.includes(q)) continue;
    q.sent = true; // من هنا ممكن يكون اتكتب في الشيت، فميتعدلش
    write("queue", queue);
    const r = await call(q.sale ? "sale" : q.due ? "pay" : q.item.t === "move" ? "move" : "add", { id: q.id, item: q.item, sale: q.sale, force: q.force, due: q.due });
    if (r.ok) {
      queue = queue.filter((x) => x !== q);
      const d = q.due && data.dues?.find((y) => y.name === q.due.name && y.kind === q.due.kind);
      if (d) d.left = Math.max(0, d.left - q.item.a);
      data.items.push(q.item, ...(q.item.fee ? [feeOf(q.item)] : [])); // يفضل ظاهر لحد ما النسخة الجديدة توصل
      write("data", data);
    } else if (["bad", "dup"].includes(r.error)) {
      q.err = r.error === "dup" ? "dup" : why(r);
      q.sent = false;
    } else {
      trouble = why(r);
      write("queue", queue);
      return;
    }
    write("queue", queue);
    render();
  }
  const r = await call("load", { from: from() });
  if (r.ok) { data = { ...r, items: [...r.items, ...(r.moves ?? [])], moves: !!r.moves }; write("data", r); } else trouble = why(r);
  const dup = queue.find((x) => x.err === "dup");
  if (dup) askDup(dup);
}

/** رسوم التحويل بتنزل مصروف لوحدها، زي ما السكربت بيكتبها */
const feeOf = (x) => ({ t: "out", d: x.d, h: x.h, a: x.fee, c: "رسوم", w: x.w, n: `رسوم تحويل من ${x.w} لـ ${x.to}` });
const uuid = () => crypto.randomUUID();
function enqueue(op) {
  const next = [...queue, op];
  if (!write("queue", next)) { toast("مساحة الموبايل مليانة، والحركة متحفظتش."); return false; }
  queue = next;
  render();
  sync();
  return true;
}
function dropQueued(q) { queue = queue.filter((x) => x !== q); write("queue", queue); render(); }

function ask(text, yes, no) {
  if ($("ask").open) return Promise.resolve(null);
  $("ask-text").textContent = text;
  $("ask-yes").textContent = yes;
  $("ask-no").textContent = no;
  return new Promise((res) => {
    const end = (v) => { $("ask").onclose = null; $("ask").close(); res(v); };
    $("ask-yes").onclick = () => end(true);
    $("ask-no").onclick = () => end(false);
    $("ask").onclose = () => res(null);
    $("ask").showModal();
  });
}
async function askDup(q) {
  const v = await ask(`${q.sale.email} متسجل له اشتراك من يوم أو أقل. تسجّل البيعة دي كمان؟`, "سجّلها", "لأ، الغيها");
  if (v === null || !queue.includes(q)) return;
  if (!v) return dropQueued(q);
  q.force = true;
  delete q.err;
  write("queue", queue);
  sync();
}

// ---------- العرض ----------
/** كل النصوص بتتحط textContent، فاللي مكتوب في الشيت ميقدرش يشغّل كود */
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}
const at = (d) => new Date(`${d}T12:00:00`);
const fmt = (d, o) => new Intl.DateTimeFormat("ar-EG-u-nu-latn", o).format(d);
function dayName(d) {
  const y = new Date();
  y.setDate(y.getDate() - 1);
  return d === C.dayKey() ? "النهارده" : d === C.dayKey(y) ? "امبارح" : fmt(at(d), { weekday: "long", day: "numeric", month: "long" });
}
const ltr = (text, className = "") => el("bdi", { textContent: text, className, dir: "ltr" });
const everything = () => [...data.items, ...queue.map((q) => ({ ...q.item, n: q.sale?.email ?? q.item.n, q })), ...queue.filter((q) => q.item.fee).map((q) => ({ ...feeOf(q.item), q }))];

function render() {
  const now = C.dayKey();
  const items = everything();
  const list = C.inPeriod(items, month);
  const sum = C.totals(list);
  const current = month === now.slice(0, 7);
  const limit = data.plan?.limit ?? 0, p = C.plan(limit, items, now);
  if (view === "dues" && !data.dues) view = "cal";
  $("month").textContent = fmt(at(`${month}-01`), { month: "long", year: "numeric" });
  $("next").disabled = month >= now.slice(0, 7);
  $("prev").disabled = month <= from().slice(0, 7);
  // لو محدد سقف، أهم رقم هو اللي ينفع يتصرف النهارده. غير كده اللي خرج في الشهر
  const daily = current && limit > 0;
  const over = daily && p.today < 0;
  const big = C.money(daily ? p.today : sum.out);
  $("label").textContent = daily ? (over ? "عدّيت مصروف النهارده بـ" : "تقدر تصرف النهارده") : current ? "خرج الشهر ده" : "خرج في الشهر";
  $("big").classList.toggle("over", over);
  $("big").style.setProperty("--len", Math.max(7, big.length));
  $("big").replaceChildren(ltr(big), el("small", { textContent: "جنيه" }));
  $("meter").hidden = !daily;
  if (daily) {
    $("meter").firstElementChild.firstElementChild.style.width = `${Math.min(100, (p.spent / limit) * 100)}%`;
    $("meter").classList.toggle("over", p.spent > limit);
    const rest = limit - p.spent;
    $("meter").lastElementChild.replaceChildren(rest < 0 ? "عدّيت سقف الشهر بـ " : "فاضل من سقف الشهر ", ltr(C.money(rest)), " من ", ltr(C.money(limit)));
  }
  $("limit-open").hidden = !current || !("plan" in data);
  $("limit-open").textContent = limit > 0 ? "عدّل سقف الشهر" : "حدد سقف لمصروف الشهر";
  $("out-box").hidden = !daily;
  $("sum-out").replaceChildren(ltr(C.money(sum.out)));
  $("sum-in").replaceChildren(ltr(C.money(sum.in)));
  $("net").replaceChildren(ltr(C.signed(sum.net)));
  $("today-box").hidden = !current || daily;
  $("today").replaceChildren(ltr(C.money(C.totals(C.inPeriod(items, now)).out)));
  oweView(current, now);
  $("seg-dues").hidden = !data.dues;
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
  $("app").classList.toggle("out", out);
  $("refresh").classList.toggle("busy", !!busy);
  status();
  $("wallets-box").hidden = !data.balances.length;
  $("balances").replaceChildren(...balances().map(([w, b]) => { return el("div", { className: b < 0 ? "minus" : "" }, el("span", { textContent: w }), el("b", {}, ltr(b < 0 ? C.signed(b) : C.money(b)))); }));
  $("view").replaceChildren(...(view === "cal" ? calView(items) : view === "list" ? listView(list, items) : view === "dues" ? duesView(now) : reportView(list, sum, items)));
  $("add-move").hidden = !data.moves;
  $("find").hidden = view !== "list" || out;
}
/** رصيد الشيت + اللي لسه موصلوش */
function balances() {
  return C.balances(data.balances, queue.map((q) => q.item));
}
/** بعد كام يوم، والمتأخر بيبان */
function whenText(d, now) {
  if (!d.when) return ["من غير ميعاد", ""];
  const days = Math.round((at(d.when) - at(now)) / 864e5), name = fmt(at(d.when), { day: "numeric", month: "long" });
  return [days < 0 ? `عدّى ميعاده، كان ${name}` : days === 0 ? "ميعاده النهارده" : days === 1 ? "ميعاده بكرة" : days === 2 ? "ميعاده بعد بكرة" : `${name}، بعد ${days} ${days < 11 ? "أيام" : "يوم"}`, days < 0 ? "bad" : days < 3 ? "wait" : ""];
}
const monthName = (m) => fmt(at(`${m}-01`), { month: "long" });
/** سطر واحد في الأول: عليك كام وأقرب ميعاد. والتفاصيل في «عليك» */
function oweView(current, now) {
  const box = $("bills-box"), list = C.dues(data.dues ?? [], queue, now), open = list.filter((d) => d.left), fresh = list.filter((d) => d.renew);
  box.hidden = !current || out || view === "dues" || !(open.length || fresh.length);
  if (box.hidden) return;
  const next = open[0];
  const go = el("button", { type: "button", className: "pill", textContent: "ادفع" });
  go.setAttribute("aria-label", "افتح الالتزامات وادفع");
  go.onclick = () => showView("dues");
  box.replaceChildren(el("div", { className: "card owe" }, el("div", {}, el("small", { textContent: "عليك" }), el("strong", {}, ltr(C.money(open.reduce((s, d) => s + d.left, 0))), " جنيه"),
    el("small", { textContent: fresh.length ? `${monthName(fresh[0].renew)} بدأ، وفيه قسط لسه متزودش` : next.when ? `أقرب واحد: ${next.name}، ${whenText(next, now)[0]}` : `${open.length === 1 ? next.name : `أصغر واحد: ${next.name}`}` })), go));
}
function showView(v) {
  view = v;
  prefs = { ...prefs, view };
  write("prefs", prefs);
  render();
  const top = document.querySelector(".seg").getBoundingClientRect().top + scrollY - 70;
  if (scrollY > top || v === "dues") scrollTo({ top });
}
function duesView(now) {
  const list = C.dues(data.dues, queue, now), open = list.filter((d) => d.left || d.renew), done = list.filter((d) => !d.left && !d.renew);
  const add = el("button", { type: "button", className: "ghost wide", textContent: "زوّد التزام" });
  add.onclick = () => openBill();
  const row = (d) => {
    const [text, cls] = whenText(d, now), paid = Math.max(0, d.a - d.left);
    const name = el("button", { type: "button", className: "name" }, el("strong", { textContent: d.name }), ...(d.left ? [el("small", { className: cls, textContent: text })] : [el("small", { textContent: "مدفوع" })]));
    if (d.left && paid) {
      const bar = el("i");
      bar.style.width = `${(paid / d.a) * 100}%`;
      name.append(el("div", { className: "track" }, bar), el("small", { textContent: `اتدفع ${C.money(paid)} من ${C.money(d.a)}` }));
    }
    name.setAttribute("aria-label", `عدّل ${d.name}`);
    name.onclick = () => openBill(d);
    const pay = el("button", { type: "button", className: "mini", textContent: "ادفع" });
    pay.setAttribute("aria-label", `ادفع ${d.name}`);
    pay.onclick = () => openPay(d);
    const box = [el("div", { className: "bill" }, name, ltr(C.money(d.left || d.a), "num"), ...(d.left ? [pay] : []))];
    if (d.renew) {
      const b = el("button", { type: "button", className: "renew", textContent: `زوّد قسط ${monthName(d.renew)}: ${C.money(d.a)}` });
      b.onclick = () => renew(d, b);
      box.push(b);
    }
    return box;
  };
  const total = open.reduce((s, d) => s + d.left, 0);
  const more = el("details", {}, el("summary", { textContent: `خلصوا (${done.length})` }), el("div", { className: "panel" }, ...done.flatMap(row)));
  return [el("section", { className: "dues" },
    ...(open.length ? [el("div", { className: "title between" }, el("span", {}, "لسه عليك ", ltr(C.money(total), "strong"), " جنيه")), el("div", { className: "panel" }, ...open.flatMap(row))] : empty("مفيش حاجة عليك", "كل الالتزامات اللي في الشيت مدفوعة.")),
    ...(done.length ? [more] : []), add)];
}
/** قسط الشهر الجديد بيزيد على المتبقي بدوسة منه، مش لوحده */
async function renew(d, b) {
  b.disabled = true;
  await busy?.done;
  const r = await call("renew", { due: { name: d.name, kind: d.kind, r: d.r }, month: d.renew });
  if (!r.ok) { b.disabled = false; return toast(r.error === "net" ? "محتاج نت. جرّب تاني." : why(r)); }
  toast(`اتزود قسط ${monthName(d.renew)} على ${d.name}.`);
  sync();
}
function status() {
  const bad = queue.filter((q) => q.err).length;
  const n = queue.length;
  const wait = n === 1 ? "حركة واحدة مستنية تتبعت" : n === 2 ? "حركتين مستنيين يتبعتوا" : `${n} حركات مستنية تتبعت`;
  const text = out ? `سجّل دخولك بحساب الأكاديمية عشان تشوف حساباتك.${n ? ` ${wait}.` : ""} دوس هنا.` : bad ? "فيه حركة الشيت رفضها. دوس عليها تحت وصلّحها." : trouble ? `${trouble}${n ? ` ${wait}.` : ""} دوس تجرّب تاني.` : n ? `${wait}.` : data.mode === "test" ? "وضع التجربة: بيكتب في نسخة، مش في شيتك الأصلي." : "";
  $("status").textContent = text;
  $("status").hidden = !text;
  $("status").classList.toggle("bad", !out && !!(bad || trouble));
}
const empty = (title, text) => [el("div", { className: "empty" }, el("strong", { textContent: title }), text)];

/** كل يوم وتحته صرفه ودخله، وتحت الكالندر مجموع اليوم وأسبوعه وشهره */
function calView(items) {
  const now = C.dayKey();
  if (!picked.startsWith(month)) picked = month === now.slice(0, 7) ? now : `${month}-01`;
  const week = C.week(picked);
  const sums = {};
  for (const x of items) if (x.t !== "move") (sums[x.d] ??= { in: 0, out: 0 })[x.t] += x.a;
  const cal = el("div", { className: "cal" }, ...["سبت", "حد", "اتنين", "تلات", "أربع", "خميس", "جمعة"].map((n) => el("span", { textContent: n })));
  for (const d of C.monthGrid(month)) {
    if (!d) { cal.append(el("i")); continue; }
    const s = sums[d] ?? { in: 0, out: 0 };
    const b = el("button", { type: "button", disabled: d > now && !sums[d], className: `${d === now ? "now" : ""} ${week.includes(d) ? "week" : ""}` }, el("b", { textContent: Number(d.slice(8)) }));
    if (s.out) b.append(ltr(`−${C.short(s.out)}`));
    if (s.in) b.append(ltr(`+${C.short(s.in)}`, "in"));
    b.setAttribute("aria-pressed", d === picked);
    b.setAttribute("aria-label", `${fmt(at(d), { weekday: "long", day: "numeric", month: "long" })}، خرج ${C.money(s.out)}، دخل ${C.money(s.in)}`);
    b.onclick = () => { picked = d; render(); $("view").querySelector("[aria-pressed=true]").focus({ preventScroll: true }); };
    cal.append(b);
  }
  const day = C.inPeriod(items, picked);
  const row = (name, list) => {
    const t = C.totals(list);
    return el("tr", {}, el("th", { scope: "row", textContent: name }), el("td", {}, ltr(C.money(t.out))), el("td", {}, ltr(C.money(t.in), "in")), el("td", {}, ltr(C.signed(t.net))));
  };
  const table = el("table", { className: "sums" }, el("thead", {}, el("tr", {}, ...["", "خرج", "دخل", "الصافي"].map((n) => el("th", { scope: "col", textContent: n })))),
    el("tbody", {}, row(picked === now ? "النهارده" : fmt(at(picked), { day: "numeric", month: "long" }), day), row("الأسبوع", items.filter((x) => week.includes(x.d))), row("الشهر", C.inPeriod(items, month))));
  return [cal, table, ...(day.length ? days(day) : empty("مفيش حركة في اليوم ده", "دوس على يوم تاني، أو سجّل من الزراير اللي تحت."))];
}
function listView(list, items) {
  const text = $("search").value.trim();
  if (text) {
    const found = C.search(items, text), t = C.totals(found);
    if (!found.length) return empty("مفيش نتيجة", "جرّب كلمة من الملاحظة، أو اسم القسم، أو المبلغ.");
    return [el("p", { className: "hint" }, "في آخر سنة: خرج ", ltr(C.money(t.out), "strong"), "، دخل ", ltr(C.money(t.in), "strong")), ...days(found)];
  }
  return list.length ? days(list) : empty("مفيش حركة في الشهر ده", "سجّل أول واحدة من الزراير اللي تحت.");
}
function days(list) {
  return C.byDay(list).map(([d, txs]) => {
    const panel = el("div", { className: "panel" });
    for (const x of txs) {
      const move = x.t === "move";
      const main = x.n || x.c || (move && "تحويل") || (x.t === "in" ? "دخل" : "مصروف");
      const sub = move ? `تحويل من ${x.w} لـ ${x.to}` : [x.n ? x.c : "", x.w].filter(Boolean).join("، ");
      const note = x.q?.err ? el("small", { className: "bad", textContent: x.q.err === "dup" ? "متسجل قبل كده، دوس عشان تقرر" : x.q.err }) : el("small", { className: x.q ? "wait" : "", textContent: x.q ? `${sub}، لسه موصلش للشيت` : sub });
      const row = el("button", { className: "tx", type: "button" }, el("span", {}, el("strong", { textContent: main }), note), ltr(move ? C.money(x.a) : C.signed(x.t === "in" ? x.a : -x.a), `num ${x.t}`));
      row.onclick = () => openRow(x);
      panel.append(row);
    }
    return el("section", {}, el("div", { className: "day" }, el("b", { textContent: dayName(d) }), ltr(C.signed(C.totals(txs).net))), panel);
  });
}
function reportView(list, sum, items) {
  const cats = C.byCategory(list);
  if (!cats.length) return shopView(list).length ? shopView(list) : empty("لسه مفيش مصاريف في الشهر ده", "أول ما تسجّل، هتشوف هنا الفلوس راحت في إيه.");
  const prev = C.inPeriod(items, C.shiftMonth(month, -1));
  const last = C.totals(prev).out;
  const before = new Map(C.byCategory(prev));
  const box = el("section", { className: "report" }, el("p", { textContent: last ? `الشهر اللي قبله خرج ${C.money(last)} جنيه` : "دوس على أي قسم تشوف تفاصيله" }));
  for (const [name, v] of cats) {
    const bar = el("i");
    bar.style.width = `${(v / cats[0][1]) * 100}%`;
    const pct = (v / sum.out) * 100;
    const old = before.get(name) || 0;
    const than = last ? (!old ? "مكانش موجود الشهر اللي قبله" : v === old ? "زي الشهر اللي قبله" : `${v > old ? "أكتر" : "أقل"} من الشهر اللي قبله بـ ${C.money(v - old)}`) : "";
    const open = name === openCat;
    const b = el("button", { type: "button", className: "bar" }, el("span", { className: "between" }, el("span", { textContent: name }), el("span", {}, ltr(C.money(v), "num"), el("small", { textContent: pct < 1 ? "أقل من 1%" : `${Math.round(pct)}%` }))), bar, ...(than ? [el("small", { className: "than", textContent: than })] : []));
    b.setAttribute("aria-expanded", open);
    b.onclick = () => { openCat = open ? "" : name; render(); [...$("view").querySelectorAll(".bar")].find((x) => x.firstElementChild.firstElementChild.textContent === name)?.focus({ preventScroll: true }); };
    box.append(b);
    if (open) box.append(el("div", { className: "inner" }, ...days(list.filter((x) => x.t === "out" && (x.c || "من غير قسم") === name))));
  }
  return [...shopView(list), box];
}
/** البيع قصاد الإعلانات. تمن الاشتراكات نفسها مش محسوب */
function shopView(list) {
  const b = C.business(list);
  if (!b.count) return [];
  const line = (name, v, className = "") => el("div", { className: "between" }, el("span", { textContent: name }), ltr(v, `num ${className}`));
  return [el("section", { className: "report shop" }, el("p", { textContent: "البيع في الشهر" }), line(`دخل من العملاء (${b.count})`, C.money(b.sold), "in"), line("إعلانات", C.money(b.ads)), line("فاضل بعد الإعلانات", C.signed(b.left)), el("p", { textContent: "من غير تكلفة الاشتراكات اللي بتشتريها." }))];
}

// ---------- التسجيل والتعديل ----------
function chips(box, options, selected, pick, sub = {}) {
  const all = selected && !options.includes(selected) ? [selected, ...options] : options;
  box.replaceChildren(...all.map((name) => {
    const b = el("button", { type: "button", textContent: name });
    if (name in sub) b.append(ltr(sub[name]));
    b.setAttribute("aria-pressed", name === selected);
    b.onclick = () => {
      pick(name);
      box.querySelectorAll("button").forEach((o) => o.setAttribute("aria-pressed", o === b));
    };
    return b;
  }));
}
/** أقسام الشيت، واللي بتستخدمها أكتر الأول */
function categories() {
  const n = {};
  for (const x of data.items) if (x.t === "out") n[x.c] = (n[x.c] || 0) + 1;
  return [...(data.cats.length ? data.cats : CATS)].sort((p, q) => (n[q] || 0) - (n[p] || 0));
}
function openRow(x) {
  if (x.q?.err === "dup") return void askDup(x.q);
  if (x.q?.sent) return toast("بيتبعت للشيت دلوقتي. عدّله بعد ما يوصل.");
  if (x.q?.sale) return toast("دي بيعة. البيع بقى من «بيع جديد».");
  if (x.q?.due) return openPay(x.q.due, x);
  if (!x.q && !x.r) return void (toast("لحظة، بحدّث من الشيت."), sync());
  if (!x.q && x.t === "in" && x.n.includes("@")) return toast(WHY.locked);
  openSheet(x.t, x);
}
/** سداد التزام: كله أو جزء. left = اللي عليه من غير الدفعة اللي بيعدّلها دلوقتي */
function openPay(due, x = null) {
  const d = C.dues(data.dues ?? [], queue.filter((q) => q !== x?.q), C.dayKey()).find((y) => y.name === due.name && y.kind === due.kind);
  if (!d) return toast("مش لاقي الالتزام ده في الشيت.");
  openSheet("pay", x, d);
}
const TITLES = { out: "مصروف جديد", in: "دخل جديد", move: "تحويل بين المحافظ" };
/** ready = بيانات جاهزة من التزام، وبيراجعها قبل ما يحفظ */
function openSheet(kind, x = null, due = null) {
  editing = x;
  const now = new Date(), from = x, pay = kind === "pay";
  // البند والمحفظة لازم يختارهم بنفسه أول مرة، وبعدها آخر اختيار
  const move = kind === "move";
  draft = { kind, to: from?.to ?? "", due, c: pay ? (due.repeat === "شهري" ? "مصاريف ثابتة شهرية" : "دين") : from?.c ?? prefs[`cat-${kind}`] ?? "", w: from?.w ?? prefs[`wallet-${kind}`] ?? "" };
  $("sheet-title").textContent = pay ? `سداد ${due.name}` : x ? "تعديل" : TITLES[kind];
  $("wallet-title").textContent = move ? "من محفظة" : kind !== "in" ? "دفعت من" : "وصلت على";
  $("cats-box").hidden = kind !== "out";
  $("to-box").hidden = !move;
  $("fee-box").hidden = !move || !!(x && !x.q); // بعد التسجيل الرسوم مصروف لوحده
  $("fee").value = x?.fee ? String(x.fee / 100) : "";
  $("amount").value = from ? String(from.a / 100) : "";
  $("note").value = pay ? (x?.n ?? "").replace(`سداد ${due.name}`, "").replace(/^ — /, "") : from?.n ?? "";
  $("date").value = x?.d ?? (pay ? C.dayKey() : view === "cal" ? picked : month === C.dayKey().slice(0, 7) ? C.dayKey() : `${month}-01`);
  $("time").value = C.clock(x?.h) || `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  $("error").textContent = "";
  $("remove").hidden = !x;
  $("more").hidden = !!from || pay;
  $("save").disabled = $("remove").disabled = false;
  const often = kind === "out" && !from ? C.usual(data.items, C.dayKey()) : [];
  $("usual-title").textContent = pay ? "هتدفع كام؟" : "المعتاد";
  $("usual-box").hidden = !often.length && !pay;
  $("usual").replaceChildren(...often.map((o) => {
    const b = el("button", { type: "button" }, o.n || o.c, ltr(C.money(o.a)));
    b.onclick = () => { $("amount").value = String(o.a / 100); $("note").value = o.n; draft.c = o.c; draft.w = o.w; picks(); $("error").textContent = ""; };
    return b;
  }));
  if (pay) {
    const half = Math.round(due.left / 200) * 100;
    $("usual").replaceChildren(...[["كله", due.left], ...(half > 0 && half < due.left ? [["نصه", half]] : [])].map(([name, v]) => {
      const b = el("button", { type: "button" }, name, ltr(C.money(v)));
      b.onclick = () => { $("amount").value = String(v / 100); $("error").textContent = ""; afterMove(); };
      return b;
    }));
  }
  picks();
  dayChips(!!x);
  if (!$("sheet").open) $("sheet").showModal();
  $("sheet").scrollTop = 0;
  if (!from) $("amount").focus();
}
/** أكتر 6 أقسام بيستخدمها، والباقي بدوسة */
function picks(all = false) {
  const list = categories(), few = all ? list : list.slice(0, 6);
  chips($("cats"), few, draft.c, (v) => (draft.c = v));
  if (few.length < list.length) {
    const b = el("button", { type: "button", className: "link", textContent: "كل الأقسام" });
    b.onclick = () => { picks(true); $("cats").querySelector("button").focus({ preventScroll: true }); };
    $("cats").append(b);
  }
  const move = draft.kind === "move";
  chips($("wallets"), WALLETS, draft.w, (v) => { draft.w = v; if (move) { if (draft.to === v) draft.to = ""; toChips(); } else afterMove(); }, Object.fromEntries(balances().map(([w, v]) => [w, v < 0 ? C.signed(v) : C.money(v)])));
  if (move) toChips(); else afterMove();
}
/** المحفظة التانية: أي واحدة غير اللي بيحوّل منها */
function toChips() {
  chips($("to"), WALLETS.filter((w) => w !== draft.w), draft.to, (v) => { draft.to = v; afterMove(); }, Object.fromEntries(balances().map(([w, v]) => [w, v < 0 ? C.signed(v) : C.money(v)])));
  afterMove();
}
/** الرصيد هيبقى كام في المحفظتين. في التعديل القديم محسوب في الرصيد فمبنعرضوش */
function afterMove() {
  const a = C.parseAmount($("amount").value), box = $("after");
  if (draft.kind === "pay") {
    if (!a) return box.replaceChildren("عليك ", ltr(C.money(draft.due.left), "strong"), " جنيه. ادفع كله أو أي جزء.");
    if (a > draft.due.left) return box.replaceChildren("ده أكتر من اللي عليك: ", ltr(C.money(draft.due.left), "strong"));
    const rest = draft.due.left - a, w = !editing && balances().find(([n]) => n === draft.w), b = w && w[1] - a;
    return box.replaceChildren(...(rest ? ["هيفضل عليك ", ltr(C.money(rest), "strong")] : ["كده خلص كله"]), ...(w ? [`، و${draft.w} يبقى فيها `, ltr(b < 0 ? C.signed(b) : C.money(b), b < 0 ? "strong bad" : "strong")] : []), ".");
  }
  if (draft.kind !== "move" || editing || !a || !draft.w || !draft.to) return box.replaceChildren();
  const now = new Map(C.balances(balances(), [{ t: "move", a, fee: C.parseAmount($("fee").value) || 0, w: draft.w, to: draft.to }]));
  const part = (w) => [`${w} `, ltr(now.get(w) < 0 ? C.signed(now.get(w)) : C.money(now.get(w) ?? 0), "strong")];
  if (now.has(draft.w) && now.has(draft.to)) box.replaceChildren("بعد التحويل: ", ...part(draft.w), "، ", ...part(draft.to));
}
function dayChips(custom = false) {
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const names = { "النهارده": C.dayKey(), "امبارح": C.dayKey(y) }, now = Object.keys(names).find((n) => names[n] === $("date").value);
  $("when").hidden = !custom && !!now;
  chips($("days"), [...Object.keys(names), "يوم تاني"], custom || !now ? "يوم تاني" : now, (n) => { $("when").hidden = n in names; if (n in names) $("date").value = names[n]; });
}
const problem = (text, field) => { $("error").textContent = text; $("sheet").scrollTop = 0; field?.focus(); };

$("form").onsubmit = async (e) => {
  e.preventDefault();
  if (!$("sheet").open || $("save").disabled) return; // دوستين ورا بعض
  const a = C.parseAmount($("amount").value);
  const note = $("note").value.trim();
  const again = more;
  more = false;
  if (!a) return problem("اكتب المبلغ بالأرقام، زي 50 أو 12.5", $("amount"));
  if (draft.kind === "out" && !draft.c) return problem("اختار القسم");
  const move = draft.kind === "move", due = draft.due;
  if (due && a > due.left) return problem(`عليك ${C.money(due.left)} بس`, $("amount"));
  if (!draft.w) return problem(move ? "اختار هتحوّل من أنهي محفظة" : "اختار المحفظة");
  if (move && !draft.to) return problem("اختار هتحوّل لأنهي محفظة");
  const fee = move && !$("fee-box").hidden && !/^[0٠]*$/.test($("fee").value.trim()) ? C.parseAmount($("fee").value) : 0;
  if (fee === null) return problem("اكتب الرسوم بالأرقام، أو سيبها فاضية", $("fee"));
  if (!$("date").value || !$("time").value) return problem("اختار اليوم والساعة");
  if (draft.kind === "in" && note.includes("@")) return problem("دي شكلها بيعة. سجّلها من «بيع جديد».");
  const item = due ? { t: "out", d: $("date").value, h: $("time").value, a, c: draft.c, w: draft.w, n: `سداد ${due.name}${note ? ` — ${note}` : ""}` } : { t: draft.kind, d: $("date").value, h: $("time").value, a, c: draft.kind === "out" ? draft.c : "", w: draft.w, n: note, ...(move && { to: draft.to, ...(fee && { fee }) }) };
  const old = editing;
  if (old && !old.q) {
    const { q, ...row } = old;
    if (!(await change("edit", { old: row, item }))) return;
    toast("اتعدّلت.");
  } else {
    if (old?.q) {
      if (old.q.sent) return problem("بدأت تتبعت للشيت. استنى لما توصل وعدّلها.");
      queue = queue.filter((x) => x !== old.q);
    }
    if (!enqueue({ id: uuid(), item, ...(due && { due: { name: due.name, kind: due.kind, r: due.r } }) })) return;
    prefs = { ...prefs, [`cat-${draft.kind}`]: draft.c, [`wallet-${draft.kind}`]: draft.w };
    write("prefs", prefs);
    toast(due ? (a === due.left ? `${due.name}: اتدفع كله.` : `اتدفع ${C.money(a)}، وفاضل ${C.money(due.left - a)}.`) : move ? `اتحوّل ${C.money(a)} جنيه من ${draft.w} لـ ${draft.to}.` : `اتسجل ${C.money(a)} جنيه.`);
  }
  month = item.d.slice(0, 7);
  picked = item.d;
  render();
  if (again) return openSheet(draft.kind);
  $("sheet").close();
};
$("more").onclick = () => { more = true; $("form").requestSubmit(); };
/** التعديل والمسح بيتأكدوا من الشيت على طول، فمحتاجين نت */
async function change(action, body) {
  $("save").disabled = $("remove").disabled = true;
  $("error").textContent = "";
  await busy?.done;
  const r = await call(action, body);
  $("save").disabled = $("remove").disabled = false;
  if (r.ok) {
    data.items = data.items.filter((i) => !(i.t === body.old.t && i.r === body.old.r));
    if (action === "edit") data.items.push(body.item);
  } else problem(r.error === "net" ? "التعديل والمسح محتاجين نت. جرّب تاني." : why(r));
  sync();
  return r.ok;
}
$("remove").onclick = async () => {
  const x = editing;
  if (x.q) {
    if (x.q.sent) return problem("بدأت تتبعت للشيت. استنى لما توصل.");
    dropQueued(x.q);
    $("sheet").close();
    return toast("اتمسحت.", () => enqueue({ ...x.q, id: uuid() }));
  }
  const { q, ...old } = x;
  if (!(await change("remove", { old }))) return;
  $("sheet").close();
  const { r, due, ...item } = old;
  toast(old.due ? `اتمسحت، والمبلغ رجع على ${old.due.name}.` : old.t === "move" ? "التحويل اتمسح. لو كان ليه رسوم، امسحها من المصاريف." : "اتمسحت من الشيت.", () => enqueue({ id: uuid(), item: { ...item, h: C.clock(item.h) || "12:00" }, ...(due && { due }) }));
};

// ---------- سقف الشهر ----------
function openPlan() {
  $("limit").value = data.plan?.limit ? String(data.plan.limit / 100) : "";
  $("plan-error").textContent = "";
  if (!$("plan").open) $("plan").showModal();
}
/** السقف بيتحفظ مع الشيت، فبيظهر على أي جهاز */
$("plan-form").onsubmit = async (e) => {
  e.preventDefault();
  const text = $("limit").value.trim(), limit = text && Number(text) !== 0 ? C.parseAmount(text) : 0, error = $("plan-error");
  if (limit === null) return void (error.textContent = "اكتب السقف بالأرقام، أو سيبه فاضي");
  $("plan-save").disabled = true;
  error.textContent = "";
  await busy?.done;
  const r = await call("prefs", { plan: { limit, bills: data.plan?.bills ?? [] } });
  $("plan-save").disabled = false;
  if (!r.ok) return void (error.textContent = r.error === "net" ? "محتاج نت عشان يتحفظ. جرّب تاني." : why(r));
  data.plan = r.plan;
  render();
  $("plan").close();
  toast("اتحفظ السقف.");
};

// ---------- التزام جديد أو تعديل ----------
let bill = null; // الالتزام اللي بيتعدل، null = جديد
let billId = "";
function openBill(d = null) {
  bill = d && data.dues.find((x) => x.r === d.r && x.k === d.k);
  if (d && !bill) return void (toast("لحظة، بحدّث من الشيت."), sync());
  if (d && queue.some((q) => q.due?.name === d.name)) return toast("فيه دفعة لسه بتتبعت للشيت. عدّله بعد ما توصل.");
  billId = uuid();
  $("bill-title").textContent = bill ? "تعديل الالتزام" : "التزام جديد";
  $("bill-name").value = bill?.name ?? "";
  $("bill-amount").value = bill ? String(bill.a / 100) : "";
  $("bill-left").value = bill ? String(bill.left / 100) : "";
  $("bill-day").value = bill?.day ? String(bill.day) : "";
  $("bill-note").textContent = bill?.note ?? "";
  $("bill-error").textContent = "";
  $("bill-save").disabled = false;
  draft = { repeat: bill?.repeat ?? "على أجزاء" };
  const title = () => ($("bill-amount-title").textContent = draft.repeat === "شهري" ? "القسط كل شهر" : "المبلغ كله");
  chips($("bill-repeat"), ["شهري", "على أجزاء", "مرة واحدة"], draft.repeat, (v) => { draft.repeat = v; title(); });
  title();
  $("bill").showModal();
  $("bill").scrollTop = 0;
}
$("bill-form").onsubmit = async (e) => {
  e.preventDefault();
  if ($("bill-save").disabled) return;
  const no = (t) => { $("bill-error").textContent = t; $("bill").scrollTop = 0; };
  const name = $("bill-name").value.trim(), a = C.parseAmount($("bill-amount").value), rest = $("bill-left").value.trim(), dayText = $("bill-day").value.trim();
  const left = !rest && !bill ? a : /^[0٠]+$/.test(rest) ? 0 : C.parseAmount(rest), day = dayText ? (C.parseAmount(dayText) ?? 0) / 100 : 0;
  if (!name) return no("اكتب اسم الالتزام");
  if (!a) return no("اكتب المبلغ بالأرقام");
  if (left === null) return no("اكتب اللي لسه عليك بالأرقام، أو صفر");
  if (dayText && !(Number.isInteger(day) && day >= 1 && day <= 31)) return no("اكتب يوم الدفع من 1 لـ 31، أو سيبه فاضي");
  let set = { name, a, left, day, repeat: draft.repeat, kind: bill?.kind ?? (draft.repeat === "شهري" ? "مصروف" : "دين") };
  if (bill) set = Object.fromEntries(Object.entries(set).filter(([f, v]) => v !== bill[f]));
  if (!Object.keys(set).length) return $("bill").close();
  $("bill-save").disabled = true;
  $("bill-error").textContent = "";
  await busy?.done;
  const r = await call("due", { id: billId, set, ...(bill && { old: { r: bill.r, k: bill.k } }) });
  $("bill-save").disabled = false;
  if (!r.ok) { if (r.error === "gone") sync(); return no(r.error === "net" ? "محتاج نت عشان يتحفظ. جرّب تاني." : why(r)); }
  $("bill").close();
  toast("اتحفظ في الشيت.");
  sync();
};

let timer;
function toast(text, undo) {
  const [label, btn] = $("toast").children;
  label.textContent = text;
  btn.hidden = !undo;
  btn.onclick = () => { $("toast").hidden = true; undo?.(); };
  $("toast").hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), undo ? 7000 : 3000);
}

$("amount").oninput = $("fee").oninput = afterMove;
$("refresh").onclick = sync;
$("search").oninput = render;
$("status").onclick = () => (out ? location.assign(LOGIN) : sync());
localStorage.removeItem("masareef.link"); // المفتاح القديم مبقاش له لازمة على الجهاز
document.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => openSheet(b.dataset.add)));
document.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => showView(b.dataset.view)));
document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("prev").onclick = () => { month = C.shiftMonth(month, -1); render(); };
$("next").onclick = () => { month = C.shiftMonth(month, 1); render(); };

$("limit-open").onclick = openPlan;

// ---------- التنزيل على الموبايل ----------
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if (!installed && /iPhone|iPad/.test(navigator.userAgent)) {
  $("install-text").textContent = "عشان تنزّله على الموبايل: دوس مشاركة، وبعدها «إضافة إلى الشاشة الرئيسية».";
  $("install").hidden = false;
}
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  $("install-text").textContent = "حطه على شاشة الموبايل";
  $("install").hidden = $("install-go").hidden = false;
  $("install-go").onclick = async () => { await e.prompt(); $("install").hidden = true; };
});
document.addEventListener("visibilitychange", () => { if (!document.hidden) { render(); sync(); } });
window.addEventListener("online", sync);
navigator.storage?.persist?.();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
render();
sync();
