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
  function mountAll() { mount(); mountFlipToggle(); mountLootToggle(); }
  if (document.body) mountAll(); else document.addEventListener("DOMContentLoaded", mountAll);
})();
