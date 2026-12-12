// Exercise actual application initialization, controls, and rendering calls.
// This is a DOM/Canvas API smoke check, not a browser screenshot or FPS benchmark.
import fs from 'node:fs';
import assert from 'node:assert/strict';
const html=fs.readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
const elements=new Map();const frames=new Map();let nextId=0,now=0;
const noop=()=>{};const context=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>k in o?o[k]:noop});
for(const [,id]of html.matchAll(/id="([^"]+)"/g)){
 const handlers={};elements.set(id,{id,tagName:'DIV',hidden:false,open:false,style:{},textContent:'',innerHTML:'',value:'auto',checked:false,
 classList:{add:noop,remove:noop,toggle:noop},setAttribute:noop,getContext:()=>context,getBoundingClientRect:()=>({left:0,top:0,right:540,bottom:860,width:540,height:860}),
 setPointerCapture:noop,focus:noop,showModal(){this.open=true;},close(){this.open=false;},
 addEventListener(type,fn){(handlers[type]??=[]).push(fn);},dispatch(type,data={}){for(const fn of handlers[type]||[])fn({target:this,preventDefault:noop,...data});}});
}
globalThis.document={getElementById:id=>{assert.ok(elements.has(id),`Missing DOM id: ${id}`);return elements.get(id);},addEventListener:noop};
const windowEvents={};globalThis.window={devicePixelRatio:2,addEventListener(type,fn){(windowEvents[type]??=[]).push(fn);}};
globalThis.localStorage={getItem:()=>null,setItem:noop};
globalThis.ResizeObserver=class{constructor(fn){this.fn=fn;}observe(){this.fn();}};
globalThis.requestAnimationFrame=fn=>{const id=++nextId;frames.set(id,fn);return id;};
globalThis.cancelAnimationFrame=id=>frames.delete(id);
// Test-only hooks never enter the distributed game.
const offline=process.argv.includes('--offline');
const bundle=offline?fs.readFileSync(new URL('../offline/GateRush.html',import.meta.url),'utf8').split('<script>')[1].split('</script>')[0].replace(/^\s*\(\(\)=>\{\s*/,'').replace(/\}\)\(\);\s*$/,''):null;
const appSource=(offline?bundle:fs.readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8'))
 .replace(/'\.\/([^']+\.mjs)'/g,(_,name)=>JSON.stringify(new URL('../dist/'+name,import.meta.url).href))
 .replace("'./overkill-view.mjs'",JSON.stringify(new URL('../dist/overkill-view.mjs',import.meta.url).href))
 .replace("'./vfx.mjs'",JSON.stringify(new URL('../dist/vfx.mjs',import.meta.url).href))
 .replace("'./action.mjs'",JSON.stringify(new URL('../dist/action.mjs',import.meta.url).href))
 .replace('const game = new Campaign();','const game = globalThis.testGame = new Campaign();')
 .replace('const game = new OverkillCampaign();','const game = globalThis.testGame = new OverkillCampaign();')
 .replace('const game = new ActionCampaign();','const game = globalThis.testGame = new ActionCampaign();');
await import('data:text/javascript;base64,'+Buffer.from(appSource+'\n globalThis.testRender=render;globalThis.testOverlay=overlay;globalThis.testHUD=updateHUD;globalThis.testVFX=visuals;globalThis.testEvents=events;globalThis.testTracers=tracers;globalThis.testAnchor=impactAnchor;').toString('base64'));
assert.equal(frames.size,0,'Menu must not consume an animation loop');
const el=id=>elements.get(id);const click=id=>el(id).dispatch('click');
function advance(n){for(let i=0;i<n;i++){now+=1000/60;const batch=[...frames.values()];frames.clear();for(const fn of batch)fn(now);assert.ok(frames.size<=1,'Duplicate animation loop');}}
click('start');advance(120);assert.equal(el('overlay').hidden,true);
const actionGame=globalThis.testGame;
assert.equal(el('modeButton').disabled,true);actionGame.perks.scatter=1;globalThis.testHUD();click('modeButton');assert.equal(actionGame.fireMode,'scatter');
click('dashRight');assert.equal(actionGame.actionStats.dashes,1);advance(20);assert.ok(actionGame.x>.5);
for(const fn of windowEvents.keydown)fn({key:'q',repeat:false,target:el('game'),preventDefault:noop});
assert.equal(actionGame.fireMode,'rail');
assert.ok(el('dashLeft').disabled,'Touch controls reflect the shared cooldown');
click('pause');assert.equal(frames.size,0);assert.equal(el('overlay').hidden,false);
click('start');advance(30);assert.equal(frames.size,1);
click('settings');assert.equal(frames.size,0);assert.equal(el('settingsDialog').open,true);
click('stress');el('game').dispatch('pointerdown',{pointerId:1,clientX:400});advance(600);assert.match(el('troops').textContent,/e100/);assert.equal(el('perf').hidden,false);
click('pause');assert.equal(frames.size,0);
click('settings');click('stress');advance(120);assert.doesNotMatch(el('troops').textContent,/e100/);
el('quality').value='low';el('quality').dispatch('change');advance(120);
click('pause');assert.equal(frames.size,0);
assert.equal(el('calcDps').textContent,el('dps').textContent,'Side formula result must match HUD');
assert.ok(el('dpsFormula').textContent.includes(' × 6 × '));
click('dpsButton');assert.equal(el('dpsDialog').open,true);assert.equal(frames.size,0);
click('dpsClose');assert.equal(el('dpsDialog').open,false);assert.equal(frames.size,0,'Originally paused game stays paused');
click('start');advance(2);
for(const method of ['close','return','escape','cancel','backdrop']){
 click('dpsButton');assert.equal(frames.size,0);assert.equal(el('dpsDialog').open,true);
 if(method==='close')click('dpsClose');
 if(method==='return')click('dpsReturn');
 if(method==='escape')for(const fn of windowEvents.keydown)fn({key:'Escape',target:el('dpsClose'),preventDefault:noop});
 if(method==='cancel')el('dpsDialog').dispatch('cancel');
 if(method==='backdrop')el('dpsDialog').dispatch('click',{clientX:-10,clientY:-10});
 assert.equal(el('dpsDialog').open,false,method+' must close');assert.equal(frames.size,1,method+' must resume once');advance(2);
}
click('dpsButton');el('dpsDialog').dispatch('click',{clientX:100,clientY:100});assert.equal(el('dpsDialog').open,true,'Clicking inside must not dismiss');click('dpsClose');
click('settings');click('settingsClose');assert.equal(el('settingsDialog').open,false);assert.equal(frames.size,1);
click('dpsButton');document.hidden=true;click('dpsClose');assert.equal(frames.size,0,'Hidden tab must stay paused');
assert.ok(el('dpsRules').textContent.includes('1.10^'));assert.ok(el('dpsRules').textContent.includes('1.08^'));
assert.doesNotMatch(fs.readFileSync(new URL('../dist/app.mjs',import.meta.url),'utf8'),/gateEffect|预计增援|推荐选门/,'Gate UI leaves the choice to the player');
console.log('PASS: DPS close, return, Esc, cancel, backdrop, paused/playing/hidden restore, no form submit.');
console.log('PASS: app boot, mode keyboard/button controls, touch dash/cooldown, rendering calls, start/pause/resume, settings, sandbox entry/exit, quality switch, single animation loop.');
for(const stage of [1,2,3])for(const phase of [0,1,2])for(const barrier of [0,1]){
 const g=globalThis.testGame;g.reset();g.entities=[];g.stage=stage;g.themeIndex=stage-1;g.time=100;g.nextWave=200;g.step(1/60);
 assert.ok(g.boss);g.boss.phase=phase;g.boss.barrier=barrier;g.boss.flash=.1;g.rage=8;
 g.warning={lanes:[-.62,.62],width:.32,remaining:.55,name:'测试预警'};
 globalThis.testRender();
}
document.hidden=false;
const rewardGame=globalThis.testGame;rewardGame.reset();rewardGame.state='won';
globalThis.testOverlay('won');const offers=[...rewardGame.offers];
assert.equal(offers.length,3);assert.ok(el('rewardPower').innerHTML.includes('层'));
click('buildButton');assert.equal(el('buildDialog').open,true);click('buildClose');assert.equal(el('buildDialog').open,false);
assert.equal(rewardGame.state,'won','Inspecting the build must not dismiss the reward screen');
globalThis.testOverlay('won');assert.deepEqual(rewardGame.offers,offers,'Reopening victory must not reroll');
click('rewardPower');click('start');assert.equal(rewardGame.stacks(offers[1]),1);assert.equal(rewardGame.stage,2);
assert.equal(rewardGame.state,'map');assert.equal(el('routeDialog').open,true);assert.equal(frames.size,0);
click('routeChoice1');if(rewardGame.state==='service')click('routeLeave');if(rewardGame.state==='map')click('routeChoice1');
click('buildButton');assert.equal(frames.size,0);assert.ok(el('perkListMobile').innerHTML.includes('×1'));
click('buildClose');assert.equal(frames.size,1);advance(2);
rewardGame.state='won';rewardGame.offers=[offers[1],'force','rapid'];globalThis.testOverlay('won');
click('rewardTroops');click('start');assert.equal(rewardGame.stacks(offers[1]),2);
globalThis.testHUD();assert.ok(el('perkList').innerHTML.includes('×2'));assert.ok(el('buildStats').innerHTML.includes('暴击率'));
rewardGame.reset();globalThis.testHUD();assert.equal(rewardGame.ownedWeapons().length,0);assert.ok(el('perkList').innerHTML.includes('击杀积累经验'));
// Level-up UI must consume one choice and resume exactly one animation loop.
rewardGame.weaponXp=rewardGame.weaponXpGoal();rewardGame.openLevelChoice();globalThis.testOverlay('levelup');
const levelOffers=[...rewardGame.levelOffers];assert.equal(el('rewardOptions').hidden,false);
click('dpsButton');click('dpsClose');assert.equal(rewardGame.state,'levelup');
click('rewardSpeed');click('start');assert.equal(rewardGame.stacks(levelOffers[2]),1);assert.equal(rewardGame.state,'playing');assert.equal(frames.size,1);
click('pause');
for(const id of ['drone','blade','rocket','tesla','flame','rail']){
 rewardGame.perks={[id]:8};rewardGame.weaponFX=[{id,color:'#ffb765',evolved:true,x:0,life:.14,paths:[{x:0,z:500},{x:.2,z:800}]}];globalThis.testRender();
}
click('settings');el('effectsMode').value='subtle';el('effectsMode').dispatch('change');el('reduceMotion').checked=true;el('reduceMotion').dispatch('change');
assert.equal(globalThis.testVFX.mode,'subtle');assert.deepEqual(globalThis.testVFX.camera(),{x:0,y:0});assert.equal(rewardGame.state,'paused');click('settingsClose');
// An actual post-kill transition, HUD, pause/resume, and early settlement via the UI.
rewardGame.reset();rewardGame.entities=[];rewardGame.time=66;rewardGame.nextWave=1000;rewardGame.step(1/60);
const coreBoss=rewardGame.boss;coreBoss.phase=2;coreBoss.barrier=0;
rewardGame.deal(coreBoss,coreBoss.max.mul(20));rewardGame.startOverkill();
globalThis.testHUD();globalThis.testRender();
assert.equal(el('overkillUI').hidden,false);assert.equal(el('bossUI').hidden,true);
assert.match(el('overkillScore').textContent,/^×/);assert.equal(el('overkillFinish').disabled,false);
click('pause');const frozen=rewardGame.overkill.elapsed;rewardGame.step(1);assert.equal(rewardGame.overkill.elapsed,frozen);
click('start');advance(6);assert.ok(rewardGame.overkill.elapsed>frozen);
click('dpsButton');assert.equal(rewardGame.state,'paused');click('dpsClose');assert.equal(rewardGame.state,'playing');
for(const phase of [0,1,2]){rewardGame.overkill.phase=phase;rewardGame.overkill.elapsed=phase*3+.2;globalThis.testRender();}
rewardGame.overkill.elapsed=8.8;rewardGame.overkill.detonating=true;globalThis.testRender();
const rewardCoins=rewardGame.coins;click('overkillFinish');assert.equal(rewardGame.state,'won');assert.equal(frames.size,0);
assert.equal(el('overkillUI').hidden,true);assert.ok(el('overlayText').innerHTML.includes('OVERKILL'));
const endOffers=[...rewardGame.offers];click('overkillFinish');assert.equal(rewardGame.coins,rewardCoins);assert.deepEqual(rewardGame.offers,endOffers);
click('start');assert.equal(rewardGame.state,'map');assert.equal(rewardGame.overkill,null);
console.log('PASS: all three boss silhouettes, three armor phases, barrier and warning render paths.');
console.log('PASS: random reward selection, stable offers, repeated stacks, desktop/mobile inventory and modal restore.');
console.log('PASS: overkill core/stages, scoreboard, pause and DPS modal, one-shot early settlement, normal route continuation.');

// Army visual strength follows actual troops while targeting stays gameplay-owned.
const HugeType=rewardGame.troops.constructor;
const visualCounts=[];
for(const count of [24,240,2400,24000]){
 rewardGame.reset();rewardGame.entities=[];rewardGame.events=[];rewardGame.troops=new HugeType(count);
 rewardGame.entities.push({type:'swarm',x:0,z:600,w:.15,hp:new HugeType(1e12),max:new HugeType(1e12),flash:0});
 for(const p of globalThis.testTracers)p.life=0;
 el('quality').value='high';el('quality').dispatch('change');
 rewardGame.shoot();globalThis.testEvents();globalThis.testHUD();
 visualCounts.push(globalThis.testTracers.filter(p=>p.life>0).length);
 assert.ok(el('armyInfo').textContent.includes('×'+rewardGame.troops.mul(1/24).decimal()));
}
assert.deepEqual(visualCounts,[1,3,5,7]);
rewardGame.overkill={active:true};rewardGame.boss={x:0,z:740};
assert.ok(globalThis.testAnchor({x:0,z:740}).y<globalThis.testAnchor({x:.01,z:740}).y-20,'All core trails point at the exposed reactor center');
console.log('PASS: actual UI army salvos 1/3/5/7, truthful troop multiplier and core endpoint alignment.');

delete globalThis.testVFX;
delete globalThis.testGame;delete globalThis.testRender;delete globalThis.testOverlay;delete globalThis.testHUD;
delete globalThis.testEvents;delete globalThis.testTracers;delete globalThis.testAnchor;
