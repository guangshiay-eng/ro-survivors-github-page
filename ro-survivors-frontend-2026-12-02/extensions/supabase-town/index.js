// Automatic shared Prontera plaza transport. Implements the documented
// usePlaza(Network) contract without invite codes or a manually-created host.
const ROOM = "ro-prontera-auto-v1";
const PREFIX = "auto-";
const cleanName = value => typeof value === "string"
  ? value.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 24) : "";
function cleanLook(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      typeof value.job !== "string" || !/^[a-z0-9_]{2,32}$/.test(value.job) ||
      !["m", "f"].includes(value.gender)) return null;
  const look = { job: value.job, gender: value.gender };
  for (const [key, max, fallback] of [["hair",83,1],["hairColor",31,0],["cloth",255,0]]) {
    const number = value[key] ?? fallback;
    if (!Number.isInteger(number) || number < 0 || number > max) return null;
    look[key] = number;
  }
  if (typeof value.promotion === "string" && /^[a-z0-9_]{2,32}$/.test(value.promotion)) look.promotion = value.promotion;
  if (value.peco === true) look.peco = true;
  if (value.advancedOutfit === true) look.advancedOutfit = true;
  if (typeof value.pet === "string" && value.pet.length <= 64) look.pet = value.pet;
  look.equip = {};
  if (value.equip && typeof value.equip === "object") {
    for (const key of ["headTop","headMid","headLow","weapon","shield","offhand","cart"]) {
      const number = value.equip[key];
      if (Number.isSafeInteger(number) && number >= 0 && number < 10000000) look.equip[key] = number;
    }
    if (value.equip.falcon === true) look.equip.falcon = true;
  }
  return look;
}
function readPeer(value, id) {
  if (!value || typeof value !== "object" || !String(id).startsWith(PREFIX)) return null;
  const name = cleanName(value.name), look = cleanLook(value.look);
  const x = Number(value.x), y = Number(value.y), f = Number(value.f);
  if (!name || !look || !Number.isFinite(x) || !Number.isFinite(y) ||
      Math.abs(x) > 100000 || Math.abs(y) > 100000 || !Number.isInteger(f) || f < 0 || f > 511) return null;
  return { id, name, look, x, y, f, guest: true };
}
class SupabasePlazaNetwork {
  constructor(presence, on) {
    this.presence = presence;
    this.on = on;
    this.id = PREFIX + crypto.randomUUID();
    this.client = null;
    this.channel = null;
    this.closed = false;
    this.online = false;
    this.welcomed = false;
    this.peers = new Map();
    this.lastMove = "";
    this.trackTimer = null;
    this.on.status("connecting");
    void this.connect();
  }
  snapshot() {
    const value = this.presence();
    const name = cleanName(value?.name), look = cleanLook(value?.look);
    const x = Number(value?.x), y = Number(value?.y), f = Number(value?.f);
    if (!name || !look || !Number.isFinite(x) || !Number.isFinite(y) ||
        !Number.isInteger(f) || f < 0 || f > 511) return null;
    return { id: this.id, name, look, x, y, f };
  }
  async connect() {
    try {
      const response = await fetch("./standalone-town-config.json", { cache: "no-store" });
      if (!response.ok) throw new Error("Supabase 設定讀取失敗");
      const config = await response.json();
      const { createClient } = await import("../../vendor/supabase-client.js");
      if (this.closed) return;
      this.client = createClient(config.supabaseUrl, config.publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { heartbeatIntervalMs: 20000 },
      });
      const channel = this.channel = this.client.channel(ROOM, {
        config: { broadcast: { ack: false, self: false }, presence: { key: this.id } },
      });
      channel.on("presence", { event: "sync" }, () => this.syncPeers());
      channel.on("broadcast", { event: "action" }, event => this.receive(event.payload));
      channel.subscribe(status => {
        if (this.closed || this.channel !== channel) return;
        if (status === "SUBSCRIBED") void this.join();
        else if (["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(status)) {
          this.online = false;
          this.welcomed = false;
          this.peers.clear();
          clearInterval(this.trackTimer);
          this.trackTimer = null;
          this.on.status("offline");
        }
      });
    } catch (error) {
      if (!this.closed) {
        console.warn("[supabase-town]", error?.message || error);
        this.online = false;
        this.on.status("offline");
      }
    }
  }
  async join() {
    const channel = this.channel;
    if (this.closed || !channel) return;
    const self = this.snapshot();
    if (!self) return;
    try {
      const result = await channel.track(self);
      if (this.closed || this.channel !== channel || result !== "ok") return;
      this.online = true;
      this.welcomed = false;
      this.on.status("online");
      this.syncPeers();
      clearInterval(this.trackTimer);
      this.trackTimer = setInterval(() => {
        const current = this.snapshot();
        if (this.online && current) channel.track(current).catch(() => {});
      }, 15000);
    } catch (error) {
      if (!this.closed) {
        console.warn("[supabase-town] presence failed", error?.message || error);
        this.online = false;
        this.on.status("offline");
      }
    }
  }
  syncPeers() {
    if (this.closed || !this.online || !this.channel) return;
    const active = new Map();
    for (const [key, entries] of Object.entries(this.channel.presenceState() || {})) {
      if (key === this.id || !Array.isArray(entries)) continue;
      const peer = readPeer(entries[entries.length - 1], key);
      if (peer) active.set(key, peer);
    }
    if (!this.welcomed) {
      this.welcomed = true;
      this.peers = active;
      this.on.welcome(this.id, [...active.values()], false);
      return;
    }
    for (const [id, peer] of active) {
      const previous = this.peers.get(id);
      if (!previous) this.on.join(peer);
      else {
        if (previous.x !== peer.x || previous.y !== peer.y || previous.f !== peer.f)
          this.on.moves([[id, peer.x, peer.y, peer.f]]);
        if (JSON.stringify(previous.look) !== JSON.stringify(peer.look)) this.on.look(id, peer.look);
      }
    }
    for (const id of this.peers.keys()) if (!active.has(id)) this.on.leave(id);
    this.peers = active;
  }
  receive(message) {
    if (this.closed || !this.online || !message || message.id === this.id ||
        typeof message.id !== "string" || !this.peers.has(message.id)) return;
    const peer = this.peers.get(message.id), action = message.action;
    if (!action || typeof action !== "object") return;
    if (action.t === "move") {
      const x = Number(action.x), y = Number(action.y), f = Number(action.f);
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 100000 ||
          Math.abs(y) > 100000 || !Number.isInteger(f) || f < 0 || f > 511) return;
      peer.x = x; peer.y = y; peer.f = f;
      this.on.moves([[peer.id, x, y, f]]);
    } else if (action.t === "look") {
      const look = cleanLook(action.look);
      if (!look) return;
      peer.look = look;
      this.on.look(peer.id, look);
    } else if (action.t === "chat") {
      const text = typeof action.text === "string"
        ? action.text.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 160) : "";
      if (text) this.on.chat({ id: peer.id, name: peer.name, text, ch: "local", gm: false });
    } else if (action.t === "emote" && Number.isInteger(action.e) && action.e >= 0 && action.e <= 97) {
      this.on.emote(peer.id, action.e);
    }
  }
  send(action) {
    if (!this.online || this.closed || !this.channel || !action || typeof action !== "object") return false;
    const t = action.t;
    if (t === "move") {
      const x = Number(action.x), y = Number(action.y), f = Number(action.f);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isInteger(f)) return false;
      const signature = x + "," + y + "," + f;
      if (signature === this.lastMove) return true;
      this.lastMove = signature;
    } else if (t === "look") {
      if (!cleanLook(action.look)) return false;
    } else if (t === "chat") {
      if (typeof action.text !== "string" || !action.text.trim() || action.text.length > 160) return false;
    } else if (t === "emote") {
      if (!Number.isInteger(action.e) || action.e < 0 || action.e > 97) return false;
    } else return false;
    this.channel.send({ type: "broadcast", event: "action", payload: { id: this.id, action } }).catch(() => {});
    return true;
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.online = false;
    this.welcomed = false;
    clearInterval(this.trackTimer);
    this.trackTimer = null;
    this.on.status("offline");
    const client = this.client, channel = this.channel;
    this.client = null; this.channel = null; this.peers.clear();
    if (client && channel) client.removeChannel(channel).catch(() => {});
    if (client) try { client.realtime.disconnect(); } catch {}
  }
}
export const supabaseTown = {
  id: "supabase-town",
  apiVersion: 1,
  hooks: {
    town({ usePlaza }) {
      if (typeof usePlaza !== "function") return;
      usePlaza(SupabasePlazaNetwork);
    },
  },
};
