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
