const __sp=(id,key,def)=>{const v=globalThis.__GM?.specialOverrides?.[id]?.[key];return typeof v==="number"&&Number.isFinite(v)?v:def};
// Combat and the equipment screen use the same trigger parameters. Chances
// come from the equipped bonuses, including multiple copies of a card.
export const HIT_DRAIN_FRACTION = __sp(4115,"drainPercent",10)/100;
export const BLEED_ON_HIT = Object.freeze({ seconds: __sp(4301,"seconds",3), maxHpPerSecond: __sp(4301,"maxHpPerSecondPercent",100)/100 });
export const NIGHTMARE_CURSE = Object.freeze({ src: "napalm", mark: __sp(4166,"markPercent",25)/100, markTime: __sp(4166,"markSeconds",4), slow: __sp(4166,"slowSeconds",4) });
export const METEOR_ON_HIT = Object.freeze({ skill: "meteor_storm", level: __sp(4168,"meteorLevel",5) });
// The pause covers all eight slashes, so the combo cannot trigger itself.
export const SONIC_BLOW_ON_HIT = Object.freeze({ skill: "sonic_blow", level: __sp(4268,"skillLevel",1), cooldown: __sp(4268,"cooldown",1) });

export function createTriggeredSkill(skills, trigger) {
  const skill = skills[trigger.skill].create();
  skill.level = trigger.level;
  return skill;
}
