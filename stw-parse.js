// Parses the public "Timed missions" page of freethevbucks.com into JSON.
// Shared by server.js (Node) and the preview build. Pure regex: no dependencies.
(function (root) {
  const ZONES = ["STONEWOOD", "PLANKERTON", "CANNY VALLEY", "TWINE PEAKS"];
  const strip = s => s.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  function parseStw(html) {
    const start = html.indexOf('class="hot-info"');
    const body = start >= 0 ? html.slice(start) : html;
    const end = body.search(/<h2|class="entry-content"/);
    const block = end > 0 ? body.slice(0, end) : body;
    const parts = block.split(/<p class="jrfont"[^>]*>/).slice(1);
    const zones = [];
    for (const part of parts) {
      const zone = strip(part.slice(0, part.indexOf("</p>")));
      if (!ZONES.includes(zone.toUpperCase())) continue;
      const missions = [];
      const re = /<p>\s*<img[^>]*alt="([^"]*)"[^>]*title="([^"]*)"[^>]*>\s*<b>(\d+)<\/b>((?:(?!<\/p>)[\s\S])*?)<span(?:\s+[\w-]+(?:="[^"]*"|='[^']*')?)*\s*>([\s\S]*?)<\/span>\s*<\/p>/g;
      let m;
      while ((m = re.exec(part))) {
        const reward = strip(m[5]);
        const vb = reward.match(/(\d[\d,]*)\s*V-?Bucks?/i) || (/alt="V-?Bucks?"/i.test(m[4]) ? reward.match(/(\d[\d,]*)/) : null);
        const t = strip(m[2]);
        missions.push({ name: strip(m[1]), biome: t.includes(" - ") ? t.split(" - ").slice(1).join(" - ") : "", power: +m[3], reward, vbucks: vb ? +vb[1].replace(/,/g, "") : 0 });
      }
      zones.push({ zone: zone.replace(/\b\w/g, c => c.toUpperCase()).replace(/\B\w/g, c => c.toLowerCase()), missions });
    }
    const exp = html.match(/expirationDates\s*=\s*\[\s*"([^"]+)"/);
    const note = (block.match(/<small[^>]*>([\s\S]*?)<\/small>/) || [])[1];
    return { source: "https://freethevbucks.com/timed-missions/", fetched: new Date().toISOString(), expires: exp ? exp[1] : null, note: note ? strip(note) : "", zones };
  }
  if (typeof module !== "undefined") module.exports = { parseStw }; else root.parseStw = parseStw;
})(this);
