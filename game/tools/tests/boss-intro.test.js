// 13b 演出: boss entrances (bossIn), the 頭目 beat, the finishing shot (finShot) and the 怒變 arenas.
//   * the first meeting plays the whole entrance: bounded (≈2.1–2.4 s of hold), not skippable, the player stands and cannot be hurt
//     or act, the boss's 'intro' clock does not run and it has no hitbox; then the card is up and the boss starts as before;
//   * the seen flag (gunpo-intro) persists; once seen, an attack / confirm press skips it — keyboard, gamepad and a tap — and the
//     press is swallowed (no swing comes out); Boss 挑戰 plays the short cut once seen, 心猿 met fresh in 挑戰 plays it whole;
//   * a corrupt gunpo-intro reads as "nothing seen" and is rewritten valid;
//   * __game.skipIntro restores the instant start;
//   * the killing blow: the finishing shot (≈0.7 s real time) over the slow motion, then the collapse and the chapter clear as before;
//     減少閃光 drops its light edge, 畫面效果 低 its spatter;
//   * a 頭目's 'intro' still lasts 1.5 s; the 怒變 arena change lasts while the boss stands; no NaN anywhere.
// Frame sequences (desktop 960×540 and phone 844×390) land in out/boss-intro/.
'use strict';
const H=require('./harness');
const HINTS=JSON.stringify(['air','spell','clone','focus','shrine','dodge','heal','counter','heavy','pango','shield','pine','archer','bat','imp','brute','bell','ash','parasol','beetle','crane','thrust','pole','spirit','wolf','golem','shade','toad','axeman','hanba']);
const BASE={'gunpo-ach':JSON.stringify({u:['journey'],c:0,s:0}),'gunpo-tutorial':'done','gunpo-hints':HINTS};
const save=(ch,o)=>JSON.stringify(Object.assign({diff:1,ch,ng:0,up:{},ess:0,elapsed:0,stats:{hits:0,perfect:0,deaths:0,counters:0},cp:'shrine',subs:14},o||{}));
H.test(async t=>{
  const E=(pg,f,a)=>pg.evaluate(f,a);
  const open=async(st,ctx,o)=>{const pg=await t.page(ctx,o);await t.boot(pg,Object.assign({},BASE,st),{halt:true});return pg;};
  // continue the journey from the save, then walk into the boss arena (or, sub: true, stand before the 頭目)
  const story=(pg,sub)=>E(pg,sub=>{const g=__game;g.press('start');g.release('start');for(let i=0;i<600&&g.mode!=='play';i++){g.step(1/60);if(i%20==0){g.press('start');g.release('start');}}
    for(let i=0;i<30;i++)g.step(1/60);
    if(sub){const e=g.sub.e;g.enemies.forEach(o=>{if(o!==e)o.dead=true;});g.P.x=g.SUB_AT.trig-200;g.step(1/60);return g.mode;}
    g.enemies.forEach(e=>e.dead=true);g.P.x=g.BOSS_TRIGGER+2;g.step(1/60);return g.mode;},!!sub);
  const rush=(pg,c)=>E(pg,c=>{const g=__game,tap=k=>{g.press(k);g.release(k);};
    for(let i=0;i<8&&g.titleSub!=='rush';i++){if(g.titleSub!=='main')tap('dodge');tap('down');tap('start');}
    for(let i=0;i<6&&g.rushSel!==c-1;i++)tap('right');for(let i=0;i<4&&g.diffSel!==1;i++)tap('down');tap('start');for(let i=0;i<2;i++)g.step(1/60);return g.mode==='play'&&g.worldCh===c;},c);
  const shots=async(pg,tag,times,from)=>{let tt=from||0;for(const s of times){await E(pg,n=>{for(let i=0;i<n;i++)__game.step(1/60);__game.render();},Math.round((s-tt)*60));tt=s;await t.shot(pg,tag+'-'+s.toFixed(2));}};
  const holdRun=(pg,mash=true)=>E(pg,mash=>{const g=__game,B=g.boss,hp=g.P.hp,b0=g.bossIn;let frames=0,hurt=0,clock=0,hits=0,acted=0,nan=0,skipped=0;
    while(g.bossIn&&frames<600){if(mash&&frames%7===0)for(const k of ['attack','heavy','jump','start']){g.press(k);g.release(k);}
      if(frames>2&&!g.bossIn)skipped=1;g.step(1/60);frames++;g.render();
      if(g.P.hp!==hp)hurt++;if(g.bossIn&&(B.state!=='intro'||B.t!==0))clock++;if(g.enemyHit(B))hits++;if(g.P.state!=='idle')acted++;
      const c=g.camZoom();if(![g.camX,c.z,c.fx,c.fy,g.P.x,B.x].every(Number.isFinite))nan++;}
    let start=0;for(;start<240&&B.state==='intro';start++){g.P.inv=9;g.step(1/60);}
    return{b0,frames,hurt,clock,hits,acted,nan,cine:!!g.cine,start,seen:localStorage.getItem('gunpo-intro')};},mash);

  t.section('first meeting (蒼牙狼王): the whole entrance, bounded, not skippable, nothing can act');
  {const pg=await open({'gunpo-save':save(1)});await story(pg);
    const r=await holdRun(pg);
    t.ok(r.b0&&!r.b0.short&&!r.b0.skip&&r.b0.ch===1,'the full entrance starts, not skippable '+JSON.stringify(r.b0));
    t.ok(r.frames>=110&&r.frames<=150,'it holds '+(r.frames/60).toFixed(2)+' s (presses during it did not end it)');
    t.ok(!r.hurt&&!r.acted&&!r.clock&&!r.hits,'player unhurt and unable to act, the boss\'s clock still and no hitbox '+JSON.stringify({hurt:r.hurt,acted:r.acted,clock:r.clock,hits:r.hits}));
    t.ok(r.cine&&r.start>=90&&r.start<=110,'then the name card is up and the boss leaves its intro '+(r.start/60).toFixed(2)+' s later, as before');
    let seen=null;try{seen=JSON.parse(r.seen);}catch(e){}t.ok(seen&&seen.boss1===1,'gunpo-intro remembers it: '+r.seen);
    t.ok(!r.nan,'no NaN in the camera or the fighters');
    await t.reload(pg,{halt:true});t.ok(await E(pg,()=>__game.introSeen().boss1===1),'the seen flag survives a reload');}

  t.section('seen: an attack / confirm press skips it (keyboard, gamepad, tap), the press is swallowed');
  for(const how of ['kb','pad','touch']){
    const pg=await open({'gunpo-save':save(1),'gunpo-intro':'{"boss1":1}'},how==='touch'?H.TOUCH:undefined,{pad:how==='pad'});await story(pg);
    const b=await E(pg,()=>{for(let i=0;i<20;i++)__game.step(1/60);__game.render();return __game.bossIn;});
    t.ok(b&&b.skip&&!b.short,how+': story, seen → whole entrance offered with a skip '+JSON.stringify(b));
    if(how==='kb'){await pg.keyboard.press('j');}
    else if(how==='pad'){await E(pg,()=>{__pad.buttons[2].pressed=true;__pad.buttons[2].value=1;__game.step(1/60);__pad.buttons[2].pressed=false;__pad.buttons[2].value=0;});}
    else await t.tapGame(pg,480,270,50);
    const r=await E(pg,()=>{const g=__game;g.step(1/60);const a={bi:!!g.bossIn,cine:!!g.cine,st:g.boss.state};for(let i=0;i<6;i++)g.step(1/60);a.ps=g.P.state;return a;});
    t.ok(!r.bi&&r.cine&&r.st==='intro'&&r.ps==='idle',how+': skipped — the card is up, the boss in its intro, no swing came out '+JSON.stringify(r));}

  t.section('Boss 挑戰: the short cut once seen; 心猿 met fresh plays its whole entrance');
  {const pg=await open({'gunpo-intro':'{"boss1":1,"boss2":1,"boss3":1,"boss4":1}'});t.ok(await rush(pg,1),'Boss 挑戰 1 entered');
    const r=await holdRun(pg,false);t.ok(r.b0&&r.b0.short&&r.b0.end-r.b0.t0<=1.01&&r.frames>=45&&r.frames<=56,'short cut: '+(r.frames/60).toFixed(2)+' s '+JSON.stringify(r.b0));
    t.ok(!r.hurt&&!r.clock&&!r.hits&&!r.nan,'safe and still during it too');}
  {const pg=await open({});t.ok(await rush(pg,4),'Boss 挑戰 4 (心猿) entered with nothing seen');
    const b=await E(pg,()=>__game.bossIn);t.ok(b&&!b.short&&!b.skip,'心猿 plays its whole entrance the first time '+JSON.stringify(b));
    await shots(pg,'desk-boss4',[.3,.8,1.2,1.6,2.2,3.0]);}

  t.section('a corrupt gunpo-intro reads as nothing seen and is rewritten');
  for(const bad of ['{bad','[1,2]','"x"','null']){const pg=await open({'gunpo-save':save(2),'gunpo-intro':bad});await story(pg);
    const r=await holdRun(pg);let v=null;try{v=JSON.parse(r.seen);}catch(e){}
    t.ok(r.b0&&!r.b0.skip&&r.frames>100&&v&&v.boss2===1&&!Array.isArray(v),JSON.stringify(bad)+' → full entrance, then '+r.seen);}

  t.section('__game.skipIntro: the instant start');
  {const pg=await open({'gunpo-save':save(3)});const r=await E(pg,()=>{const g=__game;g.skipIntro=true;return 1;});await story(pg);
    const s=await E(pg,()=>({bi:__game.bossIn,cine:!!__game.cine,st:__game.boss&&__game.boss.state}));t.ok(r&&!s.bi&&s.cine&&s.st==='intro','no hold, the card at once '+JSON.stringify(s));}

  t.section('the killing blow: the finishing shot, then the collapse and the clear as before; 減少閃光 / 畫面效果 低');
  const finish=async(pg,set)=>E(pg,set=>{const g=__game;Object.assign(g.SET,set||{});g.skipIntro=true;g.enemies.forEach(e=>e.dead=true);g.P.x=g.BOSS_TRIGGER+2;g.step(1/60);for(let i=0;i<150;i++){g.P.inv=9;g.step(1/60);}
    const B=g.boss,P=g.P;B.hp=1;B.phase=2;B._rage=1;B.p2fx=1;B.said2=1;B.state='idle';B.cd=99;P.x=B.x-90;P.face=1;P.state='idle';P.t=0;g.press('attack');g.release('attack');
    for(let i=0;i<60&&B.state!=='dying';i++){B.cd=99;if(B.state!=='dying')B.state='idle';g.step(1/60);}
    const f0=g.finShot;let n=0,edge=null,spat=null,nan=0;while(g.finShot&&n<120){g.step(1/60);g.render();n++;const f=g.finShot;if(f&&f.edge!==undefined){edge=f.edge;spat=f.spat;}if(!Number.isFinite(g.camZoom().z))nan++;}
    let m=0;for(;m<60*20&&g.mode==='play';m++)g.step(1/60);
    return{f0,n,edge,spat,nan,st:B.state,mode:g.mode,after:m};},set);
  {const pg2=await open({'gunpo-save':save(1),'gunpo-intro':'{"boss1":1}'});await E(pg2,()=>{const g=__game;g.press('start');g.release('start');for(let i=0;i<600&&g.mode!=='play';i++){g.step(1/60);if(i%20==0){g.press('start');g.release('start');}}});
    const r=await finish(pg2);
    t.ok(r.f0&&r.f0.name==='蒼牙狼王'&&r.f0.t<.2,'the finishing shot starts on the blow '+JSON.stringify(r.f0));
    t.ok(r.n>=38&&r.n<=46,'it lasts '+(r.n/60).toFixed(2)+' s of real time');
    t.ok(r.edge===true&&r.spat===true,'高 / no 減少閃光: light edge and spatter drawn');
    t.ok((r.mode==='clear'||r.mode==='story')&&!r.nan,'then the collapse, the dissolve and the chapter clear as before ('+r.mode+' after '+(r.after/60).toFixed(1)+' s)');}
  {const pg=await open({'gunpo-save':save(1),'gunpo-intro':'{"boss1":1}'});await E(pg,()=>{const g=__game;g.press('start');g.release('start');for(let i=0;i<600&&g.mode!=='play';i++){g.step(1/60);if(i%20==0){g.press('start');g.release('start');}}});
    const r=await finish(pg,{flash:true,fx:false});t.ok(r.f0&&r.edge===false&&r.spat===false&&(r.mode==='clear'||r.mode==='story'),'減少閃光 + 低: no light edge, no spatter, same flow '+JSON.stringify({edge:r.edge,spat:r.spat,mode:r.mode}));}

  t.section('頭目: the beat rides the unchanged 1.5 s intro');
  for(const ch of [1,2,3]){const pg=await open({'gunpo-save':save(ch,{cp:'mid',subs:0})});await story(pg,true);
    const r=await E(pg,()=>{const g=__game,e=g.sub.e,hp=g.P.hp;g.render();const lair=e.state;g.P.x=g.SUB_AT.trig+5;g.step(1/60);let n=0,hurt=0;
      while(e.state==='intro'&&n<200){g.step(1/60);g.render();n++;if(g.P.hp<hp)hurt++;}return{lair,n,hurt,st:e.state,bin:!!e._bin,cine:!!g.cine};});
    t.ok(r.lair==='lair'&&r.n>=88&&r.n<=92&&!r.hurt&&r.bin&&r.st!=='intro',['','斷斧樵','寒潭蟾','涸河魃'][ch]+': intro '+(r.n/60).toFixed(2)+' s, beat fired, player unhurt '+JSON.stringify(r));}

  t.section('怒變: the arena change stays while the boss stands');
  for(const ch of [1,2,3]){const pg=await open({'gunpo-save':save(ch)});
    await E(pg,()=>{const g=__game;g.skipIntro=true;g.press('start');g.release('start');for(let i=0;i<600&&g.mode!=='play';i++){g.step(1/60);if(i%20==0){g.press('start');g.release('start');}}});
    const r=await E(pg,()=>{const g=__game;g.enemies.forEach(e=>e.dead=true);g.P.x=g.BOSS_TRIGGER+2;g.step(1/60);for(let i=0;i<150;i++){g.P.inv=9;g.step(1/60);}
      const B=g.boss;B.hp=B.maxHp*.45;let on=0,n=0,nan=0;for(;n<60*8;n++){g.P.inv=9;g.P.hp=g.P.maxHp;g.step(1/60);if(g.rageFx&&B.phase===2)on++;if(n%30===0){g.render();if(!Number.isFinite(g.camZoom().z))nan++;}}
      g.P.x=(g.arena.l+B.x)/2;B.x=Math.min(B.x,g.arena.r-200);for(let i=0;i<40;i++){g.P.inv=9;g.step(1/60);}g.render();return{on,n,nan};});
    t.ok(r.on>60*6&&!r.nan,'ch '+ch+': rageFx (the changed arena) on for '+(r.on/60).toFixed(1)+' s of 8');await t.shot(pg,'desk-p2-'+ch);}

  t.section('frame sequences: every entrance, every 頭目 beat, a finishing shot, desktop and phone');
  for(const [dev,ctx] of [['desk',undefined],['phone',H.TOUCH]]){
    for(const ch of [1,2,3]){const pg=await open({'gunpo-save':save(ch)},ctx);await story(pg);await shots(pg,dev+'-boss'+ch,[.3,.8,1.2,1.6,2.2,3.0]);await pg.close();}
    if(dev==='phone'){const pg=await open({},ctx);await rush(pg,4);await shots(pg,dev+'-boss4',[.3,1.0,1.6,2.4]);await pg.close();}
    for(const ch of [1,2,3]){const pg=await open({'gunpo-save':save(ch,{cp:'mid',subs:0})},ctx);await story(pg,true);await E(pg,()=>__game.render());await t.shot(pg,dev+'-sub'+ch+'-lair');
      await E(pg,()=>{__game.P.x=__game.SUB_AT.trig+5;__game.step(1/60);});await shots(pg,dev+'-sub'+ch,[.1,.3,.6,1.2]);await pg.close();}
    {const pg=await open({'gunpo-save':save(2),'gunpo-intro':'{"boss2":1}'},ctx);await E(pg,()=>{const g=__game;g.press('start');g.release('start');for(let i=0;i<600&&g.mode!=='play';i++){g.step(1/60);if(i%20==0){g.press('start');g.release('start');}}});
      await E(pg,()=>{const g=__game;g.skipIntro=true;g.enemies.forEach(e=>e.dead=true);g.P.x=g.BOSS_TRIGGER+2;g.step(1/60);for(let i=0;i<200;i++){g.P.inv=9;g.step(1/60);}
        const B=g.boss,P=g.P;B.hp=1;B.phase=2;B._rage=1;B.p2fx=1;B.said2=1;B.y=g.GROUND;B.state='idle';B.cd=99;P.x=B.x-90;P.face=1;P.state='idle';P.t=0;g.press('attack');g.release('attack');
        for(let i=0;i<60&&B.state!=='dying';i++){B.cd=99;B.y=g.GROUND;if(B.state!=='dying')B.state='idle';g.step(1/60);}});
      await shots(pg,dev+'-fin2',[.1,.25,.4,.6]);await pg.close();}}
});
