import assert from 'node:assert/strict';
import {drawOverkillCore,drawOverkillScene} from '../dist/overkill-view.mjs';

const project=(x,z)=>({x:270+x*170,y:800-z*.3,s:.8});
function canvasLog(){
 const calls=[],state={depth:0,draws:0,arcs:0,ellipses:0,rotations:0};
 const ctx=new Proxy({}, {
  get:(_,key)=>key==='save'?()=>{state.depth++;}:key==='restore'?()=>{assert.ok(state.depth>0,'unmatched restore');state.depth--;}:(...args)=>{
   for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value),'non-finite '+key);
   if(['fill','stroke','fillRect'].includes(key))state.draws++;
   if(key==='arc')state.arcs++;if(key==='ellipse')state.ellipses++;if(key==='rotate'&&args[0]!==0)state.rotations++;
   calls.push([key,...args]);
  },
  set:(obj,key,value)=>{if(typeof value==='number')assert.ok(Number.isFinite(value),'non-finite '+key);obj[key]=value;return true;}
 });return {ctx,calls,state};
}
const gameAt=(elapsed,tier=0)=>Object.freeze({themeIndex:2,overkill:Object.freeze({active:true,elapsed,duration:9,phase:Math.min(2,Math.floor(elapsed/3)),tier,detonating:elapsed>=8.5}),boss:Object.freeze({x:0,z:740,flash:0})});
const originalRandom=Math.random;Math.random=()=>{throw new Error('Decorative core cannot consume RNG');};
try{
 for(const low of [false,true])for(const strength of [.45,1])for(const reduced of [false,true])for(const tier of [0,4])for(const elapsed of [0,.3,.65,2.9,3,5.9,6,8.49,8.5,8.69,8.71,8.9,9]){
  const {ctx,state}=canvasLog(),game=gameAt(elapsed,tier),before=JSON.stringify(game),options={low,strength,reduced};
  drawOverkillScene(ctx,project,game,options,false);drawOverkillCore(ctx,project,game,options);drawOverkillScene(ctx,project,game,options,true);
  assert.equal(state.depth,0);assert.equal(JSON.stringify(game),before,'core rendering must not mutate the game');
  assert.ok(state.draws<=(low?13:17),'fixed primitive budget');
  assert.ok(state.arcs<=1,'only the bare-core phase has one interrupted ring');
  assert.ok(state.ellipses<=2,'one dark footprint plus at most one final shock ring');
  if(reduced)assert.equal(state.rotations,0,'reduced motion has no rotation impulse');
 }
 // The three phases have different geometry, not just different paint.
 const shapes=[1,4,7].map(t=>{const log=canvasLog();drawOverkillCore(log.ctx,project,gameAt(t),{low:false,strength:1,reduced:false});return JSON.stringify(log.calls);});
 assert.notEqual(shapes[0],shapes[1]);assert.notEqual(shapes[1],shapes[2]);
 // Armor peels once then rests; it does not keep circling among the weapons.
 const first=canvasLog(),later=canvasLog();drawOverkillCore(first.ctx,project,gameAt(1),{});drawOverkillCore(later.ctx,project,gameAt(2.8),{});
 assert.deepEqual(first.calls,later.calls,'settled armor must stay still');
 // More overkill damage changes emphasis, not the quantity of ambient geometry.
 for(const time of [1,4,7,8.9]){
  const small=canvasLog(),huge=canvasLog();for(const [log,tier]of [[small,0],[huge,4]]){const game=gameAt(time,tier);drawOverkillScene(log.ctx,project,game,{},false);drawOverkillCore(log.ctx,project,game,{});drawOverkillScene(log.ctx,project,game,{},true);}
  assert.equal(small.state.draws,huge.state.draws);assert.equal(small.state.arcs,huge.state.arcs);assert.equal(small.state.ellipses,huge.state.ellipses);
 }
 for(const time of [0,4,7,8.6]){const log=canvasLog();drawOverkillScene(log.ctx,project,gameAt(time),{},true);assert.equal(log.state.draws,0,'foreground clear until the single final shock');}
 const final=canvasLog();drawOverkillScene(final.ctx,project,gameAt(8.8),{},true);assert.equal(final.state.ellipses,1,'exactly one final shock front');
 const idle=canvasLog();drawOverkillCore(idle.ctx,project,{overkill:null},{});drawOverkillScene(idle.ctx,project,{overkill:null},{},false);assert.equal(idle.state.draws,0);
 const invalid=canvasLog();drawOverkillCore(invalid.ctx,()=>({x:NaN,y:0,s:1}),gameAt(4),{});drawOverkillScene(invalid.ctx,()=>({x:0,y:0,s:Infinity}),gameAt(4),{},false);assert.equal(invalid.state.depth,0);
}finally{Math.random=originalRandom;}
console.log('PASS: opaque phase-specific core, one-time armor peel, one final shock, bounded geometry independent of score, no RNG/game mutation, finite balanced Canvas and reduced-motion rotation suppression.');
