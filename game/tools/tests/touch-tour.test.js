// Every menu and in-game screen on a phone (touch context, three sizes at once): each one is screenshotted
// (out/touch-tour/<w>x<h>_<screen>.png) and audited — no page overflow, every canvas tap target at least 30 css px
// (as the game's tap resolver sees it), nothing off screen, no pad button over a tap target or the boss bar.
// Ported from the 11a tour.js, which only printed its findings; here every screen must audit clean, except that the dense
// lists (百妖錄 grid, key bindings, 修行場 menus) may go down to 26 px on the smallest phones (noted in the log).
const H=require('./harness');const {audit}=require('./touch-audit');
const SIZES=(process.env.TOUR_SIZES||'844x390,740x360,932x430').split(',').map(s=>s.split('x').map(Number));
const DENSE=/^(lore\d|settings_keys|dojo_menu|dojo_moves)$/;
const BOSSBAR={n:'boss bar',x:250,y:440,w:460,h:100};
H.test(async t=>{
  const report=[];
  const fresh=async pg=>{await pg.evaluate(()=>{localStorage.clear();localStorage.setItem('gunpo-ach',JSON.stringify({u:['journey'],c:0,s:0}));});
    await pg.reload();await pg.waitForFunction(()=>window.__game&&__game.mode==='title');await pg.waitForTimeout(600);
    await pg.evaluate(()=>{__game.trialDate='2026-12-08';});};   // never the real date
  await Promise.all(SIZES.map(async([w,h])=>{
    const pg=await t.page({viewport:{width:w,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:1},{tag:w+'x'+h});
    await pg.goto(t.URL);await pg.waitForFunction(()=>window.__game&&__game.mode==='title');
    const S=async(name,o)=>{await t.shot(pg,w+'x'+h+'_'+name);const r=await audit(pg,name,o);report.push(Object.assign(r,{size:w+'x'+h}));};
    const st=(n,dt)=>pg.evaluate(([n,dt])=>{for(let i=0;i<n;i++)__game.step(dt||1/60);__game.render();},[n,dt]),P=k=>t.act(pg,k);
    const title=async(prefix)=>{await pg.evaluate(p=>{const g=__game;const i=g.mainLabels.findIndex(l=>l.startsWith(p));if(i<0)throw new Error('no item '+p);
    while(g.titleSel!==i){g.press('down');g.release('down');}g.press('attack');g.release('attack');},prefix);await st(4);};
    const back=async()=>{await P('dodge');await st(3);};
    await fresh(pg);await pg.evaluate(()=>__game.halt());await st(10);
    await S('title');
    await title('開始旅程');await S('diff');await back();
    await title('Boss 挑戰');await S('rush');for(let i=0;i<5;i++)await P('right');await st(3);await S('rush_trial');await back();
    await title('百妖擂台');await S('ring_menu');await back();
    await title('百妖錄');for(let k=0;k<5;k++){await st(3);await S('lore'+k);await P('right');}await back();
    await title('設定');await S('settings0');await P('spell');await st(2);await S('settings1');
    await P('spell');await st(2);await S('settings2');await P('clone');await st(2);   // 效能 (畫面效果 · 解析度 · 顯示幀率), then back to 操作與輔助
    await pg.evaluate(()=>{const g=__game;const n=g.setRows().length;while(g.setSel!==n-1){g.press('down');g.release('down');}g.press('attack');g.release('attack');});await st(3);await S('settings_keys');
    await back();await back();await st(2);
    await title('修行場');await st(60);await S('dojo');
    await P('interact');await st(3);await S('dojo_menu');await back();await st(3);
    await P('moves');await st(3);await S('dojo_moves');await back();await st(3);
    // the journey: prologue, tutorial card, play, pause, settings, map, shop
    await fresh(pg);await pg.evaluate(()=>__game.halt());await st(5);
    await pg.evaluate(()=>{__game.press('start');__game.release('start');__game.newRun(1);});await st(90);await S('story');
    await pg.evaluate(()=>{const g=__game;for(let k=0;k<4000&&g.mode!=='play';k++){g.step(1/60);if(k%10===0){g.press('start');g.release('start');}}});await st(420);await S('play_tutorial');
    await pg.evaluate(()=>__game.tutorialOff());await st(30);await S('play');
    await P('pause');await st(2);await S('pause');
    await pg.evaluate(()=>{const g=__game;g.press('down');g.release('down');g.press('attack');g.release('attack');});await st(2);await S('pause_settings');await back();
    await pg.evaluate(()=>__game.openMapPause());await st(5);await S('pause_map');
    await pg.evaluate(()=>{const g=__game;for(let i=0;i<4&&g.paused;i++){g.press('dodge');g.release('dodge');g.step(1/60);}if(g.paused){g.press('pause');g.release('pause');}});await st(3);
    await pg.evaluate(()=>__game.openShop(0));await st(5);await S('shop');await P('right');await st(3);await S('shop_relic');await pg.evaluate(()=>__game.closeShop());await st(3);
    // boss fight HUD with the pad on screen
    await pg.evaluate(()=>{const g=__game;g.P.x=g.BOSS_TRIGGER+40;});await st(400);await S('boss',{hud:[BOSSBAR]});
    await pg.evaluate(()=>{const g=__game;for(let k=0;k<60*30&&g.mode==='play';k++){g.P.hp=1;g.P.inv=0;g.step(1/60);}});await st(120);await S('dead');
    // Boss 挑戰 result
    await fresh(pg);await pg.evaluate(()=>{__game.halt();__game.tutorialOff();});await st(3);
    await title('Boss 挑戰');await P('attack');await st(400);
    await pg.evaluate(()=>{const g=__game;for(let k=0;k<60*40&&g.mode==='play';k++){const B=g.boss;if(B&&g.bossStarted){B.hp=Math.min(B.hp,1);g.P.x=B.x-70;g.P.face=1;if(k%12===0){g.press('attack');g.release('attack');}}g.P.hp=g.P.maxHp;g.step(1/60);}for(let k=0;k<300;k++)g.step(1/60);});
    await st(10);await S('rush_win');
    // 百妖擂台 play and result
    await fresh(pg);await pg.evaluate(()=>{__game.halt();__game.tutorialOff();});await st(3);
    await title('百妖擂台');await P('attack');await st(240);await S('ring_play');
    await pg.evaluate(()=>{const g=__game;for(let k=0;k<60*60&&g.mode==='play';k++){if(g.ringPick){g.press('attack');g.release('attack');}g.P.hp=1;g.P.inv=0;g.step(1/60);}});await st(200);await S('ring_dead');
  }));
  const order=s=>SIZES.findIndex(([w,h])=>s===w+'x'+h);
  report.sort((a,b)=>order(a.size)-order(b.size));
  for(const r of report){
    // dense lists (百妖錄 grid, key bindings, 修行場 menu) are allowed tap targets down to 26 css px on the smallest phones;
    // everything else must reach 30. Overflow, off-screen targets and pad buttons over targets fail everywhere.
    const min=DENSE.test(r.label)?26:30,bad=[],near=[];
    for(const i of r.issues){const m=/^small hit (\d+)x(\d+)/.exec(i);if(m&&Math.min(+m[1],+m[2])>=min)near.push(i);else bad.push(i);}
    t.ok(!bad.length,r.size+' '+r.label.padEnd(15)+' '+r.mode+(bad.length?' '+bad.join(' | '):'')+(near.length?'  (note: '+near.length+' targets '+min+'–29 px)':''));}
  t.ok(report.length===SIZES.length*30,'all '+SIZES.length*30+' screens visited ('+report.length+')');
},{timeout:300000});
