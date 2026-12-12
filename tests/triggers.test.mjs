import assert from 'node:assert/strict';
import {Campaign,Huge,PERKS,LIMITS} from '../dist/campaign.mjs';
const fresh=(seed=7)=>{const g=new Campaign({},seed);g.reset();g.entities=[];g.perks={};g.nextWave=200;return g;};
const target=g=>{const hp=new Huge(1e12);const o={type:'boss',x:0,z:600,w:.9,hp,max:hp.clone(),phase:2,barrier:0};g.put(o);return o;};
const numeric=h=>h.m*10**h.e;
// Precision has a useful first pick before any combo: 30.68% expected direct gain.
{
 const g=fresh(),baseline=numeric(g.dps());g.perks.precision=1;
 assert.ok(numeric(g.dps())/baseline>1.30);assert.equal(PERKS.find(p=>p.id==='precision').max,4);
 g.perks.precision=4;assert.equal(g.critChance(),1);assert.ok(g.critMultiplier()>3);
 const before=g.critMultiplier();g.focus=10;assert.ok(g.critMultiplier()>before,'Overflow keeps feedback valuable at crit cap');
}
// Whole automatic volleys share hit/crit effects; eight targets do not grant eight shields/charges.
{
 const g=fresh();g.perks={tesla:8,aegis:1,capacitor:1,fervor:1};g.random=()=>0;
 for(let i=0;i<8;i++){const o=target(g);o.z+=i*10;}
 g.fireWeapons(.1);assert.equal(g.critCount,1);assert.equal(g.charge,2);assert.equal(g.rage,.3);
}
// A -> B -> C -> persistent buff D -> stronger A: actual damage and trigger counts.
{
 const g=fresh();g.perks={spark:1,capacitor:1,cinder:1,flashover:1,feedback:1,resonance:1};g.random=()=>0;
 const o=target(g),baseChance=g.critChance();g.charge=7;
 g.directHit(o,new Huge(100),true);
 for(const id of ['spark','pulse','flashover'])assert.equal(g.procCounts[id],1,id+' can fire once in a shared chain');
 assert.ok(g.focus>=4);assert.ok(g.critChance()>baseChance);assert.ok(o.burn.m);
 assert.ok(g.chainContext===null);assert.ok(g.procWork<=LIMITS.procEvents);
 const before=g.procCounts.spark;g.tickTriggers(.1);g.directHit(o,new Huge(100),true);
 assert.equal(g.procCounts.spark,before+1,'Next attack can start a new chain');
}
// Heat is a shared periodic trigger, not a proc once per render frame or per burning enemy.
for(const dt of [1/60,1/30]){
 const g=fresh();g.perks={thermo:1,capacitor:1};g.shot=1e6;
 for(let i=0;i<20;i++){const o=target(g);g.ignite(o,new Huge(1e6));}
 let heat=0,pulses=0;for(let i=0;i<1/dt;i++){g.tickTriggers(dt);heat+=(g.procCounts.heat||0);pulses+=(g.procCounts.pulse||0);g.procCounts={};}
 assert.equal(heat,2);assert.ok(pulses<=1);
}
// DOT never pretends to be a fresh hit, and pause freezes every feedback timer.
{
 const g=fresh();g.perks={flashover:1,cinder:1,resonance:1};g.random=()=>0;const o=target(g);
 g.ignite(o,new Huge(10000));g.trigger({type:'discharge',target:o});
 assert.equal(numeric(o.burn),6500,'Consuming stored burn cannot recursively refill the same reservoir');
}
{
 const g=fresh();g.perks={cinder:1,fracture:1,feedback:1};const o=target(g);
 g.directHit(o,new Huge(100),false);g.shot=1e6;g.step(.1);assert.equal(o.fracture,1);
 g.focus=8;g.focusClock=3;g.state='paused';g.step(100);assert.equal(g.focus,8);assert.equal(g.focusClock,3);
}
// Crit -> shield -> discharge uses the same trigger system, and respects the cooldown.
{
 const g=fresh();g.perks={aegis:1,shieldcoil:1,recycler:1};const o=target(g);g.critCount=11;
 g.directHit(o,new Huge(100),true);assert.equal(g.shields,1);assert.equal(g.procCounts.shieldcoil,1);assert.ok(g.rage>=1);
 g.lose(.3,'test');assert.equal(g.procCounts.shieldcoil,1);assert.equal(g.shields,0);
}
// A huge gate break is one resource event, not a loop over number of layers.
{
 const g=fresh();g.perks={capacitor:1,cinder:1,resonance:1,feedback:1};const o=target(g);
 for(let i=0;i<60;i++)g.step(1/60);
 const reported=Object.values(g.lastDamageBy).reduce((sum,d)=>sum.add(d),new Huge());
 assert.ok(Math.abs(numeric(reported)-numeric(g.measuredDps))<1e-7,'DPS source totals match the total');
 const lost=o.max.sub(o.hp),tracked=g.measuredDps.add(g.recentDamage);
 assert.ok(Math.abs(numeric(lost)-numeric(tracked))<.01,'Actual HP loss matches measured damage without nested double counting');
}
{
 const g=fresh();g.perks={salvage:1,capacitor:1};g.spawnGate('weapon',0,'speed',0,700);
 g.hitGate(g.entities[0],new Huge(1,100000));assert.equal(g.procCounts.salvage,1);assert.equal(g.charge,3);
 assert.ok(g.entities[0].breaks>100);assert.ok(g.procWork<=LIMITS.procEvents);
}
// Proc chains do not bypass gates or repeatedly explode a kill chain.
{
 const g=fresh();g.perks={spark:1,rupture:1,resonance:1};g.random=()=>0;
 g.spawnGate('add',0,'mul',1.1,400);g.spawnEnemy(0,100,1000);const o=g.entities[2];
 g.directHit(g.entities[0],new Huge(1000),true);assert.equal(o.hp.cmp(o.max),0);
}
// Max-density, huge-number stress: fixed queue/entity limits, stable state, no dropped procs.
{
 const g=fresh();g.troops=new Huge(2.4,1001);g.perks=Object.fromEntries(PERKS.map(p=>[p.id,p.max||3]));
 for(let i=0;i<LIMITS.entities;i++){const o=target(g);o.hp=new Huge(1,1015);o.max=o.hp.clone();o.z=600+i*10;}
 const begin=performance.now();
 for(let i=0;i<600;i++){g.step(1/60);g.events=[];assert.ok(g.procWork<=LIMITS.procPerStep);assert.ok(g.entities.length<=LIMITS.entities);}
 assert.equal(g.procDropped,0);assert.ok(Number.isFinite(g.measuredDps.m));
 assert.equal(g.state,'playing','Stress fixture must stay alive for the full 600 steps');assert.ok(g.time>9.9);
 console.log(JSON.stringify({stressSteps:600,cpuMilliseconds:Math.round(performance.now()-begin),maxEventsPerStep:g.procPeak,queueBudget:LIMITS.procEvents,dropped:g.procDropped}));
}
console.log('PASS: trigger chains, feedback, weapon parity, DOT isolation, shield loop, gate batches and bounded stress.');
