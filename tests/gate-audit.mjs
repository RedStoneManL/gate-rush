import {Game} from '../dist/engine.mjs';
import {steer} from './balance-audit.mjs';
for(const route of ['casual','balanced']){
 const g=new Game({},7);g.reset();let rows=[];const apply=g.applyGate.bind(g);
 g.applyGate=o=>{rows.push({stage:g.stage,kind:o.kind,breaks:o.breaks,remainingSeconds:o.remaining?Math.max(0,Math.log10(o.remaining.m/g.gateDps(o.kind).m)+o.remaining.e-g.gateDps(o.kind).e):0});apply(o);};
 for(let i=0;i<20*170*60;i++){
  steer(g,route);g.step(1/60);g.events=[];
  if(g.state==='won'){if(g.stage>=20)break;g.nextStage(g.offers[0]);}
  if(g.state==='lost'||g.time>170)break;
 }
 console.log(JSON.stringify({route,stage:g.stage,zero:rows.filter(x=>!x.breaks),samples:rows.filter(x=>x.stage===1||x.stage===g.stage-1)},null,2));
}
