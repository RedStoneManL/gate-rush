import assert from 'node:assert/strict';
import {ImpactAudio,IMPACT_AUDIO_LIMITS} from '../dist/impact-audio.mjs';

class Param{
 constructor(kind,context){this.kind=kind;this.context=context;this.events=[];}
 record(method,value,time){assert.ok(Number.isFinite(value)&&Number.isFinite(time),'Audio scheduling must remain finite');assert.ok(value>=0);if(this.kind==='gain')assert.ok(value<=IMPACT_AUDIO_LIMITS.maxVolume);this.events.push({method,value,time});return this;}
 setValueAtTime(v,t){return this.record('set',v,t);}
 linearRampToValueAtTime(v,t){return this.record('linear',v,t);}
 exponentialRampToValueAtTime(v,t){assert.ok(v>0);return this.record('exponential',v,t);}
}
class Node{
 constructor(context,type){this.context=context;this.kind=type;this.connections=[];this.disconnected=0;context.nodes.push(this);}
 connect(node){this.connections.push(node);return node;}
 disconnect(){this.disconnected++;this.connections=[];}
}
class Source extends Node{
 constructor(context,type){super(context,type);this.frequency=new Param('frequency',context);this.onended=null;this.started=false;this.ended=false;this.stopCalls=0;context.sources.push(this);}
 start(time){assert.ok(Number.isFinite(time));this.startTime=time;this.started=true;}
 stop(time=this.context.currentTime){assert.ok(Number.isFinite(time));this.stopTime=time;this.stopCalls++;}
}
class FakeAudioContext{
 static instances=[];
 constructor(){this.currentTime=0;this.state='suspended';this.nodes=[];this.sources=[];this.buffers=[];this.sampleRate=48000;this.destination={};FakeAudioContext.instances.push(this);}
 async resume(){this.state='running';}
 createGain(){const n=new Node(this,'gain');n.gain=new Param('gain',this);return n;}
 createOscillator(){return new Source(this,'oscillator');}
 createBufferSource(){return new Source(this,'noise');}
 createBiquadFilter(){const n=new Node(this,'filter');n.frequency=new Param('frequency',this);return n;}
 createBuffer(channels,length,sampleRate){assert.equal(channels,1);assert.ok(length<=19200);const data=new Float32Array(length),b={length,sampleRate,getChannelData:()=>data};this.buffers.push(b);return b;}
 advance(seconds){this.currentTime+=seconds;for(const s of this.sources)if(s.started&&!s.ended&&s.stopTime<=this.currentTime){s.ended=true;s.onended?.();}}
}
const oldAudio=globalThis.AudioContext,oldWebkit=globalThis.webkitAudioContext;
try{
 globalThis.AudioContext=FakeAudioContext;delete globalThis.webkitAudioContext;
 const a=new ImpactAudio();assert.equal(FakeAudioContext.instances.length,0,'Audio is created only from explicit enable');assert.equal(a.handle({source:'rifle'}),false);assert.equal(await a.setEnabled(true),true);assert.equal(a.stats().enabled,true);
 const c=FakeAudioContext.instances.at(-1);assert.equal(a.handle({source:'rifle'}),true);const rifleGain=c.nodes.find(n=>n.kind==='gain').gain.events.find(e=>e.method==='linear').value;assert.ok(rifleGain<.01);
 assert.equal(a.handle({source:'rifle'}),false);c.advance(.02);assert.equal(a.handle({source:'rifle'}),false);c.advance(.05);assert.equal(a.handle({source:'rifle',critical:true,killed:true}),true);assert.equal(a.stats().sourceCounts.rifle,2);
 const criticalGains=c.nodes.filter(n=>n.kind==='gain').slice(1).map(n=>n.gain.events.find(e=>e.method==='linear').value);assert.ok(criticalGains.some(v=>v>rifleGain));
 c.advance(1);assert.equal(a.stats().active,0);assert.ok(c.nodes.every(n=>n.disconnected===1),'Natural onended releases every source and intermediate node exactly once');

 // Every source has a distinct finite plan; noise data is small, deterministic and cached.
 a.reset();const signatures={};
 for(const source of ['rifle','blade','flame','tesla','rocket','rail','drone','burn','spark','pulse','flashover','rupture','shieldcoil','ember','harvest','environment']){
  c.advance(.3);const first=c.sources.length;assert.equal(a.handle({source}),true,source);
  const nodes=c.sources.slice(first);signatures[source]=nodes.map(s=>({kind:s.kind,type:s.type,from:s.frequency.events[0]?.value,to:s.frequency.events.at(-1)?.value,delay:+(s.startTime-c.currentTime).toFixed(3)}));
 }
 assert.notDeepEqual(signatures.blade,signatures.rail);assert.notDeepEqual(signatures.flame,signatures.rocket);assert.notDeepEqual(signatures.tesla,signatures.drone);
 assert.equal(signatures.flashover[0].delay,0);assert.equal(signatures.flashover[1].delay,.14,'Flashover bass aligns with the renderer’s orange ignition');assert.ok(signatures.flashover[0].from>signatures.flashover[1].from);
 assert.equal(c.buffers.length,1);assert.ok(c.buffers[0].getChannelData(0).every(v=>Number.isFinite(v)&&Math.abs(v)<=.7));

 // Fully critical rifle kills leave room for a recognizable secondary weapon and a phase break.
 c.advance(1);a.reset();
 for(let i=0;i<10;i++){a.handle({source:'rifle',critical:true,killed:true});c.advance(.07);}
 assert.ok(a.stats().basicOnsetsInWindow<=16);assert.ok(a.stats().dropped.basicBudget>0);
 assert.equal(a.handle({source:'rocket',killed:true}),true,'Basic rifle chatter must not starve weapon identity');
 assert.equal(a.handle({source:'rail',phaseBreak:true}),true,'Reserved phase voices remain available');

 // A combined event and UI-tone flood cannot escape either budget; check scheduled times directly.
 c.advance(1);a.reset();const startIndex=c.sources.length,sources=Object.keys(signatures);
 for(let frame=0;frame<400;frame++){
  for(let i=0;i<20;i++)a.handle({source:sources[(frame+i)%sources.length],critical:true,killed:true,boss:i%5===0,phaseBreak:i===19});
  a.tone(660,.08,.025,'sine');assert.ok(a.stats().active<=12);assert.ok(a.stats().onsetsInWindow<=32);assert.ok(a.stats().basicOnsetsInWindow<=16);c.advance(.01);
 }
 const flood=a.stats();assert.ok(flood.dropped.cooldown>0);assert.ok(flood.dropped.budget>0);assert.ok(flood.dropped.polyphony>0);assert.ok(flood.peak<=12);
 const onsets=c.sources.slice(startIndex).filter(s=>s.started).map(s=>s.startTime).sort((x,y)=>x-y);
 for(let right=0,left=0;right<onsets.length;right++){while(onsets[left]<=onsets[right]-1+1e-9)left++;assert.ok(right-left+1<=32,'Every rolling second has at most32 scheduled voice onsets');}
 c.advance(1);a.reset();assert.equal(a.stats().enabled,true,'New-run reset preserves the user’s enabled setting');assert.equal(a.stats().active,0);assert.equal(a.stats().onsetsInWindow,0);
 assert.equal(a.tone(NaN,Infinity,-1),false);assert.equal(a.tone(1e20,1e20,1e20,'invalid'),true,'UI tone arguments clamp to finite safe values');
 assert.equal(await a.setEnabled(false),false);assert.equal(a.stats().active,0);assert.equal(a.stats().enabled,false);assert.ok(c.nodes.every(n=>n.disconnected===1),'Mute stops and disconnects all current nodes');assert.equal(a.handle({source:'rocket'}),false);assert.equal(a.tone(500,.1),false);
 assert.equal(await a.setEnabled(true),true);assert.equal(FakeAudioContext.instances.length,1,'Toggling reuses the existing context');assert.equal(a.handle({source:'rocket',phaseBreak:true}),true);assert.equal(a.stats().sourceCounts.phase,1);a.reset();

 // Missing or failing APIs are silent failures, not gameplay errors or unhandled promises.
 delete globalThis.AudioContext;const absent=new ImpactAudio();assert.equal(await absent.setEnabled(true),false);assert.doesNotThrow(()=>absent.handle({source:'rail'}));
 globalThis.AudioContext=class{constructor(){throw new Error('unavailable');}};assert.equal(await new ImpactAudio().setEnabled(true),false);
 globalThis.AudioContext=class extends FakeAudioContext{async resume(){throw new Error('blocked');}};const blocked=new ImpactAudio();assert.equal(await blocked.setEnabled(true),false);assert.equal(blocked.stats().active,0);
 globalThis.AudioContext=FakeAudioContext;const broken=new ImpactAudio();await broken.setEnabled(true);const brokenContext=FakeAudioContext.instances.at(-1);brokenContext.createOscillator=()=>{throw new Error('node failure');};assert.doesNotThrow(()=>broken.handle({source:'rifle'}));assert.equal(broken.stats().active,0);assert.ok(brokenContext.nodes.every(n=>n.disconnected===1));
 let resume;globalThis.AudioContext=class extends FakeAudioContext{resume(){return new Promise(resolve=>{resume=resolve;});}};const racing=new ImpactAudio(),enabling=racing.setEnabled(true);await racing.setEnabled(false);resume();assert.equal(await enabling,false);assert.equal(racing.stats().enabled,false,'Late resume must not undo a subsequent mute');
 console.log(JSON.stringify({floodEvents:8000,voiceOnsets:onsets.length,peakVoices:flood.peak,dropped:flood.dropped,noiseBuffers:c.buffers.length}));
 console.log('PASS: lazy enable, modest distinct plans, flashover timing, finite scheduling, per-source throttling, global onset and polyphony caps, cached noise, UI tones, reset/mute cleanup and unavailable APIs. Fake audio tests do not measure perceived loudness or real device latency.');
}finally{
 if(oldAudio===undefined)delete globalThis.AudioContext;else globalThis.AudioContext=oldAudio;
 if(oldWebkit===undefined)delete globalThis.webkitAudioContext;else globalThis.webkitAudioContext=oldWebkit;
}
