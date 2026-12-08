/* Rocket Specials: menu, ad slots, filters, sort and the hide-on-scroll filter bar.
   The deal cards and ad slots are already in the HTML (written by the build).
   This script only shows, hides and reorders them. It never creates or removes an ad slot. */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const track = (name, props) => { try { if (window.rsTrack) window.rsTrack(name, props || {}); } catch (e) {} };
const smooth = () => matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth";

/* Burger menu: opens on tap, closes on a link, an outside tap or Escape */
const bg = $("burger"), mn = $("menu");
if (bg && mn) {
 const setMenu = o => { bg.setAttribute("aria-expanded", o); mn.hidden = !o; if (o) mn.querySelector("a").focus(); };
 bg.addEventListener("click", e => { e.stopPropagation(); setMenu(mn.hidden); });
 mn.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
 document.addEventListener("click", e => { if (!mn.hidden && !e.target.closest("#menu")) setMenu(false); });
 document.addEventListener("keydown", e => { if (e.key === "Escape" && !mn.hidden) { setMenu(false); bg.focus(); } });
}

/* Live AdSense units: each slot is pushed once, and only once it is visible (a hidden slot has no width) */
const pushAds = () => {
 for (const a of document.querySelectorAll(".ad.live,.ad-wide.live")) {
  const ins = a.querySelector("ins.adsbygoogle");
  if (!ins || a.hidden || ins.dataset.pushed) continue;
  ins.dataset.pushed = "1";
  try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
 }
};

const grid = $("grid");
if (!grid) { pushAds(); return; }

/* ---------- Deal list ---------- */
const fixedStore = document.body.dataset.store || "";
const KEY = fixedStore ? "rs-filters-" + fixedStore : "ws-filters";
const AD_FIRST = +grid.dataset.first, AD_EVERY = +grid.dataset.every;
const segSize = k => k === 0 ? AD_FIRST : AD_EVERY;
const segs = [...grid.querySelectorAll(".seg")], pool = $("pool");
const cards = [...grid.querySelectorAll(".card")].map((el, i) => ({
 el, i, store: el.dataset.store, cat: el.dataset.cat, sname: el.dataset.sname,
 price: +el.dataset.price, was: +el.dataset.was || 0
}));
const storeChips = [...document.querySelectorAll('#stores .chip')];
const catChips = [...document.querySelectorAll('#cats .chip')];
const has = (list, v) => v === "all" || list.some(c => c.dataset.v === v);

let st = { store: fixedStore || "all", cat: "all", sort: "save" };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
if (fixedStore) st.store = fixedStore;
/* Drop a remembered retailer or category that is not on the page this week */
if (!fixedStore && !has(storeChips, st.store)) st.store = "all";
if (!has(catChips, st.cat)) st.cat = "all";
if (!["save", "low", "store"].includes(st.sort)) st.sort = "save";
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ store: fixedStore ? undefined : st.store, cat: st.cat, sort: st.sort })); } catch (e) {} };

const match = (c, store, cat) => (store === "all" || c.store === store) && (cat === "all" || c.cat === cat);
const n = (store, cat) => cards.filter(c => match(c, store, cat)).length;

/* Counts on each chip reflect the other filter, so shoppers see what they'll get before tapping */
function chips() {
 const set = (b, on, count) => {
  b.setAttribute("aria-pressed", on);
  b.disabled = !(count || on);
  b.querySelector("em").textContent = count;
 };
 for (const b of storeChips) set(b, st.store === b.dataset.v, n(b.dataset.v, st.cat));
 for (const b of catChips) set(b, st.cat === b.dataset.v, n(st.store, b.dataset.v));
 $("sort").value = st.sort;
 $("clear").hidden = (fixedStore || st.store === "all") && st.cat === "all";
 for (const g of ["stores", "cats"]) {
  const r = $(g); if (!r) continue;
  const a = r.querySelector('[aria-pressed="true"]');
  if (a) r.scrollLeft = a.offsetLeft - r.clientWidth / 2 + a.offsetWidth / 2;
 }
}
function intro() {
 if (fixedStore) return;
 const s = storeChips.find(b => b.dataset.v === st.store && st.store !== "all");
 $("title").textContent = s ? `${s.dataset.name} specials` : "Grocery specials";
}
const SORTS = {
 /* No old price (was = 0) counts as 0% saving and sorts last */
 save: (a, b) => (b.was ? (b.was - b.price) / b.was : 0) - (a.was ? (a.was - a.price) / a.was : 0),
 low: (a, b) => a.price - b.price,
 store: (a, b) => a.sname.localeCompare(b.sname) || a.price - b.price
};
function render(animate) {
 const list = cards.filter(c => match(c, st.store, st.cat));
 list.sort((a, b) => SORTS[st.sort](a, b) || a.i - b.i);
 $("count").textContent = `${list.length} deal${list.length === 1 ? "" : "s"}`;
 $("empty").hidden = list.length > 0;
 const shown = new Set(list);
 for (const c of cards) if (!shown.has(c)) { c.el.hidden = true; pool.append(c.el); }
 let at = 0;
 segs.forEach((seg, k) => {
  const part = list.slice(at, at + segSize(k));
  part.forEach((c, j) => { c.el.hidden = false; c.el.style.setProperty("--i", Math.min(at + j, 10)); seg.append(c.el); });
  at += part.length;
  const a = $("ad" + k);
  if (a) a.hidden = !(part.length === segSize(k) && at < list.length);
 });
 if (animate) {
  /* Replay the rise-in and sticker stamp, as when the cards first load */
  const els = list.flatMap(c => [c.el, c.el.querySelector(".stk")]);
  for (const e of els) e.style.animation = "none";
  void grid.offsetWidth;
  for (const e of els) e.style.animation = "";
 }
 pushAds();
}
function all(animate) { chips(); intro(); render(animate); save(); }

/* After a filter tap, bring the first result into view if the shopper had scrolled down */
const toTop = () => {
 const y = $("count").getBoundingClientRect().top + scrollY - $("filters").offsetHeight - 8;
 if (scrollY > y) scrollTo({ top: y, behavior: smooth() });
};
document.addEventListener("click", e => {
 const b = e.target.closest(".chip");
 if (b && !b.disabled) {
  st[b.dataset.g] = b.dataset.v; all(true); toTop();
  track("filter", { group: b.dataset.g, value: b.dataset.v, page: fixedStore || "home" });
  return;
 }
 if (e.target.id === "reset" || e.target.id === "clear") {
  if (!fixedStore) st.store = "all";
  st.cat = "all"; all(true); toTop();
  track("filter_clear", { page: fixedStore || "home" });
 }
});
/* Phones: hide the filter bar while scrolling down through deals, show it again on any scroll up */
let lastY = scrollY;
addEventListener("scroll", () => {
 const y = scrollY, f = $("filters");
 if (innerWidth < 700 && y > lastY + 6 && y > 320) f.classList.add("away");
 else if (y < lastY - 6 || y < 320) f.classList.remove("away");
 lastY = y;
}, { passive: true });
$("sort").addEventListener("change", e => {
 st.sort = e.target.value; render(true); save();
 track("sort", { value: st.sort, page: fixedStore || "home" });
});

all(false);
})();
