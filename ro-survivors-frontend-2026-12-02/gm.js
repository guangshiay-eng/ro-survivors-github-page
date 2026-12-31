// Main town presence sync (Supabase Realtime presence)
(function(){
  var myId = "p" + Math.random().toString(36).slice(2,10);
  function myName(){
    var el = document.querySelector(".lobby-name.self, #lobby-name");
    if (el && el.textContent.trim()) return el.textContent.trim().slice(0,24);
    try { var a = JSON.parse(localStorage.getItem("ro-survivors.account.v1")||"{}"); if (a.name) return a.name; if (a.character && a.character.name) return a.character.name; } catch(e){}
    return "玩家";
  }
  function myLook(){
    try { var a = JSON.parse(localStorage.getItem("ro-survivors.account.v1")||"{}"); var c = a.character || a; if (c.look) return c.look; } catch(e){}
    return { job:"novice", gender:"m", hair:1, hairColor:0, cloth:0, equip:{} };
  }
  import("./vendor/supabase-client.js").then(function(mod){
    var client = mod.createClient("https://ihuxeyxfyfnhwlvamuvd.supabase.co", "sb_publishable_j4XhBisWz32sdryDmVa53g_0CFp-_eK", { auth:{persistSession:false, autoRefreshToken:false, detectSessionInUrl:false}, realtime:{ heartbeatIntervalMs:20000 } });
    var ch = client.channel("ro-main-town-gm-v1", { config:{ presence:{ key:myId } } });
    function sync(){
      var lobby = window.__GM && window.__GM.lobby; if (!lobby) return;
      var state = ch.presenceState(); var seen = {};
      Object.keys(state).forEach(function(id){
        if (id === myId) return;
        var d = state[id] && state[id][0]; if (!d || typeof d.x !== "number") return;
        seen[id] = 1;
        var av = lobby.others.get(id);
        if (!av) lobby.addOther({ id:id, name:d.name||"玩家", x:d.x, y:d.y, f:0, look:d.look||myLook() });
        else if (av.push) av.push(d.x, d.y, 0);
      });
      Array.from(lobby.others.keys()).forEach(function(id){
        if (String(id).startsWith("p") && !seen[id] && id !== myId) { var av=lobby.others.get(id); if(av&&av.destroy)av.destroy(); lobby.others.delete(id); }
      });
    }
    ch.on("broadcast",{event:"pos"},function(m){ var d=m.payload; if(!d||d.id===myId) return; var lobby=window.__GM&&window.__GM.lobby; if(!lobby) return; var av=lobby.others.get(d.id); if(!av) lobby.addOther({id:d.id,name:d.name||"玩家",x:d.x,y:d.y,f:0,look:d.look||myLook()}); else if(av.push) av.push(d.x,d.y,0); }); ch.on("presence", { event:"sync" }, sync);
    ch.subscribe(function(status){ (window.__GM=window.__GM||{}).presenceStatus=status; console.log("GM presence",status);
      if (status !== "SUBSCRIBED") return;
      setInterval(function(){
        var lobby = window.__GM && window.__GM.lobby;
        if (!lobby || !lobby.player) return;
        ch.track({ name:myName(), x:lobby.player.x, y:lobby.player.y, look:myLook() }); ch.send({type:"broadcast",event:"pos",payload:{id:myId,name:myName(),x:lobby.player.x,y:lobby.player.y,look:myLook()}});
        sync();
      }, 700);
    });
  }).catch(function(){});
})();

// GM config loader + mailbox grants. Runs before the game bundle (classic
// script ahead of the module). Grants land in a GM mailbox (localStorage);
// the player claims them from the floating mail button, which writes them
// into the account stash and reloads so the game picks them up.
// Config is written by the GM panel space.
(function () {
  window.__GM = Object.assign(window.__GM||{}, { expMultiplier: 1, jobExpMultiplier: 1, dropMultiplier: 1, kafraMultiplier: 1, magnetMultiplier: 1, meatMultiplier: 1, refineRates: null, socketRates: [100, 80, 50, 30], socketCosts: [0, 0, 0, 0], announcement: "", grants: [], cardTiers: {}, cardOverrides: {}, specialOverrides: {}, mailGrants: [] });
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

  function applyGrant(g, stash) {
    if (!g) return false;
    var account = stash || readJson("ro-survivors.account.v1", {}) || {};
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
          affixes: Array.isArray(g.affixes) ? g.affixes : [], jewels: [],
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
        window.__GM.cardTiers = tiers;
        // Mid-session claim: rescale the live registry now (idempotent),
        // so card face text and applied stats match the 改階 without reload.
        try { if (window.__GM.applyCardTier) window.__GM.applyCardTier(g.itemId, tiers[g.itemId]); } catch (e) {}
      }
    } else if (g.type === "material" && Number.isSafeInteger(g.itemId)) {
      account.materials[g.itemId] = (account.materials[g.itemId] || 0) + qty;
    } else if (g.type === "gacha") {
      var ballId = [25761, 25764, 25759, 12355, 22685, 7036].indexOf(g.itemId) !== -1 ? g.itemId : 25761;
      account.materials[ballId] = (account.materials[ballId] || 0) + qty;
    } else if (g.type === "pet" && typeof g.petId === "string" && g.petId) {
      // Pets live in their own storage (ro-survivors.pets.v1, namespaced
      // per logged-in account), not in the account stash.
      var petKeys = ["ro-survivors.pets.v1"];
      for (var ki = 0; ki < localStorage.length; ki++) {
        var kk = localStorage.key(ki);
        if (kk && kk.indexOf("ro-survivors.pets.v1") !== -1 && petKeys.indexOf(kk) === -1) petKeys.push(kk);
      }
      petKeys.forEach(function (key) {
        var store = readJson(key, {}) || {};
        store.pets = store.pets || {};
        if (!store.pets[g.petId]) store.pets[g.petId] = { intimacy: 0, at: Date.now() };
        localStorage.setItem(key, JSON.stringify(store));
      });
    } else if (g.type === "kafra") {
      account.kafra = (account.kafra || 0) + qty;
    } else if (g.type === "dust") {
      account.dust = (account.dust || 0) + qty;
    } else if (g.type === "tower") {
      // Endless Tower points live per character: character.endless.earned
      // (balance = earned - spent). Scan plain + namespaced character keys.
      var charKeys = ["ro-survivors.characters.v1"];
      for (var ci = 0; ci < localStorage.length; ci++) {
        var ck = localStorage.key(ci);
        if (ck && ck.indexOf("ro-survivors.characters.v1") !== -1 && charKeys.indexOf(ck) === -1) charKeys.push(ck);
      }
      charKeys.forEach(function (key) {
        var chars = readJson(key, []);
        if (!Array.isArray(chars)) return;
        var changed = false;
        chars.forEach(function (c) {
          if (!c || (g.target !== "*" && c.name !== g.target)) return;
          c.endless = c.endless || {};
          c.endless.earned = (c.endless.earned || 0) + qty;
          changed = true;
        });
        if (changed) localStorage.setItem(key, JSON.stringify(chars));
      });
    }
    if (!stash) localStorage.setItem("ro-survivors.account.v1", JSON.stringify(account));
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
        if (g.type === "pet" && typeof g.petId === "string" && g.petId) applyGrant(g);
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
    var typeNames = { gear: "裝備", card: "卡片", material: "材料", gacha: "扭蛋", pet: "寵物蛋", kafra: "Kafra 幣", dust: "Dust", tower: "塔點數" };
    var label = g.note || typeNames[g.type] || g.type;
    if (g.type === "card" && g.cardTier) label += "・改" + g.cardTier;
    if (g.type === "gear") {
      if (g.refine) label += " +" + g.refine;
      if (g.slots) label += "（卡槽 " + g.slots + "）";
    }
    if (g.qty && g.qty > 1) label += " ×" + g.qty;
    return label;
  }

  // --- GM mail grants: claim at the postman mailbox, not auto-delivered ---
  // cfg.mailGrants: [{id,target,subject,body,sentAt,attachments:[grant...]}]
  // Claimed mail ids are recorded in ro-survivors.gm-grants.v1 (shared ledger
  // with direct grants), so each letter can be claimed exactly once.
  // Character names: since 2.5.0 progress lives in IndexedDB
  // (ro-survivors.progress.v1 / progress store, slot-prefixed keys) and the
  // plain localStorage characters key is removed after migration, so scan
  // every localStorage key plus IndexedDB records ending in characters.v1.
  function collectNames(done) {
    var names = [];
    function add(list) {
      (Array.isArray(list) ? list : []).forEach(function (c) {
        if (c && c.name && names.indexOf(c.name) === -1) names.push(c.name);
      });
    }
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.slice(-"ro-survivors.characters.v1".length) === "ro-survivors.characters.v1") add(readJson(k, []));
      }
    } catch (e) { /* fall through to IndexedDB */ }
    if (!window.indexedDB) { done(names); return; }
    try {
      var req = indexedDB.open("ro-survivors.progress.v1", 1);
      req.onerror = function () { done(names); };
      req.onsuccess = function () {
        try {
          var tx = req.result.transaction("progress", "readonly");
          var store = tx.objectStore("progress");
          var keysReq = store.getAllKeys(), valsReq = store.getAll();
          tx.oncomplete = function () {
            (keysReq.result || []).forEach(function (k, i) {
              if (typeof k === "string" && k.slice(-"ro-survivors.characters.v1".length) === "ro-survivors.characters.v1") {
                try { add(JSON.parse(valsReq.result[i] || "[]")); } catch (e) { /* skip bad record */ }
              }
            });
            req.result.close();
            done(names);
          };
          tx.onerror = function () { done(names); };
        } catch (e) { done(names); }
      };
    } catch (e) { done(names); }
  }
  function mountGmMail() {
    var all = cfg && Array.isArray(cfg.mailGrants) ? cfg.mailGrants : [];
    if (!all.length) return;
    var panel0 = document.getElementById("mailbox");
    if (!panel0) return;
    var mounted = false, checking = false;
    function tryMount() {
      if (mounted || checking) return;
      checking = true;
      collectNames(function (names) {
        checking = false;
        var mails = all.filter(function (m) {
          return m && m.id && Array.isArray(m.attachments) &&
            (m.target === "*" || names.indexOf(m.target) !== -1);
        });
        if (!mails.length || mounted) return;
        mounted = true;
        mountGmMailRows(mails);
      });
    }
    tryMount();
    // Character may be created / save slot selected after load: re-check
    // whenever the mailbox panel is opened.
    new MutationObserver(function () {
      if (!panel0.classList.contains("hidden")) tryMount();
    }).observe(panel0, { attributes: true, attributeFilter: ["class"] });
  }
  function mountGmMailRows(mails) {
    var panel = document.getElementById("mailbox");
    if (!panel) return; // DOM changed upstream: stay silent, never block the game
    var list = panel.querySelector("#mb-list");
    var detail = panel.querySelector("#mb-read");
    var claimBtn = panel.querySelector("#mb-claim");
    var deleteBtn = panel.querySelector("#mb-delete");
    var note = panel.querySelector("#mb-note");
    if (!list || !detail || !claimBtn) return;
    var selectedId = null;
    var origClaimLabel = claimBtn.textContent;
    var lastUnclaimed = -1;

    function claimedIds() {
      var v = readJson("ro-survivors.gm-grants.v1", []);
      return Array.isArray(v) ? v : [];
    }
    function isClaimed(m) { return claimedIds().indexOf(m.id) !== -1; }
    function el(tag, cls, text) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== undefined) n.textContent = text;
      return n;
    }
    function dateText(m) {
      var d = m.sentAt ? new Date(m.sentAt) : null;
      return d && !isNaN(d) ? d.toLocaleString("zh-TW") : "";
    }
    function updateAlert() {
      var n = mails.filter(function (m) { return !isClaimed(m); }).length;
      try {
        var lobby = window.__GM && window.__GM.lobby;
        if (!lobby || !lobby.setNpcAlert) return;
        if (n > 0) {
          // Public-letter refresh also drives this alert and may clear it;
          // re-assert ours unless the badge is already showing.
          var npc = (lobby.npcs || []).find(function (x) { return x.id === "postman"; });
          var showing = npc && npc.label && npc.label.querySelector(".npc-alert");
          if (!showing) lobby.setNpcAlert("postman", true);
        } else if (lastUnclaimed > 0) {
          var publicUnread = Array.prototype.some.call(list.children, function (r) {
            return !r.dataset.gmMail && r.querySelector(".mb-tag");
          });
          if (!publicUnread) lobby.setNpcAlert("postman", false);
        }
      } catch (e) { /* alert is best-effort */ }
      lastUnclaimed = n;
    }
    function showMail(mail, row) {
      selectedId = mail.id;
      Array.prototype.forEach.call(list.children, function (other) {
        other.classList.toggle("sel", other === row);
        other.setAttribute("aria-pressed", String(other === row));
      });
      var body = el("div", "mb-body", mail.body || "");
      body.style.whiteSpace = "pre-wrap";
      var attach = el("div", "mb-attach");
      attach.appendChild(el("div", "mb-attach-head", "附件"));
      var ul = el("ul");
      ul.style.margin = "4px 0 0 18px";
      mail.attachments.forEach(function (a) { ul.appendChild(el("li", "", mailLabel(a || {}))); });
      attach.appendChild(ul);
      var wrap = el("div");
      wrap.dataset.gmMailDetail = mail.id;
      wrap.append(el("div", "mb-title", mail.subject || "GM 信件"),
        el("div", "mb-meta", "GM 寄信" + (dateText(mail) ? " · " + dateText(mail) : "")),
        body, attach);
      detail.replaceChildren(wrap);
      detail.scrollTop = 0;
      if (deleteBtn) deleteBtn.hidden = true;
      if (note) note.textContent = "";
      var done = isClaimed(mail);
      claimBtn.hidden = false;
      claimBtn.disabled = done;
      claimBtn.textContent = done ? "已領取" : "領取附件";
      claimBtn.onclick = function () { claimMail(mail); };
    }
    function claimMail(mail) {
      var applied = claimedIds();
      if (applied.indexOf(mail.id) !== -1) { showMail(mail, rowFor(mail)); return; }
      // Write through the game's own account stash when available so an
      // in-memory save cannot clobber the claimed items.
      var stash = null;
      try { if (window.__GM.loadAccount) stash = window.__GM.loadAccount(); } catch (e) { stash = null; }
      mail.attachments.forEach(function (a, i) {
        if (!a || typeof a !== "object") return;
        var g = Object.assign({}, a, {
          id: a.id || (mail.id + "-" + i),
          target: a.target || mail.target
        });
        applyGrant(g, stash || undefined);
      });
      try { if (stash && window.__GM.saveAccount) window.__GM.saveAccount(stash); } catch (e) { /* storage already written by fallback */ }
      applied.push(mail.id);
      localStorage.setItem("ro-survivors.gm-grants.v1", JSON.stringify(applied));
      showMail(mail, rowFor(mail));
      if (note) note.textContent = "已領取，附件已入帳；若背包沒看到請重新整理頁面。";
      inject();
    }
    function rowFor(mail) {
      return list.querySelector('[data-gm-mail="' + CSS.escape(String(mail.id)) + '"]');
    }
    function makeRow(mail) {
      var row = el("button", "chr-ach mb-row");
      row.type = "button";
      row.dataset.gmMail = mail.id;
      var info = el("span", "chr-info");
      info.append(el("b", "", mail.subject || "GM 信件"), el("small", "", dateText(mail)));
      row.append(el("span", "pk-icon mb-icon", "🎁"), info);
      row.addEventListener("click", function () { showMail(mail, row); });
      return row;
    }
    function syncRow(mail, row) {
      var done = isClaimed(mail);
      if (row.classList.contains("done") !== done) row.classList.toggle("done", done);
      var tag = row.querySelector(".mb-tag");
      if (!done && !tag) row.appendChild(el("span", "mb-tag", "未領取"));
      if (done && tag) tag.remove();
    }
    function inject() {
      // Re-insert rows after the public-letter refresh re-renders #mb-list;
      // idempotent so our own mutations do not loop.
      var frag = null;
      mails.forEach(function (mail) {
        var row = rowFor(mail);
        if (!row) {
          row = makeRow(mail);
          if (!frag) frag = document.createDocumentFragment();
          frag.appendChild(row);
        }
        syncRow(mail, row);
      });
      if (frag) list.insertBefore(frag, list.firstChild);
      // Public letter selected (detail overwritten): withdraw our claim button.
      if (selectedId && !detail.querySelector("[data-gm-mail-detail]")) {
        selectedId = null;
        if (!claimBtn.hidden) claimBtn.hidden = true;
        claimBtn.onclick = null;
        claimBtn.disabled = false;
        claimBtn.textContent = origClaimLabel;
      }
      updateAlert();
    }
    inject();
    new MutationObserver(inject).observe(panel, {
      childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"]
    });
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
    var labels = ["普通以上", "優良以上", "稀有以上", "史詩以上", "傳說以上", "只撿聖物"];
    var minQ = Math.min(5, Math.max(0, parseInt(localStorage.getItem("ro-survivors.gm-loot-min-quality.v1") || (localStorage.getItem("ro-survivors.gm-only-legendary.v1") === "1" ? "4" : "0"), 10) || 0));
    window.__GM.lootMinQuality = minQ;
    window.__GM.onlyLegendary = minQ >= 4;
    function inject() {
      var list = document.getElementById("battle-auto-list");
      if (!list || list.querySelector("#gm-only-legendary-btn")) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.id = "gm-only-legendary-btn";
      btn.className = "battle-control";
      btn.title = "撿取品質：地面只出現所選品質以上的裝備，結算也只收該品質以上，卡片照常取得";
      btn.innerHTML = "<span class=\"battle-control-icon\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M6 3h12l4 6-10 12L2 9z\"/><path d=\"M2 9h20\"/><path d=\"m9 3 3 6 3-6\"/></svg></span>" +
        "<span class=\"battle-control-label\"></span>" +
        "<span class=\"battle-control-check\" aria-hidden=\"true\"></span>";
      function refresh() {
        btn.querySelector(".battle-control-label").textContent = "撿取：" + labels[minQ];
        btn.querySelector(".battle-control-check").textContent = labels[minQ];
        btn.classList.toggle("active", minQ > 0);
        btn.setAttribute("aria-label", "撿取品質：" + labels[minQ] + "，點按切換");
      }
      refresh();
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        minQ = minQ >= 5 ? 0 : minQ + 1;
        window.__GM.lootMinQuality = minQ;
        window.__GM.onlyLegendary = minQ >= 4;
        localStorage.setItem("ro-survivors.gm-loot-min-quality.v1", String(minQ));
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

  window.__GM.cycle = 1; // cycle system removed 2026-12-19: original progression only

  function mountJewelerCraft10() {
    function inject() {
      var go = document.getElementById("jw-go");
      if (!go || document.getElementById("gm-jw-craft10")) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.id = "gm-jw-craft10";
      btn.className = go.className;
      btn.textContent = "製作10次";
      btn.style.marginRight = "8px";
      btn.addEventListener("click", function () {
        var n = 0, started = Date.now(), disabledSince = 0;
        btn.disabled = true;
        btn.textContent = "製作中 0/10";
        var timer = setInterval(function () {
          var g = document.getElementById("jw-go");
          // The game disables jw-go while a craft is in flight and
          // re-renders after; wait for it instead of stopping.
          if (!g || n >= 10 || Date.now() - started > 60000) {
            clearInterval(timer); btn.disabled = false; btn.textContent = "製作10次"; return;
          }
          if (g.disabled) {
            if (!disabledSince) disabledSince = Date.now();
            if (n > 0 && Date.now() - disabledSince > 5000) {
              clearInterval(timer); btn.disabled = false; btn.textContent = "製作10次";
            }
            return;
          }
          disabledSince = 0;
          g.click();
          n++;
          btn.textContent = "製作中 " + n + "/10";
        }, 300);
      });
      go.parentNode.insertBefore(btn, go);
    }
    inject();
    new MutationObserver(inject).observe(document.body, { childList: true, subtree: true });
  }

  function mountSmithSocket() {
    function selectedGear() {
      var sel = document.querySelector("#smith-list .cand.sel");
      if (!sel) return null;
      var uid = sel.dataset.uid;
      if (window.__GM.loadAccount) {
        var acc = window.__GM.loadAccount();
        var found = (acc.inventory || []).find(function (x) { return x.uid === uid; });
        if (found) return { account: acc, item: found };
      }
      var data = readJson("ro-survivors.account.v1", null);
      if (data) {
        var it = (data.inventory || []).find(function (x) { return x.uid === uid; });
        if (it) return { key: "ro-survivors.account.v1", data: data, item: it };
      }
      return null;
    }
    function saveGear(found) {
      if (found.account && window.__GM.saveAccount) window.__GM.saveAccount(found.account);
      else if (found.key) saveGear(found);
    }
    function refreshBtn(btn) {
      var found = selectedGear(), label, dis;
      if (!found) { label = "打洞"; dis = true; }
      else {
        var n = Math.max((found.item.cards || []).length, found.item.gmSlots || 0);
        if (n >= 4) { label = "已四洞"; dis = true; }
        else {
          var rate = (window.__GM.socketRates || [100, 80, 50, 30])[n];
          var cost = (window.__GM.socketCosts || [0,0,0,0])[n] || 0;
          label = "打洞 " + n + "→" + (n + 1) + "（" + rate + "%" + (cost ? "・" + cost + " Kafra" : "") + "）"; dis = false;
        }
      }
      if (btn.textContent !== label) btn.textContent = label;
      if (btn.disabled !== dis) btn.disabled = dis;
    }
    function inject() {
      var go = document.getElementById("smith-go");
      if (!go) return;
      var btn = document.getElementById("gm-smith-socket");
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.id = "gm-smith-socket";
        btn.className = go.className;
        btn.style.marginRight = "8px";
        btn.addEventListener("click", function () {
          var found = selectedGear();
          if (!found) return;
          var n = Math.max((found.item.cards || []).length, found.item.gmSlots || 0);
          if (n >= 4) return;
          var rate = (window.__GM.socketRates || [100, 80, 50, 30])[n];
          var cost = (window.__GM.socketCosts || [0,0,0,0])[n] || 0;
          var account = found.account || readJson("ro-survivors.account.v1", {}) || {};
          if (cost > 0 && (account.kafra || 0) < cost) { btn.textContent = "Kafra 幣不足（需 " + cost + "）"; setTimeout(function(){ refreshBtn(btn); }, 1500); return; }
          if (cost > 0) account.kafra -= cost;
          if (Math.random() * 100 < rate) {
            found.item.cards = found.item.cards || [];
            while (found.item.cards.length <= n) found.item.cards.push(null); found.item.gmSlots = n + 1;
            saveGear(found);
            btn.textContent = "打洞成功！現在 " + (n + 1) + " 洞";
          } else {
            if (cost > 0) saveGear(found); btn.textContent = "打洞失敗（裝備完好）";
          }
          var sel = document.querySelector("#smith-list .cand.sel");
          setTimeout(function () { if (sel) sel.click(); refreshBtn(btn); }, 1200);
        });
        go.parentNode.insertBefore(btn, go);
      }
      refreshBtn(btn);
    }
    inject();
    new MutationObserver(inject).observe(document.body, { childList: true, subtree: true });
  }
  function mountAll() { mountSmithSocket(); mount(); mountGmMail(); mountFlipToggle(); mountLootToggle(); mountJewelerCraft10(); }
  if (document.body) mountAll(); else document.addEventListener("DOMContentLoaded", mountAll);
})();
