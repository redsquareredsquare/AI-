// 今日試煉 (daily trial): deterministic picks per date, the Boss 挑戰 menu entry (keyboard, gamepad stub, touch), each 詞條's
// effect, records in gunpo-daily (never in gunpo-rush), 計時 time-up, slowed wins, days / streak and 日日精進, corrupt entries,
// the 二周目 / 心猿 pools after the journey, plus the QA7 regressions: a played date keeps its first pick, the recorded time never
// exceeds the limit, time-up stops the charge sound, the countdown only draws while fighting, the stats row hides a zero streak,
// a story save never carries trial flags. The real date is never used: every check forces __game.trialDate.
'use strict';
const H=require('./harness');
const RUSH0=JSON.stringify({v:1,ng:0,r:{'1-1-0':{t:30.5,g:2,nh:0,h:3,w:1,a:2}}});
// in-page helpers
const INPAGE=`
window.__t={
 tap(k){__game.press(k);__game.release(k);},
 run(s){for(let i=0;i<s;i++)__game.step(1/60);},
 toRush(){const g=__game;for(let i=0;i<10&&g.titleSub!=='rush';i++){if(g.titleSub!=='main')this.tap('dodge');this.tap('down');this.tap('start');}return g.titleSub;},
 // win the current fight: wait out the intro, then keep the player beside the boss, invulnerable, with the boss at 1 hp, and swing
 win(){const g=__game;let n=0;
  while(g.mode==='play'&&n++<60*40){const b=g.boss,P=g.P;
   if(b&&!b.dead&&b.state!=='dying'&&n>60*4){if(b.hp>1)b.hp=1;P.inv=5;P.hp=P.maxHp;P.x=b.x-70;P.face=1;if(n%8===0)this.tap('attack');}
   g.step(1/60);}
  let k=0;while(g.mode==='win'&&k++<200)g.step(1/60);
  return g.mode;}
};`;

H.test(async t=>{
 const page=async(ctx,tag)=>{const pg=await t.page(ctx,{tag});await t.boot(pg,{'gunpo-rush':RUSH0,'gunpo-tutorial':'done'},{halt:true});await pg.addScriptTag({content:INPAGE});return pg;};
 const shot=async(pg,name)=>{await pg.evaluate(()=>__game.render());await t.shot(pg,name);};
 // ------------------------------------------------ desktop
 t.section('desktop: keyboard + gamepad');
 {const pg=await page(H.DESKTOP,'desktop');
  // the title layout is untouched (7 rows only with a save; without one 6 rows)
  const labels=await pg.evaluate(()=>__game.mainLabels);t.ok(labels.length===6&&!labels.some(l=>l.includes('試煉')),'title menu rows unchanged: '+labels.length);
  // determinism: same date → same trial; find dates with the 詞條 we want to test
  const det=await pg.evaluate(()=>{const g=__game;const a=JSON.stringify(g.trialDef('2026-12-08')),b2=JSON.stringify(g.trialDef('2026-12-08'));
   const find=f=>{for(let i=0;i<400;i++){const d=new Date(2026,0,1+i),s=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),T=g.trialDef(s);if(f(T))return s;}return null;};
   const all={};for(let i=0;i<400;i++){const d=new Date(2026,0,1+i),s=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),T=g.trialDef(s);T.mods.forEach(m=>all[m]=(all[m]||0)+1);all['b'+T.boss]=(all['b'+T.boss]||0)+1;if(T.mods.length!==2||T.mods[0]===T.mods[1])all.bad=1;}
   return{same:a===b2,a,all,
    d1:find(T=>T.mods.includes('nogourd')&&T.mods.includes('glass')&&T.boss!==4)||find(T=>T.mods.includes('glass')&&T.boss!==4),
    d2:find(T=>T.mods.includes('nospell')&&T.mods.includes('soul'))||find(T=>T.mods.includes('nospell')),
    d3:find(T=>T.mods.includes('timer')&&T.mods.includes('fog'))||find(T=>T.mods.includes('timer')),
    d4:find(T=>T.mods.includes('haste')&&T.boss!==2),d5:find(T=>T.mods.includes('ng')),d6:find(T=>T.mods.includes('nogourd'))};});
  t.ok(det.same,'trialDef deterministic '+det.a);t.ok(!det.all.bad&&!det.all.b4,'two distinct 詞條 per day, no 心猿 while sealed '+JSON.stringify(det.all));
  t.log('  dates',det.d1,det.d2,det.d3,det.d4,det.d5,det.d6);

  // menu by keyboard: open Boss 挑戰, right ×5 → 今日試煉
  await pg.evaluate(d=>{__game.trialDate=d;},det.d1);
  await pg.evaluate(()=>__t.toRush());
  for(let i=0;i<5;i++)await pg.keyboard.press('ArrowRight');
  t.ok(await pg.evaluate(()=>__game.rushSel)===5,'right ×5 selects 今日試煉');
  await pg.keyboard.press('ArrowLeft');t.ok(await pg.evaluate(()=>__game.rushSel)===4,'left from 今日試煉 → 三王連戰');
  await pg.keyboard.press('ArrowRight');
  // first card + left still reaches 三王連戰 (the balance bot relies on it)
  t.ok(await pg.evaluate(()=>{const s0=__game.rushSel;for(let i=0;i<6&&__game.rushSel!==0;i++)__t.tap('right');__t.tap('left');const r=__game.rushSel;for(let i=0;i<6&&__game.rushSel!==5;i++)__t.tap('right');return r;})===4,'left from first card → 三王連戰');
  await shot(pg,'menu_trial');
  await pg.keyboard.press('KeyK');   // heavy: the 周目 switch refuses
  t.ok(await pg.evaluate(()=>__game.rushRec.ng)===0,'周目 switch refused on 今日試煉');
  await pg.keyboard.press('Enter');
  let st=await pg.evaluate(()=>{const g=__game,r=g.run;return r&&{mode:g.mode,trial:r.trial,diff:r.diff,ch:r.ch,rush:r.rush,rushNg:r.rushNg,gourd:g.P.gourd,maxGourd:g.P.maxGourd,dmg:g.ST.dmg,soul:g.ST.soul,atk:r.up.atk};});
  t.ok(st&&st.mode==='play'&&st.trial&&st.trial.date===det.d1&&st.diff===1&&st.rush,'Enter starts the trial on 修行: '+JSON.stringify(st&&st.trial));
  if(st.trial.nogourd)t.ok(st.gourd===0,'無葫蘆: gourd 0 (max '+st.maxGourd+')');
  if(st.trial.dmgOut)t.ok(Math.abs(st.dmg-(1+.12*st.atk)*1.3)<1e-9,'玻璃身: ST.dmg ×1.3 = '+st.dmg);
  // 玻璃身 damage taken: the boss hits the player once
  if(st.trial.dmgIn){const r=await pg.evaluate(()=>{const g=__game;__t.run(60*4);const P=g.P,h0=P.hp;let n=0;while(P.hp===h0&&n++<60*30&&g.mode==='play'){P.inv=0;if(P.state==='dodge')P.state='idle';P.x=g.boss.x-60;__t.run(1);}return{d:h0-P.hp,taken:g.run.stats.taken};});
   t.ok(r.d>0,'玻璃身: took a hit of '+r.d+' (×1.5 of the base)');}
  t.ok(await pg.evaluate(()=>JSON.stringify(__game.trial))===JSON.stringify(st.trial),'__game.trial is the running trial');
  await pg.evaluate(()=>{__game.P.hp=__game.P.maxHp;});
  await shot(pg,'play_trial');
  const m=await pg.evaluate(()=>__t.win());t.ok(m==='win','won the trial fight via hooks ('+m+')');
  await pg.evaluate(()=>__t.run(150));
  let rec=await pg.evaluate(d=>({res:__game.rushRes,daily:JSON.parse(localStorage.getItem('gunpo-daily')),rush:localStorage.getItem('gunpo-rush'),old:localStorage.getItem('gunpo-rush-1-1'),ach:JSON.parse(localStorage.getItem('gunpo-ach')||'{"u":[]}').u,rushWin:__game.stats.rushWin,rushTry:__game.stats.rushTry}),det.d1);
  t.ok(rec.res&&rec.res.trial&&rec.res.trial.date===det.d1,'result carries the trial date');
  const e1=rec.daily&&rec.daily.d[det.d1];
  t.ok(rec.daily&&rec.daily.v===1&&e1&&e1.t>0&&e1.w===1&&e1.a===1&&e1.g>=0,'gunpo-daily entry written '+JSON.stringify(e1));
  t.ok(rec.rush===RUSH0&&rec.old===null,'gunpo-rush untouched');
  t.ok(!rec.ach.includes('nohit')&&!rec.ach.includes('grade'),'no Boss 挑戰 achievements: '+rec.ach);
  t.ok(rec.rushWin.join()==='0,0,0'&&rec.rushTry.join()==='0,0,0','戰績 rushWin/rushTry untouched');
  await shot(pg,'result_trial');

  // retry from the result screen counts an attempt, then 返回挑戰選單 (Esc)
  await pg.keyboard.press('Enter');
  t.ok(await pg.evaluate(d=>__game.mode==='play'&&!!__game.run.trial&&__game.trialRec[d].a===2,det.d1),'再戰 restarts the trial and counts an attempt');
  await pg.keyboard.press('Escape');await pg.evaluate(()=>{__t.tap('down');__t.tap('down');__t.tap('start');});   // pause → 返回挑戰選單
  t.ok(await pg.evaluate(()=>__game.mode==='title'&&__game.titleSub==='rush'&&__game.rushSel===5),'pause → back to the Boss 挑戰 menu on 今日試煉');

  // 無定身術 + 精魄減半
  await pg.evaluate(d=>{__game.trialDate=d;},det.d2);await pg.evaluate(()=>__t.tap('start'));
  st=await pg.evaluate(()=>{const g=__game;__t.run(60*4);g.P.x=g.boss.x-150;g.P.spellCd=0;__t.tap('spell');__t.run(2);return{trial:g.run.trial,spellCd:g.P.spellCd,frozen:g.boss.frozen,soul:g.ST.soul};});
  if(st.trial.nospell)t.ok(st.spellCd===0&&!(st.frozen>0),'無定身術: no cast');
  if(st.trial.soul)t.ok(st.soul===.5,'精魄減半: ST.soul .5');
  // normal Boss 挑戰 is unaffected by the trial (hooks off)
  await pg.evaluate(()=>{__t.tap('pause');__t.tap('down');__t.tap('down');__t.tap('start');for(let i=0;i<6&&__game.rushSel!==0;i++)__t.tap('right');__t.tap('start');});
  st=await pg.evaluate(()=>{const g=__game,r=g.run;return{trial:r.trial,rush:r.rush,dmg:g.ST.dmg,soul:g.ST.soul,gourd:g.P.gourd,atk:r.up.atk};});
  t.ok(st.rush&&st.trial===undefined&&Math.abs(st.dmg-(1+.12*st.atk))<1e-9&&st.soul===1&&st.gourd>0,'normal Boss 挑戰 has no trial hooks');
  await pg.evaluate(()=>{__t.tap('pause');__t.tap('down');__t.tap('down');__t.tap('start');});
  t.ok(await pg.evaluate(()=>{const r=JSON.parse(localStorage.getItem('gunpo-rush'));return r.r['1-1-0'].a===3&&r.r['1-1-0'].t===30.5;}),'normal Boss 挑戰 still records its own attempt');

  // 妖王加速: the boss's own clock runs 1.15× (checked on boss.t during a stretch with no state change)
  await pg.evaluate(d=>{__game.trialDate=d;for(let i=0;i<6&&__game.rushSel!==5;i++)__t.tap('right');__t.tap('start');},det.d4);
  st=await pg.evaluate(()=>{const g=__game,b=g.boss;let best=0;for(let k=0;k<400;k++){const s0=b.state,t0=b.t;g.step(1/60);if(b.state===s0&&b.t>t0){best=Math.max(best,(b.t-t0)*60);}}return{trial:g.run.trial,r:best};});
  t.ok(st.trial.haste===1.15&&Math.abs(st.r-1.15)<.02,'妖王加速: boss clock ×'+st.r.toFixed(3));
  await pg.evaluate(()=>{__t.tap('pause');__t.tap('down');__t.tap('down');__t.tap('start');});

  t.ok(det.d5===null,'no 二周目 詞條 before the 二周目 forms open');

  // 計時 (+霧鎖): time runs out → a fall, not recorded as a clear
  await pg.evaluate(d=>{__game.trialDate=d;__t.tap('start');},det.d3);
  st=await pg.evaluate(()=>{const g=__game;__t.run(60*5);return{trial:g.run.trial};});
  await shot(pg,'play_timer');
  st=await pg.evaluate(()=>{const g=__game;g.run.elapsed=g.run.trial.limit-.02;__t.run(5);__t.run(120);return{mode:g.mode,timeUp:g.run.timeUp,deaths:g.stats.deaths};});
  t.ok(st.mode==='dead'&&st.timeUp===1,'計時: time up ends the fight '+JSON.stringify(st));
  await shot(pg,'dead_timer');
  t.ok(await pg.evaluate(d=>{const e=__game.trialRec[d];return e&&e.a===1&&!e.t&&e.w===0;},det.d3),'time up: an attempt, no clear');
  await pg.keyboard.press('Enter');t.ok(await pg.evaluate(()=>__game.mode==='play'&&__game.run.timeUp===0&&__game.run.elapsed<1),'retry after time up');
  await pg.evaluate(()=>{__t.tap('pause');__t.tap('down');__t.tap('down');__t.tap('start');});

  // 遊戲速度 below 100%: a win, not a record
  await pg.evaluate(()=>{__game.trialDate='2026-12-09';__game.SET.speed=50;__t.tap('start');});
  t.ok(await pg.evaluate(()=>__t.win())==='win','slowed trial won');
  t.ok(await pg.evaluate(()=>{const e=__game.trialRec['2026-12-09'];return e.w===1&&!e.t&&__game.rushRes.slow===50;}),'slowed win is not a clear/record');
  await pg.evaluate(()=>{__game.SET.speed=100;__t.run(90);__t.tap('dodge');});
  t.ok(await pg.evaluate(()=>__game.titleSub==='rush'),'Esc/閃 from the result screen → menu');

  // 日日精進 + streak: three consecutive days
  for(const d of ['2026-12-10','2026-12-11','2026-12-12']){await pg.evaluate(dd=>{__game.trialDate=dd;__t.tap('start');},d);t.ok(await pg.evaluate(()=>__t.win())==='win','won '+d);await pg.evaluate(()=>{__t.run(90);__t.tap('dodge');});}
  rec=await pg.evaluate(()=>({days:__game.trialDays(),streak:__game.trialStreak(),ach:JSON.parse(localStorage.getItem('gunpo-ach')).u,res:__game.rushRes.trial}));
  t.ok(rec.days===4&&rec.streak===3&&rec.ach.includes('daily'),'days '+rec.days+' streak '+rec.streak+' 日日精進 '+rec.ach.includes('daily'));
  await pg.evaluate(()=>{__game.trialDate='2026-12-13';});t.ok(await pg.evaluate(()=>__game.trialStreak())===3,'streak holds through an open today');
  await pg.evaluate(()=>{__game.trialDate='2026-12-14';});t.ok(await pg.evaluate(()=>__game.trialStreak())===0,'streak breaks after a missed day');
  await pg.evaluate(()=>{__game.trialDate='2026-12-12';});
  await shot(pg,'menu_trial_cleared');

  // gamepad: a fake pad, stick left/right and Start in the menu
  await pg.evaluate(()=>{window.__pad={buttons:Array.from({length:17},()=>({pressed:false})),axes:[0,0]};navigator.getGamepads=()=>[window.__pad];__t.run(2);
   for(let i=0;i<6&&__game.rushSel!==4;i++)__t.tap('left');});
  st=await pg.evaluate(()=>{const p=window.__pad;p.axes[0]=1;__t.run(2);p.axes[0]=0;__t.run(2);const s=__game.rushSel;p.buttons[9].pressed=true;__t.run(1);p.buttons[9].pressed=false;__t.run(1);return{s,mode:__game.mode,trial:!!(__game.run&&__game.run.trial)};});
  t.ok(st.s===5&&st.mode==='play'&&st.trial,'gamepad: stick right → 今日試煉, Start → trial '+JSON.stringify(st));
  t.ok(await pg.evaluate(()=>{navigator.getGamepads=()=>[];__t.run(2);return __game.paused;}),'unplugging the pad mid-trial pauses');   // 回到標題 from that pause
  await pg.evaluate(()=>{if(!__game.paused)__t.tap('pause');__t.tap('down');__t.tap('down');__t.tap('start');});

  // 戰績 and 成就 tabs
  await pg.evaluate(()=>{__t.tap('dodge');const L=__game.mainLabels,i=L.findIndex(l=>l.startsWith('百妖錄'));for(let k=0;k<10&&__game.titleSel!==i;k++)__t.tap('down');__t.tap('start');__t.tap('right');});
  await shot(pg,'tab_ach');await pg.evaluate(()=>__t.tap('right'));
  t.ok(await pg.evaluate(()=>__game.loreTab)===2,'戰績 tab');await shot(pg,'tab_stats');
  // the records survive a reload; a corrupt store starts over without errors
  await t.reload(pg,{wait:500});await pg.evaluate(()=>__game.halt());
  t.ok(await pg.evaluate(()=>__game.trialDays())===4,'records reload');
  await pg.evaluate(()=>{localStorage.setItem('gunpo-daily','{"v":1,"d":{"bad":{"t":5},"2026-01-01":{"t":"x","w":-1,"a":2,"m":["zzz"]}}}');});await t.reload(pg,{wait:500});
  t.ok(await pg.evaluate(()=>{__game.halt();const d=__game.trialRec;return !d.bad&&d['2026-01-01']&&d['2026-01-01'].t===0&&d['2026-01-01'].a===2&&d['2026-01-01'].m.length===0;}),'corrupt entries sanitised');
  // after the journey: 心猿 joins the bosses and 二周目 the 詞條
  await pg.evaluate(()=>{const a=JSON.parse(localStorage.getItem('gunpo-ach')||'{"u":[]}');a.u.push('journey');localStorage.setItem('gunpo-ach',JSON.stringify(a));});
  await t.reload(pg,{wait:500});await pg.evaluate(()=>__game.halt());await pg.addScriptTag({content:INPAGE});
  const d5=await pg.evaluate(()=>{const g=__game,all={};let ngd=null;for(let i=0;i<400;i++){const d=new Date(2026,0,1+i),s=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),T=g.trialDef(s);
    all['b'+T.boss]=(all['b'+T.boss]||0)+1;if(T.mods.includes('ng')){all.ng=(all.ng||0)+1;if(T.boss===4)all.bad=1;if(!ngd&&T.mods.includes('timer'))ngd=s;}}return{all,ngd};});
  t.ok(d5.all.b4>0&&d5.all.ng>0&&!d5.all.bad,'with the journey done: 心猿 and 二周目 appear, never together '+JSON.stringify(d5.all));
  await pg.evaluate(d=>{__game.trialDate=d;__t.toRush();for(let i=0;i<6&&__game.rushSel!==5;i++)__t.tap('right');},d5.ngd);
  await shot(pg,'menu_trial_ng');
  await pg.evaluate(()=>__t.tap('start'));
  st=await pg.evaluate(()=>({trial:__game.run.trial,ng:__game.ngLv(),rushNg:__game.run.rushNg,hp:__game.run.up.hp}));
  t.ok(st.trial.ng&&st.ng===1&&st.rushNg===1&&st.hp===3&&st.trial.limit===120,'二周目: ngLv 1 with the 二周目 loadout, 計時 120 s '+JSON.stringify(st.trial));
  }

 // ------------------------------------------------ touch
 t.section('touch');
 {const pg=await page(H.TOUCH,'touch');
  const tapAt=async(gx,gy)=>{const r=await pg.evaluate(()=>{const c=document.getElementById('c').getBoundingClientRect();return{l:c.left,t:c.top,w:c.width,h:c.height};});await pg.touchscreen.tap(r.l+gx/960*r.w,r.t+gy/540*r.h);await pg.evaluate(()=>__game.render());};
  const rect=f=>pg.evaluate(src=>{__game.render();const R=__game.hitRects.filter(h=>new Function('h','return '+src)(h));return R.map(h=>({x:h.x,y:h.y,w:h.w,h:h.h,tag:h.tag}));},f);
  await pg.evaluate(()=>{__game.trialDate='2026-12-08';__game.render();});
  // title → Boss 挑戰 by tapping its row
  const labels=await pg.evaluate(()=>__game.mainLabels);const ri=labels.findIndex(l=>l.startsWith('Boss'));
  const rows=await rect("/^title\\d+$/.test(h.tag||'')");t.ok(rows.length===labels.length,'touch title rows '+rows.length);
  const row=rows.find(h=>h.tag==='title'+ri);await tapAt(row.x+row.w/2,row.y+row.h/2);t.ok(await pg.evaluate(()=>__game.titleSub)==='rush','tap → Boss 挑戰 menu');
  const tb=(await rect('h.w===244&&h.h===40'))[0];t.ok(!!tb,'trial box hit rect');
  await tapAt(tb.x+120,tb.y+20);t.ok(await pg.evaluate(()=>__game.rushSel)===5,'tap selects 今日試煉');
  await shot(pg,'touch_menu');
  await tapAt(tb.x+120,tb.y+20);t.ok(await pg.evaluate(()=>__game.mode==='play'&&!!__game.run.trial),'second tap starts it');
  await shot(pg,'touch_play');
  t.ok(await pg.evaluate(()=>__t.win())==='win','touch: won');await pg.evaluate(()=>__t.run(120));
  await shot(pg,'touch_result');
  const back=(await rect('h.y>420'));t.ok(back.length>0,'返回挑戰選單 panel');
  await tapAt(back[back.length-1].x+back[back.length-1].w/2,back[back.length-1].y+back[back.length-1].h/2);
  t.ok(await pg.evaluate(()=>__game.mode==='title'&&__game.titleSub==='rush'),'tap 返回挑戰選單');
  // stats tab on touch
  await pg.evaluate(()=>{__t.tap('dodge');__game.render();});
  }

 t.section('QA7 regressions');
 // M1: a date that was played keeps the boss and 詞條 it was first played with, even once 心猿 / the 二周目 forms open
 {const pg=await t.page(H.DESKTOP,{tag:'qa7 pick'});
  await t.boot(pg,{'gunpo-ach':{u:['journey'],c:0,s:0}},{halt:true});
  const fresh=await pg.evaluate(()=>{const T=__game.trialDef('2026-12-10');return{boss:T.boss,mods:T.mods.join()};});
  await t.boot(pg,{'gunpo-ach':{u:['journey'],c:0,s:0},'gunpo-daily':{v:1,d:{'2026-12-10':{t:41.2,g:2,h:1,w:1,a:2,b:3,m:['haste','nospell']}}}},{halt:true});
  const kept=await pg.evaluate(()=>{const g=__game;g.trialDate='2026-12-10';const T=g.trialDef('2026-12-10');return{boss:T.boss,mods:T.mods.join(),haste:T.haste,nospell:T.nospell,menu:g.trial.boss};});
  t.ok(kept.boss===3&&kept.mods==='haste,nospell'&&kept.haste===1.15&&kept.nospell&&kept.menu===3,'a played date keeps its first pick (熔山 · haste+nospell) '+JSON.stringify(kept)+', unplayed it would be '+JSON.stringify(fresh));
  t.ok(fresh.boss!==3||fresh.mods!=='haste,nospell','(the stored entry is what keeps it: with the journey done the same date picks differently)');}
 // L1: 計時: the clock stops at the kill, a recorded time never exceeds the limit
 // L2: the countdown only draws while fighting; N3: the stats row hides a zero streak
 {const pg=await t.page(H.DESKTOP,{tag:'qa7 timer',init:()=>{window.__texts=[];const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s){if(window.__spy)window.__texts.push(String(s));return f.apply(this,arguments);};}});
  await t.boot(pg,{'gunpo-daily':{v:1,d:{'2026-12-01':{t:50,g:2,h:0,w:1,a:1,b:1,m:['glass','fog']}}}},{halt:true});await pg.addScriptTag({content:INPAGE});
  const texts=f=>pg.evaluate(()=>{window.__texts.length=0;window.__spy=1;__game.render();window.__spy=0;return window.__texts.slice();});
  const tm=await pg.evaluate(()=>{const g=__game;g.trialDate='2026-12-09';g.startTrial();__t.run(60*4.5+60*2.5);   /* +2.5 s: the 13b boss entrance (a fresh player sees it whole) */return{limit:g.run.trial.limit,mods:g.run.trial.mods.join()};});
  t.ok(tm.limit>0,'2026-12-09 is a 計時 trial for a fresh player ('+tm.mods+', limit '+tm.limit+')');
  const inPlay=(await texts()).filter(s=>/^限時 \d+ 秒$/.test(s));
  t.ok(inPlay.length===1,'the countdown draws while fighting '+JSON.stringify(inPlay));
  const r=await pg.evaluate(()=>{const g=__game,b=g.boss,P=g.P;b.hp=1;P.inv=5;P.x=b.x-70;P.face=1;g.run.elapsed=g.run.trial.limit-.8;
    for(let n=0;g.mode==='play'&&b.state!=='dying'&&n<60*.75;n++){P.x=b.x-70;P.face=1;if(n%8===0)__t.tap('attack');g.step(1/60);}
    const dying=b.state==='dying';for(let n=0;g.mode==='play'&&n<60*10;n++)g.step(1/60);const m=g.mode;for(let k=0;g.mode==='win'&&k<200;k++)g.step(1/60);return{m,dying,t:g.rushRes&&g.rushRes.t,limit:g.run.trial.limit,rec:g.trialRec['2026-12-09']};});
  t.ok(r.dying&&r.m==='win'&&r.t<=r.limit&&r.rec&&r.rec.t>0&&r.rec.t<=r.limit,'a kill 0.8 s before the limit is recorded within it, though the death animation runs past it (t '+r.t+', stored '+(r.rec&&r.rec.t)+', limit '+r.limit+')');
  t.ok(!(await texts()).some(s=>/^限時 \d+ 秒$/.test(s)),'no countdown under the result screen');
  await pg.evaluate(()=>{__t.tap('start');__t.run(60*4.5);__game.run.elapsed=__game.run.trial.limit;__t.run(90);});
  t.ok(await pg.evaluate(()=>__game.mode==='dead'&&__game.run.timeUp===1),'time-up on the retry: the monkey falls');
  t.ok(!(await texts()).some(s=>/^限時 \d+ 秒$/.test(s)),'no countdown under the time-up screen');
  await pg.evaluate(()=>{__t.run(90);__t.tap('pause');__t.tap('dodge');__t.run(2);const L=__game.mainLabels,i=L.findIndex(l=>l.startsWith('百妖錄'));for(let k=0;k<10&&__game.titleSel!==i;k++)__t.tap('down');__t.tap('start');__t.tap('right');__t.tap('right');});
  const st=await pg.evaluate(()=>({tab:__game.loreTab,days:__game.trialDays(),streak:__game.trialStreak()}));
  const row=(await texts()).filter(s=>/通過 \d+ 天|尚未通過/.test(s));
  t.ok(st.tab===2&&st.days===2&&st.streak===1,'戰績 tab, 2 days passed, streak 1 '+JSON.stringify(st));
  await pg.evaluate(()=>{__game.trialDate='2026-12-20';});
  const row2=(await texts()).filter(s=>/通過 \d+ 天|尚未通過/.test(s));
  t.ok(row2.some(s=>/^通過 2 天$/.test(s))&&!row2.some(s=>/連續 0 天/.test(s)),'stats row hides a broken (zero) streak '+JSON.stringify(row)+' → '+JSON.stringify(row2));}
 // L4: time-up stops the charge sound (its oscillators get an early stop instead of ringing on into the death screen)
 {const pg=await t.page(H.DESKTOP,{tag:'qa7 charge',browser:{audio:true},init:()=>{window.__oscs=[];const C=BaseAudioContext.prototype.createOscillator;
    BaseAudioContext.prototype.createOscillator=function(){const o=C.apply(this,arguments),ac=this,r={stops:[]};window.__oscs.push(r);const s=o.stop;o.stop=function(w){r.stops.push(+((w||0)-ac.currentTime).toFixed(2));return s.apply(this,arguments);};return o;};}});
  await t.boot(pg,{},{wait:500});await pg.keyboard.press('ArrowDown');await pg.keyboard.press('ArrowUp');await pg.waitForTimeout(300);
  await pg.evaluate(()=>__game.halt());await pg.addScriptTag({content:INPAGE});
  const ch=await pg.evaluate(()=>{const g=__game;g.trialDate='2026-12-09';g.startTrial();__t.run(60*4.5);g.P.inv=99;g.boss.x=g.P.x+900;
    const m0=window.__oscs.length;g.press('heavy');__t.run(15);const state=g.P.state,m1=window.__oscs.length;
    g.run.elapsed=g.run.trial.limit;__t.run(3);
    const charge=window.__oscs.slice(m0,m1).filter(r=>r.stops.length&&r.stops[0]>1.5);
    g.release('heavy');return{ac:__gameAudio.ac&&__gameAudio.ac.state,state,mode:g.mode,n:charge.length,cut:charge.filter(r=>r.stops.length>1&&r.stops[r.stops.length-1]<=.25).length,stops:charge.map(r=>r.stops)};});
  t.ok(ch.ac==='running'&&ch.state==='charge'&&ch.n>=3,'holding heavy in a trial plays the charge sound '+JSON.stringify(ch));
  t.ok(ch.mode==='dead'&&ch.n>0&&ch.cut===ch.n,'time-up cuts the charge sound short '+JSON.stringify(ch.stops));}
 // loadSave strips trial / timeUp: a story save never carries the trial flags into a journey
 {const pg=await t.page(H.DESKTOP,{tag:'qa7 save'});
  await t.boot(pg,{'gunpo-tutorial':'done','gunpo-save':{diff:1,ch:2,ng:0,up:{hp:1},ess:10,elapsed:100,stats:{hits:0,perfect:0,deaths:0,counters:0},cp:'start',trial:{date:'2026-12-09',mods:['glass','timer'],limit:90,dmgIn:1.5},timeUp:1}},{halt:true});
  const sv=await pg.evaluate(()=>{const g=__game;g.press('start');g.release('start');for(let i=0;i<10;i++)g.step(1/60);return{mode:g.mode,ch:g.run.ch,trial:g.run.trial===undefined,timeUp:!g.run.timeUp};});
  t.ok(sv.mode==='play'&&sv.ch===2&&sv.trial&&sv.timeUp,'繼續旅程 from a save with trial flags: none carried over '+JSON.stringify(sv));}
});
