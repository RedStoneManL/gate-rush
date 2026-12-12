// Presentation only: army size changes the apparent weight of a batched volley,
// never its real targets, damage, proc count, simulation cadence or random streams.
const firepowerClamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const firepowerBaseLog=Math.log10(24);
const firepowerLogTroops=troops=>{
 if(typeof troops==='number')return Number.isFinite(troops)&&troops>0?Math.log10(troops):firepowerBaseLog;
 // Huge stays in mantissa/exponent form. Never materialize m * 10 ** e.
 const m=troops?.m,e=troops?.e;
 return Number.isFinite(m)&&m>0&&Number.isFinite(e)?Math.log10(m)+e:firepowerBaseLog;
};
export function firepowerProfile(troops,{low=false,weapon=1,speed=1}={}){
 const level=firepowerClamp(firepowerLogTroops(troops)-firepowerBaseLog,0,3);
 const lanes=Math.min(low?4:7,1+Math.floor(level*2+.4));
 const powerLevel=Number.isFinite(weapon)?Math.max(0,weapon-1):0;
 const speedLevel=Number.isFinite(speed)?Math.max(0,speed-1):0;
 const weight=level/3;
 return {
  lanes,
  width:1.8+.7*weight+.6*firepowerClamp(powerLevel/24,0,1),
  // Preferred total pixel span; the caller anchors/clamps it to the real squad's
  // front row. Every lane converges on an already selected target.
  muzzleWidth:(lanes-1)*14,
  alpha:.72+(low?.16:.22)*weight,
  // Decorative pulse frequency inside aggregated shot packets, not shots/second.
  // Compress speed upgrades smoothly without exponentiating unbounded levels.
  cadence:8+12*(1-Math.exp(-firepowerClamp(speedLevel*Math.log1p(.08),0,12))),
  level
 };
}
