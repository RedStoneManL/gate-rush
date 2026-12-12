// Actual-hit presentation only: no simulation RNG, damage or target mutations.
export const IMPACT_LIMITS=Object.freeze({effects:48,lowEffects:16,primitivesPerEffect:8});
const impactIdentity=Object.freeze({dx:0,dy:0,sx:1,sy:1});
const impactPalette=Object.freeze({rifle:'#ffd391',drone:'#8ceaff',blade:'#b7ffe6',flame:'#ff9c55',burn:'#ffae66',ember:'#ffac70',tesla:'#82eaff',spark:'#82eaff',pulse:'#b5a7ff',shieldcoil:'#9fffd5',rail:'#dbb8ff',rocket:'#ffc386',rupture:'#ffb57a',environment:'#ffc386',harvest:'#a5ffe1',flashover:'#ffa465'});
const impactElectric=new Set(['tesla','spark','pulse','shieldcoil']);
const impactFire=new Set(['flame','burn','ember']);
const impactHeavy=new Set(['rocket','rupture','environment','harvest']);
// These are actual simulation trigger routes, not equipment recipes.
const impactTriggers=Object.freeze({spark:['hit'],pulse:['hit','kill','break','heat'],shieldcoil:['shield'],flashover:['discharge'],ember:['kill'],harvest:['kill'],rupture:['kill']});
const impactCausal=e=>typeof e.parent==='string'&&Object.hasOwn(impactPalette,e.parent)&&impactTriggers[e.source]?.includes(e.trigger)===true;
const impactClamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const impactPriority=(source,e)=>e.phaseBreak||e.killed&&(e.boss||(e.targetType||e.target?.type)==='boss')?5:source==='flashover'?4:e.killed?3:e.critical||impactHeavy.has(source)||impactElectric.has(source)?2:source==='burn'?0:1;

export class ImpactFeedback {
 constructor(){
  this.pool=Array.from({length:IMPACT_LIMITS.effects},()=>({life:0,target:null,pose:{dx:0,dy:0,sx:1,sy:1}}));
  this.low=false;this.mode='vivid';this.reduced=false;this.reset();
 }
 configure(low,mode,reduced){
  this.low=!!low;this.mode=mode==='subtle'?'subtle':'vivid';this.reduced=!!reduced;
  if(this.low)for(let i=IMPACT_LIMITS.lowEffects;i<this.pool.length;i++){this.pool[i].life=0;this.pool[i].target=null;}
 }
 configureScene({overkill=false,detonating=false}={}){
  this.scene.overkill=!!overkill;
  if(!detonating||!this.scene.detonating)this.detonationTime=0;
  this.scene.detonating=!!detonating;
 }
 reset(){
  this.scene={overkill:false,detonating:false};this.detonationTime=0;
  this.cursor=0;this.accepted=0;this.reused=0;this.coalesced=0;this.sampled=0;this.clock=0;this.targets=new WeakMap();
  for(const f of this.pool){f.life=0;f.target=null;Object.assign(f.pose,impactIdentity);}
 }
 advance(dt){
  if(!Number.isFinite(dt)||dt<=0)return;
  dt=Math.min(dt,.1);this.clock+=dt;if(this.scene.detonating)this.detonationTime=Math.min(.4,this.detonationTime+dt);
  for(const f of this.pool)if(f.life>0){f.life=Math.max(0,f.life-dt);if(!f.life)f.target=null;}
 }
 add(e){
  if(!e||e.kind!=='impact'||!Number.isFinite(e.x)||!Number.isFinite(e.z))return false;
  const source=Object.hasOwn(impactPalette,e.source)?e.source:'rifle';
  const duration=source==='flashover'?.4:e.killed?.3:.12;
  const target=e.target&&typeof e.target==='object'?e.target:null;
  const causal=impactCausal(e),core=!!(this.scene.overkill&&target?.overkillCore);
  const coreGroup=core?(source==='flashover'?'flashover':causal?'chain':'impact'):null;
  const power=source==='rifle'&&Number.isFinite(e.power)?impactClamp(e.power,1,1.8):1;
  const size=this.low?IMPACT_LIMITS.lowEffects:IMPACT_LIMITS.effects,priority=impactPriority(source,e);
  let slot=-1,oldest=-1,oldestSerial=Infinity,bestPriority=Infinity;
  // The exposed core has one ordinary hit accent, one live chain accent and one
  // flashover envelope. Stronger builds keep their real damage; only duplicate
  // presentation records share these slots. Never restart an active ignition.
  if(target&&!e.killed&&!e.phaseBreak){
   for(let i=0;i<size;i++){
    const f=this.pool[i];if(f.life<=0||f.target!==target||f.killed||f.phaseBreak)continue;
    const same=core?f.core&&f.coreGroup===coreGroup:f.source===source;
    if(!same)continue;
    if(core||source==='flashover'||f.duration-f.life<.045){
     f.x=e.x;f.z=e.z;f.critical=f.critical||!!e.critical;f.burning=f.burning||!!e.burning;
     f.power=Math.max(f.power,power);f.priority=Math.max(f.priority,priority);
     // A different causal branch can share a core slot, but must not overwrite
     // its displayed origin or pretend it came from a different earlier event.
     if(f.source===source&&f.parent===(e.parent||null)&&f.trigger===(e.trigger||null))f.parentCritical||=!!e.parentCritical;
     this.targets.set(target,f);this.accepted++;this.coalesced++;return true;
    }
   }
  }
  // Empty slots first; otherwise evict the least important oldest tail. A fresh
  // combo/death/phase core cannot be erased by equal or lower-priority spam.
  for(let i=0;i<size;i++){
   const index=(this.cursor+i)%size,f=this.pool[index];
   if(f.life<=0){slot=index;break;}
   const age=f.duration-f.life;
   if(f.priority>priority||age<f.hold&&f.priority>=priority)continue;
   if(f.priority<bestPriority||f.priority===bestPriority&&(age>oldest||age===oldest&&f.serial<oldestSerial)){slot=index;bestPriority=f.priority;oldest=age;oldestSerial=f.serial;}
  }
  if(slot<0){this.sampled++;return false;}
  const f=this.pool[slot];if(f.life>0)this.reused++;
  this.cursor++;
  const fromX=Number.isFinite(e.fromX)?e.fromX:e.x,fromZ=Number.isFinite(e.fromZ)?e.fromZ:140;
  const vx=(e.x-fromX)*170,vy=-(e.z-fromZ)*.25,len=Math.max(1,Math.hypot(vx,vy));
  Object.assign(f,{source,duration,life:duration,x:e.x,z:e.z,fromX,fromZ,fromLift:Number.isFinite(e.fromLift)?e.fromLift:27,target,causal,core,coreGroup,power,parent:e.parent||null,trigger:e.trigger||null,parentCritical:!!e.parentCritical,targetType:e.targetType||target?.type||'swarm',
   killed:!!e.killed,burning:!!e.burning,critical:!!e.critical,boss:!!e.boss||(e.targetType||target?.type)==='boss',phaseBreak:!!e.phaseBreak,
   priority,hold:source==='flashover'?.22:e.killed?.09:e.phaseBreak?.09:priority===0?.025:.035,
   ux:vx/len,uy:vy/len,seed:this.cursor*2.399963,serial:this.cursor});
  if(target)this.targets.set(target,f);
  this.accepted++;return true;
 }
 activeCount(){let n=0;for(const f of this.pool)if(f.life>0)n++;return n;}
 pose(target){
  if(this.reduced||!target||typeof target!=='object')return impactIdentity;
  const f=this.targets.get(target);if(!f||f.target!==target||f.life<=0)return impactIdentity;
  const age=f.duration-f.life;if(age>=.12)return impactIdentity;
  const force=(impactHeavy.has(f.source)?5.5:f.source==='rail'?4:f.source==='blade'?3.8:2.3)*(f.boss?.28:1)*(f.core?.3:1)*(1+(f.power-1)*.35)*(this.mode==='subtle'?.45:1);
  const envelope=Math.sin(Math.PI*age/.12)*(1-age/.12),p=f.pose;
  p.dx=f.ux*force*envelope;p.dy=f.uy*force*envelope;
  const squash=.11*envelope*(f.boss?.35:1)*(f.core?.3:1)*(this.mode==='subtle'?.45:1);
  p.sx=1+squash;p.sy=1-squash;return p;
 }
 draw(ctx,projection){
  const sceneFade=this.scene.detonating?1-.95*impactClamp(this.detonationTime/.35,0,1):1;
  const baseAmp=(this.mode==='subtle'?.45:1)*sceneFade,count=this.low?IMPACT_LIMITS.lowEffects:IMPACT_LIMITS.effects;
  for(let index=0;index<count;index++){
   const f=this.pool[index];if(f.life<=0)continue;
   const p=projection(f.x,f.z);if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.s)||p.s<=0)continue;
   const age=f.duration-f.life,t=impactClamp(age/f.duration,0,1),tail=(1-t)**1.5;
   const amp=baseAmp*(f.core?(f.coreGroup==='impact'?.36:.62):1);
   const color=impactPalette[f.source],motion=this.reduced?0:1,core=Math.max(0,1-age/.045),critical=f.critical?1.35:1;
   const radius=(f.boss?25:14)*critical*f.power*(f.core?(f.coreGroup==='impact'?.36:.56):1),spread=motion*(6+radius*.8)*Math.sqrt(t);
   // Causal links are brief tails from the real origin, never a flying projectile
   // that arrives after its already-resolved damage. One path plus at most one
   // critical parent node is included in the eight-primitive slot budget.
   const y=p.y-(f.boss?78:f.targetType==='swarm'?16:27)*p.s;
   if(f.causal&&age<.14){
    const from=projection(f.fromX,f.fromZ);
    if(from&&Number.isFinite(from.x)&&Number.isFinite(from.y)&&Number.isFinite(from.s)){
     const ax=from.x,ay=from.y-f.fromLift*from.s,dx=p.x-ax,dy=y-ay,dist=Math.hypot(dx,dy);
     const distinct=Math.abs(f.fromX-f.x)>.0001||Math.abs(f.fromZ-f.z)>.01;
     if(distinct&&dist>3){
      const weight=(1-age/.14)*amp,ux=dx/dist,uy=dy/dist,bend=(this.reduced?0:Math.min(8,dist*.08));
      ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=weight*.75;
      ctx.strokeStyle=f.source==='flashover'?'#8bedff':color;ctx.lineWidth=(this.low?1:1.5)*Math.max(.6,p.s);
      ctx.beginPath();ctx.moveTo(ax,ay);ctx.lineTo(ax+dx*.36-uy*bend,ay+dy*.36+ux*bend);ctx.lineTo(ax+dx*.65+uy*bend*.7,ay+dy*.65-ux*bend*.7);ctx.lineTo(p.x,y);ctx.stroke();
      if(f.parentCritical&&['spark','pulse'].includes(f.source)&&age<.08){
       ctx.globalAlpha=(1-age/.08)*amp;ctx.fillStyle='#ffe6a4';ctx.beginPath();ctx.arc(ax,ay,3.5*Math.max(.6,from.s),0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
     }
    }
   }
   ctx.save();ctx.translate(p.x,p.y-(f.boss?78:f.targetType==='swarm'?16:27)*p.s);ctx.scale(p.s,p.s);ctx.lineCap='round';
   // Two recognizable halves linger for a fraction of a second after a real death.
   // Their shapes remain opaque enough to read against additive sparks and flames.
   if(f.killed){
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=tail*.85*(.6+.4*amp)*sceneFade;
    const body=f.boss?37:f.targetType==='swarm'?10:18,h=f.boss?45:f.targetType==='swarm'?14:23;
    for(let side=-1;side<=1;side+=2){
     const offset=motion*(f.source==='blade'?spread:spread*.5),down=motion*t*t*15;
     ctx.save();ctx.translate(side*offset+f.ux*spread*.35,down+f.uy*spread*.25);ctx.rotate(motion*side*t*(f.source==='blade'?.5:.8));
     ctx.fillStyle=f.burning||impactFire.has(f.source)?'#ab634b':f.boss?'#465b70':'#bb6c8c';
     ctx.strokeStyle=color;ctx.lineWidth=1;
     ctx.beginPath();ctx.moveTo(side,-h);ctx.lineTo(side*body*.64,-h*.8);ctx.lineTo(side*body,-h*.15);ctx.lineTo(side*body*.7,h*.7);ctx.lineTo(side*2,h);ctx.closePath();ctx.fill();
     // One boundary path joins both pieces: no per-fragment eye particles.
     ctx.restore();
    }
   }
   ctx.globalCompositeOperation='lighter';ctx.globalAlpha=tail*amp;ctx.strokeStyle=color;ctx.fillStyle=color;
   // Each source stays below eight draw primitives, including corpse and impact core.
   if(f.core&&f.coreGroup==='impact'){
    // A small notch of impact light leaves the opaque reactor silhouette visible.
    ctx.lineWidth=f.critical?2:1.4;const reach=radius*(.65+Math.sqrt(t)*.9);
    ctx.beginPath();ctx.moveTo(-reach,-reach*.45);ctx.lineTo(-reach*.35,0);ctx.lineTo(reach*.35,0);ctx.lineTo(reach,reach*.45);ctx.stroke();
   }else if(f.source==='blade'){
    const reach=radius*(1.3+Math.sqrt(t)*1.9),slope=f.serial%2?1:-1;
    ctx.lineWidth=5*(1-t);ctx.beginPath();ctx.moveTo(-reach,-reach*.55*slope);ctx.lineTo(reach,reach*.55*slope);ctx.stroke();
    ctx.strokeStyle='#ebfff7';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(-reach*.7,-reach*.55*slope*.7-2);ctx.lineTo(reach*.8,reach*.55*slope*.8-2);ctx.stroke();
   }else if(impactFire.has(f.source)){
    const flames=this.low?2:3;
    for(let i=0;i<flames;i++){
     const x=(i-(flames-1)/2)*9+motion*Math.sin(f.seed+i)*t*6,y=-motion*t*(24+i*7),h=13+8*(i%2)+radius*.25;
     ctx.fillStyle=i===1?'#ffe1a0':color;ctx.globalAlpha=tail*(i===1?.9:.7)*amp;
     ctx.beginPath();ctx.moveTo(x-5,y+7);ctx.quadraticCurveTo(x-9,y-h*.25,x+motion*Math.sin(f.seed+i)*5,y-h);ctx.quadraticCurveTo(x+9,y-h*.3,x+5,y+7);ctx.closePath();ctx.fill();
    }
   }else if(impactElectric.has(f.source)){
    const reach=radius*(1+motion*Math.sqrt(t)*1.5);
    ctx.lineWidth=f.source==='pulse'?2.7:1.8;ctx.beginPath();
    for(let i=0;i<9;i++){
     const a=i*Math.PI/4+f.seed,r=reach*(i%2?.5:1),x=Math.cos(a)*r,y=Math.sin(a)*r*.8;
     if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }ctx.stroke();
    const shards=this.low?1:2;
    for(let i=0;i<shards;i++){const a=f.seed+i*Math.PI,r=reach+spread*.3,x=Math.cos(a)*r,y=Math.sin(a)*r*.7;ctx.fillRect(x-2,y-2,4,4);}
   }else if(f.source==='rail'){
    const reach=radius*(2.3+Math.sqrt(t)*2.3),ux=f.ux||.08,uy=f.uy||-1;
    ctx.lineWidth=4.5*(1-t);ctx.beginPath();ctx.moveTo(-ux*reach*.55,-uy*reach*.55);ctx.lineTo(ux*reach,uy*reach);ctx.stroke();
    ctx.strokeStyle='#fff1ff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-ux*reach*.3+4,-uy*reach*.3);ctx.lineTo(ux*reach*.8+4,uy*reach*.8);ctx.stroke();
   }else if(f.source==='flashover'){
    // A real flashover event alone drives this two-step discharge/ignition envelope.
    if(t<.35){
     const converge=1-t/.35,r=(this.reduced?28:8+converge*32)*(f.core?.48:1);
     ctx.strokeStyle='#8bedff';ctx.lineWidth=1.8;ctx.globalAlpha=(.5+.5*(1-converge))*amp;
     const arcs=this.low?2:3;
     for(let i=0;i<arcs;i++){const a=i*Math.PI*2/arcs+f.seed,x=Math.cos(a)*r,y=Math.sin(a)*r;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x*.6-y*.18,y*.6+x*.18);ctx.lineTo(x*.3+y*.12,y*.3-x*.12);ctx.lineTo(0,0);ctx.stroke();}
    }else{
     const burn=(t-.35)/.65,r=radius*(1+Math.sqrt(burn)*2.1);
     ctx.globalAlpha=(1-burn)*amp;ctx.strokeStyle='#ffaf67';ctx.lineWidth=3*(1-burn)+.5;ctx.beginPath();ctx.moveTo(-r,-r*.2);ctx.lineTo(-r*.5,-r*.42);ctx.lineTo(0,-r*.2);ctx.moveTo(r,r*.2);ctx.lineTo(r*.5,r*.42);ctx.lineTo(0,r*.2);ctx.stroke();
     ctx.fillStyle='#ffd28e';for(let i=0;i<2;i++){const x=(i?1:-1)*(5+motion*burn*13)*(f.core?.5:1),y=-motion*burn*(f.core?14:27);ctx.beginPath();ctx.moveTo(x-5,y+5);ctx.lineTo(x-2,y-19);ctx.lineTo(x+7,y-4);ctx.closePath();ctx.fill();}
    }
   }else if(impactHeavy.has(f.source)){
    // The area attack owns its single large range ring in drawAction. Individual
    // confirmed hits contribute directional chips, not another ring per target.
    const reach=radius*(.45+Math.sqrt(t)*1.1),ux=f.ux||.1,uy=f.uy||-1;
    ctx.lineWidth=2.3*(1-t)+.5;ctx.beginPath();ctx.moveTo(-ux*reach*.25,-uy*reach*.25);ctx.lineTo(ux*reach,uy*reach);ctx.stroke();
    const chunks=this.low?1:2;
    ctx.fillStyle=f.source==='harvest'?'#b7ffde':'#ffd19a';
    for(let i=0;i<chunks;i++){const a=f.seed+i*Math.PI,radius2=radius*.4+spread*.75,x=Math.cos(a)*radius2,y=Math.sin(a)*radius2*.6;ctx.save();ctx.translate(x,y);ctx.rotate(motion*(a+t));ctx.fillRect(-3,-2,6,4);ctx.restore();}
   }else{
    const sparks=this.low?2:3,reach=radius*(.5+Math.sqrt(t)*1.6),a=Math.atan2(f.uy,f.ux);
    ctx.lineWidth=f.critical?2.2:1.5;
    for(let i=0;i<sparks;i++){const angle=a+(i-(sparks-1)/2)*.48,len=reach*(.7+(i%2)*.3),x=Math.cos(angle)*len,y=Math.sin(angle)*len;ctx.beginPath();ctx.moveTo(x*.35,y*.35);ctx.lineTo(x,y);ctx.stroke();}
   }
   const ignition=f.source==='flashover'?Math.max(0,1-Math.abs(t-.35)/.12):core;
   if(ignition>0){ctx.globalAlpha=ignition*amp;ctx.fillStyle=f.critical||f.causal&&f.parentCritical&&['spark','pulse'].includes(f.source)?'#fff1bd':'#effff6';const r=(f.critical?5:3.5)*(1+ignition*.45)*Math.sqrt(f.power)*(f.core?.6:1);ctx.beginPath();ctx.moveTo(0,-r);ctx.lineTo(r,0);ctx.lineTo(0,r);ctx.lineTo(-r,0);ctx.closePath();ctx.fill();}
   ctx.restore();
  }
 }
}
