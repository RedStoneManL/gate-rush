import assert from 'node:assert/strict';
import {ImpactFeedback,IMPACT_LIMITS} from '../dist/impact-view.mjs';

const sources=['rifle','blade','flame','tesla','rocket','rail','drone','burn','spark','pulse','flashover','rupture','shieldcoil','ember','harvest','environment'];
const counters={depth:0,draws:0,calls:0,path:[],paths:[],fills:[],alphas:[],ellipses:0};
const ctx=new Proxy({}, {
 get:(o,key)=>key in o?o[key]:key==='save'?()=>{counters.depth++;}:key==='restore'?()=>{assert.ok(counters.depth>0,'unmatched restore');counters.depth--;}:(...args)=>{
  counters.calls++;if(['fill','stroke','fillRect','strokeRect'].includes(key)){counters.draws++;counters.alphas.push(o.globalAlpha);}
  if(key==='beginPath')counters.path=[];
  if(key==='moveTo'||key==='lineTo')counters.path.push([key,...args]);
  if(key==='stroke')counters.paths.push(counters.path.slice());
  if(key==='fill'||key==='fillRect')counters.fills.push(o.fillStyle);
  if(key==='ellipse')counters.ellipses++;
  for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v),'non-finite Canvas '+key);
 },
 set:(o,key,value)=>{if(typeof value==='number')assert.ok(Number.isFinite(value),'non-finite Canvas property '+key);o[key]=value;return true;}
});
const project=(x,z)=>({x:270+x*170,y:800-z*.3,s:.8});
const originalRandom=Math.random;Math.random=()=>{throw new Error('Presentation must not consume random streams');};
try{
 for(const low of [false,true])for(const mode of ['vivid','subtle'])for(const reduced of [false,true])for(const source of sources)for(const killed of [false,true]){
  const fx=new ImpactFeedback();fx.configure(low,mode,reduced);
  const target=Object.freeze({type:source==='rocket'?'boss':'swarm',hp:123,dead:killed});
  const event=Object.freeze({kind:'impact',source,critical:true,parent:'main',trigger:'hit',x:.3,z:850,fromX:0,fromZ:140,target,targetType:target.type,killed,burning:source==='flashover',boss:target.type==='boss',phaseBreak:false});
  const before=JSON.stringify({target,event});assert.equal(fx.add(event),true);
  for(let i=0;i<25;i++){
   counters.draws=0;fx.draw(ctx,project);assert.equal(counters.depth,0,'save/restore balance');
   assert.ok(counters.draws<=IMPACT_LIMITS.primitivesPerEffect,`${source}: ${counters.draws} draw primitives`);
   const pose=fx.pose(target);for(const n of Object.values(pose))assert.ok(Number.isFinite(n));
   if(reduced)assert.deepEqual(pose,{dx:0,dy:0,sx:1,sy:1});
   fx.advance(1/60);
  }
  assert.equal(fx.activeCount(),0,'short feedback must expire');
  assert.equal(JSON.stringify({target,event}),before,'effects must not mutate game/event');
 }
 for(const low of [false,true]){
  const fx=new ImpactFeedback();fx.configure(low,'vivid',false);const pool=fx.pool,slots=[...pool];
  for(let frame=0;frame<90;frame++){
   fx.advance(1/60);
   for(let i=0;i<240;i++)fx.add({kind:'impact',source:sources[i%sources.length],x:(i%9)*.1,z:900,killed:i%3===0,target:{type:'swarm'}});
   assert.equal(fx.pool,pool);assert.equal(fx.pool.length,48);assert.deepEqual(fx.pool,slots,'slots must be reused');
   assert.ok(fx.activeCount()<=(low?16:48));fx.draw(ctx,project);assert.equal(counters.depth,0);
  }
  assert.ok(fx.reused>0);fx.reset();assert.equal(fx.activeCount(),0);assert.equal(fx.accepted,0);
 }
 const fx=new ImpactFeedback(),target={type:'swarm'},boss={type:'boss'};
 fx.add({kind:'impact',source:'rifle',target,x:.4,z:900,fromX:0,fromZ:140});fx.advance(.03);
 const small={...fx.pose(target)};assert.ok(Math.abs(small.dx)+Math.abs(small.dy)>0);
 fx.add({kind:'impact',source:'rifle',target:boss,x:.4,z:900,fromX:0,fromZ:140});fx.advance(.03);
 const heavy=fx.pose(boss);assert.ok(Math.abs(heavy.dy)<Math.abs(small.dy),'boss recoil should feel heavier');
 fx.configure(false,'subtle',true);assert.deepEqual(fx.pose(target),{dx:0,dy:0,sx:1,sy:1});
 fx.configure(true,'vivid',false);assert.ok(fx.activeCount()<=16);
 assert.equal(fx.add({kind:'shot',x:0,z:1000}),false,'miss events do not create hit FX');
 assert.equal(fx.add({kind:'impact',x:NaN,z:1000}),false);assert.equal(fx.add({kind:'impact',x:0,z:Infinity}),false);
 fx.advance(NaN);fx.advance(-1);fx.draw(ctx,()=>({x:NaN,y:0,s:1}));assert.equal(counters.depth,0);
 // Reusing a pool slot cannot transfer recoil to the previous target.
 fx.reset();fx.configure(true,'vivid',false);fx.add({kind:'impact',source:'rifle',target,x:0,z:800});
 fx.advance(.04);
 for(let i=0;i<16;i++)fx.add({kind:'impact',source:'rifle',target:{},x:0,z:800});fx.advance(.03);
 assert.deepEqual(fx.pose(target),{dx:0,dy:0,sx:1,sy:1});
 // Several logic catch-up steps can arrive before rendering: meaningful death,
 // phase and combo cores must survive lower-priority rifle/DoT records.
 for(const low of [false,true])for(const major of ['flashover','death','phase']){
  const impact=new ImpactFeedback();impact.configure(low,'vivid',false);
  const majorTarget=Object.freeze({type:major==='phase'?'boss':'swarm'});
  const event=Object.freeze({kind:'impact',source:major==='flashover'?'flashover':'rifle',target:majorTarget,x:0,z:800,killed:major==='death',phaseBreak:major==='phase'});
  const flood=()=>{for(let i=0;i<200;i++)impact.add({kind:'impact',source:i%2?'rifle':'burn',target:{},x:.3,z:800});};
  impact.add(event);const slot=impact.pool.find(f=>f.target===majorTarget);flood();
  assert.equal(slot.target,majorTarget,major+' must survive 200 lower-priority records before a frame');
  assert.ok(slot.life>0);assert.ok(impact.sampled>0);
  impact.advance(.04);flood();assert.equal(slot.target,majorTarget,major+' must survive follow-up catch-up flood');
  // Late-arriving major events can still displace fresh lower-priority effects.
  impact.reset();flood();assert.equal(impact.add(event),true);
  assert.ok(impact.pool.some(f=>f.target===majorTarget&&f.life>0));
  assert.ok(impact.activeCount()<=(low?16:48));
 }
 // Coalescing repeated combo records must not restart the cyan precursor forever.
 const combo=new ImpactFeedback(),comboTarget={type:'boss'};
 const comboEvent={kind:'impact',source:'flashover',target:comboTarget,x:0,z:800};
 combo.add(comboEvent);combo.advance(.1);const comboSlot=combo.pool.find(f=>f.target===comboTarget),life=comboSlot.life;
 for(let i=0;i<200;i++)combo.add(comboEvent);
 assert.equal(combo.activeCount(),1);assert.equal(combo.coalesced,200);assert.equal(comboSlot.life,life);
 combo.advance(.06);assert.ok((comboSlot.duration-comboSlot.life)/comboSlot.duration>.35,'real combo reaches orange ignition');
 // Expired slots are used before evicting a surviving higher-priority tail.
 const retain=new ImpactFeedback();retain.configure(true,'vivid',false);
 const corpse={type:'swarm'};retain.add({kind:'impact',source:'blade',killed:true,target:corpse,x:0,z:800});
 for(let i=0;i<15;i++)retain.add({kind:'impact',source:'rifle',target:{},x:0,z:800});
 retain.advance(.1);retain.advance(.03);const corpseSlot=retain.pool.find(f=>f.target===corpse),reuse=retain.reused;
 retain.add({kind:'impact',source:'rocket',target:{},x:0,z:800});
 assert.equal(corpseSlot.target,corpse);assert.equal(retain.reused,reuse,'expired slot selected before occupied corpse');
 // Causal bridges require the real parent + the correct trigger route. Merely
 // owning/using an automatic weapon, or critting with the proc itself, adds none.
 const routes={spark:['hit'],pulse:['hit','kill','break','heat'],shieldcoil:['shield'],flashover:['discharge'],ember:['kill'],harvest:['kill'],rupture:['kill']};
 const observe=(view)=>{counters.paths=[];counters.fills=[];counters.alphas=[];counters.ellipses=0;counters.draws=0;view.draw(ctx,project);return {paths:counters.paths,fills:counters.fills,alphas:counters.alphas,ellipses:counters.ellipses,draws:counters.draws};};
 const bridgeEvent={kind:'impact',source:'spark',parent:'rifle',trigger:'hit',x:.35,z:1000,fromX:-.25,fromZ:650,target:{type:'swarm'},targetType:'swarm'};
 const from=project(bridgeEvent.fromX,bridgeEvent.fromZ),to=project(bridgeEvent.x,bridgeEvent.z);
 const isBridge=path=>path[0]?.[0]==='moveTo'&&path[0][1]===from.x&&path[0][2]===from.y-27*from.s&&path.at(-1)?.[1]===to.x&&path.at(-1)?.[2]===to.y-16*to.s;
 for(const [source,triggers]of Object.entries(routes))for(const trigger of triggers)for(const low of [false,true])for(const reduced of [false,true]){
  const view=new ImpactFeedback();view.configure(low,'vivid',reduced);
  view.add({...bridgeEvent,source,trigger,parentCritical:true,killed:true});const slot=view.pool.find(f=>f.life>0);
  assert.equal(slot.parent,'rifle');assert.equal(slot.trigger,trigger);assert.equal(slot.causal,true);
  const drawn=observe(view);assert.equal(drawn.paths.filter(isBridge).length,1,source+' uses one actual origin→target link');
  assert.ok(drawn.draws<=8,source+' keeps link and critical node within slot budget');
  view.advance(.1);view.advance(.05);assert.equal(observe(view).paths.filter(isBridge).length,0,'causal link fades independently of the longer death/combo tail');
 }
 for(const patch of [{source:'tesla'},{source:'flame'},{parent:null},{parent:'invented_source'},{trigger:'unrelated'},{source:'shieldcoil',trigger:'hit'}]){
  const view=new ImpactFeedback();view.add({...bridgeEvent,...patch});assert.equal(view.pool.find(f=>f.life>0).causal,false);
  assert.equal(observe(view).paths.filter(isBridge).length,0,'no synthetic weapon/invalid-trigger combination');
 }
 for(const parentCritical of [false,true]){
  const view=new ImpactFeedback();view.add({...bridgeEvent,critical:true,parentCritical});
  const drawn=observe(view);assert.equal(drawn.fills.includes('#ffe6a4'),parentCritical,'gold origin belongs to the parent critical roll, not the proc roll');
 }
 const samePoint=new ImpactFeedback();samePoint.add({...bridgeEvent,fromX:bridgeEvent.x,fromZ:bridgeEvent.z,parentCritical:true});
 assert.equal(observe(samePoint).paths.filter(isBridge).length,0,'same point does not fabricate a travelling link');
 const rifleSize=power=>{const view=new ImpactFeedback();view.add({...bridgeEvent,source:'rifle',parent:null,trigger:null,power});view.advance(.02);return {slot:view.pool.find(f=>f.life>0),pose:{...view.pose(bridgeEvent.target)},draw:observe(view)};};
 const startRifle=rifleSize(1),grownRifle=rifleSize(1.8);assert.equal(startRifle.slot.power,1);assert.equal(grownRifle.slot.power,1.8);
 assert.ok(Math.abs(grownRifle.pose.dy)>Math.abs(startRifle.pose.dy),'real rifle profile strengthens its local impact');
 assert.equal(rifleSize(Infinity).slot.power,1);assert.equal(rifleSize(99).slot.power,1.8,'cosmetic power remains bounded');
 // Area radius is drawn once by the area attack. Heavy per-target hit records do
 // not repeat its ring 24 times across the same crowd.
 for(const source of ['rocket','rupture','environment','harvest']){const view=new ImpactFeedback();view.add({...bridgeEvent,source,parent:null,trigger:null,killed:true});assert.equal(observe(view).ellipses,0,source+' uses local chips, no repeated area ring');}
 for(const low of [false,true]){
  const view=new ImpactFeedback();view.configure(low,'vivid',false);view.configureScene({overkill:true});
  const core=Object.freeze({type:'boss',overkillCore:true}),base={...bridgeEvent,target:core,targetType:'boss',boss:true,killed:false};
  for(let i=0;i<120;i++)for(const source of ['rifle','flame','burn','tesla','rocket','rail','drone'])view.add({...base,source,parent:null,trigger:null});
  assert.equal(view.activeCount(),1,'core ordinary weapons share one accent');
  view.add({...base,source:'flashover',parent:'spark',trigger:'discharge'});view.add({...base,source:'spark',parent:'rifle',trigger:'hit',parentCritical:true});
  assert.equal(view.activeCount(),3,'core reserves at most ordinary + true chain + ignition');
  const ignition=view.pool.find(f=>f.coreGroup==='flashover');view.advance(.1);view.advance(.07);const ignitionLife=ignition.life;
  for(let i=0;i<120;i++){
   for(const source of ['rifle','rocket','tesla','rail'])view.add({...base,source,parent:null,trigger:null});
   for(const source of ['spark','pulse'])view.add({...base,source,parent:'rifle',trigger:'hit'});
   view.add({...base,source:'flashover',parent:'spark',trigger:'discharge'});
  }
  assert.equal(view.activeCount(),3);assert.equal(ignition.life,ignitionLife,'core spam never rewinds cyan→orange ignition');
  assert.ok((ignition.duration-ignition.life)/ignition.duration>.35);
  assert.equal(ignition.parent,'spark');assert.equal(ignition.trigger,'discharge');
  const beforeFade=observe(view);assert.ok(beforeFade.draws<=24);
  assert.ok(Math.max(...beforeFade.alphas)<.7,'core accents leave the opaque reactor readable');
  const corpse=Object.freeze({type:'swarm'});view.add({...base,target:corpse,targetType:'swarm',boss:false,source:'blade',killed:true,parent:null,trigger:null});
  assert.ok(view.pool.some(f=>f.target===corpse&&f.killed&&!f.core),'non-core kills still leave readable fragments');
  view.configureScene({overkill:true,detonating:true});view.advance(.1);view.configureScene({overkill:true,detonating:true});view.advance(.1);
  assert.equal(view.detonationTime,.2,'per-frame scene configuration does not restart fade');
  const faded=observe(view);assert.ok(Math.max(0,...faded.alphas)<Math.max(...beforeFade.alphas),'remaining feedback dims for the finale');
  view.configureScene({overkill:false,detonating:false});assert.equal(view.detonationTime,0);
  assert.deepEqual(core,{type:'boss',overkillCore:true});assert.deepEqual(corpse,{type:'swarm'});
 }
}finally{Math.random=originalRandom;}

console.log('PASS: V18 actual parent/trigger links + parent-critical gold nodes; rifle power; core coalescing/ignition/finale dimming; no repeated heavy rings;  distinct actual-hit sources; bounded 48/16 reusable slots; ≤8 draw primitives per effect; finite/balanced Canvas; no game/RNG mutation; reduced motion and weak target recoil isolation; priority survives catch-up floods and combo coalescing preserves ignition.');
