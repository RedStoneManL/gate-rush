import {resetFeedback,withFeedback,withDamageFeedback,tagFeedbackEvent,withTriggerFeedback,recordImpact} from './feedback-data.mjs';
// A fixed-size decimal representation: arithmetic cost does not grow with troop count.
export class Huge {
  constructor(m = 0, e = 0) {
    if (!Number.isFinite(m) || !Number.isFinite(e)) throw new RangeError('Non-finite number');
    this.m = Math.max(0, m); this.e = Math.trunc(e);
    if (this.m) { const n = Math.floor(Math.log10(this.m)); this.m /= 10 ** n; this.e += n; }
    else this.e = 0;
    if (this.m >= 10) { this.m /= 10; this.e++; }
  }
  clone() { return new Huge(this.m, this.e); }
  static fromLog(lg) { const e = Math.floor(lg); return new Huge(10 ** (lg - e), e); }
  times(b) { return new Huge(this.m * b.m, this.e + b.e); }
  decimal() { return this.e < 4 ? Number((this.m * 10 ** this.e).toFixed(2)).toString() : this.format(); }
  cmp(b) { if (!this.m || !b.m) return Math.sign(this.m - b.m); return this.e === b.e ? Math.sign(this.m - b.m) : Math.sign(this.e - b.e); }
  add(b) { if (!this.m) return b.clone(); if (!b.m) return this.clone(); const e = Math.max(this.e, b.e); return new Huge(this.m * 10 ** Math.max(-320, this.e - e) + b.m * 10 ** Math.max(-320, b.e - e), e); }
  sub(b) { if (this.cmp(b) <= 0) return new Huge(); return new Huge(Math.max(0, this.m - b.m * 10 ** Math.max(-320, b.e - this.e)), this.e); }
  mul(n) { if (!Number.isFinite(n) || n < 0) throw new RangeError('Invalid multiplier'); return new Huge(this.m * n, this.e); }
  ratio(b) { if (!b.m) return this.m ? 1 : 0; if (this.cmp(b) >= 0) return 1; return Math.min(1, Math.max(0, this.m / b.m * 10 ** Math.max(-320, this.e - b.e))) || 0; }
  floor() { return this.e < 14 ? new Huge(Math.floor(this.m * 10 ** this.e + 1e-8)) : this.clone(); }
  format() {
    if (!this.m) return '0';
    if (this.e < 4) return Math.floor(this.m * 10 ** this.e + 1e-7).toLocaleString('en-US');
    for (const [p, s] of [[12, '兆'], [8, '亿'], [4, '万']]) if (this.e >= p && this.e < p + 4) return (this.m * 10 ** (this.e - p)).toLocaleString('en-US', {maximumFractionDigits: 1}) + s;
    return this.m.toFixed(2).replace(/\.?0+$/, '') + 'e' + this.e;
  }
}

export const LIMITS = Object.freeze({ entities: 240, soldiers: 60, tracers: 84, particles: 128, labels: 12, steps: 5, targetsPerShot: 5, procEvents: 32, procTargets: 4, procPerStep: 128 });
export const TIMING = Object.freeze({ wavesEnd: 63, bossAt: 66, scroll: 230, waveInterval: 4.2, gateGap: 900 });
export const BALANCE = Object.freeze({damagePerLevel:.10,speedPerLevel:.08,frenzyMultiplier:1.5,comboPerKill:.025,recruitGrowth:2,enemyGrowth:3.8,bossGrowth:3.4,bossHp:32000,threatPowerGrowth:0,threatSpeedGrowth:0,gateHpGrowth:3.8,arrivalReinforcement:1.25});
export const PERKS = Object.freeze([
  {
    "id": "force",
    "name": "重型弹药",
    "tag": "火力",
    "description": "每层：常驻伤害 ×1.30。",
    "max": null
  },
  {
    "id": "rapid",
    "name": "疾速扳机",
    "tag": "射速",
    "description": "每层：常驻射速 ×1.25。",
    "max": null
  },
  {
    "id": "precision",
    "name": "精准瞄准",
    "tag": "暴击",
    "description": "每层：暴击率 +25 个百分点，暴击倍率 +0.25。最多 4 层；超过 100% 的暴击率等额转为暴击倍率。",
    "max": 4
  },
  {
    "id": "edge",
    "name": "致命弹头",
    "tag": "暴击",
    "description": "每层：暴击率 +10 个百分点，基础暴击倍率 ×1.35。",
    "max": null
  },
  {
    "id": "breach",
    "name": "破门专家",
    "tag": "打门",
    "description": "每层：对数字门伤害 ×1.45，暴击同样放大。",
    "max": null
  },
  {
    "id": "recruit",
    "name": "增援协议",
    "tag": "人数",
    "description": "每层：打门获得的额外增援与救援人数 ×1.35。",
    "max": null
  },
  {
    "id": "frenzy",
    "name": "狂热引擎",
    "tag": "狂热",
    "description": "每层：狂热倍率 +0.25；狂热时长 +4 秒；每关开场狂热。",
    "max": null
  },
  {
    "id": "echo",
    "name": "回响弹仓",
    "tag": "连射",
    "description": "每第 5 次主武器命中追加 150%／层伤害，继承本次暴击。",
    "max": null
  },
  {
    "id": "bounty",
    "name": "战场征募",
    "tag": "击杀",
    "description": "每层：击杀普通目标补充当前人数的 1% 与关卡基础增援。",
    "max": null
  },
  {
    "id": "guardian",
    "name": "护盾共振",
    "tag": "防御",
    "description": "每层：每关 +1 护盾；有护盾时伤害 ×1.20。",
    "max": null
  },
  {
    "id": "slayer",
    "name": "巨兽猎手",
    "tag": "首领",
    "description": "每层：对首领伤害 ×1.45。",
    "max": null
  },
  {
    "id": "blood",
    "name": "玻璃大炮",
    "tag": "风险",
    "description": "每层：常驻伤害 ×1.40；受击损兵比例 ×1.25，最多损失 90%。",
    "max": null
  },
  {
    "id": "scorch",
    "name": "燃烧弹芯",
    "tag": "暴击",
    "description": "每层暴击率 +10 个百分点；暴击附加 70% 伤害为燃烧，后续每层燃烧量 ×1.35。",
    "max": null
  },
  {
    "id": "catalyst",
    "name": "热反应剂",
    "tag": "状态",
    "description": "对燃烧中的目标，所有伤害每层 ×1.30。",
    "max": null
  },
  {
    "id": "fracture",
    "name": "侵蚀弹头",
    "tag": "命中",
    "description": "直接命中施加 1 层侵蚀，最多 8 层，持续 3 秒；每层使所有伤害增加 4%／强化层。",
    "max": null
  },
  {
    "id": "capacitor",
    "name": "脉冲电容",
    "tag": "命中",
    "description": "一轮命中 +1 电荷，暴击额外 +1；满 8 点放电，对最多 3 个目标造成 220% 标准弹伤。后续每层伤害 ×1.50。",
    "max": null
  },
  {
    "id": "rupture",
    "name": "破裂弹壳",
    "tag": "击杀",
    "description": "击杀普通敌人向附近最多 4 个敌人爆破，造成 250% 标准弹伤；后续每层 ×1.35。爆破可触发其他命中特效。",
    "max": null
  },
  {
    "id": "momentum",
    "name": "战斗惯性",
    "tag": "破层",
    "description": "击杀或打穿门层获得 1 点动量，最多 10 点；每点增伤 4%／层，停手 3 秒后逐点衰减。",
    "max": null
  },
  {
    "id": "recycler",
    "name": "应急反应堆",
    "tag": "防护",
    "description": "获得护盾时狂热 +1 秒／层；护盾挡伤时狂热 +3 秒／层。",
    "max": null
  },
  {
    "id": "aegis",
    "name": "结晶装甲",
    "tag": "暴击",
    "description": "每累计 12 次暴击获得 1 护盾；最多储备 3 个／层，达到上限时不储存进度。",
    "max": null
  },
  {
    "id": "cinder",
    "name": "余烬弹",
    "tag": "命中",
    "description": "命中附加本次伤害的 35% 为燃烧；后续每层燃烧量 ×1.35。特效命中也可点燃。",
    "max": null
  },
  {
    "id": "fervor",
    "name": "肾上腺素",
    "tag": "暴击",
    "description": "每轮暴击延长狂热 0.30 秒／层，最多延长至 12 秒；对狂热门无效。",
    "max": null
  },
  {
    "id": "spark",
    "name": "弧光线圈",
    "tag": "命中",
    "description": "每轮命中有 24% 概率放电，对最多 3 个目标造成 100% 标准弹伤；每层额外 +10 个百分点、伤害 ×1.50（首层除外）。最终触发率最多 90%。",
    "max": null
  },
  {
    "id": "feedback",
    "name": "回授校准",
    "tag": "反馈",
    "description": "暴击获得 1 层校准，放电获得 2 层，最多 10 层；每层校准 +3 个百分点暴击率、弧光概率 +6%（相乘）、特效伤害 +4%／强化层。停火 4 秒后衰减。",
    "max": null
  },
  {
    "id": "resonance",
    "name": "谐振引信",
    "tag": "特效",
    "description": "特效命中可以暴击并触发暴击效果；每层特效伤害 ×1.20。持续燃烧本身不暴击。",
    "max": null
  },
  {
    "id": "thermo",
    "name": "热电转换",
    "tag": "燃烧",
    "description": "存在燃烧目标时每 0.5 秒获得 4 电荷／层；每层燃烧伤害 ×1.35。全队共享热电周期。",
    "max": null
  },
  {
    "id": "flashover",
    "name": "爆燃引信",
    "tag": "放电",
    "description": "放电命中燃烧目标时，消耗其 35% 剩余燃烧，立即爆燃并波及最多 2 个邻近敌人；后续每层爆燃伤害 ×1.35。爆燃不回填燃烧。",
    "max": null
  },
  {
    "id": "salvage",
    "name": "碎层回收",
    "tag": "破层",
    "description": "破门层或击杀获得 3 电荷／层，狂热 +0.35 秒／层（最多延至 12 秒）。同轮攻击按一次回收；狂热门不续狂热。",
    "max": null
  },
  {
    "id": "shieldcoil",
    "name": "应激线圈",
    "tag": "护盾",
    "description": "获得或消耗护盾时，向最多 4 个目标放电，造成 160% 标准弹伤；后续每层 ×1.35。冷却 0.5 秒。",
    "max": null
  }
]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export class Game {
  constructor(balance={},seed=Math.floor(Math.random()*4294967296)) { this.balance={...BALANCE,...balance};this.seed=seed>>>0;this.reset();this.state='menu'; }
  random(stream='combat') { const key=stream==='offer'?'offerSeed':'combatSeed';this[key]=(Math.imul(this[key],1664525)+1013904223)>>>0;return this[key]/4294967296; }
  reset(stress = false) {
    resetFeedback(this);
    this.resetTriggers();
    this.momentum=0;this.momentumClock=0;this.charge=0;this.critCount=0;this.recentDamage=new Huge();this.damageWindow=0;this.measuredDps=new Huge();this.perks={};this.gateWear={};this.offers=[];this.combatSeed=this.seed;this.offerSeed=(this.seed^0x9e3779b9)>>>0;this.salvos=0;this.critFlash=0;this.lastCrit=false;
    this.state='playing'; this.stress=stress; this.stage=1; this.time=0; this.totalTime=0; this.x=0; this.targetX=0;
    this.troops=stress?new Huge(2.4,1001):new Huge(24); this.peak=this.troops.clone(); this.weapon=1; this.speed=1;
    this.shields=0; this.rage=0; this.combo=0; this.comboClock=0; this.stageKills=0;
    this.entities=[]; this.events=[]; this.rowId=0; this.wave=0; this.nextWave=3.2; this.shot=0; this.kills=0;
    this.boss=null; this.warning=null; this.bossClock=0; this.attackNo=0; this.hitFlash=0;
    this.spawnGate('add',12,'mul',1.10,1300);
  }
  emit(type,data={}) { if(this.events.length<32)this.events.push({type,...data}); }
  scale(n,growth=this.balance.recruitGrowth) { return n?Huge.fromLog(Math.log10(n)+(this.stage-1)*Math.log10(growth)+(this.stress?1000:0)):new Huge(); }
  healthScale(n) {
    const s=this.stage-1,late=Math.max(0,s-8);
    // Stage-only curve: never reads player DPS, army, upgrades or chosen rewards.
    return Huge.fromLog(Math.log10(n)+s*(.62+Math.log10(2))+.02*s*s+.20*late*late+(this.stress?1000:0));
  }
  threatScale(n) { return this.healthScale(n); }
  bossBaseHp() { return this.balance.bossHp; }
  collisionDamage(o) { return o.type==='armored'?.35:o.type==='crate'?.3:.2; }
  activeSets() {
    const count=['scorch','catalyst','cinder'].filter(id=>this.stacks(id)>0).length;
    return count>=2?[{name:'余热回路',effect:count>=3?'燃烧持续 3 秒，燃烧伤害 ×1.50':'燃烧持续 3 秒'}]:[];
  }
  thermalCount() { return ['scorch','catalyst','cinder'].filter(id=>this.stacks(id)>0).length; }
  gainMomentum() { if(this.stacks('momentum')){this.momentum=Math.min(10,this.momentum+1);this.momentumClock=3;} }
  statusFactor(o) { return (o.burnTime>0?this.perkFactor('catalyst',1.3):new Huge(1)).mul(1+(o.fracture||0)*.04*this.stacks('fracture')); }
  resetTriggers() {
    this.focus=0;this.focusClock=0;this.heatClock=.5;this.shieldClock=0;
    this.chainContext=null;this.procWork=0;this.procPeak=0;this.procDropped=0;
    this.procCounts={};this.lastProcCounts={};this.damageBy={};this.lastDamageBy={};
  }
  procScale(id,base=1.35) { return this.stacks(id)?Huge.fromLog((this.stacks(id)-1)*Math.log10(base)):new Huge(); }
  effectFactor() { return this.perkFactor('resonance',1.2).mul(1+.04*this.focus*this.stacks('feedback')); }
  countProc(id) { this.procCounts[id]=(this.procCounts[id]||0)+1; }
  addFocus(n) { if(this.stacks('feedback')){this.focus=Math.min(10,this.focus+n);this.focusClock=4;} }
  // One shared chain per volley. A named proc fires once in that chain, even across AoE branches.
  // Persistent resources survive into later volleys: feedback is temporal, never recursive JS calls.
  inChain(action,target) {
    if(this.chainContext)return action();
    const ctx={queue:[],seen:new Set(),seed:this.rawDps(target?.kind!=='rage').mul(.1),target};
    this.chainContext=ctx;
    try {
      const result=action();
      for(let i=0;i<ctx.queue.length&&i<LIMITS.procEvents;i++){
        if(this.procWork>=LIMITS.procPerStep){this.procDropped+=ctx.queue.length-i;break;}
        this.procWork++;withTriggerFeedback(this,ctx.queue[i],()=>this.handleTrigger(ctx.queue[i]));
      }
      this.procPeak=Math.max(this.procPeak,this.procWork);return result;
    } finally {this.chainContext=null;}
  }
  trigger(event) {
    if(!this.chainContext)return this.inChain(()=>this.trigger(event),event.target);
    if(this.chainContext.queue.length<LIMITS.procEvents)this.chainContext.queue.push(tagFeedbackEvent(this,event));else this.procDropped++;
  }
  once(id) { const set=this.chainContext.seen;if(set.has(id))return false;set.add(id);return true; }
  nearby(center,limit=LIMITS.procTargets) {
    // Effects cannot jump across an intact gate to an enemy hidden behind it.
    if(center?.type==='gate')return center.dead?[]:[center];
    return this.entities.filter(o=>!o.dead&&o.type!=='gate'&&!(o.barrier>0)&&o.z>=170&&o.z<1860&&(!center||Math.abs(o.z-center.z)<650)&&!this.entities.some(g=>!g.dead&&g.type==='gate'&&g.z<o.z)).sort((a,b)=>Math.abs(a.z-(center?.z||170))-Math.abs(b.z-(center?.z||170))).slice(0,limit);
  }
  deal(o,damage,origin='direct') {
    if(!this.chainContext)return this.inChain(()=>this.deal(o,damage,origin),o);
    if(o.dead||o.barrier>0)return false;
    return withDamageFeedback(this,origin,()=>{
    const phase=o.phase,burning=o.burnTime>0;
    const actual=damage.times(this.statusFactor(o));let done;
    if(o.type==='gate'){done=actual;this.hitGate(o,actual);}
    else {const before=o.hp.clone();this.hit(o,actual,origin);done=before.sub(o.hp);}
    this.recentDamage=this.recentDamage.add(done);
    const key=origin==='direct'||origin==='secondary'?'main':origin==='weapon'?'weapon':origin==='burn'?'burn':'proc';
    this.damageBy[key]=(this.damageBy[key]||new Huge()).add(done);
    recordImpact(this,o,done,origin,{burning,phaseBreak:o.type==='boss'&&o.phase!==phase});return true;
    });
  }
  ignite(o,damage) {
    if(!damage.m||o.dead||o.barrier>0)return;
    o.burn=(o.burn||new Huge()).add(damage);o.burnTime=this.thermalCount()>=2?3:2;
  }
  attackVolley(targets,damage,critical,{origin='direct',flame=0,coefficient=1,weapon='rifle'}={}) {
    const first=targets.find(o=>!o.dead&&!(o.barrier>0));if(!first)return;
    return withFeedback(this,{source:weapon,critical,parent:null,trigger:null,fromX:this.x,fromZ:140},()=>this.inChain(()=>{
      for(const o of targets.slice(0,64)){
        const d=origin==='weapon'&&o.type==='boss'?damage.times(this.perkFactor('slayer',1.45)):damage;
        if(!this.deal(o,d,origin))continue;
        if(this.stacks('fracture')&&!o.dead){o.fracture=Math.min(8,(o.fracture||0)+1);o.fractureTime=3;}
        const burn=this.procScale('cinder').mul(.35).add(critical?this.procScale('scorch').mul(.70):new Huge()).add(new Huge(flame));
        this.ignite(o,d.times(burn));
      }
      this.trigger({type:'hit',target:first,critical,coefficient});
    },first));
  }
  directHit(o,damage,critical) { return this.attackVolley([o],damage,critical); }
  grantShield(n) {
    if(n<=0)return;this.shields=Math.min(Number.MAX_VALUE,this.shields+n);
    if(this.stacks('recycler'))this.addRage(this.stacks('recycler'));
    const current=this.chainContext?.target;
    this.trigger({type:'shield',target:current&&!current.dead?current:this.nearby()[0]});
  }
  addCharge(n,target) {
    if(!this.stacks('capacitor'))return;
    this.charge=Math.min(16,this.charge+n);
    if(this.charge>=8&&!this.chainContext.seen.has('pulse')){
      this.charge-=8;this.procHit('pulse',target,this.chainContext.seed.times(this.procScale('capacitor',1.5)).mul(2.2),3,true);
    }
  }
  procHit(id,target,damage,limit=3,discharge=false) {
    if(!this.once(id))return;
    const targets=this.nearby(target,limit);if(!targets.length)return;
    const critical=!!this.stacks('resonance')&&this.random()<this.critChance();
    const d=damage.times(this.effectFactor()).mul(critical?this.critMultiplier():1);
    return withFeedback(this,{source:id,critical,fromX:target?.x??this.x,fromZ:target?.z??140,fromLift:target?.type==='boss'?78:target?.type==='swarm'?16:27},()=>{
    this.countProc(id);
    for(const o of targets){
      const scaled=d.times(o.type==='gate'?this.perkFactor('breach',1.45):o.type==='boss'?this.perkFactor('slayer',1.45):new Huge(1));
      if(!this.deal(o,scaled,id))continue;
      if(this.stacks('fracture')&&!o.dead){o.fracture=Math.min(8,(o.fracture||0)+1);o.fractureTime=3;}
      // A consumed burn reservoir cannot refill itself with its own explosion damage.
      // Other hit/crit effects still run and can ignite from their independent standard-shot seed.
      if(id!=='flashover')this.ignite(o,scaled.times(this.procScale('cinder').mul(.35).add(critical?this.procScale('scorch').mul(.7):new Huge())));
    }
    this.trigger({type:'hit',target:targets[0],critical,coefficient:.5});
    if(discharge)this.trigger({type:'discharge',target:targets[0]});
    this.emit('proc',{id,critical,paths:targets.map(o=>({x:o.x,z:o.z})),x:targets[0].x,z:targets[0].z});
    });
  }
  handleTrigger(e) {
    const t=e.target,ctx=this.chainContext;
    if(e.type==='hit'){
      if(e.critical){
        this.countProc('crit');this.addFocus(1);
        if(this.stacks('aegis')){
          if(this.shields<3*this.stacks('aegis')){if(++this.critCount>=12){this.critCount=0;this.grantShield(1);}}
          else this.critCount=0;
        }
        if(t?.kind!=='rage'&&this.stacks('fervor'))this.rage=Math.max(this.rage,Math.min(12,this.rage+.30*this.stacks('fervor')));
      }
      this.addCharge((e.critical?2:1)*e.coefficient,t);
      const chance=Math.min(.90,(.24+.10*Math.max(0,this.stacks('spark')-1))*(1+.06*this.focus));
      if(this.stacks('spark')&&!ctx.seen.has('spark')&&this.random()<chance*e.coefficient)
        this.procHit('spark',t,ctx.seed.times(this.procScale('spark',1.5)),3,true);
    }
    if(e.type==='discharge'){
      this.addFocus(2);
      if(this.stacks('flashover')&&t&&!t.dead&&t.burn?.m&&!ctx.seen.has('flashover')){
        const stored=t.burn.mul(.35);t.burn=t.burn.sub(stored);
        // Stored burn already includes its original hit's target bonuses; don't reapply them.
        const divisor=t.type==='gate'?this.perkFactor('breach',1.45):t.type==='boss'?this.perkFactor('slayer',1.45):new Huge(1);
        const seed=new Huge(stored.m/divisor.m,stored.e-divisor.e);
        this.procHit('flashover',t,seed.times(this.procScale('flashover')),3);
      }
    }
    if(e.type==='kill'||e.type==='break'){
      if(this.stacks('salvage')&&this.once('salvage')){
        this.addCharge(3*this.stacks('salvage'),t);this.countProc('salvage');
        if(t?.kind!=='rage')this.rage=Math.max(this.rage,Math.min(12,this.rage+.35*this.stacks('salvage')));
      }
      if(e.type==='kill'&&this.stacks('rupture'))this.procHit('rupture',t,ctx.seed.times(this.procScale('rupture')).mul(2.5),4);
    }
    if(e.type==='heat')this.addCharge(4*this.stacks('thermo'),t);
    if(e.type==='shield'&&this.stacks('shieldcoil')&&this.shieldClock<=0&&t){
      this.shieldClock=.5;this.procHit('shieldcoil',t,ctx.seed.times(this.procScale('shieldcoil')).mul(1.6),4,true);
    }
  }
  tickTriggers(dt) {
    this.procWork=0;this.shieldClock=Math.max(0,this.shieldClock-dt);
    this.focusClock=Math.max(0,this.focusClock-dt);
    if(!this.focusClock&&this.focus){this.focus--;this.focusClock=.5;}
    this.heatClock-=dt;
    if(this.heatClock<=1e-9){
      this.heatClock+=.5;
      const target=this.entities.find(o=>!o.dead&&!(o.barrier>0)&&o.burnTime>0&&o.burn?.m);
      if(target&&this.stacks('thermo')){this.countProc('heat');this.trigger({type:'heat',target});}
    }
  }
  profile() {
    if(this.weapon>=10)return {name:'电弧风暴',color:'#c6a3ff',tier:4,trait:'连锁打击 · 最多5目标'};
    if(this.weapon>=6)return {name:'穿甲机炮',color:'#ffbe79',tier:3,trait:'穿透后排 · 破甲'};
    if(this.weapon>=3)return {name:'三联散射',color:'#82c5ff',tier:2,trait:'命中溅射 · 清理集群'};
    return {name:'突击步枪',color:'#aaffec',tier:1,trait:'单点集中火力'};
  }
  upgradeFactor(kind,levels) { return Huge.fromLog(levels*Math.log10(1+(kind==='weapon'?this.balance.damagePerLevel:this.balance.speedPerLevel))); }
  stacks(id) { return this.perks[id]||0; }
  perkFactor(id,base) { return Huge.fromLog(this.stacks(id)*Math.log10(base)); }
  damageFactor() { return this.upgradeFactor('weapon',this.weapon-1).times(this.perkFactor('force',1.3)).times(this.perkFactor('blood',1.4)); }
  speedFactor() { return this.upgradeFactor('speed',this.speed-1).times(this.perkFactor('rapid',1.25)); }
  power() { return this.troops.times(this.damageFactor()); }
  baseDps() { return this.power().times(this.speedFactor()).mul(6); }
  comboFactor() { return 1+this.balance.comboPerKill*this.combo; }
  critRating() { return .10+.25*this.stacks('precision')+.10*this.stacks('edge')+.10*this.stacks('scorch')+.03*this.focus; }
  critChance() { return Math.min(1,this.critRating()); }
  critMultiplier() { return 2*1.35**this.stacks('edge')+.25*this.stacks('precision')+Math.max(0,this.critRating()-1); }
  frenzyMultiplier() { return this.balance.frenzyMultiplier+.25*this.stacks('frenzy'); }
  rawDps(allowRage=true) { return this.baseDps().mul((allowRage&&this.rage>0?this.frenzyMultiplier():1)*this.comboFactor()*(1+.04*this.stacks('momentum')*this.momentum)).times(this.shields>0?this.perkFactor('guardian',1.2):new Huge(1)); }
  expectedCrit() { return 1+this.critChance()*(this.critMultiplier()-1); }
  echoFactor() { return 1+.30*this.stacks('echo'); }
  dps() { return this.rawDps().mul(this.expectedCrit()*this.echoFactor()); }
  gateDps(kind='add') { return this.rawDps(kind!=='rage').mul(this.expectedCrit()*this.echoFactor()).times(this.perkFactor('breach',1.45)); }
  bossDps() { return this.dps().times(this.perkFactor('slayer',1.45)); }
  addRage(seconds) { this.rage=Math.min(Number.MAX_VALUE,this.rage+seconds+4*this.stacks('frenzy')); }
  rewardCatalog() { return PERKS; }
  rollOffers() {
    if(this.offers.length)return this.offers;
    const pool=this.rewardCatalog().filter(p=>p.max===null||this.stacks(p.id)<p.max).map(p=>p.id);
    while(this.offers.length<3&&pool.length)this.offers.push(pool.splice(Math.floor(this.random('offer')*pool.length),1)[0]);
    return this.offers;
  }
  put(o) { if(this.entities.length<LIMITS.entities)this.entities.push(o); }
  spawnGate(a,av,b,bv,z=1900) {
    const row=++this.rowId;
    for(const [x,kind,value]of [[-.51,a,av],[.51,b,bv]]){
      const gate={type:'gate',x,z,row,kind,value,hits:0,charge:0,gain:new Huge(),damage:new Huge(),breaks:0,progress:0,recruitUnit:this.scale(.3),w:.50,flash:0};
      gate.baseHp=this.gateBaseHp(gate);this.put(gate);
    }
  }
  spawnEnemy(x,hp,z=1900,type='enemy') {
    const max=this.threatScale(hp,this.balance.enemyGrowth);this.put({type,x,z,w:type==='armored'?.29:type==='crate'||type==='rescue'?.25:.21,hp:max.clone(),max,flash:0,speed:type==='runner'?1.45:1});
  }
  spawnWave() {
    const start=this.entities.length,n=this.wave++,flipped=this.stage%2===0;
    if(n%2===0){
      const pairs=[['weapon',0,'speed',0],['add',-8,'mul',1.10],['shield',0,'add',16],['rage',0,'weapon',0],['speed',0,'add',8],['add',8,'weapon',0],['mul',1.15,'shield',0]];
      let p=pairs[(Math.floor(n/2)+this.stage-1)%pairs.length];if(flipped)p=[...p.slice(2),...p.slice(0,2)];this.spawnGate(...p);
    }else{
      const pattern=(Math.floor(n/2)+this.stage-1)%5,sign=flipped?-1:1;
      if(pattern===0){this.spawnEnemy(-.5*sign,160,1850,'runner');this.spawnEnemy(.5*sign,350,2050,'crate');}
      if(pattern===1){this.spawnEnemy(0,900,1850,'armored');this.spawnEnemy(.63*sign,550,2000,'rescue');}
      if(pattern===2){for(const x of [-.6,0,.6])this.spawnEnemy(x,450,1850+(x+.6)*180,'enemy');}
      if(pattern===3){this.spawnEnemy(-.5*sign,1000,1800,'crate');this.spawnEnemy(.5*sign,600,2050,'runner');}
      if(pattern===4){this.spawnEnemy(.5*sign,1800,1850,'armored');this.spawnEnemy(-.5*sign,1200,1900,'rescue');}
    }
    const fresh=this.entities.slice(start);
    if(fresh.length){
      let rear=-Infinity;
      for(let i=0;i<start;i++){const o=this.entities[i];if(!o.dead&&(o.type==='gate')!==(fresh[0].type==='gate'))rear=Math.max(rear,o.z);}
      const shift=Math.max(0,rear+TIMING.gateGap-Math.min(...fresh.map(o=>o.z)));
      for(const o of fresh)o.z+=shift;
    }
  }
  gateSpec(kind) {
    return ({add:[18,1.20],mul:[90,1.12],weapon:[360,1.55],speed:[300,1.55],shield:[400,1.8],rage:[90,1.2]})[kind];
  }
  gateBaseHp(o) {
    if(o.baseHp)return o.baseHp;
    return this.healthScale(({add:24,mul:60,weapon:80,speed:80,shield:95,rage:55})[o.kind]);
  }
  gateLayers(o) { return o.layers||new Huge(o.breaks||0); }
  gateCumulative(o,count) {
    const n=count instanceof Huge?count:new Huge(count);
    // Layer k costs H * (1 + 0.15 * (k - 1)): an arithmetic series, not an exponential wall.
    return this.gateBaseHp(o).times(n).times(new Huge(.925).add(n.mul(.075)));
  }
  gateState(o,damage=o.damage) {
    const base=this.gateBaseHp(o);
    if(!damage.m)return {breaks:0,layers:new Huge(),progress:0,hp:base,remaining:base};
    const q=new Huge(damage.m/base.m,damage.e-base.e),v=q.mul(.3).add(new Huge(.925**2));
    const root=Huge.fromLog((Math.log10(v.m)+v.e)/2).add(new Huge(.925));
    let layers=new Huge(2*q.m/root.m,q.e-root.e).floor();
    if(layers.e<12){
      // Correct floating-point rounding at exact boundaries with at most two comparisons.
      let n=Math.floor(layers.m*10**layers.e+1e-8);
      if(this.gateCumulative(o,n+1).cmp(damage)<=0)n++;
      if(this.gateCumulative(o,n).cmp(damage)>0)n=Math.max(0,n-1);
      layers=new Huge(n);
    }
    const hp=base.times(new Huge(1).add(layers.mul(.15)));
    // Beyond integer precision, show scientific-notation layer counts; never loop over them.
    const remainder=layers.e<12?damage.sub(this.gateCumulative(o,layers)):new Huge();
    const breaks=layers.e<12?Math.round(layers.m*10**layers.e):layers.e<308?layers.m*10**layers.e:Number.MAX_VALUE;
    return {breaks,layers,progress:remainder.ratio(hp),hp,remaining:hp.sub(remainder)};
  }
  gateMultiplier(o) { return new Huge(1).add(this.gateLayers(o).mul(o.kind==='weapon'?.01:.008)); }
  hitGate(o,damage) {
    const before=this.gateLayers(o);
    o.damage=o.damage.add(damage);Object.assign(o,this.gateState(o));
    o.gain=o.recruitUnit.times(o.layers).times(this.perkFactor('recruit',1.35));
    o.charge=o.kind==='mul'?.005*o.breaks:o.breaks;
    if(o.layers.cmp(before)>0){this.gainMomentum();this.trigger({type:'break',target:o});this.emit('break',{x:o.x,z:o.z,layers:o.layers.sub(before).format()});}
  }
  gateReward(o) {
    if(o.kind==='mul')return new Huge(o.value).add(this.gateLayers(o).mul(.005));
    if(o.kind==='add'){
      const flat=this.scale(Math.abs(o.value));
      return o.value<0?(this.gateNegative(o)?flat.sub(o.gain):o.gain.sub(flat)):o.gain.add(flat);
    }
    return o.kind==='rage'?Math.min(Number.MAX_VALUE,8+o.charge):Math.floor(o.charge+1e-9);
  }
  gateNegative(o) { return o.kind==='add'&&o.value<0&&o.gain.cmp(this.scale(-o.value))<0; }
  gateText(o) {
    const r=this.gateReward(o);
    if(o.kind==='add')return (this.gateNegative(o)?'−':'+')+r.floor().format();
    if(o.kind==='mul')return '×'+r.decimal();
    if(o.kind==='weapon')return '威力 ×'+this.gateMultiplier(o).decimal();
    if(o.kind==='speed')return '急速 ×'+this.gateMultiplier(o).decimal();
    if(o.kind==='shield')return '护盾 +'+this.gateLayers(o).format();
    return '狂热 '+this.gateLayers(o).add(new Huge(8)).format()+'秒';
  }
  gateSub(o) { const s=this.gateState(o);return '第'+s.layers.add(new Huge(1)).format()+'层 · '+s.remaining.floor().format()+' / '+s.hp.floor().format(); }
  gateGood(o) { return o.kind==='add'?!this.gateNegative(o):o.kind==='mul'?this.gateReward(o).cmp(new Huge(1))>=0:this.gateReward(o)>0; }
  upgrade(kind,levels=1) {
    if(levels<=0)return;
    if(kind==='weapon'){
      const before=this.profile().tier,old=this.damageFactor().decimal();this.weapon+=levels;
      this.emit('upgrade',{text:'威力 +'+levels+' · 伤害 ×'+old+' → ×'+this.damageFactor().decimal()});
      if(this.profile().tier>before)this.emit('evolve',{text:this.profile().name+' · '+this.profile().trait});
    }else{const old=this.speedFactor().decimal();this.speed+=levels;this.emit('upgrade',{text:'急速 +'+levels+' · 射速 ×'+old+' → ×'+this.speedFactor().decimal()});}
  }
  applyGate(o) {
    this.gateWear[o.kind]=(this.gateWear[o.kind]||0)+o.breaks;
    const reward=this.gateReward(o),before=this.troops.clone();
    if(o.kind==='weapon'||o.kind==='speed'){
      const boost=this.gateMultiplier(o),tier=this.profile().tier;
      // Convert the exact multiplier into equivalent upgrade levels. Other upgrades keep compounding.
      const levels=(Math.log10(boost.m)+boost.e)/Math.log10(1+(o.kind==='weapon'?this.balance.damagePerLevel:this.balance.speedPerLevel));
      if(o.kind==='weapon')this.weapon+=levels;else this.speed+=levels;
      this.emit('upgrade',{text:(o.kind==='weapon'?'威力':'急速')+' ×'+boost.decimal()+' · 打穿 '+this.gateLayers(o).format()+' 层'});
      if(this.profile().tier>tier)this.emit('evolve',{text:this.profile().name+' · '+this.profile().trait});
    }
    else if(o.kind==='shield'){this.grantShield(reward);this.emit('upgrade',{text:'护盾 +'+reward+' · 可抵挡 '+this.shields+' 次伤害'});}
    else if(o.kind==='rage'){this.addRage(reward);this.emit('upgrade',{text:'狂热 '+Math.floor(this.rage)+'秒 · 火力爆发'});}
    else{
      if(o.kind==='mul')this.troops=this.troops.times(reward).floor();
      else this.troops=(this.gateNegative(o)?this.troops.sub(reward):this.troops.add(reward)).floor();
      this.emit('gate',{text:this.gateText(o)+' → '+this.troops.format()+'人',good:this.gateGood(o)});
    }
    if(this.troops.cmp(before)>0)this.emit('gain',{text:'+'+this.troops.sub(before).format()});
    this.checkLife();
  }
  lose(fraction,message) {
    if(this.shields>0){this.shields--;this.trigger({type:'shield',target:this.nearby()[0]});if(this.stacks('recycler'))this.addRage(3*this.stacks('recycler'));this.emit('shield',{text:'护盾挡下攻击 · 剩余 '+this.shields});return;}
    fraction=Math.min(.9,fraction*1.25**this.stacks('blood'));this.troops=this.troops.mul(1-fraction).floor();this.hitFlash=.35;this.combo=0;this.emit('hurt',{text:message.replace(/−\d+%/,'−'+Math.round(fraction*100)+'%')});this.checkLife();
  }
  checkLife() {if(this.troops.cmp(new Huge(1))<0){this.troops=new Huge();this.state='lost';this.emit('end');}if(this.troops.cmp(this.peak)>0)this.peak=this.troops.clone();}
  hit(target,damage,origin='direct'){
    if(!this.chainContext)return this.inChain(()=>this.hit(target,damage,origin),target);
    if(target.dead||target.barrier>0)return;
    target.flash=.12;
    const armor=target.type==='armored'&&this.profile().tier<3?.45:1;
    target.hp=target.hp.sub(damage.mul(armor));
    if(target.type==='boss'&&target.phase<2){
      const threshold=target.max.mul((2-target.phase)/3);
      if(target.hp.cmp(threshold)<=0){target.hp=threshold;target.phase++;target.barrier=.65;this.emit('label',{text:'装甲阶段击破 · 护盾重构 0.65秒',color:'#b9aeff'});return;}
    }
    if(target.hp.m)return;
    target.dead=true;this.kills++;this.stageKills++;this.combo++;this.comboClock=4;
    this.emit('explode',{x:target.x,z:target.z,boss:target.type==='boss'});
    if(this.combo%(this.rageKillStep?.()||5)===0){this.addRage(this.rageKillStep?3:4);this.emit('label',{text:this.combo+' 连击 · 狂热爆发',color:'#ffd28a'});}
    if(target.type==='crate'){this.upgrade(this.kills%2?'weapon':'speed',1);}
    if(target.type==='rescue'){const gain=this.scale(10).add(this.troops.mul(.04)).times(this.perkFactor('recruit',1.35));this.troops=this.troops.add(gain).floor();this.emit('gate',{text:'救援成功 +'+gain.floor().format()+'人',good:true});this.checkLife();}
    if(target.type!=='boss'&&this.stacks('bounty')){this.troops=this.troops.add(this.scale(3).add(this.troops.mul(.01)).mul(this.stacks('bounty')*(this.killRewardWeight?.(target)??1))).floor();this.checkLife();}
    if(target.type!=='boss'){this.gainMomentum();this.trigger({type:'kill',target});}
    if(target.type==='boss'){this.state='won';this.warning=null;this.rollOffers();this.emit('end');}
  }
  shoot() {
    let target=null;
    for(const o of this.entities){if(o.dead||o.z<170||o.z>1860)continue;if(Math.abs(this.x-o.x)<=o.w&&(!target||o.z<target.z))target=o;}
    if(!this.chainContext)return this.inChain(()=>this.shoot(),target);
    const paths=[{x:this.x,z:target?.z??1700}];
    const critical=!!target&&this.random()<this.critChance();
    if(target)this.salvos++;
    const echo=!!target&&this.salvos%5===0;
    let damage=this.rawDps(target?.kind!=='rage').mul(.1*(critical?this.critMultiplier():1)*(echo?1+1.5*this.stacks('echo'):1));
    this.lastCrit=critical;if(critical)this.critFlash=.16;
    if(target?.type==='gate'){
      target.flash=.12;target.hits++;
      if(critical)target.critFlash=.18;
      damage=damage.times(this.perkFactor('breach',1.45));this.directHit(target,damage,critical);
    }else if(target){
      if(target.type==='boss')damage=damage.times(this.perkFactor('slayer',1.45));
      const tier=this.profile().tier;this.directHit(target,damage,critical);
      if(tier>=2){
        for(const o of this.entities){
          if(paths.length>=LIMITS.targetsPerShot)break;
          if(o===target||o.dead||o.type==='gate'||o.z<170||o.z>1860)continue;
          const splash=Math.abs(o.x-target.x)<.65&&Math.abs(o.z-target.z)<260;
          const pierce=tier>=3&&Math.abs(o.x-this.x)<.24&&o.z>target.z&&o.z<target.z+800;
          const chain=tier>=4&&Math.abs(o.z-target.z)<620;
          if(splash||pierce||chain){this.deal(o,damage.mul(pierce?.7:chain?.55:.4),'secondary');paths.push({x:o.x,z:o.z});}
        }
      }
    }
    this.emit('shot',{critical,echo:echo&&this.stacks('echo')>0,x:this.x,z:target?.z??1700,paths,color:this.profile().color,tier:this.profile().tier});
  }
  step(dt) {
    if(this.state!=='playing')return;
    this.tickTriggers(dt);
    this.damageWindow+=dt;if(this.damageWindow>=1){this.measuredDps=this.recentDamage.mul(1/this.damageWindow);this.lastDamageBy=Object.fromEntries(Object.entries(this.damageBy).map(([k,v])=>[k,v.mul(1/this.damageWindow)]));this.damageBy={};this.lastProcCounts={...this.procCounts};this.procCounts={};this.recentDamage=new Huge();this.damageWindow=0;}
    this.momentumClock=Math.max(0,this.momentumClock-dt);if(!this.momentumClock&&this.momentum){this.momentum--;this.momentumClock=.3;}
    this.critFlash=Math.max(0,this.critFlash-dt);this.time+=dt;this.totalTime+=dt;this.hitFlash=Math.max(0,this.hitFlash-dt);this.rage=Math.max(0,this.rage-dt);
    this.comboClock=Math.max(0,this.comboClock-dt);if(!this.comboClock)this.combo=0;
    this.x+=(clamp(this.targetX,-.87,.87)-this.x)*Math.min(1,dt*13);
    if(this.time<TIMING.wavesEnd&&this.time>=this.nextWave){this.spawnWave();this.nextWave=this.time+TIMING.waveInterval;}
    if(this.time>=TIMING.bossAt&&!this.boss&&!this.entities.some(o=>!o.dead)){
      const max=this.threatScale(this.bossBaseHp(),this.balance.bossGrowth);this.boss={type:'boss',name:['铁壁守卫','双翼猎手','风暴核心'][(this.stage-1)%3],x:0,z:950,w:.9,hp:max.clone(),max,phase:0,barrier:0,flash:0};
      this.put(this.boss);this.emit('boss');
    }
    for(const o of this.entities){
      if(o.dead)continue;
      if(o.fractureTime>0){o.fractureTime=Math.max(0,o.fractureTime-dt);if(!o.fractureTime)o.fracture=0;}
      if(o.burnTime>0&&o.burn?.m){const part=o.burn.mul(Math.min(1,dt/o.burnTime));o.burn=o.burn.sub(part);o.burnTime=Math.max(0,o.burnTime-dt);this.deal(o,part.mul(this.thermalCount()>=3?1.5:1).times(this.perkFactor('thermo',1.35)),'burn');}
      if(o.dead)continue;o.critFlash=Math.max(0,(o.critFlash||0)-dt);o.flash=Math.max(0,o.flash-dt);
      if(o.type==='boss'){o.z=Math.max(740,o.z-dt*120);o.barrier=Math.max(0,o.barrier-dt);continue;}
      const oldZ=o.z;
      o.z-=dt*TIMING.scroll*(o.speed||1);
      // Fast enemies cannot catch the gate that blocks shots at them.
      if(o.type!=='gate'&&o.speed>1)for(const gate of this.entities){
        if(gate.type==='gate'&&!gate.dead&&gate.z<oldZ)o.z=Math.max(o.z,gate.z+TIMING.gateGap);
      }
      if(o.z>140)continue;
      if(o.type==='gate'){
        let chosen=o;for(const other of this.entities)if(!other.dead&&other.type==='gate'&&other.row===o.row&&Math.abs(other.x-this.x)<Math.abs(chosen.x-this.x))chosen=other;
        this.applyGate(chosen);for(const other of this.entities)if(other.type==='gate'&&other.row===o.row)other.dead=true;
      }else{if(Math.abs(o.x-this.x)<o.w+.13)this.lose(this.collisionDamage(o),'撞击损兵 −'+Math.round(this.collisionDamage(o)*100)+'%');o.dead=true;}
      if(this.state!=='playing')break;
    }
    for(let i=this.entities.length-1;i>=0;i--)if(this.entities[i].dead)this.entities.splice(i,1);
    if(this.state!=='playing')return;
    this.shot-=dt;if(this.shot<=0){this.shot+=.1;this.shoot();}
    if(this.boss&&this.state==='playing'){
      this.bossClock+=dt;
      if(this.warning){
        this.warning.remaining-=dt;
        if(this.warning.remaining<=0){if(this.warning.lanes.some(x=>Math.abs(this.x-x)<this.warning.width))this.lose(.3,'首领轰击 −30%');for(const x of this.warning.lanes)this.emit('blast',{x});this.warning=null;}
      }else if(this.bossClock>=(this.boss.hp.ratio(this.boss.max)<.5?1.8:2.5)){
        this.bossClock=0;const mode=this.attackNo++%3;
        const lanes=mode===1?[-.62,.62]:mode===2?[0]:[clamp(Math.round(this.x/.6)*.6,-.6,.6)];
        this.warning={x:lanes[0],lanes,width:mode===1?.32:.36,remaining:1.1,name:mode===1?'双翼夹击 · 回到中间':mode===2?'中央扫射 · 移向两侧':'锁定轰炸 · 离开红区'};
      }
    }
  }
  nextStage(reward) {
    if(this.state!=='won')return false;
    this.rollOffers();const choice=reward||this.offers[0];
    if(!this.offers.includes(choice))return false;
    this.perks[choice]=this.stacks(choice)+1;this.offers=[];
    this.troops=this.troops.mul(this.balance.arrivalReinforcement).floor();
    this.upgrade('weapon',1);this.upgrade('speed',1);
    this.grantShield(this.stacks('guardian'));
    if(this.stacks('frenzy'))this.addRage(8);
    this.emit('upgrade',{text:this.rewardCatalog().find(p=>p.id===choice).name+' ×'+this.stacks(choice)});
    this.resetTriggers();this.checkLife();this.stage++;this.state='playing';this.time=0;this.nextWave=0;this.wave=0;this.entities.length=0;this.boss=null;this.warning=null;this.bossClock=0;this.stageKills=0;this.momentum=0;this.charge=0;this.critCount=0;this.recentDamage=new Huge();this.measuredDps=new Huge();this.damageWindow=0;
    return true;
  }
}


