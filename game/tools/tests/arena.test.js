// 百妖擂台 with real key presses, a gamepad stub and touch taps: the title row and arena menu, waves, the 加持 choice
// (input guard, pause over it, keyboard / pad / tap picks), the wave-5 boss, falling, the result screen guard, 再戰, records,
// stats and persistence; a big-text pass and an iPhone 13 landscape pass. Runs in real time (the rAF loop is live).
'use strict';
const H=require('./harness');
const SAVE=JSON.stringify({diff:1,ch:2,ng:0,up:{hp:1,atk:1},ess:77,elapsed:321,stats:{hits:5,perfect:1,deaths:0,counters:1},cp:'shrine'});
const G=(pg,f,a)=>pg.evaluate(f,a);
async function until(pg,f,ms,a){const t0=Date.now();while(Date.now()-t0<ms){if(await pg.evaluate(f,a))return true;await pg.waitForTimeout(60);}return false;}
async function killAll(pg){await G(pg,()=>{const g=__game;if(!g.P)return;g.P.hp=g.P.maxHp;g.P.inv=1;for(const e of g.enemies)if(!e.dead&&e.state!=='dying'){if(e===g.boss){e.hp=0;e.state='dying';e.t=0;}else{e.dead=true;e.t=0;e.state='dead';}}});}
async function clearTo(pg,w){   // soften: kill everything that walks in until wave w is cleared (or a 加持 choice opens)
  const t0=Date.now();while(Date.now()-t0<60000){const s=await G(pg,()=>({c:__game.ring&&__game.ring.cleared,p:!!__game.ringPick,m:__game.mode}));if(s.m!=='play'||(w%3===0||w%5===0?s.p&&s.c>=w:s.c>=w))return s;await killAll(pg);await pg.waitForTimeout(120);}return null;}
async function tapGame(pg,x,y){const r=await pg.evaluate(()=>{const c=document.querySelector('canvas').getBoundingClientRect();return{l:c.left,t:c.top,w:c.width,h:c.height};});await pg.touchscreen.tap(r.l+x/960*r.w,r.t+y/540*r.h);await pg.waitForTimeout(150);}
const findRect=(pg,pred)=>pg.evaluate(p=>{const f=new Function('h','return '+p);const h=__game.hitRects.find(f);return h?{x:h.x+h.w/2,y:h.y+h.h/2}:null;},pred);
function W0(i){return 480-375+i*262+120;}
H.test(async t=>{
  const page=async(ctx,big,tag)=>{const pg=await t.page(ctx,{tag});const st={'gunpo-save':SAVE};if(big)st['gunpo-bigtext']='1';await t.boot(pg,st,{wait:1300});return pg;};
  // ---------------- desktop: keyboard + gamepad stub
  {const pg=await page(H.DESKTOP,false,'desktop');
    const labels=await G(pg,()=>__game.mainLabels);t.ok(labels.length===7&&labels[3].startsWith('百妖擂台'),'title menu has 7 rows with 百妖擂台 after Boss 挑戰: '+labels.join(' | '));
    await t.shot(pg,'d_title');
    for(let i=0;i<3;i++){await pg.keyboard.press('KeyS');await pg.waitForTimeout(60);}
    await pg.keyboard.press('Enter');await pg.waitForTimeout(300);
    t.ok(await G(pg,()=>__game.titleSub==='ring'),'Enter on the row opens the arena menu');
    await pg.keyboard.press('Escape');await pg.waitForTimeout(150);t.ok(await G(pg,()=>__game.titleSub==='main'),'Esc goes back');
    await pg.keyboard.press('Enter');await pg.waitForTimeout(200);
    await pg.keyboard.press('KeyD');await pg.waitForTimeout(100);t.ok(await G(pg,()=>__game.diffSel===2),'D selects 渡劫');
    await pg.keyboard.press('KeyA');await pg.waitForTimeout(100);
    await t.shot(pg,'d_ringmenu_empty');
    await pg.keyboard.press('Enter');await pg.waitForTimeout(400);
    t.ok(await G(pg,()=>__game.mode==='play'&&!!__game.run.ring&&__game.run.diff===1&&!__game.run.rush),'arena starts on 修行');
    t.ok(await G(pg,()=>JSON.stringify(Object.keys(__game.run.up).sort())===JSON.stringify(['atk','gourd','hp','parry','pole','quake','spell','st','thrust'])),'fixed Boss 挑戰 loadout');
    t.ok(await G(pg,()=>__game.relic.live===false&&__game.relic.active.length===0),'no 法寶 in the arena');
    await until(pg,()=>__game.ring.wave===1&&__game.enemies.length>0,8000);
    await pg.waitForTimeout(1600);await t.shot(pg,'d_wave1');
    let s=await clearTo(pg,3);t.ok(s&&s.p,'a 加持 choice opens after wave 3 ('+JSON.stringify(s)+')');
    await pg.waitForTimeout(250);
    const opts=await G(pg,()=>__game.ringPick.opts.slice());
    await pg.keyboard.press('Enter');await pg.waitForTimeout(80);t.ok(await G(pg,()=>!!__game.ringPick),'Enter within 0.6 s is ignored (guard)');
    await pg.waitForTimeout(700);await t.shot(pg,'d_pick');
    await pg.keyboard.press('KeyD');await pg.waitForTimeout(80);t.ok(await G(pg,()=>__game.ringPick.sel===1),'D moves to the 2nd card');
    await pg.keyboard.press('Escape');await pg.waitForTimeout(150);t.ok(await G(pg,()=>__game.paused&&!!__game.ringPick),'Esc pauses over the choice');
    await t.shot(pg,'d_pick_paused');
    await pg.keyboard.press('Escape');await pg.waitForTimeout(150);
    await pg.keyboard.press('Enter');await pg.waitForTimeout(200);
    t.ok(await G(pg,o=>!__game.ringPick&&__game.ring.bless[o]===1,opts[1]),'Enter takes the selected 加持: '+opts[1]);
    // wave 5: the boss
    s=await clearTo(pg,4);await until(pg,()=>__game.ring.wave===5&&!!__game.boss,9000);
    t.ok(await G(pg,()=>!!__game.boss&&__game.boss.type==='boss'&&__game.bossStarted),'wave 5 brings 蒼牙狼王');
    await pg.waitForTimeout(3200);await G(pg,()=>{__game.P.hp=__game.P.maxHp;});await t.shot(pg,'d_boss');
    s=await clearTo(pg,5);t.ok(s&&s.p&&await G(pg,()=>!__game.boss&&!__game.bossStarted&&__game.ring.bossKills===1),'boss down → 加持 choice, boss cleared');
    // gamepad stub: d-pad right then X
    await G(pg,()=>{window.__padBtns=new Array(17).fill(0);navigator.getGamepads=()=>[{id:'stub',buttons:window.__padBtns.map(v=>({pressed:!!v,value:v})),axes:[0,0,0,0]}];});
    await pg.waitForTimeout(800);
    const opts2=await G(pg,()=>__game.ringPick.opts.slice());
    const btn=async i=>{await G(pg,i=>{window.__padBtns[i]=1;},i);await pg.waitForTimeout(120);await G(pg,i=>{window.__padBtns[i]=0;},i);await pg.waitForTimeout(120);};
    await btn(15);await btn(15);t.ok(await G(pg,()=>__game.ringPick&&__game.ringPick.sel===2),'pad d-pad right ×2 → 3rd card');
    await t.shot(pg,'d_pick_pad');
    await btn(2);t.ok(await G(pg,o=>!__game.ringPick&&__game.ring.bless[o]>=1,opts2[2]),'pad X takes '+opts2[2]);
    await G(pg,()=>{navigator.getGamepads=()=>[];});
    await pg.waitForTimeout(200);t.ok(await G(pg,()=>__game.paused),'unplugging the pad mid-wave pauses');
    await G(pg,()=>{__game.press('pause');__game.release('pause');});await pg.waitForTimeout(100);t.ok(await G(pg,()=>!__game.paused),'pause key resumes');
    // die
    await until(pg,()=>__game.ring.wave===6&&__game.enemies.some(e=>!e.dead),9000);
    await pg.waitForTimeout(600);
    await G(pg,()=>{__game.P.hp=1;__game.P.inv=0;});
    t.ok(await until(pg,()=>{const g=__game;if(g.mode==='play'&&g.P.hp>1)g.P.hp=1;return g.mode==='dead';},30000),'falls in wave 6');
    await pg.waitForTimeout(500);await pg.keyboard.press('Enter');await pg.waitForTimeout(100);t.ok(await G(pg,()=>__game.mode==='dead'),'Enter before 1.2 s does not skip the result');
    await pg.keyboard.press('Escape');await pg.waitForTimeout(100);t.ok(await G(pg,()=>__game.mode==='dead'),'Esc before 1.2 s does not leave either');
    await pg.waitForTimeout(1500);await t.shot(pg,'d_result');
    const res=await G(pg,()=>{const r=__game.ringRes;return{w:r.w,wave:r.wave,first:r.first,s:r.s}});t.ok(res.w===5&&res.wave===6&&res.first,'result: 5 waves cleared, fell in wave 6, first record '+JSON.stringify(res));
    t.ok(await G(pg,()=>__game.ringRec[1].w===5&&__game.ringRec[1].a===1),'record stored');
    await pg.keyboard.press('Enter');await pg.waitForTimeout(400);
    t.ok(await G(pg,()=>__game.mode==='play'&&__game.ring.wave===0&&__game.ringRec[1].a===2&&Object.keys(__game.ring.bless).length===0),'再戰 restarts a fresh run');
    await pg.waitForTimeout(3500);
    await pg.keyboard.press('Escape');await pg.waitForTimeout(150);await t.shot(pg,'d_pause');
    await pg.keyboard.press('KeyS');await pg.keyboard.press('KeyS');await pg.waitForTimeout(80);await pg.keyboard.press('Enter');await pg.waitForTimeout(300);
    t.ok(await G(pg,()=>__game.mode==='title'&&__game.titleSub==='ring'),'pause → 結束本場 returns to the arena menu');
    await t.shot(pg,'d_ringmenu_rec');
    await t.reload(pg,{wait:1200});
    const after=await G(pg,()=>({rec:__game.ringRec[1],save:localStorage.getItem('gunpo-save'),lab:__game.mainLabels[3],st:__game.stats.ringTry,tm:__game.stats.time.ring}));
    t.ok(after.rec&&after.rec.w===5&&after.rec.a===2,'records persist across reload '+JSON.stringify(after.rec));
    t.ok(after.save===SAVE,'story save untouched');
    t.ok(after.lab.includes('5 陣'),'menu row shows the best: '+after.lab);
    t.ok(after.st[1]===2&&after.tm>5,'stats: arena runs and play time '+JSON.stringify(after.st)+' '+after.tm.toFixed(1));
    // stats page / achievements page
    await G(pg,()=>{});for(let i=0;i<5;i++){await pg.keyboard.press('KeyS');await pg.waitForTimeout(40);}
    await pg.keyboard.press('Enter');await pg.waitForTimeout(200);
    if(await G(pg,()=>__game.titleSub==='lore')){await pg.keyboard.press('KeyD');await pg.waitForTimeout(150);await t.shot(pg,'d_ach');await pg.keyboard.press('KeyD');await pg.waitForTimeout(150);await t.shot(pg,'d_stats');}
    else t.ok(false,'lore page not reached');
    }
  // ---------------- big text
  {const pg=await page(H.DESKTOP,true,'big text');
    await G(pg,()=>{localStorage.setItem('gunpo-arena',JSON.stringify({v:1,r:{0:{w:23,t:812.4,k:240,s:45678,a:9},1:{w:12,t:400,k:99,s:12345,a:3}}}));});await t.reload(pg,{wait:1200});
    await t.shot(pg,'b_title');
    for(let i=0;i<3;i++){await pg.keyboard.press('KeyS');await pg.waitForTimeout(40);}await pg.keyboard.press('Enter');await pg.waitForTimeout(250);
    await t.shot(pg,'b_ringmenu');
    await pg.keyboard.press('Enter');await pg.waitForTimeout(300);
    let s=await clearTo(pg,3);await pg.waitForTimeout(900);await t.shot(pg,'b_pick');
    await pg.keyboard.press('Enter');await pg.waitForTimeout(300);
    await G(pg,()=>{for(const b of __game.BLESS.slice(0,12))__game.ring.bless[b.id]=b.max>1?2:1;__game.ring.order=__game.BLESS.slice(0,12).map(b=>b.id);});
    await until(pg,()=>__game.enemies.some(e=>!e.dead),9000);await pg.waitForTimeout(1500);await t.shot(pg,'b_wave_hud');
    await G(pg,()=>{__game.P.hp=1;__game.P.inv=0;});
    await until(pg,()=>{const g=__game;if(g.mode==='play'&&g.P.hp>1)g.P.hp=1;return g.mode==='dead';},30000);
    await pg.waitForTimeout(2000);await t.shot(pg,'b_result');}
  // ---------------- phone: touch
  {const pg=await page(Object.assign({},H.devices['iPhone 13 landscape']),false,'phone');
    await t.shot(pg,'p_title');
    const lab=await G(pg,()=>__game.mainLabels);
    const rr=await t.hitRects(pg,"/^title\\d+$/.test(h.tag||'')");   // touch title rows carry tags title0, title1, …
    t.ok(rr.length===lab.length&&rr.every(h=>h.h>=30),'touch title rows are at least 30 tall '+JSON.stringify(rr.map(h=>[h.tag,Math.round(h.y),Math.round(h.h)])));
    const ri=lab.findIndex(l=>l.startsWith('百妖擂台'));const row=rr.find(h=>h.tag==='title'+ri);
    await tapGame(pg,row.x+row.w/2,row.y+row.h/2);
    t.ok(await G(pg,()=>__game.titleSub==='ring'),'tap on the row opens the arena menu');
    await t.shot(pg,'p_ringmenu');
    await tapGame(pg,W0(2),240);t.ok(await G(pg,()=>__game.diffSel===2&&__game.mode==='title'),'tap selects 渡劫');
    await tapGame(pg,W0(0),240);await tapGame(pg,W0(0),240);t.ok(await G(pg,()=>__game.mode==='play'&&__game.run.diff===0),'second tap starts 遊歷');
    await until(pg,()=>__game.ring.wave===1&&__game.enemies.length>0,8000);await pg.waitForTimeout(1500);await t.shot(pg,'p_wave');
    let s=await clearTo(pg,3);await pg.waitForTimeout(900);await t.shot(pg,'p_pick');
    const o=await G(pg,()=>__game.ringPick.opts.slice());
    await tapGame(pg,480+258,260);t.ok(await G(pg,()=>__game.ringPick&&__game.ringPick.sel===2),'tap selects the 3rd card');
    await tapGame(pg,480+258,260);t.ok(await G(pg,o=>!__game.ringPick&&__game.ring.bless[o]===1,o[2]),'second tap takes it: '+o[2]);
    await until(pg,()=>__game.enemies.some(e=>!e.dead),9000);
    await G(pg,()=>{__game.P.hp=1;__game.P.inv=0;});
    await until(pg,()=>{const g=__game;if(g.mode==='play'&&g.P.hp>1)g.P.hp=1;return g.mode==='dead';},30000);
    await pg.waitForTimeout(400);await tapGame(pg,480,200);t.ok(await G(pg,()=>__game.mode==='dead'),'tap before 1.2 s does not skip');
    await pg.waitForTimeout(1500);await t.shot(pg,'p_result');
    const r=await findRect(pg,"h.y>420");t.ok(!!r,'返回擂台選單 panel is tappable');
    if(r){await tapGame(pg,r.x,r.y);t.ok(await G(pg,()=>__game.mode==='title'&&__game.titleSub==='ring'),'tap → arena menu');}
    await t.shot(pg,'p_ringmenu_rec');}
},{timeout:480000});
