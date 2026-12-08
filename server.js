// Tiny static server + stats proxy. No dependencies: `node server.js`
// The API key is read from the FORTNITE_API_KEY environment variable (or a .env file)
// and is only ever sent from this server to fortnite-api.com, never to the browser.
const http = require("http"), fs = require("fs"), path = require("path");
const { parseStw } = require("./stw-parse.js");
try { for (const l of fs.readFileSync(path.join(__dirname, ".env"), "utf8").split(/\r?\n/)) { const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); } } catch {}
const KEY = process.env.FORTNITE_API_KEY || "", PORT = +process.env.PORT || 8080, ROOT = __dirname;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".webp": "image/webp", ".webmanifest": "application/manifest+json" };
const PUBLIC = new Set(["index.html", "app.js", "i18n.js", "config.js", "styles.css", "vbuck.js", "stwhero.js", "herobg.js", "free.js", "mapdata.js", "map-hd.webp", "logo.svg", "manifest.webmanifest", "sw.js", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png"]);
// Save the World missions: read once per daily reset (00:00 UTC = 01:00 in France in winter), then served from memory
let stw = null, stwUntil = 0;
const nextReset = () => { const d = new Date(); d.setUTCHours(24, 2, 0, 0); return d.getTime(); }; // 2 min after reset
async function getStw() {
  if (stw && Date.now() < stwUntil) return stw;
  const r = await fetch("https://freethevbucks.com/timed-missions/", { headers: { "User-Agent": "ZPoint community site (daily cache)" } });
  if (!r.ok) throw new Error("upstream " + r.status);
  stw = parseStw(await r.text());
  const exp = Date.parse(stw.expires || "");
  stwUntil = exp > Date.now() ? exp + 120000 : nextReset();
  return stw;
}
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/api/stats") {
    res.setHeader("Content-Type", "application/json");
    if (!KEY) { res.writeHead(503); return res.end(JSON.stringify({ error: "FORTNITE_API_KEY is not set on the server" })); }
    const q = new URLSearchParams({ name: url.searchParams.get("name") || "", accountType: url.searchParams.get("accountType") || "epic", image: "none" });
    try {
      const r = await fetch(`https://fortnite-api.com/v2/stats/br/v2?${q}`, { headers: { Authorization: KEY } });
      res.writeHead(r.status); return res.end(await r.text());
    } catch { res.writeHead(502); return res.end(JSON.stringify({ error: "Upstream error" })); }
  }
  if (url.pathname === "/api/stw") {
    res.setHeader("Content-Type", "application/json");
    try { const data = await getStw(); res.writeHead(200, { "Cache-Control": "public, max-age=300" }); return res.end(JSON.stringify(data)); }
    catch (e) { if (stw) { res.writeHead(200); return res.end(JSON.stringify({ ...stw, stale: true })); } res.writeHead(502); return res.end(JSON.stringify({ error: "Missions unavailable" })); }
  }
  const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  if (!PUBLIC.has(file)) { res.writeHead(404); return res.end("Not found"); }
  fs.readFile(path.join(ROOT, file), (err, buf) => {
    if (err) { res.writeHead(404); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }); res.end(buf);
  });
}).listen(PORT, () => console.log(`ZPoint on http://localhost:${PORT}  (stats ${KEY ? "enabled" : "disabled: set FORTNITE_API_KEY"})`));
