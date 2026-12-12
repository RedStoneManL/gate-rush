import assert from 'node:assert/strict';
import {Campaign,Huge} from '../dist/action.mjs';
const fresh=()=>{const g=new Campaign({},7);g.reset();g.entities=[];g.nextWave=1e9;return g;};
{
 const g=fresh();assert.equal(g.ownedWeapons().length,0);assert.equal(g.mainCoverage(),1);assert.equal(g.harvestGoal(),Infinity);assert.equal(g.switchMode(),false);
 g.spawnEnemy(0,1,600,'swarm');const o=g.entities[0];const before=g.coins;g.deal(o,new Huge(100));g.deal(o,new Huge(100));assert.equal(g.weaponXp,1);assert.equal(g.runEconomy.kills,1);assert.equal(g.coins,before);
 for(let i=0;i<2;i++)g.rewardKill({type:'swarm'});assert.equal(g.coins,before+1);
 const xp=g.weaponXp;g.rewardKill({type:'swarm',summoned:true});g.rewardKill({type:'volatile'});assert.equal(g.weaponXp,xp);
 g.spawnEnemy(.8,20,141,'swarm');g.targetX=-.8;g.step(.1);assert.equal(g.weaponXp,xp,'Escaped enemies grant no rewards');
}
{
 const g=fresh();g.perks={rocket:2,drone:2};g.weaponXp=g.weaponXpGoal();assert.ok(g.openLevelChoice());const offers=[...g.levelOffers],time=g.time;g.step(10);assert.equal(g.time,time);assert.equal(g.chooseLevel('not-an-offer'),false);assert.deepEqual(g.levelOffers,offers);
 const chosen=offers[0],before={...g.perks};assert.ok(g.chooseLevel(chosen));assert.equal(g.stacks(chosen),(before[chosen]||0)+1);for(const id of ['rocket','drone'])if(id!==chosen)assert.equal(g.stacks(id),2);assert.equal(g.state,'playing');assert.equal(g.chooseLevel(chosen),false);
}
{
 const g=fresh();g.state='service';g.roomType='shop';g.node={};g.coins=140;g.createService();assert.equal(g.coins,200);const stock=g.roomChoices;const p=stock[0],cash=g.coins;
 assert.ok(g.buyChoice(0));assert.equal(g.coins,cash-p.cost);assert.equal(g.stacks(p.perk),p.stacks);assert.equal(g.buyChoice(0),false);
 assert.ok(g.refreshShop());assert.equal(g.refreshShop(),false);assert.ok(g.leaveService());const troops=g.troops.clone(),weapon=g.weapon;assert.equal(g.leaveService(),false);assert.equal(g.weapon,weapon);assert.equal(g.troops.cmp(troops),0);
 g.state='service';g.roomType='shop';g.node={};g.coins=0;g.stockShop();assert.equal(g.buyChoice(0),false);
}
{
 const g=fresh();g.state='service';g.roomType='event';g.node={};g.createService();const weapon=g.weapon,speed=g.speed;const c=g.roomChoices[1];assert.equal(c.stacks,3);assert.ok(g.buyChoice(1));assert.equal(g.state,'map');assert.equal(g.buyChoice(1),false);assert.equal(g.coins,90);assert.ok(g.node.supplyClaimed);assert.ok(Math.abs(g.weapon-weapon-1-Math.log(1.6)/Math.log(1.1))<1e-8);assert.ok(Math.abs(g.speed-speed-1-Math.log(1.6)/Math.log(1.08))<1e-8);
}
{
 const g=fresh(),h=fresh();g.act=h.act=2;g.mapRow=h.mapRow=3;g.troops=new Huge(1,1000);g.perks={force:300,rocket:100};h.perks={};assert.equal(g.healthScale(80).cmp(h.healthScale(80)),0);
 const a=g.healthScale(80);g.mapRow++;assert.ok(g.healthScale(80).cmp(a)>0);
 // The same common curve applies to boss, mob and gate base HP.
 g.time=h.time=0;g.mapRow=h.mapRow;g.spawnEnemy(0,80,1800);h.spawnGate('weapon',0,'speed',0,1800);
 const ratio=g.entities[0].max.m/h.entities[0].baseHp.m*10**(g.entities[0].max.e-h.entities[0].baseHp.e);assert.ok(Math.abs(ratio-1/.35)<1e-8);
}
{
 const g=fresh();g.time=100;g.step(1/60);assert.ok(g.boss);g.bossElapsed=89.99;g.shoot=()=>{};g.fireWeapons=()=>{};g.step(.02);assert.equal(g.state,'lost');assert.match(g.lossReason,/90/);
 const h=fresh();h.perks.harvester=1;h.harvest=31;h.spawnEnemy(0,1,600,'swarm');h.deal(h.entities[0],new Huge(100));assert.equal(h.overdrive,3);
}
console.log('PASS: simple start, exact kill accounting, escape/no farming, chosen levelup/pause, shop affordability/single purchase/refresh, event and service idempotency, common fixed curve, boss timeout.');
