// GM account cloud sync
(function(){
  var SB_URL="https://ihuxeyxfyfnhwlvamuvd.supabase.co";
  var SB_KEY="sb_publishable_j4XhBisWz32sdryDmVa53g_0CFp-_eK";
  var client=null, user=null;
  function loadClient(){ if(client) return Promise.resolve(client); return import("./vendor/supabase-client.js").then(function(m){ client=m.createClient(SB_URL,SB_KEY); return client; }); }
  function collect(){ var o={}; for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i); if(k&&k.indexOf("ro-survivors.")===0) o[k]=localStorage.getItem(k);} return o; }
  function apply(o){ Object.keys(o||{}).forEach(function(k){ if(k.indexOf("ro-survivors.")===0) localStorage.setItem(k,o[k]); }); }
  function upload(){ if(!user) return; loadClient().then(function(c){ return c.from("saves").upsert({user_id:user.id,data:collect(),updated_at:new Date().toISOString()}); }).catch(function(){}); }
  function download(){ return loadClient().then(function(c){ return c.from("saves").select("data").eq("user_id",user.id).maybeSingle(); }).then(function(r){ if(r.data&&r.data.data){ apply(r.data.data); return true;} return false; }); }
  setInterval(upload,60000);
  document.addEventListener("visibilitychange",function(){ if(document.hidden) upload(); });
  function enable(){
    document.querySelectorAll("input,select,button").forEach(function(el){
      var t=(el.textContent||"")+(el.placeholder||"");
      if(el.disabled) el.disabled=false; if(el.tagName==="INPUT"){el.readOnly=false; el.removeAttribute("readonly"); el.style.pointerEvents="auto"; el.style.userSelect="text"; el.style.webkitUserSelect="text"; el.style.touchAction="manipulation";}
    });
  }
  new MutationObserver(enable).observe(document.documentElement,{childList:true,subtree:true});
  setInterval(enable,50);
  document.addEventListener("click",function(e){
    var btn=e.target.closest("button"); if(!btn) return;
    var label=(btn.textContent||"").trim();
    var isReg=/^建立帳號$/.test(label), isLogin=/^(進入|登入)$/.test(label);
    if(!isReg&&!isLogin) return;
    var inputs=[].slice.call(document.querySelectorAll("input")).filter(function(i){return i.offsetParent&&i.type!=="checkbox";});
    if(inputs.length<2) return;
    var name=(inputs[0].value||"").trim(), pw=inputs[1].value||"";
    if(!name||!pw) return;
    e.preventDefault(); e.stopPropagation();
    var email=name.toLowerCase()+"@ro-survivors.local";
    loadClient().then(function(c){
      if(isReg) return c.auth.signUp({email:email,password:pw}).then(function(r){ if(r.error) throw r.error; user=r.data.user; upload(); alert("帳號建立成功，進度已同步雲端"); location.reload(); });
      return c.auth.signInWithPassword({email:email,password:pw}).then(function(r){ if(r.error) throw r.error; user=r.data.user; return download().then(function(had){ alert(had?"登入成功，已讀取雲端進度":"登入成功，雲端尚無進度"); location.reload(); }); });
    }).catch(function(err){ alert("失敗："+(err.message||err)); });
  },true);
})();

// GM config loader + mailbox grants. Runs before the game bundle (classic
// script ahead of the module). Grants land in a GM mailbox (localStorage);
// the player claims them from the floating mail button, which writes them
// into the account stash and reloads so the game picks them up.
// Config is written by the GM panel space.
(function () {
  window.__GM = Object.assign(window.__GM||{}, { expMultiplier: 1, jobExpMultiplier: 1, dropMultiplier: 1, kafraMultiplier: 1, refineRates: null, socketRates: [100, 80, 50, 30], socketCosts: [0, 0, 0, 0], announcement: "", grants: [], cardTiers: {} });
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

  // Mirror cycle progress into the account stash (which cloud syncs),
  // merging by max cleared cycle + union of per-cycle stage clears.
  function syncCycleProgress() {
    try {
      var cleared = parseInt(localStorage.getItem("ro-survivors.gm-cycle-cleared.v1") || "0", 10) || 0;
      var clears = readJson("ro-survivors.gm-cycle-clears.v1", {}) || {};
      var keys = ["ro-survivors.account.v1"];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf("ro-survivors.account.v1") !== -1 && keys.indexOf(k) === -1) keys.push(k);
      }
      var accounts = keys.map(function (k) { return { key: k, data: readJson(k, null) }; })
        .filter(function (a) { return a.data && typeof a.data === "object"; });
      accounts.forEach(function (a) {
        var g = a.data.gmCycle;
        if (!g) return;
        cleared = Math.max(cleared, parseInt(g.cleared, 10) || 0);
        Object.keys(g.clears || {}).forEach(function (cy) {
          clears[cy] = Array.from(new Set([].concat(clears[cy] || [], g.clears[cy] || [])));
        });
      });
      localStorage.setItem("ro-survivors.gm-cycle-cleared.v1", String(cleared));
      localStorage.setItem("ro-survivors.gm-cycle-clears.v1", JSON.stringify(clears));
      accounts.forEach(function (a) {
        a.data.gmCycle = { cleared: cleared, clears: clears };
        localStorage.setItem(a.key, JSON.stringify(a.data));
      });
    } catch (e) {}
  }
  syncCycleProgress();
  setInterval(syncCycleProgress, 10000);
  document.addEventListener("visibilitychange", function () { if (document.hidden) syncCycleProgress(); });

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
  function mountAll() { mountSmithSocket(); mount(); mountFlipToggle(); mountLootToggle(); mountCycleToggle(); mountJewelerCraft10(); }
  if (document.body) mountAll(); else document.addEventListener("DOMContentLoaded", mountAll);
})();


// Automatic main-town presence via Supabase Realtime
(function () {
  var ROOM = "ro-main-town-v1";
  var PREFIX = "main-";
  var selfId = PREFIX + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  var client = null, channel = null, activeLobby = null, subscribed = false;
  var moveTimer = null, trackTimer = null, reconcileTimer = null, pollTimer = null;
  var lastSent = "", starting = false, closed = false;

  function cleanName(value) {
    if (typeof value !== "string") return "";
    return value.replace(/[\\u0000-\\u001f\\u007f<>]/g, "").trim().slice(0, 24);
  }
  function cleanLook(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    var job = typeof value.job === "string" && /^[a-z0-9_]{2,32}$/.test(value.job) ? value.job : "";
    var gender = value.gender === "m" || value.gender === "f" ? value.gender : "";
    if (!job || !gender) return null;
    var look = { job: job, gender: gender };
    [["hair",83,1],["hairColor",31,0],["cloth",255,0]].forEach(function (spec) {
      var n = value[spec[0]];
      if (n === undefined) n = spec[2];
      if (Number.isInteger(n) && n >= 0 && n <= spec[1]) look[spec[0]] = n;
    });
    if (typeof value.promotion === "string" && /^[a-z0-9_]{2,32}$/.test(value.promotion)) look.promotion = value.promotion;
    if (value.peco === true) look.peco = true;
    if (value.advancedOutfit === true) look.advancedOutfit = true;
    if (typeof value.pet === "string" && value.pet.length <= 64) look.pet = value.pet;
    look.equip = {};
    if (value.equip && typeof value.equip === "object") {
      ["headTop","headMid","headLow","weapon","shield","offhand","cart"].forEach(function (key) {
        var n = value.equip[key];
        if (Number.isSafeInteger(n) && n >= 0 && n < 10000000) look.equip[key] = n;
      });
      if (value.equip.falcon === true) look.equip.falcon = true;
    }
    return look;
  }
  function snapshot(lobby) {
    if (!lobby || !lobby.player || !lobby.look) return null;
    var name = cleanName(lobby.nameLabel && lobby.nameLabel.textContent);
    var look = cleanLook(lobby.look);
    var x = lobby.player.x, y = lobby.player.y;
    if (!name || !look || !Number.isFinite(x) || !Number.isFinite(y)) return null;
    var f = 0;
    var p = lobby.player;
    if (Number.isFinite(p.facingX) && Number.isFinite(p.facingY)) {
      var angle = Math.atan2(p.facingY, p.facingX);
      f = (Math.round(((angle + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) + 2) % 8;
    }
    if (p.sitting) f |= 256;
    return { id: selfId, name: name, x: Math.round(x), y: Math.round(y), f: f, look: look };
  }
  function removePeer(lobby, id) {
    if (!lobby || !lobby.others || !String(id).startsWith(PREFIX)) return;
    var avatar = lobby.others.get(id);
    if (avatar) avatar.destroy();
    lobby.others.delete(id);
  }
  function applyPeer(value) {
    var lobby = activeLobby;
    if (!lobby || !value || typeof value.id !== "string" || !value.id.startsWith(PREFIX) || value.id === selfId) return;
    var name = cleanName(value.name), look = cleanLook(value.look);
    var x = Number(value.x), y = Number(value.y), f = Number(value.f);
    if (!name || !look || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isInteger(f) || f < 0 || f > 511) return;
    var peer = { id: value.id, name: name, x: x, y: y, f: f, look: look };
    var avatar = lobby.others && lobby.others.get(peer.id);
    if (!avatar) {
      try { lobby.addOther(peer); } catch (error) { console.warn("[main-town-sync] add player failed", error); return; }
      avatar = lobby.others && lobby.others.get(peer.id);
    }
    if (!avatar) return;
    if (JSON.stringify(avatar.look) !== JSON.stringify(look)) {
      try { avatar.setLook(look); } catch (error) {}
    }
    if (typeof avatar.push === "function") avatar.push(x, y, f);
  }
  function reconcilePresence() {
    if (!channel || !subscribed || !activeLobby) return;
    var state = channel.presenceState(), active = new Set();
    Object.keys(state || {}).forEach(function (key) {
      if (key === selfId || !Array.isArray(state[key])) return;
      var entries = state[key];
      var source = entries[entries.length - 1];
      if (!source || !String(source.id || key).startsWith(PREFIX)) return;
      var value = Object.assign({}, source, { id: source.id || key });
      active.add(value.id);
      applyPeer(value);
    });
    if (activeLobby.others) {
      Array.from(activeLobby.others.keys()).forEach(function (id) {
        if (String(id).startsWith(PREFIX) && !active.has(id)) removePeer(activeLobby, id);
      });
    }
  }
  function publish() {
    if (!channel || !subscribed || !activeLobby) return;
    var value = snapshot(activeLobby);
    if (!value) return;
    var signature = [value.x,value.y,value.f,JSON.stringify(value.look)].join("|");
    if (signature === lastSent) return;
    lastSent = signature;
    channel.send({ type: "broadcast", event: "position", payload: value }).catch(function () {});
  }
  function stop() {
    var oldClient = client;
    closed = true; subscribed = false; activeLobby = null;
    clearInterval(moveTimer); clearInterval(trackTimer); clearInterval(reconcileTimer);
    moveTimer = trackTimer = reconcileTimer = null;
    if (channel && oldClient) oldClient.removeChannel(channel).catch(function () {}).finally(function () {
      try { oldClient.realtime.disconnect(); } catch (error) {}
    });
    channel = null; client = null; lastSent = "";
  }
  async function start(lobby) {
    if (starting || (activeLobby === lobby && channel)) return;
    starting = true;
    try {
      var response = await fetch("./standalone-town-config.json", { cache: "no-store" });
      if (!response.ok) throw new Error("town config unavailable");
      var config = await response.json();
      var sdk = await import("./vendor/supabase-client.js");
      if (closed || !document.body.classList.contains("in-lobby") || document.body.classList.contains("in-south-gate-town")) return;
      activeLobby = lobby;
      client = sdk.createClient(config.supabaseUrl, config.publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { heartbeatIntervalMs: 20000 }
      });
      channel = client.channel(ROOM, {
        config: { broadcast: { ack: true, self: false }, presence: { key: selfId } }
      });
      channel.on("presence", { event: "sync" }, reconcilePresence);
      channel.on("broadcast", { event: "position" }, function (event) { applyPeer(event.payload); });
      channel.subscribe(async function (status) {
        if (status === "SUBSCRIBED") {
          subscribed = true;
          var current = snapshot(activeLobby);
          if (current) await channel.track(current);
          reconcilePresence();
          publish();
          if (!moveTimer) moveTimer = setInterval(publish, 120);
          if (!trackTimer) trackTimer = setInterval(function () {
            var value = snapshot(activeLobby);
            if (channel && subscribed && value) channel.track(value).catch(function () {});
          }, 10000);
          if (!reconcileTimer) reconcileTimer = setInterval(reconcilePresence, 3000);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          subscribed = false;
        }
      });
    } catch (error) {
      console.warn("[main-town-sync]", error && error.message || error);
      if (client && channel) client.removeChannel(channel).catch(function () {});
      channel = null; client = null; activeLobby = null;
    } finally { starting = false; }
  }
  function currentMainLobby() {
    var lobby = window.__GM && window.__GM.lobby;
    if (!lobby || !lobby.player || !lobby.world3d) return null;
    if (!document.body.classList.contains("in-lobby") || document.body.classList.contains("in-south-gate-town")) return null;
    return lobby;
  }
  pollTimer = setInterval(function () {
    var lobby = currentMainLobby();
    if (lobby && lobby !== activeLobby) {
      stop();
      closed = false;
      void start(lobby);
    } else if (!lobby && activeLobby) {
      stop();
    }
  }, 700);
  window.addEventListener("pagehide", function () { stop(); clearInterval(pollTimer); });
})();

