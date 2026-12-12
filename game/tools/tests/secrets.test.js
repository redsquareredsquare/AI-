// 秘境: the three hidden side areas (松根窟 behind the 墨痕石壁 of 黑松嶺, 冰簾洞 behind the waterfall of 竹海寒寺, 河神龕 in the cliff
// above the burnt tree of 焚天谷). Each entrance opens only by its intended action with real inputs (keyboard, a gamepad stub,
// touch at 844×390 and 740×360); in / out transitions; the way out at every moment (mid-fight too); a death inside respawns at the
// last 土地祠 with the room sane; the reward is given once; save bits and gunpo-secrets persist across a reload; old saves and corrupt
// storage load; 二周目 brings the foes back (an elite, a little 靈蘊, no second relic); the modes without 秘境; the bot opt-in;
// the three relic effects; 洞天尋幽 and the 囊括山河 goal (an old unlock is kept); the counters on the 法寶 page / 山河圖 / 旅程回顧.
// Screenshots of each entrance tell and each room (out/secrets/). The rAF loop is halted; the test steps the game frame by frame.
'use strict';
const H=require('./harness');
const {audit}=require('./touch-audit');
const mkSave=o=>JSON.stringify(Object.assign({diff:1,ch:1,ng:0,up:{hp:2,atk:2},ess:0,elapsed:0,stats:{hits:0,perfect:0,deaths:0,counters:0},cp:'start'},o||{}));
const BASE={'gunpo-tutorial':'done'};
const step=(pg,n)=>pg.evaluate(n=>{for(let i=0;i<n;i++)__game.step(1/60);__game.render();},n);
const G=(pg,fn,arg)=>pg.evaluate(fn,arg);
async function tap(pg,code,frames){await pg.keyboard.down(code);await step(pg,frames||1);await pg.keyboard.up(code);await step(pg,1);}
async function hold(pg,code,frames){await pg.keyboard.down(code);await step(pg,frames);}
async function up(pg,code,frames){await pg.keyboard.up(code);await step(pg,frames||1);}
async function pad(pg,btn,frames){await G(pg,i=>{__pad.buttons[i].pressed=true;__pad.buttons[i].value=1;},btn);await step(pg,frames||2);await G(pg,i=>{__pad.buttons[i].pressed=false;__pad.buttons[i].value=0;},btn);await step(pg,2);}
async function continueJourney(pg){await tap(pg,'Enter');await step(pg,10);}
async function holdRoad(pg){await G(pg,()=>{for(const e of __game.enemies)if(!e.sec)e.held=1;});}
async function place(pg,x,face){await G(pg,([x,f])=>{const P=__game.P;P.x=x;P.vx=0;P.face=f||1;P.state='idle';P.t=0;P.y=__game.GROUND;P.vy=0;P.ground=true;P.plat=null;P.st=P.maxSt;},[x,face]);await step(pg,1);}
const sec=pg=>G(pg,()=>{const s=__game.sec;return{in:s.in,tr:!!s.tr,open:s.open,done:s.done,found:s.found,readL:s.readL,live:s.live,prompt:s.prompt,
  site:s.site&&{kind:s.site.kind,x:s.site.x,open:s.site.open,tapped:s.site.tapped,hum:s.site.hum},room:s.room&&{woke:s.room.woke,cleared:s.room.cleared,orb:!!s.room.orb},
  arena:__game.arena,x:Math.round(__game.P.x),y:Math.round(__game.P.y),en:__game.enemies.length,secEn:__game.enemies.filter(e=>e.sec&&!e.dead).length};});
const saved=pg=>G(pg,()=>{const s=JSON.parse(localStorage.getItem('gunpo-save')||'null');const q=JSON.parse(localStorage.getItem('gunpo-secrets')||'null');return{open:s&&s.secOpen,done:s&&s.secDone,found:q&&q.found,read:q&&q.read};});
async function waitTr(pg){for(let i=0;i<60&&(await G(pg,()=>!!__game.sec.tr));i++)await step(pg,2);await step(pg,4);}
// light, light, then a tap of heavy as the second swing's hit window passes: 震岳 (FIN[1])
async function zhenyue(pg){await G(pg,()=>{__game.P.st=__game.P.maxSt;});await tap(pg,'KeyJ');await step(pg,10);await tap(pg,'KeyJ');
  for(let i=0;i<30&&!(await G(pg,()=>__game.P.state==='attack'&&__game.P.combo===1));i++)await step(pg,1);await step(pg,3);await tap(pg,'KeyK');await step(pg,50);}
// beat the room's foes with real light attacks: each is softened (hp 1, frozen so a guard cannot block) and approached
async function clearRoom(pg){
  await G(pg,()=>{__game.P.inv=999;});
  for(let guard=0;guard<40;guard++){
    const st=await G(pg,()=>{const g=__game;const es=g.enemies.filter(e=>e.sec&&!e.dead&&e.state!=='dying');if(!es.length)return{done:g.sec.room&&g.sec.room.cleared};
      const e=es[0];e.hp=1;e.frozen=3;e.ward=0;if(e.type==='bat')e.y=g.GROUND-14;if(e.under)e.under=false;
      const P=g.P,side=e.x>P.x?-1:1;P.x=e.x+side*70;P.face=-side;P.state='idle';P.t=0;P.y=g.GROUND;P.ground=true;P.vy=0;P.inv=999;P.st=P.maxSt;return{e:e.type};});
    if(st.done)return true;if(st.done===false){await step(pg,10);continue;}
    await tap(pg,'KeyJ');await step(pg,30);
  }
  return false;
}
async function walkTo(pg,x,code){const k=code||((await G(pg,()=>__game.P.x))<x?'KeyD':'KeyA');await pg.keyboard.down(k);
  for(let i=0;i<400;i++){await step(pg,2);const px=await G(pg,()=>__game.P.x);if(k==='KeyD'?px>=x:px<=x)break;}await pg.keyboard.up(k);await step(pg,2);}

H.test(async t=>{
  const page=opt=>t.page(Object.assign({},H.DESKTOP,opt&&opt.ctx||{}),{pad:!!(opt&&opt.pad),tag:opt&&opt.tag});
  const boot=(pg,store)=>t.boot(pg,Object.assign({},BASE,store),{halt:true,wait:500});

  // ================= A. 黑松嶺 墨痕石壁 → 松根窟 (keyboard): only a 震岳 opens it; in / out; leave mid-fight; clear; relic once; stele; reload; death
  {const pg=await page({tag:'A'});
    await boot(pg,{'gunpo-save':mkSave({ch:1})});
    await continueJourney(pg);await step(pg,270);await holdRoad(pg);
    let s=await sec(pg);
    t.ok(s.live&&s.site&&s.site.kind==='wall'&&s.site.x===575&&!s.site.open,'A: 黑松嶺 has its 墨痕石壁 at x 575, closed '+JSON.stringify(s.site));
    await place(pg,420);await step(pg,30);await t.shot(pg,'tell_1_wall');
    // light blows chip it
    await place(pg,500);for(let i=0;i<3;i++){await tap(pg,'KeyJ');await step(pg,40);}
    s=await sec(pg);t.ok(!s.site.open&&s.site.tapped>0,'A: light blows only chip the wall (tapped '+s.site.tapped+')');
    // a charged heavy only makes it hum
    await place(pg,500);await hold(pg,'KeyK',45);await up(pg,'KeyK',60);
    s=await sec(pg);t.ok(!s.site.open&&s.site.hum>0,'A: a charged heavy only makes it hum');
    // 撩雲 (light, heavy) and 貫虹 (light ×3, heavy) do not open it
    await place(pg,500);await G(pg,()=>{__game.P.st=__game.P.maxSt;});await tap(pg,'KeyJ');await step(pg,7);await tap(pg,'KeyK');await step(pg,50);
    t.ok(!(await sec(pg)).site.open,'A: 撩雲 does not open it');
    await place(pg,500);await G(pg,()=>{const P=__game.P;P.st=P.maxSt;P.focus=3;});await tap(pg,'KeyJ');await step(pg,12);await tap(pg,'KeyJ');await step(pg,10);await tap(pg,'KeyJ');
    for(let i=0;i<30&&!(await G(pg,()=>__game.P.state==='attack'&&__game.P.combo===2));i++)await step(pg,1);await step(pg,2);await tap(pg,'KeyK');
    let fin3=-1;for(let i=0;i<40;i++){await step(pg,1);const f=await G(pg,()=>__game.P.state==='finish'?__game.P.fin:-1);if(f>=0)fin3=f;}await step(pg,30);
    t.ok(fin3===2&&!(await sec(pg)).site.open,'A: 貫虹 (light ×3, heavy) does not open it (finisher '+fin3+')');
    t.ok((await sec(pg)).prompt===null,'A: no way in while it is closed');
    // 震岳
    await place(pg,497);await zhenyue(pg);
    s=await sec(pg);t.ok(s.site.open&&(s.open&2)===2,'A: 震岳 (light, light, heavy) breaks it open; secOpen bit set');
    t.ok(((await saved(pg)).open&2)===2,'A: the broken wall is saved (gunpo-save secOpen)');
    await place(pg,575);await step(pg,30);await t.shot(pg,'tell_1_wall_open');
    s=await sec(pg);t.ok(typeof s.prompt==='string'&&s.prompt.includes('松根窟'),'A: standing at the opening shows the prompt ('+s.prompt+')');
    const road=(await sec(pg)).en;
    await tap(pg,'KeyF');await step(pg,6);t.ok((await sec(pg)).tr,'A: F starts the ink transition');await waitTr(pg);
    s=await sec(pg);
    t.ok(s.in&&s.arena&&s.arena.sec&&s.en===0&&s.room&&!s.room.woke,'A: inside 松根窟: arena = the room, the road\'s enemies are put away, foes asleep '+JSON.stringify({in:s.in,arena:s.arena,en:s.en}));
    t.ok((await G(pg,()=>__game.sec.found)).join()==='1'&&(await saved(pg)).found.join()==='1','A: gunpo-secrets records 松根窟 as found');
    await step(pg,60);await t.shot(pg,'room_1_enter');
    // walk in: the foes wake
    const R=await G(pg,()=>__game.SEC_ROOM);
    await walkTo(pg,R.wake+40);await step(pg,30);
    s=await sec(pg);t.ok(s.room.woke&&s.secEn===3,'A: walking in wakes three foes ('+s.secEn+')');
    await t.shot(pg,'room_1_fight');
    // the way out mid-fight: walk back to the opening and keep walking into it
    await G(pg,()=>{__game.P.inv=999;for(const e of __game.enemies)e.frozen=9;});
    await walkTo(pg,R.l+22);await hold(pg,'KeyA',40);await up(pg,'KeyA',1);await waitTr(pg);
    s=await sec(pg);
    t.ok(!s.in&&s.arena===null&&s.x===575&&s.en===road,'A: keeping on walking into the opening leaves, even mid-fight; the road comes back as it was ('+s.en+' / '+road+')');
    t.ok(!((await G(pg,()=>__game.sec.done))&2),'A: leaving does not count as cleared');
    // back in: the room is reset, then clear it
    await G(pg,()=>{__game.P.inv=0;});await tap(pg,'KeyF');await waitTr(pg);
    s=await sec(pg);t.ok(s.in&&!s.room.woke&&s.secEn===0,'A: going back in finds the room asleep again');
    await walkTo(pg,R.wake+40);await step(pg,20);
    const ess0=await G(pg,()=>__game.run.ess);
    t.ok(await clearRoom(pg),'A: the three foes beaten with light attacks; the room is cleared');
    t.ok((await G(pg,()=>__game.run.ess))===ess0,'A: room foes give no 靈蘊 (the room can be left and re-entered)');
    s=await sec(pg);t.ok((s.done&2)===2&&((await saved(pg)).done&2)===2&&s.room.orb,'A: secDone bit saved; the altar offers its 法寶');
    await G(pg,()=>{__game.P.inv=0;});await step(pg,40);await t.shot(pg,'room_1_altar');
    await walkTo(pg,R.altar);await step(pg,20);
    t.ok((await G(pg,()=>__game.relic.got)).join()==='knife','A: walking into the orb gives 刻字刀');
    await step(pg,30);await t.shot(pg,'card_knife');
    t.ok(!(await sec(pg)).room.orb,'A: the orb is gone');
    // the stele
    await step(pg,240);await walkTo(pg,R.stele,'KeyA');await step(pg,4);
    s=await sec(pg);t.ok(s.prompt&&s.prompt.k==='read','A: the stele offers 讀碑');
    await tap(pg,'KeyF');await step(pg,60);
    t.ok(await G(pg,()=>!!__game.sec.read)&&(await saved(pg)).read.join()==='1','A: F reads the 碑文; gunpo-secrets records it');
    await t.shot(pg,'room_1_stele');
    await walkTo(pg,R.stele+200);t.ok(await G(pg,()=>!__game.sec.read),'A: walking away folds the 碑文');
    // the door prompt
    await walkTo(pg,R.door+20,'KeyA');s=await sec(pg);t.ok(s.prompt&&s.prompt.k==='out','A: the opening offers 離開');
    await tap(pg,'KeyF');await waitTr(pg);t.ok(!(await sec(pg)).in,'A: F at the opening leaves');
    // reward once: in again, nothing to take, no foes, no 靈蘊 in 一周目
    await tap(pg,'KeyF');await waitTr(pg);await walkTo(pg,R.altar);await step(pg,60);
    s=await sec(pg);
    t.ok(s.in&&s.room.cleared&&!s.room.orb&&s.secEn===0&&(await G(pg,()=>__game.relic.got.filter(i=>i==='knife').length))===1,'A: a cleared room stays cleared; the 法寶 is given once');
    // 刻字刀: finishers +15%
    await G(pg,()=>__game.relicToggle('knife'));
    t.ok(await G(pg,()=>__game.ST.finK===1.15),'A: 刻字刀 equipped: ST.finK 1.15');
    await G(pg,()=>{const P=__game.P;P.focus=0;});await tap(pg,'KeyJ');await step(pg,12);await tap(pg,'KeyJ');await step(pg,7);await tap(pg,'KeyK');
    for(let i=0;i<30&&(await G(pg,()=>__game.P.state))!=='finish';i++)await step(pg,1);
    const fd=await G(pg,()=>({s:__game.P.state,d:__game.P.finDmg}));
    t.ok(fd.s==='finish'&&fd.d===Math.round(18*1.15),'A: 震岳 with no 棍勢 hits for '+fd.d+' (18 × 1.15)');
    await step(pg,60);
    // persistence across a reload
    await walkTo(pg,R.l+22,'KeyA');await hold(pg,'KeyA',40);await up(pg,'KeyA',1);await waitTr(pg);
    await t.reload(pg,{wait:400,halt:true});await continueJourney(pg);await step(pg,270);
    s=await sec(pg);
    t.ok(s.site&&s.site.open&&(s.open&2)&&(s.done&2)&&s.found.join()==='1'&&s.readL.join()==='1'&&(await G(pg,()=>__game.relic.got.join()))==='knife','A: after a reload: the wall stays broken, cleared, found, read, 刻字刀 kept');
    // a death inside: respawn at the last 土地祠 (here the start), the room and the road sane
    await G(pg,()=>{const s=JSON.parse(localStorage.getItem('gunpo-save'));s.secDone=0;localStorage.setItem('gunpo-save',JSON.stringify(s));});
    await t.reload(pg,{wait:400,halt:true});await continueJourney(pg);await step(pg,270);await holdRoad(pg);
    await place(pg,575);await tap(pg,'KeyF');await waitTr(pg);await walkTo(pg,R.wake+40);await step(pg,20);
    t.ok((await sec(pg)).secEn===3,'A: (death) the uncleared room wakes again');
    let died=false;for(let i=0;i<60&&!died;i++){await G(pg,()=>{const P=__game.P;P.hp=1;P.inv=0;P.st=0;for(const e of __game.enemies)e.frozen=0;});await step(pg,20);died=await G(pg,()=>__game.mode==='dead'||__game.P.state==='dead');}
    t.ok(died,'A: the monkey falls inside the room');
    for(let i=0;i<40&&(await G(pg,()=>__game.mode))!=='play';i++){await step(pg,10);await G(pg,()=>{__game.press('start');__game.release('start');});}
    await step(pg,30);s=await sec(pg);
    t.ok(!s.in&&!s.tr&&s.arena===null&&s.x<300&&s.secEn===0&&s.en>3&&s.site&&s.site.open,'A: back at the start 土地祠: out of the room, no room foes on the road, the road respawned, the wall still open '+JSON.stringify({x:s.x,en:s.en,secEn:s.secEn}));
    await step(pg,200);await place(pg,575);await tap(pg,'KeyF');await waitTr(pg);
    s=await sec(pg);t.ok(s.in&&!s.room.woke&&!s.room.cleared,'A: the room can be tried again after the death');
    await pg.close();}

  // ================= B. 竹海寒寺 冰簾 → 冰簾洞 (gamepad stub): walking through does nothing; standing still behind it shows the way in
  {const pg=await page({pad:true,tag:'B'});
    await boot(pg,{'gunpo-save':mkSave({ch:2}),'gunpo-ach':JSON.stringify({u:['ch1'],c:0,s:0})});
    await pad(pg,9);await step(pg,10);   // Start: 繼續旅程
    if((await G(pg,()=>__game.mode))!=='play')await continueJourney(pg);
    await step(pg,270);await holdRoad(pg);
    let s=await sec(pg);t.ok(s.site&&s.site.kind==='fall'&&s.site.x===420,'B: 竹海寒寺 has its 冰簾 at x 420');
    await place(pg,300);await step(pg,30);await t.shot(pg,'tell_2_fall');
    // run straight through on the stick
    await place(pg,330);await G(pg,()=>{__pad.axes[0]=1;});let maxStill=0,sawPrompt=false;
    for(let i=0;i<40;i++){await step(pg,2);const q=await G(pg,()=>({st:__game.sec.site.still,p:__game.sec.prompt,x:__game.P.x}));maxStill=Math.max(maxStill,q.st);if(q.p)sawPrompt=true;if(q.x>560)break;}
    await G(pg,()=>{__pad.axes[0]=0;});await step(pg,4);
    t.ok(!sawPrompt&&maxStill<.35&&!(await sec(pg)).in,'B: running through the curtain shows nothing and goes nowhere');
    // stand still behind it
    await place(pg,420);await step(pg,12);t.ok((await sec(pg)).prompt===null,'B: not yet after 0.2 s');
    await step(pg,20);s=await sec(pg);t.ok(s.prompt==='走進水簾','B: after standing still behind it: 「走進水簾」');
    await t.shot(pg,'tell_2_fall_prompt');
    await pad(pg,8);await waitTr(pg);
    s=await sec(pg);t.ok(s.in&&s.room,'B: Back (互動) on the pad goes in');
    await step(pg,60);await t.shot(pg,'room_2_enter');
    const R=await G(pg,()=>__game.SEC_ROOM);
    await G(pg,()=>{__pad.axes[0]=1;});for(let i=0;i<120&&(await G(pg,()=>__game.P.x))<R.wake+40;i++)await step(pg,2);await G(pg,()=>{__pad.axes[0]=0;});await step(pg,30);
    s=await sec(pg);t.ok(s.room.woke&&s.secEn===3,'B: foes of the temple wake ('+s.secEn+')');
    await t.shot(pg,'room_2_fight');
    t.ok(await clearRoom(pg),'B: room cleared');await G(pg,()=>{__game.P.inv=0;});
    await G(pg,()=>{__pad.axes[0]=1;});for(let i=0;i<200&&(await G(pg,()=>!__game.relic.got.includes('mat')));i++)await step(pg,2);await G(pg,()=>{__pad.axes[0]=0;});
    t.ok(await G(pg,()=>__game.relic.got.includes('mat')),'B: 舊蒲團 taken at the altar');
    await step(pg,30);await t.shot(pg,'card_mat');
    // 舊蒲團: standing still regains stamina 60% faster
    await G(pg,()=>__game.relicToggle('mat'));await step(pg,200);
    const rg=async()=>{await G(pg,()=>{const P=__game.P;P.st=10;P.exhaust=false;});await step(pg,10);const a=await G(pg,()=>__game.P.st);await step(pg,30);const b=await G(pg,()=>__game.P.st);return b-a;};
    const on=await rg();await G(pg,()=>__game.relicToggle('mat'));const off=await rg();
    t.ok(await G(pg,()=>__game.ST.idleSt===1)&&off>0&&Math.abs(on/off-1.6)<.05,'B: 舊蒲團: idle regen ×'+(on/off).toFixed(2)+' (0.5 s: '+on.toFixed(1)+' vs '+off.toFixed(1)+')');
    // out with the stick held left at the opening
    await G(pg,()=>{__pad.axes[0]=-1;});for(let i=0;i<300&&(await G(pg,()=>__game.sec.in))&&!(await G(pg,()=>!!__game.sec.tr));i++)await step(pg,2);await G(pg,()=>{__pad.axes[0]=0;});await waitTr(pg);
    s=await sec(pg);t.ok(!s.in&&s.x===420&&(s.done&4),'B: holding left into the opening leaves; back behind the waterfall; cleared bit set');
    await step(pg,30);await t.shot(pg,'tell_2_fall_after');
    await pg.close();}

  // ================= C. 焚天谷 崖上洞 → 河神龕 (keyboard): the shelf is out of reach from the ground; branch, then shelf, then the cave
  {const pg=await page({tag:'C'});
    await boot(pg,{'gunpo-save':mkSave({ch:3})});
    await continueJourney(pg);await step(pg,270);await holdRoad(pg);
    let s=await sec(pg);t.ok(s.site&&s.site.kind==='ledge'&&s.site.x===500,'C: 焚天谷 has its 崖上洞');
    const PL=await G(pg,()=>__game.sec.plats);
    await place(pg,340);await step(pg,30);await t.shot(pg,'tell_3_ledge');
    // from the ground under the shelf: a jump, a jump + air attack, a jump holding right: never on the shelf
    let best=1e9,onShelf=false;
    for(const k of ['plain','air','right']){await place(pg,500);if(k==='right')await pg.keyboard.down('KeyD');
      await pg.keyboard.down('Space');await step(pg,6);await pg.keyboard.up('Space');if(k==='air'){await step(pg,8);await tap(pg,'KeyJ');}
      for(let i=0;i<40;i++){await step(pg,1);const q=await G(pg,()=>({y:__game.P.y,pl:__game.P.plat&&__game.P.plat.id}));best=Math.min(best,q.y);if(q.pl==='shelf')onShelf=true;}
      if(k==='right')await pg.keyboard.up('KeyD');await step(pg,30);}
    t.ok(!onShelf&&best>PL[1].y+10&&!(await sec(pg)).in,'C: from the ground the shelf is out of reach (highest '+Math.round(best)+', shelf '+PL[1].y+')');
    // walking past on the ground does nothing
    await place(pg,250);await walkTo(pg,640);t.ok(!(await sec(pg)).in,'C: walking past below goes nowhere');
    // up the branch, then the shelf
    await place(pg,330);await tap(pg,'Space',4);await step(pg,50);
    t.ok(await G(pg,()=>__game.P.plat&&__game.P.plat.id==='branch'&&__game.P.ground),'C: a jump lands on the burnt branch (one-way ledge)');
    await t.shot(pg,'tell_3_branch');
    await pg.keyboard.down('Space');await pg.keyboard.down('KeyD');await step(pg,5);await pg.keyboard.up('Space');
    let shelf=false;for(let i=0;i<60&&!shelf;i++){await step(pg,1);shelf=await G(pg,()=>!!(__game.P.plat&&__game.P.plat.id==='shelf'));}
    t.ok(shelf,'C: a second jump with → lands on the cliff shelf');
    await pg.keyboard.up('KeyD');await step(pg,2);await t.shot(pg,'tell_3_shelf');
    // drop down: walking off the shelf falls to the road
    await hold(pg,'KeyA',60);await up(pg,'KeyA',30);
    t.ok(await G(pg,()=>!__game.P.plat&&__game.P.y===__game.GROUND),'C: walking off the shelf drops back to the road');
    await place(pg,330);await tap(pg,'Space',4);await step(pg,50);await pg.keyboard.down('Space');await pg.keyboard.down('KeyD');await step(pg,5);await pg.keyboard.up('Space');
    for(let i=0;i<120&&!(await G(pg,()=>__game.sec.in||!!__game.sec.tr));i++)await step(pg,1);
    await pg.keyboard.up('KeyD');await waitTr(pg);
    s=await sec(pg);t.ok(s.in,'C: walking on into the cave mouth goes in (河神龕)');
    await step(pg,60);await t.shot(pg,'room_3_enter');
    const R=await G(pg,()=>__game.SEC_ROOM);await walkTo(pg,R.wake+40);await step(pg,30);
    s=await sec(pg);t.ok(s.room.woke&&s.secEn===3,'C: the valley\'s foes wake ('+s.secEn+')');await t.shot(pg,'room_3_fight');
    t.ok(await clearRoom(pg),'C: room cleared');await G(pg,()=>{__game.P.inv=0;});await walkTo(pg,R.altar);await step(pg,20);
    t.ok(await G(pg,()=>__game.relic.got.includes('seal')),'C: 福德印 taken');await step(pg,30);await t.shot(pg,'card_seal');
    await step(pg,240);await walkTo(pg,R.stele,'KeyA');await tap(pg,'KeyF');await step(pg,40);await t.shot(pg,'room_3_stele');
    // 福德印: +4 HP for each small foe felled
    await G(pg,()=>__game.relicToggle('seal'));
    await walkTo(pg,R.door+20,'KeyA');await tap(pg,'KeyF');await waitTr(pg);
    s=await sec(pg);
    t.ok(!s.in&&await G(pg,()=>__game.P.plat&&__game.P.plat.id==='shelf'&&__game.P.face===-1),'C: leaving puts the monkey back on the shelf, facing the way down');
    await hold(pg,'KeyA',60);await up(pg,'KeyA',30);
    const kh=await G(pg,()=>{const g=__game,P=g.P;const e=g.enemies.find(e=>!e.dead&&!e.noEss&&e.type!=='cinder');if(!e)return null;P.hp=50;e.held=0;g.damageEnemy(e,{dmg:9999,heavy:true,lv:2});for(let i=0;i<5;i++)g.step(1/60);return{hp:P.hp,t:e.type};});
    t.ok(kh&&kh.hp===54,'C: 福德印: felling a '+(kh&&kh.t)+' heals 4 (hp 50 → '+(kh&&kh.hp)+')');
    t.ok(await G(pg,()=>JSON.parse(localStorage.getItem('gunpo-ach')).u.includes('relic')),'C: 拾遺 unlocked by a 秘境 法寶 too');
    await pg.close();}

  // ================= D. touch (844×390 and 740×360): the 震岳 with the pad buttons, the prompts by tapping, audits clean
  for(const [w,h] of [[844,390],[740,360]]){
    const pg=await page({ctx:{viewport:{width:w,height:h},deviceScaleFactor:1,isMobile:true,hasTouch:true},tag:'D'+w});
    await boot(pg,{'gunpo-save':mkSave({ch:1})});
    t.ok(await G(pg,()=>matchMedia('(pointer: coarse)').matches),'D '+w+'×'+h+': touch UI');
    await t.tapRect(pg,"h.tag==='title0'");await step(pg,10);await step(pg,270);await holdRoad(pg);
    const btn=async k=>{const r=await G(pg,k=>{const b=document.querySelector('#pad [data-k='+k+']').getBoundingClientRect();return{x:b.left+b.width/2,y:b.top+b.height/2};},k);await pg.touchscreen.tap(r.x,r.y);};
    await place(pg,497);await G(pg,()=>{__game.P.st=__game.P.maxSt;});
    await btn('attack');await step(pg,10);await btn('attack');
    for(let i=0;i<30&&!(await G(pg,()=>__game.P.state==='attack'&&__game.P.combo===1));i++)await step(pg,1);await step(pg,3);await btn('heavy');await step(pg,50);
    let s=await sec(pg);t.ok(s.site.open,'D '+w+': light, light, heavy on the touch buttons breaks the wall');
    await place(pg,575);await step(pg,4);
    const pr=await t.hitRects(pg,"h.tag==='secIn'");
    t.ok(pr.length===1,'D '+w+': the 「進入」 prompt is a tap target');
    const a1=await audit(pg,'sec_in');t.ok(a1.issues.length===0,'D '+w+': entrance prompt audits clean '+JSON.stringify(a1.issues));
    await t.shot(pg,w+'x'+h+'_wall_prompt');
    await t.tapRect(pg,"h.tag==='secIn'",0,0);await waitTr(pg);
    t.ok((await sec(pg)).in,'D '+w+': tapping it goes in');
    const R=await G(pg,()=>__game.SEC_ROOM);
    // the stele, then the door, by tapping
    await G(pg,()=>{const g=__game,s=JSON.parse(localStorage.getItem('gunpo-save'));});
    await place(pg,R.stele);await step(pg,4);
    const a2=await audit(pg,'sec_read');t.ok((await t.hitRects(pg,"h.tag==='secRead'")).length===1&&a2.issues.length===0,'D '+w+': 讀碑 is a tap target, audits clean '+JSON.stringify(a2.issues));
    await t.tapRect(pg,"h.tag==='secRead'",0,0);await step(pg,40);t.ok(await G(pg,()=>!!__game.sec.read),'D '+w+': tapping reads the 碑文');
    await t.shot(pg,w+'x'+h+'_stele');
    await place(pg,R.door+20);await step(pg,4);
    const a3=await audit(pg,'sec_out');t.ok((await t.hitRects(pg,"h.tag==='secOut'")).length===1&&a3.issues.length===0,'D '+w+': 離開 is a tap target, audits clean '+JSON.stringify(a3.issues));
    await t.shot(pg,w+'x'+h+'_door');
    await t.tapRect(pg,"h.tag==='secOut'",0,0);await waitTr(pg);t.ok(!(await sec(pg)).in,'D '+w+': tapping 離開 leaves');
    // the ◀ button alone also gets out (hold into the opening)
    await t.tapRect(pg,"h.tag==='secIn'",0,0);await waitTr(pg);await place(pg,R.l+30);
    const lb=await G(pg,()=>{const b=document.querySelector('#pad [data-k=left]');if(!b)return null;const r=b.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2};});
    if(lb){const cdp=await pg.context().newCDPSession(pg);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:lb.x,y:lb.y}]});await step(pg,40);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await waitTr(pg);
      t.ok(!(await sec(pg)).in,'D '+w+': holding ◀ into the opening leaves');}
    else t.ok(false,'D '+w+': no ◀ button found');
    await pg.close();}

  // ================= E. old saves, corrupt storage, achievements (洞天尋幽, 囊括山河 goal / old unlock), counters
  {const pg=await page({tag:'E'});
    // an old save from before the 秘境 (no secOpen / secDone, no gunpo-secrets) and an old 囊括山河 for six relics
    await boot(pg,{'gunpo-save':JSON.stringify({diff:1,ch:2,ng:0,up:{hp:1},ess:40,elapsed:120,stats:{hits:0,perfect:0,deaths:0,counters:0},cp:'start'}),
      'gunpo-relics':JSON.stringify({v:1,got:['mirror','fang','bamboo','beads','ladle','coal'],eq:['mirror']}),'gunpo-ach':JSON.stringify({u:['relic','relics','ch1'],c:0,s:0})});
    await continueJourney(pg);await step(pg,270);
    let s=await sec(pg);
    t.ok(s.live&&s.open===0&&s.done===0&&s.found.length===0&&s.site&&s.site.kind==='fall','E: an old save loads: no bits, nothing found, the 冰簾 there');
    const ach=await G(pg,()=>{const A=__game.ACH,r=A.find(a=>a.id==='relics'),q=A.find(a=>a.id==='secrets');return{n:A.length,u:__game.achGot,rg:r.goal,rp:r.prog(),qg:q.goal,qp:q.prog(),qn:q.name};});
    t.ok(ach.n===24&&ach.u.includes('relics')&&ach.rg===9&&ach.rp===6,'E: 囊括山河 earned on the older six is kept (goal now 9, 6 / 9), 24 achievements '+JSON.stringify(ach));
    t.ok(ach.qg===3&&ach.qp===0&&ach.qn==='洞天尋幽','E: 洞天尋幽 asks for the three 秘境 (0 / 3)');
    // the 土地公's hint: only once this chapter's boss has fallen (or from 二周目)
    const talks=async()=>{const out=[];for(let i=0;i<3;i++){out.push(await G(pg,()=>{__game.openShop(0);const t=__game.shopTalk;__game.closeShop();return t;}));await step(pg,5);}return out;};
    await boot(pg,{'gunpo-save':mkSave({ch:1}),'gunpo-relics':JSON.stringify({v:1,got:['mirror','fang'],eq:[]})});await continueJourney(pg);await step(pg,270);await holdRoad(pg);
    let tk=await talks();t.ok(!tk.some(x=>x.includes('墨痕')),'E: before 蒼牙狼王 falls the 土地公 keeps the 秘境 to himself '+JSON.stringify(tk));
    await boot(pg,{'gunpo-save':mkSave({ch:1}),'gunpo-relics':JSON.stringify({v:1,got:['mirror','fang'],eq:[]}),'gunpo-ach':JSON.stringify({u:['ch1'],c:0,s:0})});await continueJourney(pg);await step(pg,270);await holdRoad(pg);
    tk=await talks();t.ok(tk.some(x=>x.includes('墨痕石壁')&&x.includes('震岳')),'E: on a revisit after beating him, the 土地公 points at the 墨痕石壁 '+JSON.stringify(tk));
    // 洞天尋幽 on the third
    await boot(pg,{'gunpo-save':mkSave({ch:3}),'gunpo-secrets':JSON.stringify({v:1,found:[1,2],read:[]})});
    await continueJourney(pg);await step(pg,270);await holdRoad(pg);
    t.ok(!(await G(pg,()=>__game.achGot.includes('secrets'))),'E: two found: not yet');
    await G(pg,()=>{__game.sec.site.open=true;__game.secGo('in');});await waitTr(pg);
    t.ok(await G(pg,()=>__game.achGot.includes('secrets'))&&(await saved(pg)).found.join()==='1,2,3','E: the third 秘境 unlocks 洞天尋幽');
    // corrupt / odd gunpo-secrets and save bits
    await boot(pg,{'gunpo-secrets':'{nope','gunpo-save':mkSave({ch:1,secOpen:'x',secDone:-1})});
    t.ok(await G(pg,()=>__game.sec.found.length===0),'E: corrupt gunpo-secrets reads as empty');
    await continueJourney(pg);await step(pg,30);s=await sec(pg);
    t.ok(s.open===0&&(s.done&~14)===0,'E: odd secOpen / secDone values are sanitised ('+s.open+', '+s.done+')');
    await boot(pg,{'gunpo-secrets':JSON.stringify({v:1,found:[3,9,'1',2,2],read:{}})});
    t.ok((await G(pg,()=>__game.sec.found.join()))==='2,3'&&(await G(pg,()=>__game.sec.readL.length))===0,'E: unknown entries are dropped');
    // counters: 法寶 page and 山河圖 (title › 百妖錄), 旅程回顧
    await boot(pg,{'gunpo-save':mkSave({ch:3,secOpen:6,secDone:2}),'gunpo-secrets':JSON.stringify({v:1,found:[1,2],read:[1]}),
      'gunpo-relics':JSON.stringify({v:1,got:['mirror','knife','mat'],eq:['knife']}),'gunpo-ach':JSON.stringify({u:['ch1','ch2'],c:0,s:0})});
    await step(pg,2);await G(pg,()=>{const g=__game;const i=g.mainLabels.findIndex(l=>l.startsWith('百妖錄'));while(g.titleSel!==i){g.press('down');g.release('down');}g.press('attack');g.release('attack');});
    const lbl=await G(pg,()=>__game.mainLabels.find(l=>l.startsWith('百妖錄')));
    t.ok(/法寶 3 \/ 9/.test(lbl),'E: the title item counts 法寶 n / 9 ('+lbl+')');
    for(let i=0;i<3;i++)await G(pg,()=>{__game.press('right');__game.release('right');});await step(pg,5);
    t.ok(await G(pg,()=>__game.loreTab===3),'E: 法寶 tab');await t.shot(pg,'lore_relics9');
    await G(pg,()=>{__game.press('right');__game.release('right');});await step(pg,5);
    for(let i=0;i<4;i++){await G(pg,()=>{__game.press('down');__game.release('down');});}await step(pg,5);await t.shot(pg,'map_detail');
    await pg.close();}

  // ================= F. 二周目: the bits start over, the foes come back (an elite), 靈蘊 instead of a second relic
  {const pg=await page({tag:'F'});
    await boot(pg,{'gunpo-save':mkSave({ch:1,ng:1,up:{hp:3,atk:3,st:2}}),'gunpo-relics':JSON.stringify({v:1,got:['knife'],eq:[]}),'gunpo-secrets':JSON.stringify({v:1,found:[1],read:[1]})});
    await continueJourney(pg);await step(pg,270);await holdRoad(pg);
    let s=await sec(pg);t.ok(s.site&&!s.site.open&&s.open===0,'F: 二周目: the wall stands again');
    await place(pg,497);await zhenyue(pg);s=await sec(pg);t.ok(s.site.open,'F: 震岳 opens it again');
    await place(pg,575);await tap(pg,'KeyF');await waitTr(pg);
    const R=await G(pg,()=>__game.SEC_ROOM);await walkTo(pg,R.wake+40);await step(pg,30);
    const el=await G(pg,()=>__game.enemies.filter(e=>e.sec&&e.elite).map(e=>e.type));
    t.ok(el.length===1,'F: the foes come back with an elite among them ('+el+')');
    const ess0=await G(pg,()=>__game.run.ess);
    t.ok(await clearRoom(pg),'F: cleared');await step(pg,60);
    const ess1=await G(pg,()=>__game.run.ess),want=await G(pg,()=>Math.round(40*1*(1.5)));
    s=await sec(pg);t.ok(!s.room.orb&&ess1-ess0===want&&(await G(pg,()=>__game.relic.got.join()))==='knife','F: the 法寶 already found: +'+(ess1-ess0)+' 靈蘊 instead (want '+want+'), no orb');
    await G(pg,()=>{__game.P.inv=0;});await t.shot(pg,'ng_room_cleared');
    await pg.close();}

  // ================= G. modes without 秘境: Boss 挑戰, 修行場, 百妖擂台, 今日試煉; the balance bot unless it opts in; 頭目 / boss untouched
  {const pg=await page({tag:'G'});
    await boot(pg,{});await tap(pg,'KeyS');await tap(pg,'Enter');await tap(pg,'Enter');await step(pg,5);
    let s=await sec(pg);t.ok(await G(pg,()=>!!__game.run.rush)&&!s.live&&!s.site,'G: Boss 挑戰: no 秘境');
    await boot(pg,{});await G(pg,()=>__game.startDojo());await step(pg,5);
    s=await sec(pg);t.ok(await G(pg,()=>!!__game.run.dojo)&&!s.live&&!s.site,'G: 修行場: no 秘境');
    await boot(pg,{});await G(pg,()=>__game.startRing(1));await step(pg,30);
    s=await sec(pg);t.ok(await G(pg,()=>!!__game.run.ring)&&!s.live&&!s.site,'G: 百妖擂台: no 秘境');
    await boot(pg,{});await G(pg,()=>{__game.trialDate='2026-12-08';__game.startTrial();});await step(pg,30);
    s=await sec(pg);t.ok(await G(pg,()=>!!__game.run.trial&&!!__game.run.rush)&&!s.live&&!s.site,'G: 今日試煉: no 秘境');
    await boot(pg,{'gunpo-save':mkSave({ch:1})});await G(pg,()=>{window.__bot={newBrain:()=>null};});await continueJourney(pg);
    s=await sec(pg);t.ok(!s.live&&!s.site,'G: the balance bot without opt-in: no 秘境');
    await boot(pg,{'gunpo-save':mkSave({ch:1})});await G(pg,()=>{window.__bot={newBrain:()=>null,secrets:true};});await continueJourney(pg);
    s=await sec(pg);const rl=await G(pg,()=>({live:__game.relic.live,sites:__game.relic.sites.length}));
    t.ok(s.live&&s.site&&rl.live&&rl.sites===0,'G: window.__bot.secrets: the 秘境 (and their 法寶) but not the six road sites '+JSON.stringify(rl));
    // inside a room the 頭目 trigger (x 1615) and its lair (1945) are inert, and the road's 頭目 is still asleep afterwards
    await boot(pg,{'gunpo-save':mkSave({ch:1})});await continueJourney(pg);await step(pg,270);await holdRoad(pg);
    await G(pg,()=>{__game.sec.site.open=true;__game.secGo('in');});await waitTr(pg);
    await G(pg,()=>{__game.P.inv=999;});await walkTo(pg,2000);await step(pg,60);
    const sb=await G(pg,()=>({on:__game.sub&&__game.sub.on,boss:__game.bossStarted,ch:__game.worldCh}));
    t.ok(!sb.on&&!sb.boss,'G: walking past x 1615 / 1945 inside the room starts no 頭目 fight '+JSON.stringify(sb));
    await G(pg,()=>__game.secGo('out'));await waitTr(pg);
    const lair=await G(pg,()=>__game.enemies.some(e=>e.state==='lair'));
    t.ok(lair,'G: back on the road the 頭目 still waits in its lair');
    // the 頭目 fight and the boss start as before after a visit
    await G(pg,()=>{const P=__game.P;P.x=1640;P.inv=999;});await step(pg,90);
    t.ok(await G(pg,()=>!!(__game.sub&&__game.sub.on)),'G: the 頭目 fight starts at its trigger after a visit');
    // 畫面效果 低: the entrance and the room still draw and work
    await boot(pg,{'gunpo-save':mkSave({ch:2}),'gunpo-fx':'0'});await continueJourney(pg);await step(pg,270);await holdRoad(pg);
    const fx=await G(pg,()=>__game.SET?__game.SET.fx:null);
    await place(pg,420);await step(pg,32);t.ok((await sec(pg)).prompt==='走進水簾','G: 畫面效果 低 ('+fx+'): the waterfall works');await t.shot(pg,'lowfx_fall');
    await tap(pg,'KeyF');await waitTr(pg);await step(pg,30);t.ok((await sec(pg)).in,'G: 畫面效果 低: inside');await t.shot(pg,'lowfx_room');
    // ↑ works at the 秘境 prompts as at a 土地祠 (and does not jump there)
    await place(pg,1320);await step(pg,6);let pr=(await sec(pg)).prompt;await tap(pg,'ArrowUp');await waitTr(pg);await step(pg,20);
    t.ok(pr&&pr.k==='out'&&!(await sec(pg)).in,'H: ↑ at the way out leaves the room ('+JSON.stringify(pr)+')');
    await place(pg,420);await step(pg,32);const y0=await G(pg,()=>__game.P.y);await tap(pg,'ArrowUp');await step(pg,2);const y1=await G(pg,()=>__game.P.y);await waitTr(pg);await step(pg,20);
    t.ok((await sec(pg)).in&&y1>=y0-1,'H: ↑ behind the waterfall goes in instead of jumping');
    await pg.close();}
},{timeout:900000});
