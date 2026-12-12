import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {steer, choose} from './v14-journey.mjs';

// This is presentation non-interference, not a balance or browser-FPS test.
// Pin V17 and materialize its feedback producer too; the old side cannot accidentally use new metadata hooks.
const baselineCommit='51048c647a5c9ad0f30aa58e3dbcb555a7df3ae7';
const root=fileURLToPath(new URL('../',import.meta.url));
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'gaterush-v17-feedback-'));
const dt=1/60;
const strongPerks={rocket:8,tesla:8,flame:8,rail:8,precision:4,edge:4,force:8,rapid:8,piercing:8,cinder:4,scorch:4,thermo:4,afterglow:4,flashover:4,capacitor:4,spark:8,resonance:4,feedback:4,salvage:4,rupture:4,aegis:4,recycler:4,harvester:5};
const fullState=g=>JSON.stringify(g,(_key,value)=>value instanceof Set?{set:[...value]}:value instanceof Map?{map:[...value]}:typeof value==='number'&&!Number.isFinite(value)?String(value):value);
const round=n=>+n.toFixed(5);

try{
 for(const file of ['engine.mjs','campaign.mjs','action.mjs','overkill.mjs','feedback-data.mjs']){
  const bytes=execFileSync('git',['show',`${baselineCommit}:dist/${file}`],{cwd:root,maxBuffer:2**20});
  fs.writeFileSync(path.join(temporary,file),bytes);
 }
 const old=await import(pathToFileURL(path.join(temporary,'overkill.mjs')));
 const current=await import('../dist/overkill.mjs');
 const {drainFeedback,feedbackStats}=await import('../dist/feedback-data.mjs');
 const results=[];
 function assertSame(a,b,label){assert.equal(fullState(b),fullState(a),label+' — complete enumerable simulation state changed');}
 function metrics(g){return {state:g.state,stage:g.stage,kills:g.kills,coins:g.coins,combatSeed:g.combatSeed,offerSeed:g.offerSeed,mapSeed:g.mapSeed,troops:{m:g.troops.m,e:g.troops.e},procDropped:g.procDropped,overkill:g.lastOverkill?{damage:{m:g.lastOverkill.damage.m,e:g.lastOverkill.damage.e},kills:g.lastOverkill.kills,spawned:g.lastOverkill.spawned}:null};}
 function recorder(){return {steps:0,events:0,peakQueue:0,sources:new Set(),cpuMs:0,maxCpuMs:0};}
 function consume(g,r){const events=drainFeedback(g);assert.ok(events.length<=40,'Cosmetic queue exceeded 40');r.peakQueue=Math.max(r.peakQueue,events.length);r.events+=events.length;for(const e of events)r.sources.add(e.source);return events;}
 function pairedStep(a,b,r,label){
  a.step(dt);const before=performance.now();b.step(dt);consume(b,r);const elapsed=performance.now()-before;
  r.cpuMs+=elapsed;r.maxCpuMs=Math.max(r.maxCpuMs,elapsed);r.steps++;assertSame(a,b,`${label} step ${r.steps}`);
  a.events.length=0;b.events.length=0;
 }
 function summarize(name,g,r,extra={}){return {name,pairedSteps:r.steps,feedbackEvents:r.events,peakFeedbackQueue:r.peakQueue,sources:[...r.sources].sort(),meanLogicAndDrainCpuMs:round(r.cpuMs/Math.max(1,r.steps)),maxLogicAndDrainCpuMs:round(r.maxCpuMs),...metrics(g),...extra};}
 const configurations=[
  {name:'simple_start_ballistic_choices',seed:7,profile:'ballistic'},
  {name:'simple_start_thermal_choices',seed:19,profile:'thermal'},
  {name:'four_weapons_and_triggers',seed:73,profile:'electric',strong:true},
  {name:'four_weapons_and_triggers_1e1000',seed:73,profile:'electric',strong:true,stress:true}
 ];
 for(const config of configurations){
  const a=new old.Campaign({},config.seed),b=new current.Campaign({},config.seed),r=recorder();
  for(const g of [a,b]){g.reset(!!config.stress);if(config.strong){g.perks={...strongPerks};g.weapon=24;g.speed=24;}}
  assertSame(a,b,config.name+' initialization');let transitions=0,fights=0;
  for(let guard=0;guard<30000&&!['lost','cleared'].includes(a.state)&&fights<3;guard++){
   if(a.state==='levelup'){
    const id=choose(a.levelOffers,config.profile);assert.ok(a.chooseLevel(id));assert.ok(b.chooseLevel(id));transitions++;assertSame(a,b,config.name+' levelup');continue;
   }
   if(a.state==='won'){
    fights++;if(fights>=3)break;const id=choose(a.offers,config.profile);assert.ok(a.nextStage(id));assert.ok(b.nextStage(id));transitions++;assertSame(a,b,config.name+' victory');continue;
   }
   if(a.state==='map'){
    const priorities=['battle','elite','rest','shop','event','boss'];
    const node=a.route.flat().filter(n=>a.reachable(n)).sort((x,y)=>priorities.indexOf(x.type)-priorities.indexOf(y.type))[0];
    assert.ok(node,'Reachable route is required');assert.ok(a.selectNode(node.id));assert.ok(b.selectNode(node.id));transitions++;assertSame(a,b,config.name+' route');continue;
   }
   if(a.state==='service'){
    const index=a.roomChoices.findIndex(c=>!c.sold&&c.cost<=a.coins);
    if(index>=0){assert.equal(b.buyChoice(index),a.buyChoice(index));}
    if(a.state==='service'){a.leaveService();b.leaveService();}transitions++;assertSame(a,b,config.name+' service');continue;
   }
   assert.equal(a.state,'playing');steer(a);steer(b);pairedStep(a,b,r,config.name);
  }
  assert.ok(r.steps>100,'Meaningful combat coverage');assert.ok(a.state==='lost'||a.state==='cleared'||fights===3,'Journey must reach its declared terminal bound');
  assert.ok(r.events>0,'Confirmed impact feed must be exercised');
  results.push(summarize(config.name,b,r,{completedFights:fights,choiceAndRouteTransitions:transitions,feedbackStats:feedbackStats(b)}));
 }
 function bonusFixture(module,strong=false,stress=false){
  const g=new module.Campaign({},97);g.reset(stress);g.entities=[];g.time=66;g.nextWave=1e9;
  if(strong){g.perks={...strongPerks};g.weapon=24;g.speed=24;}
  const max=g.healthScale(g.bossBaseHp()),boss={type:'boss',name:'Regression boss',x:0,z:740,w:.9,hp:max.clone(),max,phase:0,barrier:0,flash:0};
  g.boss=boss;g.entities.push(boss);for(let i=0;i<3;i++){boss.barrier=0;g.deal(boss,max.mul(2));}
  assert.ok(g.startOverkill());return g;
 }
 for(const [name,strong,stress] of [['overkill_basic_rifle',false,false],['overkill_four_weapons',true,false],['overkill_four_weapons_1e1000',true,true]]){
  const a=bonusFixture(old,strong,stress),b=bonusFixture(current,strong,stress),r=recorder();assertSame(a,b,name+' start');consume(b,r);
  while(a.overkill?.active&&r.steps<600){a.targetX=b.targetX=Math.sin(a.overkill.elapsed*1.7)*.7;pairedStep(a,b,r,name);}
  assert.equal(b.state,'won');assert.equal(b.lastOverkill.spawned,336);assert.equal(b.lastOverkill.spawnDropped,0);assertSame(a,b,name+' restored victory');
  results.push(summarize(name,b,r,{feedbackStats:feedbackStats(b)}));
 }
 // Deliberately saturate cosmetics without draining between 128 real kills.
 {
  const a=new old.Campaign({},100),b=new current.Campaign({},100),r=recorder();
  for(const [g,mod] of [[a,old],[b,current]]){
   g.reset();g.entities=[];
   for(let i=0;i<128;i++)g.entities.push({type:'swarm',x:(i%8-3.5)*.15,z:300+Math.floor(i/8)*20,w:.05,hp:new mod.Huge(20),max:new mod.Huge(20),flash:0});
   for(const target of g.entities)g.deal(target,new mod.Huge(1000));
  }
  assertSame(a,b,'saturated feedback before drain');consume(b,r);assertSame(a,b,'saturated feedback after drain');
  assert.equal(b.kills,128);assert.equal(r.peakQueue,40);results.push(summarize('saturated_cosmetic_queue',b,r,{feedbackStats:feedbackStats(b)}));
 }
 const report={baselineCommit,node:process.version,logicHz:60,feedbackQueueBudget:40,comparison:'Complete enumerable simulation state compared after every paired simulation step and each choice/route transition, including RNG streams, Huge values, entity HP, resources, score and restored overkill snapshot. WeakMap presentation data is excluded naturally because it is not simulation-owned.',scope:'Regression with fixed seeds/input and synthetic invested-build/overkill/flood fixtures. CPU timings are one-pass logic plus presentation-queue drain only; no warmup, no render/GPU/audio cost, not a browser FPS benchmark or a balance/multiple-build viability claim.',results};
 fs.mkdirSync(path.join(root,'reports'),{recursive:true});fs.writeFileSync(path.join(root,'reports/v18-feedback-regression.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}finally{fs.rmSync(temporary,{recursive:true,force:true});}
