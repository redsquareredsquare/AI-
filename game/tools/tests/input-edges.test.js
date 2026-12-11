// Input edge cases from the 1.0 final QA: a stray tap on the 旅程回顧, a key held while the window loses focus,
// a direction held through pause → resume (gamepad stick), unplugging the gamepad mid-fight, and the 切換精魄 hint.
'use strict';
const H=require('./harness');
const steps=(pg,n)=>pg.evaluate(n=>{for(let i=0;i<n;i++)__game.step(1/60);__game.render();},n);
const HINTS_SEEN=['air','spell','clone','focus','shrine','dodge','heal','counter','heavy','pango','shield','pine','archer','bat','imp','brute','bell','ash','parasol','beetle','crane'];
H.test(async t=>{
  // ---- 旅程回顧: a tap / click off the 下一步 list keeps it open ----
  t.section('旅程回顧 stray tap');
  for(const phone of [true,false]){const tag=phone?'touch':'mouse';
    const pg=await t.page(phone?H.TOUCH:H.DESKTOP,{tag:'journey-'+tag});
    await t.boot(pg,{'gunpo-tutorial':'done','gunpo-save':{diff:1,ch:3,ng:0,up:{},ess:10,elapsed:2400,stats:{hits:1500,perfect:30,deaths:4,counters:12,taken:150},cp:'shrine'}},{halt:true});
    await pg.evaluate(()=>{const g=__game;g.press('start');g.release('start');for(let i=0;i<30;i++)g.step(1/60);g.startBoss();for(let i=0;i<120;i++)g.step(1/60);
      const B=g.boss;B.hp=0;B.state='dying';B.t=0;for(let i=0;i<60*12&&g.mode!=='story';i++)g.step(1/60);
      g.press('dodge');g.release('dodge');g.press('dodge');g.release('dodge');for(let i=0;i<60*4;i++)g.step(1/60);g.render();});
    const before=await pg.evaluate(()=>({mode:__game.mode,j:!!__game.journey}));
    t.ok(before.mode==='win'&&before.j,tag+': on the 旅程回顧 ('+before.mode+')');
    const r=await t.canvasBox(pg);const x=r.l+200/960*r.w,y=r.t+240/540*r.h;   // the 總用時 number in the stats panel
    if(phone)await pg.touchscreen.tap(x,y);else await pg.mouse.click(x,y);
    await steps(pg,2);
    const after=await pg.evaluate(()=>({mode:__game.mode,j:!!__game.journey}));
    t.ok(after.mode==='win'&&after.j,tag+': a tap on the stats panel keeps the 旅程回顧 open ('+after.mode+')');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());
  }
  // ---- a key held when the window loses focus is let go ----
  t.section('focus loss');
  {const pg=await t.page(H.DESKTOP,{tag:'blur'});
    await t.boot(pg,{'gunpo-tutorial':'done','gunpo-hints':JSON.stringify(HINTS_SEEN),'gunpo-save':{diff:1,ch:1,ng:0,up:{},ess:0,elapsed:60,stats:{},cp:'start'}},{halt:true});
    await pg.evaluate(()=>{__game.lastDev='kb';__game.press('start');__game.release('start');});await steps(pg,60);
    t.ok(await pg.evaluate(()=>__game.mode)==='play','in play');
    await pg.keyboard.down('KeyD');await steps(pg,20);
    const held=await pg.evaluate(()=>__game.P.vx);
    await pg.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await steps(pg,30);const x0=await pg.evaluate(()=>__game.P.x);await steps(pg,30);const x1=await pg.evaluate(()=>__game.P.x);
    t.ok(held>0,'walking right while D is held (vx '+held.toFixed(0)+')');
    t.ok(Math.abs(x1-x0)<4,'after blur the monkey stops (moved '+(x1-x0).toFixed(1)+' px in 0.5 s)');
    await pg.keyboard.up('KeyD');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());
  }
  // ---- gamepad: stick held through pause → resume, then unplugged mid-fight (real time: pollPad runs in the rAF loop) ----
  t.section('gamepad hold / unplug');
  {const pg=await t.page(H.DESKTOP,{pad:true,tag:'pad'});
    await t.boot(pg,{'gunpo-tutorial':'done','gunpo-hints':JSON.stringify(HINTS_SEEN),'gunpo-save':{diff:1,ch:1,ng:0,up:{},ess:0,elapsed:60,stats:{},cp:'start'}});
    for(let i=0;i<40&&await pg.evaluate(()=>__game.mode)!=='play';i++){await pg.evaluate(()=>{__game.press('start');__game.release('start');});await pg.waitForTimeout(200);}
    t.ok(await pg.evaluate(()=>__game.mode)==='play','in play');
    await pg.waitForTimeout(600);
    const X=()=>pg.evaluate(()=>__game.P.x);
    const start=async()=>{await pg.evaluate(()=>{window.__pad.buttons[9].pressed=true;});await pg.waitForTimeout(120);await pg.evaluate(()=>{window.__pad.buttons[9].pressed=false;});await pg.waitForTimeout(200);};
    await pg.evaluate(()=>{window.__pad.axes[0]=1;});await pg.waitForTimeout(300);
    await start();const p1=await pg.evaluate(()=>__game.paused);
    await start();const p2=await pg.evaluate(()=>__game.paused);
    const c=await X();await pg.waitForTimeout(500);const d=await X();
    t.ok(p1&&!p2,'Start pauses and resumes ('+p1+' → '+p2+')');
    t.ok(d-c>30,'the stick held through pause → resume keeps walking (moved '+(d-c).toFixed(0)+')');
    await pg.evaluate(()=>{navigator.getGamepads=()=>[null];window.dispatchEvent(new Event('gamepaddisconnected'));});await pg.waitForTimeout(400);
    const e=await pg.evaluate(()=>({paused:__game.paused,x:__game.P.x}));await pg.waitForTimeout(400);const f=await X();
    t.ok(e.paused,'unplugging the pad mid-fight pauses');
    t.ok(Math.abs(f-e.x)<4,'unplugging releases the stick (moved '+(f-e.x).toFixed(1)+')');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());
  }
  // ---- 第三回 (two 精魄 owned): the switching hint shows once, with the device's key ----
  t.section('切換精魄 hint');
  for(const [dev,ctx,key] of [['kb',H.DESKTOP,'U'],['touch',H.TOUCH,'魄']]){
    const pg=await t.page(ctx,{tag:'spirit-'+dev});
    await t.boot(pg,{'gunpo-tutorial':'done','gunpo-hints':JSON.stringify(HINTS_SEEN.concat('spirit')),'gunpo-save':{diff:1,ch:3,ng:0,up:{},ess:0,elapsed:600,stats:{},cp:'start'}},{halt:true});
    if(dev==='kb')await pg.evaluate(()=>{__game.lastDev='kb';});
    await pg.evaluate(()=>{__game.press('start');__game.release('start');});
    const seen=[];for(let i=0;i<40;i++){await steps(pg,30);const h=await pg.evaluate(()=>__game.hintMsg);if(h&&!seen.includes(h))seen.push(h);}
    t.ok(seen.some(s=>/切換/.test(s)&&s.includes(key)),dev+': 第三回 teaches 切換精魄 with '+key+' '+JSON.stringify(seen));
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());
  }
},{timeout:240000});
