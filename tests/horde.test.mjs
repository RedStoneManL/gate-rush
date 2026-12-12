import assert from 'node:assert/strict';
import {Campaign,Huge,LIMITS} from '../dist/action.mjs';
const fresh=()=>{const g=new Campaign({},91);g.reset();g.entities=[];g.events=[];g.nextWave=1e9;return g;};
{
 const g=fresh();g.spawnWave();const early=g.entities.filter(o=>o.type==='swarm').length;assert.ok(early<=18,'Simple start must not require free AoE');
 g.entities=[];g.time=45;g.spawnWave();assert.ok(g.entities.filter(o=>o.type==='swarm').length>early);
 const h=fresh();h.time=45;h.wave=1;h.troops=new Huge(1,1000);h.perks.force=100;h.spawnWave();
 assert.deepEqual(h.entities.map(o=>[o.x,o.z,o.max.m,o.max.e]),g.entities.map(o=>[o.x,o.z,o.max.m,o.max.e]));
}
{
 const run=level=>{const g=fresh();g.perks={rocket:level};g.random=()=>.99;
 for(let row=0;row<6;row++)for(let col=0;col<9;col++)g.spawnEnemy((col-4)*.19,1e5,600+row*110,'swarm');
 g.fireWeapons(.1);return g.entities.filter(o=>o.hp.cmp(o.max)<0).length;};
 assert.ok(run(8)>run(1));assert.ok(run(8)>8);
}
{
 const g=fresh();g.perks={afterglow:1,cinder:1};g.spawnEnemy(0,1,800,'swarm');g.spawnEnemy(.3,1,850,'swarm');
 g.ignite(g.entities[0],new Huge(1));g.deal(g.entities[0],new Huge(5));assert.equal(g.blastQueue.length,1);g.drainBlasts();assert.ok(g.entities[1].dead);
}
{
 const g=fresh();g.perks.harvester=1;g.harvest=31;g.spawnEnemy(0,1,600,'swarm');g.deal(g.entities[0],new Huge(10));assert.equal(g.overdrive,3);assert.equal(g.hordeStats.pulses,1);
 g.state='paused';g.step(1);assert.equal(g.overdrive,3);g.state='playing';g.lose(.025,'test');const n=g.troops.clone();g.lose(.025,'test');assert.equal(n.cmp(g.troops),0);
}
{
 const g=fresh();g.spawnGate('weapon',0,'mul',1.15,800);const o=g.entities[0];g.hitGate(o,g.healthScale(1e8));const a=g.gateMultiplier(o);g.hitGate(o,g.healthScale(1e9));assert.ok(g.gateMultiplier(o).cmp(a)>0);assert.ok(g.gateLayers(o).cmp(new Huge(3))>0);
 g.state='won';g.roomType='elite';g.offers=['afterglow','wideband','harvester'];assert.ok(g.nextStage('afterglow'));assert.equal(g.stacks('afterglow'),2);
}
{
 const g=fresh();g.spawnGate('add',5,'mul',1.1,600);g.spawnEnemy(0,1,900,'swarm');g.blastQueue.push({x:0,z:450,max:new Huge(1e6),pulse:true});g.drainBlasts();assert.ok(!g.entities[2].dead);
}
{
 const g=fresh();g.perks={afterglow:2,cinder:2};
 for(let i=0;i<240;i++){g.spawnEnemy((i%16-8)*.09,2,500+Math.floor(i/16)*45,i%6===0?'volatile':'swarm');g.ignite(g.entities.at(-1),new Huge(1));}
 g.deal(g.entities[0],new Huge(10));let frames=0;
 while(g.blastQueue.length&&frames++<120){g.procWork=0;g.drainBlasts();assert.ok(g.blastQueue.length<=256);assert.ok(g.actionFX.length<=16);}
 assert.ok(frames<120);assert.ok(g.kills>100,'Dense chain propagates without recursive stack growth');
}
const report={};
for(const stress of [false,true]){
 const g=fresh();g.reset(stress);g.entities=[];g.nextWave=1e9;g.shields=1e6;g.perks={rocket:8,tesla:8,flame:8,blade:8,cinder:2,afterglow:2,spark:2,capacitor:2,resonance:1,feedback:2};
 for(let i=0;i<LIMITS.entities;i++)g.spawnEnemy((i%20-9.5)*.08,1e12,400+Math.floor(i/20)*80,'swarm');
 const start=performance.now();let peak=0;
 for(let i=0;i<600;i++){
  for(const o of g.entities)o.z=400+((o.z+9)%1100);
  g.step(1/60);if(g.state==='levelup')g.chooseLevel(g.levelOffers[0]);g.events=[];peak=Math.max(peak,g.procWork);
  assert.ok(g.entities.length<=240);assert.ok(g.actionFX.length<=16);assert.ok(g.soulFX.length<=48);assert.ok(g.procWork<=LIMITS.procPerStep);
  assert.ok(Number.isFinite(g.dps().m)&&Number.isFinite(g.dps().e));
 }
 report[stress?'10^1000':'normal']={msPerLogicStep:+((performance.now()-start)/600).toFixed(3),peakProcWork:peak,actors:g.entities.length,procDropped:g.procDropped};
}
console.log(JSON.stringify(report));
console.log('PASS: horde density, fixed curves, AoE growth, burn-death chain, harvest, contact grace, elite perks, uncapped gate rewards, gate isolation, 240 actors + four weapons + large-number stress.');
