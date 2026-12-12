// Presentation only. Neither this queue nor causal metadata is part of Game state:
// victory snapshots, damage budgets and combat/offer RNG never read or copy it.
export const FEEDBACK_LIMIT=40;
const games=new WeakMap(),events=new WeakMap();
const weapons=new Set(['rifle','blade','flame','tesla','rocket','rail','drone']);
const procs=new Set(['spark','pulse','flashover','rupture','shieldcoil','ember','harvest']);
const sources=new Set([...weapons,...procs,'burn','environment']);
const state=game=>{
 let s=games.get(game);
 if(!s){s={queue:[],context:null,accepted:0,merged:0,dropped:0,replaced:0};games.set(game,s);}
 return s;
};
export function resetFeedback(game){games.delete(game);}
export function drainFeedback(game){const s=state(game),queue=s.queue;s.queue=[];return queue;}
export function feedbackStats(game){const s=state(game);return {pending:s.queue.length,limit:FEEDBACK_LIMIT,accepted:s.accepted,merged:s.merged,dropped:s.dropped,replaced:s.replaced};}
export function withFeedback(game,meta,fn){
 const s=state(game),before=s.context;
 s.context={...before,...meta};
 if(meta.source&&meta.source!==before?.source&&meta.parent===undefined){s.context.parent=before?.source||null;s.context.parentCritical=!!before?.critical;}
 try{return fn();}finally{s.context=before;}
}
// Deferred triggers retain the actual attack that emitted them; a later weapon
// cannot recolor a queued discharge or imply a combo that never happened.
export function tagFeedbackEvent(game,event,meta={}){
 const context=state(game).context;
 events.set(event,{...context,...(event.type==='heat'?{source:'burn',critical:false}:{}),...meta,trigger:meta.trigger??event.type??context?.trigger??null});
 return event;
}
export function withTriggerFeedback(game,event,fn){return withFeedback(game,events.get(event)||{trigger:event.type||null},fn);}
function damageSource(context,origin){
 if(origin==='direct'||origin==='secondary')return 'rifle';
 if(origin==='weapon')return weapons.has(context?.source)?context.source:'rifle';
 if(origin==='environment')return ['ember','harvest'].includes(context?.source)?context.source:'environment';
 return sources.has(origin)?origin:'environment';
}
// Apply this scope before damage, so kill/break triggers inherit the true source.
// Burn/environment do not inherit the critical roll of an earlier direct hit.
export function withDamageFeedback(game,origin,fn){
 const context=state(game).context,source=damageSource(context,origin);
 return withFeedback(game,{source,critical:source===context?.source?!!context.critical:false},fn);
}
const priority=e=>e.phaseBreak?5:e.killed?4:procs.has(e.source)?3:e.critical?2:e.source==='burn'?0:1;
export function recordImpact(game,target,damage,origin='direct',details={}){
 // Actual HP/gate/core damage is supplied by the caller after mitigation. A
 // selected target, blocked projectile or zero-damage tick is not a confirmed hit.
 if(!target||!(damage?.m>0))return;
 const s=state(game),context=s.context,source=damageSource(context,origin);
 const record={kind:'impact',source,critical:source===context?.source&&!!context.critical,
  parent:context?.parent||null,parentCritical:!!context?.parentCritical,trigger:context?.trigger||null,
  x:target.x,z:target.z,fromX:context?.fromX??game.x??0,fromZ:context?.fromZ??140,fromLift:context?.fromLift??27,
  target,targetType:target.type,killed:!!target.dead,burning:!!(target.burnTime>0),boss:target.type==='boss',phaseBreak:false,...details};
 const existing=s.queue.find(e=>e.target===target&&e.source===source&&e.critical===record.critical&&e.parent===record.parent&&e.trigger===record.trigger);
 if(existing){
  existing.killed||=record.killed;existing.burning||=record.burning;existing.phaseBreak||=record.phaseBreak;
  existing.x=record.x;existing.z=record.z;existing.hits=(existing.hits||1)+1;s.merged++;return;
 }
 if(s.queue.length<FEEDBACK_LIMIT){s.queue.push(record);s.accepted++;return;}
 // Limit visual work only. Prefer phase breaks/kills/procs; no damage, trigger,
 // entity or existing game.events entry is dropped by this sampling decision.
 let lowest=0;for(let i=1;i<s.queue.length;i++)if(priority(s.queue[i])<priority(s.queue[lowest]))lowest=i;
 if(priority(record)>priority(s.queue[lowest])){s.queue[lowest]=record;s.replaced++;}else s.dropped++;
}
