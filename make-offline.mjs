import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {Script} from 'node:vm';
function standalone(file){
 const raw=readFileSync(file,'utf8');
 const names=[...raw.matchAll(/^export (?:const|function|class) (\w+)/gm)].map(m=>m[1]);
 return 'const {'+names.join(',')+'}=(()=>{\n'+raw.replace(/^export /gm,'')+'\nreturn {'+names.join(',')+'};\n})();\n';
}
const firepower=standalone('dist/firepower-view.mjs');
const feedback=standalone('dist/feedback-data.mjs'),impactView=standalone('dist/impact-view.mjs'),impactAudio=standalone('dist/impact-audio.mjs');
const css=readFileSync('dist/style.css','utf8');
const engine=readFileSync('dist/engine.mjs','utf8').replace(/^import [^\n]*\n/gm,'').replace(/^export /gm,'').replace(/\bPERKS\b/g,'BASE_PERKS');
const campaign=readFileSync('dist/campaign.mjs','utf8').replace(/^import [^\n]*\n/gm,'').replace(/^export \{.*\};?\r?\n/gm,'').replace(/^export /gm,'');
const action=readFileSync('dist/action.mjs','utf8').replace(/^import [^\n]*\n/gm,'').replace(/^export \{.*\};?\r?\n/gm,'').replace(/^export /gm,'').replace('class Campaign extends Expedition','class ActionCampaign extends Campaign').replace('const clamp=','const actionClamp=').replace(/\bclamp\(/g,'actionClamp(').replace('const ENEMY_INFO=','const ACTION_ENEMY_INFO=').replace('...OLD_ENEMY_INFO','...ENEMY_INFO').replace(/\bPERKS\b/g,'HORDE_CATALOG').replace('...EXPEDITION_PERKS','...PERKS');
const encore=readFileSync('dist/overkill.mjs','utf8').replace(/^import [^\n]*\n/gm,'').replace(/^export \{[^\n]*\n/gm,'').replace(/^export /gm,'').replace('class Campaign extends ActionCampaign','class OverkillCampaign extends ActionCampaign');
const encoreView=readFileSync('dist/overkill-view.mjs','utf8').replace(/^export /gm,'');
const vfx=readFileSync('dist/vfx.mjs','utf8').replace(/^export /gm,'');
const app=readFileSync('dist/app.mjs','utf8').replace(/^import [^\n]*\n/gm,'').replace('new Campaign()','new OverkillCampaign()').replace(/\bENEMY_INFO\b/g,'ACTION_ENEMY_INFO').replace(/\bPERKS\b/g,'HORDE_CATALOG');
let html=readFileSync('dist/index.html','utf8')
 .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
 .replace('<link rel="stylesheet" href="v2.css">',()=>'<style>'+readFileSync('dist/v2.css','utf8')+'</style>')
 .replace('<link rel="stylesheet" href="dps.css">',()=>'<style>'+readFileSync('dist/dps.css','utf8')+'</style>')
 .replace('<script type="module" src="app.mjs"></script>',()=>'<script>\n(()=>{\n'+firepower+'\n'+feedback+'\n'+impactView+'\n'+impactAudio+'\n'+engine+'\n'+campaign+'\n'+action+'\n'+encore+'\n'+encoreView+'\n'+vfx+'\n'+app+'\n})();\n</script>')
 .replace('class="brand" href="./"','class="brand" href="#"');
new Script(html.split('<script>')[1].split('</script>')[0]);
for(const name of ['style.css','v2.css','dps.css'])if(html.includes('href="'+name+'"'))throw new Error('Unbundled stylesheet: '+name);
mkdirSync('offline',{recursive:true});writeFileSync('offline/GateRush.html',html);
console.log('Offline game created: '+Buffer.byteLength(html)+' bytes');
