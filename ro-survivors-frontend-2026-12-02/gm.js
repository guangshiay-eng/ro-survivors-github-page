// GM config loader + mailbox grants. Runs before the game bundle (classic
// script ahead of the module). Grants land in a GM mailbox (localStorage);
// the player claims them from the floating mail button, which writes them
// into the account stash and reloads so the game picks them up.
// Config is written by the GM panel space.
(function () {
  window.__GM = { expMultiplier: 1, jobExpMultiplier: 1, dropMultiplier: 1, kafraMultiplier: 1, refineRates: null, announcement: "", grants: [], cardTiers: {} };
  function readJson(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key) || "null"); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  window.__GM.cardTiers = readJson("ro-survivors.gm-card-tiers.v1", {}) || {};
  var cfg = null;
  try {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", "./gm-config.json?t=" + Date.now(), false);
    xhr.send();
    if (xhr.status === 200) cfg = JSON.parse(xhr.responseText);
  } catch (e) { /* offline / not deployed yet: defaults */ }
  if (cfg) Object.assign(window.__GM, cfg, { cardTiers: window.__GM.cardTiers });

  function applyGrant(g) {
    if (!g) return false;
    var account = readJson("ro-survivors.account.v1", {}) || {};
    account.inventory = Array.isArray(account.inventory) ? account.inventory : [];
    account.cards = account.cards || {};
    account.materials = account.materials || {};
    var qty = Math.max(1, Math.floor(g.qty || 1));
    if (g.type === "gear" && Number.isSafeInteger(g.itemId)) {
      for (var i = 0; i < qty; i++) {
        account.inventory.push({
          uid: "gm-" + g.id + "-" + i + "-" + Math.random().toString(36).slice(2, 8),
          itemId: g.itemId,
          cards: Array.from({ length: Math.min(4, Math.max(0, Math.floor(g.slots || 0))) }, function () { return null; }),
          affixes: [], jewels: [],
          quality: Math.min(5, Math.max(0, Math.floor(g.quality || 0))),
          tier: Math.min(10, Math.max(1, Math.floor(g.gearTier || 1))),
          ilvl: Math.min(10, Math.max(1, Math.floor(g.gearTier || 1))) * 10,
          refine: Math.min(10, Math.max(0, Math.floor(g.refine || 0)))
        });
      }
    } else if (g.type === "card" && Number.isSafeInteger(g.itemId)) {
      account.cards[g.itemId] = (account.cards[g.itemId] || 0) + qty;
      var tier = Math.min(5, Math.max(0, Math.floor(g.cardTier || 0)));
      if (tier > 0) {
        var tiers = readJson("ro-survivors.gm-card-tiers.v1", {}) || {};
        tiers[g.itemId] = Math.max(tiers[g.itemId] || 0, tier);
        localStorage.setItem("ro-survivors.gm-card-tiers.v1", JSON.stringify(tiers));
      }
    } else if (g.type === "material" && Number.isSafeInteger(g.itemId)) {
      account.materials[g.itemId] = (account.materials[g.itemId] || 0) + qty;
    } else if (g.type === "gacha") {
      var ballId = [25761, 25764, 25759].indexOf(g.itemId) !== -1 ? g.itemId : 25761;
      account.materials[ballId] = (account.materials[ballId] || 0) + qty;
    } else if (g.type === "kafra") {
      account.kafra = (account.kafra || 0) + qty;
    } else if (g.type === "dust") {
      account.dust = (account.dust || 0) + qty;
    }
    localStorage.setItem("ro-survivors.account.v1", JSON.stringify(account));
    return true;
  }

  // --- new grants -> directly into stash ---
  var received = [];
  try {
    var grants = cfg && Array.isArray(cfg.grants) ? cfg.grants : [];
    if (grants.length) {
      var chars = readJson("ro-survivors.characters.v1", []);
      var names = (Array.isArray(chars) ? chars : []).map(function (c) { return c && c.name; }).filter(Boolean);
      var applied = readJson("ro-survivors.gm-grants.v1", []);
      grants.forEach(function (g) {
        if (!g || !g.id) return;
        if (g.target !== "*" && names.indexOf(g.target) === -1) return;
        // Always (re)record card tier from config, even if the grant was
        // already claimed before tier support deployed.
        if (g.type === "card" && g.cardTier > 0 && Number.isSafeInteger(g.itemId)) {
          var tiers = readJson("ro-survivors.gm-card-tiers.v1", {}) || {};
          if ((tiers[g.itemId] || 0) < g.cardTier) {
            tiers[g.itemId] = Math.min(5, g.cardTier);
            localStorage.setItem("ro-survivors.gm-card-tiers.v1", JSON.stringify(tiers));
            window.__GM.cardTiers = tiers;
          }
        }
        // Repair gear quality from config, even if claimed before relic
        // (quality 5) support deployed and clamped to legendary.
        if (g.type === "gear" && g.quality > 0) {
          var wantQ = Math.min(5, Math.floor(g.quality));
          ["ro-survivors.account.v1", "ro-survivors.characters.v1"].forEach(function (key) {
            var data = readJson(key, null);
            if (!data) return;
            var changed = false;
            var lists = Array.isArray(data) ? data.map(function (c) { return c && c.inventory; }) : [data.inventory];
            lists.forEach(function (list) {
              if (!Array.isArray(list)) return;
              list.forEach(function (item) {
                if (item && typeof item.uid === "string" && item.uid.indexOf("gm-" + g.id + "-") === 0 && (item.quality || 0) < wantQ) {
                  item.quality = wantQ; changed = true;
                }
              });
            });
            if (changed) localStorage.setItem(key, JSON.stringify(data));
          });
        }
        if (applied.indexOf(g.id) !== -1) return;
        if (applyGrant(g)) { applied.push(g.id); received.push(g.note || g.type); }
      });
      if (received.length) localStorage.setItem("ro-survivors.gm-grants.v1", JSON.stringify(applied));
    }
  } catch (e) { /* never block the game */ }


  function mailLabel(g) {
    var label = g.note || g.type;
    if (g.type === "card" && g.cardTier) label += "・改" + g.cardTier;
    if (g.type === "gear") {
      if (g.refine) label += " +" + g.refine;
      if (g.slots) label += "（卡槽 " + g.slots + "）";
    }
    if (g.qty && g.qty > 1) label += " ×" + g.qty;
    return label;
  }

  // --- announcement banner + mailbox button ---
  function mount() {
    var text = (cfg && cfg.announcement) || "";
    if (received.length) {
      text = (text ? text + "　" : "") + "🎁 GM 發放：" + received.join("、") + "（已直接放進背包/卡冊）";
    }
    if (text) {
      var bar = document.createElement("div");
      bar.textContent = text;
      bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:99999;background:#1a1a2e;color:#ffd76a;text-align:center;padding:8px 12px;font-size:14px;font-family:sans-serif";
      var close = document.createElement("button");
      close.textContent = "✕";
      close.style.cssText = "margin-left:12px;background:none;border:none;color:#ffd76a;cursor:pointer;font-size:14px";
      close.onclick = function () { bar.remove(); };
      bar.appendChild(close);
      document.body.appendChild(bar);
    }
  }
  // --- card flip animation toggle (per player, in the battle auto menu) ---
  function mountFlipToggle() {
    var off = localStorage.getItem("ro-survivors.gm-no-flip.v1") === "1";
    window.__GM.noFlip = off;
    var style = document.createElement("style");
    style.id = "gm-no-flip-style";
    style.textContent =
      "#picker,#picker *,#picker *:before,#picker *:after{animation:none!important;transition:none!important}" +
      "#picker .pk-card:hover,#picker .pk-card:focus-visible,#picker .pk-card:active,#picker .pk-act:hover{transform:none!important}" +
      "#picker .pk-card:after,#picker .pk-flash,#picker .dr-p{display:none!important}" +
      "#picker .pk-slot.chosen .pk-card{filter:none!important}";
    function applyStyle() {
      window.__GM.noFlip = off;
      if (off) { if (!style.isConnected) document.head.appendChild(style); }
      else style.remove();
    }
    applyStyle();
    function inject() {
      var list = document.getElementById("battle-auto-list");
      if (!list || list.querySelector("#gm-no-flip-btn")) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.id = "gm-no-flip-btn";
      btn.className = "battle-control";
      btn.title = "翻牌動畫：關閉後選卡畫面完全沒有動畫，點選立即生效";
      btn.innerHTML = "<span class=\"battle-control-icon\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"13\" height=\"16\" rx=\"2\"/><path d=\"M16 5l5 3-5 13\"/></svg></span>" +
        "<span class=\"battle-control-label\">翻牌動畫</span>" +
        "<span class=\"battle-control-check\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m5 12 4 4L19 6\"/></svg></span>";
      function refresh() {
        btn.classList.toggle("active", !off);
        btn.setAttribute("aria-pressed", String(!off));
        btn.setAttribute("aria-label", "翻牌動畫：" + (off ? "關" : "開"));
      }
      refresh();
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        off = !off;
        localStorage.setItem("ro-survivors.gm-no-flip.v1", off ? "1" : "0");
        applyStyle();
        refresh();
      });
      ["pointerdown", "pointerup", "dblclick"].forEach(function (ev) {
        btn.addEventListener(ev, function (e) { e.stopPropagation(); });
      });
      btn.addEventListener("keydown", function (e) {
        if (e.key === " " || e.key === "Enter") e.stopPropagation();
      });
      list.appendChild(btn);
    }
    inject();
    new MutationObserver(inject).observe(document.body, { childList: true, subtree: true });
  }
  function mountLootToggle() {
    var on = localStorage.getItem("ro-survivors.gm-only-legendary.v1") === "1";
    window.__GM.onlyLegendary = on;
    // Inject into the battle "自動" menu (#battle-auto-list) instead of a floating button.
    function inject() {
      var list = document.getElementById("battle-auto-list");
      if (!list || list.querySelector("#gm-only-legendary-btn")) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.id = "gm-only-legendary-btn";
      btn.className = "battle-control";
      btn.title = "只撿傳說以上：地面只出現傳說與聖物裝備，結算也只收這兩種品質，卡片照常取得";
      btn.innerHTML = "<span class=\"battle-control-icon\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 3h12l4 6-10 12L2 9z\"/><path d=\"M2 9h20\"/><path d=\"m9 3 3 6 3-6\"/></svg></span>" +
        "<span class=\"battle-control-label\">只撿傳說以上</span>" +
        "<span class=\"battle-control-check\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m5 12 4 4L19 6\"/></svg></span>";
      function refresh() {
        btn.classList.toggle("active", on);
        btn.setAttribute("aria-pressed", String(on));
        btn.setAttribute("aria-label", "只撿傳說以上：" + (on ? "開" : "關"));
      }
      refresh();
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        on = !on;
        window.__GM.onlyLegendary = on;
        localStorage.setItem("ro-survivors.gm-only-legendary.v1", on ? "1" : "0");
        refresh();
      });
      ["pointerdown", "pointerup", "dblclick"].forEach(function (ev) {
        btn.addEventListener(ev, function (e) { e.stopPropagation(); });
      });
      btn.addEventListener("keydown", function (e) {
        if (e.key === " " || e.key === "Enter") e.stopPropagation();
      });
      list.appendChild(btn);
    }
    inject();
    new MutationObserver(inject).observe(document.body, { childList: true, subtree: true });
  }

  // --- cloud save sync (Supabase Auth, username + password) ---
  var SYNC_URL = "https://ihuxeyxfyfnhwlvamuvd.supabase.co";
  var SYNC_KEY = "sb_publishable_j4XhBisWz32sdryDmVa53g_0CFp-_eK";
  var SAVE_PREFIXES = ["ro-survivors.characters", "ro-survivors.account", "ro-survivors.pets", "ro-survivors.achievements", "ro-survivors.cosmetics", "ro-survivors.run", "ro-survivors.stages-seen", "ro-survivors.gm-card-tiers", "ro-survivors.gm-grants"];
  function collectSave() {
    var data = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (SAVE_PREFIXES.some(function (p) { return k.indexOf(p) === 0; })) data[k] = localStorage.getItem(k);
    }
    return data;
  }
  function saveHash(data) {
    var s = Object.keys(data).sort().map(function (k) { return k + "=" + data[k]; }).join("|");
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h + ":" + s.length;
  }
  function authSession() {
    try { return JSON.parse(localStorage.getItem("ro-survivors.gm-auth.v1") || "null"); } catch (e) { return null; }
  }
  function storeSession(resp, username) {
    var s = {
      access_token: resp.access_token,
      refresh_token: resp.refresh_token,
      user_id: resp.user && resp.user.id,
      username: username || (authSession() || {}).username || "",
      expires_at: resp.expires_at || Math.floor(Date.now() / 1000) + (resp.expires_in || 3600)
    };
    localStorage.setItem("ro-survivors.gm-auth.v1", JSON.stringify(s));
    return s;
  }
  function clearSession() { localStorage.removeItem("ro-survivors.gm-auth.v1"); }
  function authHeaders(token) {
    return { "apikey": SYNC_KEY, "Authorization": "Bearer " + (token || SYNC_KEY), "Content-Type": "application/json" };
  }
  function authRequest(path, body) {
    return fetch(SYNC_URL + path, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok) throw new Error(j.msg || j.message || j.error_description || j.error || ("HTTP " + r.status));
          return j;
        });
      });
  }
  function ensureSession() {
    var s = authSession();
    if (!s || !s.access_token) return Promise.resolve(null);
    if (s.expires_at && s.expires_at * 1000 > Date.now() + 60000) return Promise.resolve(s);
    if (!s.refresh_token) { clearSession(); return Promise.resolve(null); }
    return authRequest("/auth/v1/token?grant_type=refresh_token", { refresh_token: s.refresh_token })
      .then(function (resp) { return storeSession(resp, s.username); })
      .catch(function () { clearSession(); return null; });
  }
  function markSynced(cloudTime) {
    localStorage.setItem("ro-survivors.gm-sync-at.v1", String(cloudTime || Date.now()));
    localStorage.setItem("ro-survivors.gm-sync-hash.v1", saveHash(collectSave()));
  }
  function uploadSave() {
    return ensureSession().then(function (s) {
      if (!s) throw new Error("not logged in");
      var data = collectSave();
      return fetch(SYNC_URL + "/rest/v1/saves", {
        method: "POST",
        headers: Object.assign(authHeaders(s.access_token), { "Prefer": "resolution=merge-duplicates" }),
        body: JSON.stringify({ id: s.user_id, data: data, updated_at: new Date().toISOString() })
      }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        localStorage.setItem("ro-survivors.gm-sync-at.v1", String(Date.now()));
        localStorage.setItem("ro-survivors.gm-sync-hash.v1", saveHash(data));
      });
    });
  }
  function fetchCloudRow() {
    return ensureSession().then(function (s) {
      if (!s) throw new Error("not logged in");
      return fetch(SYNC_URL + "/rest/v1/saves?id=eq." + encodeURIComponent(s.user_id) + "&select=data,updated_at", { headers: authHeaders(s.access_token) })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (rows) { return rows.length ? rows[0] : null; });
    });
  }
  function applyCloudRow(row) {
    var data = row.data || {};
    Object.keys(data).forEach(function (k) { localStorage.setItem(k, data[k]); });
    markSynced(row.updated_at ? Date.parse(row.updated_at) : Date.now());
  }
  function usernameEmail(username) { return username.toLowerCase() + "@ro-survivors.local"; }
  function validUsername(u) { return /^[A-Za-z0-9_]{3,16}$/.test(u); }
  function friendlyAuthError(e) {
    var m = String(e && e.message || e);
    if (/already registered|already exists|email_exists|user_already_exists/i.test(m)) return "這個帳號名稱已被註冊，請直接登入";
    if (/invalid login credentials/i.test(m)) return "帳號名稱或密碼錯誤";
    if (/password/i.test(m) && /6|least|short/i.test(m)) return "密碼至少要 6 個字元";
    if (/rate limit|too many/i.test(m)) return "嘗試太頻繁，請稍後再試";
    return "失敗：" + m;
  }
  // Hook the game's built-in 進入 / 建立帳號 tabs to Supabase Auth (standalone has no account server).
  function hookSplashAuth() {
    var soon = document.querySelector(".sp-soon");
    if (soon) soon.classList.add("hidden");
    var reg = document.getElementById("sp-register");
    var login = document.getElementById("sp-login");
    // Standalone mode disables the account forms and shows a "coming soon" note;
    // keep them enabled for our Supabase-backed account system.
    var style = document.createElement("style");
    style.textContent = ".sp-soon{display:none!important}";
    document.head.appendChild(style);
    function enableForms() {
      [reg, login].forEach(function (form) {
        if (!form) return;
        form.onsubmit = null;
        var fs = form.querySelector("fieldset");
        if (fs) fs.disabled = false;
        form.querySelectorAll("input,button").forEach(function (el) {
          if (el.name === "questions") return;
          if (el.type === "submit" && form.dataset.gmBusy === "1") return;
          el.disabled = false;
        });
      });
      var forgotBtn = document.getElementById("sp-forgot");
      if (forgotBtn) forgotBtn.onclick = null;
      showLoginStatus();
    }
    function showLoginStatus() {
      var session = authSession();
      if (!session || !session.username) return;
      var guestTab = document.querySelector('[data-sp-tab="guest"]');
      if (guestTab) guestTab.textContent = session.username;
      var pane = document.querySelector('[data-sp-pane="guest"]');
      if (pane && !document.getElementById("gm-login-status")) {
        var status = document.createElement("div");
        status.id = "gm-login-status";
        status.style.cssText = "background:#e8f5e9;border:1px solid #66bb6a;color:#2e7d32;border-radius:10px;padding:10px 12px;margin-bottom:10px;font-weight:bold;text-align:center";
        status.textContent = "✅ 已登入：" + session.username + "（存檔自動同步中）";
        var actions = pane.querySelector(".sp-start-actions");
        if (actions) pane.insertBefore(status, actions); else pane.appendChild(status);
      }
      var leave = document.getElementById("sp-leave");
      if (leave) {
        leave.classList.remove("hidden");
        leave.textContent = "登出";
        leave.onclick = function () { clearSession(); location.reload(); };
      }
    }
    enableForms();
    var enableTicks = 0;
    var enableTimer = setInterval(function () {
      enableForms();
      if (++enableTicks > 120) clearInterval(enableTimer);
    }, 500);
    document.addEventListener("click", function (e) {
      if (e.target && e.target.closest && e.target.closest("[data-sp-tab]")) {
        setTimeout(enableForms, 0);
        setTimeout(enableForms, 300);
      }
    }, true);
    function setMsg(form, text, ok) {
      var el = form.querySelector(".sp-error");
      if (el) { el.textContent = text; el.style.color = ok ? "#2e7d32" : ""; }
    }
    function setBusy(form, busy) {
      form.dataset.gmBusy = busy ? "1" : "";
      var b = form.querySelector("button[type=submit]");
      if (b) b.disabled = busy;
    }
    if (reg) {
      [".rq-head", "#sp-rq-help", "[data-questions]", "#sp-rq-declined"].forEach(function (sel) {
        var el = reg.querySelector(sel);
        if (el) el.classList.add("hidden");
      });
      var qCheck = reg.querySelector("[name=questions]");
      if (qCheck) {
        qCheck.checked = false;
        var qLabel = qCheck.closest("label");
        if (qLabel) qLabel.classList.add("hidden");
      }
      reg.addEventListener("submit", function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        var username = reg.querySelector("[name=username]").value.trim();
        var password = reg.querySelector("[name=password]").value;
        var password2 = reg.querySelector("[name=password2]").value;
        if (!validUsername(username)) { setMsg(reg, "帳號名稱限英文、數字、底線，3-16 字"); return; }
        if (password.length < 8) { setMsg(reg, "密碼至少要 8 個字元"); return; }
        if (password !== password2) { setMsg(reg, "兩次密碼不一致"); return; }
        setBusy(reg, true);
        setMsg(reg, "建立帳號中…", true);
        authRequest("/auth/v1/signup", { email: usernameEmail(username), password: password })
          .then(function (resp) {
            if (!resp.access_token) throw new Error("註冊未完成，請稍後再試");
            storeSession(resp, username);
            return uploadSave();
          })
          .then(function () {
            setMsg(reg, "✅ 帳號建立完成，存檔已綁定，重新整理中…", true);
            setTimeout(function () { location.reload(); }, 800);
          })
          .catch(function (err) { setBusy(reg, false); setMsg(reg, friendlyAuthError(err)); });
      }, true);
    }
    if (login) {
      login.addEventListener("submit", function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        var username = login.querySelector("[name=username]").value.trim();
        var password = login.querySelector("[name=password]").value;
        if (!validUsername(username) || !password) { setMsg(login, "請輸入帳號名稱和密碼"); return; }
        setBusy(login, true);
        setMsg(login, "登入中…", true);
        authRequest("/auth/v1/token?grant_type=password", { email: usernameEmail(username), password: password })
          .then(function (resp) {
            storeSession(resp, username);
            return fetchCloudRow();
          })
          .then(function (row) {
            if (row) {
              applyCloudRow(row);
              setMsg(login, "✅ 登入成功，已下載雲端存檔，重新整理中…", true);
            } else {
              return uploadSave().then(function () {
                setMsg(login, "✅ 登入成功，目前存檔已上傳，重新整理中…", true);
              });
            }
          })
          .then(function () { setTimeout(function () { location.reload(); }, 800); })
          .catch(function (err) { setBusy(login, false); setMsg(login, friendlyAuthError(err)); });
      }, true);
      var forgot = document.getElementById("sp-forgot");
      if (forgot) forgot.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setMsg(login, "這個伺服器的帳號沒有密碼找回功能，請記好密碼");
      }, true);
    }
  }
  function mountSync() {
    hookSplashAuth();
    var btn = document.createElement("button");
    btn.style.cssText = "position:fixed;left:12px;bottom:92px;z-index:99998;background:rgba(26,26,46,.85);color:#ffd76a;border:1px solid #ffd76a;border-radius:999px;padding:8px 14px;font-size:13px;font-family:sans-serif;cursor:pointer";
    function refreshBtn() {
      var s = authSession();
      btn.textContent = s && s.username ? "👤 " + s.username : "👤 帳號登入";
      btn.style.display = s && s.username ? "" : "none";
    }
    refreshBtn();
    btn.onclick = function () {
      var old = document.getElementById("gm-sync-panel");
      if (old) { old.remove(); return; }
      var panel = document.createElement("div");
      panel.id = "gm-sync-panel";
      panel.style.cssText = "position:fixed;left:12px;bottom:132px;z-index:99999;background:#1a1a2e;color:#fff;border:1px solid #ffd76a;border-radius:12px;padding:12px;font-family:sans-serif;font-size:14px;width:min(86vw,320px);box-shadow:0 4px 18px rgba(0,0,0,.6)";
      var s = authSession();
      var inputStyle = "width:100%;box-sizing:border-box;border-radius:8px;border:1px solid #555;background:#111;color:#fff;padding:8px;margin-bottom:8px";
      var btnStyle = "background:#ffd76a;color:#1a1a2e;border:none;border-radius:8px;padding:7px 14px;cursor:pointer;font-weight:bold";
      var btnStyle2 = "background:transparent;color:#ffd76a;border:1px solid #ffd76a;border-radius:8px;padding:7px 14px;cursor:pointer";
      if (s && s.username) {
        panel.innerHTML = "<div style='color:#ffd76a;font-weight:bold;margin-bottom:8px'>👤 " + s.username + "</div>" +
          "<div style='margin-bottom:10px'><small style='color:#aaa'>已登入，存檔會自動同步到雲端，換裝置登入同一帳號即可。</small></div>" +
          "<div style='display:flex;gap:8px;flex-wrap:wrap'>" +
          "<button id='gm-auth-up' style='" + btnStyle + "'>立即上傳</button>" +
          "<button id='gm-auth-down' style='" + btnStyle2 + "'>重新下載</button>" +
          "<button id='gm-auth-logout' style='" + btnStyle2 + "'>登出</button></div>" +
          "<div id='gm-sync-msg' style='margin-top:8px;color:#9f9'></div>";
      } else {
        panel.innerHTML = "<div style='color:#ffd76a;font-weight:bold;margin-bottom:8px'>👤 帳號</div>" +
          "<input id='gm-auth-user' placeholder='帳號名稱（英文/數字/底線，3-16字）' autocomplete='username' style='" + inputStyle + "'>" +
          "<input id='gm-auth-pass' type='password' placeholder='密碼（至少 6 字元）' autocomplete='current-password' style='" + inputStyle + "'>" +
          "<div style='display:flex;gap:8px'>" +
          "<button id='gm-auth-login' style='" + btnStyle + "'>登入</button>" +
          "<button id='gm-auth-register' style='" + btnStyle2 + "'>註冊新帳號</button></div>" +
          "<div style='margin-top:8px'><small style='color:#aaa'>註冊後目前存檔會綁到帳號；換裝置登入就自動同步。密碼忘記無法找回，請記好。</small></div>" +
          "<div id='gm-sync-msg' style='margin-top:8px;color:#9f9'></div>";
      }
      document.body.appendChild(panel);
      var msg = panel.querySelector("#gm-sync-msg");
      function credentials() {
        var u = panel.querySelector("#gm-auth-user").value.trim();
        var p = panel.querySelector("#gm-auth-pass").value;
        if (!validUsername(u)) { msg.style.color = "#f99"; msg.textContent = "帳號名稱限英文、數字、底線，3-16 字"; return null; }
        if (p.length < 6) { msg.style.color = "#f99"; msg.textContent = "密碼至少要 6 個字元"; return null; }
        msg.style.color = "#9f9";
        return { username: u, email: usernameEmail(u), password: p };
      }
      var loginBtn = panel.querySelector("#gm-auth-login");
      if (loginBtn) loginBtn.onclick = function () {
        var c = credentials(); if (!c) return;
        msg.textContent = "登入中…";
        authRequest("/auth/v1/token?grant_type=password", { email: c.email, password: c.password })
          .then(function (resp) {
            storeSession(resp, c.username); refreshBtn();
            msg.textContent = "登入成功，同步存檔中…";
            return fetchCloudRow();
          })
          .then(function (row) {
            if (row) {
              applyCloudRow(row);
              msg.textContent = "✅ 已下載雲端存檔，重新整理中…";
              setTimeout(function () { location.reload(); }, 600);
            } else {
              return uploadSave().then(function () { msg.textContent = "✅ 登入成功，目前存檔已上傳綁定帳號"; });
            }
          })
          .catch(function (e) { msg.style.color = "#f99"; msg.textContent = friendlyAuthError(e); });
      };
      var regBtn = panel.querySelector("#gm-auth-register");
      if (regBtn) regBtn.onclick = function () {
        var c = credentials(); if (!c) return;
        msg.textContent = "註冊中…";
        authRequest("/auth/v1/signup", { email: c.email, password: c.password })
          .then(function (resp) {
            if (!resp.access_token) throw new Error("註冊未完成（Supabase 的 Confirm email 尚未關閉）");
            storeSession(resp, c.username); refreshBtn();
            msg.textContent = "註冊成功，上傳存檔中…";
            return uploadSave();
          })
          .then(function () { msg.textContent = "✅ 註冊完成，存檔已綁定帳號，之後自動同步"; })
          .catch(function (e) { msg.style.color = "#f99"; msg.textContent = friendlyAuthError(e); });
      };
      var upBtn = panel.querySelector("#gm-auth-up");
      if (upBtn) upBtn.onclick = function () {
        msg.textContent = "上傳中…";
        uploadSave().then(function () { msg.textContent = "✅ 上傳完成"; })
          .catch(function () { msg.style.color = "#f99"; msg.textContent = "上傳失敗，稍後再試"; });
      };
      var downBtn = panel.querySelector("#gm-auth-down");
      if (downBtn) downBtn.onclick = function () {
        msg.textContent = "下載中…";
        fetchCloudRow().then(function (row) {
          if (!row) { msg.style.color = "#f99"; msg.textContent = "雲端還沒有存檔"; return; }
          applyCloudRow(row);
          msg.textContent = "✅ 下載完成，重新整理中…";
          setTimeout(function () { location.reload(); }, 600);
        }).catch(function () { msg.style.color = "#f99"; msg.textContent = "下載失敗，稍後再試"; });
      };
      var logoutBtn = panel.querySelector("#gm-auth-logout");
      if (logoutBtn) logoutBtn.onclick = function () {
        clearSession(); refreshBtn(); panel.remove(); location.reload();
      };
    };
    document.body.appendChild(btn);
    // On load with a session: pull a newer cloud save, otherwise push local progress.
    if (authSession() && !sessionStorage.getItem("gm-auth-checked")) {
      sessionStorage.setItem("gm-auth-checked", "1");
      fetchCloudRow().then(function (row) {
        var lastSync = Number(localStorage.getItem("ro-survivors.gm-sync-at.v1") || 0);
        var lastHash = localStorage.getItem("ro-survivors.gm-sync-hash.v1") || "";
        var cloudTime = row && row.updated_at ? Date.parse(row.updated_at) : 0;
        if (row && cloudTime > lastSync + 5000 && (!lastHash || saveHash(collectSave()) === lastHash)) {
          applyCloudRow(row);
          location.reload();
        } else {
          uploadSave().catch(function () {});
        }
      }).catch(function () {});
    }
    // Auto-upload every 60s and when leaving, while logged in.
    setInterval(function () { if (authSession()) uploadSave().catch(function () {}); }, 60000);
    document.addEventListener("visibilitychange", function () {
      var s = authSession();
      if (document.visibilityState === "hidden" && s && s.access_token && s.expires_at * 1000 > Date.now()) {
        fetch(SYNC_URL + "/rest/v1/saves", {
          method: "POST", keepalive: true,
          headers: Object.assign(authHeaders(s.access_token), { "Prefer": "resolution=merge-duplicates" }),
          body: JSON.stringify({ id: s.user_id, data: collectSave(), updated_at: new Date().toISOString() })
        }).catch(function () {});
      }
    });
  }

  function mountCycleToggle() {
    var cycle = Math.min(6, Math.max(1, parseInt(localStorage.getItem("ro-survivors.gm-cycle.v1") || "1", 10) || 1));
    window.__GM.cycle = cycle;
    function inject() {
      var stages = document.getElementById("stages");
      if (!stages || stages.querySelector("#gm-cycle-row")) return;
      var row = stages.querySelector(".btn-row");
      if (!row) return;
      var wrap = document.createElement("span");
      wrap.id = "gm-cycle-row";
      wrap.style.cssText = "display:inline-flex;align-items:center;gap:4px;margin-left:12px;flex-wrap:wrap";
      var label = document.createElement("span");
      label.textContent = "週目";
      label.style.cssText = "font-weight:700;margin-right:2px";
      wrap.appendChild(label);
      var buttons = [];
      function maxUnlocked() {
        var cleared = parseInt(localStorage.getItem("ro-survivors.gm-cycle-cleared.v1") || "0", 10) || 0;
        if (!cleared) {
          try {
            var chars = JSON.parse(localStorage.getItem("ro-survivors.characters.v1") || "[]");
            var list = Array.isArray(chars) ? chars : (chars.characters || []);
            if (list.some(function (c) { return (c.stagesCleared || []).includes("glast_heim") || (c.stagesCleared || []).includes("geffen_dungeon"); })) cleared = 1;
          } catch (e) {}
        }
        return Math.min(6, cleared + 1);
      }
      if (cycle > maxUnlocked()) { cycle = maxUnlocked(); window.__GM.cycle = cycle; localStorage.setItem("ro-survivors.gm-cycle.v1", String(cycle)); }
      function refresh() {
        var unlocked = maxUnlocked();
        buttons.forEach(function (b, i) {
          var active = i + 1 === cycle;
          b.disabled = i + 1 > unlocked;
          b.textContent = (i + 1) + "週目" + (i + 1 > unlocked ? "🔒" : "");
          b.title = i + 1 > unlocked ? "通關" + i + "週目後解鎖" : b.title;
          b.classList.toggle("primary", active);
          b.setAttribute("aria-pressed", String(active));
          b.style.opacity = active ? "1" : ".65";
        });
      }
      for (var n = 1; n <= 6; n++) {
        (function (value) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "ro-btn";
          btn.textContent = value + "週目";
          btn.title = "怪物生命 x" + (1 + (value - 1) * 2) + "、傷害 x" + (1 + (value - 1) * 0.5) + "、經驗與掉寶 x" + value;
          btn.addEventListener("click", function () {
            cycle = value;
            window.__GM.cycle = cycle;
            localStorage.setItem("ro-survivors.gm-cycle.v1", String(cycle));
            refresh();
          });
          buttons.push(btn);
          wrap.appendChild(btn);
        })(n);
      }
      refresh();
      var close = document.getElementById("stg-close");
      if (close && close.parentNode === row) row.insertBefore(wrap, close.nextSibling);
      else row.insertBefore(wrap, row.firstChild);
    }
    inject();
    new MutationObserver(inject).observe(document.body, { childList: true, subtree: true });
  }
  function mountAll() { mount(); mountFlipToggle(); mountLootToggle(); mountCycleToggle(); mountSync(); }
  if (document.body) mountAll(); else document.addEventListener("DOMContentLoaded", mountAll);
})();
