// Checks data/deals.json before a build. Usage: node scripts/validate.mjs [--draft] [path/to/deals.json]
// --draft allows deals that are not yet checked (local preview only). The live build never allows them.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const isDate = s => {
 if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
 const [y, m, d] = s.split("-").map(Number), t = new Date(Date.UTC(y, m - 1, d));
 return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
};
const str = v => typeof v === "string" && v.trim() !== "";
const money = v => typeof v === "number" && Number.isFinite(v) && v > 0 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function validate(data, { allowUnchecked = false } = {}) {
 const errors = [], warnings = [];
 const E = m => errors.push(m), W = m => warnings.push(m);
 if (!data || typeof data !== "object" || Array.isArray(data)) { E("The file is not a JSON object."); return { errors, warnings }; }

 const wk = data.week || {};
 if (!isDate(wk.from)) E(`week.from must be a real date like 2026-12-07 (got ${JSON.stringify(wk.from)}).`);
 if (!isDate(wk.to)) E(`week.to must be a real date like 2026-12-13 (got ${JSON.stringify(wk.to)}).`);
 if (isDate(wk.from) && isDate(wk.to) && wk.to < wk.from) E(`week.to (${wk.to}) is before week.from (${wk.from}).`);
 if (!str(data.summary)) E("summary is missing. Write this week's note.");

 const cats = Array.isArray(data.categories) ? data.categories : [];
 if (!cats.length || !cats.every(str)) E("categories must be a list of category names.");
 if (new Set(cats).size !== cats.length) E("categories has a name listed twice.");

 const stores = Array.isArray(data.stores) ? data.stores : [];
 if (!stores.length) E("stores is missing or empty.");
 const ids = new Set(), slugs = new Set(), storeById = {};
 stores.forEach((s, i) => {
  const at = `Store ${i + 1} (${s && s.name || "no name"})`;
  if (!s || typeof s !== "object") { E(`${at}: not an object.`); return; }
  for (const f of ["id", "slug", "name", "url", "note"]) if (!str(s[f])) E(`${at}: "${f}" is missing.`);
  if (str(s.slug) && !SLUG.test(s.slug)) E(`${at}: slug "${s.slug}" must be lowercase letters, numbers and dashes.`);
  if (str(s.url) && !/^https:\/\//.test(s.url)) E(`${at}: url must start with https://.`);
  if (!isDate(s.ends)) E(`${at}: "ends" must be a real date (got ${JSON.stringify(s.ends)}).`);
  else if (isDate(wk.from) && s.ends < wk.from) E(`${at}: leaflet ends ${s.ends}, before this week starts (${wk.from}).`);
  if (ids.has(s.id)) E(`${at}: id "${s.id}" is used twice.`);
  if (slugs.has(s.slug)) E(`${at}: slug "${s.slug}" is used twice.`);
  if (["about", "privacy", "contact", "rocket", "assets"].includes(s.slug)) E(`${at}: slug "${s.slug}" clashes with a site page.`);
  ids.add(s.id); slugs.add(s.slug); storeById[s.id] = s;
 });

 const deals = Array.isArray(data.deals) ? data.deals : [];
 if (!deals.length) E("deals is missing or empty.");
 const seen = new Set(); let unchecked = 0;
 deals.forEach((d, i) => {
  const at = `Deal ${i + 1} (${d && d.name || "no name"}${d && d.store ? ", " + d.store : ""})`;
  if (!d || typeof d !== "object") { E(`Deal ${i + 1}: not an object.`); return; }
  if (!str(d.store)) E(`${at}: "store" is missing.`);
  else if (!storeById[d.store]) E(`${at}: unknown store "${d.store}". Use one of: ${[...ids].join(", ")}.`);
  if (!str(d.cat)) E(`${at}: "cat" is missing.`);
  else if (!cats.includes(d.cat)) E(`${at}: unknown category "${d.cat}". Use one of: ${cats.join(", ")}.`);
  for (const f of ["name", "size", "region"]) if (!str(d[f])) E(`${at}: "${f}" is missing.`);
  if (!money(d.price)) E(`${at}: price must be a number in rand with at most 2 decimals (got ${JSON.stringify(d.price)}).`);
  // was = null when the leaflet prints no old price (Boxer and Usave usually don't)
  if (d.was !== null && !money(d.was)) E(`${at}: was must be null (no old price on the leaflet) or a number in rand with at most 2 decimals (got ${JSON.stringify(d.was)}).`);
  if (money(d.price) && money(d.was) && d.price >= d.was) E(`${at}: price R${d.price} is not lower than the old price R${d.was}.`);
  if (typeof d.cond !== "string") E(`${at}: "cond" must be text ("" when there is no condition).`);
  if (d.ends !== null && d.ends !== undefined) {
   if (!isDate(d.ends)) E(`${at}: "ends" must be null or a real date (got ${JSON.stringify(d.ends)}).`);
   else if (isDate(wk.from) && d.ends < wk.from) E(`${at}: ends ${d.ends}, before this week starts (${wk.from}).`);
  }
  if (typeof d.checked !== "boolean") E(`${at}: "checked" must be true or false.`);
  else if (!d.checked) unchecked++;
  const key = [d.store, d.name, d.size].join("|").toLowerCase();
  if (seen.has(key)) W(`${at}: listed twice for the same store and size.`);
  seen.add(key);
 });
 if (unchecked) (allowUnchecked ? W : E)(`${unchecked} of ${deals.length} deals are not checked yet ("checked": false). Every price must be reviewed before it goes live.`);
 for (const s of stores) if (str(s.id) && !deals.some(d => d.store === s.id)) W(`Store ${s.name}: has no deals this week.`);
 return { errors, warnings };
}

export function report({ errors, warnings }, label = "deals.json") {
 for (const w of warnings) console.warn(`  warning: ${w}`);
 if (errors.length) {
  console.error(`\n${label} has ${errors.length} problem${errors.length === 1 ? "" : "s"}:`);
  for (const e of errors) console.error(`  - ${e}`);
  console.error("");
 }
 return errors.length === 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
 const args = process.argv.slice(2), draft = args.includes("--draft");
 const file = args.find(a => !a.startsWith("--")) || fileURLToPath(new URL("../data/deals.json", import.meta.url));
 let data;
 try { data = JSON.parse(readFileSync(file, "utf8")); }
 catch (e) { console.error(`Could not read ${file}: ${e.message}`); process.exit(1); }
 const ok = report(validate(data, { allowUnchecked: draft }), file);
 if (ok) console.log(`${file} is OK${draft ? " (draft mode)" : ""}.`);
 process.exit(ok ? 0 : 1);
}
