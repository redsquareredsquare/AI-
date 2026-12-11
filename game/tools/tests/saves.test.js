// Save fuzzing: corrupted, partial and hostile values in every gunpo-* key (alone and all at once), and a localStorage that
// throws. Each scene loads the game, visits every 百妖錄 tab, the Boss 挑戰 / 擂台 menus and the settings, then continues (or
// starts) a journey and plays a few seconds; it must never raise a page error, show NaN / undefined / Infinity, or fail to play.
// The default matrix covers every key with the generic garbage plus each key's own malformed shapes; SAVES_FULL=1 runs the
// whole cross product (every bad value in every JSON key, ~650 scenes, about 4× longer). SAVES_CONC sets the pages run at once (default 2).
'use strict';
const H=require('./harness');
const JSONK=['gunpo-save','gunpo-rush','gunpo-stats','gunpo-arena','gunpo-relics','gunpo-ach','gunpo-lore','gunpo-keys','gunpo-pad','gunpo-daily'];
const SIMPLEK=['gunpo-diff','gunpo-mute','gunpo-shake','gunpo-shake-lv','gunpo-vol-music','gunpo-vol-sfx','gunpo-dmgnum','gunpo-padsize','gunpo-fx','gunpo-flash','gunpo-bigtext','gunpo-hold','gunpo-rumble',
  'gunpo-buzz','gunpo-speed','gunpo-hitstop','gunpo-hc','gunpo-res','gunpo-fps','gunpo-tutorial','gunpo-best-0','gunpo-best-1','gunpo-best-2','gunpo-rush-1-1','gunpo-rushnh-1-1','gunpo-rush-g-2'];
const GENERIC=['{not json','null','[]','"str"','1e400','{}','{"__proto__":{"x":1}}'];
// malformed shapes, each aimed at the key whose loader it attacks
const SHAPED={
  'gunpo-save':['{"up":{},"ch":1,"diff":1}','{"up":1,"ch":2,"diff":0}','{"up":{"hp":99,"atk":-5,"clone":"x"},"ch":3,"diff":2,"ess":"many","elapsed":"x","stats":5,"cp":"rush"}',
    '{"up":{"hp":1},"ch":2,"diff":1,"ng":1e9,"ess":1e300,"elapsed":1e300,"stats":{"hits":"x","deaths":-4},"cp":"shrine","rush":true,"ring":{"wave":3},"dojo":true}',
    '{"up":{"hp":1},"ch":4,"diff":1}','{"up":{"hp":1},"ch":"2","diff":"1"}','{"up":{"hp":1},"ch":1,"diff":1,"ng":-3,"cp":"nowhere","tut":1}',
    '{"up":[1,2],"ch":1.5,"diff":1}','{"up":{"hp":2},"ch":3,"diff":2,"ng":2,"ess":40,"elapsed":800,"stats":{"hits":3,"perfect":1,"deaths":0,"counters":0},"cp":"start"}'],
  'gunpo-rush':['{"v":1,"r":{"1-1-0":{"t":"5","g":9,"nh":"1","h":-3,"w":1e99,"a":-1}},"ng":"1"}','{"v":99,"r":5}','{"v":1}'],
  'gunpo-stats':['{"v":1,"time":{"story":-1,"rush":"x"},"runs":5,"kills":[1,2],"deaths":1e400}','{"v":1}'],
  'gunpo-arena':['{"v":1,"r":{"0":{"w":1e12,"t":-5,"s":"x"},"1":null,"2":[]}}','{"v":99,"r":5}'],
  'gunpo-relics':['{"got":"abc","eq":{}}','{"got":["fan","fan",7],"eq":["fan","x","fan"]}'],
  'gunpo-ach':['{"u":5,"c":"x","s":null}','{"u":[1,null,{}],"c":1e30,"s":-5}','{"u":[1,null,"daily"],"c":-5,"s":255}'],
  'gunpo-lore':['[1,2,3]','["wolf","wolf",null,7,"nope"]'],
  'gunpo-keys':['{"jump":5,"attack":["KeyJ","KeyJ","KeyJ"]}','{"jump":["Escape"]}'],
  'gunpo-pad':['{"jump":12,"dodge":9}','{"jump":"x","attack":-1}'],
  'gunpo-daily':['{"v":1,"d":5}','{"v":1,"d":{"2026-12-09":5,"2026-12-08":{"t":"9","g":7,"w":-1,"a":1e9,"m":[1,null,"fog","fog","ng"]}}}','{"v":1,"d":{"bad":{"t":5},"2026-01-01":{"t":"x","w":-1,"a":2,"m":["zzz"]}}}']};
const PER_KEY=['{not json','[]','"str"','1e400'];
const SIMPLE=['{not json','-1','1e400','NaN',' ','\u0000\u0001','"str"','[1,2,3]','9e307','{}'];
const FULL=process.env.SAVES_FULL==='1';

function scenes(){
  const jobs=[],ALLBAD=[...new Set([...GENERIC,...Object.values(SHAPED).flat()])];
  // default: each JSON key alone gets four kinds of garbage plus its own malformed shapes; the simple keys get every generic
  // value through the "every key at once" scenes (alone only in the full matrix)
  for(const k of JSONK)for(const v of (FULL?ALLBAD:[...PER_KEY,...(SHAPED[k]||[])]))jobs.push([{[k]:v},null,k+' = '+JSON.stringify(v).slice(0,70)]);
  if(FULL)for(const k of SIMPLEK)for(const v of SIMPLE)jobs.push([{[k]:v},null,k+' = '+JSON.stringify(v)]);
  for(const v of (FULL?ALLBAD.slice(0,16):GENERIC)){const o={};for(const k of [...JSONK,...SIMPLEK])o[k]=v;jobs.push([o,null,'every key = '+JSON.stringify(v)]);}
  jobs.push([{},'methods','localStorage methods throw']);
  jobs.push([{},'getter','localStorage getter throws']);
  return jobs;
}

async function scene(t,b,ls,throwLS){
  const ctx=await b.newContext(H.DESKTOP);
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));
  await ctx.addInitScript(([o,thr])=>{
    if(thr){const boom=()=>{throw new DOMException('denied','SecurityError');};
      if(thr==='getter')Object.defineProperty(window,'localStorage',{get:boom,configurable:true});
      else{Storage.prototype.getItem=boom;Storage.prototype.setItem=boom;Storage.prototype.removeItem=boom;}return;}
    try{if(!sessionStorage.getItem('_i')){sessionStorage.setItem('_i','1');localStorage.clear();for(const k in o)localStorage.setItem(k,o[k]);}}catch(e){}},[ls,throwLS]);
  const page=await ctx.newPage();const errs=[];
  page.on('pageerror',e=>errs.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
  try{
    await page.goto(t.URL);
    await page.waitForFunction(()=>window.__game&&window.__game.mode==='title',null,{timeout:10000});
    await page.evaluate(()=>{window.__game.halt();window.__game.trialDate='2026-12-09';});
    const r=await page.evaluate(()=>{const g=window.__game,st=[];
      const fr=n=>{for(let i=0;i<n;i++)g.step(1/60);g.render();};   // draw once per menu step: every screen is still painted with the corrupt data
      const tap=k=>{g.press(k);g.release(k);fr(2);};
      fr(10);st.push('menu:'+g.mainLabels.length);
      const go=lbl=>{const i=g.mainLabels.findIndex(s=>s.startsWith(lbl));if(i<0)return false;for(let n=0;n<20&&g.titleSel!==i;n++)tap('down');tap('start');return true;};
      if(go('百妖錄')){for(let t=0;t<6;t++){tap('right');fr(3);}tap('dodge');}
      if(go('Boss')){for(let t=0;t<6;t++){tap('right');}tap('heavy');fr(3);tap('dodge');}
      if(go('百妖擂台')){fr(3);tap('dodge');}
      if(go('設定')){for(let k=0;k<3;k++){for(let t=0;t<20;t++)tap('down');tap('spell');}tap('dodge');}   // every tab
      if(!go('繼續旅程')){go('開始旅程')||go('新的旅程');tap('start');for(let i=0;i<40&&g.mode==='story';i++)tap('start');}
      fr(30);st.push('mode:'+g.mode);
      if(g.mode==='play'){for(let i=0;i<240;i++){if(i%20===0)g.press('attack');if(i%20===3)g.release('attack');if(i<120)g.press('right');g.step(1/60);if(i%8===0)g.render();}g.release('right');
        tap('pause');fr(5);tap('pause');fr(5);
        st.push('hp:'+Math.round(g.P.hp)+'/'+g.P.maxHp,'ess:'+g.run.ess,'ng:'+g.run.ng,'ch:'+g.run.ch,'diff:'+g.run.diff,'el:'+(typeof g.run.elapsed)+':'+Math.round(g.run.elapsed));}
      return st.join(' ');});
    return {r,errs};
  }catch(e){return {r:'FAILED '+e.message.split('\n')[0],errs};}
  finally{await ctx.close();}
}

H.test(async t=>{
  const b=await t.launch();const jobs=scenes();const CONC=+(process.env.SAVES_CONC||2);
  t.log('  '+jobs.length+' scenes'+(FULL?' (full matrix)':'')+', '+CONC+' at a time');
  let idx=0;const bad=[],ok=[];
  await Promise.all(Array.from({length:CONC},async()=>{while(idx<jobs.length){const j=jobs[idx++];const res=await scene(t,b,j[0],j[1]);
    const wrong=res.errs.length||/FAILED|NaN|undefined|Infinity/.test(res.r)||!/mode:play/.test(res.r);
    (wrong?bad:ok).push((wrong?'BAD  ':'ok   ')+j[2]+' -> '+res.r+(res.errs.length?' '+JSON.stringify(res.errs.slice(0,3)):''));}}));
  for(const l of ok.filter(l=>/gunpo-save|every key|throw/.test(l)).sort())t.log('  '+l);
  for(const l of bad.sort())t.log('  '+l);
  t.ok(bad.length===0,'all '+jobs.length+' corrupted-storage scenes load, play and stay error-free'+(bad.length?' ('+bad.length+' bad)':''));
  t.ok(ok.some(l=>/methods throw -> .*mode:play/.test(l))&&ok.some(l=>/getter throws -> .*mode:play/.test(l)),'a throwing localStorage (methods or getter) still plays');
},{timeout:900000});
