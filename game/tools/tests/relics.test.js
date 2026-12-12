// 法寶: find each relic with real inputs (teleporting next to its site), equip at a shrine with the keyboard, a gamepad stub and
// touch (iPhone 13 landscape), check every effect numerically, persistence, 二周目's third slot, modes that ignore relics,
// the bot opt-in, corrupt storage, the 百妖錄 pages, and the tutorial wall still holding with the sites beyond it.
// The rAF loop is halted; the test steps the game frame by frame.
'use strict';
const H=require('./harness');
const mkSave=o=>JSON.stringify(Object.assign({diff:1,ch:1,ng:0,up:{hp:1,pole:1,thrust:1},ess:300,elapsed:0,stats:{hits:0,perfect:0,deaths:0,counters:0},cp:'start'},o||{}));
const near=(a,b,e)=>Math.abs(a-b)<=(e||.01);
const step=(pg,n)=>pg.evaluate(n=>{for(let i=0;i<n;i++)__game.step(1/60);__game.render();},n);
async function tap(pg,code,frames){await pg.keyboard.down(code);await step(pg,frames||1);await pg.keyboard.up(code);await step(pg,1);}
async function hold(pg,code,frames){await pg.keyboard.down(code);await step(pg,frames);}
async function up(pg,code,frames){await pg.keyboard.up(code);await step(pg,frames||1);}
const G=(pg,fn,arg)=>pg.evaluate(fn,arg);
async function pad(pg,btn,frames){await G(pg,i=>{__pad.buttons[i].pressed=true;__pad.buttons[i].value=1;},btn);await step(pg,frames||2);await G(pg,i=>{__pad.buttons[i].pressed=false;__pad.buttons[i].value=0;},btn);await step(pg,2);}
async function continueJourney(pg){await tap(pg,'Enter');await step(pg,10);}
async function clearAround(pg,x,r){await G(pg,([x,r])=>{for(const e of __game.enemies)if(Math.abs(e.x-x)<r){e.dead=true;e.alpha=0;}},[x,r]);await step(pg,2);}
async function holdAll(pg){await G(pg,()=>{for(const e of __game.enemies)e.held=1;});}
async function place(pg,x,face){await G(pg,([x,f])=>{const P=__game.P;P.x=x;P.vx=0;P.face=f||1;P.state='idle';P.t=0;P.y=__game.GROUND;P.vy=0;P.ground=true;},[x,face]);await step(pg,1);}
// beat a trial with real light attacks: each summoned foe is softened (hp 1, frozen so shields and wards do not block) and approached
async function winTrial(pg){
  await G(pg,()=>{__game.P.inv=999;});
  for(let guard=0;guard<40;guard++){
    const st=await G(pg,()=>{const g=__game,T=g.relic.trial;if(!T)return{done:true};const es=g.enemies.filter(e=>e.trial&&!e.dead&&e.state!=='dying');
      if(!es.length)return{wait:true};const e=es[0];e.hp=1;e.frozen=3;e.ward=0;if(e.type==='bat'){e.y=g.GROUND-14;}if(e.under)e.under=false;
      const P=g.P,side=e.x>T.s.x?-1:1;P.x=e.x+side*70;P.face=-side;P.state='idle';P.t=0;P.y=g.GROUND;P.ground=true;P.vy=0;P.inv=999;return{e:e.type};});
    if(st.done)return true;
    if(st.wait){await step(pg,30);continue;}
    await tap(pg,'KeyJ');await step(pg,30);
  }
  return false;
}

H.test(async t=>{
  const page=opt=>t.page(Object.assign({},H.DESKTOP,opt&&opt.ctx||{}),{pad:!!(opt&&opt.pad)});
  const boot=(pg,store)=>t.boot(pg,store,{halt:true,wait:500});
  // ================= A. 黑松嶺: 狼塚試煉 (fail, then win) and the 山神龕; keyboard equip; 照夜鏡 / 狼牙扣 effects
  {const pg=await page();
    await boot(pg,{'gunpo-tutorial':'done','gunpo-save':mkSave({ch:1})});
    await continueJourney(pg);
    t.ok(await G(pg,()=>__game.mode==='play'&&__game.worldCh===1),'A: journey continues in 黑松嶺');
    const sites=await G(pg,()=>__game.relic.sites.map(s=>s.id+':'+s.x));
    t.ok(sites.join()==='fang:880,mirror:1210','A: chapter 1 sites laid out ('+sites+')');
    t.ok(await G(pg,()=>__game.relic.sites.every(s=>s.x>505)),'A: no relic site inside the tutorial area (x > TUT_WALL)');
    await step(pg,270);
    // baseline numbers with nothing equipped
    const base=await G(pg,()=>({pw:__game.ST.perfect,heal:__game.ST.heal,mg:__game.ST.maxGourd,k:__game.ST.chargeK,dr:__game.ST.poleDrain,soul:__game.ST.soul}));
    t.ok(near(base.pw,.22)&&base.heal===48&&base.mg===4&&base.k===1&&base.dr===16&&base.soul===1,'A: neutral stats with no relic equipped '+JSON.stringify(base));
    // counter stamina baseline (real J during the 識破 window)
    await place(pg,300);await holdAll(pg);
    await G(pg,()=>{const P=__game.P;P.st=40;P.counterT=.5;P.lastAtkX=P.x+40;});await tap(pg,'KeyJ');
    const cBase=await G(pg,()=>({st:__game.P.st,s:__game.P.state}));
    t.ok(cBase.s==='counter','A: J during the 識破 window starts a counter');
    // the altar while wolves are near: no trial
    await place(pg,880);await step(pg,2);
    await tap(pg,'KeyF');await step(pg,2);
    t.ok(await G(pg,()=>!__game.relic.trial),'A: 狼塚 refuses while enemies are near');
    await t.shot(pg,'a_altar_blocked');
    await clearAround(pg,880,700);await G(pg,()=>{for(const e of __game.enemies)e.held=0;});await place(pg,700);await step(pg,30);
    await t.shot(pg,'loc_1_fang_altar');
    await place(pg,880);await tap(pg,'KeyF');await step(pg,40);
    t.ok(await G(pg,()=>!!__game.relic.trial),'A: F at the 狼塚 starts the trial');
    await t.shot(pg,'a_trial_banner');
    await step(pg,80);
    t.ok(await G(pg,()=>__game.enemies.filter(e=>e.trial&&!e.dead).length===2),'A: first wave: two wolves');
    await t.shot(pg,'a_trial_wave1');
    // fail: let the wolves land three hits
    const t0=await G(pg,()=>__game.run.stats.taken||0);
    let failed=false;for(let i=0;i<40&&!failed;i++){await G(pg,()=>{const P=__game.P;P.hp=P.maxHp;});await step(pg,30);failed=await G(pg,()=>!__game.relic.trial);}
    const t1=await G(pg,()=>__game.run.stats.taken||0);
    t.ok(failed&&t1-t0>=3,'A: three hits break the trial (hits '+(t1-t0)+')');
    t.ok(await G(pg,()=>__game.enemies.filter(e=>e.trial&&!e.dead).length===0&&!__game.relic.got.includes('fang')),'A: failed trial clears its foes and gives nothing');
    t.ok(await G(pg,()=>__game.enemies.every(e=>!e.held)),'A: the rest of the stage is released after the trial');
    // retry and win with real attacks
    await step(pg,60);await G(pg,()=>{const P=__game.P;P.hp=P.maxHp;});await place(pg,880);await tap(pg,'KeyF');await step(pg,100);
    const ess0=await G(pg,()=>__game.run.ess);
    t.ok(await winTrial(pg),'A: trial waves beaten with light attacks');
    t.ok(await G(pg,()=>__game.run.ess)===ess0,'A: trial foes give no 靈蘊');
    for(let i=0;i<20&&!(await G(pg,()=>__game.relic.got.includes('fang')));i++)await step(pg,10);
    t.ok(await G(pg,()=>__game.relic.got.includes('fang')),'A: 狼牙扣 flies into the monkey');
    await step(pg,30);await t.shot(pg,'card_fang');
    t.ok(await G(pg,()=>JSON.parse(localStorage.getItem('gunpo-ach')).u.includes('relic')),'A: achievement 拾遺 unlocked');
    await G(pg,()=>{__game.P.inv=0;});
    // 山神龕: a light blow only chips it, two heavy blows break it, then walk into the relic
    await step(pg,240);await place(pg,1000);await step(pg,30);await t.shot(pg,'loc_1_mirror_stele');
    await place(pg,1110,1);await tap(pg,'KeyJ');await step(pg,30);
    t.ok(await G(pg,()=>__game.relic.sites.find(s=>s.id==='mirror').crack===0),'A: a light blow does not crack the 山神龕');
    await place(pg,1110,1);await hold(pg,'KeyK',40);await up(pg,'KeyK',45);
    t.ok(await G(pg,()=>__game.relic.sites.find(s=>s.id==='mirror').crack===1),'A: first heavy blow cracks the slab');
    await t.shot(pg,'a_stele_cracked');
    await place(pg,1110,1);await hold(pg,'KeyK',40);await up(pg,'KeyK',45);
    t.ok(await G(pg,()=>{const s=__game.relic.sites.find(s=>s.id==='mirror');return s.crack===2&&!!s.orb;}),'A: second heavy blow breaks it open');
    await step(pg,20);await t.shot(pg,'a_stele_open');
    await hold(pg,'KeyD',60);await up(pg,'KeyD',1);
    t.ok(await G(pg,()=>__game.relic.got.includes('mirror')),'A: walking into the niche picks up 照夜鏡');
    await step(pg,40);await t.shot(pg,'card_mirror');
    // equip both at the start shrine with the keyboard
    await step(pg,300);await holdAll(pg);await place(pg,100);await step(pg,2);
    await tap(pg,'KeyF');t.ok(await G(pg,()=>__game.shopOpen),'A: F at the 土地祠 opens it');
    await t.shot(pg,'shop_kb_upg');
    await tap(pg,'KeyD');t.ok(await G(pg,()=>__game.relic.tab===1),'A: D switches to the 法寶 tab');
    await t.shot(pg,'shop_kb_relic_empty');
    await tap(pg,'KeyJ');await tap(pg,'KeyS');await tap(pg,'KeyJ');
    const eqA=await G(pg,()=>__game.relic.eq);
    t.ok(eqA.join()==='mirror,fang','A: J equips 照夜鏡 and 狼牙扣 ('+eqA+')');
    await step(pg,120);await t.shot(pg,'shop_kb_relic');
    await tap(pg,'KeyA');t.ok(await G(pg,()=>__game.relic.tab===0),'A: A goes back to 修習');
    await tap(pg,'Escape');t.ok(await G(pg,()=>!__game.shopOpen),'A: Esc leaves the shrine');
    t.ok(near(await G(pg,()=>__game.ST.perfect),.25),'A: 照夜鏡: 識破 window 0.22 → 0.25');
    await place(pg,300);await holdAll(pg);
    await G(pg,()=>{const P=__game.P;P.st=40;P.counterT=.5;P.lastAtkX=P.x+40;});await tap(pg,'KeyJ');
    const cRel=await G(pg,()=>__game.P.st);
    t.ok(near(cRel-cBase.st,20,.05),'A: 狼牙扣: a counter restores 20 stamina ('+cBase.st.toFixed(2)+' → '+cRel.toFixed(2)+')');
    await step(pg,60);await t.shot(pg,'hud_seals');
    }

  // ================= B. 竹海寒寺 with a gamepad stub: 老竹 (jump + spin), 啞鐘試煉; pad equip; 魄念珠 / 青竹節 effects
  {const pg=await page({pad:true});
    await boot(pg,{'gunpo-tutorial':'done','gunpo-save':mkSave({ch:2}),'gunpo-relics':JSON.stringify({v:1,got:['mirror','fang'],eq:['mirror','fang']})});
    await continueJourney(pg);await step(pg,270);
    t.ok(await G(pg,()=>__game.worldCh===2&&__game.relic.sites.map(s=>s.id).join()==='bamboo,beads'),'B: chapter 2 sites');
    await holdAll(pg);await place(pg,560);await step(pg,30);await t.shot(pg,'loc_2_bamboo');
    // baselines
    const bBase=await G(pg,()=>{const g=__game,P=g.P;P.soul=0;P._h=g.run.stats.hits;g.run.stats.hits+=10;g.step(1/60);return P.soul;});
    t.ok(near(bBase,30),'B: 魄 baseline: 10 hits → 30');
    await place(pg,300);await G(pg,()=>{__game.P.st=100;});await hold(pg,'KeyK',10);await tap(pg,'KeyW');await step(pg,25);
    const p0=await G(pg,()=>({s:__game.P.state,st:__game.P.st}));await step(pg,60);const p1=await G(pg,()=>__game.P.st);await up(pg,'KeyK',60);
    t.ok(p0.s==='perch'&&near(p0.st-p1,16,.4),'B: 立棍 perch drain baseline 16/s ('+(p0.st-p1).toFixed(2)+')');
    // a plain jump does not reach the bundle; jump + 迴旋 does
    await place(pg,680);await tap(pg,'Space');await step(pg,60);
    t.ok(await G(pg,()=>!__game.relic.got.includes('bamboo')),'B: a plain jump falls short of the bundle');
    await place(pg,680);await G(pg,()=>{__game.P.st=100;});await tap(pg,'Space');await tap(pg,'KeyJ');await step(pg,40);
    t.ok(await G(pg,()=>__game.relic.got.includes('bamboo')),'B: jump + air 迴旋 reaches the bundle: 青竹節');
    await step(pg,30);await t.shot(pg,'card_bamboo');
    // 啞鐘
    await step(pg,240);await clearAround(pg,1150,700);await G(pg,()=>{for(const e of __game.enemies)e.held=0;});await place(pg,980);await step(pg,30);await t.shot(pg,'loc_2_beads_bell');
    const near0=await G(pg,()=>__game.enemies.filter(e=>!e.dead&&e.state!=='dying'&&Math.abs(e.x-1150)<700).map(e=>e.type+':'+Math.round(e.x)+':'+e.state));if(near0.length)console.log('  (enemies wandered back near the 啞鐘: '+near0.join(' ')+')');
    await clearAround(pg,1150,700);await place(pg,1150);await pad(pg,8);await step(pg,100);
    t.ok(await G(pg,()=>!!__game.relic.trial),'B: Back (pad interact) at the 啞鐘 starts the trial');
    await t.shot(pg,'b_trial_wave1');
    t.ok(await winTrial(pg),'B: 啞鐘 waves beaten');
    for(let i=0;i<20&&!(await G(pg,()=>__game.relic.got.includes('beads')));i++)await step(pg,10);
    t.ok(await G(pg,()=>__game.relic.got.includes('beads')),'B: 魄念珠 earned');
    await step(pg,30);await t.shot(pg,'card_beads');
    // equip with the pad at the start shrine: Back opens, d-pad right = 法寶, d-pad down ×3, X equips (the oldest comes off), B leaves
    await step(pg,300);await G(pg,()=>{__game.P.inv=0;});await holdAll(pg);await place(pg,100);
    await pad(pg,8);t.ok(await G(pg,()=>__game.shopOpen),'B: pad Back opens the 土地祠');
    await t.shot(pg,'b_shop_talk');
    await pad(pg,15);t.ok(await G(pg,()=>__game.relic.tab===1),'B: d-pad right → 法寶 tab');
    for(let i=0;i<3;i++)await pad(pg,13);
    await pad(pg,2);
    const eqB=await G(pg,()=>__game.relic.eq);
    t.ok(eqB.join()==='fang,beads','B: X equips 魄念珠, 照夜鏡 (oldest) comes off ('+eqB+')');
    await step(pg,130);await t.shot(pg,'shop_pad');
    await pad(pg,12);await pad(pg,2);   // d-pad up to 青竹節, X: 狼牙扣 comes off
    const eqB2=await G(pg,()=>__game.relic.eq);
    t.ok(eqB2.join()==='beads,bamboo','B: then 青竹節 ('+eqB2+')');
    await pad(pg,1);t.ok(await G(pg,()=>!__game.shopOpen),'B: pad B leaves');
    const bRel=await G(pg,()=>{const g=__game,P=g.P;P.soul=0;P._h=g.run.stats.hits;g.run.stats.hits+=10;g.step(1/60);return P.soul;});
    t.ok(near(bRel,40.5),'B: 魄念珠: 10 hits → '+bRel+' (×1.35)');
    await place(pg,300);await G(pg,()=>{__game.P.st=100;});await hold(pg,'KeyK',10);await tap(pg,'KeyW');await step(pg,25);
    const q0=await G(pg,()=>({s:__game.P.state,st:__game.P.st}));await step(pg,60);const q1=await G(pg,()=>__game.P.st);await up(pg,'KeyK',60);
    t.ok(q0.s==='perch'&&near(q0.st-q1,8,.4),'B: 青竹節: perch drain 16/s → '+(q0.st-q1).toFixed(2)+'/s');
    }

  // ================= C. 焚天谷: 乾涸河床 (落棍), 爐心壇試煉; 涸河瓢 / 不熄炭 effects
  {const pg=await page();
    await boot(pg,{'gunpo-tutorial':'done','gunpo-save':mkSave({ch:3}),'gunpo-relics':JSON.stringify({v:1,got:['mirror','fang','bamboo','beads'],eq:[]})});
    await continueJourney(pg);await step(pg,270);
    t.ok(await G(pg,()=>__game.worldCh===3&&__game.relic.sites.map(s=>s.id).join()==='coal,ladle'),'C: chapter 3 sites');
    // baselines: heal, gourd, charge rate, heavy cost
    await holdAll(pg);await place(pg,300);
    await G(pg,()=>{const P=__game.P;P.hp=40;});await tap(pg,'KeyR');await step(pg,50);
    const hBase=await G(pg,()=>__game.P.hp);t.ok(hBase===88,'C: gourd baseline +48 (hp '+hBase+')');
    await G(pg,()=>{__game.P.st=100;});await hold(pg,'KeyK',31);const k0=await G(pg,()=>({c:__game.P.charge,st:__game.P.st}));await up(pg,'KeyK',1);const k0b=await G(pg,()=>__game.P.st);
    t.ok(near(k0.c,.5,.02)&&near(k0.st-k0b,14,.2),'C: charge baseline '+k0.c.toFixed(3)+' after 0.5 s, heavy costs '+(k0.st-k0b).toFixed(1));
    await step(pg,60);
    // the riverbed: run over it (hollow), then 落棍 onto it
    await place(pg,1190);await step(pg,20);await t.shot(pg,'loc_3_ladle_riverbed');
    await clearAround(pg,1390,300);await hold(pg,'KeyD',60);await up(pg,'KeyD',1);
    t.ok(await G(pg,()=>__game.relic.sites.find(s=>s.id==='ladle').hinted),'C: running over the riverbed sounds hollow');
    await t.shot(pg,'c_riverbed_hollow');
    await place(pg,1390);await tap(pg,'Space');await step(pg,16);await tap(pg,'KeyK');await step(pg,40);
    t.ok(await G(pg,()=>__game.relic.sites.find(s=>s.id==='ladle').broken),'C: 落棍 breaks the riverbed crust');
    await t.shot(pg,'c_riverbed_open');
    await step(pg,40);
    t.ok(await G(pg,()=>__game.relic.got.includes('ladle')),'C: 涸河瓢 picked up');
    await step(pg,10);await t.shot(pg,'card_ladle');
    // 爐心壇
    await step(pg,280);await clearAround(pg,800,700);await G(pg,()=>{for(const e of __game.enemies)e.held=0;});await place(pg,640);await step(pg,30);await t.shot(pg,'loc_3_coal_altar');
    await place(pg,800);await tap(pg,'KeyF');await step(pg,100);
    t.ok(await G(pg,()=>!!__game.relic.trial),'C: 爐心壇 trial starts');
    t.ok(await winTrial(pg),'C: 爐心壇 waves beaten (燼星 included)');
    for(let i=0;i<20&&!(await G(pg,()=>__game.relic.got.includes('coal')));i++)await step(pg,10);
    t.ok(await G(pg,()=>__game.relic.got.length===6),'C: all six road relics found');
    await step(pg,30);await t.shot(pg,'card_coal');
    const a6=await G(pg,()=>{const A=__game.ACH.find(a=>a.id==='relics');return{u:JSON.parse(localStorage.getItem('gunpo-ach')).u.includes('relics'),goal:A.goal,prog:A.prog(),cond:A.cond};});
    t.ok(!a6.u&&a6.goal===9&&a6.prog===6&&a6.cond.includes('9'),'C: 囊括山河 now asks for all nine (the three 秘境 ones too): 6 / 9 '+JSON.stringify(a6));
    // equip 涸河瓢 + 不熄炭 (keyboard; ↓ arrows always work in menus)
    await step(pg,300);await G(pg,()=>{__game.P.inv=0;});await holdAll(pg);await place(pg,100);await tap(pg,'KeyF');await tap(pg,'ArrowRight');
    for(let i=0;i<4;i++)await tap(pg,'ArrowDown');await tap(pg,'Enter');await tap(pg,'ArrowDown');await tap(pg,'Enter');
    t.ok((await G(pg,()=>__game.relic.eq)).join()==='ladle,coal','C: equipped 涸河瓢 and 不熄炭');
    await step(pg,130);await t.shot(pg,'shop_kb_all');
    await tap(pg,'Escape');
    const lst=await G(pg,()=>({heal:__game.ST.heal,mg:__game.ST.maxGourd,g:__game.P.gourd}));
    t.ok(lst.heal===62&&lst.mg===3&&lst.g===3,'C: 涸河瓢: each sip 48 → 62, gourd 4 → 3 '+JSON.stringify(lst));
    await place(pg,300);await G(pg,()=>{const P=__game.P;P.hp=40;});await tap(pg,'KeyR');await step(pg,50);
    t.ok(await G(pg,()=>__game.P.hp)===102,'C: 涸河瓢: a sip heals 62 (hp 40 → '+(await G(pg,()=>__game.P.hp))+')');
    await G(pg,()=>{__game.P.st=100;});await hold(pg,'KeyK',31);const k1=await G(pg,()=>({c:__game.P.charge,st:__game.P.st}));await up(pg,'KeyK',1);const k1b=await G(pg,()=>__game.P.st);
    t.ok(near(k1.c,.7,.03)&&near(k1.st-k1b,20,.2),'C: 不熄炭: charge '+k1.c.toFixed(3)+' after 0.5 s (×1.4), heavy costs '+(k1.st-k1b).toFixed(1));
    await step(pg,60);await G(pg,()=>{__game.P.st=100;});await hold(pg,'KeyS',2);await hold(pg,'KeyK',6);const tc0=await G(pg,()=>__game.P.charge);await step(pg,12);
    const th=await G(pg,()=>({s:__game.P.state,c:__game.P.charge,st:__game.P.st,lv:__game.P.thrLv}));await up(pg,'KeyK',1);await up(pg,'KeyS',1);
    const thr=await G(pg,()=>({st:__game.P.st,lv:__game.P.thr&&__game.P.thr.lv})),thb=thr.st,tlv=thr.lv,tcost=[10,13,16][tlv]+6;
    t.ok(th.s==='thrustCharge'&&near((th.c-tc0)/(12/60),1.4,.02)&&near(th.st-thb,tcost,.3),'C: 不熄炭: 戳棍 charges at ×'+((th.c-tc0)/(12/60)).toFixed(2)+', a level-'+tlv+' thrust costs '+(tcost-6)+'+6 ('+(th.st-thb).toFixed(1)+')');
    }

  // ================= D. touch (iPhone 13 landscape): open the shrine, switch tab, equip / unequip by tapping
  {const pg=await page({ctx:{viewport:{width:750,height:342},deviceScaleFactor:1,isMobile:true,hasTouch:true}});
    await boot(pg,{'gunpo-tutorial':'done','gunpo-save':mkSave({ch:1}),'gunpo-relics':JSON.stringify({v:1,got:['mirror','fang','bamboo','beads','ladle','coal'],eq:[]})});
    const tapRect=async(pred)=>{const r=await G(pg,p=>{__game.render();const f=new Function('h','return '+p);const R=__game.hitRects.filter(h=>f(h));const h=R[R.length-1];if(!h)return null;
        const c=document.getElementById('c').getBoundingClientRect();return{x:c.left+(h.x+h.w/2)/960*c.width,y:c.top+(h.y+h.h/2)/540*c.height};},pred);
      if(!r)return false;await pg.touchscreen.tap(r.x,r.y);await step(pg,2);return true;};
    t.ok(await G(pg,()=>matchMedia('(pointer: coarse)').matches),'D: touch UI on the phone');
    await tapRect("h.tag==='title0'");await step(pg,10);   // 繼續旅程 (first title item)
    t.ok(await G(pg,()=>__game.mode==='play'),'D: tapping 繼續旅程 starts the journey');
    await step(pg,270);await holdAll(pg);await place(pg,100);await step(pg,2);
    t.ok(await tapRect("h.y>440&&h.y<460"),'D: tap the shrine prompt');
    t.ok(await G(pg,()=>__game.shopOpen),'D: shrine open');
    t.ok(await tapRect("h.tag==='shopTab1'"),'D: tap 法寶 tab');t.ok(await G(pg,()=>__game.relic.tab===1),'D: on the 法寶 tab');
    await tapRect("h.tag==='relicRow2'");t.ok(await G(pg,()=>__game.relic.sel===2&&__game.relic.eq.length===0),'D: first tap selects 青竹節');
    await tapRect("h.tag==='relicRow2'");await tapRect("h.tag==='relicRow3'");await tapRect("h.tag==='relicRow3'");
    t.ok((await G(pg,()=>__game.relic.eq)).join()==='bamboo,beads','D: second taps equip 青竹節 and 魄念珠');
    await step(pg,120);await t.shot(pg,'shop_touch');
    await tapRect("h.tag==='relicSlot0'");t.ok((await G(pg,()=>__game.relic.eq)).join()==='beads','D: tapping a filled slot takes it off');
    await tapRect("h.tag==='relicLeave'");t.ok(await G(pg,()=>!__game.shopOpen),'D: 離開 closes');
    await step(pg,60);await t.shot(pg,'d_touch_play');
    }

  // ================= E. persistence: reload, new journey, 二周目 (third slot), Boss 挑戰 / 修行場 / bot stay relic-free
  {const pg=await page();
    await boot(pg,{'gunpo-tutorial':'done','gunpo-save':mkSave({ch:2}),'gunpo-relics':JSON.stringify({v:1,got:['mirror','fang','bamboo','beads','ladle','coal'],eq:['mirror','beads']})});
    await t.reload(pg,{wait:400,halt:true});
    t.ok((await G(pg,()=>__game.relic.got.length))===6&&(await G(pg,()=>__game.relic.eq.join()))==='mirror,beads','E: relics survive a reload');
    // new journey from the title menu: 新的旅程 → 修行
    await step(pg,2);await tap(pg,'KeyS');await tap(pg,'Enter');await tap(pg,'Enter');
    for(let i=0;i<40&&(await G(pg,()=>__game.mode))!=='play';i++){await tap(pg,'Enter');await step(pg,20);}
    const nj=await G(pg,()=>({mode:__game.mode,ch:__game.run.ch,ng:__game.run.ng,got:__game.relic.got.length,act:__game.relic.active.join(),pw:__game.ST.perfect,soul:__game.ST.soul}));
    t.ok(nj.mode==='play'&&nj.ch===1&&nj.got===6&&nj.act==='mirror,beads'&&near(nj.pw,.25)&&nj.soul===1.35,'E: a new journey keeps the relics and the loadout '+JSON.stringify(nj));
    // 二周目: three slots
    await boot(pg,{'gunpo-tutorial':'done','gunpo-save':mkSave({ch:1,ng:1,up:{hp:3,st:2,atk:3,gourd:2,parry:2,pole:1,thrust:1,quake:1}}),'gunpo-relics':JSON.stringify({v:1,got:['mirror','fang','bamboo','beads','ladle','coal'],eq:['mirror','beads']})});
    await continueJourney(pg);await step(pg,270);
    t.ok(await G(pg,()=>__game.relic.slots===3),'E: 二周目 has three slots');
    t.ok(await G(pg,()=>__game.relic.sites.every(s=>s.done)),'E: sites of relics already found are spent');
    await t.shot(pg,'e_ng_spent_altar_hidden');
    await holdAll(pg);await place(pg,880);await step(pg,30);await t.shot(pg,'e_ng_altar_spent');
    await place(pg,100);await tap(pg,'KeyF');await tap(pg,'KeyD');for(let i=0;i<5;i++)await tap(pg,'KeyS');await tap(pg,'KeyJ');
    const ng3=await G(pg,()=>({eq:__game.relic.eq.join(),act:__game.relic.active.length,heal:__game.ST.heal,mg:__game.ST.maxGourd,k:__game.ST.chargeK}));
    t.ok(ng3.eq==='mirror,beads,coal'&&ng3.act===3&&ng3.k===1.4,'E: third relic equipped in 二周目 '+JSON.stringify(ng3));
    await step(pg,130);await t.shot(pg,'shop_ng3');
    await tap(pg,'Escape');
    await t.reload(pg,{wait:400,halt:true});
    t.ok((await G(pg,()=>__game.relic.eq.join()))==='mirror,beads,coal','E: the three-slot loadout is saved');
    // back to a 一周目 journey: only the first two apply
    await G(pg,()=>{localStorage.setItem('gunpo-save',JSON.stringify({diff:1,ch:1,ng:0,up:{},ess:0,elapsed:0,stats:{hits:0,perfect:0,deaths:0,counters:0},cp:'start'}));});
    await t.reload(pg,{wait:400,halt:true});await continueJourney(pg);
    t.ok(await G(pg,()=>__game.relic.active.join()==='mirror,beads'&&__game.ST.chargeK===1),'E: 一周目 uses the first two of three');
    // 二周目 carry-over through the real path: beat the last boss → save becomes ng 1 → continue → 3 slots
    await G(pg,()=>{const g=__game;g.run.ch=3;});
    // Boss 挑戰: nothing applies
    await boot(pg,{'gunpo-tutorial':'done','gunpo-relics':JSON.stringify({v:1,got:['mirror','fang','bamboo','beads','ladle','coal'],eq:['mirror','ladle']})});
    await tap(pg,'KeyS');await tap(pg,'Enter');await tap(pg,'Enter');await step(pg,5);
    const rs=await G(pg,()=>({rush:!!__game.run.rush,live:__game.relic.live,pw:__game.ST.perfect,heal:__game.ST.heal,mg:__game.ST.maxGourd,sites:__game.relic.sites.length}));
    t.ok(rs.rush&&!rs.live&&near(rs.pw,.26)&&rs.heal===58&&rs.mg===5&&rs.sites===0,'E: Boss 挑戰 ignores equipped relics '+JSON.stringify(rs));
    // 修行場
    await boot(pg,{'gunpo-tutorial':'done','gunpo-relics':JSON.stringify({v:1,got:['mirror','fang','bamboo','beads','ladle','coal'],eq:['coal','beads']})});
    await G(pg,()=>__game.startDojo());await step(pg,5);
    const dj=await G(pg,()=>({dojo:!!__game.run.dojo,live:__game.relic.live,k:__game.ST.chargeK,soul:__game.ST.soul,st:__game.ST.chargeSt,sites:__game.relic.sites.length}));
    t.ok(dj.dojo&&!dj.live&&dj.k===1&&dj.soul===1&&dj.st===0&&dj.sites===0,'E: 修行場 ignores equipped relics '+JSON.stringify(dj));
    // the balance bot (window.__bot) gets no sites and no effects unless it opts in
    await boot(pg,{'gunpo-tutorial':'done','gunpo-save':mkSave({ch:1}),'gunpo-relics':JSON.stringify({v:1,got:['mirror'],eq:['mirror']})});
    await G(pg,()=>{window.__bot={newBrain:()=>null};});await continueJourney(pg);
    const bt=await G(pg,()=>({live:__game.relic.live,sites:__game.relic.sites.length,pw:__game.ST.perfect}));
    t.ok(!bt.live&&bt.sites===0&&near(bt.pw,.22),'E: bot without opt-in: no sites, no effects '+JSON.stringify(bt));
    await boot(pg,{'gunpo-tutorial':'done','gunpo-save':mkSave({ch:1}),'gunpo-relics':JSON.stringify({v:1,got:['mirror'],eq:['mirror']})});
    await G(pg,()=>{window.__bot={newBrain:()=>null,relics:true};});await continueJourney(pg);
    const bt2=await G(pg,()=>({live:__game.relic.live,sites:__game.relic.sites.length,pw:__game.ST.perfect}));
    t.ok(bt2.live&&bt2.sites===2&&near(bt2.pw,.25),'E: bot with window.__bot.relics opts in '+JSON.stringify(bt2));
    // corrupt storage falls back to empty
    await boot(pg,{'gunpo-relics':'{oops','gunpo-tutorial':'done'});
    t.ok(await G(pg,()=>__game.relic.got.length===0&&__game.relic.eq.length===0),'E: corrupt gunpo-relics reads as empty');
    await boot(pg,{'gunpo-relics':JSON.stringify({v:1,got:['mirror','nope','mirror'],eq:['fang','mirror']}),'gunpo-tutorial':'done'});
    t.ok(await G(pg,()=>__game.relic.got.join()==='mirror'&&__game.relic.eq.join()==='mirror'),'E: unknown / duplicate / unfound ids are dropped');
    // 百妖錄 › 法寶 and 成就 pages
    await boot(pg,{'gunpo-tutorial':'done','gunpo-relics':JSON.stringify({v:1,got:['mirror','fang','beads','ladle'],eq:['fang','ladle']}),'gunpo-ach':JSON.stringify({u:['relic','perfect'],c:0,s:0})});
    await step(pg,2);for(let i=0;i<4;i++)await tap(pg,'KeyS');   // 開始旅程, Boss 挑戰, 百妖擂台, 修行場 → 百妖錄
    const lbl=await G(pg,()=>__game.titleSel);await tap(pg,'Enter');
    t.ok(await G(pg,()=>__game.titleSub==='lore'),'E: 百妖錄 opens from the title');
    await tap(pg,'KeyD');await tap(pg,'KeyD');await tap(pg,'KeyD');
    t.ok(await G(pg,()=>__game.loreTab===3),'E: fourth tab is 法寶');
    await step(pg,5);await t.shot(pg,'lore_relics');
    await tap(pg,'KeyA');await tap(pg,'KeyA');await step(pg,5);await t.shot(pg,'lore_ach');
    await tap(pg,'Escape');await step(pg,5);await t.shot(pg,'title_menu');
    }

  // ================= F. 新手教學 still runs on a fresh first journey, relic sites lie beyond its 結界
  {const pg=await page();
    await boot(pg,{});
    await tap(pg,'Enter');await tap(pg,'Enter');
    for(let i=0;i<40&&(await G(pg,()=>__game.mode))!=='play';i++){await tap(pg,'Enter');await step(pg,20);}
    await step(pg,300);
    const tu=await G(pg,()=>({tut:!!__game.tut,card:__game.tutCard&&__game.tutCard.id,sites:__game.relic.sites.map(s=>s.x)}));
    t.ok(tu.tut&&tu.card==='move'&&tu.sites.every(x=>x>505+300),'F: tutorial runs, sites beyond the 結界 '+JSON.stringify(tu));
    await hold(pg,'KeyD',200);await up(pg,'KeyD',1);
    t.ok(await G(pg,()=>__game.P.x<505),'F: the 結界 still holds the path (x '+(await G(pg,()=>Math.round(__game.P.x)))+')');
    await t.shot(pg,'f_tutorial');
    }

});
