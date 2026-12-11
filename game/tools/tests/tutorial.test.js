// 新手教學 with the real keyboard: fresh storage → 開始旅程 → 修行, every tutorial card done with the default keys (the 結界 holds,
// wolves are held, the 識破 verdicts 太早 / 沒有閃避 / 慢了一步, the counter during the 識破 window, the short-charge verdict,
// the refunded gourd sip), hints queued behind the cards, the wolves released and the path open, no tutorial on the next journey.
// Runs in real time.
'use strict';
const H=require('./harness');
const sleep=H.sleep;
const card=pg=>pg.evaluate(()=>__game.tutCard);
async function waitFor(pg,fn,arg,ms=15000,step=40){const t0=Date.now();while(Date.now()-t0<ms){const v=await pg.evaluate(fn,arg);if(v)return v;await sleep(step);}return null;}
const waitStep=(pg,i,ms)=>waitFor(pg,i=>{const T=__game.tut;return T&&T.ph==='step'&&T.i===i;},i,ms||15000);
const waitStampOr=(pg,i)=>waitFor(pg,i=>{const T=__game.tut;return T&&(T.i>i||T.ph==='stamp'||T.done)&&T.learned[i]===1;},i,15000);
// wait until the post winds up and `rem` seconds (game time) are left before the swing lands
const waitWind=(pg,rem,ms=12000)=>waitFor(pg,rem=>{const T=__game.tut;if(!T)return null;const e=T.post;if(e.state!=='wind')return null;const r=e.seq[0].w-e.t;return r<=rem?r:null;},rem,ms,8);
H.test(async t=>{
  const pg=await t.page(H.DESKTOP);
  await t.boot(pg,{},{wait:1200});
  console.log('[kb] title → 開始旅程 → 修行');
  await pg.keyboard.press('Enter');await sleep(200);await pg.keyboard.press('Enter');await sleep(400);
  t.ok(await pg.evaluate(()=>__game.mode)==='story','prologue plays');
  await pg.keyboard.press('Escape');   // skip the prologue like a player
  await waitFor(pg,()=>__game.mode==='play');
  t.ok(await pg.evaluate(()=>!!__game.tut&&__game.tut.ph==='wait'),'tutorial waits for the chapter banner');
  await pg.evaluate(()=>__game.hint('testq','（測試）提示要排在教學之後'));
  t.ok(!!await waitStep(pg,0,8000),'card 1 身法 appears after the banner');
  let c=await card(pg);console.log('   ',c.line,'|',c.sub,'| skip:',c.skip);
  t.ok(/⟦A \/ D⟧/.test(c.line)&&/⟦空白 \/ W⟧/.test(c.line),'move card names A / D and 空白 / W');
  t.ok(c.skip==='F','skip names the 互動 key F');
  t.ok(await pg.evaluate(()=>__game.hintMsg)===null,'hints are held back while a card is up');
  await t.shot(pg,'d1_move');
  // walk into the 結界: it holds, and the wolves beyond stay put
  await pg.keyboard.down('KeyD');await sleep(2200);
  const wall=await pg.evaluate(()=>({x:__game.P.x,wolves:__game.enemies.filter(e=>e.type==='wolf').map(e=>[Math.round(e.x),e.state,e.held])}));
  console.log('    at the wall',JSON.stringify(wall));
  t.ok(wall.x<=470,'the 結界 holds the monkey at x ≤ 470');
  t.ok(wall.wolves.every(w=>w[2]===1&&w[1]==='idle'),'wolves beyond the 結界 are held idle');
  await t.shot(pg,'d1b_wall');
  await pg.keyboard.up('KeyD');
  await pg.keyboard.press('Space');
  t.ok(!!await waitStampOr(pg,0),'身法 learned (move + jump)');
  await sleep(250);await t.shot(pg,'d1c_stamp');
  // 輕棍: stand left of the post, face it, press J in rhythm
  t.ok(!!await waitStep(pg,1),'card 2 輕棍');
  async function goTo(x){for(let k=0;k<60;k++){const px=await pg.evaluate(()=>__game.P.x);if(Math.abs(px-x)<25)break;const key=px<x?'KeyD':'KeyA';await pg.keyboard.down(key);await sleep(60);await pg.keyboard.up(key);}
    await pg.keyboard.down('KeyD');await sleep(30);await pg.keyboard.up('KeyD');}
  await goTo(250);
  c=await card(pg);console.log('   ',c.line);t.ok(c.line.includes('⟦J⟧'),'light card names J');
  for(let k=0;k<3;k++){await pg.keyboard.press('KeyJ');await sleep(150);}
  await t.shot(pg,'d2_light');
  for(let k=0;k<3;k++){await pg.keyboard.press('KeyJ');await sleep(150);}
  t.ok(!!await waitStampOr(pg,1),'輕棍 learned (fourth hit of the string)');
  // 閃避
  t.ok(!!await waitStep(pg,2),'card 3 閃避');
  c=await card(pg);console.log('   ',c.line);t.ok(c.line.includes('⟦L⟧'),'dodge card names L');
  await t.shot(pg,'d3_dodge');
  await pg.keyboard.press('KeyL');
  t.ok(!!await waitStampOr(pg,2),'閃避 learned');
  // 識破: one early miss for the verdict, then a clean one
  t.ok(!!await waitStep(pg,3),'card 4 識破');
  await goTo(250);
  c=await card(pg);console.log('   ',c.line);t.ok(c.line.includes('⟦L⟧'),'識破 card names L');
  let r=await waitWind(pg,.6);t.ok(r!==null,'the post winds up (only during this card)');
  await t.shot(pg,'d4_ring');
  await pg.keyboard.press('KeyL');   // ~0.6 s early: the roll is over before the swing lands
  await waitFor(pg,()=>__game.tut&&__game.tut.fb,null,3000);
  c=await card(pg);console.log('    verdict:',c.fb);t.ok(/太早|閃開了/.test(c.fb||''),'an early press gets the 太早 / 稍早 verdict');
  await sleep(300);await t.shot(pg,'d4b_early');
  await goTo(250);
  r=await waitWind(pg,.16);
  await t.shot(pg,'d4c_gold');   // the ring in the gold window (no press: this swing lands)
  await waitFor(pg,()=>__game.tut&&__game.tut.fb&&/沒有閃避/.test(__game.tut.fb.text),null,3000);
  c=await card(pg);console.log('    verdict:',c.fb);t.ok(/沒有閃避/.test(c.fb||''),'no press says 沒有閃避');
  await goTo(250);
  r=await waitWind(pg,.15);
  await pg.keyboard.press('KeyL');
  const ok=await waitFor(pg,()=>{const T=__game.tut;return T&&T.learned[3]===1;},null,2500);
  t.ok(!!ok,'識破 learned (perfect dodge on the post)');
  // 反擊 card comes at once, in the slow motion
  c=await card(pg);console.log('   ',c&&c.line);t.ok(c&&c.id==='counter'&&c.line.includes('就是現在'),'反擊 card opens during the 識破 window ("就是現在")');
  await t.shot(pg,'d5_counter_now');
  await waitFor(pg,()=>__game.tut&&__game.tut.fb,null,3000);
  c=await card(pg);console.log('    verdict:',c.fb);t.ok(/慢了一步/.test(c.fb||''),'a missed window says 慢了一步');
  await t.shot(pg,'d5b_late');
  let countered=false;
  for(let tries=0;tries<4&&!countered;tries++){await goTo(250);r=await waitWind(pg,.15);await pg.keyboard.press('KeyL');
    const p=await waitFor(pg,()=>__game.P.counterT>0,null,600,10);if(p){await sleep(60);await pg.keyboard.press('KeyJ');}
    countered=!!await waitFor(pg,()=>{const T=__game.tut;return T&&T.learned[4]===1;},null,1500);}
  t.ok(countered,'反擊 learned (識破 then J)');
  await sleep(200);await t.shot(pg,'d5c_stamp');
  // 蓄力重棍: a short tap first, then a real charge
  t.ok(!!await waitStep(pg,5),'card 6 蓄力重棍');
  c=await card(pg);console.log('   ',c.line);t.ok(c.line.includes('按住 ⟦K⟧')&&c.line.includes('放開'),'heavy card: 按住 K … 放開 (hold mode)');
  await pg.keyboard.down('KeyK');await sleep(120);await pg.keyboard.up('KeyK');
  await waitFor(pg,()=>__game.tut&&__game.tut.fb,null,2000);
  c=await card(pg);console.log('    verdict:',c.fb);t.ok(/蓄得太短/.test(c.fb||''),'a tap says 蓄得太短');
  await t.shot(pg,'d6_heavy_short');
  await sleep(800);
  await pg.keyboard.down('KeyK');await sleep(700);await t.shot(pg,'d6b_charging');await sleep(250);await pg.keyboard.up('KeyK');
  t.ok(!!await waitStampOr(pg,5),'蓄力重棍 learned');
  // 葫蘆
  t.ok(!!await waitStep(pg,6),'card 7 葫蘆');
  c=await card(pg);console.log('   ',c.line);t.ok(c.line.includes('⟦R⟧'),'gourd card names R');
  const hp0=await pg.evaluate(()=>({hp:__game.P.hp,max:__game.P.maxHp,g:__game.P.gourd}));t.ok(hp0.hp<hp0.max,'health is lowered for the lesson');
  await sleep(500);await t.shot(pg,'d7_heal');
  await pg.keyboard.press('KeyR');
  t.ok(!!await waitFor(pg,()=>{const T=__game.tut;return T&&T.done;},null,4000),'葫蘆 learned → finished');
  const g1=await pg.evaluate(()=>__game.P.gourd);t.ok(g1===hp0.g,'the lesson sip is refunded ('+g1+')');
  await sleep(500);await t.shot(pg,'d8_end');
  t.ok(await pg.evaluate(()=>localStorage.getItem('gunpo-tutorial'))==='done','stored gunpo-tutorial = done');
  t.ok(!!await waitFor(pg,()=>!__game.tut,null,6000),'tutorial clears');
  const after=await pg.evaluate(()=>({wolves:__game.enemies.filter(e=>e.type==='wolf').map(e=>[e.held||0,e.state]),post:__game.enemies.some(e=>e.type==='dummy')}));
  console.log('    after',JSON.stringify(after));
  t.ok(after.wolves.every(w=>!w[0]),'wolves are released');t.ok(!after.post,'the post is gone');
  const hm=await waitFor(pg,()=>__game.hintMsg,null,4000);console.log('    first hint after:',hm);
  t.ok(!!hm,'queued hints show after the tutorial');
  await t.shot(pg,'d9_after_hint');
  await pg.keyboard.down('KeyD');await sleep(900);await pg.keyboard.up('KeyD');
  t.ok(await pg.evaluate(()=>__game.P.x)>520,'the path is open');
  // no re-show on the next new journey
  await t.reload(pg,{wait:1000});
  await pg.keyboard.press('Enter');await sleep(200);await pg.keyboard.press('Enter');await sleep(300);await pg.keyboard.press('Escape');
  await waitFor(pg,()=>__game.mode==='play');await sleep(5500);
  t.ok(await pg.evaluate(()=>__game.tut)===null,'no tutorial on the next new journey');
});
