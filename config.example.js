// Copy this file to config.js and edit it. config.js is ignored by git.
// Ne mettez jamais une vraie clé API dans le code source : utilisez config.js (local) ou
// la variable d'environnement FORTNITE_API_KEY lue par server.js.
window.APP_CONFIG = {
  appName: { en: "LootLab", ar: "لوت لاب" },

  // Public Fortnite data API (no key needed for shop, cosmetics, news, map).
  apiBase: "https://fortnite-api.com",

  // Player stats need a key from https://dash.fortnite-api.com
  // Recommended: leave apiKey empty and run `node server.js` with FORTNITE_API_KEY set;
  // the browser then calls the local proxy below and the key never reaches the page.
  statsProxy: "/api/stats",

  // Save the World missions: "/api/stw" with server.js, "data/stw.json" on the static GitHub Pages build.
  stwUrl: "/api/stw",
  apiKey: "",

  // Season countdown. Epic does not publish the end date in the API, so set it here.
  // Chapter 8 Season 1 started on 2026-12-06. End: Wed 3 March 2027, 21:00 UTC (as shown by season trackers, not yet confirmed by Epic).
  seasonName: { en: "Chapter 8 · Season 1", ar: "الفصل 8 · الموسم 1" },
  seasonStart: "2026-12-05T21:00:00Z",
  seasonEnd: "2027-03-03T21:00:00Z",
  seasonEndConfirmed: false,

  // Support-A-Creator code shown on the home page and the shop (Epic asks for the #EpicPartner disclosure, shown with it)
  creatorCode: "n4d",

  // Google AdSense: paste your publisher id (ca-pub-...) and the ad unit ids. Empty = no ads and no Google script.
  adsense: { client: "", slots: { home: "", footer: "" } },

  // User accounts (Supabase). Only the PUBLIC publishable/anon key goes here, never the secret/service_role key.
  supabase: { url: "https://wqkgzyrftszedlahgkjz.supabase.co", key: "sb_publishable_cvVTnL9CA87PvLS7a11VWQ_r-z2pIrm", google: false },

  defaultLang: "en"
};
