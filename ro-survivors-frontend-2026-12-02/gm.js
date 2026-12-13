// GM config loader + item grants. Runs before the game bundle (classic
// script ahead of the module), so grants land in localStorage before the
// game reads its save. Config is written by the GM panel space.
(function () {
  window.__GM = { expMultiplier: 1, jobExpMultiplier: 1, dropMultiplier: 1, kafraMultiplier: 1, refineRates: null, announcement: "", grants: [] };
  var cfg = null;
  try {
    var xhr = new XMLHttpRequest();
    xhr.open("GET", "./gm-config.json?t=" + Date.now(), false);
    xhr.send();
    if (xhr.status === 200) cfg = JSON.parse(xhr.responseText);
  } catch (e) { /* offline / not deployed yet: defaults */ }
  if (!cfg) return;
  Object.assign(window.__GM, cfg);
  try { window.__GM.cardTiers = JSON.parse(localStorage.getItem("ro-survivors.gm-card-tiers.v1") || "{}") || {}; } catch (e) { window.__GM.cardTiers = {}; }

  // --- item grants ---
  try {
    var grants = Array.isArray(cfg.grants) ? cfg.grants : [];
    if (grants.length) {
      var chars = [];
      try { chars = JSON.parse(localStorage.getItem("ro-survivors.characters.v1") || "[]"); } catch (e) {}
      var names = chars.map(function (c) { return c && c.name; }).filter(Boolean);
      var applied = [];
      try { applied = JSON.parse(localStorage.getItem("ro-survivors.gm-grants.v1") || "[]"); } catch (e) {}
      var account = {};
      try { account = JSON.parse(localStorage.getItem("ro-survivors.account.v1") || "{}") || {}; } catch (e) {}
      account.inventory = Array.isArray(account.inventory) ? account.inventory : [];
      account.cards = account.cards || {};
      account.materials = account.materials || {};
      var changed = false, received = [];
      grants.forEach(function (g) {
        if (!g || !g.id || applied.indexOf(g.id) !== -1) return;
        if (g.target !== "*" && names.indexOf(g.target) === -1) return;
        var qty = Math.max(1, Math.floor(g.qty || 1));
        if (g.type === "gear" && Number.isSafeInteger(g.itemId)) {
          for (var i = 0; i < qty; i++) {
            account.inventory.push({
              uid: "gm-" + g.id + "-" + i + "-" + Math.random().toString(36).slice(2, 8),
              itemId: g.itemId, cards: Array.from({length: Math.min(4, Math.max(0, Math.floor(g.slots || 0)))}, function () { return null; }), affixes: [], jewels: [],
              refine: Math.min(10, Math.max(0, Math.floor(g.refine || 0)))
            });
          }
        } else if (g.type === "card" && Number.isSafeInteger(g.itemId)) {
          account.cards[g.itemId] = (account.cards[g.itemId] || 0) + qty;
          var tier = Math.min(5, Math.max(0, Math.floor(g.cardTier || 0)));
          if (tier > 0) {
            var tiers = {};
            try { tiers = JSON.parse(localStorage.getItem("ro-survivors.gm-card-tiers.v1") || "{}") || {}; } catch (e) {}
            tiers[g.itemId] = Math.max(tiers[g.itemId] || 0, tier);
            localStorage.setItem("ro-survivors.gm-card-tiers.v1", JSON.stringify(tiers));
          }
        } else if (g.type === "material" && Number.isSafeInteger(g.itemId)) {
          account.materials[g.itemId] = (account.materials[g.itemId] || 0) + qty;
        } else if (g.type === "kafra") {
          account.kafra = (account.kafra || 0) + qty;
        } else if (g.type === "dust") {
          account.dust = (account.dust || 0) + qty;
        } else return;
        applied.push(g.id);
        changed = true;
        received.push(g.note || g.type);
      });
      if (changed) {
        localStorage.setItem("ro-survivors.account.v1", JSON.stringify(account));
        localStorage.setItem("ro-survivors.gm-grants.v1", JSON.stringify(applied));
        window.__GM.received = received;
        try { window.__GM.cardTiers = JSON.parse(localStorage.getItem("ro-survivors.gm-card-tiers.v1") || "{}") || {}; } catch (e) {}
      }
    }
  } catch (e) { /* never block the game */ }

  // --- announcement / received banner ---
  var text = cfg.announcement || "";
  if (window.__GM.received && window.__GM.received.length) {
    text = (text ? text + "　" : "") + "🎁 GM 發放：" + window.__GM.received.join("、") + "（已進倉庫）";
  }
  if (text) {
    var show = function () {
      var bar = document.createElement("div");
      bar.textContent = text;
      bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:99999;background:#1a1a2e;color:#ffd76a;text-align:center;padding:8px 12px;font-size:14px;font-family:sans-serif";
      var close = document.createElement("button");
      close.textContent = "✕";
      close.style.cssText = "margin-left:12px;background:none;border:none;color:#ffd76a;cursor:pointer;font-size:14px";
      close.onclick = function () { bar.remove(); };
      bar.appendChild(close);
      document.body.appendChild(bar);
    };
    if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);
  }
})();
