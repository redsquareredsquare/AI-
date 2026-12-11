// Hidden tab / frozen page / resize, with the real requestAnimationFrame loop running: a 3 s page freeze plus a 2.5 s main-thread
// stall never turns into one big game step; hiding the tab pauses the fight and the clock, showing it keeps the pause until the
// player resumes; the canvas keeps its 16:9 frame fitted to the window at phone, rotated, square and desktop sizes.
'use strict';
const H=require('./harness');
H.test(async t=>{
  const page=await t.page(H.DESKTOP,{init:()=>{try{if(!sessionStorage.getItem('_i')){sessionStorage.setItem('_i','1');localStorage.clear();localStorage.setItem('gunpo-tutorial','done');localStorage.setItem('gunpo-fx','1');}}catch(e){}}});
  await page.goto(t.URL);await page.waitForFunction(()=>window.__game&&window.__game.mode==='title');
  await page.evaluate(()=>{const g=window.__game;g.newRun(1);});
  await page.waitForFunction(()=>{const g=window.__game;if(g.mode==='story'){g.press('start');g.release('start');}return g.mode==='play';},null,{polling:100,timeout:20000});
  await page.waitForTimeout(800);
  // per-frame log of the game clock (run.elapsed) from our own rAF hook
  await page.evaluate(()=>{const L=window.__log=[];const f=tt=>{const g=window.__game;L.push([tt,g.run.elapsed,g.paused]);requestAnimationFrame(f);};requestAnimationFrame(f);});
  await page.waitForTimeout(500);
  const cdp=await page.context().newCDPSession(page);
  t.section('frozen page, then a stalled main thread');
  await cdp.send('Page.setWebLifecycleState',{state:'frozen'});await H.sleep(3000);await cdp.send('Page.setWebLifecycleState',{state:'active'});
  await page.waitForTimeout(300);await page.evaluate(()=>{const t0=performance.now();while(performance.now()-t0<2500);});
  await page.waitForTimeout(600);
  const r1=await page.evaluate(()=>{const L=window.__log;let maxStep=0,maxGap=0;for(let i=1;i<L.length;i++){maxGap=Math.max(maxGap,L[i][0]-L[i-1][0]);if(!L[i][2]&&!L[i-1][2])maxStep=Math.max(maxStep,L[i][1]-L[i-1][1]);}return{frames:L.length,maxGapMs:Math.round(maxGap),maxGameStep:+maxStep.toFixed(4)};});
  t.ok(r1.maxGapMs>=2000,'the stall really blocked the frames (longest gap '+r1.maxGapMs+' ms)');
  t.ok(r1.maxGameStep<=.034,'no game step longer than 1/30 s across the freeze and stall '+JSON.stringify(r1));
  t.section('hidden tab');
  const r2=await page.evaluate(async()=>{const g=window.__game;const set=h=>{Object.defineProperty(document,'hidden',{value:h,configurable:true});Object.defineProperty(document,'visibilityState',{value:h?'hidden':'visible',configurable:true});document.dispatchEvent(new Event('visibilitychange'));};
    const e0=g.run.elapsed;set(true);const p1=g.paused;await new Promise(r=>setTimeout(r,1500));set(false);await new Promise(r=>setTimeout(r,300));const p2=g.paused,e1=g.run.elapsed;
    g.press('pause');g.release('pause');window.__log.length=0;await new Promise(r=>setTimeout(r,800));
    const L=window.__log;let maxStep=0,adv=0;for(let i=1;i<L.length;i++)if(!L[i][2]&&!L[i-1][2]){maxStep=Math.max(maxStep,L[i][1]-L[i-1][1]);adv+=L[i][1]-L[i-1][1];}
    return{pausedWhenHidden:p1,stillPausedWhenShown:p2,elapsedWhileHidden:+(e1-e0).toFixed(3),resumed:!g.paused,advanced:+adv.toFixed(3),maxGameStepAfter:+maxStep.toFixed(4)};});
  t.ok(r2.pausedWhenHidden&&r2.stillPausedWhenShown,'hiding the tab pauses the fight; showing it keeps the pause '+JSON.stringify(r2));
  t.ok(r2.elapsedWhileHidden===0,'the run clock does not move while hidden');
  t.ok(r2.resumed&&r2.advanced>.3&&r2.maxGameStepAfter<=.034,'after the player resumes, the game runs on in ordinary steps');
  t.section('resize / rotation');
  for(const [w,h] of [[390,844],[844,390],[1280,720],[700,700],[960,540]]){await page.setViewportSize({width:w,height:h});await page.waitForTimeout(450);
    const r=await page.evaluate(([w,h])=>{const c=document.getElementById('c'),s=Math.min(w/960,h/540);return{css:c.style.width+'x'+c.style.height,px:c.width+'x'+c.height,ok:Math.abs(parseFloat(c.style.width)-960*s)<1&&Math.abs(c.width-Math.round(960*s))<=1};},[w,h]);
    t.ok(r.ok,w+'×'+h+': canvas fitted 16:9 ('+r.css+', '+r.px+' px)');}
  await t.shot(page,'after_resize');
});
