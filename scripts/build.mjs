// Builds the site: data/deals.json + src/templates -> dist/
// node scripts/build.mjs          live build: refuses unchecked deals and missing site details
// node scripts/build.mjs --draft  local preview: allows sample data and fills in placeholders
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { validate, report } from "./validate.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = process.env.RS_OUT || join(ROOT, "dist");
const DATA = process.env.RS_DATA || join(ROOT, "data/deals.json");
const draft = process.argv.includes("--draft") || process.env.RS_DRAFT === "1";
const rd = p => readFileSync(join(ROOT, p), "utf8");
const fail = msg => { console.error(`\nBuild stopped: ${msg}\n`); process.exit(1); };

/* ---------- Config: site.config.json, overridden by environment variables (Netlify) ---------- */
const file = JSON.parse(process.env.RS_CONFIG ? readFileSync(process.env.RS_CONFIG, "utf8") : rd("site.config.json"));
const env = (name, fallback) => (process.env[name] !== undefined && process.env[name] !== "" ? process.env[name] : fallback) || "";
const cfg = {
 siteName: file.siteName || "Rocket Specials",
 siteUrl: env("SITE_URL", file.siteUrl || process.env.URL).replace(/\/+$/, ""),
 contactEmail: env("CONTACT_EMAIL", file.contactEmail),
 adClient: env("ADSENSE_CLIENT", file.adsense?.client).trim(),
 adInFeedSlot: env("ADSENSE_INFEED_SLOT", file.adsense?.inFeedSlot).trim(),
 adInFeedLayoutKey: env("ADSENSE_INFEED_LAYOUT_KEY", file.adsense?.inFeedLayoutKey).trim(),
 adDisplaySlot: env("ADSENSE_DISPLAY_SLOT", file.adsense?.displaySlot).trim(),
 analytics: env("ANALYTICS_PROVIDER", file.analytics?.provider).trim().toLowerCase(),
 analyticsId: env("ANALYTICS_ID", file.analytics?.id).trim()
};
const problems = [];
if (!cfg.siteUrl) (draft ? null : problems.push("siteUrl is not set (site.config.json or SITE_URL)."));
if (!cfg.contactEmail) (draft ? null : problems.push("contactEmail is not set (site.config.json or CONTACT_EMAIL)."));
if (cfg.adClient && !/^ca-pub-\d{10,20}$/.test(cfg.adClient)) problems.push(`AdSense client "${cfg.adClient}" should look like ca-pub-1234567890123456.`);
if (cfg.analytics && !["ga4", "plausible"].includes(cfg.analytics)) problems.push(`analytics.provider must be "ga4", "plausible" or empty (got "${cfg.analytics}").`);
if (cfg.analytics && !cfg.analyticsId) problems.push(`analytics.id is empty: set the GA4 measurement ID (G-...) or the Plausible site domain.`);
if (problems.length) fail("\n  - " + problems.join("\n  - "));
if (!cfg.siteUrl) cfg.siteUrl = "http://localhost:4173";
if (!cfg.contactEmail) cfg.contactEmail = "hello@example.co.za";
// Folder the site lives in, e.g. "/rocket-specials" for https://user.github.io/rocket-specials ("" at a domain root).
// Templates write links as "/about/"; withBase() puts this folder in front of them.
const BASE = new URL(cfg.siteUrl).pathname.replace(/\/+$/, "");
const withBase = html => BASE ? html.replace(/\b(href|src)="\/(?!\/)/g, `$1="${BASE}/`) : html;
const adsLive = !!cfg.adClient;
if (adsLive && !cfg.adInFeedSlot) console.warn("  warning: AdSense client is set but no in-feed slot ID; deal-list slots will be empty boxes.");

/* ---------- Data ---------- */
let data;
try { data = JSON.parse(readFileSync(DATA, "utf8")); } catch (e) { fail(`data/deals.json could not be read: ${e.message}`); }
if (!report(validate(data, { allowUnchecked: draft }), "data/deals.json")) fail("fix data/deals.json and build again.");

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (s, o) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-ZA", { timeZone: "UTC", ...o }); };
const short = s => fmt(s, { day: "numeric", month: "short" });
const long = s => fmt(s, { weekday: "short", day: "numeric", month: "short" });
const rand = n => { const [r, c] = n.toFixed(2).split("."); return `R${Number(r).toLocaleString("en-ZA")}<small>${c}</small>`; };
const listJoin = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];

const STORES = data.stores, CATS = data.categories;
const storeById = Object.fromEntries(STORES.map(s => [s.id, s]));
const DEALS = data.deals.map(d => ({ ...d, ends: d.ends || storeById[d.store].ends, sname: storeById[d.store].name }));
const weekText = `${short(data.week.from)} to ${short(data.week.to)}`;
const AD_FIRST = 3, AD_EVERY = 5;
/* Deals with no old price count as 0% saving, so they sort after every deal with a known saving */
const saving = d => d.was ? (d.was - d.price) / d.was : 0;
const bySaving = (a, b) => saving(b) - saving(a);

/* ---------- Ad slots: placeholders until an AdSense client ID is configured ---------- */
function adInFeed(k) {
 const attrs = `id="ad${k}" role="complementary" aria-label="Advertisement"`;
 if (!adsLive) return `<div class="ad" ${attrs}>Advertisement</div>`;
 const unit = cfg.adInFeedSlot ? `<ins class="adsbygoogle" style="display:block" data-ad-client="${esc(cfg.adClient)}" data-ad-slot="${esc(cfg.adInFeedSlot)}" ${cfg.adInFeedLayoutKey ? `data-ad-format="fluid" data-ad-layout-key="${esc(cfg.adInFeedLayoutKey)}"` : `data-ad-format="auto" data-full-width-responsive="true"`}></ins>` : "";
 return `<div class="ad live" ${attrs}><span class="adl">Advertisement</span>${unit}</div>`;
}
function adWide() {
 const attrs = `role="complementary" aria-label="Advertisement"`;
 if (!adsLive) return `<div class="ad-wide" ${attrs}>Advertisement</div>`;
 const slot = cfg.adDisplaySlot || cfg.adInFeedSlot;
 const unit = slot ? `<ins class="adsbygoogle" style="display:block" data-ad-client="${esc(cfg.adClient)}" data-ad-slot="${esc(slot)}" data-ad-format="auto" data-full-width-responsive="true"></ins>` : "";
 return `<div class="ad-wide live" ${attrs}><span class="adl">Advertisement</span>${unit}</div>`;
}

/* ---------- Deal list pieces ---------- */
function card(d, i) {
 const off = d.was ? `<span class="off"><s>R${d.was.toFixed(2)}</s><strong>Save ${Math.round(saving(d) * 100)}%</strong></span>` : "";
 return `<article class="card" style="--i:${Math.min(i, 10)}" data-store="${esc(d.store)}" data-cat="${esc(d.cat)}" data-sname="${esc(d.sname)}" data-price="${d.price}" data-was="${d.was || ""}">
  <div class="meta"><b>${esc(d.sname)}</b><span>Until ${esc(short(d.ends))}</span></div>
  <p class="name">${esc(d.name)} <span class="size">${esc(d.size)}</span></p>
  ${d.cond ? `<p class="cond">${esc(d.cond)}</p>` : ""}
  <div class="buy"><span class="stk" aria-label="R${d.price.toFixed(2)}">${rand(d.price)}</span>${off}</div>${draft && !d.checked ? review(d) : ""}
 </article>`;
}
// Draft preview only: what the reviewer needs to check on each unchecked deal. Never in a live build.
function review(d) {
 const src = !d.source ? "No source recorded"
  : /^https:\/\//.test(d.source) ? `<a href="${esc(d.source)}" target="_blank" rel="noopener">Open source</a>`
  : `Source: ${esc(d.source)}`;
 return `\n  <div class="rv"><b>Not checked</b> ${src}${d.review ? `<br>${esc(d.review)}` : ""}</div>`;
}
/* Slots are written once, between fixed-size segments of cards. The page script only refills the segments. */
function grid(list) {
 const segSize = k => k === 0 ? AD_FIRST : AD_EVERY;
 let segs = 0; for (let n = 0; n < list.length; segs++) n += segSize(segs);
 let at = 0, html = "";
 for (let k = 0; k < segs; k++) {
  const part = list.slice(at, at + segSize(k));
  html += `<div class="seg" id="seg${k}">${part.map((d, j) => card(d, at + j)).join("\n")}</div>\n`;
  at += part.length;
  if (k < segs - 1) html += adInFeed(k).replace(/^<div /, `<div${part.length === segSize(k) && at < list.length ? "" : " hidden"} `) + "\n";
 }
 return `<div class="grid" id="grid" data-first="${AD_FIRST}" data-every="${AD_EVERY}">
${html}<div class="empty" id="empty" hidden><p>No deals in this category for this store this week.</p><button type="button" id="reset">Show all deals</button></div>
</div><div id="pool" hidden></div>`;
}
const chip = (g, v, label, on, c, extra = "") => `<button class="chip" type="button" data-g="${g}" data-v="${esc(v)}"${extra} aria-pressed="${on}"${c || on ? "" : " disabled"}>${esc(label)} <em>${c}</em></button>`;
function filters(list, withStores) {
 const n = (store, cat) => list.filter(d => (store === "all" || d.store === store) && (cat === "all" || d.cat === cat)).length;
 const stores = withStores ? `<div class="scr"><div class="chips" id="stores" role="group" aria-label="Retailer">${chip("store", "all", "All stores", true, n("all", "all"))}${STORES.map(s => chip("store", s.id, s.name, false, n(s.id, "all"), ` data-name="${esc(s.name)}"`)).join("")}</div></div>\n  ` : "";
 return `<section class="filters" id="filters" aria-label="Filter deals"><div class="wrap">
  ${stores}<div class="scr cats"><div class="chips" id="cats" role="group" aria-label="Category">${chip("cat", "all", "Everything", true, list.length)}${CATS.map(c => chip("cat", c, c, false, n("all", c))).join("")}</div></div>
</div></section>`;
}
const results = n => `<section class="wrap row" aria-label="Results">
  <div class="l"><span id="count" aria-live="polite">${n} deal${n === 1 ? "" : "s"}</span><button class="clear" type="button" id="clear" hidden>Clear filters</button></div>
  <label class="sort"><span class="vh">Sort by</span><select id="sort" aria-label="Sort deals"><option value="save">Biggest saving</option><option value="low">Lowest price</option><option value="store">By retailer</option></select></label>
</section>`;

const ROCKET_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true"><path class="fl" d="M13 24h6l-3 7z" fill="#ffd400"/><path d="M10 19l-4 6 5-1zM22 19l4 6-5-1z" fill="#d7191f"/><path d="M16 2c5 4 6 12 4 22h-8c-2-10-1-18 4-22z" fill="#f4f4f4" stroke="#161616" stroke-width="1.5"/><path d="M16 2c2.5 2 4 4.5 4.6 7h-9.2C12 6.5 13.5 4 16 2z" fill="#d7191f"/><circle cx="16" cy="13" r="2.6" fill="#ffd400" stroke="#161616" stroke-width="1.3"/></svg>`;
const TIPS = rd("src/templates/tips.html");
function notes(store) {
 const left = store
  ? `<h2 class="nh">${ROCKET_SVG}This week at ${esc(store.name)}</h2>
    <p>${esc(store.note)}</p>
    <p>This leaflet runs until ${esc(long(store.ends))}.</p>
    <div class="by"><div><small>Across all ${STORES.length} stores</small><p>${esc(data.summary)}</p></div></div>`
  : `<h2 class="nh">${ROCKET_SVG}This week's mission</h2>
    <p>${esc(data.summary)}</p>
    <div class="by">${STORES.map((s, i) => `<div><small>Stop ${i + 1}</small><h3><a href="/${esc(s.slug)}/">${esc(s.name)}</a></h3><p>${esc(s.note)}</p></div>`).join("")}</div>`;
 return `<section class="notes" aria-label="This week's notes and shopping tips"><div class="wrap">
  <div>
    ${left}
  </div>
${TIPS}</div></section>`;
}
function leaflets(store) {
 /* Where the prices came from, grouped by source: "Gauteng leaflet: Boxer and Usave; Online shop: Shoprite..." */
 const bySource = {};
 for (const d of DEALS.filter(d => !store || d.store === store.id)) (bySource[d.region] ||= new Set()).add(d.sname);
 const sources = Object.entries(bySource).map(([r, names]) => store ? r : `${r}: ${listJoin([...names])}`).join("; ");
 const official = (store ? [store] : STORES).map(s => `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.name)} <small>until ${esc(short(s.ends))}</small></a></li>`).join("");
 const others = STORES.filter(s => s !== store).map(s => `<li><a href="/${esc(s.slug)}/">${esc(s.name)} <small>${DEALS.filter(d => d.store === s.id).length} deals</small></a></li>`).join("");
 return `<section class="leaflets"><div class="wrap">
  <h2>${store ? "Official leaflet" : "Official leaflets"}</h2>
  <ul class="ll">${official}</ul>
  <h2>${store ? "Other retailers" : "Specials by retailer"}</h2>
  <ul class="ll">${others}</ul>
  <p class="note">Prices are as advertised by each retailer (${esc(sources)}) and can differ by region and store. Some deals need the retailer's loyalty card. Check in store before you buy. We are not affiliated with any retailer listed.</p>
</div></section>`;
}

/* ---------- Head extras: AdSense and analytics, both switched by config only ---------- */
let headExtra = "";
if (adsLive) headExtra += `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(cfg.adClient)}" crossorigin="anonymous"></script>\n`;
if (cfg.analytics === "ga4") headExtra += `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(cfg.analyticsId)}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());gtag("config",${JSON.stringify(cfg.analyticsId)});window.rsTrack=function(n,p){gtag("event",n,p)}</script>\n`;
if (cfg.analytics === "plausible") headExtra += `<script defer data-domain="${esc(cfg.analyticsId)}" src="https://plausible.io/js/script.js"></script>
<script>window.plausible=window.plausible||function(){(window.plausible.q=window.plausible.q||[]).push(arguments)};window.rsTrack=function(n,p){window.plausible(n,{props:p})}</script>\n`;
const analyticsText = cfg.analytics === "plausible"
 ? "We use Plausible Analytics to count visits and see which pages are used, so we can improve the site. Plausible does not use cookies and does not collect personal data."
 : cfg.analytics === "ga4"
  ? "We use Google Analytics to count visits and see which pages are used, so we can improve the site. Google Analytics uses cookies, and this data is not used to identify you."
  : "We use analytics to count visits and see which pages are used, so we can improve the site. This data is not used to identify you.";

/* ---------- Assets ---------- */
rmSync(DIST, { recursive: true, force: true });
const out = (p, s) => { const f = join(DIST, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, s); };
const ver = {};
for (const a of ["styles.css", "app.js", "game.js"]) {
 const s = rd("src/" + a); out("assets/" + a, s);
 ver[a] = createHash("sha1").update(s).digest("hex").slice(0, 8);
}

/* ---------- Pages ---------- */
const LAYOUT = rd("src/templates/layout.html");
const fill = (tpl, vars) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => { if (!(k in vars)) fail(`template uses {{${k}}} but the build does not set it.`); return vars[k]; });
const pages = [];
function page(path, { title, desc, main, bodyAttrs = "", scripts = "", index = true }) {
 const canonical = cfg.siteUrl + path;
 const html = fill(LAYOUT, {
  title: esc(title), desc: esc(desc), canonical: esc(canonical), siteName: esc(cfg.siteName),
  robots: index ? "" : `<meta name="robots" content="noindex">\n`,
  v_css: ver["styles.css"], v_app: ver["app.js"], head_extra: headExtra,
  body_attrs: bodyAttrs, scripts,
  main: (draft ? `<div class="draftbar">Review copy. ${DEALS.filter(d => !d.checked).length} of ${DEALS.length} prices not checked yet. Not the live site.</div>\n` : "") + main
 });
 out(path === "/404.html" ? "404.html" : join(path, "index.html"), withBase(html));
 if (index) pages.push({ path, title });
}

const allSorted = [...DEALS].sort(bySaving);
page("/", {
 title: `${cfg.siteName}: grocery specials this week`,
 desc: `${cfg.siteName}: this week's grocery specials from ${listJoin(STORES.map(s => s.name))} in one place.`,
 main: fill(rd("src/templates/home.html"), {
  week: esc(weekText), filters: filters(allSorted, true), results: results(allSorted.length),
  grid: grid(allSorted), notes: notes(null), leaflets: leaflets(null)
 })
});
for (const s of STORES) {
 const list = allSorted.filter(d => d.store === s.id);
 page(`/${s.slug}/`, {
  title: `${s.name} specials this week (${weekText}) | ${cfg.siteName}`,
  desc: `${list.length} ${s.name} grocery specials for ${weekText}: prices, pack sizes, loyalty card deals and end dates. ${s.note}`,
  bodyAttrs: ` data-store="${esc(s.id)}"`,
  main: fill(rd("src/templates/retailer.html"), {
   storeName: esc(s.name), week: esc(weekText), filters: filters(list, false), results: results(list.length),
   grid: grid(list), notes: notes(s), leaflets: leaflets(s)
  })
 });
}
const storeNames = esc(listJoin(STORES.map(s => s.name)));
page("/about/", { title: `About | ${cfg.siteName}`, desc: `What ${cfg.siteName} is, where the prices come from and how the site is paid for.`, main: fill(rd("src/templates/about.html"), { storeNames }) });
page("/privacy/", { title: `Privacy policy | ${cfg.siteName}`, desc: `What information ${cfg.siteName} collects, how adverts and cookies work, and your rights under POPIA.`, main: fill(rd("src/templates/privacy.html"), { analyticsText: esc(analyticsText) }) });
page("/contact/", { title: `Contact | ${cfg.siteName}`, desc: `Report a wrong price or an expired deal, or ask about advertising on ${cfg.siteName}.`, main: fill(rd("src/templates/contact.html"), { contactEmail: esc(cfg.contactEmail) }) });
page("/rocket/", {
 title: `Rocket break: a quick game | ${cfg.siteName}`,
 desc: "Rocket break: a small game for the till queue. Fly the rocket and collect the yellow price stickers.",
 main: fill(rd("src/templates/rocket.html"), { adTop: adWide(), adBottom: adWide(), storeLinks: listJoin(STORES.map(s => `<a href="/${esc(s.slug)}/">${esc(s.name)}</a>`)) }),
 scripts: `<script src="/assets/game.js?v=${ver["game.js"]}" defer></script>\n`
});
page("/404.html", { title: `Page not found | ${cfg.siteName}`, desc: "This page could not be found.", main: rd("src/templates/404.html"), index: false });

/* ---------- Site files ---------- */
const today = new Date().toISOString().slice(0, 10);
out("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(p => `  <url><loc>${esc(cfg.siteUrl + p.path)}</loc><lastmod>${today}</lastmod></url>`).join("\n")}
</urlset>
`);
out("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${cfg.siteUrl}/sitemap.xml\n`);
// ads.txt only counts at the root of a domain, so in a folder (GitHub Pages project site) AdSense cannot verify it.
if (adsLive && BASE) console.warn(`  warning: the site is in a folder (${BASE}); AdSense needs ads.txt at the domain root, so use your own domain before switching ads on.`);
if (adsLive) out("ads.txt", `google.com, ${cfg.adClient.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0\n`);
out("favicon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#ffd400"/><rect x="10" y="10" width="44" height="44" rx="8" fill="#fff"/><text x="32" y="46" text-anchor="middle" font-family="Archivo,Arial Black,Arial,sans-serif" font-weight="900" font-size="36" fill="#d7191f">R</text></svg>\n`);

const titles = pages.map(p => p.title);
if (new Set(titles).size !== titles.length) fail("two pages have the same title.");
console.log(`Built ${pages.length} pages into dist/ ${draft ? "(DRAFT: sample data allowed, not for publishing)" : ""}`);
console.log(`  ads: ${adsLive ? "live AdSense units, ads.txt written" : "placeholders (no AdSense client set)"}`);
console.log(`  analytics: ${cfg.analytics || "off"}`);
