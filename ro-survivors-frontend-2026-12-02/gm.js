// GM config loader: fetches gm-config.json (written by the GM panel) and
// exposes it as window.__GM for the patched game bundle.
window.__GM = { expMultiplier: 1, jobExpMultiplier: 1, dropMultiplier: 1, kafraMultiplier: 1, refineRates: null, announcement: "" };
fetch("./gm-config.json", { cache: "no-store" })
  .then(r => (r.ok ? r.json() : null))
  .then(cfg => {
    if (!cfg) return;
    Object.assign(window.__GM, cfg);
    if (cfg.announcement) {
      const bar = document.createElement("div");
      bar.textContent = cfg.announcement;
      bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:99999;background:#1a1a2e;color:#ffd76a;text-align:center;padding:8px 12px;font-size:14px;font-family:sans-serif";
      const close = document.createElement("button");
      close.textContent = "✕";
      close.style.cssText = "margin-left:12px;background:none;border:none;color:#ffd76a;cursor:pointer;font-size:14px";
      close.onclick = () => bar.remove();
      bar.appendChild(close);
      document.body.appendChild(bar);
    }
  })
  .catch(() => {});
