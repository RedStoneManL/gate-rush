// Equal 6-pick budgets, one starter weapon, fixed stationary targets; no hidden player-dependent HP.
// Diagnostic: this is not a full-run win-rate estimate.
import {Campaign,Huge} from '../dist/campaign.mjs';
const builds={
 baseline:{},force:{force:6},glass:{blood:6},critical:{precision:4,edge:2},
 crit_proc:{precision:1,capacitor:1,feedback:1,resonance:1,scorch:1,spark:1},
 thermal:{cinder:1,catalyst:1,thermo:1,capacitor:1,flashover:1,feedback:1},
 storm:{spark:2,capacitor:2,feedback:1,resonance:1},
 hybrid:{precision:1,cinder:1,catalyst:1,capacitor:1,feedback:1,resonance:1}
};
function run(perks,seed,groups=1){
 const g=new Campaign({},seed);g.reset();g.entities=[];g.nextWave=200;g.perks={drone:1,...perks};
 let total=new Huge(),warm=new Huge(),peak=0;
 // Large boss-like dummies avoid overkill and deaths. A separate campaign test covers live fights.
 for(let k=0;k<groups;k++){const hp=new Huge(1e12);g.put({type:'boss',x:0,z:600+k*20,w:.9,hp,max:hp.clone(),phase:2,barrier:0});}
 const healthLost=()=>g.entities.reduce((sum,o)=>sum.add(o.max.sub(o.hp)),new Huge());
 for(let i=0;i<30*60;i++){g.step(1/60);g.events=[];if(i===5*60-1)warm=healthLost();peak=Math.max(peak,g.procWork);}
 total=healthLost();
 return {dps:total.m*10**total.e/30,warm:warm.m*10**warm.e/5,peak,dropped:g.procDropped};
}
const report={};
for(const groups of [1,4]){
 const table={};
 for(const [name,perks]of Object.entries(builds)){
  const samples=Array.from({length:12},(_,i)=>run(perks,i+1,groups));
  table[name]={dps:Math.round(samples.reduce((s,x)=>s+x.dps,0)/samples.length),first5s:Math.round(samples.reduce((s,x)=>s+x.warm,0)/samples.length),maxWork:Math.max(...samples.map(x=>x.peak)),dropped:samples.reduce((s,x)=>s+x.dropped,0)};
 }
 for(const row of Object.values(table))row.relative=+(row.dps/table.baseline.dps).toFixed(2);
 report[groups===1?'single':'fourTargets']=table;
}
console.log(JSON.stringify(report,null,2));
