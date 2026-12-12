import assert from 'node:assert/strict';
import {firepowerProfile} from '../dist/firepower-view.mjs';
import {Campaign,Huge} from '../dist/overkill.mjs';

// The initial volley stays simple. Purchased army growth becomes visible without
// one projectile per soldier or exponent-sized allocations.
for(const [troops,lanes]of [[24,1],[48,2],[240,3],[2400,5],[24000,7]]){
 const p=firepowerProfile(new Huge(troops));assert.equal(p.lanes,lanes,`${troops} troops`);
 assert.equal(p.muzzleWidth,(lanes-1)*14);
 assert.ok(p.width>=1.8&&p.width<=3.1);assert.ok(p.alpha>=.72&&p.alpha<=.94);
 const low=firepowerProfile(new Huge(troops),{low:true});assert.equal(low.lanes,Math.min(4,lanes));
 assert.equal(low.level,p.level,'Power-saving changes visual budget, not the measured army growth');
}
{
 let before=firepowerProfile(new Huge(1));
 for(const troops of [12,24,36,48,72,120,240,480,1200,2400,12000,24000,240000]){
  const next=firepowerProfile(new Huge(troops));
  for(const key of ['level','lanes','width','muzzleWidth','alpha'])assert.ok(next[key]>=before[key],key);
  before=next;
 }
 const start=firepowerProfile(new Huge(24)),upgraded=firepowerProfile(new Huge(24),{weapon:25,speed:11});
 assert.equal(start.lanes,upgraded.lanes,'Power/speed do not create army lanes');
 assert.ok(upgraded.width>start.width);assert.ok(upgraded.cadence>start.cadence);
 assert.equal(start.cadence,8);assert.ok(upgraded.cadence<20);
}

// Huge-number and malformed inputs always produce bounded finite geometry. The
// helper accepts plain snapshots and never imports or draws from any RNG.
{
 const originalRandom=Math.random;Math.random=()=>{throw Error('Presentation profile must not roll RNG');};
 try{
  for(const troops of [new Huge(1,1000),new Huge(9,1000000),Object.freeze({m:1,e:Number.MAX_VALUE}),null,{},NaN,Infinity]){
   for(const low of [false,true]){
    const p=firepowerProfile(troops,Object.freeze({low,weapon:1e300,speed:1e300}));
    assert.ok(Object.values(p).every(Number.isFinite));assert.ok(p.lanes>=1&&p.lanes<=(low?4:7));
    assert.ok(p.width<=3.1);assert.ok(p.cadence>=8&&p.cadence<=20);assert.ok(p.muzzleWidth<=84);
   }
  }
  const army=Object.freeze({m:2.4,e:1001}),options=Object.freeze({weapon:20,speed:12});
  assert.deepEqual(firepowerProfile(army,options),firepowerProfile(army,options));
 }finally{Math.random=originalRandom;}
}

// Verify the real rifle, not merely its formula: all other factors fixed, a
// tenfold army removes tenfold HP. Visual lanes are not free target coverage.
const proof=[];
for(const troops of [new Huge(24),new Huge(240),new Huge(2400),new Huge(24000),new Huge(1,1000)]){
 const g=new Campaign({},7);g.reset();g.entities=[];g.perks={};g.troops=troops.clone();g.nextWave=1e9;g.random=()=>1;
 const hp=troops.e>100?new Huge(1,1006):new Huge(1e9);
 const target={type:'swarm',x:0,z:500,w:.2,hp:hp.clone(),max:hp.clone(),barrier:0};g.put(target);
 const neighbor={...target,z:510,hp:hp.clone(),max:hp.clone()};g.put(neighbor);
 const before=JSON.stringify(g);firepowerProfile(g.troops,{weapon:g.weapon,speed:g.speed});
 assert.equal(JSON.stringify(g),before,'Calculating presentation does not mutate Game');
 g.shoot();const lost=hp.sub(target.hp),expected=troops.mul(.6);
 const ratio=lost.m/expected.m*10**(lost.e-expected.e);
 assert.ok(Math.abs(ratio-1)<1e-7,'Actual HP loss scales with army size, including Huge armies');
 assert.equal(g.mainCoverage(),1);assert.equal(g.events.find(e=>e.type==='shot').paths.length,1);
 assert.equal(neighbor.hp.cmp(hp),0,'Decorative lanes cannot grant purchased piercing/scatter coverage');
 proof.push({troops:troops.format(),actualDamage:lost.e<10?Number((lost.m*10**lost.e).toFixed(6)):lost.format(),visualLanes:firepowerProfile(troops).lanes,actualTargets:1});
}
console.log(JSON.stringify({actualRifleDamage:proof}));
console.log('PASS: gradual bounded army salvos, power/speed presentation, huge-number/RNG purity, actual troop damage scaling and unchanged one-target coverage.');
