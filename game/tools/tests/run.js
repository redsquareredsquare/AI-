#!/usr/bin/env node
// Runs the browser tests in this folder (every *.test.js) and/or the standard balance-bot set, in parallel.
//   node game/tools/tests/run.js                 all tests, 3 at a time
//   node game/tools/tests/run.js rush trial      only tests whose name contains "rush" or "trial"
//   node game/tools/tests/run.js --jobs 2        parallel jobs (default 3)
//   node game/tools/tests/run.js --bots          the standard bot runs instead of the tests (each must end with "errors []")
//   node game/tools/tests/run.js --all           tests and bots
//   --long=20 (long session in game minutes, default 3)  --full (the whole save-fuzzing matrix)  --no-retry  --list
// A failed job is run once more after the others (alone, so CPU load cannot repeat the failure): passing then is reported
// as FLAKY (not hidden), failing twice as FAIL.
// Logs (and screenshots) go to game/tools/tests/out/. Exit code 1 when anything FAILs.
'use strict';
const path=require('path'),fs=require('fs'),{spawn}=require('child_process');
const DIR=__dirname,OUT=path.join(DIR,'out'),TOOLS=path.resolve(DIR,'..');
const BOTS=[['3','0,1,2','1'],['2','2','1','rush=1,2,3,4,g'],['2','2','1','rush=1,2,3,4,g','rushng=1'],['2','0,1,2','1','arena=1','waves=12'],
  ['2','1,2','1','ng=1'],['6','0,1,2','5','miss=0.3'],['2','1','1','trial=2026-12-08,2026-12-09,2026-12-10']];
// rough single-run seconds, so the slowest start first and the jobs finish together
const WEIGHT={audio:190,'audio-hits':200,visuals:130,'boss-moves':45,subboss:30,'perf-res':60,arena:120,map:110,'map-skip':100,saves:100,'touch-layout':65,long:60,tutorial:50,'audio-mix':45,ending:42,relics:32,secrets:45,rush:28,trial:20,newcomer:19,visibility:15,dojo:13,'touch-tour':10,qa:10,summary:8,desktop:5};

const argv=process.argv.slice(2),opt={jobs:3,filters:[],retry:true,tests:true,bots:false,env:{}};
for(let i=0;i<argv.length;i++){const a=argv[i];
  if(a==='--jobs'||a==='-j')opt.jobs=Math.max(1,parseInt(argv[++i],10)||1);
  else if(/^--jobs=/.test(a))opt.jobs=Math.max(1,parseInt(a.split('=')[1],10)||1);
  else if(a==='--bots'){opt.bots=true;opt.tests=false;}
  else if(a==='--all'){opt.bots=true;opt.tests=true;}
  else if(a==='--no-retry')opt.retry=false;
  else if(a==='--full')opt.env.SAVES_FULL='1';
  else if(/^--long(=|$)/.test(a))opt.env.LONG_MIN=a.includes('=')?a.split('=')[1]:'20';
  else if(a==='--list')opt.list=true;
  else if(a==='--help'||a==='-h'){const L=fs.readFileSync(__filename,'utf8').split('\n').slice(1);console.log(L.slice(0,L.findIndex(l=>!l.startsWith('//'))).map(l=>l.replace(/^\/\/ ?/,'')).join('\n'));process.exit(0);}
  else if(a.startsWith('-')){console.error('unknown option '+a);process.exit(2);}
  else opt.filters.push(a.toLowerCase());}

const tests=fs.readdirSync(DIR).filter(f=>f.endsWith('.test.js')).map(f=>({name:f.replace(/\.test\.js$/,''),kind:'test',file:path.join(DIR,f)}))
  .filter(t=>!opt.filters.length||opt.filters.some(s=>t.name.toLowerCase().includes(s)))
  .sort((a,b)=>(WEIGHT[b.name]||30)-(WEIGHT[a.name]||30));
const bots=BOTS.map(a=>({name:'bot '+a.join(' '),kind:'bot',args:a}));
const jobs=[...(opt.tests?tests:[]),...(opt.bots?bots:[])];
if(opt.list){for(const j of jobs)console.log(j.name);process.exit(0);}
if(!jobs.length){console.error('no test matches '+opt.filters.join(' '));process.exit(2);}
fs.mkdirSync(OUT,{recursive:true});

const safe=s=>s.replace(/[^\w.-]+/g,'_');
function once(job,attempt){
  return new Promise(res=>{
    const t0=Date.now();const log=path.join(OUT,safe(job.name)+(attempt>1?'.retry':'')+'.log');
    const env=Object.assign({},process.env,opt.env);
    const cp=job.kind==='bot'?spawn(process.execPath,[path.join(TOOLS,'bot.js'),...job.args],{cwd:TOOLS,env}):spawn(process.execPath,[job.file],{cwd:DIR,env});
    let out='';cp.stdout.on('data',d=>{out+=d;});cp.stderr.on('data',d=>{out+=d;});
    const kill=setTimeout(()=>{out+='\n[run.js] killed after 20 min\n';cp.kill('SIGKILL');},20*60000);
    cp.on('close',code=>{clearTimeout(kill);fs.writeFileSync(log,out);
      const secs=(Date.now()-t0)/1000;let pass=code===0,checks='',fails=[];
      if(job.kind==='test'){const m=out.match(/RESULT: (PASS|FAIL) \((\d+)(?: of (\d+))?/);if(m)checks=m[1]==='PASS'?m[2]+' checks':m[2]+'/'+m[3]+' failed';else pass=false;
        fails=out.split('\n').filter(l=>/^\s+FAIL /.test(l)).map(l=>l.trim());}
      else{const errLines=out.split('\n').filter(l=>/^errors /.test(l));const last=errLines[errLines.length-1];
        const clean=errLines.length&&errLines.every(l=>l.trim()==='errors []')&&!/^bot errors/m.test(out);
        if(!clean){pass=false;fails=[last?last.trim():'no "errors" line in the output'].concat(out.split('\n').filter(l=>/^bot errors/.test(l)));}
        checks=last?last.trim():'';}
      if(code!==0&&!fails.length)fails=['exit code '+code];
      res({pass,secs,checks,fails,log,out});});
  });
}

(async()=>{
  const T0=Date.now(),results=[];let next=0;
  console.log('running '+jobs.length+' job(s), '+opt.jobs+' at a time'+(Object.keys(opt.env).length?' '+JSON.stringify(opt.env):'')+'\n');
  const line=(r,job,first)=>console.log((r.status+'  ').slice(0,6)+job.name+'  '+r.secs.toFixed(0)+'s'+(r.checks?'  ('+r.checks+')':'')+(first&&r.status==='FAIL'&&opt.retry?'  → will retry':''));
  await Promise.all(Array.from({length:Math.min(opt.jobs,jobs.length)},async()=>{
    while(next<jobs.length){const job=jobs[next++];const r=await once(job,1);r.status=r.pass?'PASS':'FAIL';results.push(Object.assign(r,{job}));line(r,job,true);}}));
  // retries run afterwards, one at a time, so a test that lost a timing race to the other jobs gets a quiet machine
  const failed=opt.retry?results.filter(r=>r.status==='FAIL'):[];
  if(failed.length)console.log('\nretrying '+failed.length+' failed job(s) one at a time');
  for(const a of failed){const b=await once(a.job,2);b.status=b.pass?'FLAKY':'FAIL';b.first=a;b.job=a.job;results[results.indexOf(a)]=b;line(b,a.job);}
  const order=new Map(jobs.map((j,i)=>[j,i]));results.sort((a,b)=>order.get(a.job)-order.get(b.job));
  const w=Math.max(4,...results.map(r=>r.job.name.length));
  console.log('\n'+'test'.padEnd(w)+'  result  time   detail');
  console.log('-'.repeat(w)+'  ------  -----  '+'-'.repeat(30));
  for(const r of results)console.log(r.job.name.padEnd(w)+'  '+r.status.padEnd(6)+'  '+(r.secs.toFixed(0)+'s').padStart(5)+'  '+(r.checks||'')+(r.status==='FLAKY'?'  (first try: '+(r.first.fails[0]||'failed')+')':''));
  const n=s=>results.filter(r=>r.status===s).length;
  for(const r of results.filter(r=>r.status==='FAIL')){
    console.log('\n--- '+r.job.name+' FAILED (log: '+path.relative(process.cwd(),r.log)+')');
    for(const f of r.fails.slice(0,20))console.log('  '+f);
    if(!r.fails.length||r.fails.every(f=>/exit code|errors/.test(f)))console.log(r.out.split('\n').slice(-15).map(l=>'  | '+l).join('\n'));}
  console.log('\n'+n('PASS')+' passed, '+n('FLAKY')+' flaky, '+n('FAIL')+' failed  ·  '+((Date.now()-T0)/1000).toFixed(0)+' s total');
  process.exit(n('FAIL')?1:0);
})();
