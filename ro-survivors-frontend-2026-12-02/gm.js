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

  // --- new grants -> mailbox ---
  var received = [];
  try {
    var grants = cfg && Array.isArray(cfg.grants) ? cfg.grants : [];
    if (grants.length) {
      var chars = readJson("ro-survivors.characters.v1", []);
      var names = (Array.isArray(chars) ? chars : []).map(function (c) { return c && c.name; }).filter(Boolean);
      var applied = readJson("ro-survivors.gm-grants.v1", []);
      var mail = readJson("ro-survivors.gm-mail.v1", []);
      if (!Array.isArray(mail)) mail = [];
      grants.forEach(function (g) {
        if (!g || !g.id || applied.indexOf(g.id) !== -1) return;
        if (g.target !== "*" && names.indexOf(g.target) === -1) return;
        mail.push(g);
        applied.push(g.id);
        received.push(g.note || g.type);
      });
      if (received.length) {
        localStorage.setItem("ro-survivors.gm-mail.v1", JSON.stringify(mail));
        localStorage.setItem("ro-survivors.gm-grants.v1", JSON.stringify(applied));
      }
    }
  } catch (e) { /* never block the game */ }

  function claimMail(index) {
    var mail = readJson("ro-survivors.gm-mail.v1", []);
    var g = mail[index];
    if (!g) return;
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
    mail.splice(index, 1);
    localStorage.setItem("ro-survivors.gm-mail.v1", JSON.stringify(mail));
    location.reload();
  }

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
      text = (text ? text + "　" : "") + "📬 GM 郵件：" + received.join("、") + "（點右下角郵差領取）";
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
    var mail = readJson("ro-survivors.gm-mail.v1", []);
    if (!Array.isArray(mail) || !mail.length) return;
    var btn = document.createElement("button");
    btn.textContent = "📬 郵差 (" + mail.length + ")";
    btn.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:99999;background:#1a1a2e;color:#ffd76a;border:1px solid #ffd76a;border-radius:999px;padding:10px 16px;font-size:15px;font-family:sans-serif;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.5)";
    btn.onclick = function () {
      var old = document.getElementById("gm-mail-panel");
      if (old) { old.remove(); return; }
      var panel = document.createElement("div");
      panel.id = "gm-mail-panel";
      panel.style.cssText = "position:fixed;right:12px;bottom:64px;z-index:99999;background:#1a1a2e;color:#fff;border:1px solid #ffd76a;border-radius:12px;padding:12px;font-family:sans-serif;font-size:14px;max-width:min(86vw,340px);box-shadow:0 4px 18px rgba(0,0,0,.6)";
      var title = document.createElement("div");
      title.textContent = "📬 GM 郵件";
      title.style.cssText = "color:#ffd76a;font-weight:bold;margin-bottom:8px";
      panel.appendChild(title);
      mail.forEach(function (g, i) {
        var row = document.createElement("div");
        row.style.cssText = "display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 0;border-top:1px solid #333";
        var name = document.createElement("span");
        name.textContent = mailLabel(g);
        var claim = document.createElement("button");
        claim.textContent = "領取";
        claim.style.cssText = "background:#ffd76a;color:#1a1a2e;border:none;border-radius:8px;padding:6px 14px;font-size:14px;cursor:pointer;flex:none";
        claim.onclick = function () { claimMail(i); };
        row.appendChild(name);
        row.appendChild(claim);
        panel.appendChild(row);
      });
      document.body.appendChild(panel);
    };
    document.body.appendChild(btn);
  }
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
})();
