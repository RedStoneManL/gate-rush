import {spawnSync} from 'node:child_process';
for(const name of ['gate-curve.test.mjs','triggers.test.mjs','health-scale.test.mjs','v8.test.mjs','campaign.test.mjs','economy.test.mjs','action.test.mjs','horde.test.mjs','vfx.test.mjs','overkill.test.mjs','firepower-view.test.mjs','overkill-view.test.mjs','feedback-data.test.mjs','impact-view.test.mjs','impact-audio.test.mjs','app-smoke.mjs']){
 const r=spawnSync(process.execPath,['tests/'+name],{encoding:'utf8'});
 if(r.status!==0){process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');process.exit(r.status||1);}
 console.log('PASS '+name);
 if(name==='triggers.test.mjs')console.log(r.stdout.trim());
}
