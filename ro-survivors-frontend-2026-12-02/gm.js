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
          quality: Math.min(4, Math.max(0, Math.floor(g.quality || 0))),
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
  // --- card flip animation toggle (per player) ---
  function mountFlipToggle() {
    var off = localStorage.getItem("ro-survivors.gm-no-flip.v1") === "1";
    var style = document.createElement("style");
    style.id = "gm-no-flip-style";
    style.textContent = ".pk-pop,.pk-slot,.pk-card:after,.pk-slot.flip .pk-pop,.pk-slot.chosen .pk-pop,.pk-slot.gone .pk-pop,.pk-head{animation:none!important}";
    if (off) document.head.appendChild(style);
    var btn = document.createElement("button");
    btn.textContent = "翻牌動畫：" + (off ? "關" : "開");
    btn.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:99998;background:rgba(26,26,46,.85);color:#ffd76a;border:1px solid #ffd76a;border-radius:999px;padding:8px 14px;font-size:13px;font-family:sans-serif;cursor:pointer";
    btn.onclick = function () {
      off = !off;
      localStorage.setItem("ro-survivors.gm-no-flip.v1", off ? "1" : "0");
      if (off) document.head.appendChild(style); else style.remove();
      btn.textContent = "翻牌動畫：" + (off ? "關" : "開");
    };
    document.body.appendChild(btn);
  }
  function mountLootToggle() {
    var on = localStorage.getItem("ro-survivors.gm-only-legendary.v1") === "1";
    window.__GM.onlyLegendary = on;
    var btn = document.createElement("button");
    btn.textContent = "只撿傳說：" + (on ? "開" : "關");
    btn.style.cssText = "position:fixed;left:12px;bottom:52px;z-index:99998;background:rgba(26,26,46,.85);color:#ffd76a;border:1px solid #ffd76a;border-radius:999px;padding:8px 14px;font-size:13px;font-family:sans-serif;cursor:pointer";
    btn.onclick = function () {
      on = !on;
      window.__GM.onlyLegendary = on;
      localStorage.setItem("ro-survivors.gm-only-legendary.v1", on ? "1" : "0");
      btn.textContent = "只撿傳說：" + (on ? "開" : "關");
    };
    document.body.appendChild(btn);
  }

  // --- cloud save sync (Supabase, per-player sync code) ---
  var SYNC_URL = "https://ihuxeyxfyfnhwlvamuvd.supabase.co";
  var SYNC_KEY = "sb_publishable_j4XhBisWz32sdryDmVa53g_0CFp-_eK";
  var SAVE_PREFIXES = ["ro-survivors.characters", "ro-survivors.account", "ro-survivors.pets", "ro-survivors.achievements", "ro-survivors.cosmetics", "ro-survivors.run", "ro-survivors.stages-seen", "ro-survivors.gm-card-tiers", "ro-survivors.gm-grants"];
  function syncCode() { return localStorage.getItem("ro-survivors.gm-sync-code.v1") || ""; }
  function collectSave() {
    var data = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (SAVE_PREFIXES.some(function (p) { return k.indexOf(p) === 0; })) data[k] = localStorage.getItem(k);
    }
    return data;
  }
  function syncHeaders() { return { "apikey": SYNC_KEY, "Authorization": "Bearer " + SYNC_KEY, "Content-Type": "application/json" }; }
  function uploadSave() {
    var code = syncCode(); if (!code) return Promise.reject(new Error("no code"));
    return fetch(SYNC_URL + "/rest/v1/saves", {
      method: "POST",
      headers: Object.assign(syncHeaders(), { "Prefer": "resolution=merge-duplicates" }),
      body: JSON.stringify({ id: code, data: collectSave(), updated_at: new Date().toISOString() })
    }).then(function (r) { if (!r.ok) throw new Error(r.status); localStorage.setItem("ro-survivors.gm-sync-at.v1", String(Date.now())); });
  }
  function downloadSave() {
    var code = syncCode(); if (!code) return Promise.reject(new Error("no code"));
    return fetch(SYNC_URL + "/rest/v1/saves?id=eq." + encodeURIComponent(code) + "&select=data,updated_at", { headers: syncHeaders() })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (rows) {
        if (!rows.length) throw new Error("empty");
        var data = rows[0].data || {};
        Object.keys(data).forEach(function (k) { localStorage.setItem(k, data[k]); });
        localStorage.setItem("ro-survivors.gm-sync-at.v1", String(Date.now()));
      });
  }
  function mountSync() {
    var btn = document.createElement("button");
    btn.textContent = "☁️ 同步";
    btn.style.cssText = "position:fixed;left:12px;bottom:92px;z-index:99998;background:rgba(26,26,46,.85);color:#ffd76a;border:1px solid #ffd76a;border-radius:999px;padding:8px 14px;font-size:13px;font-family:sans-serif;cursor:pointer";
    btn.onclick = function () {
      var old = document.getElementById("gm-sync-panel");
      if (old) { old.remove(); return; }
      var panel = document.createElement("div");
      panel.id = "gm-sync-panel";
      panel.style.cssText = "position:fixed;left:12px;bottom:132px;z-index:99999;background:#1a1a2e;color:#fff;border:1px solid #ffd76a;border-radius:12px;padding:12px;font-family:sans-serif;font-size:14px;width:min(86vw,320px);box-shadow:0 4px 18px rgba(0,0,0,.6)";
      var code = syncCode();
      panel.innerHTML = "<div style='color:#ffd76a;font-weight:bold;margin-bottom:8px'>☁️ 雲端同步</div>" +
        (code ? "<div style='margin-bottom:8px'>你的同步碼：<b style='user-select:all'>" + code + "</b><br><small style='color:#aaa'>換裝置時輸入這組碼拉回存檔</small></div>"
              : "<div style='margin-bottom:8px'><small style='color:#aaa'>還沒設定同步碼</small></div>") +
        "<div style='display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px'>" +
        "<button id='gm-sync-gen' style='background:#ffd76a;color:#1a1a2e;border:none;border-radius:8px;padding:6px 12px;cursor:pointer'>產生同步碼</button>" +
        "<button id='gm-sync-up' style='background:#ffd76a;color:#1a1a2e;border:none;border-radius:8px;padding:6px 12px;cursor:pointer'>上傳存檔</button>" +
        "<button id='gm-sync-down' style='background:#ffd76a;color:#1a1a2e;border:none;border-radius:8px;padding:6px 12px;cursor:pointer'>下載存檔</button></div>" +
        "<div style='display:flex;gap:8px'><input id='gm-sync-input' placeholder='輸入同步碼' style='flex:1;min-width:0;border-radius:8px;border:1px solid #555;background:#111;color:#fff;padding:6px 8px'>" +
        "<button id='gm-sync-bind' style='background:#ffd76a;color:#1a1a2e;border:none;border-radius:8px;padding:6px 12px;cursor:pointer'>綁定並下載</button></div>" +
        "<div id='gm-sync-msg' style='margin-top:8px;color:#9f9'></div>";
      document.body.appendChild(panel);
      var msg = panel.querySelector("#gm-sync-msg");
      panel.querySelector("#gm-sync-gen").onclick = function () {
        var c = "ro-" + Math.random().toString(36).slice(2, 6) + "-" + Math.random().toString(36).slice(2, 6) + "-" + Math.random().toString(36).slice(2, 6);
        localStorage.setItem("ro-survivors.gm-sync-code.v1", c);
        msg.textContent = "同步碼：" + c + "（記下來！）上傳中…";
        uploadSave().then(function () { msg.textContent = "✅ 已上傳，同步碼：" + c; }).catch(function () { msg.textContent = "上傳失敗，稍後再試"; });
      };
      panel.querySelector("#gm-sync-up").onclick = function () {
        msg.textContent = "上傳中…";
        uploadSave().then(function () { msg.textContent = "✅ 上傳完成"; }).catch(function () { msg.textContent = "上傳失敗（先產生同步碼）"; });
      };
      panel.querySelector("#gm-sync-down").onclick = function () {
        msg.textContent = "下載中…";
        downloadSave().then(function () { msg.textContent = "✅ 下載完成，重新整理中…"; setTimeout(function () { location.reload(); }, 600); })
          .catch(function () { msg.textContent = "下載失敗（雲端沒有存檔？）"; });
      };
      panel.querySelector("#gm-sync-bind").onclick = function () {
        var v = panel.querySelector("#gm-sync-input").value.trim();
        if (!v) { msg.textContent = "先輸入同步碼"; return; }
        localStorage.setItem("ro-survivors.gm-sync-code.v1", v);
        msg.textContent = "下載中…";
        downloadSave().then(function () { msg.textContent = "✅ 已同步，重新整理中…"; setTimeout(function () { location.reload(); }, 600); })
          .catch(function () { msg.textContent = "下載失敗（同步碼正確嗎？）"; });
      };
    };
    document.body.appendChild(btn);
    // auto-upload every 60s and when leaving, if a code is set
    setInterval(function () { if (syncCode()) uploadSave().catch(function () {}); }, 60000);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden" && syncCode()) {
        fetch(SYNC_URL + "/rest/v1/saves", {
          method: "POST", keepalive: true,
          headers: Object.assign(syncHeaders(), { "Prefer": "resolution=merge-duplicates" }),
          body: JSON.stringify({ id: syncCode(), data: collectSave(), updated_at: new Date().toISOString() })
        }).catch(function () {});
      }
    });
  }
  function mountAll() { mount(); mountFlipToggle(); mountLootToggle(); mountSync(); }
  if (document.body) mountAll(); else document.addEventListener("DOMContentLoaded", mountAll);
})();
