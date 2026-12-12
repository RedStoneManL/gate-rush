import assert from 'node:assert/strict';
import {Campaign,Huge,PERKS,WEAPONS,LIMITS} from '../dist/campaign.mjs';
import {steer} from './balance-audit.mjs';
const fresh=()=>{const g=new Campaign({},7);g.reset();g.entities=[];g.nextWave=200;return g;};
// Map edges, service state isolation, no repeated purchases, seeded topology.
{
 const a=fresh(),b=fresh();assert.deepEqual(a.route,b.route);a.state='map';
 assert.equal(a.selectNode(a.route[3][0].id),false);
 const shop=a.route[1].find(n=>n.type==='shop');assert.ok(a.selectNode(shop.id));assert.equal(a.state,'service');
 const time=a.time;a.step(20);assert.equal(a.time,time);
 a.coins=100;assert.ok(a.buyChoice(0));const coins=a.coins;assert.equal(a.buyChoice(0),false);assert.equal(a.coins,coins);
 a.leaveService();assert.equal(a.state,'map');assert.ok(a.route[2].some(n=>a.reachable(n)));
}
{
 const g=fresh();g.state='map';const n=g.route[1].find(n=>n.type==='event');g.selectNode(n.id);
 g.roomChoices=[{kind:'trade',title:'test',cost:0}];g.troops=new Huge(1);assert.equal(g.buyChoice(0),false);
 g.coins=0;g.roomChoices=[{kind:'perk',perk:'force',cost:65}];assert.equal(g.buyChoice(0),false);
}
// Slots and upgrade rewards are shared with the standard reward state machine.
{
 const g=fresh();for(const w of WEAPONS.slice(0,4))g.perks[w.id]=1;
 const offered=g.rewardCatalog();assert.equal(offered.filter(p=>WEAPONS.some(w=>w.id===p.id)).length,4);
 g.state='won';g.offers=['drone','force','edge'];g.roomType='elite';assert.ok(g.nextStage('drone'));assert.equal(g.stacks('drone'),3);assert.equal(g.nextStage('drone'),false);
}
// New weapons hit the intended sets, evolve, retain fixed work and never shoot through gates.
for(const w of WEAPONS){
 const g=fresh();g.perks={[w.id]:8,scorch:1,cinder:1};g.x=0;
 for(let i=0;i<12;i++)g.spawnEnemy((i%3-1)*.2,1e8,400+i*40);
 g.fireWeapons(.1);assert.ok(g.entities.some(o=>o.hp.cmp(o.max)<0),w.id);
 assert.ok(g.weaponFX.length<=16);assert.ok(g.weaponFX.every(f=>f.paths.length<=8));
 const blocked=fresh();blocked.perks={[w.id]:20};blocked.spawnGate('add',1,'mul',1.1,300);blocked.spawnEnemy(0,100,600);blocked.fireWeapons(.1);assert.equal(blocked.entities[2].hp.cmp(blocked.entities[2].max),0);
}
{
 const g=fresh();g.spawnEnemy(0,1,600,'splitter');g.deal(g.entities[0],new Huge(1e5));assert.equal(g.entities.filter(o=>o.type==='shard').length,2);
 for(const o of [...g.entities])if(o.type==='shard')g.deal(o,new Huge(1e5));assert.equal(g.entities.length,3);
 const before=g.troops.clone();g.addHazard([0],'test');g.state='paused';g.step(2);assert.equal(g.troops.cmp(before),0);g.state='playing';
 g.tickWorld(.5);assert.equal(g.troops.cmp(before),0);g.x=.8;g.tickWorld(1);assert.equal(g.troops.cmp(before),0);
 g.addHazard([0],'test');g.x=0;g.tickWorld(2);assert.ok(g.troops.cmp(before)<0);
}
{
 const g=fresh();g.act=3;g.roomType='boss';g.state='won';g.offers=['force'];assert.ok(g.nextStage('force'));assert.equal(g.state,'cleared');assert.equal(g.act,4);assert.ok(g.continueEndless());assert.equal(g.state,'map');assert.equal(g.cycle(),2);
 const damage=g.healthScale(450);g.perks.force=100;g.troops=new Huge(1,1000);assert.equal(g.healthScale(450).cmp(damage),0);
}
// Three entire regions, with realistic controls. The simulator does not grant resources or damage.
const reports=[];
for(const seed of [1,7,19]){
 const g=new Campaign({},seed);g.reset();let steps=0,peak=0,wins=0;
 while(steps++<30*170*60&&g.state!=='lost'&&g.state!=='cleared'){
  if(g.state==='map'){
   const available=g.route.flat().filter(n=>g.reachable(n));assert.ok(available.length);
   const node=available.find(n=>n.type==='battle')||available.find(n=>n.type==='rest')||available[0];assert.ok(g.selectNode(node.id));
  }else if(g.state==='service'){
   const i=g.roomChoices.findIndex(c=>!c.sold&&c.cost<=g.coins);if(i>=0)g.buyChoice(i);if(g.state==='service')g.leaveService();
  }else if(g.state==='won'){
   wins++;assert.ok(g.nextStage(g.offers.find(id=>WEAPONS.some(w=>w.id===id))||g.offers[0]));
  }else{
   steer(g,'balanced');if(g.hazards.length)g.targetX=[-.8,0,.8].find(x=>g.hazards.every(h=>h.lanes.every(l=>Math.abs(l-x)>h.width+.05)))??0;
   g.step(1/60);g.events=[];if(g.time>170)break;
  }
  peak=Math.max(peak,g.entities.length);assert.ok(g.entities.length<=LIMITS.entities);assert.ok(g.weaponFX.length<=16);assert.ok(Number.isFinite(g.troops.m));
 }
 reports.push({seed,state:g.state,act:g.act,stage:g.stage,wins,peak});assert.equal(g.state,'cleared','A sampled build clears all three regions');
 assert.ok(wins>=6,'Early progression must support the survivor loop');
 assert.ok(g.continueEndless());const next=g.route[0][1];assert.ok(g.selectNode(next.id));
 for(let i=0;i<170*60&&g.state==='playing';i++){steer(g,'balanced');g.step(1/60);g.events=[];assert.ok(g.entities.length<=LIMITS.entities);}
 assert.equal(g.state,'won','Endless entry must actually run a combat and resolve');
}
for(const roomType of ['battle','elite','boss'])for(const stage of [1,20,100]){
 const g=fresh();g.roomType=roomType;g.stage=stage;g.spawnGate('weapon',0,'speed',0);g.spawnEnemy(0,450);
 const ratioLog=Math.log10(g.entities[0].baseHp.m/g.entities[2].max.m)+g.entities[0].baseHp.e-g.entities[2].max.e;
 assert.ok(Math.abs(ratioLog-Math.log10(80/450))<1e-8);
 g.entities=[];g.time=100;g.step(1/60);assert.equal(g.boss.max.cmp(g.healthScale(g.bossBaseHp())),0);
}
{
 const g=new Campaign({},7);g.reset(true);g.perks.tesla=100;g.perks.rocket=100;g.perks.flame=100;
 g.entities=[];for(let i=0;i<48;i++)g.spawnEnemy((i%3-1)*.6,450,500+i*10);
 for(let i=0;i<600;i++){g.step(1/60);g.events=[];assert.ok(g.entities.length<=48);assert.ok(g.weaponFX.length<=16);}
 assert.ok(Number.isFinite(g.troops.m));
}
console.log(JSON.stringify({passed:true,reports},null,2));
