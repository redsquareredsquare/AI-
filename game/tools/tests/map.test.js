// 山河圖: the chapter interlude (frames stepped deterministically, pause holds it, advance ends it, the save is untouched,
// no replay on continue), the 山河圖 tab of 百妖錄 in four save states (keyboard and touch), the pause map during a journey,
// (The real-time ways to skip the interlude are in map-skip.test.js.)
'use strict';
const H=require('./harness');
const run=o=>Object.assign({diff:1,ch:1,ng:0,up:{},ess:0,elapsed:100,stats:{hits:0,perfect:0,deaths:0,counters:0},cp:'start'},o);
const STATES={
  fresh:{},
  mid:{'gunpo-save':run({ch:2,cp:'shrine',ess:120}),'gunpo-lore':['wolf','shield','archer','pango','boss','bat'],'gunpo-relics':{v:1,got:['mirror'],eq:['mirror']},
    'gunpo-ach':{u:['ch1'],c:0,s:0},'gunpo-stats':{v:1,boss:{boss:1}}},
  done:{'gunpo-save':run({ch:1,ng:1}),'gunpo-lore':['wolf','shield','archer','pango','boss','bat','brute','bell','crane','imp','ash','golem'],'gunpo-relics':{v:1,got:['mirror','fang','bamboo','ladle'],eq:[]},
    'gunpo-ach':{u:['ch1','ch2','journey'],c:0,s:0},'gunpo-stats':{v:1,boss:{boss:1,crane:1,golem:1},clears:[0,1,0]}},
  shade:{'gunpo-save':run({ch:3,ng:2,cp:'start'}),'gunpo-lore':['wolf','shield','archer','pango','boss','bat','brute','bell','crane','imp','ash','golem','shade'],'gunpo-relics':{v:1,got:['mirror','fang','bamboo','beads','ladle','coal'],eq:[]},
    'gunpo-ach':{u:['ch1','ch2','journey','shade'],c:0,s:0},'gunpo-stats':{v:1,boss:{boss:3,crane:2,golem:2},bossRush:{shade:1,golem:1},clears:[0,2,0]}}};
// expected 山河圖 tab state per save: the selected place, current chapter, cycle and whether 心猿境 is open
const WANT={fresh:{sel:1,cur:0,ng:0,open:false},mid:{sel:2,cur:2,ng:0,open:false},done:{sel:1,cur:1,ng:1,open:true},shade:{sel:3,cur:3,ng:2,open:true}};
const withTut=S=>Object.assign({'gunpo-tutorial':'done'},S);

H.test(async t=>{
  const key=async(pg,k,ms)=>{await pg.keyboard.down(k);await pg.waitForTimeout(ms||40);await pg.keyboard.up(k);};
  // kill the chapter's boss in real time (boss at 1 hp, the monkey beside it swinging), leaving the clear screen up
  const killBoss=async(pg,useKeys)=>{
    await pg.evaluate(()=>{const G=__game;G.P.x=G.BOSS_TRIGGER+40;});await pg.waitForTimeout(400);
    await pg.evaluate(()=>{if(!__game.bossStarted)__game.startBoss();});await pg.waitForTimeout(3500);
    await pg.evaluate(()=>{__game.boss.hp=1;});
    for(let i=0;i<40&&await pg.evaluate(()=>__game.mode)==='play';i++){
      await pg.evaluate(()=>{const G=__game;if(G.boss&&!G.boss.dead&&G.boss.state!=='dying'){G.P.x=G.boss.x-(G.worldCh===3?95:70);G.P.y=G.GROUND;G.P.face=1;}});
      if(useKeys)await key(pg,'KeyJ',60);else{await pg.evaluate(()=>__game.press('attack'));await pg.waitForTimeout(60);await pg.evaluate(()=>__game.release('attack'));}
      await pg.waitForTimeout(120);}
    for(let i=0;i<80&&await pg.evaluate(()=>__game.mode)==='play';i++)await pg.waitForTimeout(200);
  };
  const st=pg=>pg.evaluate(()=>{const s=__game.story;return s&&s.map?{map:true,mt:+s.mt.toFixed(2),out:s.out,from:s.from}:{map:false,mode:__game.mode};});

  t.section('interlude: deterministic frames, pause, advance, save untouched, no replay');
  {const pg=await t.page(H.DESKTOP,{tag:'interlude'});
    await t.boot(pg,{'gunpo-tutorial':'done'},{wait:800});
    await pg.evaluate(()=>__game.newRun(1));await pg.waitForTimeout(200);await key(pg,'Escape');await pg.waitForTimeout(800);
    t.ok(await pg.evaluate(()=>__game.worldCh===1&&__game.mode==='play'),'new journey plays 黑松嶺');
    await killBoss(pg,true);
    const after=await pg.evaluate(()=>({mode:__game.mode,ch:__game.run.ch}));
    t.ok(after.mode==='clear'&&after.ch===2,'the wolf king falls → clear screen, run.ch 2 '+JSON.stringify(after));
    await pg.waitForTimeout(2500);
    const save1=await pg.evaluate(()=>localStorage.getItem('gunpo-save'));
    for(let i=0;i<24&&!await pg.evaluate(()=>!!(__game.story&&__game.story.map));i++){await key(pg,'Enter');await pg.waitForTimeout(30);if(await pg.evaluate(()=>!!(__game.story&&__game.story.map)))break;await pg.waitForTimeout(250);}
    await pg.evaluate(()=>__game.halt());
    const s0=await st(pg);t.ok(s0.map&&s0.from===1&&s0.mt<.5,'Enter on the clear screen starts the 山河圖 interlude '+JSON.stringify(s0));
    const stepTo=tt=>pg.evaluate(tt=>{const G=__game;let n=0;while(G.story&&G.story.map&&G.story.mt<tt&&n++<2000)G.step(1/60);G.render();},tt);
    for(const tt of [0.9,2.6,4.5,5.6]){await stepTo(tt);await t.shot(pg,'interlude_'+String(tt).replace('.','_'));}
    t.ok((await st(pg)).map,'the interlude is still up at 5.6 s');
    await t.act(pg,'pause');
    const mt0=(await st(pg)).mt;await t.step(pg,60);await t.shot(pg,'interlude_paused');
    const mt1=(await st(pg)).mt;t.ok(mt0===mt1&&await pg.evaluate(()=>__game.paused),'pause holds the interlude clock ('+mt0+' → '+mt1+')');
    await t.act(pg,'start');t.ok(await pg.evaluate(()=>!__game.paused),'confirm resumes');
    await t.act(pg,'start');const adv=await st(pg);t.ok(adv.map&&adv.out>=0,'confirm at the last beat starts the ink-out '+JSON.stringify(adv));
    await t.step(pg,60);
    const fin=await pg.evaluate(()=>({mode:__game.mode,ch:__game.worldCh,banner:__game.banner&&__game.banner.t,story:!!__game.story}));
    t.ok(fin.mode==='play'&&fin.ch===2&&!fin.story&&!!fin.banner,'the interlude ends in 竹海寒寺 with its banner '+JSON.stringify(fin));
    await t.step(pg,30);await t.shot(pg,'interlude_next');
    t.ok(await pg.evaluate(()=>localStorage.getItem('gunpo-save'))===save1,'the interlude does not touch the save');
    await t.reload(pg,{wait:800});await key(pg,'Enter');await pg.waitForTimeout(400);
    const cont=await pg.evaluate(()=>({mode:__game.mode,ch:__game.worldCh,story:!!__game.story}));
    t.ok(cont.mode==='play'&&cont.ch===2&&!cont.story,'繼續旅程 goes straight to chapter 2 (no replay) '+JSON.stringify(cont));}

  t.section('山河圖 tab in four save states (keyboard) and the pause map');
  {const pg=await t.page(H.DESKTOP,{tag:'map tab'});
    for(const [name,S] of Object.entries(STATES)){
      await t.boot(pg,withTut(S),{wait:900});
      const li=(await pg.evaluate(()=>__game.mainLabels)).findIndex(l=>l.startsWith('百妖錄'));
      for(let i=0;i<li;i++)await key(pg,'ArrowDown');await key(pg,'Enter');await pg.waitForTimeout(150);
      await key(pg,'ArrowLeft');await pg.waitForTimeout(1500);
      const r=await pg.evaluate(()=>{const s=__game.mapState();return{tab:__game.loreTab,sel:__game.mapSel,cur:s.cur,prog:s.prog,ng:s.ng,open:s.open};});
      const w=WANT[name];
      t.ok(r.tab===4&&r.sel===w.sel&&r.cur===w.cur&&r.ng===w.ng&&r.open===w.open&&(name!=='mid'||r.prog>0),name+': ← from 百妖錄 wraps to 山河圖 with the right place and progress '+JSON.stringify(r));
      await t.shot(pg,'tab_'+name);
      const s1=await pg.evaluate(()=>__game.mapSel);await key(pg,'ArrowDown');await pg.waitForTimeout(200);
      t.ok(await pg.evaluate(()=>__game.mapSel)!==s1,name+': ↓ moves the selection');
      await key(pg,'Escape');await pg.waitForTimeout(100);t.ok(await pg.evaluate(()=>__game.titleSub)==='main',name+': Esc back to the title');}
    await t.boot(pg,withTut(STATES.mid),{wait:900});await key(pg,'Enter');await pg.waitForTimeout(1200);
    await pg.evaluate(()=>{__game.P.x=1600;});await pg.waitForTimeout(300);
    await key(pg,'Escape');await pg.waitForTimeout(300);
    await key(pg,'KeyF');await pg.waitForTimeout(400);
    t.ok(await pg.evaluate(()=>__game.mapPause&&__game.mapSel===2),'pause → F opens the map on the current chapter');await t.shot(pg,'pausemap');
    await key(pg,'KeyS');await pg.waitForTimeout(100);await key(pg,'Escape');await pg.waitForTimeout(100);
    t.ok(await pg.evaluate(()=>!__game.mapPause&&__game.paused),'Esc closes the map back to the pause menu');
    await key(pg,'Escape');await pg.waitForTimeout(100);t.ok(await pg.evaluate(()=>!__game.paused),'Esc again resumes');}

  t.section('山河圖 tab on a phone (taps)');
  {const pg=await t.page(H.PHONE,{tag:'map phone'});
    for(const name of ['mid','shade']){
      await t.boot(pg,withTut(STATES[name]),{wait:900});
      await pg.evaluate(()=>{const i=__game.mainLabels.findIndex(l=>l.startsWith('百妖錄'));__game.render();const h=__game.hitRects.find(h=>h.tag==='title'+i);h.act();});
      await pg.waitForTimeout(200);
      const tab=(await t.hitRects(pg,'h.y===28&&h.x>600'))[0];t.ok(!!tab,name+': the 山河圖 tab is tappable');
      if(tab)await t.tapGame(pg,tab.x+tab.w/2,tab.y+tab.h/2,1200);
      t.ok(await pg.evaluate(()=>__game.loreTab)===4,name+': tap opens the 山河圖 tab');await t.shot(pg,'phone_'+name);
      await t.tapGame(pg,36+772*.625,112+(376-30)*.625,300);
      t.ok(await pg.evaluate(()=>__game.mapSel)===3,name+': tapping 焚天谷 on the map selects it');}}

});
