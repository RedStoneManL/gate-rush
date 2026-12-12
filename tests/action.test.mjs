import assert from 'node:assert/strict';
import {steer,choose} from './v14-journey.mjs';
import {Campaign,Huge,LIMITS} from '../dist/action.mjs';
const fresh=()=>{const g=new Campaign({},19);g.reset();g.entities=[];g.nextWave=1e9;g.perks={};g.events=[];g.random=()=>.99;return g;};
const value=n=>n.m*10**n.e;
{
 const g=fresh();g.perks.piercing=1;for(const [x,z] of [[0,500],[0,900],[0,1300],[.65,900]])g.spawnEnemy(x,1e5,z);
 g.shoot();assert.equal(g.entities.filter(o=>o.hp.cmp(o.max)<0).length,3,'Rail rewards lining up a column');
}
{
 const damageAt=z=>{const g=fresh();g.fireMode='scatter';g.spawnEnemy(0,1e5,z);const o=g.entities[0];g.shoot();return value(o.max.sub(o.hp));};
 assert.ok(damageAt(350)>damageAt(1400)*3,'Close scatter deals meaningfully higher damage');
 const g=fresh();g.spawnEnemy(0,1e5,600,'bulwark');const o=g.entities[0];g.deal(o,new Huge(100));assert.ok(Math.abs(value(o.max.sub(o.hp))-30)<1e-7);
 g.x=.28;g.deal(o,new Huge(100));assert.ok(Math.abs(value(o.max.sub(o.hp))-130)<1e-7,'Side edge bypasses frontal shield');
}
{
 const g=fresh(),n=g.troops.clone();assert.ok(g.dash(1));assert.equal(g.dash(-1),false);g.lose(.3,'test');assert.equal(g.troops.cmp(n),0);
 for(let i=0;i<14;i++)g.step(1/60);assert.ok(g.x>.6);g.lose(.3,'test');assert.ok(g.troops.cmp(n)<0,'Invulnerability ends with the dash');
 g.state='paused';const cooldown=g.dashCooldown;g.step(5);assert.equal(g.dashCooldown,cooldown);assert.equal(g.dash(1),false);
 g.state='playing';for(let i=0;i<180;i++)g.step(1/60);assert.ok(g.dash(-1));
}
{
 const g=fresh();g.spawnGate('weapon',0,'speed',0,1850);const gate=g.entities[0];g.x=gate.x;g.shoot();const a=value(gate.damage);gate.damage=new Huge();
 g.x=g.nodeX(gate);g.shoot();assert.ok(Math.abs(value(gate.damage)/a-1.8)<1e-7);assert.equal(g.actionStats.nodes,1);
 g.perks={drone:1};g.spawnEnemy(0,1e5,2100);const enemy=g.entities[2],before=gate.damage.clone();g.fireWeapons(.1);assert.ok(gate.damage.cmp(before)>0);assert.equal(enemy.hp.cmp(enemy.max),0);
 let time=0;while(g.entities.includes(gate)&&time<4){g.step(1/60);time+=1/60;}assert.ok(time<3.1&&time>2.5,'Gate window is short but hittable');
}
{
 const g=fresh();g.spawnEnemy(.65,200,1000,'charger');const c=g.entities[0];g.x=-.4;g.tickWorld(.01);assert.equal(c.aimX,-.4);g.x=.6;g.tickWorld(1.2);assert.equal(c.x,-.4,'Charge aims at the locked position');
 g.spawnEnemy(-.4,100,960);g.tickWorld(.01);assert.ok(g.entities[1].dead,'Charge can kill enemies');assert.equal(g.actionStats.rams,1);
}
{
 const g=fresh();g.spawnEnemy(0,70,600,'volatile');g.spawnEnemy(.2,70,700,'volatile');g.spawnEnemy(.3,200,850);
 g.deal(g.entities[0],new Huge(100));g.drainBlasts();assert.ok(g.entities.every(o=>o.dead));assert.equal(g.actionStats.blasts,2);assert.equal(g.blastQueue.length,0);
}
{
 const g=fresh();g.stage=10;const hp=g.healthScale(80);g.troops=new Huge(1,1000);g.perks={force:500,drone:100};assert.equal(hp.cmp(g.healthScale(80)),0);
}
// Actual new campaign, no injected damage or resources. A player-like controller.
const reports=[];
for(const seed of [1,7,19]){
 const g=new Campaign({},seed);g.reset();let peak=0,frames=0;
 while(['playing','levelup'].includes(g.state)&&frames++<180*60){
  if(g.state==='levelup'){g.chooseLevel(choose(g.levelOffers,'ballistic'));continue;}
  const incoming=g.entities.filter(o=>!o.dead&&o.z>=170&&o.z<1860).sort((a,b)=>a.z-b.z);
  const gate=incoming.find(o=>o.type==='gate');const target=incoming[0];
  if(gate&&target===gate)g.targetX=g.nodeX(gate);
  else if(target){g.targetX=target.x+(target.type==='bulwark'?.28:0);g.fireMode=g.stacks('scatter')&&target.z<800?'scatter':'rail';}
  if(g.warning)g.targetX=[-.8,0,.8].find(x=>g.warning.lanes.every(l=>Math.abs(l-x)>g.warning.width+.1))??0;
  for(const c of incoming)if(c.type==='charger'&&c.ramState==='rush'&&c.z<650&&Math.abs(c.x-g.x)<.3){g.targetX=c.x>0?-.6:.6;if(g.dashCooldown<=0)g.dash(g.targetX>g.x?1:-1);}
  g.step(1/60);g.events=[];peak=Math.max(peak,g.entities.length);
  assert.ok(g.entities.length<=LIMITS.entities);assert.ok(g.actionFX.length<=16);assert.ok(g.blastQueue.length<=LIMITS.entities);
 }
 reports.push({seed,state:g.state,seconds:Math.round(g.time),peak,stats:g.actionStats});assert.equal(g.state,'won','A fresh run must be playable');
}
console.log(JSON.stringify(reports));
console.log('PASS: alignment, scatter distance, shield flanks, dash cooldown/invulnerability, gate node + auto fire + duration, locked charge, explosive chains, fixed curve, three fresh first-stage runs.');
