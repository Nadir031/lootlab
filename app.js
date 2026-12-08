{
const CFG = Object.assign({
  appName: { en: "ZPoint", ar: "زد بوينت" }, apiBase: "https://fortnite-api.com", statsProxy: "/api/stats", apiKey: "",
  seasonName: { en: "Chapter 8 · Season 1", ar: "الفصل 8 · الموسم 1" },
  seasonStart: "2026-12-06T07:00:00Z", seasonEnd: "2027-03-06T07:00:00Z", seasonEndConfirmed: false, defaultLang: "en"
}, window.APP_CONFIG || {});
const SNAP = window.SNAPSHOT || null;          // set only in the offline preview build
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = { get(k) { try { return localStorage.getItem(k) } catch { return null } }, set(k, v) { try { localStorage.setItem(k, v) } catch {} } };

let lang = store.get("lang") || CFG.defaultLang || "en";
const t = k => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || k;
const loc = () => lang === "ar" ? "ar-u-nu-latn" : "en";
const num = n => new Intl.NumberFormat(loc()).format(n);
const fmtDate = d => d ? new Intl.DateTimeFormat(loc(), { dateStyle: "medium" }).format(new Date(d)) : "";
const img = u => (typeof u === "string" && u[0] === "@" && SNAP) ? SNAP.img[u.slice(1)] || "" : (u || "");

/* ---------- data ---------- */
const cache = {};
const URLS = {
  shop: l => `/v2/shop?language=${l}`,
  news: l => `/v2/news/br?language=${l}`,
  map: l => `/v1/map?language=${l}`,
  newc: l => `/v2/cosmetics/new?language=${l}`
};
const CATS = { br: "/v2/cosmetics/br", tracks: "/v2/cosmetics/tracks", instruments: "/v2/cosmetics/instruments", cars: "/v2/cosmetics/cars", lego: "/v2/cosmetics/lego", legokits: "/v2/cosmetics/lego/kits", beans: "/v2/cosmetics/beans" };
async function loadCat(cat) {
  const key = "cat:" + cat + ":" + lang;
  if (cache[key]) return cache[key];
  if (SNAP && SNAP.catalog) return cache[key] = await catalog(cat);
  if (SNAP) return cache[key] = cat === "br" ? (SNAP.cos[lang] || []).map(cosm) : [];
  const r = await fetch(`${CFG.apiBase}${CATS[cat]}?language=${lang}`);
  if (!r.ok) throw new Error(r.status);
  const list = (await r.json()).data || [];
  const names = cat === "lego" ? new Map((await loadCat("br")).map(c => [c.id.toLowerCase(), c.name])) : null;
  return cache[key] = list.map(c => anyCos(c, cat, names)).sort((a, b) => (b.added || "").localeCompare(a.added || ""));
}
async function load(kind) {
  const key = kind + ":" + lang;
  if (cache[key]) return cache[key];
  let raw;
  if (SNAP) raw = SNAP[kind === "newc" ? "cos" : kind][lang];
  else {
    const r = await fetch(CFG.apiBase + URLS[kind](lang), kind === "shop" ? { cache: "no-cache" } : undefined);
    if (!r.ok) throw new Error(r.status);
    raw = (await r.json()).data;
    if (kind === "newc") raw = raw.items.br;
  }
  return cache[key] = NORM[kind](raw);
}
const SERIES = { MarvelSeries: "marvel", CreatorCollabSeries: "icon", DCUSeries: "dc", ColumbusSeries: "starwars", PlatformSeries: "gaminglegends", CUBESeries: "dark", FrozenSeries: "frozen", LavaSeries: "lava", ShadowSeries: "shadow", SlurpSeries: "slurp" };
function cosm(c) {
  return {
    id: c.id, name: c.name, desc: c.description || "", type: c.type?.displayValue || "", typeV: c.type?.value || "other",
    rar: c.series ? SERIES[c.series.backendValue] || String(c.series.backendValue || "series").toLowerCase() : c.rarity?.value || "common",
    rarName: c.series?.value || c.rarity?.displayValue || "",
    img: c._img || c.images?.icon || c.images?.large || c.images?.smallIcon || c.images?.small || "", set: c.set?.value || "", intro: c.introduction?.text || "",
    added: c.added, last: c.shopHistory ? c.shopHistory[c.shopHistory.length - 1] : null
  };
}
// Jam Tracks, LEGO styles, LEGO kits and Fall Guys beans have their own shapes
function anyCos(c, cat, names) {
  const pic = c.images?.large || c.images?.small || "";
  if (cat === "tracks") return { id: c.id, name: c.title || "", desc: "", type: t("t_track"), typeV: "track", rar: "track", rarName: c.artist || "", img: c._img || c.albumArt || "",
    set: c.album || "", intro: [c.artist, c.releaseYear, c.bpm && c.bpm + " BPM", (c.genres || []).join(", ")].filter(Boolean).join(" · "), added: c.added, last: null };
  if (cat === "lego") return { id: c.id, name: (names && names.get((c.cosmeticId || "").toLowerCase())) || c.cosmeticId || c.id, desc: "", type: t("t_legostyle"), typeV: "legostyle", rar: "lego", rarName: "LEGO", img: pic, set: "", intro: "", added: c.added, last: null };
  if (cat === "beans") return { id: c.id, name: c.name || c.id, desc: "", type: t("t_bean"), typeV: "bean", rar: "bean", rarName: "Fall Guys", img: pic, set: "", intro: "", added: c.added, last: null };
  const o = cosm(c);
  if (cat === "legokits") { o.rar = "lego"; o.rarName = "LEGO"; }
  return o;
}
// Preview only: the full catalog as a compact file (outfit pictures come from thumbs())
let catRaw = null;
async function catalog(cat) {
  if (!catRaw) { const r = await fetch(SNAP.catalog); if (!r.ok) throw new Error(r.status); catRaw = await r.json(); }
  const C = catRaw.cats[cat]; if (!C) return [];
  const known = new Map(cat === "br" ? (SNAP.cos[lang] || []).map(c => [c.id, cosm(c)]) : []);
  const L = lang === "ar" ? 1 : 0;
  const seen = {}; // picture file: category, type, then blocks of 80 in catalog order
  return C.items.map(([id, name, tv, rk, set, cs, added, extra]) => Object.assign(known.get(id) || {
    id, name, desc: "", type: C.types[tv]?.[L] || C.types[tv]?.[0] || tv, typeV: tv, rar: rk,
    rarName: cat === "tracks" ? set : C.rars[rk]?.[L] || C.rars[rk]?.[0] || rk, img: "", set: cat === "tracks" ? "" : set,
    intro: cs ? t("intro_cs").replace("{c}", cs.split(".")[0]).replace("{s}", cs.split(".")[1]) : extra || "", added, last: null
  }, { tf: `${cat}-${tv}-${Math.floor((seen[tv] = (seen[tv] ?? -1) + 1) / 80)}` }));
}
// Preview only: small pictures for the whole catalog, split into files loaded on demand
const thumbFiles = {};
async function thumbs(list) {
  const need = list.filter(x => !img(x.img) && x.tf);
  await Promise.all([...new Set(need.map(x => x.tf))].map(f => thumbFiles[f] ||= fetch(`${SNAP.thumbs.dir}/${f}.json`).then(r => r.ok ? r.json() : {}).catch(() => ({}))));
  for (const x of need) { const b = (await thumbFiles[x.tf])[x.id]; if (b) x.img = "data:image/webp;base64," + b; }
}
const NORM = {
  shop: d => (d.entries || []).filter(e => e.brItems || e.bundle || e.tracks || e.cars || e.instruments || e.legoKits).map(e => {
    const f = (e.brItems || e.cars || e.instruments || e.legoKits || [])[0], tr = e.tracks?.[0];
    const items = [...(e.brItems || []), ...(e.cars || []), ...(e.instruments || [])].map(cosm).concat((e.legoKits || []).map(c => anyCos(c, "legokits")), (e.tracks || []).map(c => anyCos(c, "tracks")));
    const lead = items[0] || {};
    return {
      id: e.offerId, name: e.bundle?.name || lead.name || "", type: e.bundle ? (e.bundle.info || "Bundle") : lead.type || "",
      typeV: e.bundle ? "bundle" : lead.typeV || "other", rar: lead.rar || "rare", rarName: lead.rarName || "",
      img: e._img || e.newDisplayAsset?.renderImages?.[0]?.image || e.bundle?.image || f?.images?.featured || f?.images?.icon || f?.images?.large || tr?.albumArt || "",
      price: e.finalPrice, regular: e.regularPrice, out: e.outDate, banner: e.banner?.value || "",
      section: e.layout?.name?.trim() || t("other"), secIdx: e.layout?.index ?? 999, prio: e.sortPriority || 0,
      items, desc: lead.desc || "", isNew: !!(e.inDate && d.date && e.inDate.slice(0, 10) === d.date.slice(0, 10))
    };
  }),
  newc: list => list.map(cosm),
  news: d => (d.motds || []).filter(m => !m.hidden).map(m => ({ title: m.title, body: m.body, img: m._img || m.tileImage || m.image })),
  map: d => ({ img: d._img || d._imgBlank ? { labels: d._img, blank: d._imgBlank } : { labels: d.images?.pois, blank: d.images?.blank }, pois: (d.pois || []).map(p => p.name).filter(n => n && !/^\s*$/.test(n)) })
};

/* ---------- pieces ---------- */
const COIN = `<img class="coin" src="${window.VBUCK_ICON || ""}" alt="V-Bucks" width="20" height="20">`;
const price = it => `<span class="price">${COIN}${num(it.price)}${it.regular > it.price ? ` <s>${num(it.regular)}</s>` : ""}</span>`;
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/></svg>`;
const tile = (it, kind, tag) => (tag = tag || (kind === "shop" && it.isNew && !it.banner ? t("new_tag") : tag), `<button class="tile" type="button" data-k="${kind}" data-id="${esc(it.id)}" style="--rc:var(--r-${esc(it.rar)})">
  <div class="art">${img(it.img) ? `<img loading="lazy" alt="" src="${esc(img(it.img))}" onerror="this.remove()">` : ph(it)}</div>
  ${tag || it.banner ? `<span class="tag">${esc(tag || it.banner)}</span>` : ""}
  ${isWished(kind === "shop" ? (it.items[0] || it).id : it.id) ? `<span class="wmark" title="${esc(t("wish_on"))}">${STAR}</span>` : ""}
  <div class="meta"><span class="nm">${esc(it.name)}</span><span class="ty">${esc(it.type)}</span>${kind === "shop" ? price(it) : ""}</div></button>`);
const ph = it => `<span class="ph" aria-hidden="true">${esc([...(it.name || "?")][0].toUpperCase())}</span>`;
const skel = n => Array.from({ length: n }, () => `<div class="skel"></div>`).join("");
const errBox = (el, fn) => { el.innerHTML = `<div class="state">${esc(t("error"))}<br><br><button class="btn" type="button">${esc(t("retry"))}</button></div>`; el.querySelector("button").onclick = fn; };
const opts = (sel, all, pairs) => { const v = sel.value; sel.innerHTML = `<option value="">${esc(all)}</option>` + pairs.map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join(""); if ([...sel.options].some(o => o.value === v)) sel.value = v; };
const uniq = (list, k, l) => [...new Map(list.map(x => [x[k], x[l]])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1]), loc()));
const byId = {};

/* ---------- wishlist (kept in this browser only) ---------- */
let wish = {}; try { wish = JSON.parse(store.get("wish") || "{}") || {}; } catch { wish = {}; }
const isWished = id => !!wish[id];
function toggleWish(it, fallback) {
  if (wish[it.id]) delete wish[it.id];
  else {
    // keep a picture reference that survives a reload: a URL or "@ref", never a big inline picture (browser storage is small)
    let pic = img(it.img) ? it.img : fallback || "";
    if (String(pic).startsWith("data:")) pic = "";
    wish[it.id] = { id: it.id, name: it.name, type: it.type, typeV: it.typeV, rar: it.rar, rarName: it.rarName, img: pic, tf: it.tf || "", set: it.set || "", intro: it.intro || "", added: it.added || "", desc: it.desc || "" };
  }
  store.set("wish", JSON.stringify(wish)); wishCount();
}
const wishCount = () => { const n = Object.keys(wish).length; $("#wishN").textContent = n ? ` (${num(n)})` : ""; const d = document.getElementById("wishDot"); if (d) d.hidden = !n; };
// component id -> today's shop offer
const inShop = list => { const m = new Map(); list.forEach(o => o.items.forEach(i => { if (!m.has(i.id)) m.set(i.id, o); })); return m; };
async function wishlist() {
  const out = $("#wishList"), items = Object.values(wish).map(x => ({ ...x })); // copies: pictures loaded here are not saved
  let offers = new Map(); try { offers = inShop(await load("shop")); } catch {}
  // pictures: today's shop picture, else the catalog picture (preview loads those on demand)
  items.forEach(x => { if (!img(x.img) && offers.has(x.id)) x.img = offers.get(x.id).img; });
  if (SNAP && SNAP.catalog && items.some(x => !img(x.img) && !x.tf)) {
    try { const cat = new Map((await loadCat("br")).map(c => [c.id, c])); items.forEach(x => { const c = cat.get(x.id); if (c && !img(x.img)) { x.tf = x.tf || c.tf; if (img(c.img)) x.img = c.img; } }); } catch {}
  }
  if (SNAP && SNAP.thumbs) await thumbs(items.filter(x => x.tf));
  items.forEach(x => byId["wish" + x.id] = x);
  const hits = items.filter(x => offers.has(x.id));
  $("#wishHits").innerHTML = hits.length ? `<div class="msg">${esc(t("wish_hits").replace("{n}", num(hits.length)))}</div>` : "";
  out.innerHTML = items.length ? items.sort((a, b) => offers.has(b.id) - offers.has(a.id)).map(x => tile(x, "wish", offers.has(x.id) ? `${t("in_shop")} · ${num(offers.get(x.id).price)} V-Bucks` : "")).join("")
    : `<div class="state" style="grid-column:1/-1">${esc(t("wish_empty"))}</div>`;
}

/* ---------- views ---------- */
const GI = {
  shop: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  free: '<path d="M3 9h18v4H3zM5 13h14v8H5zM12 9v12"/><path d="M12 9c-2-4-6-4-6-1.5S9 9 12 9zM12 9c2-4 6-4 6-1.5S15 9 12 9z"/>',
  stw: '<path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  map: '<path d="M4 17l2-9 4 4 2-6 2 6 4-4 2 9z"/>',
  wish: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'
};
const glCard = (k, href, big, label, sub) => `<a class="glc g-${k}" href="${href}"><i><svg viewBox="0 0 24 24" aria-hidden="true">${GI[k]}</svg></i><b>${big}</b><span class="gll">${esc(label)}</span><span class="gls">${sub}</span></a>`;
function freeActive() { const now = Date.now(); return (window.FREE_ITEMS || []).filter(f => { const e = freeEnd(f); return !e || Date.parse(e) > now; }).sort((a, b) => (Date.parse(freeEnd(a)) || 9e15) - (Date.parse(freeEnd(b)) || 9e15)); }
async function glance(list) {
  const fr = freeActive(), soon = fr.find(f => freeEnd(f));
  const bosses = (window.MAP_INTEL?.intel || []).filter(m => m.kind === "boss").length, npcs = (window.MAP_INTEL?.intel || []).filter(m => m.kind === "npc").length;
  const newN = list ? list.filter(x => x.isNew).length : 0;
  const wishN = list ? (m => Object.keys(wish).filter(id => m.has(id)).length)(inShop(list)) : 0;
  let vb = "–"; try { const d = await loadStw(); vb = num(d.zones.reduce((a, z) => a + z.missions.reduce((b, m) => b + (m.vbucks || 0), 0), 0)); } catch {}
  $("#glance").innerHTML = [
    glCard("shop", "#shop", list ? num(newN) : "–", t("gl_new"), `${esc(t("shop_reset"))} <b class="resetIn"></b>`),
    glCard("free", "#free", num(fr.length), t("gl_free"), soon ? `${esc(t("free_ends_in"))} <b class="gfree" data-end="${esc(freeEnd(soon))}">${esc(leftTxt(Date.parse(freeEnd(soon)) - Date.now()))}</b>` : esc(t("free_noend"))),
    glCard("stw", "#stw", `${COIN}${vb}`, t("gl_stw"), esc(t("gl_stw_sub"))),
    wishN ? glCard("wish", "#wishlist", num(wishN), t("gl_wish"), esc(t("gl_wish_sub"))) : glCard("map", "#map", num(bosses), t("gl_boss"), esc(t("gl_boss_sub").replace("{n}", num(npcs))))
  ].join("");
  tick();
}
const spotCard = it => `<button class="tile spotf" type="button" data-k="shop" data-id="${esc(it.id)}" style="--rc:var(--r-${esc(it.rar)})">
  <div class="art">${img(it.img) ? `<img alt="" src="${esc(img(it.img))}" onerror="this.remove()">` : ph(it)}</div>
  <div class="spotm"><span class="tag">${esc(it.isNew ? t("new_tag") : it.section)}</span><span class="nm">${esc(it.name)}</span><span class="ty">${esc(it.type)}</span>${price(it)}<span class="lv">${esc(t("leaves"))} ${esc(fmtDate(it.out))}</span></div></button>`;
function homeFree() {
  const fr = freeActive().slice(0, 6), now = Date.now();
  $("#homeFree").innerHTML = fr.map(f => { const e = freeEnd(f), it = (f.items || [])[0];
    return `<a class="fmini" href="#free"><div class="fmi" style="--rc:var(--r-${esc(it?.rar || "epic")})">${it?.img ? `<img alt="" src="${esc(it.img)}" loading="lazy">` : `<svg viewBox="0 0 24 24" aria-hidden="true">${GI.free}</svg>`}</div><div class="fmt"><b>${esc(L(f.title))}</b>${e ? `<span class="fchip${Date.parse(e) - now < 864e5 ? " soon" : ""}" data-end="${esc(e)}">${esc(t("free_ends_in"))} <b>${esc(leftTxt(Date.parse(e) - now))}</b></span>` : `<span class="fchip none">${esc(t("free_noend"))}</span>`}</div></a>`; }).join("");
  $(".freeband").hidden = !fr.length;
}
async function home() {
  const s = $("#homeShop"), n = $("#homeNew"), w = $("#homeNews");
  s.innerHTML = `<div class="grid big">${skel(6)}</div>`; n.innerHTML = skel(6);
  glance(null); homeFree();
  load("shop").then(list => { list.forEach(x => byId["shop" + x.id] = x);
    const m = inShop(list), wn = Object.keys(wish).filter(id => m.has(id)).length;
    $("#homeWish").innerHTML = wn ? `<a class="msg wishhit" href="#wishlist">${STAR}<span>${esc(t("wish_hits").replace("{n}", num(wn)))}</span></a>` : "";
    const ord = fnOrder(list), fresh = ord.filter(x => x.isNew);
    const feat = [...(fresh.length ? fresh : ord)].sort((a, b) => b.price - a.price)[0];
    const rest = ord.filter(x => x !== feat).slice(0, 8);
    s.innerHTML = `${feat ? spotCard(feat) : ""}<div class="grid spotg">${rest.map(x => tile(x, "shop")).join("")}</div>`;
    glance(list);
  }).catch(() => errBox(s, home));
  load("newc").then(list => { list.forEach(x => byId["cos" + x.id] = x); n.innerHTML = list.slice(0, 12).map(x => tile(x, "cos")).join(""); }).catch(() => errBox(n, home));
  load("news").then(list => w.innerHTML = list.slice(0, 3).map(newsCard).join("")).catch(() => w.innerHTML = "");
}
// Fortnite's own order: today's new offers first, then the sections in the order the game shows them
const fnOrder = list => [...list].sort((a, b) => b.isNew - a.isNew || a.secIdx - b.secIdx || b.prio - a.prio);
async function shop() {
  const out = $("#shopList");
  out.innerHTML = `<div class="grid big">${skel(10)}</div>`;
  let list; try { list = await load("shop"); } catch { return errBox(out, shop); }
  list.forEach(x => byId["shop" + x.id] = x);
  opts($("#shopType"), t("all_types"), uniq(list, "typeV", "type"));
  const q = $("#shopQ").value.trim().toLowerCase(), ty = $("#shopType").value, so = $("#shopSort").value;
  let f = list.filter(x => (!q || x.name.toLowerCase().includes(q) || x.items.some(i => i.name.toLowerCase().includes(q))) && (!ty || x.typeV === ty));
  $("#shopCount").textContent = `${num(f.length)} ${t("items")}`;
  $("#shopNote").hidden = !(SNAP && SNAP.shopFull);
  if (SNAP) $("#shopNote").textContent = t("shop_note").replace("{d}", fmtDate(SNAP.date));
  if (!f.length) return out.innerHTML = `<div class="state">${esc(t("no_results"))}</div>`;
  if (so !== "section") {
    f.sort((a, b) => so === "hi" ? b.price - a.price : a.price - b.price);
    return out.innerHTML = `<div class="grid big">${f.map(x => tile(x, "shop")).join("")}</div>`;
  }
  const groups = new Map([[t("new_today"), []]]);
  fnOrder(f).forEach(x => { const k = x.isNew ? t("new_today") : x.section; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
  if (!groups.get(t("new_today")).length) groups.delete(t("new_today"));
  out.innerHTML = [...groups].map(([name, g]) => `<h3 class="sec">${esc(name)} <small>${num(g.length)} ${esc(t("items"))} · ${esc(t("leaves"))} ${esc(fmtDate(g[0].out))}</small></h3><div class="grid big">${g.map(x => tile(x, "shop")).join("")}</div>`).join("");
}
let cosShown = 60, cat = "br";
async function cosmetics(reset) {
  const out = $("#cosList");
  if (reset) cosShown = 60;
  document.querySelectorAll("#cats button").forEach(b => b.setAttribute("aria-pressed", b.dataset.cat === cat));
  if (!cache["cat:" + cat + ":" + lang]) out.innerHTML = skel(18);
  let list, offers = new Map();
  try { list = await loadCat(cat); } catch { return errBox(out, () => cosmetics(true)); }
  list = list.filter(x => x.name && x.name !== "null" && !/_NPC$/i.test(x.id)); // Epic's unnamed NPC placeholders
  try { offers = inShop(await load("shop")); } catch {}
  opts($("#cosType"), t("all_types"), uniq(list, "typeV", "type"));
  opts($("#cosRar"), t("all_rarities"), uniq(list, "rar", "rarName"));
  const q = $("#cosQ").value.trim().toLowerCase(), ty = $("#cosType").value, ra = $("#cosRar").value;
  let f = list.filter(x => (!q || x.name.toLowerCase().includes(q) || x.set.toLowerCase().includes(q)) && (!ty || x.typeV === ty) && (!ra || x.rar === ra));
  if ($("#cosSort").value === "name") f = [...f].sort((a, b) => a.name.localeCompare(b.name, loc()));
  $("#cosCount").textContent = `${num(f.length)} ${t("items")}`;
  f.slice(0, cosShown).forEach(x => { if (!img(x.img) && offers.has(x.id)) x.img = offers.get(x.id).img; byId["cos" + x.id] = x; });
  if (SNAP && SNAP.thumbs) await thumbs(f.slice(0, cosShown));
  out.innerHTML = f.length ? f.slice(0, cosShown).map(x => tile(x, "cos", offers.has(x.id) ? t("in_shop") : "")).join("") : `<div class="state" style="grid-column:1/-1">${esc(t("no_results"))}</div>`;
  $("#cosMore").hidden = f.length <= cosShown;
  $("#cosNote").hidden = !(SNAP && SNAP.catalog);
}
const newsCard = n => `<article class="card">${img(n.img) ? `<img loading="lazy" alt="" src="${esc(img(n.img))}" onerror="this.remove()">` : ""}<div><h3>${esc(n.title)}</h3><p>${esc(n.body)}</p></div></article>`;
async function news() {
  const out = $("#newsList"); out.innerHTML = skel(3);
  try { out.innerHTML = (await load("news")).map(newsCard).join(""); } catch { errBox(out, news); }
}
/* ---------- interactive map: HD image, pan/zoom, marker layers ---------- */
const MI = window.MAP_INTEL || { pois: [], intel: [], calib: { ox: 46.65, oy: 49.65, k: 0.000323 } };
const LAYERS = ["named", "landmark", "vault", "ruin", "boss", "npc", "special", "loot"];
const GLYPH = {
  named: '<circle cx="12" cy="12" r="4"/>', landmark: '<path d="M12 4l7 14H5z"/>',
  vault: '<path d="M4 10h16v9H4zM4 10a8 5 0 0 1 16 0M10 13h4"/>', ruin: '<path d="M5 20h14M7 20V9M12 20V9M17 20V9M4 9h16l-8-5z"/>',
  boss: '<path d="M4 17l2-9 4 4 2-6 2 6 4-4 2 9z"/>', npc: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  special: '<path d="M6 4h9v6H6zM10 10v10"/>', loot: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'
};
const poiKind = id => { const m = /Landmark\.(\d+)/.exec(id); if (!m) return "named"; const n = +m[1]; return n >= 23 ? "vault" : n <= 8 ? "ruin" : "landmark"; };
const wpos = (x, y) => [MI.calib.ox + MI.calib.k * x, MI.calib.oy + MI.calib.k * y];
let mapOn; try { mapOn = new Set(JSON.parse(store.get("mapLayers") || "null") || ["named", "vault", "boss", "npc", "special", "loot"]); } catch { mapOn = new Set(["named", "vault", "boss", "npc", "special", "loot"]); }
let mapMarks = null, mapSel = null, mapSrcUrl = null;
const mv = { s: 1, x: 0, y: 0 };
function mapMarkers() {
  const byId = Object.fromEntries(MI.pois.map(p => [p.id, p]));
  const out = MI.pois.map(p => { const k = poiKind(p.id); return { id: p.id, kind: k, name: p.name, info: k === "vault" ? MI.vault : k === "ruin" ? MI.ruin : null, pos: wpos(p.x, p.y) }; });
  MI.intel.forEach((m, i) => {
    const a = byId[m.at], b = m.at2 && byId[m.at2]; if (!a) return;
    const x = b ? (a.x + b.x) / 2 : a.x + (m.dx || 0), y = b ? (a.y + b.y) / 2 : a.y + (m.dy || 0);
    out.push({ id: "intel" + i, kind: m.kind, name: m.name, info: m.info, where: b ? [a.name, b.name] : [a.name], pos: wpos(x, y) });
  });
  return out;
}
const L = o => o ? o[lang] || o.en : "";
function mapApply() {
  const vp = $("#mapVp"), w = vp.clientWidth, h = vp.clientHeight;
  mv.s = Math.min(6, Math.max(1, mv.s));
  mv.x = Math.min(0, Math.max(w - w * mv.s, mv.x)); mv.y = Math.min(0, Math.max(h - h * mv.s, mv.y));
  $("#mapStage").style.transform = `translate(${mv.x}px,${mv.y}px) scale(${mv.s})`;
  $("#mapStage").style.setProperty("--inv", 1 / mv.s);
  vp.classList.toggle("zoomed", mv.s > 1.6);
}
function mapZoom(f, cx, cy) {
  const vp = $("#mapVp"); if (cx == null) { cx = vp.clientWidth / 2; cy = vp.clientHeight / 2; }
  const ns = Math.min(6, Math.max(1, mv.s * f)), r = ns / mv.s;
  mv.x = cx - (cx - mv.x) * r; mv.y = cy - (cy - mv.y) * r; mv.s = ns; mapApply();
}
function mapFocus(m) {
  const vp = $("#mapVp"), w = vp.clientWidth, h = vp.clientHeight;
  mv.s = Math.max(mv.s, 2.6); mv.x = w / 2 - m.pos[0] / 100 * w * mv.s; mv.y = h / 2 - m.pos[1] / 100 * h * mv.s; mapApply();
}
const kindName = k => t("L_" + k);
function mapShow(id, focus) {
  mapSel = id; const m = mapMarks.find(x => x.id === id), box = $("#mapInfo");
  document.querySelectorAll("#mapPins .pin").forEach(p => p.classList.toggle("sel", p.dataset.id === id));
  if (!m) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = `<button type="button" class="mx" id="mapInfoX" aria-label="${esc(t("close"))}">×</button><span class="mk k-${m.kind}"><svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[m.kind]}</svg>${esc(kindName(m.kind))}</span><h3>${esc(L(m.name))}</h3>${m.where ? `<p class="mw">${esc(m.where.map(L).join(" ↔ "))}</p>` : ""}${m.info ? `<p>${esc(L(m.info))}</p>` : ""}`;
  $("#mapInfoX").onclick = () => mapShow(null);
  if (focus) mapFocus(m);
}
function mapRender() {
  const vis = mapMarks.filter(m => mapOn.has(m.kind));
  $("#mapLayers").innerHTML = LAYERS.map(k => { const n = mapMarks.filter(m => m.kind === k).length; return n ? `<button type="button" class="lay k-${k}" data-k="${k}" aria-pressed="${mapOn.has(k)}"><svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[k]}</svg>${esc(kindName(k))}<b>${n}</b></button>` : ""; }).join("");
  $("#mapPins").innerHTML = vis.map(m => `<button type="button" class="pin k-${m.kind}${m.id === mapSel ? " sel" : ""}" data-id="${esc(m.id)}" style="left:${m.pos[0].toFixed(2)}%;top:${m.pos[1].toFixed(2)}%" aria-label="${esc(L(m.name))}"><i><svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[m.kind]}</svg></i>${m.kind === "named" || m.kind === "boss" || m.kind === "special" || m.kind === "landmark" ? `<span>${esc(L(m.name))}</span>` : ""}</button>`).join("");
  const order = ["boss", "npc", "special", "loot", "vault", "named", "landmark", "ruin"];
  const list = [...vis].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || L(a.name).localeCompare(L(b.name), loc()));
  let last = ""; $("#poiList").innerHTML = list.map(m => { const hd = m.kind !== last ? `<li class="lh">${esc(kindName(m.kind))}</li>` : ""; last = m.kind; return hd + `<li><button type="button" data-id="${esc(m.id)}" class="k-${m.kind}"><svg viewBox="0 0 24 24" aria-hidden="true">${GLYPH[m.kind]}</svg>${esc(L(m.name))}</button></li>`; }).join("") || `<li class="lh">${esc(t("no_results"))}</li>`;
  $("#mapSrc").textContent = t("map_src").replace("{d}", fmtDate(MI.checked));
  if (mapSel) mapShow(mapSel);
}
async function map() {
  if (!mapMarks) mapMarks = mapMarkers();
  if (!mapSrcUrl) {
    try { const r = await fetch("map-hd.webp"); if (!r.ok) throw 0; mapSrcUrl = URL.createObjectURL(await r.blob()); }
    catch { try { const m = await load("map"); mapSrcUrl = img(m.img.blank || m.img.labels); } catch { mapSrcUrl = ""; } }
  }
  $("#mapImg").src = mapSrcUrl; $("#mapImg").alt = t("map_title");
  $("#mapLayers").setAttribute("aria-label", t("map_layers"));
  mapRender(); requestAnimationFrame(mapApply);
}
{
  const vp = $("#mapVp"), pts = new Map(); let moved = 0, pinch = 0;
  vp.addEventListener("pointerdown", e => { if (e.target.closest(".mapctl")) return; pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  vp.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId)) return; const p = pts.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1];
    if (pts.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) { vp.setPointerCapture(e.pointerId); vp.classList.add("drag"); } mv.x += dx; mv.y += dy; mapApply(); }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = vp.getBoundingClientRect(); if (pinch) mapZoom(d / pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); pinch = d; moved = 99; }
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; if (!pts.size) vp.classList.remove("drag"); };
  vp.addEventListener("pointerup", up); vp.addEventListener("pointercancel", up);
  vp.addEventListener("wheel", e => { e.preventDefault(); const r = vp.getBoundingClientRect(); mapZoom(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  vp.addEventListener("click", e => { const p = e.target.closest(".pin"); if (p && moved < 7) mapShow(p.dataset.id); });
  vp.addEventListener("dblclick", e => { if (e.target.closest(".mapctl")) return; const r = vp.getBoundingClientRect(); mapZoom(1.8, e.clientX - r.left, e.clientY - r.top); });
  $("#mapIn").onclick = () => mapZoom(1.5); $("#mapOut").onclick = () => mapZoom(1 / 1.5); $("#mapReset").onclick = () => { mv.s = 1; mv.x = mv.y = 0; mapApply(); };
  $("#mapLayers").onclick = e => { const b = e.target.closest(".lay"); if (!b) return; const k = b.dataset.k; mapOn.has(k) ? mapOn.delete(k) : mapOn.add(k); store.set("mapLayers", JSON.stringify([...mapOn])); mapRender(); };
  $("#poiList").onclick = e => { const b = e.target.closest("button[data-id]"); if (b) mapShow(b.dataset.id, true); };
  window.addEventListener("resize", () => { if (!$("#v-map").hidden) mapApply(); });
}

/* ---------- free cosmetics ---------- */
let freeDone; try { freeDone = JSON.parse(store.get("freeDone") || "{}") || {}; } catch { freeDone = {}; }
const freeEnd = f => f.ends === "season" ? CFG.seasonEnd : f.ends || null;
function leftTxt(ms) {
  const m = Math.max(0, Math.floor(ms / 60e3)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mi = m % 60;
  return d ? t("free_dh").replace("{d}", d).replace("{h}", h) : t("free_hm").replace("{h}", h).replace("{m}", mi);
}
function freeTick() {
  const now = Date.now();
  document.querySelectorAll("#freeList .fchip[data-end]").forEach(c => { const ms = Date.parse(c.dataset.end) - now; c.querySelector("b").textContent = ms > 0 ? leftTxt(ms) : t("free_over"); c.classList.toggle("soon", ms < 864e5); });
}
function free() {
  const now = Date.now(), all = (window.FREE_ITEMS || []).filter(f => { const e = freeEnd(f); return !e || Date.parse(e) > now; });
  const key = f => (freeDone[f.key] ? 2 : 0) + (freeEnd(f) ? 0 : 1);
  const list = [...all].sort((a, b) => key(a) - key(b) || (Date.parse(freeEnd(a)) || 0) - (Date.parse(freeEnd(b)) || 0));
  const doneN = list.filter(f => freeDone[f.key]).length;
  $("#freeCount").textContent = t("free_count").replace("{n}", num(list.length)).replace("{d}", num(doneN));
  $("#freeList").innerHTML = list.map(f => {
    const e = freeEnd(f), done = !!freeDone[f.key];
    return `<article class="fcard${done ? " done" : ""}">
      <div class="fhead"><h3>${esc(L(f.title))}</h3>${e ? `<span class="fchip" data-end="${esc(e)}">${esc(t("free_ends_in"))} <b></b></span>` : `<span class="fchip none">${esc(t("free_noend"))}</span>`}</div>
      ${e ? `<p class="fend">${esc(f.ends === "season" ? t("free_season").replace("{d}", fmtDate(e)) : t("free_ends").replace("{d}", new Intl.DateTimeFormat(loc(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(e))))}</p>` : ""}
      <p class="fhow">${esc(L(f.how))}</p>
      ${f.items && f.items.length ? `<div class="fitems">${f.items.map(it => `<figure style="--rc:var(--r-${esc(it.rar || "common")})"><div>${it.img ? `<img loading="lazy" alt="" src="${esc(it.img)}">` : ""}</div><figcaption><b>${esc(it.name)}</b><span>${esc(it.type || "")}</span></figcaption></figure>`).join("")}</div>` : ""}
      <div class="fact">${f.link ? `<a class="btn ghost" href="${esc(f.link)}" target="_blank" rel="noopener">${esc(t("free_open"))}</a>` : ""}<button type="button" class="btn${done ? " ok" : ""}" data-free="${esc(f.key)}" aria-pressed="${done}">${esc(done ? t("free_undo") : t("free_done"))}</button></div>
    </article>`;
  }).join("") || `<div class="state">${esc(t("free_none"))}</div>`;
  $("#freeSrc").textContent = t("free_src");
  freeTick();
}
$("#freeList").onclick = e => { const b = e.target.closest("[data-free]"); if (!b) return; const k = b.dataset.free; if (freeDone[k]) delete freeDone[k]; else freeDone[k] = Date.now(); store.set("freeDone", JSON.stringify(freeDone)); free(); };
setInterval(() => { if (!$("#v-free").hidden) freeTick(); }, 30e3);


/* ---------- Save the World missions ---------- */
let stwData = null, stwAt = 0;
const ZONE_AR = { "Stonewood": "ستونوود", "Plankerton": "بلانكرتون", "Canny Valley": "كاني فالي", "Twine Peaks": "توين بيكس" };
const zoneName = z => lang === "ar" ? ZONE_AR[z] || z : z;
async function loadStw(force) {
  if (SNAP) return SNAP.stw;
  if (stwData && !force && Date.now() - stwAt < 5 * 60e3) return stwData;
  const r = await fetch((CFG.stwUrl || "/api/stw") + (force ? "?t=" + Date.now() : ""), { cache: "no-cache" });
  if (!r.ok) throw new Error(r.status);
  const d = await r.json();
  // yesterday's list (the daily build can run a few minutes after the reset): try again in 5 minutes
  const old = d.expires && Date.parse(d.expires) < Date.now();
  stwAt = old ? 0 : Date.now();
  if (old) setTimeout(() => { if (location.hash === "#stw") stwView(true); }, 5 * 60e3);
  return stwData = d;
}
const vbRow = (m, z) => `<li class="mrow${m.vbucks ? " vb" : ""}"><span class="pl" title="Power level">${num(m.power)}</span>
  <span class="mname"><b>${esc(m.name)}</b><small>${z ? esc(zoneName(z)) + " · " : ""}${esc(m.biome)}</small></span>
  <span class="mrew">${m.vbucks ? `${COIN}<b>${num(m.vbucks)}</b>` : esc(m.reward)}</span></li>`;
async function stwView(force) {
  $("#stwHero").src = window.STW_HERO || "";
  const zbox = $("#stwZones"), vbox = $("#stwVb");
  let d; try { d = await loadStw(force); } catch { $("#stwTotal").textContent = ""; vbox.innerHTML = ""; return errBox(zbox, () => stwView(true)); }
  if (!d || !d.zones) { zbox.innerHTML = `<div class="state">${esc(t("error"))}</div>`; return; }
  const expired = d.expires && Date.parse(d.expires) < Date.now();
  const vb = d.zones.flatMap(z => z.missions.filter(m => m.vbucks).map(m => [m, z.zone]));
  const total = vb.reduce((a, [m]) => a + m.vbucks, 0);
  $("#stwTotal").innerHTML = total ? `${COIN}<b>${num(total)}</b> <span>${esc(t("stw_today"))}</span>` : "";
  vbox.innerHTML = expired && SNAP ? `<div class="msg">${esc(t("stw_expired"))}</div>`
    : vb.length ? `<ul class="mlist big">${vb.sort((a, b) => b[0].vbucks - a[0].vbucks || a[0].power - b[0].power).map(([m, z]) => vbRow(m, z)).join("")}</ul>`
    : `<div class="msg"><b>${esc(t("stw_none"))}</b>${d.note ? `<br><span class="mute">${esc(d.note)}</span>` : ""}</div>`;
  const only = $("#stwOnlyVb").checked;
  zbox.innerHTML = d.zones.map(z => { const ms = z.missions.filter(m => !only || m.vbucks);
    return `<div class="zone"><h3>${esc(zoneName(z.zone))} <small>${num(ms.length)}</small></h3>${ms.length ? `<ul class="mlist">${ms.map(m => vbRow(m)).join("")}</ul>` : `<p class="mute" style="margin:6px 0 0">${esc(t("no_results"))}</p>`}</div>`; }).join("");
  $("#stwSrc").innerHTML = `${esc(t("stw_src").replace("{d}", new Intl.DateTimeFormat(loc(), { dateStyle: "medium", timeStyle: "short" }).format(new Date(d.fetched))))} <a href="${esc(d.source)}" target="_blank" rel="noopener">freethevbucks.com</a>${d.stale ? " · " + esc(t("stw_stale")) : ""}`;
}

/* ---------- modal ---------- */
function openItem(kind, id) {
  const it = byId[kind + id]; if (!it) return;
  const c = kind === "shop" ? (it.items[0] || it) : it;
  const wishBtn = () => `<button class="btn wishbtn" type="button" id="mWish" aria-pressed="${isWished(c.id)}">${STAR}<span>${esc(t(isWished(c.id) ? "wish_remove" : "wish_add"))}</span></button>`;
  const rows = [[t("intro"), c.intro], [t("set"), c.set], [t("added"), fmtDate(c.added)], [t("last_seen"), fmtDate(c.last)], [t("leaves"), kind === "shop" ? fmtDate(it.out) : ""]].filter(r => r[1]);
  $("#sheet").style.setProperty("--rc", `var(--r-${it.rar})`);
  $("#sheet").innerHTML = `<div class="art">${img(it.img) ? `<img alt="" src="${esc(img(it.img))}" onerror="this.remove()">` : ph(it)}</div><div class="body">
    <span class="rar">${esc(it.rarName || it.type)}</span><h3 id="mName">${esc(it.name)}</h3><div class="mute">${esc(it.type)}</div>
    ${kind === "shop" ? price(it) : ""}<p style="margin:0">${esc(c.desc || it.desc || "")}</p>
    ${kind === "shop" && it.items.length > 1 ? `<div class="mute" style="font-size:14px">${it.items.map(i => esc(i.name + " · " + i.type)).join("<br>")}</div>` : ""}
    <dl>${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl>
    <div class="row">${wishBtn()}<button class="btn ghost" type="button" id="mClose">${esc(t("close"))}</button></div></div>`;
  const bindWish = () => $("#mWish").onclick = () => { toggleWish(c, kind === "shop" ? it.img : ""); $("#mWish").outerHTML = wishBtn(); bindWish(); refreshTiles(); };
  bindWish();
  $("#modal").classList.add("open");
  $("#mClose").focus();
}
const closeModal = () => $("#modal").classList.remove("open");
// redraw the open view so stars and the wishlist stay in step
const refreshTiles = () => { const v = location.hash.slice(1); if (v === "wishlist") wishlist(); else if (v === "shop") shop(); else if (v === "cosmetics") cosmetics(false); else if (!VIEWS[v] || v === "home") home(); };

/* ---------- clocks ---------- */
const pad = n => String(n).padStart(2, "0");
const tzLabel = d => (new Intl.DateTimeFormat("en", { timeZoneName: "short" }).formatToParts(d).find(x => x.type === "timeZoneName") || {}).value || "";
const gcal = () => { const f = s => new Date(s).toISOString().replace(/[-:]|\.\d{3}/g, ""); const n = (CFG.seasonName[lang] || CFG.seasonName.en);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(n + " – " + t("cal_title"))}&dates=${f(CFG.seasonEnd)}/${f(Date.parse(CFG.seasonEnd) + 36e5)}`; };
/* daily shop reset (00:00 UTC): drop the cached shop and reload it a minute later, so an open page refreshes by itself */
let shopDay = new Date().toISOString().slice(0, 10);
function shopRollover() {
  const today = new Date(Date.now() - 60e3).toISOString().slice(0, 10);
  if (today === shopDay || SNAP) return;
  shopDay = today;
  Object.keys(cache).filter(k => k.startsWith("shop:")).forEach(k => delete cache[k]);
  stwData = null;
  const v = location.hash.slice(1) || "home"; if (["shop", "home", "wishlist", "stw"].includes(v)) route();
}
setInterval(shopRollover, 30e3);
document.addEventListener("visibilitychange", () => { if (!document.hidden) shopRollover(); });
function tick() {
  const now = Date.now(), end = Date.parse(CFG.seasonEnd), start = Date.parse(CFG.seasonStart);
  let left = Math.max(0, end - now);
  const d = Math.floor(left / 864e5), h = Math.floor(left / 36e5) % 24, m = Math.floor(left / 6e4) % 60, s = Math.floor(left / 1e3) % 60;
  $("#cd-d").textContent = pad(d); $("#cd-h").textContent = pad(h); $("#cd-m").textContent = pad(m); $("#cd-s").textContent = pad(s);
  const p = Math.min(1, Math.max(0, (now - start) / (end - start)));
  const total = Math.round((end - start) / 864e5), day = Math.min(total, Math.max(1, Math.floor((now - start) / 864e5) + 1));
  $("#progFill").style.width = $("#progDot").style.insetInlineStart = (p * 100).toFixed(2) + "%";
  $("#dayOf").innerHTML = `${esc(t("day_of").replace("{d}", num(day)).replace("{n}", num(total)))} · <b>${Math.round(p * 100)}%</b>`;
  $("#endsAt").innerHTML = `${esc(t("ends"))} <b>${esc(new Intl.DateTimeFormat(loc(), { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(end))}</b> <span class="tz">${esc(tzLabel(end))}</span>`;
  $("#pct").textContent = Math.round(p * 100) + "%";
  $("#ringArc").setAttribute("stroke-dashoffset", (553 * (1 - p)).toFixed(1));
  $("#storm").setAttribute("r", (70 - 60 * p).toFixed(1));
  const nx = new Date(); nx.setUTCHours(24, 0, 0, 0);
  const r = nx - now, txt = `${pad(Math.floor(r / 36e5))}:${pad(Math.floor(r / 6e4) % 60)}:${pad(Math.floor(r / 1e3) % 60)}`;
  document.querySelectorAll("#resetIn,.resetIn").forEach(el => el.textContent = txt);
  if (!$("#v-home").hidden) document.querySelectorAll("#homeFree .fchip[data-end] b, .gfree").forEach(el => { const e = (el.dataset.end || el.parentElement.dataset.end); const ms = Date.parse(e) - Date.now(); el.textContent = ms > 0 ? leftTxt(ms) : t("free_over"); });
  // Save the World renews at the same moment: 00:00 UTC, i.e. 01:00 in France in winter (02:00 in summer)
  if ($("#stwIn")) {
    $("#stwIn").textContent = txt;
    const at = tz => new Intl.DateTimeFormat(loc(), { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(nx);
    $("#stwAt").textContent = t("stw_at").replace("{us}", at("America/New_York")).replace("{sa}", at("Asia/Riyadh"));
    if (r < 1000 && !SNAP) setTimeout(() => { if (location.hash === "#stw") stwView(true); }, 150e3); // the new list is ready a couple of minutes after reset
  }
}

/* ---------- routing + language ---------- */
const VIEWS = { home, shop, cosmetics: () => cosmetics(true), free, stw: () => stwView(), news, map, wishlist };
/* phone tab bar: four main sections + "More" sheet, built from the top nav so icons and labels stay in one place */
const TAB_MAIN = ["home", "shop", "cosmetics", "stw"], TAB_SHORT = { cosmetics: "tab_cos", stw: "tab_stw" };
{
  const links = [...document.querySelectorAll("#nav a")];
  const clone = (a, short) => { const c = a.cloneNode(true); c.removeAttribute("id"); c.querySelectorAll("[id]").forEach(x => x.remove()); const sp = c.querySelector("[data-i]"); if (short && sp) sp.dataset.i = short; return c; };
  const bar = $("#tabbar"), panel = $("#msPanel");
  links.filter(a => TAB_MAIN.includes(a.hash.slice(1))).forEach(a => bar.append(clone(a, TAB_SHORT[a.hash.slice(1)])));
  const more = document.createElement("button"); more.type = "button"; more.id = "moreBtn"; more.setAttribute("aria-expanded", "false"); more.setAttribute("aria-controls", "moreSheet");
  more.innerHTML = `<svg class="ni" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg><span data-i="nav_more">More</span><b class="wdot" id="wishDot" hidden></b>`;
  bar.append(more);
  links.filter(a => !TAB_MAIN.includes(a.hash.slice(1))).forEach(a => panel.append(clone(a)));
  const sheet = $("#moreSheet"), setMore = open => { sheet.hidden = !open; more.setAttribute("aria-expanded", String(open)); };
  more.onclick = () => setMore(sheet.hidden);
  sheet.onclick = e => { if (e.target === sheet || e.target.closest("a")) setMore(false); };
  document.addEventListener("keydown", e => { if (e.key === "Escape") setMore(false); });
}
function route() {
  const v = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : "home";
  document.querySelectorAll("[data-view]").forEach(s => s.hidden = s.dataset.view !== v);
  document.querySelectorAll("#nav a, #tabbar a, #msPanel a").forEach(a => a.getAttribute("href") === "#" + v ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  $("#moreBtn").classList.toggle("on", !TAB_MAIN.includes(v));
  VIEWS[v]();
  window.scrollTo(0, 0);
}
if (window.HERO_BG) { const h = document.querySelector(".hero"); h.style.setProperty("--herobg", `url("${window.HERO_BG}")`); h.classList.add("art"); }
/* creator code (Support-A-Creator) + optional Google ads */
const SAC_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.4-9.3-8.6C1.1 9.3 2.9 5.5 6.5 5.5c2 0 3.3 1.1 4.1 2.3h2.8c.8-1.2 2.1-2.3 4.1-2.3 3.6 0 5.4 3.8 3.8 6.9C19 16.6 12 21 12 21z"/></svg>';
function sacRender() {
  const code = CFG.creatorCode; if (!code) return document.querySelectorAll("[data-sac]").forEach(b => b.hidden = true);
  const html = `<div class="sacl"><i>${SAC_ICON}</i><div><b>${esc(t("sac_title"))}</b><span>${esc(t("sac_text").replace("{c}", code.toUpperCase()))}</span></div></div>
    <div class="sacr"><span class="sacc" dir="ltr">${esc(code.toUpperCase())}</span><button type="button" class="btn sacb">${esc(t("sac_copy"))}</button></div><small class="sacd">#EpicPartner · ${esc(t("sac_disc"))}</small>`;
  document.querySelectorAll("[data-sac]").forEach(b => { b.innerHTML = html; b.querySelector(".sacb").onclick = async e => {
    try { await navigator.clipboard.writeText(code); } catch { const r = document.createRange(); r.selectNodeContents(b.querySelector(".sacc")); getSelection().removeAllRanges(); getSelection().addRange(r); }
    e.target.textContent = t("sac_copied"); setTimeout(() => e.target.textContent = t("sac_copy"), 1800); }; });
}
let adsOn = false;
function adsInit() {
  const a = CFG.adsense || {}, slots = document.querySelectorAll("[data-ad]");
  if (!a.client || SNAP) { slots.forEach(s => s.closest(".adband") ? s.closest(".adband").hidden = true : s.hidden = true); return; }
  if (!adsOn) { const sc = document.createElement("script"); sc.async = true; sc.crossOrigin = "anonymous"; sc.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(a.client); document.head.append(sc); adsOn = true; }
  slots.forEach(s => { const id = a.slots?.[s.dataset.ad]; if (!id) { s.hidden = true; return; } if (s.dataset.done) return; s.dataset.done = 1;
    s.innerHTML = `<span class="adlbl">${esc(t("ad_label"))}</span><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(a.client)}" data-ad-slot="${esc(id)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
    (window.adsbygoogle = window.adsbygoogle || []).push({}); });
}
function applyLang() {
  const root = document.documentElement;
  root.lang = lang; root.dir = lang === "ar" ? "rtl" : "ltr";
  document.querySelectorAll("[data-i]").forEach(el => el.textContent = t(el.dataset.i));
  document.querySelectorAll("[data-ph]").forEach(el => el.placeholder = t(el.dataset.ph));
  langUi();
  $("#brandName").textContent = CFG.appName[lang] || CFG.appName.en;
  $("#seasonName").textContent = CFG.seasonName[lang] || CFG.seasonName.en;
  $("#seasonEst").hidden = !!CFG.seasonEndConfirmed;
  $("#calBtn").href = gcal();
  sacRender(); adsInit();
  if (window.acctRepaint) acctRepaint();
  if (window.installRepaint) installRepaint();
  if (SNAP) { $("#snapNote").hidden = false; $("#snapNote").textContent = t("snapshot").replace("{d}", fmtDate(SNAP.date)); }
  tick();
}

/* language picker: shows the current language, opens a list of the available ones */
const LANGS = [{ code: "en", name: "English", short: "EN" }, { code: "ar", name: "العربية", short: "ع" }];
function langUi() {
  const cur = LANGS.find(l => l.code === lang) || LANGS[0];
  $("#langCur").textContent = cur.name; $("#langBtn").setAttribute("aria-label", `${t("lang_label")}: ${cur.name}`);
  $("#langMenu").setAttribute("aria-label", t("lang_label"));
  $("#langMenu").innerHTML = LANGS.map(l => `<li role="option" tabindex="-1" data-l="${l.code}" lang="${l.code}" dir="${l.code === "ar" ? "rtl" : "ltr"}" aria-selected="${l.code === lang}"><span class="ls">${l.short}</span>${l.name}<svg class="ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></li>`).join("");
}
{
  const btn = $("#langBtn"), menu = $("#langMenu"), opts = () => [...menu.querySelectorAll("[role=option]")];
  const setOpen = (o, focus) => { menu.hidden = !o; btn.setAttribute("aria-expanded", String(o)); if (o) (opts().find(x => x.getAttribute("aria-selected") === "true") || opts()[0]).focus(); else if (focus) btn.focus(); };
  const pick = code => { setOpen(false, true); if (code === lang) return; lang = code; store.set("lang", lang); wishCount(); applyLang(); route(); };
  btn.onclick = () => setOpen(menu.hidden);
  btn.onkeydown = e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); } };
  menu.onclick = e => { const o = e.target.closest("[data-l]"); if (o) pick(o.dataset.l); };
  menu.onkeydown = e => {
    const list = opts(), i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (list[i]) pick(list[i].dataset.l); }
    else if (e.key === "Escape" || e.key === "Tab") setOpen(false, e.key === "Escape");
  };
  document.addEventListener("click", e => { if (!menu.hidden && !e.target.closest("#langDD")) setOpen(false); });
}
window.addEventListener("hashchange", route);
document.addEventListener("click", e => {
  const b = e.target.closest(".tile"); if (b) return openItem(b.dataset.k, b.dataset.id);
  if (e.target.id === "modal" || e.target.id === "mClose") closeModal();
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
let deb; const later = fn => () => { clearTimeout(deb); deb = setTimeout(fn, 180); };
$("#shopQ").oninput = later(shop); $("#shopType").onchange = shop; $("#shopSort").onchange = shop;
$("#cosQ").oninput = later(() => cosmetics(true)); $("#cosType").onchange = $("#cosRar").onchange = $("#cosSort").onchange = () => cosmetics(true);
document.querySelectorAll("#cats button").forEach(b => b.onclick = () => { cat = b.dataset.cat; $("#cosType").value = ""; $("#cosRar").value = ""; cosmetics(true); });
$("#cosMore").onclick = () => { cosShown += 60; cosmetics(false); };
$("#stwOnlyVb").onchange = () => stwView();

applyLang(); route(); setInterval(tick, 1000);

/* User accounts (Supabase): sign up / sign in, and keep the wishlist, completed free items,
   language and map layers in the account so they follow the player to any device.
   Uses only the project's public (publishable/anon) key; row level security keeps each row private. */
(function () {
  const SB = CFG.supabase || {};
  const btn = document.getElementById("acctBtn"), dlg = document.getElementById("acct");
  if (!SB.url || !SB.key || window.SNAPSHOT || !btn) { if (btn) btn.hidden = true; return; }
  btn.hidden = false;
  const SYNC_KEYS = { wish: "wish", freeDone: "free_done" };
  let sb = null, user = null, timer = null, mode = "in", msg = "", busy = false;

  const lib = () => sb ? Promise.resolve(sb) : new Promise((ok, bad) => {
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
    s.onload = () => { sb = window.supabase.createClient(SB.url, SB.key, { auth: { persistSession: true, detectSessionInUrl: true } }); ok(sb); };
    s.onerror = bad; document.head.append(s);
  });

  /* ---- sync ---- */
  const local = () => ({ wish, free_done: freeDone, settings: { lang, mapLayers: [...mapOn] } });
  async function pull() {
    const { data, error } = await sb.from("user_data").select("wish,free_done,settings").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    const L0 = local();
    if (data) { // merge: nothing a player added on either side is lost
      wish = { ...(data.wish || {}), ...L0.wish };
      freeDone = { ...(data.free_done || {}), ...L0.free_done };
      const st = data.settings || {};
      if (st.lang && !localStorage.getItem("lang")) lang = st.lang;
      if (Array.isArray(st.mapLayers) && !localStorage.getItem("mapLayers")) mapOn = new Set(st.mapLayers);
      _set("wish", JSON.stringify(wish)); _set("freeDone", JSON.stringify(freeDone)); _set("lang", lang); _set("mapLayers", JSON.stringify([...mapOn]));
    }
    await push();
    wishCount(); applyLang(); route();
  }
  async function push() {
    if (!user) return;
    const d = local();
    await sb.from("user_data").upsert({ user_id: user.id, wish: d.wish, free_done: d.free_done, settings: d.settings, updated_at: new Date().toISOString() });
  }
  // every local save also reaches the account (debounced)
  const _set = store.set.bind(store);
  store.set = (k, v) => { _set(k, v); if (user && (k in SYNC_KEYS || k === "lang" || k === "mapLayers")) { clearTimeout(timer); timer = setTimeout(() => push().catch(() => {}), 800); } };

  /* ---- UI ---- */
  const initial = () => user ? esc((user.email || "?")[0].toUpperCase()) : "";
  function paintBtn() {
    btn.classList.toggle("on", !!user);
    btn.innerHTML = user ? `<span class="av">${initial()}</span><span class="al">${esc(t("acct_mine"))}</span>`
      : `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg><span class="al">${esc(t("acct_signin"))}</span>`;
    btn.setAttribute("aria-label", user ? t("acct_mine") : t("acct_signin"));
  }
  function paint() {
    const p = dlg.querySelector(".apanel");
    if (user) {
      p.innerHTML = `<button type="button" class="mx" data-x aria-label="${esc(t("close"))}">×</button>
        <div class="ahead"><span class="av big">${initial()}</span><div><h3>${esc(t("acct_mine"))}</h3><p class="mute">${esc(user.email || "")}</p></div></div>
        <ul class="aperks"><li>${esc(t("acct_p1"))}</li><li>${esc(t("acct_p2"))}</li><li>${esc(t("acct_p3"))}</li></ul>
        <p class="amsg ok">${esc(t("acct_synced"))}</p>
        <button type="button" class="btn ghost" data-out>${esc(t("acct_out"))}</button>`;
    } else {
      p.innerHTML = `<button type="button" class="mx" data-x aria-label="${esc(t("close"))}">×</button>
        <h3 id="acctT">${esc(t(mode === "up" ? "acct_create" : mode === "reset" ? "acct_reset" : "acct_signin"))}</h3>
        <p class="mute">${esc(t("acct_why"))}</p>
        ${mode !== "reset" ? `<div class="atabs" role="tablist"><button type="button" role="tab" aria-selected="${mode === "in"}" data-m="in">${esc(t("acct_signin"))}</button><button type="button" role="tab" aria-selected="${mode === "up"}" data-m="up">${esc(t("acct_create"))}</button></div>` : ""}
        <form class="aform" novalidate>
          <label><span>${esc(t("acct_email"))}</span><input type="email" name="email" autocomplete="email" required dir="ltr"></label>
          ${mode !== "reset" ? `<label><span>${esc(t("acct_pass"))}</span><input type="password" name="pass" minlength="8" autocomplete="${mode === "up" ? "new-password" : "current-password"}" required dir="ltr"></label>` : ""}
          ${msg ? `<p class="amsg">${esc(msg)}</p>` : ""}
          <button class="btn" type="submit" ${busy ? "disabled" : ""}>${esc(t(mode === "up" ? "acct_create" : mode === "reset" ? "acct_send" : "acct_signin"))}</button>
        </form>
        ${SB.google ? `<button type="button" class="btn ghost gbtn" data-g>${esc(t("acct_google"))}</button>` : ""}
        <button type="button" class="alink" data-m="${mode === "reset" ? "in" : "reset"}">${esc(t(mode === "reset" ? "acct_back" : "acct_forgot"))}</button>`;
    }
  }
  const open = () => { msg = ""; paint(); dlg.classList.add("open"); setTimeout(() => dlg.querySelector("input,button.btn")?.focus(), 30); };
  const close = () => { dlg.classList.remove("open"); btn.focus(); };
  btn.onclick = async () => { try { await lib(); } catch { return; } open(); };
  dlg.addEventListener("click", async e => {
    if (e.target === dlg || e.target.closest("[data-x]")) return close();
    const m = e.target.closest("[data-m]"); if (m) { mode = m.dataset.m; msg = ""; return paint(); }
    if (e.target.closest("[data-out]")) { await sb.auth.signOut(); return close(); }
    if (e.target.closest("[data-g]")) await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
  });
  dlg.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  dlg.addEventListener("submit", async e => {
    e.preventDefault(); const f = e.target, email = f.email.value.trim(), pass = f.pass?.value || "";
    if (!/^\S+@\S+\.\S+$/.test(email)) { msg = t("acct_bad_email"); return paint(); }
    if (mode !== "reset" && pass.length < 8) { msg = t("acct_short"); return paint(); }
    busy = true; msg = t("loading"); paint(); dlg.querySelector('[name=email]').value = email;
    let r;
    if (mode === "up") r = await sb.auth.signUp({ email, password: pass, options: { emailRedirectTo: location.origin + location.pathname } });
    else if (mode === "reset") r = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    else r = await sb.auth.signInWithPassword({ email, password: pass });
    busy = false;
    if (r.error) msg = /invalid login/i.test(r.error.message) ? t("acct_wrong") : /registered|exists/i.test(r.error.message) ? t("acct_exists") : r.error.message;
    else if (mode === "up" && !r.data.session) msg = t("acct_check");
    else if (mode === "reset") msg = t("acct_reset_sent");
    else msg = "";
    paint(); const em = dlg.querySelector('[name=email]'); if (em) em.value = email;
  });

  /* ---- session ---- */
  lib().then(() => {
    sb.auth.onAuthStateChange((ev, session) => {
      const was = user; user = session?.user || null; paintBtn();
      if (user && (!was || was.id !== user.id)) pull().catch(() => {});
      if (dlg.classList.contains("open")) paint();
      if (ev === "PASSWORD_RECOVERY") { const np = prompt(t("acct_newpass")); if (np && np.length >= 8) sb.auth.updateUser({ password: np }); }
    });
  }).catch(() => { btn.hidden = true; });
  paintBtn();
  window.acctRepaint = () => { paintBtn(); if (dlg.classList.contains("open")) paint(); };
})();

/* installable app (PWA): offline start + install button */
(function () {
  if (SNAP || !("serviceWorker" in navigator) || location.protocol !== "https:") return;
  navigator.serviceWorker.register("sw.js").catch(() => {});
  const b = $("#installBtn"), standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone) return;
  const paint = () => { b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg><span class="al">${esc(t("install"))}</span>`; b.setAttribute("aria-label", t("install")); };
  let deferred = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; b.hidden = false; paint(); });
  window.addEventListener("appinstalled", () => { b.hidden = true; deferred = null; });
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (ios) { b.hidden = false; paint(); }
  b.onclick = async () => {
    if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; b.hidden = true; return; }
    const m = $("#iosTip"); $("#iosPanel").innerHTML = `<button type="button" class="mx" data-x aria-label="${esc(t("close"))}">×</button><img src="logo.svg" alt="" width="64" height="64" style="border-radius:16px"><h3>${esc(t("install_t"))}</h3><ol class="aperks"><li>${esc(t("install_ios1"))}</li><li>${esc(t("install_ios2"))}</li><li>${esc(t("install_ios3"))}</li></ol>`;
    m.classList.add("open"); m.onclick = e => { if (e.target === m || e.target.closest("[data-x]")) m.classList.remove("open"); };
  };
  window.installRepaint = () => { if (!b.hidden) paint(); };
})();
}
