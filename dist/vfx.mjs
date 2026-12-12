// Presentation only: never imports the simulation or consumes its random streams.
export const VFX_LIMITS=Object.freeze({effects:48,lowEffects:16,perFrame:18,lowPerFrame:6});
export class CombatVFX {
 constructor(){this.pool=Array.from({length:VFX_LIMITS.effects},()=>({life:0}));this.reset();this.mode='vivid';this.reduced=false;this.low=false;}
 reset(){for(const p of this.pool)p.life=0;this.cursor=0;this.clock=0;this.shake=0;this.muzzle=0;this.allowance=18;this.accepted=0;this.sampled=0;}
 configure(low,mode,reduced){this.low=low;this.mode=mode;this.reduced=reduced;this.allowance=Math.min(this.allowance,low?6:18);}
 strength(){return this.mode==='subtle'?.45:this.mode==='vivid'?1:.75;}
 advance(dt){dt=Math.max(0,Math.min(.1,dt));this.clock+=dt;this.shake=Math.max(0,this.shake-dt*14);this.muzzle=Math.max(0,this.muzzle-dt);for(const p of this.pool)p.life=Math.max(0,p.life-dt);this.allowance=this.low?6:18;}
 add(kind,x,z,color='#76f6db',power=1,important=false){
  if(this.allowance<=0&&!important){this.sampled++;return false;}
  if(!Number.isFinite(x)||!Number.isFinite(z))return false;
  const size=this.low?VFX_LIMITS.lowEffects:VFX_LIMITS.effects;
  const p=this.pool[this.cursor++%size],duration=kind==='impact'?.19:kind==='crit'?.3:kind==='shatter'?.75:.55;
  Object.assign(p,{kind,x,z,color,power:Math.min(3,power),life:duration,duration,seed:this.cursor*2.39996});this.allowance--;this.accepted++;
  if(['shatter','nova'].includes(kind))this.kick(kind==='shatter'?2.2:1.1);return true;
 }
 kick(n){if(!this.reduced&&this.mode!=='subtle')this.shake=Math.min(2.5,Math.max(this.shake,n));}
 camera(){return this.reduced?{x:0,y:0}:{x:Math.sin(this.clock*67)*this.shake*this.strength(),y:Math.cos(this.clock*53)*this.shake*.55*this.strength()};}
 activeCount(){return this.pool.reduce((n,p)=>n+(p.life>0),0);}
 draw(ctx,project,front=true){
  ctx.save();ctx.globalCompositeOperation='lighter';const count=this.low?16:48,amp=this.strength();
  for(let i=0;i<count;i++){const f=this.pool[i];if(f.life<=0)continue;
   const impact=f.kind==='impact'||f.kind==='crit';if(impact!==front)continue;
   const p=project(f.x,f.z),t=1-f.life/f.duration,x=p.x,y=p.y-23*p.s;
   const radius=(impact?13:35)*p.s*f.power*(.5+Math.sqrt(t)*1.5),alpha=(1-t)*amp;
   ctx.strokeStyle=f.color;ctx.fillStyle=f.color;ctx.lineCap='round';
   if(impact){
    ctx.globalAlpha=alpha*.24;ctx.beginPath();ctx.arc(x,y,radius*.7,0,Math.PI*2);ctx.fill();
    const rays=this.low?4:f.kind==='crit'?8:5;ctx.globalAlpha=alpha;ctx.lineWidth=f.kind==='crit'?2.2:1.6;
    ctx.beginPath();for(let j=0;j<rays;j++){const a=f.seed+j*Math.PI*2/rays;ctx.moveTo(x+Math.cos(a)*radius*.28,y+Math.sin(a)*radius*.28);ctx.lineTo(x+Math.cos(a)*radius,y+Math.sin(a)*radius);}ctx.stroke();
    ctx.fillStyle='#fff9dc';ctx.globalAlpha=alpha;ctx.fillRect(x-1.5,y-1.5,3,3);
   }else{
    ctx.globalAlpha=alpha*.65;ctx.lineWidth=(f.kind==='shatter'?3:2)*p.s;
    ctx.beginPath();ctx.ellipse(x,y,radius*1.4,radius*.55,0,0,Math.PI*2);ctx.stroke();
    if(!this.low){ctx.globalAlpha=alpha*.3;ctx.lineWidth=7*p.s;ctx.stroke();}
    ctx.globalAlpha=alpha*.8;const rays=this.low?5:10;
    for(let j=0;j<rays;j++){const a=j*Math.PI*2/rays+f.seed,rr=radius*(.6+t),xx=x+Math.cos(a)*rr,yy=y+Math.sin(a)*rr*.65;
     ctx.save();ctx.translate(xx,yy);ctx.rotate(a+t*2);ctx.fillRect(-3*p.s,-1.5*p.s,(f.kind==='shatter'?10:5)*p.s,3*p.s);ctx.restore();}
   }
  }ctx.restore();
 }
}
// Layered strokes replace expensive per-projectile shadow blur and screen filters.
export function energyStroke(ctx,points,color,width=2,alpha=1,low=false){
 if(points.length<2)return;
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=color;
 ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
 if(!low){ctx.globalAlpha=alpha*.16;ctx.lineWidth=width*4;ctx.stroke();}
 ctx.globalAlpha=alpha*.85;ctx.lineWidth=width;ctx.stroke();
 ctx.strokeStyle='#efffff';ctx.globalAlpha=alpha*.85;ctx.lineWidth=Math.max(.7,width*.3);ctx.stroke();ctx.restore();
}
export function lightningPoints(a,b,seed=0){
 const points=[a],dx=b.x-a.x,dy=b.y-a.y,len=Math.max(1,Math.hypot(dx,dy));
 for(let i=1;i<6;i++){const t=i/6,offset=Math.sin(seed+i*13.3)*Math.min(15,len*.13)*Math.sin(t*Math.PI);points.push({x:a.x+dx*t-dy/len*offset,y:a.y+dy*t+dx/len*offset});}
 points.push(b);return points;
}
