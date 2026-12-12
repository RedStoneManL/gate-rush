import {Campaign} from '../dist/action.mjs';
import fs from 'node:fs';
export const priorities={ballistic:['precision','edge','echo','force','slayer','piercing','scatter','drone'],thermal:['cinder','scorch','afterglow','thermo','flame','flashover','heat','rocket'],electric:['spark','capacitor','resonance','feedback','tesla','precision','charge','drone'],weak:['wideband','recruit','guardian','harvester','breach']};
export function choose(ids,profile){const pref=priorities[profile];return [...ids].sort((a,b)=>(pref.indexOf(a)<0?99:pref.indexOf(a))-(pref.indexOf(b)<0?99:pref.indexOf(b)))[0];}
export function steer(g){
 const incoming=g.entities.filter(o=>!o.dead&&o.z>170&&o.z<1860).sort((a,b)=>a.z-b.z);
 const t=incoming[0];if(t)g.targetX=t.type==='gate'?g.nodeX(t):t.x+(t.type==='bulwark'?.28:0);
 g.fireMode=g.stacks('scatter')&&t?.type!=='gate'&&t?.z<900?'scatter':'rail';
 if(g.warning)g.targetX=[-.8,0,.8].find(x=>g.warning.lanes.every(l=>Math.abs(x-l)>g.warning.width+.1))??0;
 if(g.hazards.length)g.targetX=[-.8,0,.8].find(x=>g.hazards.every(h=>h.lanes.every(l=>Math.abs(x-l)>h.width+.1)))??0;
 for(const c of incoming)if(c.type==='charger'&&c.ramState==='rush'&&c.z<650&&Math.abs(c.x-g.x)<.3){g.targetX=c.x>0?-.6:.6;g.dash(g.targetX>g.x?1:-1);}
}
export function run(seed,profile,route='battle',firstOnly=false){
 const g=new Campaign({},seed);g.reset();let steps=0;const fights=[],services=[];
 while(steps++<180000&&!['lost','cleared'].includes(g.state)){
  if(g.state==='levelup'){g.chooseLevel(choose(g.levelOffers,profile));continue;}
  if(g.state==='map'){
   const nodes=g.route.flat().filter(n=>g.reachable(n));
   const pref=route==='battle'?['battle','elite','rest','shop','event','boss']:route==='shop'?['shop','rest','event','battle','elite','boss']:['event','rest','shop','battle','elite','boss'];
   const node=[...nodes].sort((a,b)=>pref.indexOf(a.type)-pref.indexOf(b.type))[0];g.selectNode(node.id);continue;
  }
  if(g.state==='service'){
   const before=g.dps(),gold=g.coins,type=g.roomType,perks=Object.values(g.perks).reduce((a,b)=>a+b,0);
   const available=()=>g.roomChoices.filter(c=>!c.sold&&c.cost<=g.coins);
   let guard=0;while(g.state==='service'&&available().length&&guard++<4){const opts=available();const preferred=choose(opts.map(c=>c.perk).filter(Boolean),profile);const item=opts.find(c=>c.perk===preferred)||opts[0];if(!g.buyChoice(g.roomChoices.indexOf(item)))break;}
   if(g.state==='service')g.leaveService();
   services.push({type,stage:g.stage,spent:gold-g.coins,stacks:Object.values(g.perks).reduce((a,b)=>a+b,0)-perks,dpsFactor:+(10**(Math.log10(g.dps().m/before.m)+g.dps().e-before.e)).toFixed(2)});continue;
  }
  if(g.state==='won'){
   fights.push({stage:g.stage,seconds:+g.time.toFixed(1),bossSeconds:+g.bossElapsed.toFixed(1),dps:g.dps().format(),gold:g.roomEconomy.gold,xp:g.roomEconomy.xp,levels:g.weaponRanks,troops:g.troops.format()});
   if(firstOnly)break;g.nextStage(choose(g.offers,profile));continue;
  }
  steer(g);g.step(1/60);g.events=[];
 }
 return {seed,profile,route,state:g.state,act:g.act,stage:g.stage,time:+g.time.toFixed(1),bossHP:g.boss?.hp.ratio(g.boss.max),reason:g.lossReason,levels:g.weaponRanks,fights,services,procDropped:g.procDropped||0};
}
if(process.argv[1]?.endsWith('v14-journey.mjs')){
 const first=process.argv.includes('--first'),reports=[];
 for(const profile of ['ballistic','thermal','electric'])for(const route of first?['battle']:['battle','shop','event'])for(const seed of [1,7,19])reports.push(run(seed,profile,route,first));
 fs.mkdirSync('reports',{recursive:true});fs.writeFileSync('reports/v14-journey.json',JSON.stringify(reports,null,2));
 console.log(JSON.stringify(reports.map(({fights,services,...r})=>({...r,fights:fights.length,killGold:fights[0]?.gold,firstLevels:fights[0]?.levels,firstBoss:fights[0]?.bossSeconds})),null,2));
}
