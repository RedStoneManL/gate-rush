import {Campaign as Expedition,Huge,LIMITS,TIMING,PERKS as EXPEDITION_PERKS,BIOMES,NODE_TYPES,ENEMY_INFO as OLD_ENEMY_INFO,WEAPONS} from './campaign.mjs';
import {withFeedback,tagFeedbackEvent,withTriggerFeedback} from './feedback-data.mjs';
export {Huge,LIMITS,TIMING,BIOMES,NODE_TYPES,WEAPONS};
NODE_TYPES.battle.info='击杀金币与经验 · 数字门 · 首领结算 30 金币与强化';
NODE_TYPES.elite.info='精英与首领 · 击杀资源 · 70 金币 · 通关强化 +2 层';
NODE_TYPES.boss.info='区域首领 · 90 秒突破时限 · 100 金币 · 强化 +2 层';
NODE_TYPES.shop.info='采购补贴 +60 金币 · 强化 70 金币 / 2 层 · 通用整备';
NODE_TYPES.event.info='强化三选一 +3 层 · 威力、急速 ×1.60 · 附带补给与整备';
NODE_TYPES.rest.info='人数 ×1.60 / 护盾 +2，或威力 ×1.40 / 急速 ×1.30 · 通用整备';
export const ENEMY_INFO={...OLD_ENEMY_INFO,charger:['冲锋兽','红线锁定后冲锋，也会撞伤沿途敌人'],volatile:['爆燃囊','击破后炸伤附近敌人，可连锁引爆'],bulwark:['盾卫','正面减伤，横移到盾的侧缘射击']};

const HORDE_PERKS=[
 {id:'piercing',name:'贯穿弹芯',tag:'主武器',description:'主射击每层额外贯穿 2 个目标（最多 32 个）；后续目标承受 80% 伤害。',max:16},
 {id:'scatter',name:'散射枪机',tag:'主武器',description:'解锁 Q 切换散射：扇面最多命中 5 个目标，近身伤害最高 ×2.4。额外贯穿同样增加目标数。',max:1},
 {id:'wideband',name:'广域弹头',tag:'范围',description:'爆炸与范围武器半径每层增加 18%；半径不改变对单体伤害。',max:null},
 {id:'afterglow',name:'余烬传染',tag:'燃烧',description:'燃烧中的敌人死亡时爆炸，造成 20% 当前秒伤并点燃周围目标；每层伤害 ×1.35。',max:null},
 {id:'harvester',name:'收割涡轮',tag:'收割',description:'解锁收割爆发：32 次击杀触发爆炸与 3 秒超载。后续每层减少 4 次（最低 16）。',max:5}
];
export const PERKS=Object.freeze([...EXPEDITION_PERKS,...HORDE_PERKS]);

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// V14: kill economy, chosen growth and route parity retain the expedition and bounded trigger engine.
export class Campaign extends Expedition {
 reset(stress=false){
  super.reset(stress);this.fireMode='rail';this.dashCooldown=0;this.dashTime=0;this.dashDirection=1;
  this.actionFX=[];this.blastQueue=[];this.drainingBlasts=false;this.nextWave=.35;this.actionStats={nodes:0,rams:0,blasts:0,dashes:0};
  this.entities=[];delete this.perks.drone;this.weaponRanks=0;this.coinFragments=0;this.levelOffers=[];this.lossReason='';this.bossElapsed=0;this.roomEconomy={gold:0,xp:0,kills:0};this.runEconomy={gold:0,xp:0,kills:0,levels:0};this.harvest=0;this.overdrive=0;
  this.contactGrace=0;this.killStreak=0;this.killStreakClock=0;this.bestStreak=0;this.killBurst=0;this.killBurstClock=0;
  this.hordeStats={spawned:0,peak:0,pulses:0,chainPeak:0};this.bossAddsClock=3;this.soulFX=[];
 }
 // Rewards are finite scheduled-wave resources. Boss reinforcements cannot be farmed.
 rewardKill(o){
  if(o.summoned||['volatile','shard','crate','rescue'].includes(o.type))return;
  const xp=o.type==='swarm'?1:4;let gold=4;
  if(o.type==='swarm'){this.coinFragments++;gold=this.coinFragments>=3?1:0;this.coinFragments%=3;}
  this.weaponXp+=xp;this.coins+=gold;
  for(const stats of [this.roomEconomy,this.runEconomy]){stats.gold+=gold;stats.xp+=xp;stats.kills++;}
 }
 randomChoices(count=3){
  const pool=this.rewardCatalog().filter(p=>p.max===null||this.stacks(p.id)<p.max).slice(),result=[];
  while(result.length<count&&pool.length)result.push(pool.splice(Math.floor(this.random('offer')*pool.length),1)[0].id);
  return result;
 }
 openLevelChoice(){
  if(this.state!=='playing'||this.weaponXp<this.weaponXpGoal())return false;
  this.levelOffers=this.randomChoices();this.state='levelup';return true;
 }
 chooseLevel(id){
  if(this.state!=='levelup'||!this.levelOffers.includes(id))return false;
  this.weaponXp-=this.weaponXpGoal();this.weaponRanks++;this.runEconomy.levels++;
  this.perks[id]=this.stacks(id)+1;this.levelOffers=[];this.state='playing';
  this.emit('upgrade',{text:PERKS.find(p=>p.id===id).name+' +1'});this.openLevelChoice();return true;
 }
 serviceSupply(){
  if(this.node.supplyClaimed)return;
  this.node.supplyClaimed=true;this.troops=this.troops.mul(1.25).floor();this.upgrade('weapon',1);this.upgrade('speed',1);
 }
 createService(){
  this.shopRefreshes=0;
  if(this.roomType==='shop'){
   // One local purchasing credit, granted on entry; revisits are disallowed by the route.
   this.coins+=60;this.lastRoomMessage='商站采购补贴 +60 金币；离开时领取通用整备。';this.stockShop();
  }else if(this.roomType==='rest')this.roomChoices=[
   {kind:'recover14',title:'召回预备队',detail:'人数 ×1.60，护盾 +2；另领通用整备。',cost:0},
   {kind:'forge14',title:'武器工坊',detail:'威力 ×1.40，急速 ×1.30；另领通用整备。',cost:0}
  ];
  else {
   const ids=this.randomChoices();
   this.roomChoices=ids.map((id,i)=>{const p=PERKS.find(p=>p.id===id);return {kind:'event14',perk:id,stacks:3,title:['遗落军械','战场档案','应急接应'][i]+' · '+p.name,detail:p.description+' 本次 +'+Math.min(3,(p.max??Infinity)-this.stacks(id))+' 层；'+(i===0?'人数 ×1.40':i===1?'金币 +50':'护盾 +2')+'；威力与急速各 ×1.60。另领通用整备。',bonus:i,cost:0};});
  }
 }
 stockShop(){
  // Stock is sampled without replacement. Each purchase explicitly grants two levels.
  const ids=this.randomChoices();this.roomChoices=ids.map(id=>{const p=PERKS.find(p=>p.id===id),n=Math.min(2,(p.max??Infinity)-this.stacks(id));return {kind:'shop14',perk:id,stacks:n,title:p.name+' +'+n+' 层',detail:p.description,cost:n===1?40:70};});
 }
 refreshShop(){
  if(this.state!=='service'||this.roomType!=='shop'||this.shopRefreshes>=1||this.coins<20)return false;
  this.coins-=20;this.shopRefreshes++;this.stockShop();this.lastRoomMessage='已刷新货架 · 花费 20 金币';return true;
 }
 buyChoice(index){
  if(this.state!=='service')return false;
  const c=this.roomChoices[index];if(!c||c.sold||this.coins<c.cost)return false;
  if(c.perk){const p=this.rewardCatalog().find(p=>p.id===c.perk);if(!p||(p.max!==null&&this.stacks(p.id)>=p.max))return false;this.perks[p.id]=Math.min(p.max??Infinity,this.stacks(p.id)+c.stacks);}
  c.sold=true;this.coins-=c.cost;
  if(c.kind==='event14'){this.upgrade('weapon',Math.log(1.6)/Math.log(1.1));this.upgrade('speed',Math.log(1.6)/Math.log(1.08));if(c.bonus===0)this.troops=this.troops.mul(1.4).floor();if(c.bonus===1)this.coins+=50;if(c.bonus===2)this.grantShield(2);}
  if(c.kind==='recover14'){this.troops=this.troops.mul(1.6).floor();this.grantShield(2);}
  if(c.kind==='forge14'){this.upgrade('weapon',Math.log(1.4)/Math.log(1.1));this.upgrade('speed',Math.log(1.3)/Math.log(1.08));}
  this.lastRoomMessage=c.title+' · 已结算';
  if(this.roomType!=='shop')this.leaveService();return true;
 }
 leaveService(){
  if(this.state!=='service')return false;
  this.serviceSupply();return super.leaveService();
 }
 nextStage(reward){
  const ok=super.nextStage(reward);if(ok){this.levelOffers=[];this.bossElapsed=0;}return ok;
 }
 healthScale(n){
  const s=Math.max(0,((this.act||1)-1)*6+(this.mapRow||0)),late=Math.max(0,s-8);
  return Huge.fromLog(Math.log10(n)+.32*s+.028*s*s+.035*late*late+(this.stress?1000:0));
 }
 encounterScale(){const t=Math.min(63,this.time||0);return 1+.012*t+.0002*t*t;}
 bossBaseHp(){return (this.roomType==='boss'?18000:this.roomType==='elite'?12000:8000)*this.encounterScale();}
 mainCoverage(){return Math.min(32,(this.fireMode==='scatter'?5:1)+this.stacks('piercing')*2+(this.overdrive>0?6:0));}
 profile(){return this.fireMode==='scatter'?{name:'裂片风暴',color:'#ffbb79',tier:3,trait:'近身 ×2.4 · 扇面覆盖 '+this.mainCoverage()+' 目标 · Q 切换'}:{name:this.stacks('piercing')?'贯穿步枪':'突击步枪',color:'#76f6db',tier:3,trait:'覆盖 '+this.mainCoverage()+' 目标 · '+(this.stacks('scatter')?'Q 切换散射':'可选择弹芯、枪机或自动武器')};}
 weaponXpGoal(){return 24+20*(this.weaponRanks||0);}
 rageKillStep(){return 30;}
 killRewardWeight(o){return o.type==='swarm'?.10:1;}
 comboFactor(){return 1+.035*Math.sqrt(this.combo);}
 harvestGoal(){return this.stacks('harvester')?Math.max(16,36-4*this.stacks('harvester')):Infinity;}
 rawDps(allowRage=true){return super.rawDps(allowRage).mul(this.overdrive>0?1.5:1);}
 collisionDamage(o){return o.type==='swarm'?0:o.type==='charger'?.12:o.type==='boss'?.3:.08;}
 rewardCatalog(){return [...super.rewardCatalog(),...HORDE_PERKS];}

 switchMode(){if(!this.stacks('scatter')||!['playing','menu'].includes(this.state))return false;this.fireMode=this.fireMode==='scatter'?'rail':'scatter';this.emit('label',{text:this.profile().name+' · '+this.profile().trait,color:this.profile().color});return true;}
 dash(direction=1){
  if(this.state!=='playing'||this.dashCooldown>0)return false;
  const d=direction<0?-1:1,end=clamp(this.x+d*.62,-.87,.87);if(Math.abs(end-this.x)<.04)return false;
  this.dashFrom=this.x;this.dashTo=end;this.dashDirection=d;this.dashTime=.18;this.dashCooldown=2.8;
  this.targetX=end;this.actionStats.dashes++;this.emit('dash',{x:this.x,to:end});return true;
 }
 lose(fraction,message){if(fraction<=0)return;if(this.contactGrace>0)return;if(this.dashTime>0){this.emit('evade',{text:'冲刺闪避'});return;}super.lose(fraction,message);this.contactGrace=.65;}
 selectNode(id){const ok=super.selectNode(id);if(ok&&this.state==='playing'){this.dashCooldown=0;this.dashTime=0;this.actionFX=[];this.blastQueue=[];this.harvest=0;this.overdrive=0;this.bossAddsClock=3;this.bossElapsed=0;this.roomEconomy={gold:0,xp:0,kills:0};}if(ok)this.stage=(this.act-1)*6+this.mapRow+1;return ok;}
 gateBaseHp(o){return o.baseHp||super.gateBaseHp(o).mul(.35);}
 rewardUnits(o){const n=this.gateLayers(o);return n.m?8*(n.e<12?Math.log2(1+n.m*10**n.e/8):(Math.log10(n.m)+n.e-Math.log10(8))/Math.log10(2)):0;}
 gateMultiplier(o){return new Huge(1+this.rewardUnits(o)*(o.kind==='weapon'?.045:.04));}
 hitGate(o,damage){super.hitGate(o,damage);o.gain=o.recruitUnit.mul(this.rewardUnits(o)).times(this.perkFactor('recruit',1.35));}

 spawnGate(a,av,b,bv,z=1900){
  const start=this.entities.length;super.spawnGate(a,av,b,bv,z);
  for(const o of this.entities.slice(start)){o.baseHp=o.baseHp.mul(this.encounterScale());o.speed=2.6;o.recruitUnit=this.scale(.8);o.nodeOffset=.18;o.nodeOpen=true;o.nodeClock=0;o.nodeFlash=0;}
 }
 nodeX(o){return o.x+(o.nodeOffset||0);}
 nodeAligned(o){return o.nodeOpen&&Math.abs(this.x-this.nodeX(o))<.10;}
 gateReward(o){
  if(o.kind==='mul')return new Huge(o.value+this.rewardUnits(o)*.025);
  if(o.kind==='shield')return Math.floor(this.rewardUnits(o)/8);
  if(o.kind==='rage')return 8+this.rewardUnits(o)*.5;
  return super.gateReward(o);
 }
 gateText(o){if(o.kind==='shield')return '护盾 +'+this.gateReward(o);if(o.kind==='rage')return '狂热 '+Math.floor(this.gateReward(o))+'秒';return super.gateText(o);}

 gateSub(o){return super.gateSub(o)+(o.nodeOpen?' · 瞄准亮点 ×1.8':' · 节点充能');}
 spawnEnemy(x,hp,z=1900,type='enemy'){
  const count=this.entities.length;super.spawnEnemy(x,hp*this.encounterScale(),z,type);if(this.entities.length===count)return;
  const o=this.entities.at(-1);
  if(type==='bulwark')o.w=.38;
  if(type==='charger'){o.speed=.8;o.ramState='approach';o.ramHits=new Set();o.w=.19;}
  if(type==='volatile'){o.w=.16;o.speed=1;}
  if(type==='swarm'){o.w=.07;o.speed=.95;}
  if(this.hordeStats)this.hordeStats.spawned++;
 }
 spawnWave(){
  const n=this.wave++,side=n%2?1:-1;
  if(n%6===5){
   const pairs=[['weapon',0,'speed',0],['add',12,'mul',1.15],['rage',0,'weapon',0],['shield',0,'mul',1.2]];
   const rear=this.entities.reduce((z,o)=>!o.dead?Math.max(z,o.z):z,1500);
   this.spawnGate(...pairs[(Math.floor(n/6)+this.stage-1)%pairs.length],Math.max(1900,rear+480));return;
  }
  const depth=(this.act-1)*6+this.mapRow;
  const count=(this.time<20?15:this.time<43?24:33)+Math.min(30,depth*3);
  const back=this.entities.reduce((z,o)=>!o.dead&&o.type==='gate'?Math.max(z,o.z+TIMING.gateGap):z,0);
  for(let i=0;i<count;i++){
   const row=Math.floor(i/9),col=i%9;
   // Alternating chevrons and staggered fronts, deterministic and independent of player strength.
   const x=clamp((col-4)*.19+(row%2?.07:-.02),-.86,.86);
   const z=Math.max(back,1830)+row*78+(n%3===0?Math.abs(col-4)*27:0);
   this.spawnEnemy(x,16+(i%3)*5,z,'swarm');
  }
  if(n%4===2)this.spawnEnemy(side*.57,38,Math.max(back,1990),'volatile');
  if(n%3===1)this.spawnEnemy(side*.55,220,Math.max(back,1910),'charger');
  if(n%3===2)this.spawnEnemy(side*.5,90,Math.max(back,1830),'bulwark');
  if(this.stage>=3&&n%3===0)this.spawnEnemy(-side*.6,110,Math.max(back,2050),this.biome().enemies[n%2]);
  if(n===3)this.spawnEnemy(-side*.65,80,Math.max(back,1950),'rescue');
 }

 shoot(){
  const available=this.entities.filter(o=>!o.dead&&o.z>=170&&o.z<=(o.type==='gate'?1860:1500)).sort((a,b)=>a.z-b.z);
  const gate=available.find(o=>o.type==='gate'&&Math.abs(o.x-this.x)<=o.w);
  let hits;
  if(this.fireMode==='scatter')hits=available.filter(o=>o.type==='gate'?o===gate:Math.abs(o.x-this.x)<.30+.40*clamp((1400-o.z)/1100,0,1)+Math.min(.20,this.weapon*.009));
  else hits=available.filter(o=>Math.abs(o.x-this.x)<(o.type==='gate'?o.w:o.type==='bulwark'?.38:.20+Math.min(.24,Math.max(0,this.weapon-1)*.012)));
  if(gate){hits=hits.filter(o=>o===gate||o.z<gate.z);if(hits[0]===gate)hits=[gate];}
  hits=hits.slice(0,this.mainCoverage());const first=hits[0];
  if(!first){this.emit('shot',{critical:false,x:this.x,paths:[{x:this.x,z:1700}],color:this.profile().color,tier:3});return;}
  return this.inChain(()=>{
   const crit=this.random()<this.critChance(),echo=++this.salvos%5===0;
   const base=this.rawDps(first.kind!=='rage').mul(.1*(crit?this.critMultiplier():1)*(echo?1+1.5*this.stacks('echo'):1));
   this.lastCrit=crit;if(crit)this.critFlash=.16;
   // Each target shares the volley crit roll; proc probability is rolled once per volley.
   for(let i=0;i<hits.length;i++){
    const o=hits[i];let damage=base;
    if(o.type==='gate'){
     damage=damage.times(this.perkFactor('breach',1.45));o.hits++;
     if(this.nodeAligned(o)){damage=damage.mul(1.8);o.nodeFlash=.12;this.actionStats.nodes++;if(o.nodeClock<=0){this.emit('node',{x:this.nodeX(o),z:o.z});o.nodeClock=.18;}}
    }else if(this.fireMode==='scatter')damage=damage.mul(.60+1.8*clamp((1250-o.z)/900,0,1));
    else if(i>0)damage=damage.mul(.8);
    if(o.type==='boss')damage=damage.times(this.perkFactor('slayer',1.45));
    this.attackVolley([o],damage,crit,{coefficient:i===0?1:0});
   }
   this.emit('shot',{critical:crit,echo:echo&&this.stacks('echo')>0,x:this.x,paths:hits.map(o=>({x:o.x,z:o.z})),color:this.profile().color,tier:3});
  },first);
 }
 // Secondary targets do damage and receive status, but must not mint more volley events.
 attackVolley(targets,damage,critical,options={}){
  if(options.coefficient===0)return withFeedback(this,{source:options.weapon||'rifle',critical,parent:null,trigger:null,fromX:this.x,fromZ:140},()=>{for(const o of targets){if(!this.deal(o,damage,options.origin||'direct'))continue;
   if(this.stacks('fracture')&&!o.dead){o.fracture=Math.min(8,(o.fracture||0)+1);o.fractureTime=3;}
   const burn=this.procScale('cinder').mul(.35).add(critical?this.procScale('scorch').mul(.7):new Huge());this.ignite(o,damage.times(burn));
  }});
  return super.attackVolley(targets,damage,critical,options);
 }
 fireWeapons(dt){
  for(let i=this.weaponFX.length-1;i>=0;i--){this.weaponFX[i].life-=dt;if(this.weaponFX[i].life<=0)this.weaponFX.splice(i,1);}
  const gates=this.entities.filter(o=>!o.dead&&o.type==='gate'&&o.z>=170&&o.z<1860);
  const front=gates.reduce((z,o)=>Math.min(z,o.z),Infinity);
  const targets=this.entities.filter(o=>!o.dead&&o.type!=='gate'&&o.z>=170&&o.z<Math.min(1120,front)).sort((a,b)=>a.z-b.z);
  const gate=gates.sort((a,b)=>a.z-b.z||Math.abs(a.x-this.x)-Math.abs(b.x-this.x))[0];
  for(const w of this.ownedWeapons()){
   this.weaponClocks[w.id]=(this.weaponClocks[w.id]||0)-dt;if(this.weaponClocks[w.id]>0)continue;
   const level=this.stacks(w.id),evolved=level>=8,reach=1+Math.min(1,(level-1)*.10)+.18*this.stacks('wideband');
   let hit=targets,center=null;
   if(!targets.length){if(!gate)continue;hit=[gate];}
   else if(w.id==='drone')hit=targets.slice(0,Math.min(12,2+Math.floor(level/2)));
   else if(w.id==='blade')hit=targets.filter(o=>o.z<Math.min(1450,650*reach)).slice(0,64);
   else if(w.id==='rocket'){
    center=targets[Math.floor(targets.length*.48)];
    hit=targets.filter(o=>Math.abs(o.x-center.x)<.46*reach&&Math.abs(o.z-center.z)<300*reach).slice(0,64);
   }
   else if(w.id==='tesla')hit=targets.slice(0,Math.min(40,6+level*2));
   else if(w.id==='flame')hit=targets.filter(o=>Math.abs(o.x-this.x)<.48*reach&&o.z<Math.min(1550,1000*reach)).slice(0,64);
   else if(w.id==='rail')hit=targets.filter(o=>Math.abs(o.x-this.x)<.22*reach).slice(0,64);
   if(!hit.length)continue;
   this.weaponClocks[w.id]=w.interval/(this.overdrive>0?1.4:1);
   const crit=this.random()<this.critChance();
   let damage=this.rawDps(hit[0].kind!=='rage').mul(w.power*(1+.22*(Math.min(8,level)-1))*(evolved?1.6:1)*(crit?this.critMultiplier():1)).times(Huge.fromLog(Math.max(0,level-8)*Math.log10(1.12)));
   if(hit[0].type==='gate')damage=damage.times(this.perkFactor('breach',1.45));
   this.attackVolley(hit,damage,crit,{origin:'weapon',weapon:w.id,flame:w.id==='flame'?(evolved?.8:.35):0});
   if(this.weaponFX.length<16)this.weaponFX.push({id:w.id,color:w.color,paths:hit.slice(0,16).map(o=>({x:o.x,z:o.z})),x:this.x,life:.25,evolved});
   if(center)this.addHordeFX('rocket',center.x,center.z,.46*reach,300*reach,w.color);
  }
 }
 addHordeFX(kind,x,z,rx,rz,color='#76f6db'){
  if(this.actionFX.length>=16)this.actionFX.shift();
  this.actionFX.push({kind,x,z,rx,rz,color,life:.45});
 }

 hit(target,damage,origin='direct'){
  if(!this.chainContext)return this.inChain(()=>this.hit(target,damage,origin),target);
  if(target.dead)return;
  if(target.type==='bulwark'&&['direct','secondary','weapon'].includes(origin)&&Math.abs(this.x-target.x)<.22)damage=damage.mul(.30);
  const alive=!target.dead,burning=target.burnTime>0;super.hit(target,damage,origin);
  if(alive&&target.dead&&target.type==='volatile')this.blastQueue.push(tagFeedbackEvent(this,target,{trigger:'kill'}));
  if(alive&&target.dead&&target.type!=='boss'&&target.type!=='gate'){
   this.killStreak=this.killStreakClock>0?this.killStreak+1:1;this.killStreakClock=2.2;this.bestStreak=Math.max(this.bestStreak,this.killStreak);
   this.killBurst++;if(this.stacks('harvester'))this.harvest++;
   if(this.soulFX.length<48)this.soulFX.push({x:target.x,z:target.z,life:.65});
   if(burning&&this.stacks('afterglow'))this.blastQueue.push(tagFeedbackEvent(this,{x:target.x,z:target.z,max:this.rawDps().mul(.04).times(this.procScale('afterglow')),ember:true},{trigger:'kill'}));
   if(this.harvest>=this.harvestGoal()){
    this.harvest-=this.harvestGoal();this.overdrive=3;this.hordeStats.pulses++;
    this.blastQueue.push(tagFeedbackEvent(this,{x:target.x,z:target.z,max:this.rawDps().mul(.10),pulse:true},{trigger:'kill'}));
    this.emit('harvest',{text:'收割爆发 · 火力超载 3 秒'});
   }
  }
 }
 drainBlasts(){
  if(this.drainingBlasts)return;this.drainingBlasts=true;
  try{let budget=6,chain=0;while(this.blastQueue.length&&budget--){const source=this.blastQueue.shift();
   const reach=1+.18*this.stacks('wideband'),rx=Math.min(1.8,(source.pulse?.9:.58)*reach),rz=(source.pulse?650:360)*Math.min(2,reach);
   const front=this.entities.reduce((z,o)=>!o.dead&&o.type==='gate'?Math.min(z,o.z):z,Infinity);
   const targets=this.entities.filter(o=>!o.dead&&o.type!=='gate'&&o.z<front&&o.z>=170&&o.z<1500&&Math.abs(o.x-source.x)<rx&&Math.abs(o.z-source.z)<rz).slice(0,64);
   const damage=source.max.mul(5);
   withTriggerFeedback(this,source,()=>withFeedback(this,{source:source.pulse?'harvest':source.ember?'ember':'environment',critical:false,fromX:source.x,fromZ:source.z},()=>
    this.inChain(()=>{for(const o of targets){this.deal(o,damage,'environment');if(source.ember)this.ignite(o,damage.mul(.5));}},targets[0])));
   this.actionStats.blasts++;chain+=targets.filter(o=>o.dead).length;
   this.addHordeFX(source.pulse?'harvest':source.ember?'ember':'blast',source.x,source.z,rx,rz,source.pulse?'#9dffdb':'#ffb566');
   this.emit('blast',{x:source.x,z:source.z});
  }this.hordeStats.chainPeak=Math.max(this.hordeStats.chainPeak,chain);
  }finally{this.drainingBlasts=false;}
 }

 tickWorld(dt){
  super.tickWorld(dt);
  for(const o of this.entities){
   if(o.dead)continue;
   if(o.type==='gate'){
    const t=(this.totalTime+o.row*.27)%1.25;o.nodeOpen=t<.95;o.nodeOffset=Math.floor((this.totalTime+o.row*.27)/1.25)%2?.18:-.18;
    o.nodeClock=Math.max(0,(o.nodeClock||0)-dt);o.nodeFlash=Math.max(0,(o.nodeFlash||0)-dt);
   }
   if(o.type!=='charger'||o.z>1850||o.z<170)continue;
   if(this.entities.some(g=>!g.dead&&g.type==='gate'&&g.z<o.z))continue;
   if(o.ramState==='approach'){o.ramState='windup';o.ramClock=.95;o.aimX=this.x;o.speed=.12;}
   else if(o.ramState==='windup'){o.ramClock-=dt;if(o.ramClock<=0){o.ramState='rush';o.x=o.aimX;o.speed=4.2;}}
   else if(o.ramState==='rush'){
    for(const other of this.entities){if(other===o||other.dead||other.type==='gate'||other.type==='boss'||o.ramHits.has(other))continue;
     if(Math.abs(other.x-o.x)<.30&&Math.abs(other.z-o.z)<135){o.ramHits.add(other);this.deal(other,o.max.mul(1.5),'environment');this.actionStats.rams++;this.emit('ram',{x:other.x,z:other.z});}
    }
   }
  }
 }
 step(dt){
  if(this.state!=='playing')return;
  this.contactGrace=Math.max(0,this.contactGrace-dt);this.overdrive=Math.max(0,this.overdrive-dt);this.killStreakClock=Math.max(0,this.killStreakClock-dt);
  for(let i=this.soulFX.length-1;i>=0;i--){this.soulFX[i].life-=dt;if(this.soulFX[i].life<=0)this.soulFX.splice(i,1);}
  this.killBurstClock+=dt;if(this.killBurstClock>=.45){if(this.killBurst>=8)this.emit('multikill',{count:this.killBurst});this.killBurst=0;this.killBurstClock=0;}
  this.dashCooldown=Math.max(0,this.dashCooldown-dt);
  if(this.dashTime>0){this.dashTime=Math.max(0,this.dashTime-dt);const t=1-this.dashTime/.18;this.x=this.dashFrom+(this.dashTo-this.dashFrom)*(1-(1-t)**2);this.targetX=this.dashTo;}
  for(let i=this.actionFX.length-1;i>=0;i--){this.actionFX[i].life-=dt;if(this.actionFX[i].life<=0)this.actionFX.splice(i,1);}
  const wave=this.wave;super.step(dt);
  if(this.wave!==wave)this.nextWave=this.time+((this.wave-1)%6===5?7.5:3.1);
  if(this.state==='playing'){
   this.drainBlasts();
   if(this.boss){this.bossElapsed+=dt;if(this.bossElapsed>=90){this.state='lost';this.lossReason='首领突破时限耗尽（90 秒）';this.emit('end');return;}this.bossAddsClock-=dt;if(this.bossAddsClock<=0){this.bossAddsClock=5;
    const before=this.entities.length;
    for(let i=0;i<8;i++)this.spawnEnemy((i-3.5)*.22,12,1650,'swarm');
    for(const o of this.entities.slice(before))o.summoned=true;
   }}
  }
  if(this.state==='playing')this.openLevelChoice();
  this.hordeStats.peak=Math.max(this.hordeStats.peak,this.entities.length);
 }
}
