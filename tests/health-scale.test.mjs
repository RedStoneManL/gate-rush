import assert from 'node:assert/strict';
import {Game,Huge} from '../dist/engine.mjs';
const log=h=>Math.log10(h.m)+h.e;
// Compare real spawn paths, not merely the shared helper's return value.
for(const stress of [false,true])for(const stage of [1,2,5,10,20,50,100]){
 const g=new Game({},7);g.reset(stress);g.stage=stage;g.entities=[];
 g.weapon=888;g.speed=999;g.troops=new Huge(1,600);g.gateWear={weapon:10000,speed:10000};g.perks={force:99,breach:99};
 g.spawnGate('weapon',0,'speed',0,500);g.spawnEnemy(0,450,800);
 const gate=g.entities[0],speed=g.entities[1],enemy=g.entities[2];
 assert.ok(Math.abs(log(gate.baseHp)-log(enemy.max)-Math.log10(80/450))<1e-8);
 assert.equal(gate.baseHp.cmp(speed.baseHp),0);
 assert.equal(g.gateState(gate).breaks,0);assert.ok(g.gateSub(gate).startsWith('第1层'));
 g.entities=[];g.time=100;g.nextWave=200;g.step(1/60);
 assert.ok(g.boss);assert.ok(Math.abs(log(g.boss.max)-log(enemy.max)-Math.log10(32000/450))<1e-8);
}
console.log('PASS: real gate/enemy/boss spawns share one multiplier across 100 stages, stress mode and extreme builds.');
