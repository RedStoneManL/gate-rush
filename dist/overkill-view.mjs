// V18: one readable focal object. Ambient animation never impersonates a weapon
// discharge; source-specific impacts and causal links belong to combat feedback.
const okClamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const okPolygon=(ctx,points,fill,stroke,width=1)=>{
 ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
 for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
 ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
};
const okStyle=(game,options)=>{
 const o=game.overkill,phase=okClamp(o.phase||0,0,2),tier=okClamp(o.tier||0,0,4);
 return {phase,tier,amp:okClamp(options.strength??1,0,1),elapsed:o.elapsed,
  armor:['#d9a576','#81c9dc','#b5a2d9'][game.themeIndex%3]||'#d9a576',
  end:o.detonating?okClamp((o.elapsed-(o.duration-.5))/.5,0,1):0};
};
const okProjected=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.s)&&p.s>0;

export function drawOverkillCore(ctx,project,game,options={}){
 const o=game.overkill;if(!o?.active||!game.boss)return;
 const {phase,tier,amp,elapsed,armor,end}=okStyle(game,options),p=project(game.boss.x,game.boss.z);
 if(!okProjected(p)||end>=.4)return;
 const reduced=!!options.reduced,low=!!options.low;
 ctx.save();ctx.translate(p.x,p.y-78*p.s);ctx.scale(p.s,p.s);ctx.globalCompositeOperation='source-over';
 const gold='#ffe1ae',rim='#b9d8d6',dark='#0c202b';
 if(phase===0){
  // One outward peel at entry; panels then stay still and recede into the dark.
  const peel=reduced?1:okClamp(elapsed/.65,0,1),ease=1-(1-peel)**3;
  const pieces=low?2:4;
  ctx.globalAlpha=(.46-.25*peel)*(.65+.35*amp);
  for(let i=0;i<pieces;i++){
   const side=i%2?1:-1,top=i<2?-1:1,x=side*(25+ease*37),y=top*(15+ease*22);
   ctx.save();ctx.translate(x,y);
   if(!reduced)ctx.rotate(side*top*.15*ease);
   okPolygon(ctx,[[-14,-19],[13,-15],[19,10],[4,19],[-17,11]],'#283b48',armor,1.3);ctx.restore();
  }
  ctx.globalAlpha=1;
  // Squared, split housing: clearly mechanical, visibly holding the small core.
  okPolygon(ctx,[[-31,-32],[-5,-36],[-5,-16],[-17,-9],[-17,19],[-31,29]],dark,rim,2);
  okPolygon(ctx,[[31,-32],[5,-36],[5,-16],[17,-9],[17,19],[31,29]],dark,rim,2);
  okPolygon(ctx,[[0,-24],[15,0],[0,24],[-15,0]],'#31444a',gold,1.7);
  ctx.globalAlpha=(game.boss.flash>0?.95:.68)*(.65+.35*amp);
  okPolygon(ctx,[[0,-13],[7,0],[0,13],[-7,0]],gold);
 }else if(phase===1){
  // Bare hexagonal reactor, one interrupted perimeter. No orbiting faux lightning.
  const r=29+tier*.6;
  ctx.globalAlpha=.42*amp;ctx.strokeStyle=rim;ctx.lineWidth=1.7;
  ctx.beginPath();ctx.arc(0,0,r+14,-.26,Math.PI*1.63);ctx.stroke();
  ctx.globalAlpha=1;
  okPolygon(ctx,[[0,-r],[r*.86,-r*.5],[r*.86,r*.5],[0,r],[-r*.86,r*.5],[-r*.86,-r*.5]],dark,gold,2.5);
  // Large dark-backed facets keep a single focal silhouette above passing trails.
  ctx.globalAlpha=(.62+.04*tier)*(.65+.35*amp);
  okPolygon(ctx,[[0,-r*.74],[r*.58,-r*.32],[0,r*.55],[-r*.58,-r*.32]],'#a8d5cc');
  okPolygon(ctx,[[0,r*.74],[r*.58,r*.32],[0,-r*.3],[-r*.58,r*.32]],'#d4ac7c');
  ctx.globalAlpha=(game.boss.flash>0?.98:.76)*(.65+.35*amp);
  okPolygon(ctx,[[0,-15],[9,0],[0,15],[-9,0]],'#fff0cf');
 }else{
  // Inward pressure makes a narrow, tall lens rather than adding more rings.
  const pressure=reduced?.65:okClamp((elapsed-6)/2.5,0,1);
  const collapse=end?(reduced?.35:Math.max(.08,1-end/.4)):1;
  ctx.scale(collapse,collapse);
  const w=(30-pressure*10)+tier*.5,h=34+pressure*15;
  ctx.globalAlpha=1;
  okPolygon(ctx,[[0,-h],[w,-h*.3],[w,h*.3],[0,h],[-w,h*.3],[-w,-h*.3]],dark,gold,2.5);
  ctx.globalAlpha=(.64+.04*tier)*(.65+.35*amp);
  okPolygon(ctx,[[0,-h*.82],[w*.57,0],[0,h*.82],[-w*.57,0]],'#e6bd85');
  ctx.globalAlpha=(game.boss.flash>0?1:.82)*(.65+.35*amp);
  okPolygon(ctx,[[0,-h*.5],[5,0],[0,h*.5],[-5,0]],'#fff3d8');
  const gap=low?44-pressure*9:65-pressure*29;
  ctx.strokeStyle=rim;ctx.lineWidth=1.6;ctx.globalAlpha=.46*amp;
  // Brackets close once across this phase, leaving the interior clear for hits.
  for(let side=-1;side<=1;side+=2){ctx.beginPath();ctx.moveTo(side*(gap+8),-23);ctx.lineTo(side*gap,-13);ctx.lineTo(side*gap,13);ctx.lineTo(side*(gap+8),23);ctx.stroke();}
 }
 ctx.restore();
}

export function drawOverkillScene(ctx,project,game,options={},front=false){
 const o=game.overkill;if(!o?.active||!game.boss)return;
 const {tier,amp,end}=okStyle(game,options),p=project(game.boss.x,game.boss.z);
 if(!okProjected(p))return;
 ctx.save();ctx.globalCompositeOperation='source-over';
 if(!front){
  // A stationary dark footprint grounds the reactor without competing with mobs.
  ctx.globalAlpha=.22;ctx.fillStyle='#06111a';ctx.beginPath();ctx.ellipse(p.x,p.y+5*p.s,76*p.s,22*p.s,0,0,Math.PI*2);ctx.fill();
  ctx.restore();return;
 }
 if(!o.detonating||end<.4){ctx.restore();return;}
 const t=(end-.4)/.6,cx=p.x,cy=p.y-78*p.s,reduced=!!options.reduced;
 const r=(reduced?135:25+Math.sqrt(t)*(190+tier*10))*p.s;
 // One outgoing shock front, once. Small debris supplies scale without a ring stack.
 ctx.strokeStyle='#ffe5b6';ctx.lineWidth=(3.5+tier*.3)*p.s;ctx.globalAlpha=(1-t)*.85*amp;
 ctx.beginPath();ctx.ellipse(cx,cy,r,r*.62,0,0,Math.PI*2);ctx.stroke();
 const pieces=options.low?2:4;
 ctx.fillStyle='#cba888';ctx.globalAlpha=(1-t)*.60*amp;
 for(let i=0;i<pieces;i++){
  const a=.45+i*Math.PI*2/pieces,rr=reduced?83*p.s:r*.8,x=cx+Math.cos(a)*rr,y=cy+Math.sin(a)*rr*.62;
  ctx.save();ctx.translate(x,y);if(!reduced)ctx.rotate(a+t*.35);
  ctx.fillRect(-5*p.s,-2*p.s,10*p.s,4*p.s);ctx.restore();
 }
 ctx.restore();
}
