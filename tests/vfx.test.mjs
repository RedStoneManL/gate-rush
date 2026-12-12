import assert from 'node:assert/strict';
import {CombatVFX,VFX_LIMITS,energyStroke,lightningPoints} from '../dist/vfx.mjs';
import {Campaign} from '../dist/action.mjs';
import {steer,choose} from './v14-journey.mjs';
const ctx=new Proxy({}, {get:()=>()=>{},set:()=>true});
const project=(x,z)=>({x:270+x*180,y:800-z*.3,s:.8});
for(const low of [false,true]){
 const fx=new CombatVFX();fx.configure(low,'vivid',false);const start=performance.now();
 for(let i=0;i<600;i++){fx.advance(1/60);for(let j=0;j<240;j++)fx.add(['impact','nova','crit','shatter'][j%4],.3,800,'#ffb765',1);fx.draw(ctx,project,false);fx.draw(ctx,project,true);assert.ok(fx.activeCount()<=(low?16:48));}
 console.log(JSON.stringify({low,msPerVisualStep:+((performance.now()-start)/600).toFixed(3),active:fx.activeCount(),sampled:fx.sampled}));
 assert.ok(fx.sampled>0);fx.add('shatter',0,800,'#fff',2,true);assert.ok(fx.shake<=2.5);fx.configure(low,'vivid',true);assert.deepEqual(fx.camera(),{x:0,y:0});
 fx.advance(.1);assert.ok(fx.pool.every(p=>p.life<=p.duration||!p.life));fx.reset();assert.equal(fx.activeCount(),0);
}
energyStroke(ctx,[{x:1,y:2},{x:8,y:9}],'#fff',3,1,false);assert.equal(lightningPoints({x:0,y:0},{x:0,y:0}).length,7);
// Real simulated battle with/without rendering consumption: same choices, time and outcome.
function run(mode){const g=new Campaign({},19);g.reset();const fx=new CombatVFX();fx.configure(mode==='low',mode==='subtle'?'subtle':'vivid',mode==='subtle');
 let n=0;while(['playing','levelup'].includes(g.state)&&n++<14000){if(g.state==='levelup'){g.chooseLevel(choose(g.levelOffers,'electric'));continue;}steer(g);g.step(1/60);
 if(mode!=='off'){fx.advance(1/60);for(const e of g.events)if(e.x!==undefined&&e.z!==undefined)fx.add('impact',e.x,e.z);fx.draw(ctx,project,true);}g.events=[];}
 return {state:g.state,time:g.time,troops:[g.troops.m,g.troops.e],gold:g.coins,kills:g.kills,weapon:g.weapon,speed:g.speed,stage:g.stage,xp:g.weaponXp,offers:g.offers,perks:g.perks,rng:g.seed,procDropped:g.procDropped};}
const baseline=run('off');for(const mode of ['vivid','subtle','low'])assert.deepEqual(run(mode),baseline,mode+' must not alter simulation');
console.log('PASS: fixed VFX pool/admission, reduced shake, finite geometry and identical battle results with all visual modes. CPU timings exclude GPU rasterization.');
