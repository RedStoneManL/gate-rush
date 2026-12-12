// Confirmed impacts only. This presentation layer never reads or changes game state.
export const IMPACT_AUDIO_LIMITS=Object.freeze({voices:12,onsetsPerSecond:32,basicOnsetsPerSecond:16,maxVolume:.04});
const basicSources=new Set(['rifle','drone','burn']);
const cooldowns=Object.freeze({rifle:.065,blade:.075,flame:.12,tesla:.085,rocket:.13,rail:.10,drone:.085,burn:.18,spark:.075,pulse:.12,flashover:.12,rupture:.12,shieldcoil:.10,ember:.14,harvest:.18,environment:.10,phase:.18,ui:.055});
const waveforms=new Set(['sine','triangle','square','sawtooth']);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const tone=(from,to,duration,volume,type='triangle',delay=0)=>({from,to,duration,volume,type,delay});
const noise=(duration,volume,cutoff)=>({noise:true,duration,volume,cutoff,delay:0});
const soundPlans={
 rifle:()=>[tone(1550,650,.045,.0055,'square')],
 blade:()=>[tone(3000,400,.07,.009),tone(6500,1700,.025,.003,'sine')],
 flame:()=>[noise(.11,.0055,850),tone(110,65,.075,.004,'sine')],
 tesla:()=>[tone(3000,650,.035,.006,'square'),tone(2200,420,.025,.0045,'square',.023)],
 rocket:()=>[tone(110,35,.18,.018)],
 rail:()=>[tone(4200,110,.095,.008,'sawtooth'),tone(190,55,.13,.008,'sine',.012)],
 drone:()=>[tone(850,450,.05,.0075,'sine')],
 burn:()=>[noise(.065,.004,600)],
 spark:()=>[tone(2500,800,.035,.0055,'square')],
 pulse:()=>[tone(500,70,.12,.014,'sine')],
 // The electrical crack precedes the bass bloom; neither adds another simulation event.
 flashover:()=>[tone(2300,650,.04,.0085,'square'),tone(140,38,.16,.016,'triangle',.14)],
 rupture:()=>[tone(210,45,.15,.012,'sawtooth')],
 shieldcoil:()=>[tone(1400,220,.10,.010)],
 ember:()=>[noise(.08,.006,1200)],
 harvest:()=>[tone(220,45,.20,.016,'sine')],
 environment:()=>[tone(170,55,.11,.010)]
};

export class ImpactAudio {
 constructor(){
  this.context=null;this.enabled=false;this.voices=new Set();this.noiseBuffer=null;this.generation=0;
  this.reset();
 }
 async setEnabled(enabled){
  const generation=++this.generation;
  if(!enabled){this.enabled=false;this.reset();return false;}
  try{
   if(!this.context||this.context.state==='closed'){
    this.reset();
    const Audio=globalThis.AudioContext||globalThis.webkitAudioContext||globalThis.window?.AudioContext||globalThis.window?.webkitAudioContext;
    if(typeof Audio!=='function'){this.enabled=false;return false;}
    this.context=new Audio();this.noiseBuffer=null;
   }
   if(this.context.state!=='running'&&typeof this.context.resume==='function')await this.context.resume();
   if(generation!==this.generation)return this.enabled;
   this.enabled=true;return true;
  }catch{
   if(generation===this.generation){this.enabled=false;this.reset();}
   return false;
  }
 }
 reset(){
  for(const voice of [...this.voices])this._dispose(voice,true);
  this.lastSource=new Map();this.onsets=[];this.basicOnsets=[];this.accepted=0;this.started=0;this.peak=0;this.sourceCounts={};
  this.dropped={muted:0,cooldown:0,budget:0,basicBudget:0,polyphony:0,api:0};
 }
 stats(){return {enabled:this.enabled,active:this.voices.size,peak:this.peak,accepted:this.accepted,started:this.started,onsetsInWindow:this.onsets.length,basicOnsetsInWindow:this.basicOnsets.length,sourceCounts:{...this.sourceCounts},dropped:{...this.dropped}};}
 _dispose(voice,stop=false){
  if(voice.cleaned)return;voice.cleaned=true;this.voices.delete(voice);
  if(voice.source)voice.source.onended=null;
  if(stop)try{voice.source?.stop();}catch{}
  for(const node of voice.nodes)try{node.disconnect();}catch{}
 }
 _noise(){
  if(this.noiseBuffer)return this.noiseBuffer;
  if(typeof this.context.createBuffer!=='function'||typeof this.context.createBufferSource!=='function')return null;
  const rate=clamp(Number(this.context.sampleRate)||48000,8000,96000),buffer=this.context.createBuffer(1,Math.ceil(rate*.2),rate),data=buffer.getChannelData(0);
  let seed=0x7341;for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i]=(seed/4294967296*2-1)*.7;}
  this.noiseBuffer=buffer;return buffer;
 }
 _play(source,plan){
  if(!this.enabled||!this.context){this.dropped.muted++;return false;}
  const now=this.context.currentTime;if(!Number.isFinite(now)){this.dropped.api++;return false;}
  for(const voice of [...this.voices])if(now>=voice.end+.05)this._dispose(voice,true);
  this.onsets=this.onsets.filter(time=>time>now-1);
  this.basicOnsets=this.basicOnsets.filter(time=>time>now-1);
  if(now-(this.lastSource.get(source)??-Infinity)<cooldowns[source]-1e-8){this.dropped.cooldown++;return false;}
  if(basicSources.has(source)&&this.basicOnsets.length+plan.length>IMPACT_AUDIO_LIMITS.basicOnsetsPerSecond){this.dropped.basicBudget++;return false;}
  // Ordinary rifle chatter cannot occupy the whole mix; keep two voices/onsets for phase breaks.
  if(this.onsets.length+plan.length>(source==='phase'?32:30)){this.dropped.budget++;return false;}
  if(this.voices.size+plan.length>(source==='phase'?12:10)){this.dropped.polyphony++;return false;}
  // Reserve scheduled onsets together, including delayed notes, before touching browser nodes.
  this.lastSource.set(source,now);for(const spec of plan){const onset=now+clamp(spec.delay||0,0,.16);this.onsets.push(onset);if(basicSources.has(source))this.basicOnsets.push(onset);}
  const created=[];
  try{
   for(const spec of plan){
    const duration=clamp(spec.duration,.015,.55),start=now+clamp(spec.delay||0,0,.16),end=start+duration;
    const voice={source:null,nodes:[],end,cleaned:false};created.push(voice);
    const gain=this.context.createGain();voice.nodes.push(gain);
    const buffer=spec.noise?this._noise():null;
    const oscillator=buffer?this.context.createBufferSource():this.context.createOscillator();voice.source=oscillator;voice.nodes.push(oscillator);
    if(buffer){oscillator.buffer=buffer;oscillator.loop=false;}
    else{
     oscillator.type=waveforms.has(spec.type)?spec.type:'triangle';
     oscillator.frequency.setValueAtTime(clamp(spec.from||1100,30,14000),start);
     oscillator.frequency.exponentialRampToValueAtTime(clamp(spec.to||140,30,14000),end);
    }
    if(buffer&&typeof this.context.createBiquadFilter==='function'){
     const filter=this.context.createBiquadFilter();voice.nodes.push(filter);filter.type='lowpass';filter.frequency.setValueAtTime(clamp(spec.cutoff||900,100,8000),start);oscillator.connect(filter);filter.connect(gain);
    }else oscillator.connect(gain);
    const volume=clamp(spec.volume,0,IMPACT_AUDIO_LIMITS.maxVolume);
    gain.gain.setValueAtTime(.0001,start);gain.gain.linearRampToValueAtTime(Math.max(.0001,volume),start+Math.min(.003,duration*.15));gain.gain.exponentialRampToValueAtTime(.0001,end);
    gain.connect(this.context.destination);oscillator.onended=()=>this._dispose(voice);this.voices.add(voice);oscillator.start(start);this.started++;oscillator.stop(end+.005);
   }
   this.accepted++;this.sourceCounts[source]=(this.sourceCounts[source]||0)+1;
   this.peak=Math.max(this.peak,this.voices.size);return true;
  }catch{
   for(const voice of created)this._dispose(voice,true);
   this.dropped.api++;return false;
  }
 }
 handle(event){
  if(!this.enabled||!this.context){this.dropped.muted++;return false;}
  if(!event||typeof event!=='object')return false;
  const source=Object.hasOwn(soundPlans,event.source)?event.source:'environment';
  let plan=soundPlans[source](),key=source;
  if(source==='rifle'){const power=clamp(Number(event.power)||1,1,1.75);plan=plan.map(p=>({...p,to:p.to/power,duration:p.duration*(.8+.2*power),volume:p.volume*power}));}
  if(event.parentCritical&&['spark','pulse'].includes(source))plan=plan.map(p=>({...p,from:p.from*1.12}));
  if(event.phaseBreak){key='phase';plan=[tone(750,140,.12,.017),tone(130,38,.24,.022,'sine',.028)];}
  else{
   if(event.critical){
    plan=plan.map(p=>({...p,from:p.from?p.from*1.18:p.from,volume:p.volume*1.12}));
    if(plan.length<3)plan.push(tone(3800,1600,.035,.0045,'sine'));
   }
   if(event.killed&&plan.length<3)plan.push(tone(event.boss?95:180,event.boss?32:60,event.boss?.25:.085,event.boss?.023:.010,'triangle',.01));
  }
  return this._play(key,plan);
 }
 tone(freq,duration,vol=.025,type='sine'){
  if(![freq,duration,vol].every(Number.isFinite))return false;
  return this._play('ui',[tone(clamp(freq,30,14000),clamp(freq*.65,30,14000),clamp(duration,.015,.55),clamp(vol,0,IMPACT_AUDIO_LIMITS.maxVolume),waveforms.has(type)?type:'sine')]);
 }
}
