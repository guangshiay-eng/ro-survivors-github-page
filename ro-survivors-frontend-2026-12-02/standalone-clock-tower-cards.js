const __sp=(id,key,def)=>{const v=globalThis.__GM?.specialOverrides?.[id]?.[key];return typeof v==="number"&&Number.isFinite(v)?v:def};
// Clock Tower cards are independent. The Big Ben artwork (4626) is used
// for Angry Clock so normal Clock and its miniboss have separate albums.
export const PUNK = Object.freeze({ speed: .20, duration: __sp(4313,"duration",2), cooldown: __sp(4313,"cooldown",6) });
export const CLOCK = Object.freeze({ threshold: __sp(4299,"thresholdPercent",20)/100, reduction: .40, cooldown: __sp(4299,"cooldown",8) });
export const TIMEHOLDER = Object.freeze({ radius: __sp(4625,"radius",160), duration: __sp(4625,"duration",1.5), cooldown: __sp(4625,"cooldown",10) });

// Both the equipment preview and the combat loadout use the full job line.
export function applyRidewordBonus(stats, jobs) {
  const copies = stats.ext.rideword;
  if (copies && jobs.includes("acolyte")) {
    stats.int += copies * __sp(4185,"intBonus",1);
    stats.armor += copies * __sp(4185,"armorBonus",1);
  }
}

export function registerClockTowerCards(define, { int, vit, flee, cast, extra, text }) {
  define(4313, "punk", "garment", [
    flee(.03), extra("punkSpeed", amount => { const p = Math.round(amount * 100) + "%"; return text(
      `Al esquivar, velocidad de movimiento +${p} durante ${PUNK.duration} s. Recarga de ${PUNK.cooldown} s.`,
      `Dodging grants ${p} movement speed for ${PUNK.duration}s. ${PUNK.cooldown}s cooldown.`,
      `成功迴避時，移動速度 +${p}，持續 ${PUNK.duration} 秒。冷卻 ${PUNK.cooldown} 秒。`,
      `Ao esquivar, velocidade de movimento +${p} por ${PUNK.duration} s. Recarga de ${PUNK.cooldown} s.`,
      `回避時、${PUNK.duration}秒間移動速度+${p}。再使用まで${PUNK.cooldown}秒。`
    ); })(PUNK.speed),
  ]);
  define(4185, "rideword", "headgear", [
    int(1), extra("rideword", () => text(
      `Clases de Acólito: INT +${__sp(4185,"intBonus",1)} y armadura +${__sp(4185,"armorBonus",1)} adicionales.`,
      `Acolyte classes gain an extra ${__sp(4185,"intBonus",1)} INT and ${__sp(4185,"armorBonus",1)} Armor.`,
      `服事系額外獲得 INT +${__sp(4185,"intBonus",1)}、護甲 +${__sp(4185,"armorBonus",1)}。`,
      `Classes de Noviço recebem mais ${__sp(4185,"intBonus",1)} INT e ${__sp(4185,"armorBonus",1)} de armadura.`,
      `アコライト系はさらにINT+${__sp(4185,"intBonus",1)}、装甲+${__sp(4185,"armorBonus",1)}。`
    ))(1),
  ]);
  define(4299, "clock", "armor", [
    extra("clockGuard", amount => { const p = Math.round(amount * 100) + "%", th = Math.round(CLOCK.threshold * 100) + "%"; return text(
      `Si un golpe costaría al menos el ${th} de tus PS máximos, reduce su daño un ${p}. No afecta al daño puro. Recarga de ${CLOCK.cooldown} s.`,
      `Reduces hits worth at least ${th} of max HP by ${p} after shields. Excludes pure damage. ${CLOCK.cooldown}s cooldown.`,
      `防禦與護盾結算後，單次傷害達最大 HP 的 ${th} 時，該次減傷 ${p}。受減傷上限限制，無視防禦的傷害除外。冷卻 ${CLOCK.cooldown} 秒。`,
      `Reduz em ${p} golpes de pelo menos ${th} do HP máximo após escudos. Não afeta dano puro. Recarga de ${CLOCK.cooldown} s.`,
      `防御とシールドの適用後、最大HPの${th}以上を失う攻撃のダメージを${p}軽減。防御無視攻撃を除く。再使用まで${CLOCK.cooldown}秒。`
    ); })(CLOCK.reduction),
  ]);
  define(4244, "alarm", "shoes", [
    vit(1), extra("alarmHp", amount => { const p = Math.round(amount * 100) + "%"; return text(`+${p} de PS máximos`, `Max HP +${p}`, `最大 HP +${p}`, `HP máximo +${p}`, `最大HP+${p}`); })(.05),
  ]);
  define(4251, "elder", "weapon", [
    extra("magicBossDamage", amount => { const p = Math.round(amount * 100) + "%"; return text(
      `Daño mágico a minijefes y MVP +${p}.`, `Magic damage to minibosses and MVPs +${p}.`,
      `對小王與 MVP 的魔法傷害 +${p}。`, `Dano mágico contra minichefes e MVPs +${p}.`, `中ボスとMVPへの魔法ダメージ+${p}。`
    ); })(.15),
  ]);
  define(4626, "angry_clock", "weapon", [
    extra("physicalMobDamage", amount => { const p = Math.round(amount * 100) + "%"; return text(
      `Daño físico a enemigos normales y de élite +${p}.`, `Physical damage to normal and elite monsters +${p}.`,
      `對一般怪物及菁英怪物的物理傷害 +${p}。小王與 MVP 除外。`, `Dano físico contra monstros normais e de elite +${p}.`,
      `一般・エリートモンスターへの物理ダメージ+${p}。ボスを除く。`
    ); })(.15),
  ]);
  define(4229, "c_tower_manager", "headgear", [int(3), cast(.05)]);
  define(4625, "timeholder", "weapon", [
    extra("timeholderMatk", amount => { const p = Math.round(amount * 100) + "%"; return text(
      `MATK +${p}.\n<strong>Al atacar a un enemigo con magia</strong>, detienes a los monstruos normales y de élite cercanos durante ${String(TIMEHOLDER.duration).replace(".", ",")} s.\nRecarga de ${TIMEHOLDER.cooldown} s.`,
      `MATK +${p}.\n<strong>When you attack an enemy with magic</strong>, nearby normal and elite monsters stop for ${TIMEHOLDER.duration} seconds.\n${TIMEHOLDER.cooldown}-second cooldown.`,
      `MATK +${p}。\n<strong>當你使用魔法攻擊敵人時</strong>，使附近的一般及菁英怪物暫停 ${TIMEHOLDER.duration} 秒。\n冷卻時間 ${TIMEHOLDER.cooldown} 秒。`,
      `MATK +${p}.\n<strong>Ao atacar um inimigo com magia</strong>, você paralisa os monstros normais e de elite próximos por ${String(TIMEHOLDER.duration).replace(".", ",")} s.\nRecarga de ${TIMEHOLDER.cooldown} s.`,
      `MATK +${p}。\n<strong>魔法で敵を攻撃した時</strong>、付近の一般・エリートモンスターを${TIMEHOLDER.duration}秒間停止させる。\n再使用まで${TIMEHOLDER.cooldown}秒。`
    ); })(.15),
  ]);
}

export function triggerPunk(game) {
  if (!game.stats.ext.punkSpeed || game.punkReadyAt > game.time) return false;
  game.punkUntil = game.time + PUNK.duration;
  game.punkReadyAt = game.time + PUNK.cooldown;
  return true;
}

// Damage has already passed through armor, percentage reduction and
// absorption. Only spend the cooldown when there is room under the cap.
export function clockGuardDamage(game, damage, reduction, cap) {
  const guard = game.stats.ext.clockGuard;
  if (!guard || game.clockReadyAt > game.time || damage < game.stats.maxHp * CLOCK.threshold ||
      reduction >= cap || reduction >= 1) return damage;
  const available = (cap - reduction) / (1 - reduction);
  const guarded = Math.max(1, Math.round(damage * (1 - Math.min(guard, available))));
  if (guarded >= damage) return damage;
  game.clockReadyAt = game.time + CLOCK.cooldown;
  return guarded;
}

export function clockCardDamage(ext, enemy, tags) {
  if (!tags || enemy.def.t3 || enemy.trap) return 1;
  if (enemy.def.boss) return tags.includes("magic") ? 1 + (ext.magicBossDamage ?? 0) : 1;
  return tags.includes("physical") ? 1 + (ext.physicalMobDamage ?? 0) : 1;
}

// A stopped monster still takes damage. This is independent of freeze,
// petrify and stun, so it grants none of their damage bonuses.
export function triggerTimeholder(game, target, hit, tags) {
  if (!game.stats.ext.timeholderMatk || game.timeholderReadyAt > game.time ||
      game.player.dead || game.pvp || game.timeStopUntil > game.time ||
      !tags?.includes("magic") || tags.includes("persistent") || hit.dot || hit.reflect || hit.reflected) return false;
  const {x,y} = target;
  let stopped = false;
  for (const mob of game.enemies) {
    if (mob === game.player || mob.dead || mob.removed || mob.hp <= 0 || mob.hiddenUntil > game.time ||
        mob.def.boss || mob.def.t3 || mob.trap || mob.clockStopUntil > game.time) continue;
    const dx = mob.x - x, dy = mob.y - y;
    if (dx*dx + dy*dy > TIMEHOLDER.radius ** 2) continue;
    mob.clockStopUntil = game.time + TIMEHOLDER.duration;
    mob.kx = mob.ky = 0;
    mob.view.timeStopped = true;
    stopped = true;
  }
  if (stopped) game.timeholderReadyAt = game.time + TIMEHOLDER.cooldown;
  return stopped;
}

const timers = {
  punkUntil: PUNK.duration, punkReadyAt: PUNK.cooldown,
  clockReadyAt: CLOCK.cooldown, timeholderReadyAt: TIMEHOLDER.cooldown,
};

export function captureClockCardTimers(game) {
  const left = {};
  for (const key of Object.keys(timers)) {
    if (game[key] > game.time) left[key] = game[key] - game.time;
  }
  return Object.keys(left).length ? { clockCardTimers:left } : {};
}

export function restoreClockCardTimers(game, saved) {
  if (!saved) return;
  for (const [key, max] of Object.entries(timers)) {
    if (Number.isFinite(saved[key]) && saved[key] > 0) game[key] = game.time + Math.min(saved[key],max);
  }
}
