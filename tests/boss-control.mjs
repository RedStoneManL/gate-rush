import {Campaign} from '../dist/action.mjs';
import {steer} from './v14-journey.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const rows=[];
for(const [name,perks] of Object.entries({bare:{},damage:{force:2,precision:1},electric:{spark:2,capacitor:2,tesla:1},thermal:{flame:1,cinder:2,afterglow:2}})){
 const g=new Campaign({},31);g.reset();g.entities=[];g.time=66;g.nextWave=1e9;g.perks=perks;
 let steps=0;while(g.state==='playing'&&steps++<100*60){steer(g);g.step(1/60);g.events=[];}
 rows.push({name,state:g.state,seconds:+g.bossElapsed.toFixed(1),hpLeft:g.boss?.hp.ratio(g.boss.max),dps:g.dps().format(),dropped:g.procDropped});
}
assert.equal(rows[0].state,'lost');assert.ok(rows.slice(1).every(r=>r.state==='won'));
fs.mkdirSync('reports',{recursive:true});fs.writeFileSync('reports/v14-boss-control.json',JSON.stringify(rows,null,2));
console.log(JSON.stringify(rows));
