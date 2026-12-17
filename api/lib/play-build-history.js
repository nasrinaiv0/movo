'use strict';
const {validateRequestedVersion}=require('./play-version');
// The last successful legacy release did not include its code in the run name.
// Job 141598347608 verified code 31. This is a build bound, NOT a Play baseline.
const legacy={run:163,id:46342869115,version:31};

async function buildFloor(get){
  let highest=legacy.version;
  const seen=new Set();
  const path='workflows/google-play-release.yml/runs?branch=main&event=workflow_dispatch&status=success&per_page=100';
  for(let page=1; ;page++){
    const {total_count:count,workflow_runs:runs}=await get(path+'&page='+page);
    if(!Number.isSafeInteger(count)||!Array.isArray(runs)||runs.length===0)throw Error('history');
    for(const run of runs){
      if(!Number.isSafeInteger(run.run_number)||seen.has(run.run_number)||run.conclusion!=='success'||
         run.event!=='workflow_dispatch'||run.head_branch!=='main')throw Error('history');
      seen.add(run.run_number);
      if(run.run_number<legacy.run)continue;
      if(run.run_number===legacy.run){
        if(run.id!==legacy.id)throw Error('legacy');
        continue;
      }
      // Disposable-key downloads never consume a Play version. Still validate
      // the full title so unknown or malformed history fails closed.
      const match=/^MOVO (test )?AAB v([1-9][0-9]*)$/.exec(run.display_title);
      const version=validateRequestedVersion(match?.[2],0);
      if(version===null)throw Error('version');
      if(match[1])continue;
      highest=Math.max(highest,version);
    }
    if(seen.size===count)return highest;
    // GitHub caps filtered workflow searches at 1,000. Never accept a partial result.
    if(seen.size>count||runs.length!==100||page>=10)throw Error('incomplete');
  }
}

module.exports={buildFloor};
