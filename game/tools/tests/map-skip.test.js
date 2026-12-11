// 山河圖 interlude skips in real time: Esc pauses it and L (dodge) skips from the pause, back (Shift) skips, a long press of Enter
// skips (≈0.9 s of game time; held 1.8 s so a loaded machine still gets there), taps advance it beat by beat on a phone, and it
// skips with 畫面效果 低 too. Each case kills the wolf king for real first and starts the interlude from the clear screen.
'use strict';
const H=require('./harness');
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

  t.section('real-time skips: Esc → pause → L, back (Shift), long-press Enter, phone taps, 畫面效果 低');
  for(const how of ['esc','back','hold','tap','fxlow']){
    const pg=await t.page(how==='tap'?H.PHONE:H.DESKTOP,{tag:'skip '+how});
    const S={'gunpo-tutorial':'done'};if(how==='fxlow')S['gunpo-fx']='0';
    await t.boot(pg,S,{wait:800});
    await pg.evaluate(()=>__game.newRun(0));await pg.waitForTimeout(200);await t.act(pg,'pause');await pg.waitForTimeout(800);
    await killBoss(pg,false);await pg.waitForTimeout(2500);
    // the clear screen takes input after 2 s of game time, which can lag the wall clock on a loaded machine: press until the map is up
    for(let i=0;i<24&&!(await st(pg)).map;i++){if(how==='tap')await t.tapGame(pg,480,300,0);else await key(pg,'Enter');await pg.waitForTimeout(300);}
    const s0=await st(pg);t.ok(s0.map,how+': the interlude starts '+JSON.stringify(s0));
    const t0=Date.now();
    if(how==='esc'){await key(pg,'Escape');await pg.waitForTimeout(400);const p=await pg.evaluate(()=>__game.paused),s=await st(pg);t.ok(p&&s.map,'esc: Esc pauses the interlude');await key(pg,'KeyL');}
    else if(how==='back')await key(pg,'ShiftLeft');
    else if(how==='hold'){await pg.keyboard.down('Enter');await pg.waitForTimeout(1800);await pg.keyboard.up('Enter');}
    else if(how==='tap'){await pg.waitForTimeout(1200);await t.shot(pg,'phone_trip1');const a=(await st(pg)).mt;await t.tapGame(pg,480,300);const b=await st(pg);
      t.ok(b.map&&b.mt>a,'tap: a tap advances the interlude one beat ('+a+' → '+b.mt+')');await pg.waitForTimeout(2600);await t.tapGame(pg,480,300);
      await pg.waitForTimeout(1600);for(let i=0;i<6&&(await st(pg)).map;i++){await t.tapGame(pg,480,300,700);}}
    else if(how==='fxlow'){await pg.waitForTimeout(3000);await t.shot(pg,'fxlow_trip');await key(pg,'KeyL');}
    await pg.waitForTimeout(900);
    const end=await st(pg),ch=await pg.evaluate(()=>__game.worldCh);
    t.ok(!end.map&&end.mode==='play'&&ch===2,how+': the interlude ends in chapter 2 ('+(Date.now()-t0)+' ms) '+JSON.stringify(end));}
});
