const C = window.Core;
const $ = (id) => document.getElementById(id);
const WALLETS = ["ورقي", "إنستا", "فودافون كاش", "إنستا المشرق", "الورشة"];
const PAY = ["إنستا", "فودافون كاش"];
const CATS = ["أكل", "أكل الشغل", "طلبات البيت", "مواصلات", "مشتريات", "إعلانات", "اشتراكات", "مصاريف ثابتة شهرية", "دين", "رسوم", "هدايا", "صدقة", "صحة", "مصروف شخصي", "أهل"];
const PACKS = ["كانفا + الكتاب", "كانفا فقط", "كانفا فقط - شهر", "كانفا فقط - شهرين", "كتاب"];

const read = (k, f) => { try { return JSON.parse(localStorage.getItem(`masareef.${k}`)) ?? f; } catch { return f; } };
const write = (k, v) => { try { localStorage.setItem(`masareef.${k}`, JSON.stringify(v)); return true; } catch { return false; } };

// الشيت هو الأصل. data = آخر نسخة منه، queue = اللي اتسجل ولسه موصلش
let link = read("link", null);
let data = read("data", { items: [], balances: [], cats: [] });
let queue = read("queue", []);
let prefs = read("prefs", {});
let month = C.dayKey().slice(0, 7);
let view = "list";
let trouble = "";
let editing = null;
let draft = {};
const from = () => `${C.shiftMonth(C.dayKey().slice(0, 7), -12)}-01`;

// ---------- الكلام مع الشيت ----------
async function call(action, body = {}, to = link) {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), 45000);
  try {
    // text/plain عشان المتصفح ميبعتش طلب تمهيدي، Apps Script مبيردش عليه
    const r = await fetch(to.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ key: to.key, action, ...body }), signal: stop.signal, redirect: "follow" });
    return await r.json();
  } catch {
    return { ok: false, error: "net" };
  } finally {
    clearTimeout(t);
  }
}
const WHY = {
  key: "المفتاح السري غلط. اربط التطبيق من تاني.",
  net: "مش قادر أوصل للشيت دلوقتي.",
  retry: "الشيت مردش. هجرّب تاني لوحدي.",
  gone: "الصف ده اتغير في الشيت. حدّثت البيانات، جرّب تاني.",
  locked: "دي بيعة كانفا متسجلة في الشيتين. عدّلها من الشيت.",
};
const why = (r) => (r.error === "layout" || r.error === "bad" ? r.detail : WHY[r.error]) || "حصلت مشكلة، جرّب تاني.";

let busy = null;
/** نسخة واحدة شغالة في المرة. أي طلب وهي شغالة بيستناها وبعدين يلف تاني */
function sync() {
  if (!link) return Promise.resolve();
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
  const me = link;
  trouble = "";
  for (const q of queue.filter((x) => !x.err)) {
    if (!queue.includes(q)) continue;
    q.sent = true; // من هنا ممكن يكون اتكتب في الشيت، فميتعدلش
    write("queue", queue);
    const r = await call(q.sale ? "sale" : "add", { id: q.id, item: q.item, sale: q.sale, force: q.force });
    if (link !== me) return;
    if (r.ok) {
      queue = queue.filter((x) => x !== q);
      data.items.push(q.item); // يفضل ظاهر لحد ما النسخة الجديدة توصل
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
  if (link !== me) return;
  if (r.ok) { data = r; write("data", r); } else trouble = why(r);
  const dup = queue.find((x) => x.err === "dup");
  if (dup) askDup(dup);
}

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
const everything = () => [...data.items, ...queue.map((q) => ({ ...q.item, n: q.sale?.email ?? q.item.n, q }))];

function render() {
  const now = C.dayKey();
  const items = everything();
  const list = C.inPeriod(items, month);
  const sum = C.totals(list);
  const current = month === now.slice(0, 7);
  $("month").textContent = fmt(at(`${month}-01`), { month: "long", year: "numeric" });
  document.querySelector(".label").textContent = current ? "خرج الشهر ده" : "خرج في الشهر";
  $("next").disabled = month >= now.slice(0, 7);
  $("prev").disabled = month <= from().slice(0, 7);
  $("sum-out").style.setProperty("--len", Math.max(7, C.money(sum.out).length));
  $("sum-out").replaceChildren(ltr(C.money(sum.out)), el("small", { textContent: "جنيه" }));
  $("sum-in").replaceChildren(ltr(C.money(sum.in)));
  $("net").replaceChildren(ltr(C.signed(sum.net)));
  $("today-box").hidden = !current;
  $("today").replaceChildren(ltr(C.money(C.totals(C.inPeriod(items, now)).out)));
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.view === view));
  status();
  // رصيد الشيت + اللي لسه موصلوش
  const extra = {};
  for (const { item } of queue) extra[item.w] = (extra[item.w] || 0) + (item.t === "in" ? item.a : -item.a);
  $("wallets-box").hidden = !data.balances.length;
  $("balances").replaceChildren(...data.balances.map(([w, v]) => { const b = v + (extra[w] || 0); return el("div", { className: b < 0 ? "minus" : "" }, el("span", { textContent: w }), el("b", {}, ltr(b < 0 ? C.signed(b) : C.money(b)))); }));
  $("view").replaceChildren(...(view === "list" ? listView(list) : reportView(list, sum, items)));
}
function status() {
  const bad = queue.filter((q) => q.err).length;
  const n = queue.length;
  const wait = n === 1 ? "حركة واحدة مستنية تتبعت" : n === 2 ? "حركتين مستنيين يتبعتوا" : `${n} حركات مستنية تتبعت`;
  const text = !link ? "التطبيق لسه مش مربوط بالشيت. دوس هنا واربطه." : bad ? "فيه حركة الشيت رفضها. دوس عليها تحت وصلّحها." : trouble ? `${trouble}${n ? ` ${wait}.` : ""} دوس تجرّب تاني.` : n ? `${wait}.` : data.mode === "test" ? "وضع التجربة: بيكتب في نسخة، مش في شيتك الأصلي." : "";
  $("status").textContent = text;
  $("status").hidden = !text;
  $("status").classList.toggle("bad", !!link && !!(bad || trouble));
}
const empty = (title, text) => [el("div", { className: "empty" }, el("strong", { textContent: title }), text)];

function listView(list) {
  if (!list.length) return empty("مفيش حركة في الشهر ده", "سجّل أول واحدة من الزراير اللي تحت.");
  return C.byDay(list).map(([d, txs]) => {
    const panel = el("div", { className: "panel" });
    for (const x of txs) {
      const main = x.n || x.c || (x.t === "in" ? "دخل" : "مصروف");
      const sub = [x.n ? x.c : "", x.w].filter(Boolean).join("، ");
      const note = x.q?.err ? el("small", { className: "bad", textContent: x.q.err === "dup" ? "متسجل قبل كده، دوس عشان تقرر" : x.q.err }) : el("small", { className: x.q ? "wait" : "", textContent: x.q ? `${sub}، لسه موصلش للشيت` : sub });
      const row = el("button", { className: "tx", type: "button" }, el("span", {}, el("strong", { textContent: main }), note), ltr(C.signed(x.t === "in" ? x.a : -x.a), `num ${x.t}`));
      row.onclick = () => openRow(x);
      panel.append(row);
    }
    return el("section", {}, el("div", { className: "day" }, el("b", { textContent: dayName(d) }), ltr(C.signed(C.totals(txs).net))), panel);
  });
}
function reportView(list, sum, items) {
  const cats = C.byCategory(list);
  if (!cats.length) return empty("لسه مفيش مصاريف في الشهر ده", "أول ما تسجّل، هتشوف هنا الفلوس راحت في إيه.");
  const last = C.totals(C.inPeriod(items, C.shiftMonth(month, -1))).out;
  const box = el("section", { className: "report" }, el("p", { textContent: last ? `الشهر اللي قبله خرج ${C.money(last)} جنيه` : "مرتبة من الأكبر للأصغر" }));
  for (const [name, v] of cats) {
    const bar = el("i");
    bar.style.width = `${(v / cats[0][1]) * 100}%`;
    const pct = (v / sum.out) * 100;
    box.append(el("div", { className: "bar" }, el("div", {}, el("span", { textContent: name }), el("span", {}, ltr(C.money(v), "num"), el("small", { textContent: pct < 1 ? "أقل من 1%" : `${Math.round(pct)}%` }))), bar));
  }
  return [box];
}

// ---------- التسجيل والتعديل ----------
function chips(box, options, selected, pick) {
  const all = selected && !options.includes(selected) ? [selected, ...options] : options;
  box.replaceChildren(...all.map((name) => {
    const b = el("button", { type: "button", textContent: name });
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
  if (!x.q && !x.r) return void (toast("لحظة، بحدّث من الشيت."), sync());
  if (!x.q && x.t === "in" && x.n.includes("@")) return toast(WHY.locked);
  openSheet(x.q?.sale ? "sale" : x.t, x);
}
const TITLES = { out: "مصروف جديد", in: "دخل جديد", sale: "بيعة كانفا" };
function openSheet(kind, x = null) {
  const s = x?.q?.sale;
  editing = x;
  const now = new Date();
  // البند والمحفظة لازم يختارهم بنفسه أول مرة، وبعدها آخر اختيار
  draft = { kind, c: x ? (kind === "sale" ? s.pack : x.c) : prefs[`cat-${kind}`] ?? "", w: x?.w ?? prefs[`wallet-${kind}`] ?? "" };
  $("sheet-title").textContent = x ? "تعديل" : TITLES[kind];
  $("cat-title").textContent = kind === "sale" ? "الباقة" : "القسم";
  $("wallet-title").textContent = kind === "out" ? "دفعت من" : "وصلت على";
  $("cats-box").hidden = kind === "in";
  document.querySelectorAll(".sale-only").forEach((n) => (n.hidden = kind !== "sale"));
  $("amount").value = x ? String(x.a / 100) : "";
  $("email").value = s?.email ?? "";
  $("user").value = s?.user ?? "";
  $("phone").value = s?.phone ?? "";
  $("note").value = s ? s.note : x?.n ?? "";
  $("date").value = x?.d ?? (month === C.dayKey().slice(0, 7) ? C.dayKey() : `${month}-01`);
  $("time").value = C.clock(x?.h) || `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  $("error").textContent = "";
  $("remove").hidden = !x;
  $("save").disabled = $("remove").disabled = false;
  chips($("cats"), kind === "sale" ? PACKS : categories(), draft.c, (v) => (draft.c = v));
  chips($("wallets"), kind === "sale" ? PAY : WALLETS, draft.w, (v) => (draft.w = v));
  $("sheet").showModal();
  $("sheet").scrollTop = 0;
  if (!x) $("amount").focus();
}
const problem = (text, field) => { $("error").textContent = text; $("sheet").scrollTop = 0; field?.focus(); };

$("form").onsubmit = async (e) => {
  e.preventDefault();
  if (!$("sheet").open || $("save").disabled) return; // دوستين ورا بعض
  const sale = draft.kind === "sale";
  const a = C.parseAmount($("amount").value);
  const email = $("email").value.trim().toLowerCase();
  const note = $("note").value.trim();
  if (!a) return problem("اكتب المبلغ بالأرقام، زي 50 أو 12.5", $("amount"));
  if (sale && !C.isEmail(email)) return problem("اكتب إيميل العميل صح", $("email"));
  if (draft.kind !== "in" && !draft.c) return problem(sale ? "اختار الباقة" : "اختار القسم");
  if (!draft.w) return problem("اختار المحفظة");
  if (!$("date").value || !$("time").value) return problem("اختار اليوم والساعة");
  if (draft.kind === "in" && note.includes("@")) return problem("دي شكلها بيعة. سجّلها من زرار كانفا.");
  const item = { t: sale ? "in" : draft.kind, d: $("date").value, h: $("time").value, a, c: draft.kind === "out" ? draft.c : "", w: draft.w, n: sale ? email : note };
  const extra = sale ? { sale: { email, pack: draft.c, user: $("user").value.trim(), phone: $("phone").value.trim(), note } } : {};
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
    if (!enqueue({ id: uuid(), item, ...extra })) return;
    prefs = { ...prefs, [`cat-${draft.kind}`]: draft.c, [`wallet-${draft.kind}`]: draft.w };
    write("prefs", prefs);
    toast(`اتسجل ${C.money(a)} جنيه.`);
  }
  $("sheet").close();
  month = item.d.slice(0, 7);
  render();
};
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
  const { r, ...item } = old;
  toast("اتمسحت من الشيت.", () => enqueue({ id: uuid(), item: { ...item, h: C.clock(item.h) || "12:00" } }));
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

// ---------- الربط ----------
function openLink() {
  $("link-state").textContent = link ? (data.mode === "live" ? "مربوط بشيت المصاريف وشيت الاشتراكات." : "مربوط بنسخة التجربة.") : "انسخ الاتنين دول من صفحة السكربت. بيتحفظوا على الموبايل ده بس.";
  $("url").value = link?.url ?? "";
  $("key").value = "";
  $("link-error").textContent = "";
  $("unlink").hidden = !link;
  $("settings").showModal();
}
$("open-settings").onclick = openLink;
$("status").onclick = () => (link && !trouble.startsWith("المفتاح") ? sync() : openLink());
$("link-form").onsubmit = async (e) => {
  e.preventDefault();
  if ($("link-go").disabled) return;
  const to = { url: $("url").value.trim(), key: $("key").value.trim() || link?.key };
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(to.url)) return void ($("link-error").textContent = "الرابط لازم يبدأ بـ script.google.com وآخره exec");
  if (!to.key) return void ($("link-error").textContent = "اكتب المفتاح السري");
  $("link-go").disabled = true;
  $("link-error").textContent = "";
  await busy?.done;
  const r = await call("load", { from: from() }, to);
  $("link-go").disabled = false;
  if (!r.ok) return void ($("link-error").textContent = why(r));
  link = to;
  data = r;
  write("link", to);
  write("data", r);
  $("settings").close();
  toast("اتربط بالشيت.");
  sync();
};
$("unlink").onclick = async () => {
  $("settings").close();
  if (!(await ask(queue.length ? "فيه حركات لسه موصلتش للشيت، وهتفضل على الموبايل. تفصل؟" : "بياناتك هتفضل في الشيت. تفصل الموبايل ده؟", "افصل", "رجوع"))) return;
  link = null;
  trouble = "";
  data = { items: [], balances: [], cats: [] };
  localStorage.removeItem("masareef.link");
  localStorage.removeItem("masareef.data");
  render();
};

document.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => openSheet(b.dataset.add)));
document.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { view = b.dataset.view; render(); }));
document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = () => b.closest("dialog").close()));
$("prev").onclick = () => { month = C.shiftMonth(month, -1); render(); };
$("next").onclick = () => { month = C.shiftMonth(month, 1); render(); };

// ---------- التنزيل على الموبايل ----------
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if (!installed && /iPhone|iPad/.test(navigator.userAgent)) {
  $("install-text").textContent = "نزّله الأول وبعدين اربطه: دوس مشاركة، وبعدها «إضافة إلى الشاشة الرئيسية».";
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
