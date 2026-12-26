// Run with RO_SKILL_BASELINE pointing to a directory containing the four
// pre-change modules (flat) to compare the combat traces as well as the art.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "playwright";
import {skillAnimations} from "../ro-survivors-frontend-2026-12-02/standalone-skill-animations.js";

const root = new URL("../", import.meta.url);
const server = spawn("python3", ["serve_local.py","--no-browser","--port","0"], {cwd:root});
const files = ["build/main-B5fPZH1M.js","build/soul_linker-JI7_ZzFw.js","standalone-advanced-skills.js",
  "standalone-skill-animations.js"];
const ids = Object.keys(skillAnimations);
assert.equal(ids.length, 105);

async function arena() {
  const hero = {...OI("swordsman", true), job:"swordsman", name:"特效測試", id:"str-test", slot:0,
    level:99, jobLevel:100, spec:0, secondarySpec:1, talents:{},
    look:{gender:"m",hair:1,hairColor:0,cloth:0},record:II(),
    stats:{str:20,agi:20,vit:20,int:20,dex:20,luk:10}};
  cl(); Gt.hide(); document.getElementById("splash").classList.add("hidden");
  await Zi(hero, undefined, An, "prontera");
  const game = W;
  await game.world3d.whenReady();
  Es.ticker.stop();
  game.walk = null;
  game.spawn = () => {};
  game.nextEnvCheck = game.mvpUntil = 1e9;
  game.incenseNote = null;
  const {x,y} = game.player;
  game.bounds = {x0:x-2500,x1:x+2500,y0:y-2500,y1:y+2500};
  const damage = game.damageEnemy;
  const addFx = game.addFx;
  let mobs, hits, clips, areas, segments, statuses;
  for (const name of ["enemiesInRadius","enemiesOnSegment"]) {
    const query = game[name];
    game[name] = function(...args) {
      const targets = query.apply(this,args);
      const trace = name==="enemiesInRadius" ? areas : segments;
      if (trace) trace.push([this.time,...args.slice(0,name==="enemiesInRadius" ? 3 : 5),
        targets.map(target=>mobs.indexOf(target))]);
      return targets;
    };
  }
  const applyStatus = game.applyStatus;
  game.applyStatus = function(target, status) {
    if (statuses) statuses.push([this.time, mobs.indexOf(target), status.src, status.stun, status.stunChance,
      status.freeze, status.freezeChance, status.slow, status.mark, status.markTime, status.blind, status.poison,
      status.knock, status.weaken, status.weakenTime]);
    return applyStatus.call(this, target, status);
  };
  game.damageEnemy = function(target, raw, status) {
    const before = target.hp;
    const result = damage.call(this, target, raw, status);
    hits.push([this.time, mobs.indexOf(target), raw, before-target.hp, status.src, status.knock]);
    return result;
  };
  game.addFx = function(fx, ...args) {
    if (fx.animation) clips.push(fx);
    return addFx.call(this, fx, ...args);
  };
  const native = await import("./soul_linker-JI7_ZzFw.js");
  window.castSkill = async (id, quality, preview, boosted, cold) => {
    Be.fxQuality = quality;
    for (const w of game.weapons) w.destroy(game);
    game.weapons=[];game.slots=[];game.buffs.clear();game.scheduled.length=game.dueNow.length=0;
    for(const enemy of game.enemies){enemy.setState("dead");enemy.removed=true;}
    game.updateEnemies(0,0);
    game.time=100;game.state="playing";game.closeAt=game.lootUntil=-1;
    game.player.x=x;game.player.y=y;game.keys.clear();game.movePath=null;
    game.pendingLevelUps=0;game.deterministic=false;game.basicAttack=null;
    game.recomputeStats();game.hp=game.stats.maxHp*.7;
    const seed = native.eh; // lJ, the native battle RNG
    seed(800);
    game.addWeapon(id);
    const weapon=game.weapons[0];weapon.timer=Infinity;
    if (boosted) {
      weapon.level=5;
      game.stats.areaMult=1.35;
      game.stats.reachMult=1.2;
    }
    seed(12345);
    mobs=[[47,0],[83,10],[118,-18],[150,0],[230,0],[0,150],[550,0]].map(([dx,dy])=>{
      const mob=game.spawnEnemy("poring",1,false,{x:x+dx,y:y+dy});
      mob.def={...mob.def,speed:0,damage:0};mob.damage=0;
      mob.hp=mob.maxHp=1e8;mob.hiddenUntil=0;return mob;
    });
    game.rebuildGrid();
    hits=[];clips=[];areas=[];segments=[];statuses=[];
    if (native.skillFX && !cold) await native.skillFX.preload(id);
    seed(42891);
    if (id==="auto_counter" || id==="counter_kick") {
      weapon.timer=0;
      weapon.onPlayerHit(game,mobs[0]);
      weapon.timer=Infinity;
    } else if (id==="call_spirits" || id==="ruwach") {
      weapon.timer=0;
      weapon.update(.001,game);
      weapon.timer=Infinity;
    } else if (!weapon.fire(game)) throw Error("Cast failed: "+id);
    // Even on a cold load combat must start without awaiting the graphics.
    if (native.skillFX && cold) await native.skillFX.preload(id);
    const visible = new Set(), axeFrames = new Set();
    function observe(view, name) {
      if (!name || view.destroyed || visible.has(name)) return;
      const layers=view.children[0]?.children[0]?.children ?? [];
      if(layers.some(s=>s.visible && s.alpha>.05 && s.width>0 && s.height>0)) visible.add(name);
    }
    for(let i=0;i<480;i++){
      game.step(.025);
      for(const orb of weapon.orbs ?? []) observe(orb.children[0],orb.animation);
      for(const {view} of game.projectiles) observe(view.children[0],view.animation);
      if(id==="demonstration") {
        for(const view of game.fxLayer.children) if(view.animation) observe(view.children[0],view.animation);
      }
      if (id==="axe_boomerang") {
        const sprite=game.projectiles[0]?.view.children.at(-1)?.children[0]?.children[0]?.children[0];
        if (sprite?.visible && sprite.texture) axeFrames.add(sprite.texture);
      }
      for(const fx of clips){
        if(fx.view.destroyed) continue;
        observe(fx.view.animation ? fx.view.children[0] : fx.view,fx.animation);
      }
      if (preview && i===preview) {
        game.renderWorld();Es.render();
        await window.captureSkill(id);
      }
    }
    return {visible:[...visible], axeFrames:axeFrames.size, playing:clips.filter(f=>!f.view.destroyed).length,
      trace:{hits, areas, segments, statuses, hp:game.hp, buff:[...game.buffs.keys()], rng:native.e9(),
        targets:mobs.map(m=>[m.hp,m.x,m.y,m.stunUntil,m.freezeUntil,m.poisonUntil,m.weakenUntil,m.markUntil])}};
  };
}

let browser;
try {
  const url = await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(Error("Startup timeout")),10000);
    server.stdout.on("data",data=>{
      const match=String(data).match(/http:\/\/127\.0\.0\.1:\d+\//);
      if(match){clearTimeout(timeout);resolve(match[0]);}
    });
    server.once("error",reject);
  });
  browser=await chromium.launch({args:["--enable-unsafe-swiftshader"]});
  async function run(baseline) {
    const page=await browser.newPage({viewport:{width:1080,height:720},serviceWorkers:"block",locale:"zh-TW"});
    const errors=[], traces={};
    page.on("pageerror",error=>errors.push(error.message));
    await page.route("**/*",route=>route.request().url().startsWith(url)?route.continue():route.abort());
    await page.route("**/cloud-save-config.json",route=>route.fulfill({json:{}}));
    for (const file of files) {
      const src = baseline ? join(baseline,file.split("/").at(-1)) : new URL("ro-survivors-frontend-2026-12-02/"+file,root);
      const body = await readFile(src,"utf8") + (file===files[0] ? "\nwindow.startArena="+arena.toString()+";" : "");
      await page.route("**/"+file,route=>route.fulfill({body,contentType:"text/javascript"}));
    }
    const shots = !baseline && process.env.RO_SKILL_PREVIEWS;
    const preview = shots ? {storm_gust:33,magnus_exorcismus:36,sonic_blow:8,advanced_gloria:40,advanced_assumptio:26,
      lord_of_vermilion:54,axe_tornado:24,advanced_lex_aeterna:54,sanctuary:33,impositio:31,
      bash:3,magnum:6,napalm:6,double_strafe:2,arrow_shower:4,sand_attack:6,heal:12,ruwach:10,
      grand_cross:12,earth_spike:9,heavens_drive:8,frost_nova:10,volcano:14,deluge:16,
      asura_strike:21,advanced_tarot:22,advanced_spider_web:17,advanced_falcon_assault:10,
      chain_combo:10,lullaby:18,call_spirits:12,grimtooth:7,demonstration:24,counter_kick:10,
      kaizel:15,shield_boomerang:8,signum_crucis:24,advanced_reflect_shield:13,
      potion_pitcher:6,acid_terror:2,venom_knife:1,jupitel_thunder:2,auto_guard:17,holy_light:8} : {};
    if(shots) await page.exposeFunction("captureSkill",async id=>{await page.screenshot({path:join(shots,id+".png")});});
    await page.goto(url,{waitUntil:"domcontentloaded"});
    await page.waitForFunction(()=>window.startArena&&!document.querySelector("#sp-play").disabled,null,{timeout:90000});
    await page.evaluate(()=>window.startArena());
    const lowQuality = ["storm_gust","arrow_shower","earth_spike","magnum","call_spirits",
      "potion_pitcher","demonstration","shield_boomerang","advanced_tarot","advanced_spider_web"];
    for (const boosted of [false,true]) for (const id of [...ids,...lowQuality.map(n=>n+"_low")]) {
      const skill=id.replace(/_low$/,"");
      const quality=id===skill?"high":"low";
      const cold=!boosted && ["axe_boomerang","advanced_assumptio","storm_gust","magnum","advanced_tarot","shield_boomerang","call_spirits"].includes(skill);
      const result=await page.evaluate(args=>window.castSkill(...args),[skill,quality,!boosted&&preview[id],boosted,cold]);
      const spec=skillAnimations[skill];
      if (!baseline) {
        for (const name of [quality==="low" && spec.low || spec.name,spec.bottom,spec.second,spec.hit].filter(Boolean)) {
          assert.ok(result.visible.includes(name),id+" missing "+name+" ("+result.visible+")");
        }
        assert.equal(result.playing,0,id+" animation cleanup");
        if(skill==="axe_boomerang") assert.ok(result.axeFrames>1,"animated axe in flight");
        else if(spec.projectile) assert.ok(result.visible.includes(spec.projectile),id+" missing projectile");
      }
      traces[id+(boosted?"_boosted":"")]=result.trace;
      console.log(baseline?"baseline":"render",id,result.trace.hits.length,result.visible.join(","));
    }
    assert.deepEqual(errors,[]);
    await page.close();
    return traces;
  }
  const before = process.env.RO_SKILL_BASELINE && await run(process.env.RO_SKILL_BASELINE);
  const current = await run();
  if(before) for(const key of Object.keys(current)) assert.deepEqual(current[key],before[key],key);
  console.log(ids.length+" skills including low quality cases passed at both levels"+(before?", identical combat traces":""));
} finally {
  await browser?.close();
  server.kill();
}
