import {Game,Huge,LIMITS,TIMING} from '../dist/engine.mjs';
import {pathToFileURL} from 'node:url';
const log=h=>h.m?Math.log10(h.m)+h.e:-300;
function gateScore(g,o){
 const seconds=Math.max(0,(o.z-170)/TIMING.scroll-.12);
 const predicted=g.gateState(o,o.damage.add(g.gateDps(o.kind).mul(seconds)));
 const b=predicted.breaks;
 if(o.kind==='add'){
  const gain=o.recruitUnit.times(predicted.layers).times(g.perkFactor('recruit',1.35)),flat=g.scale(Math.abs(o.value));
  const after=o.value<0?g.troops.add(gain).sub(flat):g.troops.add(gain).add(flat);
  return log(after)-log(g.troops);
 }
 if(o.kind==='mul')return log(new Huge(o.value).add(predicted.layers.mul(.005)));
 if(o.kind==='weapon')return Math.log10(1+.01*b)+(g.weapon<3&&g.weapon+Math.log(1+.01*b)/Math.log(1.1)>=3?.12:0);
 if(o.kind==='speed')return Math.log10(1+.008*b);
 if(o.kind==='shield')return .035*b/(1+g.shields);
 return .006*(8+b+g.stacks('frenzy')*4);
}
export function steer(g,route='balanced',mistakes=false){
 if(g.warning){
  if(route==='idle'||(mistakes&&g.attackNo%4===1)){g.targetX=g.warning.lanes[0];return;}
  g.targetX=[-.8,0,.8].find(x=>g.warning.lanes.every(l=>Math.abs(x-l)>g.warning.width+.05));return;
 }
 if(g.boss){g.targetX=0;return;}
 const nearest=g.entities.filter(o=>!o.dead&&o.z>140).sort((a,b)=>a.z-b.z)[0];
 if(!nearest)return;
 if(nearest.type==='gate'){
  const group=g.entities.filter(o=>o.row===nearest.row);
  let best;
  if(route==='idle')best=group[0];
  else if(route==='casual'){
   // No damage forecast: alternate sides, prioritize weapon early, avoid an uncharged red gate.
   best=group.find(o=>o.kind==='weapon'&&g.weapon<6)||group[(nearest.row+g.stage)%2];
   if(g.gateNegative(best))best=group.find(o=>o!==best);
  }else best=group.sort((a,b)=>gateScore(g,b)-gateScore(g,a))[0];
  if(mistakes&&nearest.row%4===0&&nearest.z>900){g.targetX=0;return;}
  g.targetX=best.x;
 }else g.targetX=nearest.z<320?(nearest.x<0?.6:-.6):nearest.x;
}
function chooseReward(g,route){
 const priorities=route==='critical'?['precision','edge','echo','force','rapid','frenzy','breach']:route==='gate'?['breach','recruit','bounty','force','rapid','guardian']:['force','rapid','breach','precision','echo','guardian','frenzy','recruit','edge','bounty','slayer','blood'];
 if(route==='casual'||route==='idle')return g.offers[0];
 return priorities.find(id=>g.offers.includes(id))||g.offers[0];
}
export function simulate({route='balanced',mistakes=false,stress=false,stages=10,balance={},seed=1}={}){
 const g=new Game(balance,seed);g.reset(stress);
 const rows=[];let maxEntities=0,hits=0,gates={};
 const apply=g.applyGate.bind(g);g.applyGate=o=>{gates[o.kind]=(gates[o.kind]||0)+1;apply(o);};
 for(let step=0;step<stages*170*60;step++){
  steer(g,route,mistakes);g.step(1/60);hits+=g.events.filter(e=>e.type==='hurt').length;g.events=[];
  maxEntities=Math.max(maxEntities,g.entities.length);
  if(!Number.isFinite(g.troops.m)||g.entities.length>LIMITS.entities)throw Error('Invalid simulation');
  if(g.state==='won'||g.state==='lost'||g.time>170){
   rows.push({stage:g.stage,state:g.state,army:g.troops.format(),armyLog:log(g.troops),weapon:g.weapon,speed:g.speed,dps:g.dps().format(),bossSeconds:g.boss?+(g.time-TIMING.bossAt).toFixed(1):null,hits,gates,perks:{...g.perks}});
   gates={};hits=0;if(g.state!=='won'||g.stage>=stages)break;
   if(!g.nextStage(chooseReward(g,route)))throw Error('Invalid reward choice');
  }
 }
 return {route,seed,mistakes,stress,maxEntities,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(['casual','balanced','critical','gate'].map(route=>simulate({route})),null,2));

