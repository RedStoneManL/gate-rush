import assert from 'node:assert/strict';
import {Game,Huge} from '../dist/engine.mjs';
const value=h=>h.m*10**h.e;
const close=(a,b)=>assert.ok(Math.abs(a-b)<Math.max(1,Math.abs(b))*1e-7,`${a} != ${b}`);
const fresh=()=>{const g=new Game({},7);g.reset();g.entities=[];g.spawnGate('weapon',0,'speed',0,900);g.x=-.51;g.random=()=>.99;return g;};
for(const kind of ['add','mul','weapon','speed','shield','rage']){
 const g=fresh(),o=g.entities[0];o.kind=kind;o.baseHp=g.healthScale({add:24,mul:60,weapon:80,speed:80,shield:95,rage:55}[kind]);
 const base=value(o.baseHp);let total=0;
 for(let k=1;k<=100;k++){
  const hp=base*(1+.15*(k-1));total+=hp;
  close(value(g.gateCumulative(o,k)),total);
  const below=g.gateState(o,new Huge(total-hp*.1)),above=g.gateState(o,new Huge(total+hp*.1));
  assert.equal(below.breaks,k-1);assert.equal(above.breaks,k);
  close(below.progress,.9);close(value(above.hp),base*(1+.15*k));
 }
}
// A large increase in damage must actually produce substantially more layers/rewards.
{
 const g=fresh(),o=g.entities[0];const rows=[100,300,1000].map(q=>g.gateState(o,o.baseHp.mul(q)).breaks);
 assert.deepEqual(rows,[30,57,109]);
 for(const multiplier of [1,3,10]){
  const run=fresh();run.troops=run.troops.mul(multiplier);
  for(let i=0;i<50;i++){run.tickTriggers(.1);run.shoot();}
  const gate=run.entities[0];assert.ok(gate.breaks>=(multiplier===1?5:multiplier===3?12:28));
  const before=run.damageFactor(),boost=run.gateMultiplier(gate);run.applyGate(gate);
  close(value(run.damageFactor())/value(before),value(boost));
 }
}
// More than JS's integer range still has a Huge layer count and uncapped damage rewards.
for(const kind of ['weapon','speed','add','mul','shield','rage']){
 const g=fresh(),o=g.entities[0];o.kind=kind;o.value=kind==='mul'?1.1:0;
 g.hitGate(o,new Huge(1,100000));assert.ok(o.layers.e>49000);assert.ok(o.hp.m>0);
 assert.ok(Number.isFinite(o.progress));assert.ok(g.gateSub(o).includes('e'));
 g.applyGate(o);assert.ok(Number.isFinite(g.damageFactor().e));assert.ok(Number.isFinite(g.speedFactor().e));
 assert.ok(Number.isFinite(g.shields));assert.ok(Number.isFinite(g.rage));
 if(kind==='weapon')assert.ok(g.damageFactor().e>49000);
 if(kind==='speed')assert.ok(g.speedFactor().e>49000);
}
console.log('PASS: linear per-layer HP, independent cumulative sums, build separation, actual gate multipliers and extreme layer counts.');
