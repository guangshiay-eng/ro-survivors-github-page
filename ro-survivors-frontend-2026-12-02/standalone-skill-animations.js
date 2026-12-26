import { fetchAsset } from "./standalone-asset-timeout.js";

// Sizes are visual references in sprite pixels. The battle supplies the actual
// radius for scaling. No timing or target calculation is read back from a clip.
export const skillAnimations = {
  envenom: { name: "invenom", scale: .6 },
  brandish_spear: { name: "brandish", second: "brandish2", size: 205 },
  pierce: { name: "pierce", scale: .6 },
  spear_boomerang: { name: "spearboomerang", scale: .65 },
  auto_counter: { name: "autocounter", scale: .8 },
  bowling_bash: { name: "bowling", scale: .55 },
  shield_charge: { name: "shield_charge", self: true, scale: .72 },
  holy_cross: { name: "holy_cross", scale: .62 },
  fire_pillar: { name: "firepillar", hit: "firepillarbomb", size: 130 },
  storm_gust: { name: "stormgust", low: "storm_min", size: 200 },
  lord_of_vermilion: { name: "lord", size: 410 },
  claymore_trap: { name: "claymore", size: 215 },
  sandman: { name: "sandman", size: 165 },
  sanctuary: { name: "sanctuary", size: 240 },
  safety_wall: { name: "safetywall", self: true, scale: .63 },
  benedictio: { name: "benedictio", size: 300 },
  magnus_exorcismus: { name: "magnus", size: 245 },
  impositio: { name: "impositio", self: true, scale: .85 },
  magnificat: { name: "magnificat", self: true, scale: .75 },
  sonic_blow: { name: "sonicblow", scale: .76 },
  venom_dust: { name: "venomdust", size: 85 },
  divest_weapon: { name: "strip_weapon", scale: .8 },
  steal_coin: { name: "steal_coin", scale: .65 },
  axe_tornado: { name: "new_axetornado", bottom: "new_axetornado_bottom", self: true, size: 280 },
  axe_boomerang: { name: "new_axeboomerang_cast", bottom: "new_axeboomerang_cast_bottom",
    projectile: "new_axeboomerang", hit: "new_axeboomerang_hit", scale: .75 },
  weapon_perfection: { name: "weaponperfection", self: true, scale: .72 },
  rush_quake: { name: "new_rush_quake", bottom: "new_rush_quake_bottom", hit: "new_rush_quake_hit", size: 270 },
  solar_burst: { name: "solar_burst", size: 280 },
  full_moon_kick: { name: "fullmoon_kick", size: 205 },
  new_moon_kick: { name: "newmoon_kick", scale: .7 },
  falling_star: { name: "falling_star", size: 135 },
  advanced_assumptio: { name: "asum", self: true, scale: .57 },
  advanced_shatter: { name: "melt", size: 235 },
  advanced_freezing_trap: { name: "freezing", size: 115 },
  advanced_lex_aeterna: { name: "lexaeterna", scale: .6 },
  advanced_gloria: { name: "gloria", self: true, scale: .62 },
  advanced_poison_react: { name: "poisonreact", second: "poisonreact_1st", self: true, scale: .8 },
  advanced_strip_armor: { name: "strip_armor", scale: .85 },
  advanced_hammer_fall: { name: "black_hammerfall", size: 235 },
  advanced_soul_burn: { name: "soulburn", size: 145 },
  advanced_cart_boost: { name: "new_cartboost", bottom: "new_cartboost_bottom", self: true, scale: .45 },
};

// Only the drawing callbacks use these references. A moving projectile or
// orbit owns its view, while a cast, hit or field lives in the game's FX list.
const composites = {
  bash: {}, magnum: { size: 120 }, endure: { self: true },
  soul_strike: {}, napalm: { size: 90 },
  double_strafe: { projectile: "double_strafe_flight" },
  arrow_shower: { projectile: "arrow_shower_flight" },
  arrow_repel: { projectile: "arrow_repel_flight" },
  heal: {}, holy_light: {}, ruwach: { orbit: true },
  signum_crucis: { size: 100, ground: true },
  sand_attack: { size: 100 }, throw_stone: {}, hiding: {},
  shield_boomerang: { projectile: "shield_flight" }, auto_guard: { self: true },
  grand_cross: { size: 160 }, advanced_reflect_shield: { self: true },
  jupitel_thunder: { projectile: "thunder_flight" }, earth_spike: {},
  heavens_drive: { size: 55, bottom: "mix_quake_ground" }, frost_nova: { size: 120 },
  volcano: { size: 100, ground: true }, deluge: { size: 100, ground: true },
  hindsight: { self: true }, blitz_beat: { size: 65 }, detecting: {},
  advanced_falcon_assault: {}, arrow_vulcan: { projectile: "arrow_vulcan_flight" },
  dissonance: { size: 110 }, lullaby: { size: 110 }, lokis_veil: { size: 100 },
  drum_battlefield: { self: true }, siegfried: { self: true },
  call_spirits: { orbit: true }, finger_offensive: { projectile: "finger_flight" },
  chain_combo: {}, combo_finish: { size: 88 }, asura_strike: {},
  grimtooth: { size: 100 }, enchant_poison: { self: true }, cloaking: {},
  venom_knife: { projectile: "knife_flight" }, back_stab: {}, intimidate: {}, raid: { size: 100 },
  acid_terror: { projectile: "acid_flight" }, demonstration: { size: 100, projectile: "fire_flight" },
  potion_pitcher: { projectile: "potion_flight" }, chemical_protection: { self: true },
  tornado_kick: { size: 100 }, heel_drop: {}, roundhouse: { size: 100 },
  counter_kick: { size: 100, second: "counter", bottom: "counter_bottom" },
  sprint: { self: true, ground: true },
  esma: {}, estin: { size: 84 }, estun: {},
  kaizel: { self: true }, kaahi: { self: true }, kaupe: { self: true },
  advanced_spider_web: { size: 100, ground: true }, advanced_tarot: {},
};
for (const [id, options] of Object.entries(composites)) {
  const spec = { name: "mix_" + id.replace(/^advanced_/, ""), ...options };
  if (!spec.size) spec.scale = 1;
  if (spec.projectile) spec.projectile = "mix_" + spec.projectile;
  skillAnimations[id] = spec;
}

const folder = "assets/str/skills/";
export function createSkillAnimations(scene, Container, makeStr, quality, flyFalcon) {
  const pending = new Map();
  const primary = spec => quality() === "low" && spec.low ? spec.low : spec.name;

  // Use the existing STR texture cache and player. The extra timelines are
  // fetched only for equipped skills, including a remote player's first cast.
  async function load(name, key) {
    if (!scene.strs.has(key)) {
      if (["invenom", "counter", "counter_bottom"].includes(name)) return; // Standard battle pack.
      const response = await fetchAsset(fetch, folder + name + ".json", {}, 15000);
      if (!response.ok) throw Error("STR HTTP " + response.status);
      const { fps, layers } = await response.json();
      scene.strs.set(key, {
        data: { fps, ready: false, layers: layers.map(({ keys, tex }) => ({ keys, frames: tex.length, tex: [] })) },
        urls: layers.map(layer => layer.tex.map(file => folder + file)),
        loading: null,
      });
    }
    scene.str(key);
    await scene.strs.get(key).loading;
  }

  function request(name) {
    const key = "str_" + name;
    if (scene.strs.get(key)?.data.ready || globalThis.__roHeadless) return;
    if (!pending.has(key)) {
      pending.set(key, load(name, key)
        .catch(error => console.warn("Cannot load skill animation", name, error))
        .finally(() => pending.delete(key)));
    }
    return pending.get(key);
  }

  function preload(id) {
    const spec = skillAnimations[id];
    if (!spec) return;
    return Promise.all([primary(spec), spec.bottom, spec.second, spec.projectile, spec.hit]
      .filter(Boolean).map(request));
  }

  // A first cast can beat its texture requests. Wait on the visual clock only.
  // Never schedule gameplay work or retain a view in a network callback.
  function clip(name, x, y, scale, duration = 0, loop = false, roll) {
    const key = "str_" + name;
    const view = new Container();
    view.position.set(x, y);
    let player, waited = 0, speed = 1;
    request(name);
    const effect = {
      view, upright: true, animation: name,
      update(ms) {
        if (!player) {
          if (!scene.strs.get(key)?.data.ready) {
            waited += ms;
            return waited >= 1200 || !pending.has(key);
          }
          player = makeStr(key, 0, 0, scale, loop ? duration : 0);
          if (name === "mix_tarot" && player.sprites.at(-1)) {
            // Pick from the existing roll, keeping simultaneous cards independent.
            const faces = player.data.layers.at(-1);
            const face = faces.tex[Math.floor((roll ?? 0) * faces.tex.length)] ?? faces.tex[0];
            player.sprites.at(-1).texture = face;
            const layers = player.data.layers.slice();
            layers[layers.length-1] = { ...faces, tex: [face] };
            player.data = { ...player.data, layers };
          }
          view.addChild(player.view);
          if (duration && !loop) speed = player.end * 1000 / player.data.fps / duration;
        }
        return player.update(ms * speed);
      },
    };
    effect.update(0);
    return effect;
  }

  function play(game, id, x, y, radius, duration = 0, loop = false, roll) {
    const spec = skillAnimations[id];
    if (!spec || !game.fxRoom?.()) return;
    const scale = spec.scale ?? radius / spec.size;
    const add = (name, ground = false) => {
      const effect = clip(name, x, y, scale, duration, loop, roll);
      if (spec.self) effect.anchor = game.player;
      effect.upright = !ground;
      game.addFx(effect);
    };
    if (spec.bottom) add(spec.bottom, true);
    if (spec.second) add(spec.second);
    add(primary(spec), spec.ground);
  }

  function impact(id, x, y) {
    const spec = skillAnimations[id];
    return clip(spec.hit ?? spec.name, x, y, spec.scale ?? .6);
  }

  function follow(game, id, actor) {
    if (!game.fxRoom?.()) return;
    const effect = impact(id, actor.x, actor.y);
    effect.anchor = actor;
    game.addFx(effect);
  }

  function cone(game, id, x, y, angle, reach, half) {
    if (!game.fxRoom?.()) return;
    const spec = skillAnimations[id];
    const effect = clip(spec.name, x, y, reach / spec.size);
    effect.upright = false;
    // Rotate inside the terrain projection, so the cone still points along
    // the attack after the camera squashes its ground plane.
    const update = effect.update;
    effect.update = ms => {
      const done = update(ms);
      const art = effect.view.children[0];
      if (art) {
        art.rotation = angle;
        if (id === "sand_attack") art.scale.y = Math.tan(half) / .64;
      }
      return done;
    };
    game.addFx(effect);
  }

  function movingView(id, arrow, fallback) {
    const spec = skillAnimations[id];
    const effect = clip(spec.projectile ?? spec.name, 0, 0, 1, Infinity, true);
    const view = new Container();
    view.addChild(effect.view);
    if (arrow) {
      arrow.rotation = Math.PI; // The client's a2 frame faces left.
      view.addChild(arrow);
    }
    let placeholder;
    if (fallback && !effect.view.children.length) {
      placeholder = fallback();
      view.addChild(placeholder);
    }
    view.update = ms => {
      effect.update(ms);
      if (placeholder && effect.view.children.length) {
        placeholder.destroy();
        placeholder = null;
      }
    };
    view.animation = effect.animation;
    return view;
  }

  function pitch(game, target) {
    follow(game, "potion_pitcher", target);
    if (!game.fxRoom?.()) return;
    const { x, y } = game.player;
    const anchor = { x, y };
    const view = movingView("potion_pitcher");
    let elapsed = 0;
    const bottle = {
      view, anchor, upright: true, animation: view.animation, lift: 30,
      update(ms) {
        elapsed += ms;
        const t = Math.min(1, elapsed / 380);
        anchor.x = x + (target.x-x)*t;
        anchor.y = y + (target.y-y)*t;
        bottle.lift = 30 + 72*Math.sin(Math.PI*t);
        view.rotation = 2*Math.PI*t;
        view.update(ms);
        return t >= 1;
      },
    };
    game.addFx(bottle);
  }

  // Double Strafe and Arrow Shower do their own hit scheduling. These arrows
  // only interpolate between projected endpoints, never creating colliders.
  function arrow(game, id, from, to, side, duration, sprite) {
    if (!game.fxRoom?.()) return;
    const view = movingView(id, sprite);
    const anchor = { x: from.x, y: from.y };
    let elapsed = 0;
    const effect = {
      view, anchor, animation: view.animation, upright: true, lift: 34,
      update(ms) {
        elapsed += ms;
        const t = Math.min(1, elapsed / duration);
        const curve = side * Math.sin(Math.PI*t);
        anchor.x = from.x + (to.x-from.x)*t;
        anchor.y = from.y + (to.y-from.y)*t;
        effect.lift = 34 - 5*t + curve;
        const a = game.screenPos(from.x, from.y, 34);
        const b = game.screenPos(to.x, to.y, 29);
        view.rotation = Math.atan2(b.y-a.y, b.x-a.x);
        view.update(ms);
        return t >= 1;
      },
    };
    game.addFx(effect);
  }

  function volley(game, x, y, angle, reach, half, makeArrow) {
    const count = quality() === "low" ? 5 : 9;
    for (let i=0; i<count; i++) {
      const direction = angle + half*(2*i/(count-1)-1);
      arrow(game, "arrow_shower", {x,y}, {
        x: x + reach*Math.cos(direction), y: y + reach*Math.sin(direction),
      }, 18, 210, makeArrow(.8));
    }
  }

  function axeView(fallback) {
    const name = skillAnimations.axe_boomerang.projectile;
    // FP moves and spins this view. Centre the STR's elevated artwork on
    // the existing projectile, leaving its position and collider untouched.
    const root = new Container();
    const axe = clip(name, 0, 80, 1, Infinity, true);
    let pendingIcon = axe.view.children.length ? null : fallback();
    if (pendingIcon) root.addChild(pendingIcon);
    root.addChild(axe.view);
    root.update = ms => {
      axe.update(ms);
      if (pendingIcon && axe.view.children.length) {
        pendingIcon.destroy();
        pendingIcon = null;
      }
    };
    return root;
  }

  function advanced(game, id, at, radius, duration, roll) {
    if (!skillAnimations[id]) return false;
    if (id === "advanced_falcon_assault") flyFalcon(game, at, { out: 120, stay: 490, dives: 5 });
    play(game, id, at.x, at.y, radius, duration, false, roll);
    return true;
  }

  return { preload, play, impact, follow, cone, movingView, pitch, arrow, volley, axeView, advanced };
}
