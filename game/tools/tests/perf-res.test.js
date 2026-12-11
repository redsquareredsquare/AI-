// 解析度 / 顯示幀率 (設定 › 效能): the render-resolution controller and the frame-rate readout.
// On a 3× phone (844×390) the 自動 levels are 2 / 1.5 / 1.25 / 1 CSS px. Synthetic frame times (__game.resFeed) check the
// rules: slow windows step down (one severe window at once), a step that does not help stops the descent for a while,
// sustained headroom steps up, a raise taken back soon makes the next raise wait twice as long, and paused frames do not
// count. Every level is then rendered: the canvas backing store and every device-resolution cache follow the level, the
// picture matches the 2× one (nothing shifted or rescaled), and real taps still hit the settings rows. A fixed 高 / 中 / 低
// overrides 自動 and persists; 顯示幀率 shows / hides the readout; corrupt or unreadable storage falls back to 自動 / off.
// Last, with the real rAF loop and busy work in proportion to the canvas pixels added to each frame (__game.resBurn), 自動 goes down by itself, and comes
// back up when the work stops. A 1× desktop has a single level and nothing moves.
'use strict';
const H=require('./harness');
const PHONE3={viewport:{width:844,height:390},deviceScaleFactor:3,isMobile:true,hasTouch:true};
H.test(async t=>{
  const pg=await t.page(PHONE3);
  const R=()=>pg.evaluate(()=>__game.res);
  const feed=(ms,work,n)=>pg.evaluate(([ms,work,n])=>__game.resFeed(ms,work,n),[ms,work,n]);
  await t.boot(pg,{'gunpo-tutorial':'done'},{halt:true});
  t.section('levels on a 3× phone');
  let r=await R();
  t.ok(r.mode==='auto'&&JSON.stringify(r.levels)==='[2,1.5,1.25,1]','自動 by default, levels 2 / 1.5 / 1.25 / 1 ('+r.mode+' '+JSON.stringify(r.levels)+')');
  t.ok(r.ai===0&&r.level===2&&r.cw===Math.round(960*390/540*2),'starts at the top level, canvas '+r.cw+'×'+r.ch);

  t.section('synthetic frame times');
  await pg.evaluate(()=>__game.resReset());
  await feed(24,4,45);r=await R();   // one window just slow: not yet
  t.ok(r.ai===0,'one mildly slow window (24 ms) does not step down yet (level '+r.level+')');
  await feed(24,4,45);r=await R();
  t.ok(r.ai===1&&r.level===1.5,'a second slow window steps down to 1.5× ('+r.level+', canvas '+r.cw+')');
  t.ok(r.stale===0,'no cache of the old resolution is left ('+r.stale+' stale)');
  await feed(30,4,40);r=await R();   // improved vs 24? no — slower: the verdict waits a window
  t.ok(r.ai===1,'right after a step, a window no faster than before only waits ('+r.level+')');
  await feed(30,4,40);await feed(30,4,40);r=await R();
  t.ok(r.ai===1&&r.hold,'three windows no faster: going down stops for a while (hold '+r.hold+')');
  await feed(45,4,30);await feed(45,4,30);r=await R();
  t.ok(r.ai===1,'still held while slow ('+r.level+')');
  await pg.evaluate(()=>{__game.resReset();__game.resForce(0);__game.resReset();});
  await feed(40,4,30);r=await R();
  t.ok(r.ai===1,'one severe window (40 ms) steps down at once ('+r.level+')');
  await feed(30,4,40);r=await R();
  t.ok(r.ai===2&&r.level===1.25,'it helped (40 → 30 ms) but is still severe: down again to 1.25× ('+r.level+')');
  await feed(22,4,50);await feed(22,4,50);await feed(22,4,50);r=await R();
  t.ok(r.ai===3&&r.level===1&&r.cw===Math.round(960*390/540),'down to 1× ('+r.cw+'×'+r.ch+'), cache resolution '+r.cache.toFixed(3));
  await feed(40,4,30);await feed(40,4,30);r=await R();
  t.ok(r.ai===3,'never below the lowest level');
  // headroom
  await pg.evaluate(()=>__game.resReset());
  await feed(16.7,4,60*4);r=await R();
  t.ok(r.ai===3&&r.good===4,'four windows of headroom are not enough yet (good '+r.good+')');
  await feed(16.7,4,60);r=await R();
  t.ok(r.ai===2,'the fifth steps up to 1.25× ('+r.level+')');
  await feed(16.7,12,60*6);r=await R();
  t.ok(r.ai===2,'60 fps but 12 ms of script per frame is not headroom ('+r.level+')');
  await feed(16.7,4,60*2);await feed(19,4,53);await feed(16.7,4,60*3);r=await R();
  t.ok(r.ai===2&&r.good===3,'a 53 fps window in between starts the count again (good '+r.good+')');
  // a raise taken back within 10 s doubles the wait
  await pg.evaluate(()=>__game.resReset());await feed(16.7,4,60*5);r=await R();
  t.ok(r.ai===1,'up to 1.5× ('+r.level+')');
  await feed(20,4,50);r=await R();
  t.ok(r.ai===2&&r.need===10,'one slow window (20 ms) right after the raise: back down at once, and the next raise needs '+r.need+' windows');
  await feed(16.7,4,60*9);r=await R();t.ok(r.ai===2,'nine windows of headroom: still waiting');
  await feed(16.7,4,60);r=await R();t.ok(r.ai===1,'the tenth raises again ('+r.level+')');
  // the rendered picture at every level, and taps on the settings rows
  t.section('every level renders the same picture; taps still land');
  await pg.evaluate(()=>{const g=__game;g.SET.fx=false;g.tutorialOff();g.newRun(1);for(let k=0;k<4000&&g.mode!=='play';k++){g.step(1/60);if(k%10===0){g.press('start');g.release('start');}}
    g.startBoss();for(let i=0;i<300;i++){g.P.hp=g.P.maxHp;g.step(1/60);}g.shake=0;g.flashFx=0;});
  const thumbs={};
  for(const i of [0,1,2,3]){
    const q=await pg.evaluate(i=>{const g=__game;g.resForce(i);g.shake=0;g.render();g.render();   // second render: the caches are built
      const c=document.getElementById('c'),s=document.createElement('canvas');s.width=240;s.height=135;const x=s.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(c,0,0,240,135);
      return {res:g.res,px:Array.from(x.getImageData(0,0,240,135).data)};},i);
    thumbs[i]=q.px;
    t.ok(q.res.level===[2,1.5,1.25,1][i]&&q.res.cw===Math.round(960*390/540*q.res.level)&&q.res.stale===0,'level '+q.res.level+': canvas '+q.res.cw+'×'+q.res.ch+', no stale caches');
    await t.shot(pg,'boss_'+q.res.level+'x');}
  for(const i of [1,2,3]){let d=0,big=0;const a=thumbs[0],b=thumbs[i];for(let k=0;k<a.length;k+=4){const e=(Math.abs(a[k]-b[k])+Math.abs(a[k+1]-b[k+1])+Math.abs(a[k+2]-b[k+2]))/3;d+=e;if(e>48)big++;}
    d/=a.length/4;t.ok(d<4&&big<240*135*.01,'level '+[2,1.5,1.25,1][i]+'× matches the 2× picture (mean diff '+d.toFixed(2)+', '+big+' px differ a lot)');}
  // settings: open the pause menu → 設定 → 效能 and tap rows at every level
  await pg.evaluate(()=>{const g=__game;g.press('pause');g.release('pause');g.press('down');g.release('down');g.press('attack');g.release('attack');g.step(1/60);g.render();
    g.press('spell');g.release('spell');g.press('spell');g.release('spell');g.step(1/60);g.render();});
  t.ok((await pg.evaluate(()=>__game.setRows())).join()==='畫面效果,解析度,顯示幀率','效能 tab: 畫面效果 · 解析度 · 顯示幀率');
  for(const i of [3,1,0]){await pg.evaluate(i=>{__game.resForce(i);__game.render();},i);
    for(const row of [2,0]){const h=await pg.evaluate(row=>{const g=__game;g.render();const h=g.hitRects.find(h=>h.tag==='setRow'+row);return h&&{x:h.x+h.w*.3,y:h.y+h.h/2};},row);
      await t.tapGame(pg,h.x,h.y,80);
      t.ok(await pg.evaluate(()=>__game.setSel)===row,'at '+(await R()).level+'× a tap on row '+row+' selects it');}}
  await pg.evaluate(()=>{const g=__game;g.press('dodge');g.release('dodge');g.step(1/60);g.press('pause');g.release('pause');g.step(1/60);g.render();});
  const padAt=i=>pg.evaluate(i=>{__game.resForce(i);__game.render();return [...document.querySelectorAll('#pad .grp .b')].map(b=>{const r=b.getBoundingClientRect();return Math.round(r.left)+':'+Math.round(r.top)+':'+Math.round(r.width);}).join(' ');},i);
  const pa=await padAt(0),pb=await padAt(3);
  t.ok(pa===pb&&/:\d\d$/.test(pa.split(' ')[0]),'the touch pad keeps its CSS place and size whatever the canvas resolution ('+pa+')');

  t.section('fixed levels override 自動, and persist');
  await t.reload(pg,{halt:true});
  const toRow=async name=>pg.evaluate(name=>{const g=__game;const i=g.mainLabels.findIndex(l=>l.startsWith('設定'));while(g.titleSel!==i){g.press('down');g.release('down');}g.press('attack');g.release('attack');
    for(let k=0;k<3&&!g.setRows().includes(name);k++){g.press('spell');g.release('spell');}const r=g.setRows().indexOf(name);while(g.setSel!==r){g.press('down');g.release('down');}return r;},name);
  const right=()=>pg.evaluate(()=>{__game.press('right');__game.release('right');__game.step(1/60);__game.render();});
  await toRow('解析度');
  const seen=[];for(let k=0;k<4;k++){await right();const q=await R();seen.push(q.mode+':'+q.level+':'+await pg.evaluate(()=>localStorage.getItem('gunpo-res')));}
  t.ok(seen.join(' ')==='hi:2:hi mid:1.5:mid lo:1:lo auto:2:auto','▶ cycles 高 2× → 中 1.5× → 低 1× → 自動, stored as it goes ('+seen.join(' ')+')');
  await right();await right();r=await R();t.ok(r.mode==='mid'&&r.level===1.5,'中: 1.5×');
  await pg.evaluate(()=>__game.resReset());await feed(40,4,30);await feed(40,4,30);await feed(16.7,2,600);r=await R();
  t.ok(r.mode==='mid'&&r.level===1.5&&r.changes===0,'a fixed level ignores slow and fast frames ('+r.level+', '+r.changes+' changes)');
  await t.reload(pg,{halt:true});r=await R();
  t.ok(r.mode==='mid'&&r.level===1.5&&r.cw===Math.round(960*390/540*1.5),'中 survives a reload ('+r.cw+'×'+r.ch+')');

  t.section('顯示幀率');
  await pg.reload();await pg.waitForFunction(()=>window.__game&&__game.mode==='title');await pg.waitForTimeout(400);   // the real loop runs
  t.ok(await pg.evaluate(()=>getComputedStyle(document.getElementById('fps')).display==='none'&&__game.res.readout===null),'off by default: no readout');
  await toRow('顯示幀率');await pg.evaluate(()=>{__game.press('attack');__game.release('attack');});
  const ro=await t.until(pg,()=>{const e=document.getElementById('fps');return getComputedStyle(e).display!=='none'&&/\d+ fps · [\d.]+ ms · p95 \d+ · js [\d.]+ · [\d.]+× \d+×\d+ /.test(e.textContent)&&{txt:e.textContent,box:e.getBoundingClientRect().toJSON()};},3000);
  t.ok(ro,'on: the readout shows fps, frame ms, p95, script ms and the resolution ('+(ro&&ro.txt)+')');
  t.ok(await pg.evaluate(()=>localStorage.getItem('gunpo-fps'))==='1','stored as gunpo-fps = 1');
  if(ro){const c=await t.canvasBox(pg);t.ok(ro.box.top>=c.t&&ro.box.top<c.t+30&&ro.box.right<=844-60&&ro.box.height<=20,'small, at the top of the stage and clear of the ‖ button ('+JSON.stringify({top:Math.round(ro.box.top),right:Math.round(ro.box.right),h:ro.box.height})+')');}
  await t.shot(pg,'readout');
  await pg.evaluate(()=>{__game.press('attack');__game.release('attack');});await pg.waitForTimeout(200);
  t.ok(await pg.evaluate(()=>getComputedStyle(document.getElementById('fps')).display==='none'&&localStorage.getItem('gunpo-fps')==='0'),'off again: the readout disappears');

  t.section('corrupt or unreadable settings');
  for(const [v,f] of [['{not json','x'],['HI','1e400'],['','true'],['auto ','NaN']]){
    await t.boot(pg,{'gunpo-tutorial':'done','gunpo-res':v,'gunpo-fps':f},{halt:true});r=await R();
    t.ok(r.mode==='auto'&&r.level===2&&r.readout===null,'gunpo-res = '+JSON.stringify(v)+', gunpo-fps = '+JSON.stringify(f)+' → 自動 2×, readout off');}
  {const p2=await t.page(PHONE3,{init:()=>{Storage.prototype.getItem=()=>{throw new DOMException('denied','SecurityError');};Storage.prototype.setItem=Storage.prototype.getItem;}});
    await p2.goto(t.URL);await p2.waitForFunction(()=>window.__game&&__game.mode==='title');const q=await p2.evaluate(()=>__game.res);
    t.ok(q.mode==='auto'&&q.level===2,'localStorage that throws → 自動 ('+q.level+'×)');}

  t.section('the real loop: busy frames lower it, idle frames raise it back');
  {const p3=await t.page(PHONE3);await t.boot(p3,{'gunpo-tutorial':'done'});
    await p3.evaluate(()=>{__game.resReset();__game.resBurn=45;});
    const down=await t.until(p3,()=>__game.res.ai===3&&__game.res,40000,null,250);
    t.ok(down,'45 ms of extra work per million canvas pixels (a fill-rate-bound phone): 自動 goes down to 1× by itself ('+(down?down.level+'×, log '+JSON.stringify(down.log.slice(-4)):JSON.stringify(await p3.evaluate(()=>__game.res.log)))+')');
    await p3.evaluate(()=>{__game.resBurn=0;});
    const up=await t.until(p3,()=>__game.res.ai<3&&__game.res,30000,null,250);
    t.ok(up,'work gone: it steps back up ('+(up?up.level+'×':'no')+')');
    const pz=await p3.evaluate(async()=>{const g=__game;g.newRun(1);for(let k=0;k<200&&g.mode!=='play';k++){g.press('start');g.release('start');await new Promise(r=>setTimeout(r,50));}
      g.press('pause');g.release('pause');const a=g.res.ai;g.resReset();g.resBurn=80;await new Promise(r=>setTimeout(r,4000));g.resBurn=0;return {paused:g.paused,a,b:g.res.ai};});
    t.ok(pz.paused&&pz.a===pz.b,'paused frames are not judged (level index '+pz.a+' → '+pz.b+')');}

  t.section('1× desktop');
  {const p4=await t.page(H.DESKTOP);await t.boot(p4,{'gunpo-tutorial':'done'},{halt:true});
    await p4.evaluate(()=>__game.resFeed(45,4,200));const q=await p4.evaluate(()=>__game.res);
    t.ok(JSON.stringify(q.levels)==='[1]'&&q.level===1&&q.cw===960&&q.changes===0,'a single level, nothing to change ('+JSON.stringify(q.levels)+', '+q.cw+'×'+q.ch+')');}
});
