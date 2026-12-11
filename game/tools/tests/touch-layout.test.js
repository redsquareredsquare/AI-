// 觸控配置 (touch layout editor) and the on-screen pad, with real touch input (CDP touch events), at three phone sizes:
// open the editor from 設定 by tap, change size / opacity, drag both clusters (one into the boss-bar zone, which must push it
// clear), 完成, reload → kept, 重設 from the pause settings → stock CSS place, corrupted gunpo-touch keys → defaults.
// Then a Boss 挑戰 fight played by tapping the pad buttons, 觸控震動 off / on / off, and the portrait (rotate) hint.
// Ported from the 11a check layout.js.
const H=require('./harness');
const SIZES=[[844,390],[740,360],[932,430]];
H.test(async t=>{
const ok=(c,m)=>t.ok(c,m);
await t.serve();   // the layout must survive reloads: over http, not file://
const L={
  phone:async(w,h,{init}={})=>{const pg=await t.page({viewport:{width:w,height:h},isMobile:true,hasTouch:true,deviceScaleFactor:1},{init,tag:w+'x'+h});
    await pg.goto(t.URL);await pg.waitForFunction(()=>window.__game&&__game.mode==='title');await pg.waitForTimeout(500);return {ctx:pg.context(),pg};},
  fresh:async pg=>{await pg.evaluate(()=>{localStorage.clear();localStorage.setItem('gunpo-ach',JSON.stringify({u:['journey'],c:0,s:0}));});
    await pg.reload();await pg.waitForFunction(()=>window.__game&&__game.mode==='title');await pg.waitForTimeout(600);},
  shot:(pg,name)=>{const vp=pg.viewportSize();return t.shot(pg,vp.width+'x'+vp.height+'_'+name);},
  audit:require('./touch-audit').audit,
};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function touch(pg){const c=await pg.context().newCDPSession(pg);
  const ev=(type,pts)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y,id])=>({x,y,id:id||0}))});
  return{
    tap:async(x,y)=>{await ev('touchStart',[[x,y]]);await sleep(40);await ev('touchEnd',[]);await sleep(60);},
    drag:async(x0,y0,x1,y1,n=12)=>{await ev('touchStart',[[x0,y0]]);for(let i=1;i<=n;i++){await sleep(16);await ev('touchMove',[[x0+(x1-x0)*i/n,y0+(y1-y0)*i/n]]);}await sleep(30);await ev('touchEnd',[]);await sleep(80);},
    hold:async(x,y,ms,id)=>{await ev('touchStart',[[x,y,id]]);await sleep(ms);await ev('touchEnd',[]);await sleep(40);},
    ev};}
const stageXY=(pg,tag)=>pg.evaluate(tag=>{const g=__game,h=g.hitRects.find(h=>h.tag===tag);if(!h)return null;const r=document.getElementById('c').getBoundingClientRect(),s=r.width/960;return[r.left+(h.x+h.w/2)*s,r.top+(h.y+h.h/2)*s];},tag);
const btnXY=(pg,k)=>pg.evaluate(k=>{const b=document.querySelector('#pad [data-k='+k+']').getBoundingClientRect();return[b.left+b.width/2,b.top+b.height/2,b.width];},k);
const grpBox=(pg,s)=>pg.evaluate(s=>{const b=document.querySelector('#pad .grp.'+s).getBoundingClientRect();return{x:b.left,y:b.top,w:b.width,h:b.height};},s);
const zonesHit=(pg)=>pg.evaluate(()=>{const g=__game,r=document.getElementById('c').getBoundingClientRect(),s=r.width/960,out=[];
  const z=g.padKeep.map(k=>({n:k.n,x:r.left+k.x*s,y:r.top+k.y*s,w:k.w*s,h:k.h*s}));const ov=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
  for(const b of document.querySelectorAll('#pad .grp .b')){const q=b.getBoundingClientRect();if(!q.width)continue;const br={x:q.left,y:q.top,w:q.width,h:q.height};
    for(const zz of z)if(ov(br,zz))out.push(b.dataset.k+'×'+zz.n);if(br.x<0||br.y<0||br.x+br.w>innerWidth+.5||br.y+br.h>innerHeight+.5)out.push(b.dataset.k+' offscreen');}
  const l=document.querySelector('#pad .grp.l').getBoundingClientRect(),rr=document.querySelector('#pad .grp.r').getBoundingClientRect();if(l.width&&rr.width&&ov({x:l.left,y:l.top,w:l.width,h:l.height},{x:rr.left,y:rr.top,w:rr.width,h:rr.height}))out.push('clusters overlap');
  return out;});
async function openEditorFromTitle(pg,T){
  await pg.evaluate(()=>{const g=__game;const i=g.mainLabels.findIndex(l=>l.startsWith('設定'));while(g.titleSel!==i){g.press('down');g.release('down');}});await sleep(100);
  await T.tap(...await stageXY(pg,'title'+(await pg.evaluate(()=>__game.titleSel))));await sleep(120);
  const i=await pg.evaluate(()=>__game.setRows().indexOf('觸控配置'));ok(i>=0,'settings tab 0 lists 觸控配置 on a touch device');
  await T.tap(...await stageXY(pg,'setRow'+i));await sleep(150);
  ok(await pg.evaluate(()=>__game.setPage==='touch'&&document.getElementById('pad').classList.contains('edit')),'tapping it opens the editor (pad in edit mode)');}
  for(const [w,h] of SIZES){
    t.section(w+'x'+h);
    const vib=()=>{window.__vib=[];navigator.vibrate=p=>{window.__vib.push(p);return true;};};
    const {ctx,pg}=await L.phone(w,h,{init:vib});const T=await touch(pg);
    await L.fresh(pg);
    const def={l:await grpBox(pg,'l'),r:await grpBox(pg,'r')};
    await openEditorFromTitle(pg,T);
    ok((await grpBox(pg,'l')).w>0&&(await grpBox(pg,'r')).w>0,'both clusters show in the editor');
    // editor hit areas: not covered by the clusters at the default size
    const a0=await L.audit(pg,'editor');ok(!a0.issues.length,'editor screen audit '+JSON.stringify(a0.issues));
    await L.shot(pg,'editor');
    await T.tap(...await stageXY(pg,'tcInc0'));await T.tap(...await stageXY(pg,'tcInc1'));await sleep(80);
    let st=await pg.evaluate(()=>__game.touch);ok(st.size===2&&st.o===1,'size → 大, opacity → 80% '+JSON.stringify(st));
    const op=await pg.evaluate(()=>getComputedStyle(document.querySelector('#pad [data-k=attack]')).opacity);ok(Math.abs(op-.8)<.01,'buttons drawn at 80% ('+op+')');
    const a1=await L.audit(pg,'editor-big');ok(!a1.issues.length,'editor (大) audit '+JSON.stringify(a1.issues));
    await L.shot(pg,'editor_big');
    // drag the left cluster up and right
    let gl=await grpBox(pg,'l');await T.drag(gl.x+30,gl.y+gl.h/2,gl.x+30+70,gl.y+gl.h/2-60);
    let gl2=await grpBox(pg,'l');ok(Math.abs(gl2.x-gl.x-70)<3&&gl2.y-gl.y<=-57&&gl2.y-gl.y>-90,'left cluster follows the finger, lifted clear of the bottom zone if needed ('+Math.round(gl2.x-gl.x)+','+Math.round(gl2.y-gl.y)+')');
    // drag the right cluster into the bottom middle (boss bar): it must end up clear of it
    let gr=await grpBox(pg,'r');await T.drag(gr.x+gr.w-20,gr.y+gr.h-20,w/2+gr.w/2-20,h-20,16);
    ok(!(await zonesHit(pg)).length,'dropped clusters keep clear of the HUD zones '+JSON.stringify(await zonesHit(pg)));
    st=await pg.evaluate(()=>__game.touch);ok(st.l&&st.r,'both places stored '+JSON.stringify(st));
    await L.shot(pg,'editor_moved');
    await T.tap(...await stageXY(pg,'tcDone'));await sleep(100);
    ok(await pg.evaluate(()=>__game.setPage==='main'&&!document.getElementById('pad').classList.contains('edit')),'完成 closes the editor');
    const saved=await pg.evaluate(()=>localStorage.getItem('gunpo-touch'));ok(!!saved,'gunpo-touch saved '+saved);
    const before={l:await pg.evaluate(()=>document.querySelector('#pad .grp.l').style.cssText),r:await pg.evaluate(()=>document.querySelector('#pad .grp.r').style.cssText)};
    await pg.reload();await sleep(600);
    st=await pg.evaluate(()=>__game.touch);ok(st.size===2&&st.o===1&&st.l&&st.r,'reload keeps size / opacity / places '+JSON.stringify(st));
    const after={l:await pg.evaluate(()=>document.querySelector('#pad .grp.l').style.cssText),r:await pg.evaluate(()=>document.querySelector('#pad .grp.r').style.cssText)};
    ok(before.l===after.l&&before.r===after.r,'same cluster places after reload '+after.l+' / '+after.r);
    // in play with the moved clusters: clear of the HUD
    await pg.evaluate(()=>{__game.tutorialOff();const g=__game;g.press('start');g.release('start');g.newRun(1);for(let k=0;k<4000&&g.mode!=='play';k++){g.step(1/60);if(k%10===0){g.press('start');g.release('start');}}});await sleep(300);
    ok(!(await zonesHit(pg)).length,'custom layout in play clear of the HUD '+JSON.stringify(await zonesHit(pg)));
    await L.shot(pg,'play_custom');
    // 重設 from the pause menu's settings
    await pg.evaluate(()=>{const g=__game;g.press('pause');g.release('pause');});await sleep(120);
    await T.tap(...await stageXY(pg,'pause1'));await sleep(120);
    ok(await pg.evaluate(()=>__game.setOpen),'pause › 設定 by tap');
    await T.tap(...await stageXY(pg,'setRow'+(await pg.evaluate(()=>__game.setRows().indexOf('觸控配置')))));await sleep(120);
    ok(await pg.evaluate(()=>__game.setPage==='touch'),'editor opens from the pause settings');
    await L.shot(pg,'editor_pause');
    await T.tap(...await stageXY(pg,'tcReset'));await sleep(100);
    st=await pg.evaluate(()=>__game.touch);ok(st.size===1&&st.o===0&&!st.l&&!st.r,'重設 → defaults '+JSON.stringify(st));
    ok(await pg.evaluate(()=>localStorage.getItem('gunpo-touch')===null&&localStorage.getItem('gunpo-padsize')===null),'重設 clears the stored layout');
    const d2={l:await grpBox(pg,'l'),r:await grpBox(pg,'r')};
    await T.tap(...await stageXY(pg,'tcDone'));await sleep(60);
    await pg.evaluate(()=>{const g=__game;for(let i=0;i<3&&g.paused;i++){g.press('dodge');g.release('dodge');g.step(1/60);}if(g.paused){g.press('pause');g.release('pause');}});await sleep(200);
    const d3={l:await grpBox(pg,'l'),r:await grpBox(pg,'r')};
    ok(d3.l.x===16&&Math.abs(d3.l.y+d3.l.h-(h-12))<.6&&Math.abs(d3.r.x+d3.r.w-(w-16))<.6&&Math.abs(d3.r.y+d3.r.h-(h-12))<.6&&Math.abs(d3.l.h-74)<.6&&Math.abs(d3.r.h-192)<.6,'after 重設 the pad sits in the stock CSS place '+JSON.stringify(d3));
    ok(await pg.evaluate(()=>document.querySelector('#pad .grp.l').style.cssText===''&&document.querySelector('#pad .grp.r').style.cssText===''),'after 重設 no inline placement is left');
    // corrupted keys
    for(const bad of ['{bad','[1,2]','null','"str"','{"o":9,"l":[2,"x"],"r":[0.1]}','{"o":1.5,"l":[-0.2,0.5],"r":[NaN,1]}','{"o":-1,"l":{"0":0.1,"1":0.2}}']){
      await pg.evaluate(v=>localStorage.setItem('gunpo-touch',v),bad);await pg.reload();await sleep(400);
      const t=await pg.evaluate(()=>__game.touch),css=await pg.evaluate(()=>document.querySelector('#pad .grp.l').style.cssText+document.querySelector('#pad .grp.r').style.cssText);
      ok(t.o===0&&!t.l&&!t.r&&css==='','corrupted '+bad+' → defaults');}
    // partly valid: keeps the good parts
    await pg.evaluate(()=>localStorage.setItem('gunpo-touch','{"o":2,"l":[0.05,0.3],"r":"x"}'));await pg.reload();await sleep(400);
    st=await pg.evaluate(()=>__game.touch);ok(st.o===2&&st.l&&!st.r,'partly valid key keeps its valid fields '+JSON.stringify(st));
    await ctx.close();
  }
  // ---- a fight played with taps on the pad (844x390), and touch vibration
  {const vib=()=>{window.__vib=[];navigator.vibrate=p=>{window.__vib.push(p);return true;};};
    const {ctx,pg}=await L.phone(844,390,{init:vib});const T=await touch(pg);await L.fresh(pg);
    await pg.evaluate(()=>{const g=__game;g.tutorialOff();const i=g.mainLabels.findIndex(l=>l.startsWith('Boss'));while(g.titleSel!==i){g.press('down');g.release('down');}});
    await T.tap(...await stageXY(pg,'title'+(await pg.evaluate(()=>__game.titleSel))));await sleep(200);
    ok(await pg.evaluate(()=>__game.titleSub==='rush'),'Boss 挑戰 opened by tap');
    await pg.evaluate(()=>{const g=__game;g.press('attack');g.release('attack');});   // the rush menu itself is not this task's; enter the first fight
    for(let i=0;i<60&&!(await pg.evaluate(()=>__game.mode==='play'&&__game.bossStarted));i++)await sleep(100);
    ok(await pg.evaluate(()=>__game.mode==='play'),'in the fight');await sleep(4500);   // the boss's entrance
    const x0=await pg.evaluate(()=>__game.P.x);
    const R=await btnXY(pg,'right');await T.hold(R[0],R[1],900);
    const x1=await pg.evaluate(()=>__game.P.x);ok(x1>x0+60,'holding ▶ walks right ('+Math.round(x0)+' → '+Math.round(x1)+')');
    const Lb=await btnXY(pg,'left');await T.hold(Lb[0],Lb[1],300);const x2=await pg.evaluate(()=>__game.P.x);ok(x2<x1,'holding ◀ walks left');
    // get next to the boss and swing
    await pg.evaluate(()=>{const g=__game;g.boss.frozen=0;g.P.x=g.boss.x-110;g.P.face=1;});
    const hp0=await pg.evaluate(()=>__game.boss.hp),hits0=await pg.evaluate(()=>__game.run.stats.hits);
    const A=await btnXY(pg,'attack');const states=new Set();
    for(let i=0;i<8;i++){await pg.evaluate(()=>{const g=__game;g.P.hp=g.P.maxHp;g.P.x=g.boss.x-100;g.P.face=1;});await T.tap(A[0],A[1]);states.add(await pg.evaluate(()=>__game.P.state));await sleep(160);}
    const hits1=await pg.evaluate(()=>__game.run.stats.hits);ok(hits1>hits0||await pg.evaluate(h=>__game.boss.hp<h,hp0),'tapping 棍 lands hits ('+hits0+' → '+hits1+') states '+[...states].join(','));
    await pg.evaluate(()=>{const g=__game;g.boss.frozen=6;g.P.x=g.boss.x-420;g.P.hp=g.P.maxHp;});await sleep(700);const J=await btnXY(pg,'jump');await pg.evaluate(()=>{window.__minY=1e9;const f=()=>{window.__minY=Math.min(window.__minY,__game.P.y);if(window.__minY<1e9-1&&performance.now()<window.__tEnd)requestAnimationFrame(f);};window.__tEnd=performance.now()+700;requestAnimationFrame(f);});
    await T.tap(J[0],J[1]);await sleep(700);const my=await pg.evaluate(()=>__game.GROUND-window.__minY);ok(my>30,'tapping 躍 jumps (rose '+Math.round(my)+')');
    await sleep(900);const D=await btnXY(pg,'dodge');await T.tap(D[0],D[1]);await sleep(30);ok(/dodge|roll/.test(await pg.evaluate(()=>__game.P.state)),'tapping 閃 dodges ('+(await pg.evaluate(()=>__game.P.state))+')');
    await sleep(600);const Hv=await btnXY(pg,'heavy');await T.ev('touchStart',[[Hv[0],Hv[1]]]);await sleep(350);const hs=await pg.evaluate(()=>__game.P.state);await T.ev('touchEnd',[]);await sleep(50);
    ok(/heavy|charge/.test(hs),'holding 重 charges ('+hs+')');
    const Pz=await btnXY(pg,'pause');await sleep(500);await T.tap(Pz[0],Pz[1]);await sleep(80);ok(await pg.evaluate(()=>__game.paused),'‖ pauses');
    ok(await pg.evaluate(()=>document.getElementById('pad').classList.contains('menu')),'pad hides its clusters while paused');
    await L.shot(pg,'fight_paused');
    // vibration: default off → no vibrate calls on a hit; on → calls; off again → none
    await pg.evaluate(()=>{window.__vib=[];});
    await pg.evaluate(()=>{const g=__game;g.press('pause');g.release('pause');});await sleep(50);
    const hurt=async()=>pg.evaluate(async()=>{const g=__game;const t0=performance.now();g.P.inv=0;g.P.hp=g.P.maxHp;g.P.x=g.boss.x-60;while(performance.now()-t0<4000){g.P.inv=0;g.P.state==='dodge'||0;if((g.buzzLog||[]).length&&window.__h!==g.buzzLog.length)break;await new Promise(r=>setTimeout(r,50));}g.P.hp=g.P.maxHp;return g.buzzLog.slice(-3);});
    await pg.evaluate(()=>{window.__h=__game.buzzLog.length;});await hurt();
    ok(await pg.evaluate(()=>window.__vib.length===0),'touch vibration off (default): no navigator.vibrate ('+(await pg.evaluate(()=>JSON.stringify(window.__vib)))+')');
    await pg.evaluate(()=>{const g=__game;g.press('pause');g.release('pause');});await sleep(60);
    await T.tap(...await stageXY(pg,'pause1'));await sleep(100);
    await pg.evaluate(()=>{const g=__game;g.press('spell');g.release('spell');});await sleep(80);   // tab 2 (操作與輔助)
    const bi=await pg.evaluate(()=>__game.setRows().indexOf('觸控震動'));
    await T.tap(...await stageXY(pg,'setRow'+bi));await sleep(60);await T.tap(...await stageXY(pg,'setRow'+bi));await sleep(80);
    ok(await pg.evaluate(()=>__game.SET.buzz&&localStorage.getItem('gunpo-buzz')==='1'),'觸控震動 switched on by tapping its row twice');
    ok(await pg.evaluate(()=>window.__vib.length===1),'switching it on gives one sample pulse');
    await pg.evaluate(()=>{const g=__game;for(let i=0;i<3&&g.paused;i++){g.press('dodge');g.release('dodge');g.step(1/60);}if(g.paused){g.press('pause');g.release('pause');}});await sleep(100);
    await pg.evaluate(()=>{window.__vib=[];window.__h=__game.buzzLog.length;});const log=await hurt();
    ok(await pg.evaluate(()=>window.__vib.length>0),'touch vibration on: a hit vibrates '+JSON.stringify(log)+' '+(await pg.evaluate(()=>JSON.stringify(window.__vib))));
    await pg.evaluate(()=>{const g=__game;g.SET.buzz=false;window.__vib=[];window.__h=g.buzzLog.length;});await hurt();
    ok(await pg.evaluate(()=>window.__vib.length===0),'off again: no vibration');
    await ctx.close();}
  // ---- portrait
  {const {ctx,pg}=await L.phone(844,390);await L.fresh(pg);
    await pg.evaluate(()=>{const g=__game;g.tutorialOff();g.press('start');g.release('start');g.newRun(1);for(let k=0;k<4000&&g.mode!=='play';k++){g.step(1/60);if(k%10===0){g.press('start');g.release('start');}}});await sleep(200);
    ok(await pg.evaluate(()=>getComputedStyle(document.getElementById('rot')).display==='none'),'landscape: no rotate hint');
    await pg.setViewportSize({width:390,height:844});await sleep(400);
    ok(await pg.evaluate(()=>getComputedStyle(document.getElementById('rot')).display!=='none'),'turned upright: rotate hint shows');
    ok(await pg.evaluate(()=>__game.paused),'turned upright in play: the game pauses');
    await L.shot(pg,'portrait_turned');
    await pg.setViewportSize({width:844,height:390});await sleep(400);
    ok(await pg.evaluate(()=>getComputedStyle(document.getElementById('rot')).display==='none'&&__game.paused),'turned back: hint gone, still paused until the player resumes');
    await ctx.close();
    const p2=await L.phone(390,844);await sleep(300);
    ok(await p2.pg.evaluate(()=>{const r=document.getElementById('rot');const q=r.getBoundingClientRect();return getComputedStyle(r).display!=='none'&&q.width>=innerWidth-1&&q.height>=innerHeight-1;}),'opened upright: the hint covers the screen');
    await L.shot(p2.pg,'portrait');await p2.ctx.close();}
},{timeout:420000});

