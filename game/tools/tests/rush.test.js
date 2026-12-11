// Boss 挑戰: 二周目 unlock gating and forms, the 一周目 / 二周目 switch (keyboard, gamepad stub, touch), wins / losses / records
// in both forms, records surviving a reload, corrupt gunpo-rush data, grade thresholds and their achievements.
'use strict';
const H=require('./harness');
const STORY_SAVE=JSON.stringify({diff:2,ch:2,ng:1,up:{hp:3,st:2,atk:3,gourd:1,spell:1,parry:2,quake:1,pole:1,thrust:1},ess:321,elapsed:812.5,stats:{hits:5,perfect:2,deaths:1,counters:3},cp:'shrine',spirit:2});
const DONE={'gunpo-ach':JSON.stringify({u:['journey'],c:0,s:0}),'gunpo-save':STORY_SAVE,'gunpo-best-2':'1234.5'};
H.test(async t=>{
 const page=opt=>t.page(opt||H.DESKTOP);
 const setup=(pg,ls,halt)=>t.boot(pg,ls||{},{halt:!!halt});
 const E=(pg,f,a)=>pg.evaluate(f,a);
 // in-page helpers (installed per page)
 const helpers=pg=>E(pg,()=>{const g=__game;window.T={
   tap:k=>{g.press(k);g.release(k);},
   steps:(n,f)=>{for(let i=0;i<n;i++){if(f&&f())return i;g.step(1/60);}return n;},
   toRush:()=>{for(let i=0;i<8&&g.titleSub!=='rush';i++){if(g.titleSub!=='main')T.tap('dodge');T.tap('down');T.tap('start');}return g.titleSub;},
   pick:(c,d)=>{if(g.titleSub!=='rush')throw new Error('pick: not on the rush menu ('+g.mode+'/'+g.titleSub+')');for(let i=0;i<6&&g.rushSel!==(c==='g'?4:c-1);i++)T.tap('right');for(let i=0;i<4&&g.diffSel!==d;i++)T.tap('down');},
   // win the current fight: boss pinned, at 1 hp, player beside it swinging; the gauntlet moves on through its own transition
   win:()=>{let guard=0;while(g.mode==='play'&&guard++<12){const b=g.boss;
       T.steps(400,()=>{const B=g.boss;if(!B||B.state==='dying'||g.mode!=='play')return true;B.hp=Math.min(B.hp,1);B.frozen=1;B.y=g.GROUND;g.P.x=B.x-90;g.P.face=1;g.P.inv=9;g.P.st=g.P.maxSt;g.press('attack');g.release('attack');return false;});
       T.steps(60*10,()=>g.mode!=='play'||(g.boss&&g.boss!==b&&g.boss.state!=='dying'));
       if(g.mode==='play'&&g.boss===b)break;}
     // an instant key must not leave the result screen; after 1.2 s it may
     if(g.mode==='win'){T.tap('dodge');T.tap('pause');if(g.mode!=='win')T.skipped=1;T.steps(80);}
     return g.mode;},
   lose:()=>{T.steps(60*40,()=>{if(g.mode!=='play')return true;g.P.inv=0;g.P.hp=1;return false;});if(g.mode==='dead'){T.tap('pause');T.tap('heal');if(g.mode!=='dead')T.skipped=1;}T.steps(90);return g.mode;},
   rec:(c,d,v)=>{const r=g.rushRec.r[c+'-'+d+'-'+v];return r?JSON.parse(JSON.stringify(r)):null;}};});

 // ---------- 1. unlock gating ----------
 {const pg=await page();await setup(pg,{},true);await helpers(pg);
  const r=await E(pg,()=>{T.toRush();const open=__game.rushNgOpen();T.tap('heavy');const ng=__game.rushRec.ng;T.tap('start');return{open,ng,rushNg:__game.run.rushNg,ngLv:__game.ngLv(),maxHp:__game.boss.maxHp,up:__game.run.up.atk};});
  t.ok(!r.open&&r.ng===0&&r.rushNg===0&&r.ngLv===0,'fresh save: 二周目 locked, switch refuses, fight is 一周目 '+JSON.stringify(r));
  await setup(pg,{'gunpo-save':JSON.stringify({diff:1,ch:1,ng:1,up:{hp:1},ess:0,elapsed:0,stats:{},cp:'start'})},true);await helpers(pg);
  t.ok(await E(pg,()=>__game.rushNgOpen()),'a 二周目 save without the achievement opens the 二周目 forms');
  await setup(pg,{'gunpo-stats':JSON.stringify({v:1,clears:[0,1,0]})},true);await helpers(pg);
  t.ok(await E(pg,()=>__game.rushNgOpen()),'a finished journey in 戰績 opens the 二周目 forms');
  await setup(pg,DONE,true);await helpers(pg);
  const r2=await E(pg,()=>{T.toRush();const open=__game.rushNgOpen();T.tap('heavy');const ng=__game.rushRec.ng;T.tap('start');return{open,ng,rushNg:__game.run.rushNg,runNg:__game.run.ng,ngLv:__game.ngLv(),maxHp:__game.boss.maxHp,atk:__game.run.up.atk};});
  t.ok(r2.open&&r2.ng===1&&r2.rushNg===1&&r2.runNg===0&&r2.ngLv===1,'finished save: K turns the switch on, fight is 二周目 with run.ng 0 '+JSON.stringify(r2));
  t.ok(Math.abs(r2.maxHp/r.maxHp-2.1)<.01,'二周目 wolf health ×2.1 ('+r.maxHp+' → '+r2.maxHp+')');
  t.ok(r2.atk===3&&r.up===1,'二周目 loadout: 棍力 3 (一周目 1)');
  // the 二周目 moves happen: run each boss for a while with the player untouchable
  for(const c of [1,2,3]){const seen=await E(pg,c=>{const g=__game;if(g.mode!=='title'){g.press('pause');g.release('pause');T.steps(2);for(let i=0;i<4&&g.pauseSel!==2;i++)T.tap("down");T.tap('start');}
      T.pick(c,1);T.tap('start');const s={};T.steps(60*90,()=>{g.P.inv=9;g.P.hp=g.P.maxHp;const b=g.boss;if(b){s[b.state]=1;b.hp=Math.max(b.hp,b.maxHp*.6);let x=b.x-320;if(x<g.arena.l+30)x=b.x+320;g.P.x=x;}for(const p of g.proj)s['p:'+p.kind]=1;return false;});return s;},c);
    const want={1:'arc',2:'p:mirror',3:'magma'}[c];t.ok(!!seen[want],'boss '+c+' uses its 二周目 move in rush ('+want+')');}
  const mv=await E(pg,()=>{const g=__game;g.press('pause');g.release('pause');T.steps(2);for(let i=0;i<4&&g.pauseSel!==2;i++)T.tap("down");T.tap('start');T.pick(4,1);const sw=g.rushRec.ng;T.tap('heavy');T.tap('start');return{ch:g.run.ch,ng:g.run.rushNg,sw,sw2:g.rushRec.ng};});
  t.ok(mv.ch===4&&mv.ng===0&&mv.sw===1&&mv.sw2===1,'心猿 keeps its only form even with the switch on (and refuses the switch) '+JSON.stringify(mv));
  await pg.close();}

 // ---------- 2. toggle with keyboard, gamepad stub, touch ----------
 {const pg=await page();await setup(pg,DONE,false);await helpers(pg);await E(pg,()=>T.toRush());
  await pg.keyboard.press('KeyK');await pg.waitForTimeout(150);const k1=await E(pg,()=>__game.rushRec.ng);
  await pg.keyboard.press('KeyK');await pg.waitForTimeout(150);const k2=await E(pg,()=>__game.rushRec.ng);
  t.ok(k1===1&&k2===0,'keyboard K toggles 一周目 / 二周目 ('+k1+','+k2+')');
  await pg.keyboard.press('KeyF');await pg.waitForTimeout(150);t.ok(await E(pg,()=>__game.rushRec.ng)===1,'F also toggles');
  await pg.keyboard.press('KeyF');await pg.waitForTimeout(150);
  // gamepad stub: Y (button 3) is 重棍 → toggles; the footer names Y
  await E(pg,()=>{const btn=()=>({pressed:false,value:0});window.__pad={id:'stub',index:0,connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},btn)};navigator.getGamepads=()=>[window.__pad];});
  await pg.waitForTimeout(120);await E(pg,()=>{__pad.buttons[3].pressed=true;});await pg.waitForTimeout(120);await E(pg,()=>{__pad.buttons[3].pressed=false;});await pg.waitForTimeout(120);
  const gp=await E(pg,()=>({ng:__game.rushRec.ng,dev:__game.lastDev}));t.ok(gp.ng===1&&gp.dev==='pad','gamepad Y toggles '+JSON.stringify(gp));
  await t.shot(pg,'pad_menu');
  await E(pg,()=>{navigator.getGamepads=()=>[null];});await pg.waitForTimeout(100);
  await pg.close();
  // touch: an iPhone 13 in landscape taps 一周目 / 二周目
  const tp=await page(H.PHONE);await setup(tp,DONE,false);await helpers(tp);await E(tp,()=>T.toRush());
  const rect=async lbl=>E(tp,lbl=>{const cv=document.querySelector('canvas'),r=cv.getBoundingClientRect(),h=__game.hitRects.find(h=>h.x===558+(lbl?92:0)&&h.w===92);return h&&{x:r.left+(h.x+h.w/2)/960*r.width,y:r.top+(h.y+h.h/2)/540*r.height};},lbl);
  const r2=await rect(1);await tp.touchscreen.tap(r2.x,r2.y);await tp.waitForTimeout(200);const t1=await E(tp,()=>__game.rushRec.ng);
  const r1=await rect(0);await tp.touchscreen.tap(r1.x,r1.y);await tp.waitForTimeout(200);const t0=await E(tp,()=>__game.rushRec.ng);
  t.ok(t1===1&&t0===0,'touch taps on 二周目 / 一周目 switch ('+t1+','+t0+')');
  await tp.touchscreen.tap(r2.x,r2.y);await tp.waitForTimeout(200);
  // tap the wolf card twice to start: the fight is 二周目
  const card=await E(tp,()=>{const cv=document.querySelector('canvas'),r=cv.getBoundingClientRect(),h=__game.hitRects.find(h=>h.w===182);return{x:r.left+(h.x+h.w/2)/960*r.width,y:r.top+(h.y+h.h/2)/540*r.height};});
  await tp.touchscreen.tap(card.x,card.y);await tp.waitForTimeout(150);await tp.touchscreen.tap(card.x,card.y);await tp.waitForTimeout(400);
  t.ok(await E(tp,()=>__game.mode==='play'&&__game.run.rushNg===1),'touch: tapping the card again starts the 二周目 fight');
  await tp.close();}

 // ---------- 3. wins and losses in both forms, records survive reload, story save untouched ----------
 {const pg=await page();await setup(pg,DONE,true);await helpers(pg);
  const before=await E(pg,()=>({save:localStorage.getItem('gunpo-save'),best:localStorage.getItem('gunpo-best-2')}));
  const res={};
  for(const v of [0,1]){
   res[v]=await E(pg,v=>{const g=__game,o={};T.toRush();if(g.rushRec.ng!==v)T.tap('heavy');T.pick(1,1);T.tap('start');o.ng=g.run.rushNg;
     o.mode=T.win();o.res=g.rushRes&&{g:g.rushRes.G.g,first:g.rushRes.first,newT:g.rushRes.newT,t:g.rushRes.t};o.rec1=T.rec(1,1,v);
     // retry from the result screen, then lose
     T.steps(90);T.tap('start');o.retryMode=g.mode;o.lose=T.lose();o.rec2=T.rec(1,1,v);
     // back to the menu from the defeat screen (Esc), then win once more, slower: no new record
     T.tap('pause');o.back=g.titleSub;T.tap('start');T.steps(60*5);o.mode2=T.win();o.res2=g.rushRes&&{first:g.rushRes.first,newT:g.rushRes.newT,prevT:g.rushRes.prevT,t:g.rushRes.t};o.rec3=T.rec(1,1,v);
     T.tap('dodge');o.back2=g.mode==='title'&&g.titleSub;return o;},v);
   const o=res[v];
   t.ok(o.ng===v&&o.mode==='win'&&o.res&&o.res.first&&o.res.newT&&o.rec1&&o.rec1.w===1&&o.rec1.a===1&&Math.abs(o.rec1.t-o.res.t)<1e-6&&o.rec1.g===o.res.g,'v'+v+' first win recorded '+JSON.stringify(o.rec1));
   t.ok(o.retryMode==='play'&&o.lose==='dead'&&o.rec2.a===2&&o.rec2.w===1&&o.rec2.t===o.rec1.t,'v'+v+' loss counts an attempt only '+JSON.stringify(o.rec2));
   t.ok(o.back==='rush'&&o.mode2==='win'&&o.res2&&!o.res2.first&&!o.res2.newT&&o.res2.prevT===o.rec1.t&&o.rec3.w===2&&o.rec3.a===3&&o.rec3.t===o.rec1.t,'v'+v+' slower win keeps the best '+JSON.stringify(o.res2)+' '+JSON.stringify(o.rec3));
   t.ok(o.back2==='rush','v'+v+' result → back to the challenge menu');}
  t.ok(await E(pg,()=>!T.skipped),'result / defeat screens ignore a key pressed in the first 1.2 s');
  const sep=await E(pg,()=>({a:T.rec(1,1,0),b:T.rec(1,1,1),old:localStorage.getItem('gunpo-rush-1-1'),oldNg:Object.keys(localStorage).filter(k=>/^gunpo-rush(nh)?-.*-.*-/.test(k))}));
  t.ok(sep.a&&sep.b&&Math.abs(parseFloat(sep.old)-sep.a.t)<1e-6&&!sep.oldNg.length,'一周目 best mirrored in gunpo-rush-1-1, 二周目 only in gunpo-rush '+JSON.stringify(sep));
  // the gauntlet in its 二周目 form, won through all three fights
  const gw=await E(pg,()=>{const g=__game;T.toRush();if(g.rushRec.ng!==1)T.tap('heavy');T.pick('g',1);T.tap('start');const o={ng:g.run.rushNg,gaunt:g.run.gauntlet};o.mode=T.win();o.ch=g.run.ch;o.rec=T.rec('g',1,1);o.res=g.rushRes&&g.rushRes.c;T.tap('dodge');return o;});
  t.ok(gw.ng===1&&gw.gaunt&&gw.mode==='win'&&gw.ch===3&&gw.rec&&gw.rec.w===1&&gw.res==='g','二周目 三王連戰 won through three fights and recorded '+JSON.stringify(gw));
  // pause → 返回挑戰選單
  const pz=await E(pg,()=>{const g=__game;T.pick(2,1);T.tap('start');T.steps(60);T.tap('pause');const p=g.paused;T.tap('down');T.tap('down');T.tap('start');return{p,mode:g.mode,sub:g.titleSub,paused:g.paused};});
  t.ok(pz.p&&pz.mode==='title'&&pz.sub==='rush'&&!pz.paused,'pause → 返回挑戰選單 '+JSON.stringify(pz));
  const after=await E(pg,()=>({save:localStorage.getItem('gunpo-save'),best:localStorage.getItem('gunpo-best-2')}));
  t.ok(after.save===before.save&&after.best===before.best,'story 二周目 save and best time untouched by rush runs');
  const recs=await E(pg,()=>localStorage.getItem('gunpo-rush'));
  await t.reload(pg);
  const sorted=o=>JSON.stringify(Object.keys(o).sort().map(k=>[k,o[k]]));
  const re=await E(pg,()=>({r:__game.rushRec.r,ng:__game.rushRec.ng}));
  t.ok(sorted(re.r)===sorted(JSON.parse(recs).r)&&re.ng===JSON.parse(recs).ng&&Object.keys(re.r).length>=3,'records and the switch survive a reload ('+Object.keys(re.r).join(',')+')');
  // continuing the story afterwards is still its own 二周目
  const cont=await E(pg,()=>{const g=__game,tap=k=>{g.press(k);g.release(k);};tap('start');return{mode:g.mode,ng:g.run&&g.run.ng,ngLv:g.ngLv(),rush:!!(g.run&&g.run.rush),ess:g.run&&g.run.ess};});
  t.ok(cont.mode==='play'&&cont.ng===1&&cont.ngLv===1&&!cont.rush&&cont.ess===321,'繼續旅程 after rush runs is the untouched 二周目 journey '+JSON.stringify(cont));
  await pg.close();}

 // ---------- 4. corrupt / old data ----------
 {const pg=await page();
  const cases=[['bad json','{oops'],['array','[]'],['null','null'],['string','"x"'],['wrong version','{"v":9,"r":{"1-1-0":{"t":10}}}'],['r not object','{"v":1,"r":[1,2]}'],
    ['bad fields','{"v":1,"ng":"yes","r":{"1-1-0":{"t":"abc","g":99,"nh":"1","w":-3,"a":1e99},"2-0-1":{"t":-5,"g":2},"3-2-0":{"t":1e9},"9-9-9":{"t":5},"g-1-1":null,"4-1-0":[1]}}'],
    ['good + old keys','{"v":1,"ng":1,"r":{"2-1-1":{"t":40.5,"g":2,"nh":0,"h":2,"w":3,"a":5}}}']];
  for(const [n,v] of cases){
   await setup(pg,Object.assign({},DONE,{'gunpo-rush':v,'gunpo-rush-1-1':'33.3','gunpo-rushnh-1-1':'1','gunpo-rush-g-0':'junk'}),false);await helpers(pg);
   const r=await E(pg,()=>{T.toRush();return{sub:__game.titleSub,r:__game.rushRec.r,ng:__game.rushRec.ng};});
   await pg.waitForTimeout(150);
   const old=r.r['1-1-0'];const bad=Object.keys(r.r).filter(k=>!/^(1|2|3|4|g)-[012]-[01]$/.test(k));
   const vals=Object.values(r.r).every(e=>typeof e.t==='number'&&e.t>=0&&e.t<36000&&e.g>=-1&&e.g<=3&&(e.nh===0||e.nh===1)&&e.w>=0&&e.a>=e.w);
   t.ok(r.sub==='rush'&&old&&Math.abs(old.t-33.3)<1e-6&&old.nh===1&&!bad.length&&vals&&(r.ng===0||r.ng===1),'corrupt gunpo-rush ('+n+'): menu works, old 一周目 best seeds, entries sane '+JSON.stringify(r.r));}
  const keep=await E(pg,()=>__game.rushRec.r['2-1-1']);t.ok(keep&&keep.t===40.5&&keep.g===2&&keep.w===3,'valid entries kept as they are');
  // a clear on the corrupt store writes a clean one
  await setup(pg,Object.assign({},DONE,{'gunpo-rush':'{oops'}),true);await helpers(pg);
  const w=await E(pg,()=>{T.toRush();T.pick(3,0);T.tap('start');T.win();return JSON.parse(localStorage.getItem('gunpo-rush'));});
  t.ok(w&&w.v===1&&w.r['3-0-0']&&w.r['3-0-0'].w===1,'a clear rewrites a clean gunpo-rush');
  await pg.close();}

 // ---------- 5. grades: thresholds and achievements ----------
 {const pg=await page();await setup(pg,DONE,true);await helpers(pg);
  const g=await E(pg,()=>{const G=__game.rushGrade;return{
    perfect:G(1,1,0,20,0,6),justTop:G(1,1,0,24*1.375,0,4),oneHit:G(1,1,0,24,1,4),twoHits:G(1,1,0,24,2,4),slow:G(1,1,0,48,0,0),bad:G(3,1,0,90,6,0),
    ngPar:G(1,1,1,32,0,6),easyPar:G(1,0,0,24*.7,0,2),gaunt:G('g',1,0,89,3,13),shade:G(4,1,1,30,0,5)};});
  t.ok(g.perfect.g===3&&g.perfect.tot===100,'no hit, fast, 識破 → 上上 100');
  t.ok(g.oneHit.g===3&&g.twoHits.g===2,'at par with 識破: one hit 上上, two hits 上 ('+g.oneHit.tot+', '+g.twoHits.tot+')');
  t.ok(g.slow.g===1&&g.slow.sp===0&&g.slow.hp===40,'twice par without a hit or 識破 → 中 (only 穩 40 left) '+g.slow.tot);
  t.ok(g.bad.g===0,'slow with six hits → 下 '+g.bad.tot);
  t.ok(g.ngPar.tot===100&&g.easyPar.tot===100&&g.gaunt.g===3,'二周目 par, 遊歷 scaling and gauntlet budgets '+JSON.stringify([g.ngPar.tot,g.easyPar.tot,g.gaunt.tot,g.gaunt.goal]));
  t.ok(g.shade.par===30,'心猿 uses its 一周目 par in either form');
  const a=await E(pg,()=>{T.toRush();T.pick(1,1);T.tap('start');__game.run.stats.perfect=9;T.win();return{g:__game.rushRes.G.g,ach:JSON.parse(localStorage.getItem('gunpo-ach')).u};});
  t.ok(a.g===3&&a.ach.includes('grade')&&a.ach.includes('nohit'),'上上 unlocks 上上籤 '+JSON.stringify(a));
  const nh=await E(pg,()=>{const g=__game,o=[];for(const c of [2,3,4]){T.tap('dodge');T.pick(c,0);T.tap('start');T.win();o.push(g.rushRes.nh);}return{o,ach:JSON.parse(localStorage.getItem('gunpo-ach')).u};});
  t.ok(nh.ach.includes('nohitall'),'four no-hit bosses unlock 心如止水 '+JSON.stringify(nh));
  await pg.close();}

});
