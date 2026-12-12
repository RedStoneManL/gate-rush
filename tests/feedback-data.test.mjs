import assert from 'node:assert/strict';
import {Campaign,Huge} from '../dist/overkill.mjs';
import {FEEDBACK_LIMIT,drainFeedback,resetFeedback,feedbackStats,withFeedback} from '../dist/feedback-data.mjs';

const fresh=()=>{const g=new Campaign({},7);g.reset();g.entities=[];g.nextWave=1e9;g.perks={};return g;};
const target=(g,{type='boss',x=0,z=400,hp=1e12,phase=2}={})=>{
 const o={type,x,z,w:.25,hp:new Huge(hp),max:new Huge(hp),phase,barrier:0,flash:0};g.put(o);return o;
};

// Confirmation is actual damage after shields/mitigation, not target selection.
{
 const g=fresh(),o=target(g);
 g.deal(o,new Huge());assert.equal(drainFeedback(g).length,0);
 o.barrier=.5;g.attackVolley([o],new Huge(100),true);assert.equal(drainFeedback(g).length,0);
 o.barrier=0;g.attackVolley([o],new Huge(100),true);
 const [hit]=drainFeedback(g);assert.equal(hit.kind,'impact');assert.equal(hit.source,'rifle');assert.equal(hit.critical,true);
 assert.equal(hit.target,o);assert.equal(hit.targetType,'boss');assert.equal(hit.boss,true);assert.equal(hit.parent,null);assert.equal(hit.trigger,null);
 assert.equal(hit.x,o.x);assert.equal(hit.z,o.z);assert.equal(hit.fromX,g.x);assert.equal(hit.fromZ,140);assert.equal(hit.killed,false);
 o.dead=true;g.deal(o,new Huge(100));assert.equal(drainFeedback(g).length,0);
}

// The auto-weapon option carries the actual weapon, including a real crit roll.
for(const weapon of ['blade','flame','tesla','rocket','rail','drone']){
 const g=fresh(),o=target(g);g.perks[weapon]=1;g.random=()=>0;g.fireWeapons(.1);
 const hits=drainFeedback(g);assert.ok(hits.length>0,weapon);assert.ok(hits.every(e=>e.source===weapon&&e.critical),weapon);
 assert.ok(hits.every(e=>e.target===o));
}
{
 const g=fresh(),o=target(g);g.attackVolley([o],new Huge(100),true,{coefficient:0});
 assert.equal(drainFeedback(g)[0].critical,true,'Secondary targets keep the same volley critical result');
 g.ignite(o,new Huge(100));withFeedback(g,{source:'rocket',critical:true},()=>g.deal(o,new Huge(10),'burn'));
 const [burn]=drainFeedback(g);assert.equal(burn.source,'burn');assert.equal(burn.critical,false);assert.equal(burn.burning,true);
}

// Deferred hit -> discharge -> stored-burn explosion retains real ancestry.
// This does not infer combinations merely from equipped perks.
{
 const g=fresh(),o=target(g);g.perks={spark:1,capacitor:1,cinder:1,flashover:1,resonance:1};g.charge=7;
 let rolls=0;g.random=()=>{rolls++;return 0;};
 g.directHit(o,new Huge(100),true);
 const hits=drainFeedback(g),bySource=Object.fromEntries(hits.map(e=>[e.source,e]));
 assert.equal(bySource.pulse.parentCritical,true);assert.equal(bySource.spark.parentCritical,true);assert.equal(bySource.pulse.fromLift,78);
 assert.equal(bySource.pulse.parent,'rifle');assert.equal(bySource.pulse.trigger,'hit');
 assert.equal(bySource.spark.parent,'rifle');assert.equal(bySource.spark.trigger,'hit');
 assert.equal(bySource.flashover.parent,'pulse');assert.equal(bySource.flashover.trigger,'discharge');
 assert.equal(bySource.flashover.burning,true);assert.equal(bySource.flashover.critical,true);
 assert.equal(rolls,4,'One spark roll and the three existing resonance rolls; instrumentation adds no RNG');
 const before=g.combatSeed;drainFeedback(g);feedbackStats(g);resetFeedback(g);assert.equal(g.combatSeed,before);
}
{
 const g=fresh(),o=target(g);g.perks={flashover:1};g.trigger({type:'discharge',target:o});
 assert.equal(drainFeedback(g).length,0,'A discharge without stored burn cannot claim a flashover');
 g.perks={thermo:1,capacitor:1};g.charge=4;g.ignite(o,new Huge(100));g.tickTriggers(.5);
 const [pulse]=drainFeedback(g);assert.equal(pulse.source,'pulse');assert.equal(pulse.parent,'burn');assert.equal(pulse.trigger,'heat');
}

// A burning kill propagates ember from its actual killing attack. A normal kill
// with the same perk does not produce an invented ember combo.
{
 const g=fresh(),killed=target(g,{type:'swarm',hp:1}),survivor=target(g,{z:430});g.perks={afterglow:1};
 g.ignite(killed,new Huge(1));g.attackVolley([killed],new Huge(20),true,{origin:'weapon',weapon:'rocket'});g.drainBlasts();
 const hits=drainFeedback(g),ember=hits.find(e=>e.source==='ember');
 assert.ok(hits.some(e=>e.source==='rocket'&&e.killed&&e.burning));assert.ok(ember);assert.equal(ember.target,survivor);
 assert.equal(ember.parent,'rocket');assert.equal(ember.trigger,'kill');assert.equal(ember.critical,false);
 const normal=target(g,{type:'swarm',hp:1});g.attackVolley([normal],new Huge(20),false);g.drainBlasts();
 assert.ok(!drainFeedback(g).some(e=>e.source==='ember'));
}

// Boss phase changes and the uncapped Overkill core have confirmed feedback.
{
 const g=fresh(),boss=target(g,{hp:300,phase:0});g.boss=boss;
 for(let i=0;i<3;i++){
  boss.barrier=0;g.deal(boss,new Huge(1000));const [hit]=drainFeedback(g);
  assert.equal(hit.phaseBreak,i<2);assert.equal(hit.killed,i===2);
 }
 assert.ok(g.startOverkill());drainFeedback(g);const core=g.boss,hp=core.hp.clone();
 g.attackVolley([core],new Huge(1,1000),true,{origin:'weapon',weapon:'rail'});
 const hit=drainFeedback(g).find(e=>e.target===core);assert.ok(hit);assert.equal(hit.source,'rail');assert.equal(hit.critical,true);
 assert.equal(hit.killed,false);assert.equal(core.hp.cmp(hp),0);assert.ok(g.overkill.damage.e>=1000);
 assert.ok(!Object.keys(g._victorySnapshot).some(k=>k.toLowerCase().includes('feedback')),'Presentation queue stays outside victory snapshots');
 g.finishOverkill();
}

// Dense target batches stay bounded and merge repeated presentation hits.
// Saturating this queue cannot stop damage or suppress high-priority kill cues.
{
 const g=fresh(),targets=Array.from({length:FEEDBACK_LIMIT+12},(_,i)=>target(g,{x:(i%5)*.1,z:400+i}));
 for(const o of targets)g.deal(o,new Huge(10));
 assert.equal(feedbackStats(g).pending,FEEDBACK_LIMIT);assert.equal(feedbackStats(g).dropped,12);
 assert.ok(targets.every(o=>o.hp.cmp(o.max)<0),'Visual overflow cannot suppress damage');
 g.deal(targets[0],new Huge(10));assert.equal(feedbackStats(g).merged,1);
 const victim=target(g,{type:'swarm',hp:1});g.deal(victim,new Huge(10));
 const hits=drainFeedback(g);assert.equal(hits.length,FEEDBACK_LIMIT);assert.ok(hits.some(e=>e.target===victim&&e.killed));
 assert.equal(feedbackStats(g).replaced,1);assert.equal(drainFeedback(g).length,0);
 g.deal(targets[0],new Huge(10));g.reset();assert.equal(drainFeedback(g).length,0);assert.equal(feedbackStats(g).accepted,0);
}

// Context must be restored even if a caller fails; UI reads are not simulation.
{
 const a=fresh(),b=fresh(),oa=target(a),ob=target(b);
 assert.throws(()=>withFeedback(a,{source:'rocket',critical:true},()=>{throw Error('probe');}));
 for(let i=0;i<30;i++){
  a.directHit(oa,new Huge(100),false);b.directHit(ob,new Huge(100),false);
  drainFeedback(a);feedbackStats(a);
 }
 assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)),'Draining or retaining the presentation queue cannot alter game state');
 const [hit]=drainFeedback(b);assert.equal(hit.source,'rifle');assert.equal(hit.critical,false);assert.equal(hit.parent,null);
}
console.log('PASS: confirmed impacts, weapon/crit/status provenance, real deferred combos, phase/core hits, bounded sampling, reset and RNG/state isolation.');
