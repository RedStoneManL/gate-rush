import {Game,Huge,PERKS as BASE_PERKS,LIMITS,TIMING} from './engine.mjs';
export {Huge,LIMITS,TIMING};
export const WEAPONS=[
 {id:'drone',name:'追踪蜂群',tag:'自动武器',description:'自动追踪最近敌人；升级增加伤害和追踪目标，8级伤害跃升。',max:null,color:'#76f6db',interval:1.1,power:.40},
 {id:'blade',name:'环刃阵列',tag:'自动武器',description:'周期扫过近处敌群；升级增加伤害并逐步扩大覆盖，8级伤害跃升。',max:null,color:'#c3a0ff',interval:1.3,power:.55},
 {id:'rocket',name:'蜂巢火箭',tag:'自动武器',description:'锁定远处敌人并爆炸；升级增加伤害并逐步扩大爆炸，8级伤害跃升。',max:null,color:'#ffb765',interval:2.4,power:1.2},
 {id:'tesla',name:'跃迁电弧',tag:'自动武器',description:'自动连锁命中多个敌人；每级增加伤害和连锁目标，8级伤害跃升。',max:null,color:'#71e5ff',interval:1.7,power:.55},
 {id:'flame',name:'熔火喷流',tag:'自动武器',description:'覆盖前方扇面并施加燃烧；每级增加伤害，8级强化燃烧。',max:null,color:'#ff8c78',interval:.8,power:.25},
 {id:'rail',name:'贯穿光束',tag:'自动武器',description:'朝前贯穿同一路径；每级增加伤害，8级扩大束宽。',max:null,color:'#fff1a9',interval:1.8,power:1.0}
];
export const PERKS=Object.freeze([...BASE_PERKS,...WEAPONS]);
export const BIOMES=[
 {name:'熔铁要塞',boss:'重装堡垒',color:'#ffb765',field:'熔炉排放',rule:'周期性标记一条车道，1.4 秒后排放热流。',enemies:['warden','artillery']},
 {name:'高空猎场',boss:'双翼猎手',color:'#71e5ff',field:'侧向气流',rule:'阵风开始前预告方向；持续 3 秒，轻微推动小队，可反向移动抵消。',enemies:['skirmisher','medic']},
 {name:'风暴枢纽',boss:'风暴核心',color:'#c3a0ff',field:'电网放电',rule:'周期性标记外侧或中央车道，1.4 秒后放电。',enemies:['conductor','splitter']}
];
export const NODE_TYPES={
 battle:{name:'战斗',icon:'◆',info:'常规敌群 · 30金币 · 强化三选一'},
 elite:{name:'精英',icon:'✦',info:'精英守卫及增援 · 70金币 · 强化三选一（所选 +2层）'},
 boss:{name:'首领',icon:'♛',info:'区域首领 · 三阶段攻击 · 100金币 · 强化三选一（所选 +2层）'},
 rest:{name:'休整',icon:'✚',info:'补充人数，或整备护盾与武器'},
 shop:{name:'商店',icon:'◈',info:'花金币购买强化或战备物资'},
 event:{name:'事件',icon:'?',info:'明确代价与收益，自行决定是否接受'}
};
export const ENEMY_INFO={
 warden:['护卫机','周围友军减伤 35%，击毁解除'],artillery:['迫击炮','锁定车道，提前预警后炮击'],
 skirmisher:['游猎机','周期变道，冲刺接近'],medic:['修复机','周期修复周围友军，可优先击破'],
 conductor:['引雷塔','标记两侧车道进行电击'],splitter:['分裂体','死亡分裂出两个较弱单位，仅分裂一次'],
 shard:['残片','分裂体的残片，不再分裂'],sapper:['爆破虫','快速接近，接触造成额外损兵']
};
export class Campaign extends Game {
 reset(stress=false){
  super.reset(stress);this.coins=40;this.act=1;this.mapSeed=(this.seed^0x51ed270b)>>>0;this.route=[];
  this.node=null;this.mapRow=0;this.mapLane=1;this.roomType='battle';this.roomChoices=[];this.contract=null;
  this.hazards=[];this.fieldClock=0;this.wind=0;this.windTime=0;this.windWarning=0;this.extraSpawned=false;
  this.fightRewarded=false;this.lastRoomMessage='';this.themeIndex=0;this.makeMap();
  this.node=this.route[0][1];this.node.visited=true;this.node.entered=true;
  this.perks.drone=1;this.weaponClocks={};this.weaponFX=[];this.weaponXp=0;this.endless=false;
 }
 rewardCatalog(){return PERKS.filter(p=>!WEAPONS.some(w=>w.id===p.id)||this.stacks(p.id)||this.ownedWeapons().length<4);}
 ownedWeapons(){return WEAPONS.filter(w=>this.stacks(w.id)>0);}
 rollOffers(){
  if(this.offers.length)return this.offers;
  super.rollOffers();
  if(!this.offers.some(id=>WEAPONS.some(w=>w.id===id))){const pool=this.rewardCatalog().filter(p=>WEAPONS.some(w=>w.id===p.id));if(pool.length)this.offers[0]=pool[Math.floor(this.random('offer')*pool.length)].id;}
  return this.offers;
 }
 pressure(){return this.time<20?'集结':this.time<43?'涌入':this.time<63?'狂潮':'首领来袭';}
 cycle(){return Math.floor((this.act-1)/3)+1;}
 fireWeapons(dt){
  for(let i=this.weaponFX.length-1;i>=0;i--){this.weaponFX[i].life-=dt;if(this.weaponFX[i].life<=0)this.weaponFX.splice(i,1);}
  const targets=this.entities.filter(o=>!o.dead&&o.type!=='gate'&&o.z>=170&&o.z<1860&&!this.entities.some(g=>!g.dead&&g.type==='gate'&&g.z<o.z)).sort((a,b)=>a.z-b.z);
  for(const w of this.ownedWeapons()){
   this.weaponClocks[w.id]=(this.weaponClocks[w.id]||0)-dt;if(this.weaponClocks[w.id]>0||!targets.length)continue;
   const level=this.stacks(w.id),evolved=level>=8;
   this.weaponClocks[w.id]=w.interval;let hit=targets;
   if(w.id==='drone')hit=targets.slice(0,evolved?3:1);
   if(w.id==='blade')hit=targets.filter(o=>o.z<(evolved?1000:650)).slice(0,6);
   if(w.id==='rocket'){const center=targets.at(-1);hit=targets.filter(o=>Math.abs(o.z-center.z)<(evolved?750:350)).slice(0,6);}
   if(w.id==='tesla')hit=targets.slice(0,evolved?8:4);
   if(w.id==='flame')hit=targets.filter(o=>Math.abs(o.x-this.x)<(evolved?.9:.55)&&o.z<1100).slice(0,6);
   if(w.id==='rail')hit=targets.filter(o=>Math.abs(o.x-this.x)<(evolved?.45:.23)).slice(0,8);
   const crit=this.random()<this.critChance();
   const damage=this.rawDps().mul(w.power*(1+.28*(Math.min(8,level)-1))*(evolved?1.6:1)*(crit?this.critMultiplier():1)).times(Huge.fromLog(Math.max(0,level-8)*Math.log10(1.12)));
   this.attackVolley(hit,damage,crit,{origin:'weapon',flame:w.id==='flame'?(evolved?.8:.35):0});
   if(hit.length&&this.weaponFX.length<16)this.weaponFX.push({id:w.id,color:w.color,paths:hit.map(o=>({x:o.x,z:o.z})),x:this.x,life:.25,evolved});
  }
 }
 continueEndless(){if(this.state!=='cleared')return false;this.endless=true;this.state='map';return true;}
 mapRandom(){this.mapSeed=(Math.imul(this.mapSeed,1664525)+1013904223)>>>0;return this.mapSeed/4294967296;}
 biome(){return BIOMES[this.themeIndex];}
 bossBaseHp(){return this.roomType==='boss'?32000:this.roomType==='elite'?24000:18000;}
 collisionDamage(o){return o.type==='sapper'?.28:o.type==='swarm'?.08:super.collisionDamage(o);}
 makeMap(){
  const rows=[['battle','battle','battle'],['shop','battle','event'],['battle','elite','battle'],['rest','event','shop'],['elite','battle','rest'],['boss']];
  this.route=rows.map((types,row)=>{
   if(row>0&&row<5&&this.mapRandom()<.5)types.reverse();
   return types.map((type,col)=>({id:this.act+'-'+row+'-'+col,row,lane:row===5?1:col,type,visited:false,entered:false}));
  });
 }
 reachable(node){return this.state==='map'&&node.row===this.mapRow+1&&(node.type==='boss'||Math.abs(node.lane-this.mapLane)<=1);}
 selectNode(id){
  const node=this.route.flat().find(n=>n.id===id);if(!node||!this.reachable(node))return false;
  this.node=node;node.entered=true;this.mapRow=node.row;this.mapLane=node.lane;this.roomType=node.type;this.lastRoomMessage='';
  if(['battle','elite','boss'].includes(node.type)){
   this.state='playing';this.time=0;this.wave=0;this.nextWave=0;this.entities=[];this.boss=null;this.warning=null;this.bossClock=0;this.attackNo=0;
   this.hazards=[];this.fieldClock=0;this.windTime=0;this.windWarning=0;this.extraSpawned=false;this.fightRewarded=false;
   this.resetTriggers();this.charge=0;this.momentum=0;this.shot=0;this.stageKills=0;return true;
  }
  this.state='service';this.createService();return true;
 }
 createService(){
  if(this.roomType==='shop'){
   const pool=this.rewardCatalog().filter(p=>p.max===null||this.stacks(p.id)<p.max).slice();
   this.roomChoices=Array.from({length:2},()=>{const p=pool.splice(Math.floor(this.mapRandom()*pool.length),1)[0];return {kind:'perk',perk:p.id,title:p.name,detail:p.description,cost:65};});
   this.roomChoices.push({kind:'supply',title:'战备物资',detail:'人数 +20%，护盾 +1。',cost:35});
  }else if(this.roomType==='rest')this.roomChoices=[
   {kind:'recover',title:'召回后备队',detail:'当前人数 +30%，护盾 +1。',cost:0},
   {kind:'forge',title:'整备武器',detail:'威力 +2，急速 +2；本节点不补充人数。',cost:0}
  ];
  else {
   const events=[
    [{kind:'trade',title:'旧战场回收',detail:'支付当前人数 15%，获得 80 金币。人数不足 2 时不可选。',cost:0},{kind:'salvage',title:'安全搜寻',detail:'获得 15 金币。',cost:0}],
    [{kind:'contract',title:'接受过载试炼',detail:'下一场伤害 ×0.80；胜利后永久伤害 ×1.30。',cost:0},{kind:'scout',title:'只取补给',detail:'获得 1 护盾。',cost:0}],
    [{kind:'recruit',title:'护送流亡者',detail:'支付 25 金币，当前人数 +40%。',cost:25},{kind:'scout',title:'交换情报',detail:'获得 1 护盾。',cost:0}]
   ];this.roomChoices=events[Math.floor(this.mapRandom()*events.length)].map(x=>({...x}));
  }
 }
 buyChoice(index){
  if(this.state!=='service')return false;const c=this.roomChoices[index];
  if(!c||c.sold||this.coins<c.cost||(c.kind==='trade'&&this.troops.cmp(new Huge(2))<0))return false;
  if(c.kind==='perk'){const p=this.rewardCatalog().find(p=>p.id===c.perk);if(!p||(p.max!==null&&this.stacks(c.perk)>=p.max))return false;this.perks[c.perk]=this.stacks(c.perk)+1;}
  this.coins-=c.cost;c.sold=true;
  if(c.kind==='supply'||c.kind==='recover'){this.troops=this.troops.mul(c.kind==='recover'?1.3:1.2).floor();this.grantShield(1);}
  if(c.kind==='forge'){this.upgrade('weapon',2);this.upgrade('speed',2);}
  if(c.kind==='trade'){this.troops=this.troops.mul(.85).floor();this.coins+=80;}
  if(c.kind==='salvage')this.coins+=15;
  if(c.kind==='scout')this.grantShield(1);
  if(c.kind==='recruit')this.troops=this.troops.mul(1.4).floor();
  if(c.kind==='contract')this.contract={pending:true};
  this.lastRoomMessage=c.title+' · 已结算';this.checkLife();
  if(this.roomType!=='shop'){this.node.visited=true;this.state='map';this.roomChoices=[];}
  return true;
 }
 leaveService(){if(this.state!=='service')return false;this.node.visited=true;this.state='map';this.roomChoices=[];return true;}
 rawDps(allowRage=true){return super.rawDps(allowRage).mul(this.contract?.pending?.8:1);}
 nextStage(reward){
  if(this.state!=='won')return false;const choice=reward||this.offers[0];if(!this.offers.includes(choice))return false;
  const oldType=this.roomType;
  if(!super.nextStage(choice))return false;
  if(oldType==='elite'||oldType==='boss'){const p=this.rewardCatalog().find(p=>p.id===choice);if(p.max===null||this.stacks(choice)<p.max)this.perks[choice]++;}
  this.node.visited=true;this.state='map';this.entities=[];this.hazards=[];
  if(oldType==='boss'){
   this.act++;this.themeIndex=(this.act-1)%3;this.mapRow=-1;this.mapLane=1;this.makeMap();
   if(this.act===4&&!this.endless)this.state='cleared';
  }
  return true;
 }
 spawnEnemy(x,hp,z=1900,type='enemy'){
  if(this.entities.length>=LIMITS.entities)return;
  super.spawnEnemy(x,hp,z,type);const o=this.entities.at(-1);o.actionClock=2.2;o.baseX=x;
  if(type==='skirmisher')o.speed=1.25;if(type==='sapper')o.speed=1.35;
 }
 spawnWave(){
  const before=this.entities.length,n=this.wave;super.spawnWave();
  if(n%2===0)return;
  const fresh=this.entities.slice(before).filter(o=>o.type!=='crate'&&o.type!=='rescue');
  const unlocked=this.stage>=2||this.act>1;
  if(unlocked&&fresh.length){const type=this.biome().enemies[Math.floor(n/2)%2];const o=fresh[0];
   o.type=type;o.w=.26;o.actionClock=2.2;o.baseX=o.x;o.speed=type==='skirmisher'?1.25:1;
   const base={warden:700,artillery:500,skirmisher:350,medic:600,conductor:650,splitter:700}[type];o.max=this.healthScale(base);o.hp=o.max.clone();
  }
  if(this.stage>=4&&fresh.length>1&&n%4===3){const o=fresh[1];o.type='sapper';o.speed=1.35;o.max=this.healthScale(400);o.hp=o.max.clone();}
  // Density grows by scheduled phase and cycle, never by player DPS. Gate spacing remains intact.
  const count=(this.time<20?2:this.time<43?4:7)+Math.min(4,this.cycle()-1);
  const z=Math.max(1900,...this.entities.slice(before).map(o=>o.z));
  for(let i=0;i<count;i++)this.spawnEnemy((i%3-1)*.60,180,z+60+Math.floor(i/3)*130,'swarm');
 }
 hit(target,damage,origin='direct'){
  if(target.dead)return;
  if(target.type!=='gate'&&target.type!=='warden'&&this.entities.some(o=>!o.dead&&o.type==='warden'&&Math.abs(o.z-target.z)<500))damage=damage.mul(.65);
  const wasAlive=!target.dead;super.hit(target,damage,origin);
  if(wasAlive&&target.dead&&target.type!=='boss'){
   if(this.rewardKill)this.rewardKill(target);else {this.weaponXp++;if(this.weaponXp>=(this.weaponXpGoal?.()||18)){this.weaponXp-=this.weaponXpGoal?.()||18;this.weaponRanks=(this.weaponRanks||0)+1;for(const w of this.ownedWeapons())this.perks[w.id]++;
    this.emit('upgrade',{text:'武器补给 · 已装备自动武器各 +1 级'});
   }}
  }
  if(wasAlive&&target.dead&&target.type==='splitter')for(const side of [-1,1])this.spawnEnemy(Math.max(-.8,Math.min(.8,target.x+side*.18)),180,target.z+80,'shard');
  if(target.type==='boss'&&this.state==='won'&&!this.fightRewarded){
   this.fightRewarded=true;this.coins+=this.roomType==='boss'?100:this.roomType==='elite'?70:30;
   if(this.contract?.pending){this.perks.force=this.stacks('force')+1;this.contract=null;this.emit('upgrade',{text:'过载试炼完成 · 常驻伤害 ×1.30'});}
  }
 }
 addHazard(lanes,name,fraction=.12,source=null){
  // One attack lane system at a time guarantees a visible escape route.
  if(this.hazards.length||this.warning)return false;
  this.hazards.push({lanes,width:.28,remaining:1.4,duration:1.4,name,fraction,source});return true;
 }
 tickWorld(dt){
  for(let i=this.hazards.length-1;i>=0;i--){const h=this.hazards[i];
   if(h.source?.dead){this.hazards.splice(i,1);continue;}
   h.remaining-=dt;if(h.remaining<=0){if(h.lanes.some(x=>Math.abs(this.x-x)<h.width))this.lose(h.fraction,h.name+' −'+Math.round(h.fraction*100)+'%');this.hazards.splice(i,1);}
  }
  if(this.state!=='playing')return;
  if(this.windWarning>0){this.windWarning=Math.max(0,this.windWarning-dt);if(!this.windWarning)this.windTime=3;}
  if(this.windTime>0){this.windTime=Math.max(0,this.windTime-dt);this.x=Math.max(-.87,Math.min(.87,this.x+this.wind*dt*.8));}
  this.fieldClock+=dt;
  if(this.stage>=3&&this.fieldClock>=11&&!this.boss){
   this.fieldClock=0;const lane=[-.6,0,.6][Math.floor(this.time/11)%3];
   if(this.themeIndex===1){this.wind=lane>=0?1:-1;this.windWarning=1.4;}
   else this.addHazard(this.themeIndex===2&&Math.floor(this.time/11)%2?[-.62,.62]:[lane],this.biome().field);
  }
  const blockingGate=this.entities.reduce((z,o)=>!o.dead&&o.type==='gate'?Math.min(z,o.z):z,Infinity);
  for(const o of this.entities){
   if(o.dead||o.z>1800||o.z<300||o.type==='gate')continue;
   if(blockingGate<o.z)continue;
   o.actionClock=(o.actionClock??3)-dt;if(o.actionClock>0)continue;o.actionClock=5;
   if(o.type==='artillery')this.addHazard([Math.max(-.6,Math.min(.6,Math.round(this.x/.6)*.6))],'迫击炮锁定',.12,o);
   if(o.type==='conductor')this.addHazard([-.62,.62],'引雷塔放电',.12,o);
   if(o.type==='medic')for(const ally of this.entities)if(!ally.dead&&ally.type!=='gate'&&ally!==o&&Math.abs(ally.z-o.z)<550){const heal=ally.hp.add(ally.max.mul(.08));ally.hp=heal.cmp(ally.max)>0?ally.max.clone():heal;}
   if(o.type==='skirmisher')o.x=o.x>.1?-.55:.55;
  }
 }
 step(dt){
  if(this.state!=='playing')return;
  this.tickWorld(dt);if(this.state!=='playing')return;
  const hadBoss=!!this.boss;super.step(dt);
  if(!hadBoss&&this.boss){
   this.boss.name=this.roomType==='boss'?this.biome().boss:this.roomType==='elite'?'精英 · '+this.biome().boss:'先锋 · '+this.biome().boss;
   // Fixed type coefficient, always using the same healthScale as gates and mobs.

  }
  if(this.boss&&this.state==='playing'){
   if(this.hazards.length)this.warning=null;
   if(this.warning){
    const w=this.warning,mode=(this.attackNo-1)%3;
    if(this.themeIndex===0){w.name=['重炮锁定','双炮封路','中央震荡'][mode];}
    if(this.themeIndex===1){w.lanes=mode===0?[-.62]:mode===1?[.62]:[-.62,.62];w.name='猎手扫射 · '+(mode===2?'返回中央':'避开翼炮');}
    if(this.themeIndex===2){w.lanes=mode===0?[0]:mode===1?[-.62,.62]:[Math.sin(this.attackNo)>.0?.62:-.62];w.name='核心脉冲 · 避开电网';}
   }
   if(this.roomType!=='battle'&&!this.extraSpawned&&this.boss.phase>=1){this.extraSpawned=true;
    for(const x of [-.65,.65])this.spawnEnemy(x,650,720,this.biome().enemies[0]);
    this.emit('label',{text:'首领召集援军',color:this.biome().color});
   }
  }
  if(this.state==='playing')this.fireWeapons(dt);
 }
}
