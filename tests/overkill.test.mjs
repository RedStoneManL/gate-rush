import assert from 'node:assert/strict';
import {Campaign, Huge, LIMITS} from '../dist/overkill.mjs';
import {Campaign as Baseline} from '../dist/action.mjs';
import {steer, choose} from './v14-journey.mjs';

const dt=1/60;
const sameHuge=(a,b,message)=>assert.equal(a.cmp(b),0,message);
const nearHuge=(a,b,message)=>assert.ok(a.e===b.e&&Math.abs(a.m-b.m)<1e-12,message);
const plain=value=>JSON.parse(JSON.stringify(value));
const preservedKeys=['troops','peak','weapon','speed','shields','rage','combo','comboClock','kills','stageKills','coins','weaponXp','weaponRanks','coinFragments','perks','offers','combatSeed','offerSeed','salvos','momentum','momentumClock','charge','critCount','focus','focusClock','heatClock','shieldClock','weaponClocks','harvest','overdrive','roomEconomy','runEconomy','killStreak','killStreakClock','bestStreak','actionStats','procDropped','procPeak','procCounts','lastProcCounts','damageBy','lastDamageBy','damageWindow','recentDamage','measuredDps','shot','dashCooldown','dashTime'];
function snapshot(g){return Object.fromEntries(preservedKeys.filter(k=>g[k]!==undefined).map(k=>[k,plain(g[k])]));}
function fixture(Type=Campaign,{roomType='battle',theme=0,perks={}}={}){
 const g=new Type({},19);g.reset();g.entities=[];g.nextWave=1e9;g.time=66;g.roomType=roomType;g.themeIndex=theme;g.perks={...perks};
 const max=new Huge(300);g.boss={type:'boss',name:g.biome().boss,x:0,z:740,w:.9,hp:max.clone(),max,phase:0,barrier:0,flash:0};g.entities.push(g.boss);
 return g;
}
function defeat(g,damage=new Huge(1000)){
 const boss=g.boss;
 for(let phase=0;phase<3;phase++){boss.barrier=0;g.deal(boss,damage);}
 assert.equal(boss.dead,true,'The original three boss phases must actually be defeated');
 if(g instanceof Campaign)assert.ok(g.startOverkill(),'Synthetic direct-hit fixture starts its pending bonus explicitly');
 return boss;
}
function runBonus(g,{attack=true}={}){
 if(!attack){g.shoot=()=>{};g.fireWeapons=()=>{};}
 let steps=0;
 while(g.overkill?.active&&steps++<650){if(attack)steer(g);g.step(dt);g.events.length=0;}
 assert.ok(steps<650,'The bonus must finish without another boss DPS check');
 assert.equal(g.state,'won');assert.ok(!g.overkill?.active);
 return g.lastOverkill;
}

// All three visual boss families and all reward tiers preserve a secured win.
for(let theme=0;theme<3;theme++)for(const roomType of ['battle','elite','boss']){
 const args={theme,roomType},g=fixture(Campaign,args),control=fixture(Baseline,args);
 defeat(control);const victory=snapshot(control);defeat(g);
 assert.equal(g.state,'playing');assert.ok(g.overkill.active);assert.equal(g.overkill.duration,9);
 assert.deepEqual(snapshot(g),victory,'Starting the bonus must preserve the original boss payment and offers');
 sameHuge(g.overkill.initialOverflow,new Huge(2700),'Overflow includes damage discarded at all three armor thresholds');
 sameHuge(g.overkill.baseHp,new Huge(300));
 assert.ok(g.entities.some(o=>o.overkillCore&&o.type==='boss'));
 assert.equal(g.finishOverkill(),true);assert.equal(g.finishOverkill(),false,'Settlement cannot be repeated');
 assert.equal(g.state,'won');assert.deepEqual(snapshot(g),victory,'Early settlement must not duplicate rewards');assert.deepEqual(g.hordeStats,control.hordeStats,'Bonus spawns cannot leak into normal statistics');
 assert.ok(g.nextStage(g.offers[0]));assert.ok(!g.overkill?.active);
 assert.equal(g.finishOverkill(),false);g.reset();assert.ok(!g.overkill?.active);assert.ok(!g.lastOverkill);
}

// The same fixed challenge is offered to weak and extreme builds. The score is not capped by HP.
const density=[];
for(const exponent of [0,20,1000]){
 const g=fixture();defeat(g);const saved=snapshot(g);const core=g.entities.find(o=>o.overkillCore);
 const before=g.overkill.damage.clone(),hit=new Huge(2,exponent);g.deal(core,hit);
 sameHuge(g.overkill.damage,before.add(hit),'Full core damage must be counted, including values far above its display HP');
 assert.ok(!core.dead);assert.equal(core.barrier,0);
 if(exponent>=20){assert.ok(g.overkillRatio().cmp(new Huge(1))>0);assert.ok(g.overkillRatio().e>=exponent-3);}
 g.troops=new Huge(24,exponent);
 const result=runBonus(g,{attack:exponent>0});
 assert.equal(result.spawned,336,'Fourteen fixed waves of 24 targets must be scheduled independent of damage');
 assert.equal(result.spawnDropped,0,'The fixed encounter must fit its logic budget without losing targets');
 assert.ok(result.peakEntities<=LIMITS.entities);density.push(result.spawned);
 assert.deepEqual(snapshot(g),saved,'Bonus play cannot alter the next room’s resources or RNG');
}
assert.equal(new Set(density).size,1);

// Overflow is measured after existing mitigation, once per hit, never through an active shield.
{
 const g=fixture(),boss=g.boss;
 g.entities.push({type:'warden',x:.7,z:740,w:.2,hp:new Huge(1000),max:new Huge(1000),dead:false});
 g.hit(boss,new Huge(1000));sameHuge(g.bossOverflow,new Huge(550));
 const before=g.bossOverflow.clone();g.hit(boss,new Huge(1000));sameHuge(g.bossOverflow,before,'Invulnerable-phase shots must not mint overkill');
 for(let i=0;i<2;i++){boss.barrier=0;g.hit(boss,new Huge(1000));}
 nearHuge(g.bossOverflow,new Huge(1650));assert.ok(g.startOverkill());nearHuge(g.overkill.initialOverflow,new Huge(1650));g.finishOverkill();
}

// The final half-second is a readable detonation, with no hidden damage or new targets.
{
 const g=fixture();defeat(g);g.perks.rocket=3;g.troops=new Huge(1,20);
 let steps=0;while(!g.overkill.detonating&&steps++<600){g.step(dt);g.events=[];}
 assert.ok(steps<600);const score=g.overkill.damage.clone(),kills=g.overkill.kills,spawned=g.overkill.spawned;
 assert.ok(g.overkill.elapsed>=8.5&&g.overkill.elapsed<8.6);assert.equal(spawned,336);
 runBonus(g);sameHuge(g.lastOverkill.damage,score);assert.equal(g.lastOverkill.kills,kills);assert.equal(g.lastOverkill.spawned,spawned);
}

// Danger, timeouts and pending XP cannot revoke or interrupt an already secured win.
{
 const g=fixture();defeat(g);const troops=g.troops.clone(),shields=g.shields;
 g.lose(.9,'Should be harmless');sameHuge(g.troops,troops);assert.equal(g.shields,shields);
 g.bossElapsed=100;g.weaponXp=1e6;g.hazards=[{lanes:[0],width:3,remaining:0,duration:1,fraction:.9}];g.warning={lanes:[0],width:3,remaining:0};
 g.step(dt);assert.equal(g.state,'playing');assert.ok(g.overkill.active);
 const frozen={elapsed:g.overkill.elapsed,damage:plain(g.overkill.damage),entities:plain(g.entities),combatSeed:g.combatSeed};
 g.state='paused';g.step(2);assert.equal(g.finishOverkill(),false);
 assert.deepEqual({elapsed:g.overkill.elapsed,damage:plain(g.overkill.damage),entities:plain(g.entities),combatSeed:g.combatSeed},frozen,'Pausing must freeze bonus simulation');
 g.state='playing';assert.equal(g.finishOverkill(),true);assert.equal(g.state,'won');
}

// Existing proc and burning mechanics remain live; temporary kill engines cannot farm permanent rewards.
{
 const perks={bounty:3,cinder:2,scorch:2,thermo:2,afterglow:2,capacitor:2,spark:8,resonance:2,feedback:2,salvage:2,rupture:2,aegis:2,recycler:2,harvester:2,rocket:2,tesla:2};
 const g=fixture(Campaign,{perks});defeat(g);const victory=snapshot(g),core=g.entities.find(o=>o.overkillCore),score=g.overkill.damage.clone();
 g.ignite(core,new Huge(1000));g.shot=1e9;g.weaponClocks={rocket:1e9,tesla:1e9};g.step(.1);
 assert.ok(g.overkill.damage.cmp(score)>0,'Burns must contribute real overkill damage');
 assert.ok(g.damageBy.burn?.m||g.lastDamageBy.burn?.m,'Burn damage must remain visible in damage accounting');
 const before=g.overkill.damage.clone();g.attackVolley([core],new Huge(1000),true);
 assert.ok(g.overkill.damage.cmp(before)>0);assert.ok(g.procCounts.crit||g.lastProcCounts.crit,'Critical hit trigger pipeline must still run');
 for(const o of [...g.entities])if(!o.overkillCore&&!o.dead)g.deal(o,new Huge(1,20));
 assert.ok(g.overkill.kills>0);assert.equal(g.coins,victory.coins);assert.equal(g.weaponXp,victory.weaponXp);sameHuge(g.troops,new Huge(victory.troops.m,victory.troops.e),'Bounty cannot permanently farm bonus targets');
 runBonus(g);assert.deepEqual(snapshot(g),victory,'All resource and RNG effects are confined to the bonus');
}

// A natural first fight remains byte-for-byte equivalent in relevant game state until victory.
for(const profile of ['ballistic','thermal','electric']){
 const seed=7,a=new Baseline({},seed),b=new Campaign({},seed);a.reset();b.reset();let steps=0;
 while(!['won','lost'].includes(a.state)&&steps++<14000){
  assert.equal(b.state,a.state);
  if(a.state==='levelup'){const selected=choose(a.levelOffers,profile);assert.deepEqual(b.levelOffers,a.levelOffers);assert.ok(a.chooseLevel(selected));assert.ok(b.chooseLevel(selected));continue;}
  steer(a);steer(b);a.step(dt);b.step(dt);a.events.length=0;b.events.length=0;
  if(a.state!=='won'){assert.equal(b.state,a.state);assert.deepEqual(snapshot(b),snapshot(a),'Bonus hooks must not alter normal combat or choices');}
 }
 assert.ok(steps<14000,'Natural baseline encounter must terminate');
 if(a.state==='won'){
  if(!b.overkill?.active)b.step(dt);
  assert.ok(b.overkill.active);const victory=snapshot(a);assert.deepEqual(snapshot(b),victory);
  runBonus(b);assert.deepEqual(snapshot(b),victory,'Natural fight result is preserved after the bonus');assert.deepEqual(b.hordeStats,a.hordeStats);
 }else assert.equal(b.state,'lost','Failure remains failure before a boss victory');
}

console.log('PASS: all boss families/reward tiers, accumulated overflow, uncapped huge score, fixed density, no farming/reward duplication, damage and trigger accounting, pause, clean transitions and unchanged natural combat.');
