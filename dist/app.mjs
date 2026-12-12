import { Campaign, Huge, LIMITS, TIMING, PERKS, BIOMES, NODE_TYPES, ENEMY_INFO, WEAPONS } from './overkill.mjs';
import {CombatVFX,energyStroke,lightningPoints} from './vfx.mjs';
import {drawOverkillCore,drawOverkillScene} from './overkill-view.mjs';
import {drainFeedback} from './feedback-data.mjs';
import {ImpactFeedback} from './impact-view.mjs';
import {ImpactAudio} from './impact-audio.mjs';
import {firepowerProfile} from './firepower-view.mjs';
const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d', {alpha: false});
const game = new Campaign();
const visuals=new CombatVFX();
const impacts=new ImpactFeedback(),soundscape=new ImpactAudio();
let effectsMode='vivid',reduceMotion=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let width = 540, height = 860, dpr = 1, raf = 0, last = 0, accumulator = 0, hudClock = 0, drawClock = 0, fps = 60;
let frames = 0, frameTime = 0, quality = 'auto', low = false, showPerf = false, audioOn = false;
let massacreTime=0,massacreCount=0,lastKick=-10;
let toastTime = 0, gainTime = 0, pointer = null, keys = new Set(), resultShown = false, performanceMs = 0, saved, selectedReward = null;
const dialogResume = new Map();
const tracers = Array.from({length: LIMITS.tracers}, () => ({life: 0}));
const particles = Array.from({length: LIMITS.particles}, () => ({life: 0}));
let tracerCursor = 0, particleCursor = 0;
try { saved = JSON.parse(localStorage.getItem('gate-rush-v14-record') || 'null'); quality = localStorage.getItem('gate-rush-quality') || 'auto'; } catch {}
try{effectsMode=localStorage.getItem('gate-rush-effects')||'vivid';const motion=localStorage.getItem('gate-rush-reduce-motion');if(motion!==null)reduceMotion=motion==='true';}catch{}
if(!['vivid','subtle'].includes(effectsMode))effectsMode='vivid';
$('effectsMode').value=effectsMode;$('reduceMotion').checked=reduceMotion;
if (!['auto','high','low'].includes(quality)) quality = 'auto';
$('quality').value = quality;
if (!saved || !Number.isFinite(saved.stage) || !Number.isFinite(saved.m) || !Number.isFinite(saved.e)) saved = null;
function recordUI() { if (saved) { $('record').textContent = new Huge(saved.m, saved.e).format(); $('recordCaption').textContent = '最高小队人数 · 到达第 ' + saved.stage + ' 区'; } }
recordUI();
function saveRecord() {
  if (game.stress) return;
  const previous = saved ? new Huge(saved.m, saved.e) : new Huge();
  const peak = game.peak.cmp(previous) > 0 ? game.peak : previous;
  saved = {m: peak.m, e: peak.e, stage: Math.max(saved?.stage || 0, game.stage)};
  try { localStorage.setItem('gate-rush-v14-record', JSON.stringify(saved)); } catch {}
  recordUI();
}
function resize() {
  const rect = canvas.getBoundingClientRect();
  width = 540; height = Math.max(690, Math.min(1150, 540 * rect.height / rect.width));
  low = quality === 'low' || (quality === 'auto' && (navigator.hardwareConcurrency || 4) <= 4);
  visuals.configure(low,effectsMode,reduceMotion);impacts.configure(low,effectsMode,reduceMotion);
  dpr = Math.min(window.devicePixelRatio || 1, low ? 1 : 1.6);
  canvas.width = Math.round(rect.width * dpr); canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  render();
}
const projection = (x, z) => {
  const t = Math.max(0, Math.min(1.1, 1 - z / 2200));
  const half = 61 + 204 * t;
  return {x: width / 2 + x * half, y: 149 + t ** 1.6 * (height - 185), s: .22 + .85 * t, half};
};
function polygon(points, fill, stroke, line = 1) {
  ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p[0],p[1]) : ctx.moveTo(p[0],p[1])); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) {ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke();}
}
function round(x,y,w,h,r,fill,stroke) { ctx.beginPath(); ctx.roundRect(x,y,w,h,r); if(fill){ctx.fillStyle=fill;ctx.fill();} if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();} }
function text(str,x,y,size,color,weight=700) {ctx.font=`${weight} ${size}px "Segoe UI", "Microsoft YaHei", sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(str,x,y);}
function drawRoad() {
  const bg = ctx.createLinearGradient(0,0,0,height); bg.addColorStop(0,'#1d3449');bg.addColorStop(1,'#102d3a');ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
  // Low-poly shore silhouettes, requiring no textures or network assets.
  polygon([[0,220],[60,200],[97,247],[135,252],[155,280],[0,360]],'#213f50');
  polygon([[540,215],[492,195],[455,242],[422,257],[393,296],[540,350]],'#284558');
  for(let i=0;i<10;i++){const y=270+i*61;ctx.fillStyle='#77c1ce0d';ctx.fillRect(i%2?8:18,y,42+i*3,2);ctx.fillRect(473-i*2,y+23,40+i,2);}
  const a=projection(-1.12,2200),b=projection(1.12,2200),c=projection(1.12,-100),d=projection(-1.12,-100);
  polygon([[a.x,a.y],[b.x,b.y],[c.x,c.y+35],[d.x,d.y+35]],'#10212d');
  polygon([[a.x,a.y],[b.x,b.y],[c.x,c.y],[d.x,d.y]],'#1b3547');
  for(const x of [-1,1]){const t=projection(x,2200),f=projection(x,-80);ctx.beginPath();ctx.moveTo(t.x,t.y);ctx.lineTo(f.x,f.y);ctx.strokeStyle='#83abbf';ctx.lineWidth=3;ctx.stroke();const u=projection(x*1.055,2200),v=projection(x*1.055,-80);ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(v.x,v.y);ctx.strokeStyle='#132b3d';ctx.lineWidth=6;ctx.stroke();}
  ctx.save();ctx.globalAlpha=low?.25:.45;for(const side of [-1,1]){const a=projection(side*.98,2100),b=projection(side*.98,80);energyStroke(ctx,[a,b],game.biome().color,1.1,.45,low);}
  for(let i=0;i<(low?6:12);i++){const z=(i*230+2200-(game.totalTime*100)%230)%2200;for(const side of [-1,1]){const a=projection(side*1.015,z),b=projection(side*1.015,z+65);energyStroke(ctx,[a,b],'#76f6db',2,.5,low);}}ctx.restore();
  const scroll=(game.totalTime*180)%180;
  for(let i=0;i<14;i++){let z=i*180-scroll;const l=projection(-1,z),r=projection(1,z);ctx.beginPath();ctx.moveTo(l.x,l.y);ctx.lineTo(r.x,r.y);ctx.strokeStyle='#6c889312';ctx.lineWidth=1;ctx.stroke();for(const x of [-.333,.333]){let p=projection(x,z),q=projection(x,z+70);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.strokeStyle='#adc5d53b';ctx.lineWidth=2*p.s;ctx.stroke();}}
  const sectorColor=game.biome().color;
  text(game.biome().name+' · '+NODE_TYPES[game.roomType].name+' · '+game.coins+' 金币',width/2,116,11,sectorColor,600);
  if(game.stage>=3)text(game.biome().field,width/2,135,9,sectorColor,500);
  // Guide arrows point into the battlefield.
  for(const z of [460,1210]) {const p=projection(0,z);ctx.strokeStyle='#9bbdcb16';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(p.x-15*p.s,p.y+10*p.s);ctx.lineTo(p.x,p.y-6*p.s);ctx.lineTo(p.x+15*p.s,p.y+10*p.s);ctx.stroke();}
}
function drawGate(o) {
  const p=projection(o.x,o.z),w=p.half*.94,h=96*p.s;
  const good=game.gateGood(o),special=!['add','mul'].includes(o.kind);
  const colors={weapon:'#ffc47a',speed:'#90caff',shield:'#b9aeff',rage:'#ff96cb'};
  const color=special?colors[o.kind]:good?'#76f6db':'#ff7e83';
  const fill=special?'#32495ce8':good?'#21665ee6':'#754453e6';
  ctx.globalAlpha=Math.min(1,(2200-o.z)/150);
  polygon([[p.x-w/2,p.y],[p.x+w/2,p.y],[p.x+w/2+12*p.s,p.y+9*p.s],[p.x-w/2+12*p.s,p.y+9*p.s]],'#071e2f77');
  round(p.x-w/2,p.y-h,w,h,5*p.s,fill,color);
  round(p.x-w/2,p.y-h,w,5*p.s,2,color);
  ctx.fillStyle=color;ctx.fillRect(p.x-w/2-3*p.s,p.y-h,5*p.s,h+9*p.s);ctx.fillRect(p.x+w/2-2*p.s,p.y-h,5*p.s,h+9*p.s);
  if(o.flash>0){ctx.globalAlpha=o.flash*2;ctx.fillStyle='#ffffff';ctx.fillRect(p.x-w/2,p.y-h,w,h);ctx.globalAlpha=1;}
  if(!low){ctx.save();ctx.globalAlpha=.18;ctx.strokeStyle=color;ctx.lineWidth=1;for(let i=0;i<3;i++){const yy=p.y-h+((i/3+game.totalTime*.25)%1)*h;ctx.beginPath();ctx.moveTo(p.x-w/2+8*p.s,yy);ctx.lineTo(p.x-w/2+18*p.s,yy-5*p.s);ctx.moveTo(p.x+w/2-18*p.s,yy);ctx.lineTo(p.x+w/2-8*p.s,yy-5*p.s);ctx.stroke();}ctx.restore();}
  const label=game.gateText(o),sz=label.length>8?20:label.length>6?24:32;
  text(label,p.x,p.y-h*.52,sz*p.s,color,850);
  text(game.gateSub(o),p.x,p.y-h*.18,8*p.s,color,600);
  ctx.fillStyle='#102c3c';ctx.fillRect(p.x-w/2+6*p.s,p.y-5*p.s,w-12*p.s,4*p.s);ctx.fillStyle=o.critFlash>0?'#ffd277':color;ctx.fillRect(p.x-w/2+6*p.s,p.y-5*p.s,(w-12*p.s)*(1-o.progress),4*p.s);if(o.critFlash>0)text('暴击!',p.x,p.y-h-13*p.s,12*p.s,'#ffd277');
  ctx.globalAlpha=1;
  const node=projection(game.nodeX(o),o.z),ny=p.y-h-10*p.s;
  if(o.nodeOpen){
    const aligned=game.nodeAligned(o),r=(o.nodeFlash>0?13:9)*p.s;
    polygon([[node.x,ny-r],[node.x+r,ny],[node.x,ny+r],[node.x-r,ny]],aligned?'#fff6af':'#b0fff1','#fff2bc',2);
    text(aligned?'节点命中 ×1.8':'亮点 ×1.8',p.x,p.y-h-30*p.s,10*p.s,aligned?'#fff6af':'#b0fff1');
  }
}
function soldier(x,y,s,color,phase=0,enemy=false) {
  ctx.fillStyle='#07172444';ctx.beginPath();ctx.ellipse(x+2*s,y+9*s,9*s,4*s,0,0,Math.PI*2);ctx.fill();
  const stride=Math.sin(game.totalTime*15+phase)*2*s;
  ctx.strokeStyle=enemy?'#7c3c55':'#168290';ctx.lineWidth=5*s;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x-3*s,y+1*s);ctx.lineTo(x-4*s,y+9*s+stride);ctx.moveTo(x+3*s,y+1*s);ctx.lineTo(x+4*s,y+9*s-stride);ctx.stroke();
  round(x-7*s,y-14*s,14*s,19*s,4*s,color);
  ctx.fillStyle=enemy?'#e49ca0':'#c7f7ec';ctx.beginPath();ctx.arc(x,y-17*s,6*s,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=enemy?'#ba4561':'#39c8ce';ctx.beginPath();ctx.arc(x,y-19*s,7*s,Math.PI,Math.PI*2);ctx.fill();
  round(x-6*s,y-22*s,12*s,4*s,2*s,enemy?'#ff7e83':'#76f6db');
  ctx.fillStyle='#1a3244';ctx.fillRect(x+7*s,y-18*s,4*s,14*s);ctx.fillStyle='#aacdd4';ctx.fillRect(x+7*s,y-22*s,4*s,7*s);
  ctx.lineCap='butt';
}
function drawBoss(o,p) {
  const s=p.s,variant=game.themeIndex,phase=o.phase,active=!!game.warning;
  const palette=['#ffb765','#71e5ff','#c3a0ff'],accent=phase===2?'#ff668b':palette[variant];
  const pulse=1+Math.sin(game.totalTime*(active?12:4))*.06;
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(s,s);
  ctx.fillStyle='#07132188';ctx.beginPath();ctx.ellipse(0,15,120,26,0,0,Math.PI*2);ctx.fill();
  ctx.save();ctx.globalAlpha=.16;ctx.strokeStyle=accent;ctx.lineWidth=low?2:5;ctx.beginPath();ctx.ellipse(0,-78,107+phase*9,85+phase*5,0,0,Math.PI*2);ctx.stroke();ctx.restore();
  const plate=o.flash>0?'#f5e3ed':['#655269','#28596d','#534573'][variant];
  if(variant===0){
    // Wide silhouette, treads and shoulder artillery. Armor panels fall away.
    for(const side of [-1,1]){
      round(side*61-23,-32,46,54,7,'#182638','#8a788c');
      for(let i=0;i<4;i++)round(side*61-19,-27+i*12,38,5,1,'#465366');
      round(side*(phase===0?88:80)-23,-116,46,77,8,plate,accent);
      round(side*88-9,-60,18,48,3,'#132636',accent);
      if(phase===0)polygon([[side*39,-125],[side*101,-127],[side*108,-89],[side*48,-99]],'#8a6876',accent,2);
    }
    polygon([[-65,-118],[65,-118],[51,-24],[-51,-24]],plate,accent,2);
    round(-30,-155,60,40,8,'#273347',accent);round(-23,-140,46,8,2,active?'#fff0ce':accent);
    if(phase<2){polygon([[-45,-103],[0,-115],[45,-103],[31,-57],[-31,-57]],'#3b3c52',accent);}
    else {for(const side of [-1,1])polygon([[side*20,-105],[side*42,-97],[side*32,-77]],'#292c46',accent);}
  }else if(variant===1){
    // A hovering hunter with articulated wing blades and paired cannons.
    const lift=Math.sin(game.totalTime*3)*4,spread=phase*9+(active?9:0);
    ctx.translate(0,lift);
    for(const side of [-1,1]){
      polygon([[side*22,-107],[side*(114+spread),-137],[side*(94+spread),-66],[side*38,-48]],plate,accent,2);
      polygon([[side*37,-99],[side*(99+spread),-122],[side*(82+spread),-91]],'#358498',accent);
      round(side*(76+spread)-9,-78,18,57,4,'#172d41',accent);
      if(phase<2)polygon([[side*25,-45],[side*65,-38],[side*46,0]],'#396274',accent);
      ctx.fillStyle=active?'#fff5e2':accent;ctx.beginPath();ctx.arc(side*(76+spread),-18,active?8:4,0,Math.PI*2);ctx.fill();
    }
    polygon([[0,-156],[33,-115],[24,-44],[0,-17],[-24,-44],[-33,-115]],plate,accent,2);
    polygon([[-16,-126],[0,-141],[16,-126],[0,-112]],accent);
  }else{
    // A floating reactor, orbiting armor vanes and a rotating energy ring.
    ctx.translate(0,Math.sin(game.totalTime*2.5)*5);
    ctx.strokeStyle=accent;ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(0,-78,102,69,.18,0,Math.PI*2);ctx.stroke();
    const count=6-phase;
    for(let i=0;i<count;i++){
      const a=i*Math.PI*2/count+game.totalTime*.35,x=Math.cos(a)*83,y=-78+Math.sin(a)*58;
      polygon([[x,y-23],[x+16,y],[x,y+23],[x-16,y]],plate,accent,2);
    }
    polygon([[0,-132],[43,-105],[43,-51],[0,-24],[-43,-51],[-43,-105]],plate,accent,2);
    if(phase<2)polygon([[0,-120],[31,-100],[31,-56],[0,-36],[-31,-56],[-31,-100]],'#262a49',accent);
  }
  // Core corona and charge brackets are distinct from the red attack telegraph.
  ctx.save();ctx.strokeStyle=accent;ctx.lineWidth=2;ctx.globalAlpha=.7;const angle=game.totalTime*(variant===2?.6:.2);
  for(let i=0;i<4;i++){const a=angle+i*Math.PI/2;ctx.beginPath();ctx.arc(0,-78,35+phase*9,a,a+.65);ctx.stroke();}
  if(active){ctx.globalAlpha=.85;for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(side*125,-120);ctx.lineTo(side*140,-120);ctx.lineTo(side*140,-90);ctx.stroke();}}ctx.restore();
  // Shared reactor grows exposed as armor breaks; bounded geometry, no extra particles.
  const radius=(14+phase*6)*pulse;
  ctx.fillStyle=accent+'33';ctx.beginPath();ctx.arc(0,-78,radius+11,0,Math.PI*2);ctx.fill();
  polygon([[0,-78-radius],[radius,-78],[0,-78+radius],[-radius,-78]],o.flash>0?'#fff':accent);
  polygon([[0,-87],[9,-78],[0,-69],[-9,-78]],'#fff3e5');
  if(o.barrier>0){
    ctx.strokeStyle='#bcbdff';ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(0,-66,135,112,0,0,Math.PI*2);ctx.stroke();
    text('护盾重构 '+o.barrier.toFixed(1)+'s',0,48,13,'#ded6ff');
  }else text(['装甲完整','装甲破损','核心暴露'][phase],0,46,12,accent);
  ctx.restore();
}

function drawEnemy(o) {
  const p=projection(o.x,o.z),pose=impacts.pose(o);
  ctx.save();ctx.translate(p.x+pose.dx*p.s,p.y-23*p.s+pose.dy*p.s);ctx.scale(pose.sx,pose.sy);ctx.translate(-p.x,-p.y+23*p.s);
  drawEnemyBody(o);ctx.restore();
}
function drawEnemyBody(o) {
  const p=projection(o.x,o.z);
  if(o.overkillCore){drawOverkillCore(ctx,projection,game,{low,strength:visuals.strength(),reduced:reduceMotion});return;}
  if(o.type==='swarm'){
    const s=p.s,c=o.flash>0?'#fff6dc':o.burnTime>0?'#ffa85d':'#db7193';
    const bob=Math.sin(game.totalTime*9+o.x*7+o.z*.02)*2*s;
    ctx.fillStyle='#07172444';ctx.beginPath();ctx.ellipse(p.x,p.y+4*s,10*s,4*s,0,0,Math.PI*2);ctx.fill();
    polygon([[p.x-10*s,p.y-9*s+bob],[p.x-7*s,p.y-23*s+bob],[p.x,p.y-27*s+bob],[p.x+9*s,p.y-20*s+bob],[p.x+11*s,p.y-8*s+bob],[p.x,p.y+bob]],c);
    ctx.fillStyle='#271d32';ctx.fillRect(p.x-6*s,p.y-19*s+bob,4*s,4*s);ctx.fillRect(p.x+3*s,p.y-19*s+bob,4*s,4*s);
    if(o.burnTime>0){ctx.save();ctx.globalAlpha=.65;for(let i=0;i<(low?1:3);i++){const xx=p.x+(i-1)*6*s,yy=p.y-20*s;polygon([[xx-3*s,yy],[xx+Math.sin(game.totalTime*13+i)*3*s,yy-(12+i*4)*s],[xx+4*s,yy]],i===1?'#fff0ad':'#ff9d51');}ctx.restore();}
    if(o.hp.cmp(o.max)<0){ctx.fillStyle='#ffdfaf';ctx.fillRect(p.x-10*s,p.y-32*s,20*s*o.hp.ratio(o.max),2*s);}
    return;
  }
  if(o.type==='crate'||o.type==='rescue'){
    const s=p.s,w=70*s,h=62*s;
    polygon([[p.x-w/2,p.y-h],[p.x+w/2,p.y-h],[p.x+w/2+10*s,p.y-h-9*s],[p.x-w/2+10*s,p.y-h-9*s]],'#d1aa65');
    round(p.x-w/2,p.y-h,w,h,4*s,o.flash>0?'#edcf95':o.type==='rescue'?'#237c74':'#826a48',o.type==='rescue'?'#84f7d9':'#e3bc75');
    ctx.fillStyle='#d1aa65';ctx.fillRect(p.x-w*.31,p.y-h,6*s,h);ctx.fillRect(p.x+w*.23,p.y-h,6*s,h);
    text(o.type==='rescue'?'+':'↑',p.x,p.y-h*.55,32*s,'#ffe4a6');text(o.type==='rescue'?'救援增援':'强化补给',p.x,p.y-h*.19,10*s,'#ffe4a6');
  } else if(o.type==='boss') {
    drawBoss(o,p);
  } else if(['charger','volatile','bulwark'].includes(o.type)) {
    const s=p.s,flash=o.flash>0;
    ctx.save();ctx.translate(p.x,p.y);ctx.scale(s,s);
    ctx.fillStyle='#081c2c70';ctx.beginPath();ctx.ellipse(0,7,35,11,0,0,Math.PI*2);ctx.fill();
    if(o.type==='volatile'){
      ctx.fillStyle=flash?'#fff3ca':'#f58b4d';ctx.beginPath();ctx.arc(0,-23,23,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#ffdf91';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,-23,28,0,Math.PI*2);ctx.stroke();
      text('✳',0,-23,29,'#532c30');text('爆燃囊',0,27,12,'#ffca8e');
    }else if(o.type==='bulwark'){
      round(-39,-47,78,52,9,flash?'#c7f4ff':'#354f6f','#98d9ff');
      polygon([[-21,-49],[21,-49],[18,-8],[0,7],[-18,-8]],'#79b7d5','#c8f1ff',2);
      text('盾卫 · 绕侧缘',0,27,11,'#a9dfff');
    }else{
      polygon([[-28,-5],[-35,-42],[-15,-32],[0,-52],[15,-32],[35,-42],[28,-5]],flash?'#fff2d6':o.ramState==='rush'?'#ff8765':'#b96063','#ffc096',2);
      text(o.ramState==='windup'?o.ramClock.toFixed(1)+'s':o.ramState==='rush'?'冲锋！':'冲锋兽',0,27,12,'#ffc4aa');
    }
    ctx.restore();
  } else {
    const count=o.type==='swarm'?2:o.type==='runner'?3:5;
    for(let i=0;i<count;i++){const dx=(i%3-1)*17*p.s,dy=Math.floor(i/3)*14*p.s;soldier(p.x+dx,p.y+dy-10*p.s,.95*p.s,o.flash>0?'#ffbfc8':o.type==='runner'?'#ffad71':o.type==='armored'?'#9d8bb7':'#df6d84',i,true);}
    if(o.type==='armored'){round(p.x-24*p.s,p.y-33*p.s,48*p.s,34*p.s,7*p.s,'#4a526b','#d8b1fa');text('◆',p.x,p.y-15*p.s,20*p.s,'#d7c4f4');}
    if(ENEMY_INFO[o.type]){
      const info=ENEMY_INFO[o.type];round(p.x-25*p.s,p.y-38*p.s,50*p.s,28*p.s,5*p.s,'#173344',game.biome().color);
      text(({warden:'◇',artillery:'◎',skirmisher:'»',medic:'+',conductor:'ϟ',splitter:'◈',shard:'·',sapper:'!'})[o.type],p.x,p.y-24*p.s,21*p.s,game.biome().color);
      text(info[0],p.x,p.y+25*p.s,11*p.s,game.biome().color);
    }
    if(o.type==='runner')text('» 冲刺',p.x,p.y+23*p.s,10*p.s,'#ffbc88');
  }
  if(o.type!=='boss'){const yy=p.y-(o.type==='crate'?89:66)*p.s;round(p.x-31*p.s,yy,62*p.s,5*p.s,2,'#102332');round(p.x-31*p.s,yy,62*p.s*o.hp.ratio(o.max),5*p.s,2,o.type==='crate'?'#ffd68b':'#ff8d9c');text(o.hp.format(),p.x,yy-12*p.s,13*p.s,'#f2dce3');}
}
function visibleSoldiers() { return game.troops.e >= 2 ? LIMITS.soldiers : Math.min(LIMITS.soldiers,Math.round(game.troops.m*10**game.troops.e)); }
function impactAnchor(point,lift=23){
  const p=projection(point.x,point.z),core=game.overkill?.active&&game.boss;
  const atCore=core&&Math.abs(point.x-core.x)<.001&&Math.abs(point.z-core.z)<.001;
  return {...p,y:p.y-(atCore?78:point.z>=1600?0:lift)*p.s};
}
function armyProfile(){return firepowerProfile(game.troops,{low,weapon:game.weapon,speed:game.speed});}
function drawSquad() {
  const count=visibleSoldiers(),p=projection(game.x,120),cols=Math.min(8,Math.ceil(Math.sqrt(count*1.35)));
  if(count>0){ctx.fillStyle='#76f6db0d';ctx.beginPath();ctx.ellipse(p.x,p.y+3,Math.min(103,cols*13),35,0,0,Math.PI*2);ctx.fill();}
  const spacing=Math.min(18,Math.max(8,(Math.min(p.x,width-p.x)-12)*2/Math.max(1,cols-1)));
  for(let i=0;i<count;i++){const row=Math.floor(i/cols),inRow=Math.min(cols,count-row*cols);const dx=(i%cols-(inRow-1)/2)*spacing;const dy=row*16-36;soldier(p.x+dx,p.y+dy,.75,game.hitFlash>0?'#ffe3df':'#45cbd1',i);}
  const w=Math.max(58,game.troops.format().length*10+22),yy=p.y-78;
  round(p.x-w/2,yy,w,26,13,'#092f39','#76f6db77');text(game.troops.format(),p.x,yy+13,14,'#9bffe7');
  if(visuals.muzzle>0){const f=armyProfile(),span=Math.min(f.muzzleWidth,(cols-1)*spacing);
    for(let i=0;i<f.lanes;i++){const x=p.x+7+(f.lanes===1?0:(i/(f.lanes-1)-.5)*span),pulse=reduceMotion?1:.75+.25*Math.sin(visuals.clock*f.cadence*Math.PI*2+i*.6);
      energyStroke(ctx,[{x,y:p.y-43},{x,y:p.y-54-f.level*2}],game.rage>0?'#ff96cb':'#b6ffe8',2+f.level*.7,Math.min(1,visuals.muzzle*14)*pulse,low);
    }
  }
  if(game.shields>0){ctx.strokeStyle='#b9aeff';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(p.x,p.y-3,Math.min(108,cols*14),42,0,0,Math.PI*2);ctx.stroke();}
  if(game.rage>0){text('狂热 '+Math.ceil(game.rage)+'s · 打门强化',p.x,p.y-94,11,'#ffb5da');ctx.strokeStyle='#ff96cb';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(p.x,p.y+8,Math.min(110,cols*15),39,0,0,Math.PI*2);ctx.stroke();}
}
function drawWarning() {
  if(!game.warning)return;
  for(const x of game.warning.lanes){const w=game.warning.width,near1=projection(x-w,-80),near2=projection(x+w,-80),far1=projection(x-w,950),far2=projection(x+w,950);
  polygon([[far1.x,far1.y],[far2.x,far2.y],[near2.x,near2.y],[near1.x,near1.y]],Math.floor(game.totalTime*8)%2?'#ff5d7459':'#ff5d742e','#ff7785',2);
  const p=projection(x,250);text('!  躲开',p.x,p.y,17,'#ffced0');
  }
  const progress=1-game.warning.remaining/1.1;
  round(width/2-110,181,220,5,2,'#452839');round(width/2-110,181,220*progress,5,2,'#ff8a9e');
  text(game.warning.name,width/2,210,13,'#ffd3d9');
}
function render() {
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  ctx.fillStyle='#10222e';ctx.fillRect(0,0,width,height);
  impacts.configureScene({overkill:!!game.overkill?.active,detonating:!!game.overkill?.detonating});
  const camera=visuals.camera();ctx.save();ctx.translate(camera.x,camera.y);
  drawRoad();drawOverkillScene(ctx,projection,game,{low,strength:visuals.strength(),reduced:reduceMotion},false);drawAction();visuals.draw(ctx,projection,false);drawAutoWeapons();
  const sorted=game.entities.slice().sort((a,b)=>b.z-a.z);
  for(const o of sorted)if(o.z<=2200&&!o.dead&&!o.overkillCore){if(o.type==='gate')drawGate(o);else drawEnemy(o);}
  let count=0;
  for(const p of tracers){if(p.life<=0||count++>=(low?28:LIMITS.tracers))continue;
    let a={x:p.x,y:p.y},b={x:p.tx,y:p.ty};
    if(p.bullet){const t=Math.min(1,1-p.life/.11),tail=t*.82;a={x:a.x+(b.x-a.x)*tail,y:a.y+(b.y-a.y)*tail};}
    energyStroke(ctx,p.arc?lightningPoints(a,b,p.seed):[a,b],p.color,p.w,Math.min(1,p.life*9)*visuals.strength()*(p.alpha??1)*(game.overkill?.detonating?.12:1),low);
  }
  drawSquad();visuals.draw(ctx,projection,true);
  if(game.overkill?.active)drawOverkillCore(ctx,projection,game,{low,strength:visuals.strength(),reduced:reduceMotion});
  impacts.draw(ctx,projection);
  ctx.save();ctx.globalCompositeOperation='lighter';count=0;
  for(const p of particles){if(p.life<=0||count++>=(low?40:LIMITS.particles))continue;
    ctx.globalAlpha=Math.min(1,p.life*2.5)*visuals.strength()*(game.overkill?.active?.4:1);ctx.strokeStyle=p.color;ctx.lineWidth=p.size*.55;
    ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.vx*.025,p.y-p.vy*.025);ctx.stroke();
  }ctx.restore();
  // Danger always draws above decorative trails and debris.
  drawChargeWarnings();drawWorldHazards();drawWarning();drawOverkillScene(ctx,projection,game,{low,strength:visuals.strength(),reduced:reduceMotion},true);ctx.restore();drawHarvest();
  if(game.critFlash>0&&!game.overkill?.active&&game.critChance()<.65)text('CRITICAL · 暴击',width/2,height-150,15,'#ffd277');
  if(game.hitFlash>0){ctx.fillStyle=`rgba(255,76,104,${Math.min(.14,game.hitFlash*.25)})`;ctx.fillRect(0,0,8,height);ctx.fillRect(width-8,0,8,height);}
}
function burst(x,z,color,big=false) {const p=projection(x,z),n=low?4:big?20:8;for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,v=40+Math.random()*160,o=particles[particleCursor++%particles.length];Object.assign(o,{x:p.x,y:p.y-24*p.s,vx:Math.cos(a)*v,vy:Math.sin(a)*v-50,life:.3+Math.random()*.4,color,size:2+Math.random()*4});}}
function tone(freq,duration,vol=.025,type='sine') {soundscape.tone(freq,duration,vol,type);}
function toast(str,color='#76f6db'){ $('toast').textContent=str;$('toast').style.color=color;$('toast').classList.add('show');toastTime=1.5; }
function events() {
  impacts.configureScene({overkill:!!game.overkill?.active,detonating:!!game.overkill?.detonating});
  for(const hit of drainFeedback(game)){
    if(hit.source==='rifle')hit.power=1+armyProfile().level*.25;
    impacts.add(hit);soundscape.handle(hit);
    if((hit.phaseBreak||(!game.overkill?.active&&hit.killed&&['rocket','flashover','harvest'].includes(hit.source)))&&visuals.clock-lastKick>.22){visuals.kick(hit.phaseBreak?2.2:1.2);lastKick=visuals.clock;}
  }
  for(const e of game.events){
    if(e.type==='overkill'){
      if(e.kind==='start'){visuals.reset();impacts.reset();lastKick=-10;for(const f of tracers)f.life=0;for(const f of particles)f.life=0;toast('首领已击破 · OVERKILL','#ffe2a4');tone(240,.3,.025,'triangle');}
      else if(e.kind==='phase'){tone(360+e.phase*150,.16,.018,'triangle');}
      else if(e.kind==='detonate'){visuals.reset();toastTime=0;massacreTime=0;$('toast').classList.remove('show');tone(65,.45,.035,'triangle');}
    }
    if(e.type==='break')visuals.add('shatter',e.x,e.z,'#a9ffdc',1.1);
    if(e.type==='node')visuals.add('crit',e.x,e.z,'#fff0ac',1.2);
    if(e.type==='boss'&&game.boss)visuals.add('shatter',game.boss.x,game.boss.z,game.biome().color,3,true);
    if(e.type==='label'&&e.text?.includes('装甲阶段')&&game.boss)visuals.add('shatter',game.boss.x,game.boss.z,'#c7b6ff',2.5,true);
    if(['upgrade','evolve','shield','harvest'].includes(e.type)&&!game.overkill?.active)visuals.add('nova',game.x,180,e.type==='shield'?'#b9aeff':'#a8ffe0',2,true);
    if(e.type==='hurt')visuals.kick(1.7);
    if(e.type==='shot') {
      const f=armyProfile(),start=projection(e.x,120),pathLimit=low?8:14;let budget=pathLimit;visuals.muzzle=.085;
      const paths=e.paths.slice(0,pathLimit);
      for(let j=0;j<paths.length&&budget>0;j++){
        const path=paths[j],end=impactAnchor(path),n=j===0?Math.min(f.lanes,budget):1;
        const span=Math.min(f.muzzleWidth,90,2*Math.max(0,Math.min(start.x,width-start.x)-18));
        for(let i=0;i<n&&budget-->0;i++){
          const offset=n===1?0:(i/(n-1)-.5)*span,o=tracers[tracerCursor++%tracers.length];
          Object.assign(o,{x:start.x+7+offset,y:start.y-43,tx:end.x,ty:end.y,life:.11,w:f.width*(e.critical?1.15:1),alpha:f.alpha/Math.sqrt(n*.55+.45),bullet:true,arc:false,seed:0,color:e.critical?'#ffd277':e.echo?'#c3a0ff':game.rage>0?'#ffb6de':e.color});
        }
      }
    } else if(e.type==='proc'){
      // Confirmed causal links and endpoints now have one owner: ImpactFeedback.
    } else if(e.type==='dash'){burst(e.x,140,'#9eeeff');tone(420,.11,.02,'triangle');}
    else if(e.type==='node'){tone(750,.045,.009);}
    else if(e.type==='ram'){burst(e.x,e.z,'#ff9e85');}
    else if(e.type==='evade'){toast(e.text,'#a9ecff');}
    else if(e.type==='break'){burst(e.x,e.z,'#b5ffdd');}
    else if(e.type==='gate'){toast(e.text,e.good?'#76f6db':'#ff9da5');burst(game.x,140,e.good?'#76f6db':'#ff7e83');tone(e.good?650:120,.13);}
    else if(e.type==='upgrade'||e.type==='evolve'){toast(e.text,e.type==='evolve'?'#c6a3ff':'#ffda8c');burst(game.x,140,'#ffda8c');tone(950,.18);}
    else if(e.type==='gain'){ $('gainFloat').textContent=e.text; $('gainFloat').classList.add('visible'); gainTime=1.2; }
    else if(e.type==='shield'&&!game.overkill?.active){toast(e.text,'#c6bfff');burst(game.x,140,'#b9aeff');tone(720,.12);}
    else if(e.type==='hurt'){toast(e.text,'#ff9da5');tone(85,.22,.05,'triangle');}
    else if(e.type==='boss'){toast('首领出现 · 留意红色轰击区','#ffbc97');tone(100,.5);}
    else if(e.type==='blast'){/* The actual area ring and confirmed target chips already show this event. */}
    else if(e.type==='harvest'){if(!game.overkill?.active)toast(e.text,'#a1ffdb');tone(320,.23,.025,'triangle');}
    else if(e.type==='multikill'){massacreCount=e.count;massacreTime=1.1;}
    else if(e.type==='label'&&!game.overkill?.active)toast(e.text,e.color);
  }
  game.events.length=0;
}
let buildSignature='';
const rewardButtons=['rewardTroops','rewardPower','rewardSpeed'];
function perkSummary(id){
 const n=game.stacks(id);
 if(id==='force')return '累计常驻伤害 ×'+game.perkFactor(id,1.3).decimal();
 if(id==='rapid')return '累计常驻射速 ×'+game.perkFactor(id,1.25).decimal();
 if(id==='precision')return '累计暴击率 +'+n*25+' 个百分点 · 暴击倍率 +'+(n*.25).toFixed(2);
 if(id==='edge')return '基础暴击倍率 ×'+(1.35**n).toFixed(2)+' · 暴击率 +'+n*10+' 个百分点';
 if(id==='breach')return '累计打门伤害 ×'+game.perkFactor(id,1.45).decimal();
 if(id==='recruit')return '累计增援 ×'+game.perkFactor(id,1.35).decimal();
 if(id==='frenzy')return '狂热倍率 +'+(n*.25).toFixed(2)+' · 每次额外 '+n*4+' 秒';
 if(id==='echo')return '每第5次命中额外 +'+n*150+'% 伤害';
 if(id==='bounty')return '普通敌人击杀补充当前人数 '+n+'%；密集虫群按 10% 结算';
 if(id==='guardian')return '每关 +'+n+' 护盾 · 有盾伤害 ×'+game.perkFactor(id,1.2).decimal();
 if(id==='slayer')return '累计首领伤害 ×'+game.perkFactor(id,1.45).decimal();
 if(id!=='blood')return '当前 '+n+' 层 · 效果见下方';
 return '伤害 ×'+game.perkFactor(id,1.4).decimal()+' · 受击损兵比例 ×'+game.perkFactor(id,1.25).decimal();
}
function rewardUI(){
 const offers=game.state==='levelup'?game.levelOffers:game.rollOffers();
 if(!offers.includes(selectedReward))selectedReward=offers[0];
 rewardButtons.forEach((id,i)=>{
  const perk=PERKS.find(p=>p.id===offers[i]);
  const next=Math.min(perk.max??Infinity,game.stacks(perk.id)+(game.state==='levelup'||game.roomType==='battle'?1:2));
  $(id).innerHTML='<b>'+perk.name+' <em>'+perk.tag+' · '+game.stacks(perk.id)+' → '+next+' 层</em></b><span>'+perk.description+'</span>';
  $(id).setAttribute('aria-pressed',String(perk.id===selectedReward));
 });
}

function updateHUD() {
  const ok=game.overkill?.active?game.overkill:null;
  $('overkillUI').hidden=!ok;
  if(ok){
    const tier=game.overkillTier();$('overkillScore').textContent='×'+game.overkillRatio().decimal();
    $('overkillRank').textContent=['余威','超杀','轰灭','湮灭','极限突破'][tier];
    $('overkillPhase').textContent=ok.detonating?'终结 · 核心崩塌':['01 / 残甲解体','02 / 炉心失控','03 / 坍缩临界'][ok.phase];
    $('overkillTime').textContent=Math.max(0,ok.duration-ok.elapsed).toFixed(1)+'s';
    $('overkillKills').textContent='歼灭 '+ok.kills+' · 核心伤害 '+ok.damage.format();
    $('overkillTimeFill').style.width=(100*(1-ok.elapsed/ok.duration))+'%';
    $('overkillFinish').disabled=game.state!=='playing';
  }
  $('hordeKills').textContent=ok?'胜利已锁定 · 自由开火':game.stageKills+' 击破 · +'+game.roomEconomy.gold+' 金';
  $('harvestValue').textContent=game.overdrive>0?'超载 '+game.overdrive.toFixed(1)+'s':game.stacks('harvester')?game.harvest+'/'+game.harvestGoal():'未装备';
  $('harvestFill').style.width=(game.overdrive>0?100:100*game.harvest/game.harvestGoal())+'%';
  $('harvestBar').classList.toggle('active',game.overdrive>0);
  $('modeButton').disabled=!game.stacks('scatter');$('modeButton').textContent=game.stacks('scatter')?(game.fireMode==='scatter'?'散射':'步枪')+' [Q]':'散射未解锁';
  $('modeButton').setAttribute('aria-pressed',String(game.fireMode==='scatter'));
  for(const [id,arrow] of [['dashLeft','←'],['dashRight','→']]){$(id).disabled=game.state!=='playing'||game.dashCooldown>0;$(id).textContent=game.dashCooldown>0?game.dashCooldown.toFixed(1)+'s':arrow+' 冲刺';}
  $('troops').textContent=game.troops.format();$('weapon').textContent=game.profile().name;$('weapon').style.color=game.profile().color;$('sector').textContent=(game.stress?'试玩 · ':'')+'第 '+String(game.stage).padStart(2,'0')+' 区';
  $('armyInfo').textContent='人数火力 ×'+game.troops.mul(1/24).decimal();
  $('damageInfo').textContent='单人 ×'+game.damageFactor().decimal();$('speedInfo').textContent='射速 ×'+game.speedFactor().decimal();
  $('dps').textContent=game.dps().floor().format();$('shieldInfo').textContent='护盾 '+game.shields;$('rageInfo').textContent=game.rage>0?'狂热 '+Math.ceil(game.rage)+'s':'连击 '+game.combo;
  const damage=game.damageFactor().decimal(),speed=game.speedFactor().decimal(),rage=game.rage>0?game.frenzyMultiplier():1,combo=Number(game.comboFactor().toFixed(3)),total=game.dps().floor().format();
  $('calcDps').textContent=total;$('calcTroops').textContent=game.troops.format();$('calcDamage').textContent=damage;$('calcSpeed').textContent=speed;$('calcRage').textContent=rage;$('calcCombo').textContent=combo;
  const overdrive=game.overdrive>0?1.5:1;$('calcHarvest').textContent=overdrive;
  const crit=game.expectedCrit(),echo=game.echoFactor(),guard=game.shields>0?game.perkFactor('guardian',1.2).decimal():'1';
  $('calcCrit').textContent=crit.toFixed(2);$('calcEcho').textContent=echo.toFixed(2);$('calcGuard').textContent=guard;
  $('dpsFormula').textContent=game.troops.format()+' × '+damage+' × 6 × '+speed+' × '+rage+' × '+combo+' × '+guard+' × '+crit.toFixed(2)+' × '+echo.toFixed(2)+' × '+overdrive+' ≈ '+total;
  $('dpsEquationMobile').textContent='整队期望秒伤 '+total+'\n暴击率 '+Math.round(game.critChance()*100)+'% · 暴击伤害 ×'+game.critMultiplier().toFixed(2)+'\n回响平均倍率 ×'+echo.toFixed(2)+' · 护盾伤害倍率 ×'+guard+'\n对数字门 '+game.gateDps().floor().format()+' / 秒\n对首领 '+game.bossDps().floor().format()+' / 秒';
  $('weaponTrait').textContent=game.profile().trait;
  $('worldStatus').textContent='第 '+game.act+' 幕 · '+game.biome().name+' · '+game.coins+' 金币 · '+(game.endless?'无尽第 '+game.cycle()+' 轮':'三幕远征')+(game.contract?.pending?' · 过载试炼进行中':'');
  $('fieldInfo').textContent=ok?'本关已获胜。超杀 ×1 相当于首领的一条完整血量，包含阶段溢出与核心追加伤害；歼灭数量单独记录。可自由开火或立即结算。':'每击杀 3 只虫群 +1 金币，每只 +1 经验；特殊敌人 +4 金币 / 经验。经验满后强化三选一。漏掉虫群损失资源；重型敌人仍会碰撞损兵。首领须在 90 秒内击败。'+(game.stage>=3?game.biome().field+'：'+game.biome().rule:'');
  $('calcRecruitRate').textContent=game.gateDps().floor().format()+' / 秒';$('calcRecruitBoost').textContent=game.bossDps().floor().format()+' / 秒';
  $('dpsRules').textContent='威力按 1.10^(等级 − 1)，急速按 1.08^(等级 − 1)。主射击每 0.1 秒结算，基准期望含暴击、回响与收割超载 ×1.5；散射近身最高 ×2.4。自动武器、范围额外目标、环境爆炸计入实测秒伤。数字门每层增加首层耐久的 15%，没有层数上限；收益单位 U = 8 × log₂(1 + 击破层数 / 8)。威力 ×(1 + 0.045U)，急速 ×(1 + 0.04U)，乘数门增加 0.025U，人数门按 U 增援；各门跨门相乘。收益持续增加但边际递减，避免一扇门让后续关卡数值失控。狂热门不吃狂热增伤。';
  const stats='<div>暴击率 <b>'+Math.round(game.critChance()*100)+'%</b></div><div>暴击伤害 <b>×'+game.critMultiplier().toFixed(2)+'</b></div><div>单人伤害 <b>×'+damage+'</b></div><div>急速倍率 <b>×'+speed+'</b></div><div>打门强化 <b>×'+game.perkFactor('breach',1.45).decimal()+'</b></div><div>首领专精 <b>×'+game.perkFactor('slayer',1.45).decimal()+'</b></div><div>狂热倍率 <b>×'+game.frenzyMultiplier().toFixed(2)+'</b></div><div>回响追加 <b>'+Math.round(150*game.stacks('echo'))+'%</b></div>';
  const arsenal=game.ownedWeapons().map(w=>'<div>'+w.name+' <b>Lv.'+game.stacks(w.id)+(game.stacks(w.id)>=8?' · 已进化':'')+'</b></div>').join('');
  const dynamic=arsenal+'<div>升级经验 <b>'+game.weaponXp+'/'+game.weaponXpGoal()+' 经验</b></div><div>收割超载 <b>×'+overdrive+'</b></div><div>本关击破 <b>'+game.stageKills+'</b></div><div>实测伤害 / 秒 <b>'+game.measuredDps.format()+'</b></div><div>动量 <b>'+game.momentum+'/10</b></div><div>电荷 <b>'+game.charge.toFixed(1)+'/8</b></div><div>校准 <b>'+game.focus+'/10 · '+game.focusClock.toFixed(1)+'秒</b></div><div>特效伤害 <b>×'+game.effectFactor().decimal()+'</b></div><div>暴击溢出 <b>+'+Math.max(0,game.critRating()-1).toFixed(2)+' 暴伤</b></div>'+game.activeSets().map(s=>'<div>'+s.name+' <b>'+s.effect+'</b></div>').join('');
  const channels={main:'主武器',weapon:'自动武器',burn:'燃烧',proc:'特效 / 环境'};
  const sources=Object.entries(channels).map(([id,name])=>'<div>'+name+'实测 / 秒 <b>'+(game.lastDamageBy[id]||new Huge()).format()+'</b></div>').join('');
  const triggers={crit:'暴击',spark:'弧光',pulse:'脉冲',flashover:'爆燃',rupture:'爆破',shieldcoil:'应激放电',heat:'热电',salvage:'回收'};
  const activity=Object.entries(game.lastProcCounts).filter(([,n])=>n>0).map(([id,n])=>'<div>'+triggers[id]+'触发 / 秒 <b>'+n+'</b></div>').join('');
  const odds=game.stacks('spark')?'<div>弧光触发率 <b>'+Math.round(Math.min(.90,(.24+.10*Math.max(0,game.stacks('spark')-1))*(1+.06*game.focus))*100)+'%</b></div>':'';
  $('buildStats').innerHTML=stats+dynamic+odds+sources+activity;$('buildStatsMobile').innerHTML=stats+dynamic+odds+sources+activity;
  const signature=JSON.stringify(game.perks);
  if(signature!==buildSignature){
    buildSignature=signature;
    const list=PERKS.filter(p=>game.stacks(p.id)).map(p=>'<article><b>'+p.name+' <i>×'+game.stacks(p.id)+'</i></b><small>'+perkSummary(p.id)+'</small><p>'+p.description+'</p></article>').join('')||'<p class="empty-build">击杀积累经验，或击败首领，获得强化三选一。</p>';
    $('perkList').innerHTML=list;$('perkListMobile').innerHTML=list;
  }
  $('phase').textContent=ok?'OVERKILL':game.boss?'首领战':game.pressure();$('progressFill').style.width=Math.min(100,game.time/TIMING.bossAt*100)+'%';
  $('bossUI').hidden=!!ok||!game.boss||game.state==='won';if(game.boss&&!ok){$('bossName').textContent='⚠ '+game.boss.name+' · 阶段 '+(game.boss.phase+1)+'/3 · 剩余 '+Math.ceil(Math.max(0,90-game.bossElapsed))+'s';$('bossHP').textContent=game.boss.barrier>0?'护盾 '+game.boss.barrier.toFixed(1)+'s':game.boss.hp.format();$('bossFill').style.width=game.boss.hp.ratio(game.boss.max)*100+'%';}
  if(showPerf)$('perf').textContent=`${Math.round(fps)} FPS  ·  ${performanceMs.toFixed(2)} ms / 帧\n队员 ${visibleSoldiers()} / ${LIMITS.soldiers}  目标 ${game.entities.length} / ${LIMITS.entities}\n弹迹 ${tracers.filter(p=>p.life>0).length} / ${LIMITS.tracers}  粒子 ${particles.filter(p=>p.life>0).length} / ${LIMITS.particles}  冲击 ${visuals.activeCount()+impacts.activeCount()} / 96\n${low?'省电 30 FPS':'标准 60 FPS'} · DPR ${dpr.toFixed(1)} · 逻辑 60 Hz`;
}
function overlay(kind) {
  $('rewardOptions').hidden=!['won','levelup'].includes(kind);if(['won','levelup'].includes(kind))rewardUI();
  $('overlay').hidden=false;$('secondary').hidden=kind==='menu';$('overlayHint').textContent=game.stress?'大数试玩 · 不计入纪录':'A/D 移动 · 解锁枪机后 Q 切换 · Shift 冲刺 · 空格暂停';
  if(kind==='levelup'){$('overlayKicker').textContent='LEVEL UP / '+(game.weaponRanks+1);$('overlayTitle').textContent='选一次，强一点。';$('overlayText').textContent='经验来自击杀。本次只强化你选中的一项；战斗已暂停。';$('start').innerHTML='选择强化 · 继续战斗 <span>↗</span>';$('secondary').hidden=true;}
  if(kind==='paused'){$('overlayKicker').textContent='TAKE A BREATHER';$('overlayTitle').innerHTML='稍作休整。';$('overlayText').innerHTML='准备好后，继续你的突围。';$('start').innerHTML='继续战斗 <span>↗</span>';}
  if(kind==='won'){$('overlayKicker').textContent='SECTOR CLEAR / '+String(game.stage).padStart(2,'0');$('overlayTitle').innerHTML='漂亮，突破了。';$('overlayText').innerHTML='本关击杀奖励 +'+game.roomEconomy.gold+' 金币 · +'+game.roomEconomy.xp+' 经验<br>'+game.stageKills+' 击破 · 最高 '+game.bestStreak+' 连杀<br>剩余 '+game.troops.format()+' 人 · 秒伤 '+game.dps().floor().format()+'<br>随机三选一，可重复叠加。<br>通关补给：人数 +25% · 威力与急速各 +1。';$('overlayText').innerHTML+=' <br>金币 +'+(game.roomType==='boss'?100:game.roomType==='elite'?70:30)+(game.roomType!=='battle'?' · 所选强化 +2层（遵守层数上限）':'');$('start').innerHTML='领取强化 · 规划路线 <span>↗</span>';}
  if(kind==='lost'){$('overlayKicker').textContent='ONE MORE RUN';$('overlayTitle').innerHTML='差一点，<br>再来一局。';$('overlayText').innerHTML='本局最高 '+game.peak.format()+' 人 · 第 '+game.stage+' 区<br>'+(game.lossReason||'小队耗尽')+'。留意首领预警，并把资源投入有效成长。';$('start').innerHTML='重新突围 <span>↗</span>';$('secondary').hidden=true;}
  if(kind==='won'&&game.lastOverkill){const o=game.lastOverkill;$('overlayTitle').textContent=['突破完成。','火力全开。','彻底轰灭。','全域湮灭。','极限突破。'][game.overkillTier()];$('overlayText').innerHTML='<strong class="overkill-result">OVERKILL ×'+game.overkillRatio().decimal()+'</strong><br>额外歼灭 '+o.kills+' · 核心伤害 '+o.damage.format()+'<br>'+ $('overlayText').innerHTML;}
}
function frame(now) {
  raf=0;if(game.state!=='playing')return;
  const start=performance.now();const dt=Math.min((now-(last||now))/1000, .0833);last=now;accumulator+=dt;
  if(keys.has('ArrowLeft')||keys.has('a')||keys.has('A'))game.targetX-=dt*2.25;
  if(keys.has('ArrowRight')||keys.has('d')||keys.has('D'))game.targetX+=dt*2.25;
  game.targetX=Math.max(-.87,Math.min(.87,game.targetX));
  visuals.advance(dt);impacts.advance(dt);
  let steps=0;while(accumulator>=1/60&&steps<LIMITS.steps){game.step(1/60);accumulator-=1/60;steps++;events();}
  if(steps>=LIMITS.steps)accumulator=0;
  for(const p of tracers)if(p.life>0)p.life-=dt;
  massacreTime=Math.max(0,massacreTime-dt);
  for(const p of particles)if(p.life>0){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=220*dt;}
  if(toastTime>0){toastTime-=dt;if(toastTime<=0)$('toast').classList.remove('show');}
  if(gainTime>0){gainTime-=dt;if(gainTime<=0)$('gainFloat').classList.remove('visible');}
  hudClock+=dt;drawClock+=dt;frameTime+=dt;
  if(!low||drawClock>=1/30){render();drawClock%=1/30;frames++;}
  if(frameTime>=.65){fps=frames/frameTime;frames=0;frameTime=0;}
  if(hudClock>.1){updateHUD();hudClock=0;}
  performanceMs=performanceMs*.9+(performance.now()-start)*.1;
  if(game.state==='won'||game.state==='lost'){if(!resultShown){resultShown=true;saveRecord();updateHUD();render();overlay(game.state);}}
  else if(game.state==='levelup'){updateHUD();render();overlay('levelup');}
  else raf=requestAnimationFrame(frame);
}
function resume() {game.state='playing';$('overlay').hidden=true;$('pause').textContent='Ⅱ';$('pause').setAttribute('aria-label','暂停游戏');last=0;accumulator=0;keys.clear();if(!raf)raf=requestAnimationFrame(frame);}
function begin(stress=false){if($('routeDialog').open){dialogResume.delete('routeDialog');$('routeDialog').close();}if(raf)cancelAnimationFrame(raf);raf=0;game.seed=Math.floor(Math.random()*4294967296);game.reset(stress);visuals.reset();impacts.reset();soundscape.reset();lastKick=-10;$('stress').textContent=stress?'退出大数试玩 · 普通闯关 ↗':'大数试玩 · 人数放大 10¹⁰⁰⁰ 倍 ↗';for(const p of tracers)p.life=0;for(const p of particles)p.life=0;resultShown=false;toastTime=0;gainTime=0;$('gainFloat').classList.remove('visible');$('toast').classList.remove('show');resume();updateHUD();canvas.focus({preventScroll:true});}
function pause(){if(game.state!=='playing')return;game.state='paused';keys.clear();pointer=null;if(raf)cancelAnimationFrame(raf);raf=0;$('pause').textContent='▷';$('pause').setAttribute('aria-label','继续游戏');overlay('paused');saveRecord();}
$('start').addEventListener('click',()=>{if(game.state==='paused')resume();else if(game.state==='levelup'){if(game.chooseLevel(selectedReward)){events();updateHUD();if(game.state==='levelup')overlay('levelup');else resume();}}else if(game.state==='won'){if(!game.nextStage(selectedReward))return;resultShown=false;events();updateHUD();showRoute();}else begin(game.stress);});
rewardButtons.forEach((id,i)=>$(id).addEventListener('click',()=>{selectedReward=(game.state==='levelup'?game.levelOffers:game.offers)[i];rewardUI();}));
$('secondary').addEventListener('click',()=>begin(game.stress));
$('overkillFinish').addEventListener('click',()=>{if(!game.finishOverkill())return;if(raf)cancelAnimationFrame(raf);raf=0;resultShown=true;events();saveRecord();updateHUD();render();overlay('won');});
$('pause').addEventListener('click',()=>game.state==='paused'?resume():pause());
$('sound').addEventListener('click',async()=>{audioOn=await soundscape.setEnabled(!audioOn);$('sound').setAttribute('aria-pressed',String(audioOn));$('sound').setAttribute('aria-label',audioOn?'关闭音效':'开启音效');$('sound').title=audioOn?'关闭音效':'开启音效';if(audioOn)tone(660,.12);});
function openDialog(id){if($(id).open)return;dialogResume.set(id,game.state==='playing');pause();updateHUD();$(id).showModal();}
function closeDialog(id,restore=true){if(!$(id).open)return;if(id==='routeDialog'&&['map','service','cleared'].includes(game.state))return;const wasPlaying=dialogResume.get(id);dialogResume.delete(id);$(id).close();if(restore&&wasPlaying&&game.state==='paused'&&!document.hidden)resume();}
$('settings').addEventListener('click',()=>openDialog('settingsDialog'));
$('dpsButton').addEventListener('click',()=>openDialog('dpsDialog'));
$('dpsClose').addEventListener('click',()=>closeDialog('dpsDialog'));
$('dpsReturn').addEventListener('click',()=>closeDialog('dpsDialog'));
$('settingsClose').addEventListener('click',()=>closeDialog('settingsDialog'));
$('buildButton').addEventListener('click',()=>openDialog('buildDialog'));$('buildClose').addEventListener('click',()=>closeDialog('buildDialog'));
for(const id of ['dpsDialog','settingsDialog','buildDialog','routeDialog']){
  $(id).addEventListener('cancel',e=>{e.preventDefault();closeDialog(id);});
  $(id).addEventListener('click',e=>{if(e.target!==$(id))return;const r=$(id).getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog(id);});
}
$('quality').addEventListener('change',e=>{quality=e.target.value;try{localStorage.setItem('gate-rush-quality',quality);}catch{}resize();updateHUD();});
$('effectsMode').addEventListener('change',e=>{effectsMode=e.target.value;visuals.configure(low,effectsMode,reduceMotion);impacts.configure(low,effectsMode,reduceMotion);try{localStorage.setItem('gate-rush-effects',effectsMode);}catch{}render();});
$('reduceMotion').addEventListener('change',e=>{reduceMotion=e.target.checked;visuals.configure(low,effectsMode,reduceMotion);impacts.configure(low,effectsMode,reduceMotion);try{localStorage.setItem('gate-rush-reduce-motion',String(reduceMotion));}catch{}render();});
$('perfToggle').addEventListener('change',e=>{showPerf=e.target.checked;$('perf').hidden=!showPerf;updateHUD();});
$('stress').addEventListener('click',()=>{closeDialog('settingsDialog',false);const stress=!game.stress;showPerf=true;$('perfToggle').checked=true;$('perf').hidden=false;begin(stress);toast(stress?'大数试玩 · 10¹⁰⁰⁰ 倍规模':'普通闯关 · 出发');});
canvas.addEventListener('pointerdown',e=>{if(game.state!=='playing')return;pointer=e.pointerId;canvas.setPointerCapture(pointer);move(e);});
function move(e){if(e.pointerId!==pointer)return;const rect=canvas.getBoundingClientRect();game.targetX=Math.max(-.87,Math.min(.87,((e.clientX-rect.left)/rect.width-.5)*2.35));}
canvas.addEventListener('pointermove',move);for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{if(e.pointerId===pointer)pointer=null;});
window.addEventListener('keydown',e=>{const modal=['settingsDialog','dpsDialog','buildDialog','routeDialog'].find(id=>$(id).open);if(modal){if(e.key==='Escape'){e.preventDefault();closeDialog(modal);}return;}if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;
 if(e.key==='q'||e.key==='Q'){e.preventDefault();if(!e.repeat){game.switchMode();events();updateHUD();}return;}
 if(e.key==='Shift'){e.preventDefault();if(!e.repeat){const dir=keys.has('ArrowLeft')||keys.has('a')||keys.has('A')?-1:keys.has('ArrowRight')||keys.has('d')||keys.has('D')?1:Math.abs(game.targetX-game.x)>.05?Math.sign(game.targetX-game.x):game.x>0?-1:1;game.dash(dir);}return;}
 if(['ArrowLeft','ArrowRight','a','A','d','D',' '].includes(e.key)){e.preventDefault();if(e.key===' '&&!e.repeat){if(game.state==='playing')pause();else if(game.state==='paused')resume();return;}keys.add(e.key);}if(e.key==='Escape')pause();});
$('modeButton').addEventListener('click',()=>{game.switchMode();events();updateHUD();});
$('dashLeft').addEventListener('click',()=>game.dash(-1));$('dashRight').addEventListener('click',()=>game.dash(1));
window.addEventListener('keyup',e=>keys.delete(e.key));window.addEventListener('blur',pause);document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();});
new ResizeObserver(resize).observe(canvas);
// A recognizable idle battlefield; no animation loop runs on the start screen.
for(let i=0;i<45;i++)game.spawnEnemy((i%9-4)*.19,20,950+Math.floor(i/9)*130,'swarm');game.spawnEnemy(.4,38,1250,'volatile');resize();updateHUD();

function drawWorldHazards(){
 for(const h of game.hazards){for(const x of h.lanes){const a=projection(x-h.width,-50),b=projection(x+h.width,-50),c=projection(x+h.width,1800),d=projection(x-h.width,1800);
  polygon([[a.x,a.y],[b.x,b.y],[c.x,c.y],[d.x,d.y]],'#ff9c433c','#ffb765',2);const p=projection(x,320);text('! '+h.remaining.toFixed(1)+'s',p.x,p.y,14,'#ffe6bd');}
  text(h.name,width/2,228,12,'#ffcf91');
 }
 if(game.windWarning>0||game.windTime>0)text((game.wind>0?'→':'←')+' '+(game.windWarning>0?'阵风将至 '+game.windWarning.toFixed(1)+'s':'阵风持续 '+game.windTime.toFixed(1)+'s'),width/2,230,13,'#b2edff');
}
function routeUI(){
 const service=game.state==='service',choosing=game.state==='map';
 if(game.state==='cleared'){
  $('routeTitle').textContent='三幕突破 · 远征完成';$('routeMoney').textContent=game.troops.format()+' 人 · '+game.coins+' 金币';
  $('routeHint').textContent='保留本局武器与强化，进入下一轮怪潮；无尽轮次增加刷怪数量，血量仍按统一固定曲线成长。';
  $('shopRefresh').hidden=true;$('routeClose').hidden=true;$('routeMap').hidden=true;$('routeLeave').hidden=true;$('enemyGuide').textContent='本局通关已完成。可以继续挑战，或开始新一局。';
  $('routeChoice0').hidden=false;$('routeChoice0').disabled=false;$('routeChoice0').innerHTML='<b>继续无尽</b><small>保留全部成长，进入第 2 轮。</small>';
  $('routeChoice1').hidden=false;$('routeChoice1').disabled=false;$('routeChoice1').innerHTML='<b>重新开始</b><small>开启新的构筑与路线。</small>';$('routeChoice2').hidden=true;return;
 }

 $('shopRefresh').hidden=!(service&&game.roomType==='shop');$('shopRefresh').disabled=game.shopRefreshes>=1||game.coins<20;
 $('routeTitle').textContent=service?NODE_TYPES[game.roomType].name:'第 '+game.act+' 幕 · '+game.biome().name;
 $('routeMoney').textContent=game.coins+' 金币 · '+game.troops.format()+' 人 · 护盾 '+game.shields;
 $('routeClose').hidden=service||choosing;
 $('routeHint').textContent=service?(game.lastRoomMessage||'选一项获得奖励；通用整备与战斗结算一致。'):'终点：'+game.biome().boss+'。亮起的节点可达，选择后只能沿连线前进。';
 $('routeMap').hidden=service;$('routeLeave').hidden=!service;$('routeLeave').textContent='领取通用整备并离开 · 人数 +25% / 威力、急速 +1';
 let svg='<svg viewBox="0 0 600 550" preserveAspectRatio="none" aria-hidden="true">';
 for(let row=0;row<5;row++)for(const n of game.route[row])for(const m of game.route[row+1])if(m.type==='boss'||Math.abs(n.lane-m.lane)<=1){
  svg+='<line x1="'+(100+n.lane*200)+'" y1="'+(500-row*90)+'" x2="'+(100+m.lane*200)+'" y2="'+(500-(row+1)*90)+'" stroke="'+(n.visited&&m.entered?'#76f6db':'#34495e')+'" stroke-width="3"/>';
 }
 svg+='</svg>';
 $('routeMap').innerHTML=svg+game.route.flat().map(n=>'<button type="button" class="map-node '+(n.visited?'visited ':n.entered?'entered ':'')+(game.reachable(n)?'reachable':'')+'" style="left:'+((100+n.lane*200)/6)+'%;top:'+((500-n.row*90)/5.5)+'%" data-node="'+n.id+'" '+(game.reachable(n)?'':'disabled')+' aria-label="'+NODE_TYPES[n.type].name+'，第'+(n.row+1)+'层"><b>'+NODE_TYPES[n.type].icon+'</b><span>'+NODE_TYPES[n.type].name+(n.visited?' ✓':'')+'</span></button>').join('');
 const next=game.route.flat().filter(n=>game.reachable(n));
 for(let i=0;i<3;i++){
  const button=$('routeChoice'+i),choice=service?game.roomChoices[i]:next[i];button.hidden=!choice;
  if(!choice)continue;
  if(service){button.disabled=choice.sold||game.coins<choice.cost||(choice.perk&&!game.rewardCatalog().some(p=>p.id===choice.perk&&(p.max===null||game.stacks(p.id)<p.max)));button.innerHTML='<b>'+choice.title+(choice.cost?' · '+choice.cost+' 金币':'')+(choice.sold?' · 已购买':'')+'</b><small>'+choice.detail+'</small>';}
  else {button.disabled=false;const t=NODE_TYPES[choice.type];button.innerHTML='<b>'+t.icon+' '+t.name+' · '+['左路','中路','右路'][choice.lane]+'</b><small>'+t.info+'</small>';}
 }
 $('enemyGuide').textContent='本区域敌情：'+game.biome().enemies.map(id=>ENEMY_INFO[id].join('：')).join('；')+'。场地：'+game.biome().rule;
}
function showRoute(){
 if(raf)cancelAnimationFrame(raf);raf=0;$('overlay').hidden=true;keys.clear();pointer=null;routeUI();
 if(!$('routeDialog').open)$('routeDialog').showModal();
}
function enterRoute(id){
 if(!game.selectNode(id))return;
 if(game.state==='playing'){dialogResume.delete('routeDialog');$('routeDialog').close();resultShown=false;events();resume();updateHUD();}
 else routeUI();
}
$('routeButton').addEventListener('click',()=>{if(['map','service','cleared'].includes(game.state))showRoute();else {openDialog('routeDialog');routeUI();}});
$('routeClose').addEventListener('click',()=>closeDialog('routeDialog'));
$('routeMap').addEventListener('click',e=>{const b=e.target.closest?.('[data-node]');if(b)enterRoute(b.dataset.node);});
for(let i=0;i<3;i++)$('routeChoice'+i).addEventListener('click',()=>{
 if(game.state==='cleared'){if(i===0){game.continueEndless();routeUI();}else if(i===1)begin();return;}
 if(game.state==='service'){if(game.buyChoice(i)){events();updateHUD();routeUI();}}
 else {const n=game.route.flat().filter(n=>game.reachable(n))[i];if(n)enterRoute(n.id);}
});
$('shopRefresh').addEventListener('click',()=>{if(game.refreshShop()){updateHUD();routeUI();}});
$('routeLeave').addEventListener('click',()=>{if(game.leaveService()){updateHUD();routeUI();}});

function drawAutoWeapons(){
 if(game.overkill?.detonating)return;
 const squad=projection(game.x,150),amp=visuals.strength()*(game.overkill?.active?.6:1);
 // Only purchased weapons have persistent companion silhouettes.
 const owned=game.ownedWeapons();
 for(let i=0;i<owned.length;i++){
  const w=owned[i],angle=game.totalTime*.7+i*Math.PI*2/Math.max(1,owned.length),x=squad.x+Math.cos(angle)*65,y=squad.y-45+Math.sin(angle)*15;
  ctx.save();ctx.translate(x,y);ctx.strokeStyle=w.color;ctx.fillStyle=w.color;ctx.globalAlpha=.7*amp;
  ctx.beginPath();ctx.arc(0,0,8,angle,angle+Math.PI*1.5);ctx.stroke();
  polygon([[0,-5],[7,2],[0,0],[-7,2]],w.color);ctx.restore();
 }
 for(const fx of game.weaponFX){
  const start=projection(fx.x,150),a={x:start.x,y:start.y-40},t=Math.max(0,Math.min(1,1-fx.life/.25)),alpha=Math.min(1,fx.life*7)*amp;
  const paths=fx.paths.slice(0,low?5:12).map(q=>impactAnchor(q,20));
  if(!paths.length)continue;
  ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=alpha;
  if(fx.id==='tesla'){
   let previous=a;for(let i=0;i<paths.length;i++){energyStroke(ctx,lightningPoints(previous,paths[i],i*2+Math.floor(t*6)),fx.color,fx.evolved?3.5:2.2,alpha,low);previous=paths[i];}
  }else if(fx.id==='rail'){
   const end=paths.reduce((v,p)=>p.y<v.y?p:v,paths[0]);energyStroke(ctx,[a,end],fx.color,fx.evolved?9:5,alpha,low);
   if(!low)for(const side of [-1,1])energyStroke(ctx,[{x:a.x+side*8,y:a.y},{x:end.x+side*3,y:end.y}],fx.color,1,alpha*.35,true);
  }else if(fx.id==='rocket'){
   const end=paths[Math.floor(paths.length/2)],tail={x:a.x+(end.x-a.x)*t*.75,y:a.y+(end.y-a.y)*t*.75};
   energyStroke(ctx,[tail,end],fx.color,fx.evolved?5:3,alpha*.45,low);
  }else if(fx.id==='blade'){
   ctx.strokeStyle=fx.color;
   const radius=fx.evolved?104:76,cy=a.y-28;
   for(let j=0;j<(low?2:3);j++){const angle=t*5+j*Math.PI*2/3;ctx.lineWidth=fx.evolved?5:3;ctx.beginPath();ctx.ellipse(a.x,cy,radius,radius*.42,0,angle,angle+1.2);ctx.stroke();}
   for(const p of paths)energyStroke(ctx,[{x:p.x-13,y:p.y+7},{x:p.x+13,y:p.y-7}],fx.color,2,alpha,low);
  }else if(fx.id==='flame'){
   const end=paths.reduce((v,p)=>p.y<v.y?p:v,paths[0]);
   ctx.globalAlpha=alpha*.12;polygon([[a.x-10,a.y],[end.x-50,end.y],[end.x+50,end.y],[a.x+10,a.y]],'#ff8053');
   for(let j=0;j<(low?3:7);j++){
    const f=j/(low?2:6)-.5,q={x:end.x+f*75,y:end.y+Math.sin(t*10+j)*14};
    const middle={x:(a.x+q.x)/2+Math.sin(t*8+j)*12,y:(a.y+q.y)/2};
    ctx.globalAlpha=alpha*.35;ctx.strokeStyle=j%2?'#ff7449':'#ffbb58';ctx.lineWidth=j%2?9:5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(middle.x,middle.y,q.x,q.y);ctx.stroke();
    const fwd=.2+.65*((j*.17+t*.9)%1),xx=a.x+(q.x-a.x)*fwd,yy=a.y+(q.y-a.y)*fwd;
    ctx.globalAlpha=alpha*.55;polygon([[xx-7,yy+9],[xx+Math.sin(t*15+j)*5,yy-23],[xx+8,yy+8],[xx,yy+13]],j%2?'#ff8a42':'#ffe0a0');
   }
  }else{
   for(let i=0;i<paths.length;i++){
    const end=paths[i],side=i%2?1:-1,mid={x:(a.x+end.x)/2+side*25,y:(a.y+end.y)/2};
    energyStroke(ctx,[a,mid,end],fx.color,1.5,alpha,low);
    ctx.fillStyle='#e9fff8';ctx.globalAlpha=alpha;ctx.beginPath();ctx.arc(end.x,end.y,2.5,0,Math.PI*2);ctx.fill();
   }
  }
  ctx.restore();
 }
}

function drawAction(){
 const p=projection(game.x,150),far=projection(game.x,1850);
 ctx.save();ctx.strokeStyle=game.fireMode==='scatter'?'#ffc47a40':'#76f6db55';ctx.lineWidth=1.5;ctx.setLineDash([6,6]);
 ctx.beginPath();ctx.moveTo(p.x,p.y-36);ctx.lineTo(far.x,far.y);ctx.stroke();
 if(game.fireMode==='scatter')for(const side of [-1,1]){const edge=projection(clampDraw(game.x+side*.45),1550);ctx.beginPath();ctx.moveTo(p.x,p.y-36);ctx.lineTo(edge.x,edge.y);ctx.stroke();}
 ctx.setLineDash([]);
 if(game.dashTime>0){const from=projection(game.dashFrom,150);ctx.strokeStyle='#b6f6ff';ctx.lineWidth=12;ctx.globalAlpha=.5;ctx.beginPath();ctx.moveTo(from.x,from.y-32);ctx.lineTo(p.x,p.y-32);ctx.stroke();ctx.globalAlpha=1;}
 for(const fx of (game.overkill?.detonating?[]:game.actionFX)){
  const q=projection(fx.x,fx.z),t=1-fx.life/.45,rx=Math.max(8,(fx.rx||.6)*q.half),rz=Math.max(15,Math.abs(projection(fx.x,fx.z-(fx.rz||350)).y-q.y));
  ctx.strokeStyle=fx.color||'#ffd48b';ctx.fillStyle=fx.color||'#ffd48b';ctx.lineWidth=fx.kind==='harvest'?5:3;ctx.globalAlpha=(1-t)*(game.overkill?.active?.30:.5);
  ctx.beginPath();ctx.ellipse(q.x,q.y-12*q.s,rx*(.2+.8*t),rz*(.2+.8*t),0,0,Math.PI*2);ctx.stroke();

 }
 ctx.restore();
}
function drawChargeWarnings(){ctx.save();
 for(const o of game.entities){if(o.dead||o.type!=='charger'||o.ramState==='approach')continue;
  const x=o.aimX,a=projection(x-.20,140),b=projection(x+.20,140),c=projection(x+.20,o.z),d=projection(x-.20,o.z);
  polygon([[a.x,a.y],[b.x,b.y],[c.x,c.y],[d.x,d.y]],o.ramState==='rush'?'#ff8a6044':'#ff5c6b26','#ff927f',1.5);
  if(o.ramState==='windup'){const t=projection(x,450);text('锁定 '+o.ramClock.toFixed(1)+'s',t.x,t.y,12,'#ffcab6');}
 }
ctx.restore();}
function clampDraw(x){return Math.max(-1,Math.min(1,x));}

function drawHarvest(){
 if(game.overkill?.active)return;
 const dest=projection(game.x,140);
 ctx.save();
 for(const fx of game.soulFX){const t=1-fx.life/.65,from=projection(fx.x,fx.z),ease=t*t;
  const x=from.x+(dest.x-from.x)*ease,y=from.y+(dest.y-35-from.y)*ease;
  ctx.globalAlpha=Math.min(1,fx.life*5);ctx.fillStyle='#a6ffe1';ctx.beginPath();ctx.arc(x,y,low?2:3,0,Math.PI*2);ctx.fill();
 }
 ctx.globalAlpha=1;
 if(game.overdrive>0){ctx.strokeStyle='#a6ffe1';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(dest.x,dest.y-20,94+Math.sin(game.totalTime*14)*5,40,0,0,Math.PI*2);ctx.stroke();}
 const yy=height-167;
 if(massacreTime>0){ctx.globalAlpha=Math.min(1,massacreTime*3);text(massacreCount+' 连斩',width/2,yy,26,'#fff2ba',900);text('MULTI KILL',width/2,yy+23,9,'#ffcd85',700);}
 ctx.globalAlpha=1;
 round(20,height-125,width-40,24,6,'#0b2432bb');
 ctx.fillStyle='#b7a0ff';ctx.fillRect(24,height-105,(width-48)*game.weaponXp/game.weaponXpGoal(),2);
 text('升级经验  '+game.weaponXp+' / '+game.weaponXpGoal()+'     ·     主射击覆盖 '+game.mainCoverage()+' 目标',width/2,height-114,10,'#d8d1ee',600);
 ctx.restore();
}
