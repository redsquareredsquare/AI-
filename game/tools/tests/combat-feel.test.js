// 手感 (task 12b): the three 收招 from light 1 / 2 / 3 on keyboard, gamepad stub and touch (a tap; a hold is still light → 蓄力,
// down + heavy still 戳棍, 蓄力方式「切換」), the 迴身掃 window after a dodge (識破 still counters), boss recoil that never moves
// the boss or its hitbox (all four bosses, the 二周目 forms), 棍勢-level heavy feel under 頓格 / 減少閃光 / 畫面震動, and the hit ink
// under 畫面效果 高 / 低; 13a: the inverted-ink impact frame only on 勢 2–3 / 收招 / 反擊 (低 / 減少閃光 variants), the directional
// shake, the eased hitstop tail costing the same time, small-foe flinch / launch / wall bounce drawn only, the final-blow slow
// motion (妖王 and the last of a band) returning to timeScale 1. Halted pages stepped with __game.step.
'use strict';
const H=require('./harness');
const fs=require('fs');
const HINTS=JSON.stringify(['air','spell','clone','focus','shrine','dodge','heal','counter','heavy','pango','shield','pine','archer','bat','imp','brute','bell','ash','parasol','beetle','crane','thrust','pole','spirit']);
const BASE={'gunpo-tutorial':'done','gunpo-hints':HINTS};
H.test(async t=>{
  const E=(pg,f,a)=>pg.evaluate(f,a);
  const steps=(pg,n)=>E(pg,n=>{for(let i=0;i<n;i++)__game.step(1/60);__game.render();},n);
  const until=(pg,src,max)=>E(pg,([src,max])=>{const f=new Function('g','return '+src);for(let i=0;i<max;i++){if(f(__game))return i;__game.step(1/60);}return -1;},[src,max]);
  const dojo=async(pg)=>{await E(pg,()=>{__game.startDojo();for(let i=0;i<60*4;i++)__game.step(1/60);});};
  const toDummy=(pg,gap)=>E(pg,gap=>{const g=__game,d=g.enemies.find(e=>e.type==='dummy'),P=g.P;P.x=d.x-gap;P.face=1;P.vx=0;P.st=P.maxSt;P.exhaust=false;P.state='idle';P.t=0;P.focus=3;P.counterT=0;
    for(const k of ['attack','heavy','dodge','down','left','right'])g.release(k);for(let i=0;i<20;i++)g.step(1/60);g.render();},gap||90);   // render: the touch pad shows once play is drawn
  // light ×n then heavy, through the device's own inputs; returns the state the swing turned into
  async function combo(pg,n,light,heavy){
    await light();for(let j=1;j<n;j++){await steps(pg,10);await light();await until(pg,'g.P.state==="attack"&&g.P.combo==='+j,40);}
    const c=await E(pg,()=>__game.P.combo);await steps(pg,3);await heavy();
    await until(pg,'g.P.state!=="attack"',60);
    const r=await E(pg,()=>({s:__game.P.state,fin:__game.P.fin}));
    await until(pg,'g.P.state==="idle"',90);await steps(pg,4);
    return Object.assign(r,{combo:c,label:await E(pg,()=>__game.dojo.st.lastLabel)});}
  const NAMES=['撩雲','震岳','貫虹'];

  // ---------- 1. keyboard ----------
  t.section('收招 on the keyboard');
  {const pg=await t.page(H.DESKTOP,{tag:'kb'});await t.boot(pg,BASE,{halt:true});await dojo(pg);
    const J=()=>pg.keyboard.press('KeyJ'),K=()=>pg.keyboard.press('KeyK');
    for(let n=1;n<=3;n++){await toDummy(pg,n===3?170:85);const r=await combo(pg,n,J,K);
      t.ok(r.combo===n-1&&r.s==='finish'&&r.fin===n-1,'keyboard: light ×'+n+' then K → '+NAMES[n-1]+' ('+JSON.stringify(r)+')');
      t.ok(r.label.includes(NAMES[n-1]),'the dojo readout names it ('+r.label+')');}
    // hold K after light 2 → the old light → 蓄力
    await toDummy(pg,85);await J();await steps(pg,10);await J();await until(pg,'g.P.combo===1',40);await pg.keyboard.down('KeyK');
    const hold=await until(pg,'g.P.state!=="attack"',60);const hs=await E(pg,()=>({s:__game.P.state,c:__game.P.charge}));await pg.keyboard.up('KeyK');await steps(pg,40);
    t.ok(hold>=0&&hs.s==='charge'&&hs.c>=.29,'holding K after light 2 still charges with a head start ('+JSON.stringify(hs)+')');
    // light 1 then hold → charge from idle, as before (no finisher)
    await toDummy(pg,85);await J();await steps(pg,4);await pg.keyboard.down('KeyK');await until(pg,'g.P.state!=="attack"',60);
    const h1=await E(pg,()=>__game.P.state);await steps(pg,4);const h1b=await E(pg,()=>__game.P.state);await pg.keyboard.up('KeyK');await steps(pg,50);
    t.ok(h1!=='finish'&&h1b==='charge','holding K after light 1 is no finisher; the charge starts once the swing ends ('+h1+' → '+h1b+')');
    // down + K during light 2 → 戳棍 stance
    await toDummy(pg,85);await J();await steps(pg,10);await J();await until(pg,'g.P.combo===1',40);await pg.keyboard.down('KeyS');await pg.keyboard.down('KeyK');
    await until(pg,'g.P.state!=="attack"',60);const th=await E(pg,()=>__game.P.state);await pg.keyboard.up('KeyK');await pg.keyboard.up('KeyS');await steps(pg,60);
    t.ok(th==='thrustCharge','down + K after light 2 is still 戳棍 ('+th+')');
    // light 4 (the spin) + K: no finisher
    await toDummy(pg,85);for(let j=0;j<4;j++){await J();await until(pg,'g.P.combo==='+j,40);await steps(pg,8);}
    await K();await until(pg,'g.P.state!=="attack"',60);const sp=await E(pg,()=>__game.P.state);await steps(pg,40);
    t.ok(sp!=='finish','K during light 4 is no finisher ('+sp+')');
    // 蓄力方式「切換」: a tap during light 1 is the finisher and leaves no latched charge
    await E(pg,()=>{__game.SET.hold=true;});await toDummy(pg,85);
    const tg=await combo(pg,1,J,K);const after=await E(pg,()=>({s:__game.P.state,held:__game.P&&__game.P.state}));
    t.ok(tg.s==='finish'&&tg.fin===0&&after.s!=='charge','切換: light then K → 撩雲, no charge afterwards ('+tg.s+' / '+after.s+')');
    await toDummy(pg,85);await K();await steps(pg,50);const tc=await E(pg,()=>__game.P.state);await K();await steps(pg,40);
    t.ok(tc==='charge','切換: a tap from idle still starts the charge ('+tc+')');
    await E(pg,()=>{__game.SET.hold=false;});
    // 棍勢: 撩雲 builds it, 震岳 spends one, 貫虹 all
    await toDummy(pg,85);await E(pg,()=>{__game.P.focus=0;});await combo(pg,1,J,K);const f0=await E(pg,()=>__game.P.focus);
    await toDummy(pg,85);await E(pg,()=>{__game.P.focus=2.5;});await J();await steps(pg,10);await J();await until(pg,'g.P.combo===1',40);await steps(pg,3);await K();
    const f1=await E(pg,()=>{const g=__game,P=g.P;let pre=P.focus;for(let i=0;i<60&&P.state!=='finish';i++){pre=P.focus;g.step(1/60);}return{f:P.focus,pre,sp:P.spent};});await steps(pg,60);
    t.ok(f0>.3,'撩雲 builds 棍勢 (light + 撩雲 from 0: '+f0.toFixed(2)+')');
    t.ok(f1.sp===1&&Math.abs(f1.pre-f1.f-1)<.001,'震岳 spends one level ('+JSON.stringify(f1)+')');
    await t.shot(pg,'kb-done');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}

  // ---------- 2. gamepad stub ----------
  t.section('收招 on a gamepad');
  {const pg=await t.page(H.DESKTOP,{pad:true,tag:'pad'});await t.boot(pg,BASE,{halt:true});await dojo(pg);
    const btn=i=>async()=>{await E(pg,i=>{__pad.buttons[i].pressed=true;__game.step(1/60);__pad.buttons[i].pressed=false;__game.step(1/60);},i);};
    for(let n=1;n<=3;n++){await toDummy(pg,n===3?170:85);const r=await combo(pg,n,btn(2),btn(3));
      t.ok(r.combo===n-1&&r.s==='finish'&&r.fin===n-1,'pad: X ×'+n+' then Y → '+NAMES[n-1]+' ('+JSON.stringify(r)+')');}
    await toDummy(pg,85);await btn(2)();await steps(pg,10);await btn(2)();await until(pg,'g.P.combo===1',40);await E(pg,()=>{__pad.buttons[3].pressed=true;});
    await until(pg,'g.P.state!=="attack"',60);const hs=await E(pg,()=>__game.P.state);await E(pg,()=>{__pad.buttons[3].pressed=false;});await steps(pg,40);
    t.ok(hs==='charge','pad: holding Y after light 2 still charges ('+hs+')');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}

  // ---------- 3. touch ----------
  t.section('收招 on touch');
  {const pg=await t.page(H.TOUCH,{tag:'touch'});await t.boot(pg,BASE,{halt:true});await dojo(pg);
    const tapK=k=>async()=>{const b=await pg.locator('#pad .b[data-k="'+k+'"]').boundingBox();await pg.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);};
    for(let n=1;n<=3;n++){await toDummy(pg,n===3?170:85);const r=await combo(pg,n,tapK('attack'),tapK('heavy'));
      t.ok(r.combo===n-1&&r.s==='finish'&&r.fin===n-1,'touch: 棍 ×'+n+' then 重 → '+NAMES[n-1]+' ('+JSON.stringify(r)+')');}
    // 重 held and slid down after light 2: 戳棍, not a finisher
    await toDummy(pg,85);await tapK('attack')();await steps(pg,10);await tapK('attack')();await until(pg,'g.P.combo===1',40);
    const b=await pg.locator('#pad .b[data-k="heavy"]').boundingBox();const cx=b.x+b.width/2,cy=b.y+b.height/2;
    const cdp=await pg.context().newCDPSession(pg);const tp=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:cx,y,id:1}]});
    await tp('touchStart',cy);await steps(pg,2);await tp('touchMove',cy+40);await pg.waitForTimeout(50);
    await until(pg,'g.P.state!=="attack"',60);const sw=await E(pg,()=>__game.P.state);await tp('touchEnd',cy+40);await steps(pg,60);
    t.ok(sw==='thrustCharge','touch: 重 held and slid down after light 2 is 戳棍 ('+sw+')');
    await t.shot(pg,'touch-done');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}

  // ---------- 4. 迴身掃 window ----------
  t.section('迴身掃');
  {const pg=await t.page(H.DESKTOP,{tag:'dsweep'});await t.boot(pg,BASE,{halt:true});await dojo(pg);
    const tap=a=>E(pg,a=>{__game.press(a);__game.release(a);},a);
    const run=async(after)=>{await toDummy(pg,60);await tap('dodge');return E(pg,after=>{const g=__game,P=g.P;let st=null,face=null;
      for(let i=0;i<200;i++){const tt=P.state==='dodge'?P.t:-1;g.step(1/60);
        if(after.inDodge!=null&&P.state==='dodge'&&P.t>=after.inDodge&&!after.done){after.done=1;g.press('attack');g.release('attack');}
        if(after.post!=null&&P.state!=='dodge'&&!after.done){after.wait=(after.wait||0)+1/60;if(after.wait>=after.post){after.done=1;g.press('attack');g.release('attack');}}
        if(after.done&&P.state!=='dodge'&&P.state!=='idle'&&P.state!=='run'){st=P.state;face=P.face;break;}}
      const d=g.enemies.find(e=>e.type==='dummy');return{st,face,combo:P.combo,toward:Math.sign(d.x-P.x)};},after);};
    const a=await run({inDodge:.2});t.ok(a.st==='dsweep','light late in the dodge → 迴身掃 ('+a.st+')');
    t.ok(a.face===a.toward,'it turns toward the 木人 it dodged past (face '+a.face+', 木人 at '+a.toward+')');
    const a0=await run({inDodge:.02});t.ok(a0.st==='dsweep','light pressed early in the dodge is buffered → 迴身掃 ('+a0.st+')');
    const b=await run({post:.05});t.ok(b.st==='dsweep','light 0.05 s after the dodge → 迴身掃 ('+b.st+')');
    const c=await run({post:.3});t.ok(c.st==='attack'&&c.combo===0,'light 0.3 s after the dodge is light 1 ('+c.st+' '+c.combo+')');
    // 識破 still counters
    await toDummy(pg,60);await tap('dodge');const ctr=await E(pg,()=>{const g=__game,P=g.P;g.step(1/60);P.counterT=.75;P.lastAtkX=P.x+80;g.press('attack');g.release('attack');g.step(1/60);return P.state;});
    t.ok(ctr==='counter','a 識破 dodge + light is still the 反擊 ('+ctr+')');
    await steps(pg,40);
    // the sweep chains into light 2 and lands on the 木人
    await toDummy(pg,60);await tap('dodge');await steps(pg,14);await tap('attack');await until(pg,'g.P.state==="dsweep"',30);await steps(pg,8);await tap('attack');
    await until(pg,'g.P.state==="attack"',40);const ch=await E(pg,()=>({c:__game.P.combo,l:__game.dojo.st.lastLabel}));
    t.ok(ch.c===1,'light during 迴身掃 chains into light 2 (combo '+ch.c+')');t.ok(ch.l==='迴身掃'||ch.l.startsWith('輕棍'),'the 木人 records it ('+ch.l+')');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}

  // ---------- 5. boss recoil: presentation only ----------
  t.section('boss recoil');
  {const src=fs.readFileSync(t.GAME,'utf8');
    const fnOf=i=>{const head=src.lastIndexOf('\nfunction ',i);return src.slice(head+10,src.indexOf('(',head+10));};
    const code=src.replace(/\/\/[^\n]*/g,m=>' '.repeat(m.length));   // comments blanked, offsets kept
    const uses=[...code.matchAll(/\b(?:e|boss|B)\.(?:rc|stD)\b/g)].map(m=>fnOf(m.index));
    const okFns=new Set(['damageEnemy','bossRecoilHit','bossRecoil','drawBossFlash','update']);
    t.ok(uses.length>0&&uses.every(f=>okFns.has(f)),'e.rc / e.stD are only written on a hit and read by the drawing ('+[...new Set(uses)].join(', ')+')');
    const upd=code.slice(code.indexOf('\nfunction update('),code.indexOf('\n}',code.indexOf('\nfunction update('))),fade='if(e.rc&&e.rc.k>0)e.rc.k=Math.max(0,e.rc.k-dt*2.4);';
    t.ok(upd.includes(fade)&&!/\.(rc|stD)\b/.test(upd.replace(fade,'')),'update() only lets the recoil fade');}
  const DONE={'gunpo-ach':JSON.stringify({u:['journey'],c:0,s:0}),'gunpo-tutorial':'done','gunpo-hints':HINTS};
  for(const [c,ng] of [[1,0],[2,0],[3,0],[4,0],[1,1],[2,1],[3,1]]){
    const pg=await t.page(H.DESKTOP,{tag:'boss'+c+(ng?'ng':'')});await t.boot(pg,DONE,{halt:true});
    const ok=await E(pg,([c,ng])=>{const g=__game,tap=k=>{g.press(k);g.release(k);};
      for(let i=0;i<8&&g.titleSub!=='rush';i++){if(g.titleSub!=='main')tap('dodge');tap('down');tap('start');}
      if(ng&&!g.rushRec.ng)tap('heavy');if(!ng&&g.rushRec.ng)tap('heavy');
      for(let i=0;i<6&&g.rushSel!==c-1;i++)tap('right');for(let i=0;i<4&&g.diffSel!==1;i++)tap('down');tap('start');
      for(let i=0;i<60*6;i++){g.P.inv=9;g.step(1/60);}return g.mode==='play'&&!!g.boss&&g.ngLv()===ng;},[c,ng]);
    const tag=['','狼王','玄鶴','熔山','心猿'][c]+(ng?' 二周目':'');
    t.ok(ok,tag+': in the fight');
    // one blow of each kind with the boss pinned idle: offsets appear, the boss itself (x, y, state, box) does not move for it
    const r=await E(pg,()=>{const g=__game,B=g.boss,P=g.P,out={};
      const pin=()=>{B.state='idle';B.t=0;B.cd=99;B.vx=0;B.y=g.GROUND;B.frozen=0;B.poise=100;B.dodgeCd=99;};   // dodgeCd: 心猿 must not read and side-step the test blows
      const place=gap=>{pin();B.rc=null;P.x=B.x-gap;P.face=1;P.vx=0;P.state='idle';P.t=0;P.st=P.maxSt;P.exhaust=false;P.inv=9;P.focus=0;for(let i=0;i<30;i++){pin();g.step(1/60);}};
      const snap=()=>{const b=g.enemyBox(B);return JSON.stringify([B.x,B.y,B.vx,B.state,B.face,b.x,b.y,b.w,b.h]);};
      const hit=(kind)=>{place(kind==='counter'?60:70);const hp0=B.hp;
        if(kind==='light'){g.press('attack');g.release('attack');}
        else if(kind==='heavy'){g.press('heavy');for(let i=0;i<20;i++){pin();g.step(1/60);}g.release('heavy');}
        else{P.counterT=.75;P.lastAtkX=B.x;g.press('attack');g.release('attack');}
        let peak={rot:0,dx:0},n=0,moved=false,boxOk=true;
        for(let i=0;i<50;i++){B.cd=99;B.vx=0;if(B.state!=='stagger')B.state='idle';const s0=snap();g.render();if(snap()!==s0)moved=true;   // drawing never moves the boss
          const R=g.bossRecoil(B);if(Math.abs(R.rot)>Math.abs(peak.rot))peak=R;
          if(B.hp<hp0&&!n){n=1;out[kind+'Stop']=g.hitstop;}
          const bx=g.enemyBox(B);if(R.rot&&(Math.abs(bx.x-(B.x-bx.w/2))>bx.w))boxOk=false;
          g.step(1/60);}
        return{hit:B.hp<hp0,rot:Math.abs(peak.rot),dx:peak.dx,dir:Math.sign(peak.rot),moved,boxOk};};
      out.light=hit('light');out.heavy=hit('heavy');out.counter=hit('counter');
      // 破勢: thrown back and reeling, over by the end of the stagger
      place(70);B.poise=1;g.press('heavy');for(let i=0;i<20;i++){B.cd=99;B.dodgeCd=99;g.step(1/60);}g.release('heavy');
      let st=false,mid=0;for(let i=0;i<40&&!st;i++){g.step(1/60);if(B.state==='stagger')st=true;}
      for(let i=0;i<8;i++)g.step(1/60);mid=g.bossRecoil(B);
      let end=null;for(let i=0;i<200&&B.state==='stagger';i++){end=g.bossRecoil(B);g.step(1/60);}   // the last stagger frame
      out.stag={st,mid:Math.abs(mid.rot),sink:mid.sy,end:end?Math.abs(end.rot)+Math.abs(1-end.sy):0,after:B.state};
      return out;});
    t.ok(r.light.hit&&r.heavy.hit&&r.counter.hit,tag+': light, heavy and counter all land ('+[r.light.hit,r.heavy.hit,r.counter.hit]+')');
    t.ok(r.light.rot>.01&&r.heavy.rot>r.light.rot&&r.counter.rot>r.light.rot,tag+': the body leans back, harder on heavy / counter (rot '+[r.light.rot,r.heavy.rot,r.counter.rot].map(v=>v.toFixed(3))+')');
    t.ok(r.light.dir===1&&r.heavy.dir===1,tag+': the lean goes away from the blow');
    t.ok(!r.light.moved&&!r.heavy.moved&&!r.counter.moved&&r.light.boxOk&&r.heavy.boxOk,tag+': drawing the recoil never moves the boss or its hitbox');
    t.ok(Math.abs(r.lightStop-.055)<.001,tag+': light hitstop unchanged ('+r.lightStop+')');
    t.ok(r.stag.st&&r.stag.mid>.04&&r.stag.sink<.99,tag+': 破勢 throws the boss back and buckles it ('+JSON.stringify(r.stag)+')');
    t.ok(r.stag.end<.05,tag+': the stagger pose has settled before the stagger ends ('+r.stag.end.toFixed(3)+')');
    if(c===1&&!ng)await E(pg,()=>{const g=__game,B=g.boss,P=g.P;B.state='idle';B.cd=99;P.x=B.x-70;P.face=1;P.state='idle';g.press('attack');g.release('attack');for(let i=0;i<9;i++){B.cd=99;g.step(1/60);}g.render();}),await t.shot(pg,'boss-recoil');
    await pg.context().close();t.contexts=t.contexts.filter(x=>x!==pg.context());}

  // ---------- 6. 棍勢 levels and the settings ----------
  t.section('棍勢 levels, 頓格 / 減少閃光 / 畫面震動, 畫面效果');
  {const pg=await t.page(H.DESKTOP,{tag:'feel'});await t.boot(pg,BASE,{halt:true});await dojo(pg);
    // a full charge heavy on the 木人 with lv levels of 棍勢; the frame it lands
    const heavy=(lv,set)=>E(pg,([lv,set])=>{const g=__game,P=g.P,d=g.enemies.find(e=>e.type==='dummy');Object.assign(g.SET,set);if(set.shakeLv!=null)while(g.shakeLv!==set.shakeLv){g.press('shake');g.release('shake');}
      P.x=d.x-90;P.face=1;P.state='idle';P.st=P.maxSt;P.exhaust=false;P.focus=lv;g.buzzLog.length=0;g.flashFx=0;g.shake=0;
      g.press('heavy');for(let i=0;i<80;i++)g.step(1/60);g.release('heavy');const n0=d.wob;let f=null;
      for(let i=0;i<40&&!f;i++){const h0=g.dojo.st.total;g.step(1/60);if(g.dojo.st.total>h0)f=Object.assign({},g.feel,{buzz:g.buzzLog.slice()});}
      for(let i=0;i<60;i++)g.step(1/60);return f;},[lv,set||{}]);
    const L0=await heavy(0,{stop:2,flash:false,rumble:2,shakeLv:2}),L1=await heavy(1,{}),L3=await heavy(3,{});
    t.ok(L0&&L1&&L3,'the heavies land');
    t.ok(L0.hitstop<L1.hitstop&&L1.hitstop<L3.hitstop&&Math.abs(L3.hitstop-.22)<.001,'hitstop grows with the level ('+[L0,L1,L3].map(f=>f.hitstop.toFixed(3))+')');
    t.ok(L0.shake<L1.shake&&L1.shake<L3.shake,'shake grows with the level ('+[L0,L1,L3].map(f=>f.shake.toFixed(1))+')');
    t.ok(L3.zoomT>L1.zoomT&&L3.impact==='surge','勢 3: a stronger zoom and the impact frame ('+L1.zoomT+' / '+L3.zoomT+', '+L3.impact+')');
    t.ok(L3.flash>.1,'勢 3 flashes ('+L3.flash.toFixed(3)+')');
    t.ok(L0.buzz.includes('heavy')&&L3.buzz.includes('heavy3'),'rumble: heavy → heavy3 ('+L0.buzz+' / '+L3.buzz+')');
    const off=await heavy(3,{stop:0,flash:true,rumble:0,shakeLv:0});
    t.ok(off.hitstop===0,'頓格 關: no hitstop on a 勢 3 heavy ('+off.hitstop+')');
    t.ok(off.flash<=.05,'減少閃光: the 勢 3 flash stays faint ('+off.flash.toFixed(3)+')');
    t.ok(off.shakeEff===0&&off.shake>0,'畫面震動 關: no shake reaches the screen ('+off.shakeEff+')');
    t.ok(off.buzz.length===0,'震動 關: no rumble ('+off.buzz+')');
    const weak=await heavy(3,{stop:1,flash:false,rumble:2,shakeLv:1});
    t.ok(Math.abs(weak.hitstop-.11)<.001,'頓格 弱: half ('+weak.hitstop+')');
    await E(pg,()=>{Object.assign(__game.SET,{stop:2,flash:false});while(__game.shakeLv!==2){__game.press('shake');__game.release('shake');}});
    // hit ink: thrown along the blow, fewer drops on 畫面效果 低
    const ink=(fx,face)=>E(pg,([fx,face])=>{const g=__game,P=g.P,d=g.enemies.find(e=>e.type==='dummy');g.SET.fx=fx;
      for(let i=0;i<90;i++)g.step(1/60);P.x=d.x-face*80;P.face=face;P.state='idle';P.st=P.maxSt;P.exhaust=false;
      const seen=new Set(g.parts);g.press('attack');g.release('attack');let got=null;
      for(let i=0;i<30&&!got;i++){g.step(1/60);const n=g.parts.filter(p=>!seen.has(p));if(n.some(p=>p.type==='smear'))got=n;}
      if(!got)return null;const drops=got.filter(p=>p.type==='ink'),sm=got.find(p=>p.type==='smear');
      return{drops:drops.length,vx:drops.reduce((a,p)=>a+p.vx,0),dir:sm.dir,kind:sm.kind};},[fx,face]);
    const hi=await ink(true,1),hiL=await ink(true,-1),lo=await ink(false,1);
    t.ok(hi&&hi.dir===1&&hi.vx>0&&hi.kind==='light','light hit ink flies along the blow (→: '+JSON.stringify(hi)+')');
    t.ok(hiL&&hiL.dir===-1&&hiL.vx<0,'… and the other way when struck from the right ('+JSON.stringify(hiL)+')');
    t.ok(lo&&lo.drops<hi.drops,'畫面效果 低: fewer drops ('+(lo&&lo.drops)+' < '+(hi&&hi.drops)+')');
    await E(pg,()=>{__game.SET.fx=true;});
    // a light pressed just after a whiffed light ends (no hitstop to stretch it) still chains: light 1 → light 2 → 重 tap = 震岳
    const chain=gap=>E(pg,gap=>{const g=__game,P=g.P;g.enemies.forEach(e=>e.dead=true);P.x=900;P.state='idle';P.t=0;P.st=P.maxSt;for(let i=0;i<40;i++)g.step(1/60);
      const tr=[];let last='';const rec=()=>{const s=P.state+(P.state==='attack'?':'+P.combo:'')+(P.state==='finish'?':'+P.fin:'');if(s!==last){tr.push(s);last=s;}};
      const run=s=>{for(let i=0;i<Math.round(s*60);i++){g.step(1/60);rec();}};
      g.press('attack');g.step(1/60);g.release('attack');rec();run(gap);g.press('attack');g.step(1/60);g.release('attack');rec();run(.15);
      g.press('heavy');run(.08);g.release('heavy');run(1.2);return tr.filter(s=>s!=='idle'&&s!=='run').join(' → ');},gap);
    for(const gap of [.3,.37,.42]){const r=await chain(gap);t.ok(r==='attack:0 → attack:1 → finish:1','whiffed lights '+gap+' s apart still chain into 震岳 ('+r+')');}
    const late=await chain(.6);t.ok(late==='attack:0 → attack:0 → finish:0','… but 0.6 s apart starts a new chain ('+late+')');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}
  // ---------- 7. 打擊感 13a: impact frames, directional shake, hitstop tail, small-foe reactions, the final blow ----------
  t.section('打擊感 13a');
  {const pg=await t.page(H.DESKTOP,{tag:'impact'});await t.boot(pg,BASE,{halt:true});await dojo(pg);
    // one blow on the 木人: what the frame it lands shows, the next two frames' flash, and whether the frame is gone 0.6 s later
    const blow=(kind,lv,set,face)=>E(pg,([kind,lv,set,face])=>{const g=__game,P=g.P,d=g.enemies.find(e=>e.type==='dummy');Object.assign(g.SET,{fx:true,flash:false,stop:2},set||{});
      for(let i=0;i<60;i++)g.step(1/60);P.x=d.x-face*(kind==='heavy'?90:kind==='counter'?60:85);P.face=face;P.vx=0;P.state='idle';P.t=0;P.st=P.maxSt;P.exhaust=false;P.focus=lv;P.counterT=0;
      if(kind==='heavy'){g.press('heavy');for(let i=0;i<80;i++)g.step(1/60);g.release('heavy');}
      else if(kind==='counter'){P.counterT=.75;P.lastAtkX=d.x;g.press('attack');g.release('attack');}
      else if(kind==='fin0'){g.press('attack');g.release('attack');for(let i=0;i<14;i++)g.step(1/60);g.press('heavy');g.release('heavy');}
      else{g.press('attack');g.release('attack');}
      let f=null,n=0;for(let i=0;i<60&&!f;i++){const h0=g.dojo.st.total;g.step(1/60);g.render();if(g.dojo.st.total>h0)f=Object.assign({},g.feel);}
      if(!f)return null;const fl=[];let held=0,tail=0;
      for(let i=0;i<40;i++){g.step(1/60);g.render();const q=g.feel;if(i<3)fl.push(q.impFlash);if(q.hitstop>0)(q.hsHold?held++:tail++);if(![P.x,P.y,P.t,g.camZoom().z,g.camZoom().fx].every(Number.isFinite))n++;}
      for(let i=0;i<20;i++)g.step(1/60);
      return Object.assign(f,{fl,held,tail,after:g.feel.impact,nan:n});},[kind,lv,set,face||1]);
    const L=await blow('light',0),H2=await blow('heavy',2),H3=await blow('heavy',3),C=await blow('counter',0),F0=await blow('fin0',0);
    t.ok(L&&H2&&H3&&C&&F0,'the blows land');
    t.ok(!L.impact&&!L.impFlash,'a light hit: no impact frame ('+L.impact+' / '+L.impFlash+')');
    t.ok(H2.impact==='surge2'&&H2.impFlash==='invert'&&H3.impact==='surge'&&H3.impFlash==='invert'&&H3.impS>H2.impS,'勢 2 / 勢 3: an inverted-ink frame, stronger on 勢 3 ('+[H2.impact,H3.impact,H2.impS.toFixed(2),H3.impS.toFixed(2)]+')');
    t.ok(C.impact==='counter'&&C.impFlash==='invert','反擊: the impact frame ('+C.impact+')');
    t.ok(F0.impact==='rise'&&F0.impFlash==='invert','撩雲: its own local frame ('+F0.impact+')');
    t.ok([H2,H3,C,F0].every(f=>f.fl[0]&&!f.fl[1]&&!f.fl[2]&&!f.after),'the flash lasts two frames, the whole frame is gone soon after ('+H3.fl+' / '+H3.after+')');
    t.ok([L,H2,H3,C,F0].every(f=>!f.nan),'no NaN in the monkey or the camera');
    const lo=await blow('heavy',3,{fx:false}),fl=await blow('heavy',3,{flash:true});
    t.ok(lo.impFlash==='lo'&&fl.impFlash==='veil','畫面效果 低: the cheap flat disc; 減少閃光: a dim veil, nothing bright ('+lo.impFlash+' / '+fl.impFlash+')');
    t.ok(L.shDir&&L.shDir.x>.9&&H3.shDir.x>.8&&H3.shDir.y>0,'the shake kicks along the blow ('+JSON.stringify([L.shDir,H3.shDir])+')');
    const Lr=await blow('light',0,{},-1);t.ok(Lr.shDir.x<-.9,'… the other way from the right ('+Lr.shDir.x.toFixed(2)+')');
    t.ok(H3.held>=10&&H3.tail>=2&&H3.held+H3.tail<=Math.ceil(.22*60)+4,'a 勢 3 hitstop: the freeze, then an ease-out tail of a few frames ('+H3.held+' + '+H3.tail+')');
    t.ok(L.tail===0,'a light hitstop is a plain freeze (tail '+L.tail+')');
    // the whole heavy plays out exactly as late as before: frames from the press to the end of the swing
    const swing=()=>E(pg,()=>{const g=__game,P=g.P,d=g.enemies.find(e=>e.type==='dummy');for(let i=0;i<60;i++)g.step(1/60);P.x=d.x-90;P.face=1;P.state='idle';P.t=0;P.st=P.maxSt;P.focus=3;
      g.press('heavy');for(let i=0;i<80;i++)g.step(1/60);g.release('heavy');let n=0;while(P.state!=='idle'&&n<300){g.step(1/60);n++;}return n;});
    const s1=await swing();await E(pg,()=>{__game.SET.stop=0;});const s0=await swing();await E(pg,()=>{__game.SET.stop=2;});
    t.ok(s1-s0>=13&&s1-s0<=14,'the eased hitstop still costs the whole 0.22 s (勢 3 swing '+s1+' frames vs '+s0+' with 頓格 關)');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}
  {const SAVE=JSON.stringify({diff:1,ch:1,ng:0,up:{},ess:0,elapsed:600,stats:{},cp:'start'});
    const pg=await t.page(H.DESKTOP,{tag:'final'});await t.boot(pg,Object.assign({'gunpo-save':SAVE},DONE),{halt:true});
    const r=await E(pg,()=>{const g=__game,tap=k=>{g.press(k);g.release(k);};tap('start');for(let k=0;k<4000&&g.mode!=='play';k++){g.step(1/60);if(k%10===0)tap('start');}
      const out={},P=g.P;
      const stage=(types,gap)=>{g.enemies.length=0;P.x=900;P.face=1;P.vx=0;P.state='idle';P.t=0;P.inv=99;P.st=P.maxSt;P.exhaust=false;
        types.forEach((t,i)=>{const e=g.mkFoe(t,P.x+gap+i*60);e.face=-1;e.state='idle';e.cd=99;g.enemies.push(e);});for(let i=0;i<20;i++){for(const e of g.enemies)e.cd=99;g.step(1/60);}};
      const kill=e=>{e.hp=1;P.x=e.x-85;P.face=1;P.state='idle';P.t=0;tap('attack');for(let i=0;i<40&&!e.dead;i++){for(const o of g.enemies)o.cd=99;g.step(1/60);}};
      // a lone foe, the first fall in a while: no slow motion
      for(let i=0;i<60*7;i++)g.step(1/60);stage(['wolf'],85);kill(g.enemies[0]);out.lone={ts:g.feel.timeScale,push:!!g.feel.push,dead:g.enemies.every(e=>e.dead)};
      // a light hit on a living foe: drawing never moves it; the killing blow throws the body (launchXf), the foe itself stays put
      for(let i=0;i<60*7;i++)g.step(1/60);stage(['wolf','imp'],85);const a=g.enemies[0],b=g.enemies[1];a.hp=500;P.x=a.x-85;tap('attack');
      let moved=false;for(let i=0;i<20;i++){a.cd=b.cd=99;g.step(1/60);const s=[a.x,a.y,JSON.stringify(g.enemyBox(a))].join();g.render();if(s!==[a.x,a.y,JSON.stringify(g.enemyBox(a))].join())moved=true;}
      out.moved=moved;a.hp=1;kill(a);const x0=a.x;let ok=true;for(let i=0;i<10;i++){g.step(1/60);g.render();const X=g.launchXf(a);if(!X||![X.dx,X.dy,X.rot].every(Number.isFinite))ok=false;}
      out.launch={ok,lch:!!a.lch,x:a.x===x0,X:g.launchXf(a)};
      // …and the second of the band falls: the lighter final blow, which runs out again
      kill(b);out.last={ts:g.feel.timeScale,push:!!g.feel.push};let back=0;while(g.feel.timeScale!==1&&back<120){g.step(1/60);back++;}out.last.back=back;let pb=0;while(g.feel.push&&pb<120){g.step(1/60);pb++;}out.last.pushAfter=pb;
      // a wall right behind: the bounce flag
      stage(['wolf'],85);const w=g.enemies[0];w.x=g.arena?g.arena.r-40:30;w.hp=500;P.x=w.x+(g.arena?-85:85);P.face=g.arena?1:-1;tap('attack');for(let i=0;i<20&&!w.hitK;i++)g.step(1/60);out.wall=w.hitW;
      // the boss's last blow: 0.25× for the first beat, the push-in, then back to full speed; the collapse and its reward still come
      g.enemies.length=0;g.startBoss();for(let i=0;i<60*6;i++){P.inv=9;P.hp=P.maxHp;g.step(1/60);}
      const B=g.boss;B.hp=1;B.state='idle';B.cd=99;P.x=B.x-80;P.face=1;P.state='idle';P.t=0;tap('attack');for(let i=0;i<60&&B.state!=='dying';i++){B.cd=99;if(B.state!=='dying')B.state='idle';g.step(1/60);}
      out.boss={st:B.state,ts:g.feel.timeScale,dip:g.feel.slowDip>0,push:!!g.feel.push};
      for(let i=0;i<30;i++)g.step(1/60);out.boss.ts2=g.feel.timeScale;
      let n=0;while(g.feel.timeScale!==1&&n<300){g.step(1/60);n++;}out.boss.back=n;out.boss.push2=!!g.feel.push;
      for(let i=0;i<60*8&&!B.dead;i++)g.step(1/60);out.boss.dead=B.dead;out.boss.mode=g.mode;out.boss.nan=![P.x,g.camZoom().z,g.camZoom().fx,g.camZoom().fy].every(Number.isFinite);
      return out;});
    t.ok(r.lone.dead&&r.lone.ts===1&&!r.lone.push,'a lone foe falling: no slow motion ('+JSON.stringify(r.lone)+')');
    t.ok(!r.moved,'a small foe\'s flinch is drawn only: its position and box never move for it');
    t.ok(r.launch.ok&&r.launch.lch&&r.launch.x&&Math.abs(r.launch.X.dx)>5,'the killing blow throws the body (drawn), the foe stays where it fell ('+JSON.stringify(r.launch.X)+')');
    t.ok(r.last.ts===.45&&r.last.push&&r.last.back>5&&r.last.back<30&&r.last.pushAfter<40,'the last of the band: a short, light slow motion and push-in, back to full speed ('+JSON.stringify(r.last)+')');
    t.ok(r.wall===1,'hit against the arena wall: the bounce');
    t.ok(r.boss.st==='dying'&&r.boss.ts===.25&&r.boss.dip&&r.boss.push&&r.boss.ts2===.3,'妖王 final blow: 0.25× first, then the old 0.3× ('+JSON.stringify(r.boss)+')');
    t.ok(r.boss.back>0&&r.boss.back<80&&!r.boss.push2,'… back to timeScale 1 after 1.2 s, the push-in gone');
    t.ok(r.boss.dead&&!r.boss.nan,'… the collapse and dissolve still end in the boss defeated (mode '+r.boss.mode+')');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}
});
