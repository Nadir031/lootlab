// Builds the static site for GitHub Pages into _site/.
// Run by .github/workflows/daily.yml every day just after the Fortnite reset (00:00 UTC).
// The shop, cosmetics, news and map load live in the browser from fortnite-api.com (no key needed).
// Save the World missions have no public API with CORS, so they are fetched here and saved as data/stw.json.
// No API key is used or written anywhere in this build.
const fs = require("fs"), path = require("path");
const { parseStw } = require("../stw-parse.js");
const ROOT = path.join(__dirname, ".."), OUT = path.join(ROOT, "_site");
const FILES = ["index.html", "app.js", "i18n.js", "styles.css", "vbuck.js", "stwhero.js", "herobg.js", "free.js", "mapdata.js", "map-hd.webp", "logo.svg", "manifest.webmanifest", "sw.js", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "icons/apple-touch-icon.png"];

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, "data"), { recursive: true });
  fs.mkdirSync(path.join(OUT, "icons"), { recursive: true });
  for (const f of FILES) fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f));
  // cache-busting: GitHub Pages lets browsers keep files for 10 minutes, so tag each script and stylesheet with this build
  const ver = (process.env.GITHUB_SHA || String(Date.now())).slice(0, 8);
  const page = path.join(OUT, "index.html");
  fs.writeFileSync(page, fs.readFileSync(page, "utf8").replace(/(<script src="|<link rel="stylesheet" href=")([\w.-]+\.(?:js|css))"/g, `$1$2?v=${ver}"`));
  // config: start from the example (config.js is git-ignored), point STW at the saved file, no stats key
  let cfg = fs.readFileSync(path.join(ROOT, "config.example.js"), "utf8")
    .replace(/stwUrl:\s*"[^"]*"/, 'stwUrl: "data/stw.json"')
    .replace(/apiKey:\s*"[^"]*"/, 'apiKey: ""');
  fs.writeFileSync(path.join(OUT, "config.js"), cfg);

  let stw = null;
  for (let i = 0; i < 4 && !stw; i++) {
    try {
      const r = await fetch("https://freethevbucks.com/timed-missions/", { headers: { "User-Agent": "ZPoint community site (daily build)" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const d = parseStw(await r.text());
      if (!d.zones.length) throw new Error("no zones parsed");
      stw = d;
    } catch (e) { console.warn("STW attempt", i + 1, "failed:", e.message); await new Promise(r => setTimeout(r, 20000)); }
  }
  if (!stw) { console.error("Could not fetch STW missions"); process.exit(1); }
  fs.writeFileSync(path.join(OUT, "data", "stw.json"), JSON.stringify(stw));
  fs.writeFileSync(path.join(OUT, "sw.js"), fs.readFileSync(path.join(OUT, "sw.js"), "utf8").replace('"zpoint-v1"', `"zpoint-${ver}"`));
  fs.writeFileSync(path.join(OUT, ".nojekyll"), "");
  console.log("Built _site with", stw.zones.reduce((a, z) => a + z.missions.length, 0), "STW missions, expires", stw.expires);
})();
