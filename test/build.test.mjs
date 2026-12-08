import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { validate } from "../scripts/validate.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const sample = () => JSON.parse(readFileSync(join(ROOT, "test/fixture-deals.json"), "utf8"));
const checked = () => { const d = sample(); d.deals.forEach(x => (x.checked = true)); return d; };
const tmp = mkdtempSync(join(tmpdir(), "rs-test-"));
process.on("exit", () => rmSync(tmp, { recursive: true, force: true }));

function build(data, env = {}, args = []) {
 const dataFile = join(tmp, `deals-${Math.random().toString(36).slice(2)}.json`);
 const out = join(tmp, `dist-${Math.random().toString(36).slice(2)}`);
 writeFileSync(dataFile, JSON.stringify(data));
 const r = spawnSync(process.execPath, [join(ROOT, "scripts/build.mjs"), ...args], {
  encoding: "utf8",
  env: { ...process.env, URL: "", SITE_URL: "https://rocketspecials.test", CONTACT_EMAIL: "team@rocketspecials.test", RS_DATA: dataFile, RS_OUT: out, ...env }
 });
 return { ...r, out, read: p => readFileSync(join(out, p), "utf8") };
}

test("sample data passes in draft mode but not live", () => {
 assert.deepEqual(validate(sample(), { allowUnchecked: true }).errors, []);
 assert.match(validate(sample()).errors.join("\n"), /not checked/);
 assert.deepEqual(validate(checked()).errors, []);
});

test("validator rejects broken deals with clear messages", () => {
 const cases = [
  [d => { const x = d.deals.find(y => y.was); x.price = x.was; }, /not lower than the old price/],
  [d => (d.deals[0].store = "spar"), /unknown store "spar"/],
  [d => (d.deals[0].cat = "Liquor"), /unknown category "Liquor"/],
  [d => (d.deals[0].ends = "2026-02-30"), /"ends" must be null or a real date/],
  [d => (d.week.to = "13 Dec"), /week.to must be a real date/],
  [d => delete d.deals[0].size, /"size" is missing/],
  [d => (d.deals[0].price = 19.999), /at most 2 decimals/],
  [d => (d.stores[0].ends = "2026-11-30"), /before this week starts/],
  [d => (d.summary = ""), /summary is missing/],
  [d => delete d.deals[0].was, /was must be null/],
  [d => (d.deals[0].was = "R20"), /was must be null/]
 ];
 for (const [breakIt, msg] of cases) {
  const d = checked(); breakIt(d);
  assert.match(validate(d).errors.join("\n"), msg);
 }
});

test("a broken file stops the build", () => {
 const d = checked(); d.deals.find(x => x.name === "Beef stewing meat").price = 500;
 const r = build(d);
 assert.equal(r.status, 1);
 assert.match(r.stderr, /Beef stewing meat.*not lower than the old price/);
});

test("live build refuses unchecked deals and missing site details", () => {
 assert.equal(build(sample()).status, 1);
 // the real site.config.json is filled in, so use an empty one to prove the check still works
 const emptyCfg = join(tmp, "empty-config.json");
 writeFileSync(emptyCfg, JSON.stringify({ siteName: "Rocket Specials", siteUrl: "", contactEmail: "" }));
 assert.match(build(checked(), { SITE_URL: "", CONTACT_EMAIL: "", RS_CONFIG: emptyCfg }).stderr, /siteUrl is not set[\s\S]*contactEmail is not set/);
});

test("every deal is in the HTML and ad slots follow the placement rules", () => {
 const r = build(checked());
 assert.equal(r.status, 0, r.stderr);
 const home = r.read("index.html");
 assert.equal((home.match(/<article class="card"/g) || []).length, 24);
 // 24 deals: 3, then 5s -> slots after deals 3, 8, 13, 18, 23 (the last one has a deal after it, so visible)
 const slots = [...home.matchAll(/<div( hidden)? class="ad" id="ad(\d+)"/g)];
 assert.equal(slots.length, 5);
 assert.ok(slots.every(s => !s[1]), "all slots visible when every segment is full");
 assert.ok(home.indexOf('id="ad0"') > home.indexOf('id="seg0"') && home.indexOf('id="ad0"') < home.indexOf('id="seg1"'));
 const seg0 = home.slice(home.indexOf('id="seg0"'), home.indexOf('id="ad0"'));
 assert.equal((seg0.match(/class="card"/g) || []).length, 3);
 // Retailer page: Boxer has 5 deals -> one slot after the 3rd
 const boxer = r.read("boxer/index.html");
 assert.equal((boxer.match(/<article class="card"/g) || []).length, 5);
 assert.equal((boxer.match(/class="ad"/g) || []).length, 1);
 assert.match(boxer, /<title>Boxer specials this week/);
 assert.doesNotMatch(boxer, /id="stores"/);
});

test("AdSense switch: placeholders without an ID, live units and ads.txt with one", () => {
 const off = build(checked());
 assert.ok(!existsSync(join(off.out, "ads.txt")));
 assert.doesNotMatch(off.read("index.html"), /adsbygoogle/);
 const on = build(checked(), { ADSENSE_CLIENT: "ca-pub-1234567890123456", ADSENSE_INFEED_SLOT: "111", ADSENSE_DISPLAY_SLOT: "222" });
 assert.equal(on.status, 0, on.stderr);
 assert.equal(on.read("ads.txt"), "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
 const home = on.read("index.html");
 assert.match(home, /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-1234567890123456/);
 assert.equal((home.match(/<ins class="adsbygoogle"/g) || []).length, 5);
 assert.equal((home.match(/>Advertisement</g) || []).length, 5);
 assert.equal((on.read("rocket/index.html").match(/data-ad-slot="222"/g) || []).length, 2);
});

test("SEO: sitemap lists every page, titles unique, canonical and robots", () => {
 const r = build(checked());
 const sm = r.read("sitemap.xml");
 for (const p of ["/", "/boxer/", "/shoprite/", "/usave/", "/pick-n-pay/", "/checkers/", "/about/", "/privacy/", "/contact/", "/rocket/"]) {
  assert.match(sm, new RegExp(`<loc>https://rocketspecials\\.test${p}</loc>`));
  const html = r.read(join(p, "index.html"));
  assert.match(html, new RegExp(`<link rel="canonical" href="https://rocketspecials\\.test${p}">`));
  assert.match(html, /<html lang="en-ZA">/);
 }
 assert.doesNotMatch(sm, /404/);
 assert.match(r.read("robots.txt"), /Sitemap: https:\/\/rocketspecials\.test\/sitemap\.xml/);
 assert.match(r.read("contact/index.html"), /team@rocketspecials\.test/);
});

test("site in a folder (GitHub Pages): links, assets and sitemap include the folder", () => {
 const r = build(checked(), { SITE_URL: "https://someone.github.io/rocket-specials/" });
 assert.equal(r.status, 0, r.stderr);
 const home = r.read("index.html");
 assert.match(home, /href="\/rocket-specials\/assets\/styles\.css\?v=/);
 assert.match(home, /src="\/rocket-specials\/assets\/app\.js\?v=/);
 assert.match(home, /href="\/rocket-specials\/boxer\/"/);
 assert.match(home, /<link rel="canonical" href="https:\/\/someone\.github\.io\/rocket-specials\/">/);
 assert.doesNotMatch(home, /(href|src)="\/(?!rocket-specials\/|\/)/, "no link points at the domain root");
 assert.match(r.read("rocket/index.html"), /src="\/rocket-specials\/assets\/game\.js/);
 assert.match(r.read("404.html"), /href="\/rocket-specials\/"/);
 assert.match(r.read("sitemap.xml"), /<loc>https:\/\/someone\.github\.io\/rocket-specials\/boxer\/<\/loc>/);
});

test("review notes appear only in the draft preview, never in a live build", () => {
 const d = sample(); d.deals[0].source = "https://example.co.za/p/1"; d.deals[0].review = "Check the card";
 const draft = build(d, {}, ["--draft"]);
 assert.equal(draft.status, 0, draft.stderr);
 const dh = draft.read("index.html");
 assert.match(dh, /class="draftbar"/);
 assert.match(dh, /<a href="https:\/\/example\.co\.za\/p\/1" target="_blank" rel="noopener">Open source<\/a><br>Check the card/);
 const live = build(checked()).read("index.html");
 assert.doesNotMatch(live, /class="rv"|class="draftbar"|Not checked/);
});

test("analytics loads only from config", () => {
 assert.doesNotMatch(build(checked()).read("index.html"), /gtag|plausible/);
 const ga = build(checked(), { ANALYTICS_PROVIDER: "ga4", ANALYTICS_ID: "G-TEST123" }).read("index.html");
 assert.match(ga, /googletagmanager\.com\/gtag\/js\?id=G-TEST123/);
 const pl = build(checked(), { ANALYTICS_PROVIDER: "plausible", ANALYTICS_ID: "rocketspecials.test" }).read("privacy/index.html");
 assert.match(pl, /data-domain="rocketspecials\.test"/);
 assert.match(pl, /Plausible does not use cookies/);
});

test("deals with no old price: accepted, no saving shown, sorted after known savings", () => {
 const d = checked();
 assert.ok(d.deals.some(x => x.was === null), "sample data has Boxer/Usave deals without an old price");
 assert.deepEqual(validate(d).errors, []);
 const r = build(d);
 assert.equal(r.status, 0, r.stderr);
 const home = r.read("index.html");
 const cards = [...home.matchAll(/<article class="card"[^>]*data-was="([^"]*)"[\s\S]*?<\/article>/g)];
 assert.equal(cards.length, 24);
 const firstNoWas = cards.findIndex(c => c[1] === "");
 assert.ok(firstNoWas > 0 && cards.slice(firstNoWas).every(c => c[1] === ""), "no-old-price deals come last");
 for (const c of cards) assert.equal(/Save \d+%/.test(c[0]), c[1] !== "");
});
