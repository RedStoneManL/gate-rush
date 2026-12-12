import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Campaign,Huge,LIMITS} from '../dist/overkill.mjs';

// Synthetic, repeatable CPU-only logic benchmark. No Canvas, GPU or browser FPS claims.
const configurations=[
 {name:'basic_rifle',stress:false,perks:{},weapon:1,speed:1},
 {name:'four_weapons_and_triggers',stress:false,weapon:24,speed:24,perks:{rocket:8,tesla:8,flame:8,rail:8,precision:4,edge:4,force:8,rapid:8,piercing:8,cinder:4,scorch:4,thermo:4,afterglow:4,capacitor:4,spark:8,resonance:4,feedback:4,salvage:4,rupture:4,aegis:4,recycler:4,harvester:5}},
 {name:'four_weapons_and_triggers_1e1000',stress:true,weapon:24,speed:24,perks:{rocket:8,tesla:8,flame:8,rail:8,precision:4,edge:4,force:8,rapid:8,piercing:8,cinder:4,scorch:4,thermo:4,afterglow:4,capacitor:4,spark:8,resonance:4,feedback:4,salvage:4,rupture:4,aegis:4,recycler:4,harvester:5}}
];
function simulate(config){
 const g=new Campaign({},73);g.reset(config.stress);g.entities=[];g.time=66;g.nextWave=1e9;g.perks={...config.perks};g.weapon=config.weapon;g.speed=config.speed;
 const max=g.healthScale(g.bossBaseHp()),boss={type:'boss',name:'Benchmark',x:0,z:740,w:.9,hp:max.clone(),max,phase:0,barrier:0,flash:0};g.boss=boss;g.entities.push(boss);
 for(let phase=0;phase<3;phase++){boss.barrier=0;g.deal(boss,max.mul(2));}
 assert.equal(g.state,'won');assert.ok(g.startOverkill());
 const timings=[];let steps=0;
 while(g.overkill?.active&&steps++<600){
  g.targetX=Math.sin(g.overkill.elapsed*1.7)*.7;
  const start=performance.now();g.step(1/60);timings.push(performance.now()-start);g.events.length=0;
 }
 assert.ok(steps<600);assert.equal(g.state,'won');assert.equal(g.lastOverkill.spawned,336);assert.equal(g.lastOverkill.spawnDropped,0);assert.ok(g.lastOverkill.peakEntities<=LIMITS.entities);
 const result=g.lastOverkill;
 return {timings,metrics:{steps:timings.length,seconds:result.elapsed,peakEntities:result.peakEntities,spawned:result.spawned,spawnDropped:result.spawnDropped,procDropped:result.procDropped,score:result.damage.format(),ratio:g.overkillRatio().format(),kills:result.kills}};
}
const reports=[];
for(const config of configurations){
 simulate(config); // Warm the same logic before collecting three deterministic repetitions.
 const samples=[];let expected;
 for(let i=0;i<3;i++){
  const {timings,metrics}=simulate(config);if(expected)assert.deepEqual(metrics,expected,'Identical seeds and input must produce identical bonus metrics');expected=metrics;samples.push(...timings);
 }
 const sorted=[...samples].sort((a,b)=>a-b),sum=samples.reduce((a,b)=>a+b,0);
 reports.push({name:config.name,stress:config.stress,repetitions:3,...expected,meanCpuMsPerStep:+(sum/samples.length).toFixed(4),p95CpuMsPerStep:+sorted[Math.floor(sorted.length*.95)].toFixed(4),maxCpuMsPerStep:+sorted.at(-1).toFixed(4)});
}
const report={scope:'Synthetic complete nine-second overkill phases; logic CPU only, excludes rendering/GPU/browser overhead. One unmeasured warmup and three measured repetitions per configuration. Initial overflow is produced by a fixed synthetic boss defeat, not a natural-build outcome.',node:process.version,seed:73,logicHz:60,entityBudget:LIMITS.entities,results:reports};
fs.mkdirSync('reports',{recursive:true});fs.writeFileSync('reports/v16-overkill-performance.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
