// Tiny local preview server for dist/ (no dependencies). Builds a draft first unless --no-build.
// node scripts/serve.mjs [--no-build]   ->  http://localhost:4173
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const PORT = Number(process.env.PORT) || 4173;
if (!process.argv.includes("--no-build")) execFileSync(process.execPath, [join(ROOT, "scripts/build.mjs"), "--draft"], { stdio: "inherit", env: { ...process.env, SITE_URL: `http://localhost:${PORT}` } });

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".json": "application/json" };
createServer(async (req, res) => {
 let p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[\/\\])+/, "");
 let f = join(DIST, p);
 if (!f.startsWith(DIST)) { res.writeHead(403).end(); return; }
 try {
  if ((await stat(f)).isDirectory()) {
   if (!p.endsWith("/") && !p.endsWith("\\")) { res.writeHead(301, { Location: req.url.replace(/(\?|$)/, "/$1") }).end(); return; }
   f = join(f, "index.html");
  }
  const body = await readFile(f);
  res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }).end(body);
 } catch {
  res.writeHead(404, { "Content-Type": TYPES[".html"] }).end(await readFile(join(DIST, "404.html")).catch(() => "Not found"));
 }
}).listen(PORT, () => console.log(`Rocket Specials preview: http://localhost:${PORT}`));
