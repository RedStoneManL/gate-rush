import assert from 'node:assert/strict';
import {Game,Huge,PERKS,LIMITS,TIMING} from '../dist/engine.mjs';
import {simulate} from './balance-audit.mjs';
const n=h=>h.m*10**h.e,close=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,a+' != '+b);
function fresh(){const g=new Game({},123);g.reset();g.entities=[];g.nextWave=200;return g;}
function gate(kind='add'){const g=fresh();g.spawnGate(kind,kind==='mul'?1.1:0,'shield',0,500);g.x=-.51;return g;}
for(const exponent of [0,6,1000,100000]){
 const a=new Huge(2,exponent),b=new Huge(8,exponent-1);
 close(a.add(b).sub(b).m,2);assert.ok(Number.isFinite(a.mul(2).m));
}
assert.throws(()=>new Huge(Infinity));
// Arithmetic durability: check closed-form thresholds and per-layer remainder.
for(const kind of ['add','mul','weapon','speed','shield','rage']){
 const g=gate(kind),o=g.entities[0],[,growth]=g.gateSpec(kind);
 let cumulative=0,hp=n(o.baseHp);
 for(let layers=1;layers<=35;layers++){
  cumulative=n(g.gateCumulative(o,layers));hp=n(g.gateCumulative(o,layers+1))-cumulative;
  const hit=cumulative+.3*hp,st=g.gateState(o,new Huge(hit));
  assert.equal(st.breaks,layers);close(st.progress,.3,1e-7);
 }
 g.hitGate(o,new Huge(cumulative*1e12));assert.ok(o.breaks>35);assert.equal(g.entities[1].breaks,0);
 assert.ok(g.events.length<=32);
}
{
 const normal=gate(),crit=gate();normal.random=()=>.99;crit.random=()=>0;
 normal.shoot();crit.shoot();
 close(n(crit.entities[0].damage),n(normal.entities[0].damage)*2);
 assert.ok(crit.entities[0].breaks>normal.entities[0].breaks,'Crit must visibly cross a durability threshold');
 const shield=normal.entities[0].baseHp.clone();normal.perks.force=4;normal.upgrade('weapon',10);
 assert.equal(normal.entities[0].baseHp.cmp(shield),0,'An existing gate does not secretly scale with new damage');
 normal.shoot();assert.ok(n(normal.entities[0].damage)>50);
}
{
 const g=gate('rage');g.random=()=>.99;const initial=g.rawDps(false);
 g.rage=100;g.shoot();close(n(g.entities[0].damage),n(initial)*.1);
 assert.equal(g.gateReward({...g.entities[0],charge:0}),8);
 g.perks.frenzy=2;g.rage=0;g.addRage(8);assert.equal(g.rage,16);
 g.state='paused';g.step(100);assert.equal(g.rage,16);
 g.state='playing';g.step(1);assert.equal(g.rage,15);
}
{
 const g=fresh();close(n(g.dps()),144*1.1);
 g.perks.force=2;close(n(g.damageFactor()),1.3**2);
 g.perks.rapid=2;close(n(g.speedFactor()),1.25**2);
 g.perks.precision=3;g.perks.edge=2;close(g.critChance(),1);close(g.critMultiplier(),2*1.35**2+.75+.05);
 g.perks.echo=2;close(g.echoFactor(),1.6);
 g.perks.guardian=2;g.shields=1;
 close(n(g.rawDps())/n(g.baseDps()),1.2**2);
 g.shields=0;close(n(g.rawDps())/n(g.baseDps()),1);
 g.perks.precision=49;assert.equal(g.critChance(),1);
}
{
 const a=gate(),b=gate();a.random=b.random=()=>.99;b.perks.breach=2;a.shoot();b.shoot();
 close(n(b.entities[0].damage)/n(a.entities[0].damage),1.45**2);
 const c=gate();c.perks.recruit=2;c.hitGate(c.entities[0],new Huge(100));
 close(n(c.entities[0].gain),n(c.entities[0].recruitUnit)*c.entities[0].breaks*1.35**2);
 const d=fresh();d.perks.bounty=2;d.spawnEnemy(0,1,500);d.hit(d.entities[0],new Huge(10));assert.ok(n(d.troops)>24);
 const e=fresh();e.perks.blood=1;e.lose(.3,'test');assert.equal(n(e.troops),Math.floor(24*(1-.3*1.25)));
 e.shields=1;const before=e.troops.clone();e.lose(.9,'test');assert.equal(e.troops.cmp(before),0);
}
{
 const g=gate();g.random=()=>.99;g.perks.echo=1;const values=[];
 for(let i=0;i<5;i++){const before=n(g.entities[0].damage);g.shoot();values.push(n(g.entities[0].damage)-before);}
 close(values[4]/values[0],2.5);
 const a=fresh(),b=fresh();for(const g of [a,b]){g.random=()=>.99;const hp=new Huge(1e9);g.put({type:'boss',x:0,z:500,w:.9,hp,max:hp.clone(),phase:2,barrier:0});}
 b.perks.slayer=2;a.shoot();b.shoot();
 close((1e9-n(b.entities[0].hp))/(1e9-n(a.entities[0].hp)),1.45**2,1e-6);
}
{
 const g=fresh();g.spawnGate('mul',2,'mul',3,141);g.shot=100;g.step(1/60);assert.equal(n(g.troops),48);g.step(1/60);assert.equal(n(g.troops),48);
 g.reset();g.entities=[];g.weapon=10;for(let i=0;i<12;i++)g.spawnEnemy((i%3-1)*.25,1e12,400+i*20);
 g.shoot();assert.ok(g.events.find(e=>e.type==='shot').paths.length<=LIMITS.targetsPerShot);
}
for(const perk of PERKS){
 const g=fresh();g.state='won';g.offers=[perk.id];const before=g.troops.clone();
 assert.equal(g.nextStage(perk.id),true);assert.equal(g.stacks(perk.id),1);
 assert.equal(g.troops.cmp(before.mul(1.25).floor()),0);assert.equal(g.weapon,2);assert.equal(g.speed,2);
 assert.equal(g.nextStage(perk.id),false,'No duplicate reward');
 if(perk.id==='guardian')assert.equal(g.shields,1);
 if(perk.id==='frenzy')assert.equal(g.rage,12);
}
for(let seed=1;seed<=40;seed++){
 const g=new Game({},seed);g.state='won';g.perks.precision=9;g.perks.edge=1;
 const offers=[...g.rollOffers()];assert.equal(new Set(offers).size,3);assert.ok(!offers.includes('precision'));
 assert.deepEqual(g.rollOffers(),offers);assert.equal(g.nextStage('not-offered'),false);
}
{
 const a=fresh(),b=fresh();for(let i=0;i<99;i++)a.random();
 assert.deepEqual(a.rollOffers(),b.rollOffers(),'Reward RNG is independent of combat RNG');
 let crits=0;for(let i=0;i<50000;i++)if(b.random()<.1)crits++;
 assert.ok(crits>4750&&crits<5250,'Crit samples match the advertised rate');
}
{
 const g=fresh();g.reset(true);g.entities=[];g.spawnGate('weapon',0,'add',0,500);
 g.hitGate(g.entities[0],new Huge(1,100000));assert.ok(g.entities[0].breaks>100);
 assert.ok(Number.isFinite(g.entities[0].progress));assert.ok(g.events.length<=32);
}
{
 const g=fresh();g.shot=1e6;g.spawnGate('add',12,'mul',1.1,1000);g.spawnEnemy(-.51,1e12,1900,'runner');
 const runner=g.entities[2];let cleared=null,ended=null;
 for(let i=0;i<600;i++){g.step(1/60);g.events=[];const gates=g.entities.filter(o=>o.type==='gate');
  if(gates.length)assert.ok(runner.z-gates[0].z>=TIMING.gateGap-1e-7);else if(cleared===null)cleared=g.time;
  if(runner.dead){ended=g.time;break;}
 }
 assert.ok(ended-cleared>=2.6);
}

// Difficulty is invariant under every player state, including prior broken layers.
for(const stage of [1,5,15,30]){
 const a=fresh(),b=fresh();a.stage=b.stage=stage;
 b.troops=new Huge(1,300);b.weapon=999;b.speed=888;b.rage=999;b.combo=99;
 b.perks=Object.fromEntries(PERKS.map(p=>[p.id,9]));b.gateWear={add:999,weapon:999};
 for(const kind of ['add','mul','weapon','speed','shield','rage'])assert.equal(a.gateBaseHp({kind}).cmp(b.gateBaseHp({kind})),0);
 assert.equal(a.threatScale(32000,a.balance.bossGrowth).cmp(b.threatScale(32000,b.balance.bossGrowth)),0);
}
{
 const g=fresh();let previous=-1;
 for(let stage=1;stage<31;stage++){g.stage=stage;const a=g.threatScale(1,g.balance.bossGrowth);g.stage++;const b=g.threatScale(1,g.balance.bossGrowth);const rate=Math.log10(b.m/a.m)+b.e-a.e;assert.ok(rate>previous);previous=rate;}
}
{
 const g=gate();g.perks={scorch:1,catalyst:1,fracture:1,cinder:1};const o=g.entities[0];
 g.directHit(o,new Huge(100),true);assert.ok(o.burn.m);assert.equal(o.burnTime,3);assert.equal(o.fracture,1);
 assert.equal(g.activeSets().length,1);close(n(g.statusFactor(o)),1.3*1.04);
 const before=o.damage.clone();g.shot=1e6;g.step(.1);assert.ok(o.damage.cmp(before)>0);
 assert.equal(o.fracture,1,'DOT must not recursively apply on-hit effects');
 g.state='paused';const burn=o.burnTime;g.step(10);assert.equal(o.burnTime,burn);
}
{
 const g=fresh();g.perks={rupture:100,bounty:1};
 for(let i=0;i<10;i++)g.spawnEnemy(0,1,500+i);
 g.deal(g.entities[0],new Huge(100));assert.equal(g.entities.filter(o=>o.dead).length,5,'Explosion bounded and cannot retrigger itself');
 assert.ok(g.events.length<=32);
}
{
 const g=gate();g.perks={aegis:1,capacitor:1,fervor:1};g.random=()=>0;
 for(let i=0;i<120;i++)g.shoot();assert.equal(g.shields,3);assert.ok(g.rage<=12);assert.ok(g.charge<10);
 const before=g.rage;g.perks.recycler=1;g.lose(.3,'test');assert.ok(g.rage>before);
}
{
 const g=fresh();g.perks.momentum=2;for(let i=0;i<100;i++)g.gainMomentum();assert.equal(g.momentum,10);
 g.state='paused';g.step(10);assert.equal(g.momentum,10);
}
const results=[];
for(const route of ['casual','balanced','critical','gate'])for(const seed of [1,7,19]){
 const r=simulate({route,seed,stages:30});
 assert.ok(r.rows.slice(0,6).every(x=>x.state==='won'),'First six stages remain accessible');
 assert.ok(r.rows.every(x=>Number.isFinite(x.armyLog)),'All sampled progress stays finite, including builds that outgrow the fixed curve');
 results.push({route,seed,reached:r.rows.at(-1).stage,maxEntities:r.maxEntities});
}
const casual=results.filter(x=>x.route==='casual'),strong=results.filter(x=>x.route==='balanced');
assert.ok(strong.every(x=>x.reached>=casual.find(c=>c.seed===x.seed).reached),'Compare build choices within the same seed');
assert.ok(strong.some(x=>x.reached>casual.find(c=>c.seed===x.seed).reached),'Some builds outgrow the same fixed curve; clearing stage 30 is allowed');
const stress=simulate({stress:true,stages:3,seed:7});assert.ok(stress.rows.every(x=>x.state==='won'));
console.log(JSON.stringify({passed:true,results,stressStages:3},null,2));
