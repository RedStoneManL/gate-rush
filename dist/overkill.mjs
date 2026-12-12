import {Campaign as ActionCampaign,Huge,LIMITS,TIMING} from './action.mjs';
import {recordImpact} from './feedback-data.mjs';
export {Huge,LIMITS,TIMING,PERKS,BIOMES,NODE_TYPES,ENEMY_INFO,WEAPONS} from './action.mjs';

export const OVERKILL=Object.freeze({duration:9,waveInterval:.65,waveSize:24});
const copyVictory=(value,seen=new Map())=>{
 if(value===null||typeof value!=='object')return value;
 if(seen.has(value))return seen.get(value);
 if(value instanceof Huge)return value.clone();
 const out=value instanceof Set?new Set():Array.isArray(value)?[]:{};seen.set(value,out);
 if(value instanceof Set){for(const item of value)out.add(copyVictory(item,seen));}
 else for(const [key,item]of Object.entries(value))out[key]=copyVictory(item,seen);
 return out;
};

// The battle is already won. This bounded encore reuses the player's actual build,
// then restores the exact victory snapshot so it cannot alter the next encounter.
export class Campaign extends ActionCampaign {
 emit(type,data={}){if(type==='overkill'&&this.events.length>=32)this.events.pop();super.emit(type,data);}
 reset(stress=false){super.reset(stress);this.overkill=null;this.lastOverkill=null;this.bossOverflow=new Huge();this.pendingOverkill=null;this._victorySnapshot=null;}
 selectNode(id){const ok=super.selectNode(id);if(ok){this.overkill=null;this.lastOverkill=null;this.bossOverflow=new Huge();this.pendingOverkill=null;}return ok;}
 nextStage(reward){const ok=super.nextStage(reward);if(ok){this.overkill=null;this.lastOverkill=null;this.bossOverflow=new Huge();this.pendingOverkill=null;this._victorySnapshot=null;}return ok;}
 rewardKill(o){if(!this.overkill?.active)return super.rewardKill(o);}
 killRewardWeight(o){return this.overkill?.active?0:super.killRewardWeight(o);}
 openLevelChoice(){return this.overkill?.active?false:super.openLevelChoice();}
 lose(fraction,message){if(!this.overkill?.active)return super.lose(fraction,message);}
 tickWorld(dt){if(!this.overkill?.active)return super.tickWorld(dt);}

 hit(target,damage,origin='direct'){
  if(!this.chainContext)return this.inChain(()=>this.hit(target,damage,origin),target);
  if(target.overkillCore){this.recordCoreDamage(damage,origin);return;}
  const alive=!target.dead,phase=target.phase;
  if(target.type==='boss'&&alive&&!(target.barrier>0)&&!this.overkill?.active){
   // Match campaign's existing warden mitigation before measuring discarded damage.
   const mitigated=this.entities.some(o=>!o.dead&&o.type==='warden'&&Math.abs(o.z-target.z)<500)?damage.mul(.65):damage;
   const threshold=phase<2?target.max.mul((2-phase)/3):new Huge();
   this.bossOverflow=this.bossOverflow.add(mitigated.sub(target.hp.sub(threshold)));
  }
  super.hit(target,damage,origin);
  if(alive&&target.dead){
   if(this.overkill?.active){this.overkill.kills++;}
   else if(target.type==='boss'&&this.state==='won')this.pendingOverkill={baseHp:target.max.clone(),x:target.x,z:target.z};
  }
 }
 deal(o,damage,origin='direct'){
  if(!o.overkillCore)return super.deal(o,damage,origin);
  if(!this.overkill?.active||o.dead)return false;
  if(!this.chainContext)return this.inChain(()=>this.deal(o,damage,origin),o);
  this.recordCoreDamage(damage.times(this.statusFactor(o)),origin);return true;
 }
 recordCoreDamage(damage,origin){
  if(!this.overkill?.active)return;
  this.overkill.damage=this.overkill.damage.add(damage);this.boss.flash=.12;
  this.recentDamage=this.recentDamage.add(damage);
  const key=origin==='direct'||origin==='secondary'?'main':origin==='weapon'?'weapon':origin==='burn'?'burn':'proc';
  this.damageBy[key]=(this.damageBy[key]||new Huge()).add(damage);
  // The core deliberately keeps its display HP; its confirmed damage is the
  // uncapped score above, so it must not depend on an HP-subtraction visual hook.
  recordImpact(this,this.boss,damage,origin);
 }
 overkillRatio(){const o=this.overkill||this.lastOverkill;return o?.baseHp.m?new Huge(o.damage.m/o.baseHp.m,o.damage.e-o.baseHp.e):new Huge();}
 overkillTier(){const n=this.overkillRatio();return !n.m||n.e<0?0:Math.min(4,1+Math.floor(n.e/2));}
 startOverkill(){
  if(!this.pendingOverkill||this.state!=='won'||this.overkill?.active)return false;
  const won=this.pendingOverkill;this.pendingOverkill=null;
  const ignored=new Set(['overkill','lastOverkill','pendingOverkill','_victorySnapshot']);
  const state=Object.fromEntries(Object.entries(this).filter(([key])=>!ignored.has(key)));
  this._victorySnapshot=copyVictory(state);
  this.overkill={active:true,elapsed:0,duration:OVERKILL.duration,damage:this.bossOverflow.clone(),initialOverflow:this.bossOverflow.clone(),baseHp:won.baseHp.clone(),kills:0,spawned:0,spawnDropped:0,peakEntities:1,phase:0,waves:0,nextWave:0,tier:0,procDropped:0};
  this.state='playing';this.entities=[];this.hazards=[];this.warning=null;this.actionFX=[];this.soulFX=[];this.blastQueue=[];
  this.windTime=0;this.windWarning=0;this.extraSpawned=true;this.bossClock=-1000;this.bossAddsClock=1000;this.bossElapsed=0;
  this.time=Math.max(TIMING.bossAt,this.time);this.nextWave=this.time+1000;
  this.boss={type:'boss',overkillCore:true,name:'失控核心',x:0,z:740,w:.9,hp:won.baseHp.clone(),max:won.baseHp.clone(),phase:2,barrier:0,flash:.15};
  this.put(this.boss);this.spawnOverkillWave();
  this.events=this.events.filter(e=>e.type!=='end');
  this.emit('overkill',{kind:'start',phase:0,x:won.x,z:won.z});return true;
 }
 spawnOverkillWave(){
  const o=this.overkill;if(!o?.active)return;
  const wave=o.waves++,phase=o.phase;
  for(let i=0;i<OVERKILL.waveSize;i++){
   const side=i%2?1:-1,col=Math.floor(i/2)%4,row=Math.floor(i/8);
   // Fixed stage-scaled fodder, in alternating side formations. No DPS inputs.
   const x=side*(.16+col*.19)+(wave%2?.025:-.025),z=640+row*105+(phase===1?col*25:phase===2?(3-col)*20:0);
   const before=this.entities.length;super.spawnEnemy(x,16+(i%3)*5,z,'swarm');
   if(this.entities.length===before){o.spawnDropped++;continue;}
   Object.assign(this.entities.at(-1),{summoned:true,overkillFodder:true});o.spawned++;
  }
  o.nextWave=o.waves*OVERKILL.waveInterval;o.peakEntities=Math.max(o.peakEntities,this.entities.length);
 }
 finishOverkill(){
  if(!this.overkill?.active||this.state!=='playing')return false;
  const o=this.overkill;o.active=false;o.procDropped=Math.max(0,this.procDropped-this._victorySnapshot.procDropped);
  const result=copyVictory(o),events=this.events.filter(e=>e.type!=='end');
  Object.assign(this,this._victorySnapshot);this._victorySnapshot=null;
  this.overkill=null;this.lastOverkill=result;this.pendingOverkill=null;this.state='won';this.warning=null;this.hazards=[];
  this.events=events;this.emit('overkill',{kind:'finish',x:0,z:740});this.emit('end');return true;
 }
 step(dt){
  if(this.state!=='playing')return;
  if(!this.overkill?.active){super.step(dt);if(this.pendingOverkill&&this.state==='won')this.startOverkill();return;}
  const o=this.overkill,remaining=o.duration-o.elapsed;
  if(remaining<=1e-8){this.finishOverkill();return;}
  dt=Math.min(dt,remaining);o.elapsed+=dt;
  if(o.elapsed>=o.duration-.5){
   if(!o.detonating){o.detonating=true;this.emit('overkill',{kind:'detonate',x:0,z:740});}
   for(const list of [this.weaponFX,this.actionFX,this.soulFX])for(let i=list.length-1;i>=0;i--){list[i].life-=dt;if(list[i].life<=0)list.splice(i,1);}
   this.critFlash=Math.max(0,this.critFlash-dt);
   this.totalTime+=dt;
   if(o.elapsed>=o.duration-1e-8)this.finishOverkill();
   return;
  }
  const phase=Math.min(2,Math.floor(o.elapsed/3));
  if(phase!==o.phase){o.phase=phase;this.emit('overkill',{kind:'phase',phase,x:0,z:740});}
  if(o.elapsed+1e-8>=o.nextWave&&o.elapsed<o.duration-1e-8)this.spawnOverkillWave();
  // Reuse all weapons/status/kill chains. The core cannot attack or die a second time.
  this.bossClock=-1000;this.bossAddsClock=1000;this.bossElapsed=0;this.warning=null;
  super.step(dt);this.warning=null;
  o.peakEntities=Math.max(o.peakEntities,this.entities.length);
  const tier=this.overkillTier();if(tier>o.tier){o.tier=tier;this.emit('overkill',{kind:'tier',tier,x:0,z:740});}
  if(o.elapsed>=o.duration-1e-8)this.finishOverkill();
 }
}
