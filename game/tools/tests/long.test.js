// Long session: 百妖擂台 then Boss 挑戰 loops (心猿 included, restarting through the result / defeat screens), stepping the game
// with random inputs; every effect list, the hit rects, the hint / achievement queues, the sprite cache, live audio sources and
// the JS heap must stay bounded. LONG_MIN=<game minutes> sets the length (default 3: 2 in the arena, 1 in Boss 挑戰;
// e.g. LONG_MIN=20 for a soak run, or `run.js --long=20`).
'use strict';
const H=require('./harness');
const MIN=Math.max(2,Math.round(+(process.env.LONG_MIN||3)));
const RING_MIN=Math.max(1,Math.round(MIN*2/3)),RUSH_MIN=Math.max(1,MIN-RING_MIN);
H.test(async t=>{
  const page=await t.page(H.DESKTOP,{browser:{audio:true,args:['--enable-precise-memory-info','--js-flags=--expose-gc']},init:()=>{
    try{if(!sessionStorage.getItem('_i')){sessionStorage.setItem('_i','1');localStorage.clear();localStorage.setItem('gunpo-tutorial','done');}}catch(e){}
    window.__aud={live:0,started:0,maxLive:0};
    const st=AudioScheduledSourceNode.prototype.start;
    AudioScheduledSourceNode.prototype.start=function(...a){const A=window.__aud;A.live++;A.started++;A.maxLive=Math.max(A.maxLive,A.live);this.addEventListener('ended',()=>{A.live--;});return st.apply(this,a);};}});
  await page.goto(t.URL);await page.waitForFunction(()=>window.__game&&window.__game.mode==='title');
  await page.evaluate(()=>window.__game.halt());
  // a real key press first, so the audio graph starts like it does for a player
  await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowUp');
  await page.evaluate(()=>{window.__game.trialDate='2026-12-09';window.__game.startRing(0);});
  const sample=()=>page.evaluate(()=>{const g=window.__game,p=g.perf,A=window.__aud;
    return{mode:g.mode,wave:g.ring&&g.ring.wave,parts:p.parts,texts:p.texts,decals:p.decals,proj:g.proj.length,spiritFx:p.spiritFx,ripples:p.ripples,
      clones:p.clones,enemies:g.enemies.length,hitRects:g.hitRects.length,hintQ:g.hintQueue.length,achQ:p.achQ,warm:g.warmJobs,vis:p.vis,env:p.env.join('/'),
      trail:g.P?g.P.trail.length:0,audLive:A.live,audMax:A.maxLive,ac:window.__gameAudio.ac?window.__gameAudio.ac.state:'none',
      heapMB:performance.memory?+(performance.memory.usedJSHeapSize/1048576).toFixed(1):0};});
  const chunk=(secs,mode)=>page.evaluate(({secs,mode})=>{const g=window.__game;const N=Math.round(secs*60);const mx={};
    const keys=['attack','heavy','dodge','jump','left','right','spirit','spell','clone','heal'];
    for(let i=0;i<N;i++){
      if(g.mode==='play'&&g.P){g.P.hp=Math.max(g.P.hp,g.P.maxHp*.5);
        if(i%7===0){const k=keys[(Math.random()*keys.length)|0];g.press(k);g.__h=k;}if(i%7===4&&g.__h)g.release(g.__h);}
      if(g.ringPick){g.press('start');g.release('start');}
      if(mode==='rush'&&(g.mode==='win'||g.mode==='dead')){g.press('start');g.release('start');}
      g.step(1/60);if(i%3===0)g.render();
      if(i%60===0){const p=g.perf;for(const [k,v] of [['parts',p.parts],['texts',p.texts],['decals',p.decals],['proj',g.proj.length],['spiritFx',p.spiritFx],['ripples',p.ripples],['clones',p.clones],['hitRects',g.hitRects.length],['enemies',g.enemies.length],['vis',p.vis]])mx[k]=Math.max(mx[k]||0,v);}}
    return mx;},{secs,mode});
  const rows=[];
  const bounded=(s,mx)=>{const bad=[];const lim={parts:900,texts:60,decals:30,proj:250,spiritFx:120,ripples:80,clones:6,hitRects:60,enemies:24,vis:400};
    for(const k in lim){const v=Math.max(s[k]||0,mx[k]||0);if(v>lim[k])bad.push(k+' '+v+' > '+lim[k]);}
    if(s.hintQ>12)bad.push('hintQ '+s.hintQ);if(s.achQ>12)bad.push('achQ '+s.achQ);if(s.trail>64)bad.push('trail '+s.trail);return bad;};
  t.section('百妖擂台, '+RING_MIN+' game minute(s)');
  for(let m=0;m<RING_MIN;m++){const mx=await chunk(60,'ring');const s=await sample();rows.push(s);
    t.log('  ring '+(m+1)+'m '+JSON.stringify(Object.assign({},s,{max:mx})));const bad=bounded(s,mx);t.ok(!bad.length,'ring minute '+(m+1)+': lists bounded'+(bad.length?' '+bad.join(', '):''));}
  t.ok(rows[rows.length-1].wave>=2,'the arena run progressed (wave '+rows[rows.length-1].wave+')');
  // Boss 挑戰 loops (心猿 included): restart through the result / defeat screen
  await page.evaluate(()=>{const g=window.__game;g.press('pause');g.release('pause');});
  await page.evaluate(()=>{localStorage.setItem('gunpo-ach',JSON.stringify({u:['journey'],c:0,s:0}));});
  t.section('Boss fights, '+RUSH_MIN+' game minute(s)');
  for(let m=0;m<RUSH_MIN;m++){
    await page.evaluate(()=>{const g=window.__game;g.newRun(1);for(let i=0;i<200&&g.mode==='story';i++){g.press('start');g.release('start');g.step(1/60);}g.P.x=3000;g.startBoss();});
    const mx=await chunk(60,'rush');const s=await sample();rows.push(s);
    t.log('  boss '+(m+1)+'m '+JSON.stringify(Object.assign({},s,{max:mx})));const bad=bounded(s,mx);t.ok(!bad.length,'boss minute '+(m+1)+': lists bounded'+(bad.length?' '+bad.join(', '):''));}
  await page.evaluate(()=>{if(window.gc)window.gc();});await page.waitForTimeout(1500);
  const fin=await sample();t.log('  final '+JSON.stringify(fin));
  t.ok(fin.ac==='running'&&fin.audLive<150,'live audio sources drain ('+fin.audLive+' live now, '+fin.audMax+' at most)');
  const heap0=rows[0].heapMB;
  t.ok(!fin.heapMB||fin.heapMB<Math.max(80,heap0+40),'JS heap stays bounded ('+heap0+' MB after the first minute → '+fin.heapMB+' MB at the end)');
  t.ok(fin.warm===0,'no cache warm-up jobs left pending');
},{timeout:Math.max(600000,MIN*90000)});
