// QA repros turned into regression checks (QA6 / QA7 findings that are not covered by an area test):
// 預兆高對比 rings for the three new road enemies' ground warnings (松鬼 根鞭 / 橫掃, 紙傘妖 俯衝 spot, 熔甲蟲 噴火),
// 紙傘妖's 傘擋 following the 頓格 setting, and the high-contrast rings staying on top of the 霧鎖 fog in a trial.
// (The trial-clock, countdown, charge-sound, streak and fixed-pick findings are in trial.test.js; the voice key in audio-mix.)
'use strict';
const H=require('./harness');
// count hcRing() calls during one render: it is the only drawing that uses the [12,8] dash, and log the fog gradient in order
const SPY=()=>{window.__draw=[];const P=CanvasRenderingContext2D.prototype,sd=P.setLineDash,rg=P.createRadialGradient;
  P.setLineDash=function(a){if(window.__spy&&a&&a[0]===12&&a[1]===8)window.__draw.push('hc');return sd.apply(this,arguments);};
  P.createRadialGradient=function(x0,y0,r0,x1,y1,r1){if(window.__spy&&r0===110&&r1===360)window.__draw.push('fog');return rg.apply(this,arguments);};};
const save=ch=>JSON.stringify({diff:1,ch,ng:0,up:{hp:3,atk:3},ess:0,elapsed:500,stats:{hits:0,perfect:0,deaths:0,counters:0,taken:0},cp:'start'});
H.test(async t=>{
  const draw=pg=>pg.evaluate(()=>{window.__draw.length=0;window.__spy=1;__game.render();window.__spy=0;return window.__draw.slice();});
  t.section('預兆高對比 covers the new enemies (QA6 M2) and 傘擋 follows 頓格 (QA6 L2)');
  for(const [ch,type,x,st,tt] of [[1,'pine',1150,'lashWind',.5],[1,'pine',1150,'sweepWind',.4],[2,'parasol',1010,'rise',.6],[3,'beetle',1100,'vent',.45]]){
    const pg=await t.page(H.DESKTOP,{tag:type+' '+st,init:SPY});
    await t.boot(pg,{'gunpo-tutorial':'done','gunpo-hc':'1','gunpo-hitstop':'0','gunpo-save':save(ch)},{halt:true});
    await pg.evaluate(()=>{__game.press('start');__game.release('start');for(let i=0;i<60;i++)__game.step(1/60);});
    const r=await pg.evaluate(([type,x,st,tt])=>{const G=__game;const e=G.enemies.find(e=>e.type===type);if(!e)return null;for(const o of G.enemies)if(o!==e){o.dead=true;o.alpha=0;}
      e.held=1;G.P.inv=99;for(let i=0;i<300;i++){G.P.x=x-260;G.step(1/60);}e.held=0;
      e.state=st;e.t=tt;e.face=-1;if(type==='parasol'){e.tx=G.P.x;e.y=G.GROUND-120;}G.step(1/60);return{mode:G.mode,state:e.state,hc:G.SET.hc,stop:G.SET.stop};},[type,x,st,tt]);
    t.ok(r&&r.mode==='play'&&r.state===st&&r.hc,type+' '+st+': set up with 預兆高對比 on '+JSON.stringify(r));
    const on=(await draw(pg)).filter(k=>k==='hc').length;await t.shot(pg,'hc_'+type+'_'+st);
    await pg.evaluate(()=>{__game.SET.hc=false;});const off=(await draw(pg)).filter(k=>k==='hc').length;await pg.evaluate(()=>{__game.SET.hc=true;});
    t.ok(on>off,type+' '+st+': a high-contrast ring is drawn ('+off+' rings off → '+on+' on)');
    if(type==='parasol'){
      const hs=await pg.evaluate(()=>{const G=__game,e=G.enemies.find(e=>e.type==='parasol');const hit=()=>{e.state='spin';e.t=0;e.y=G.GROUND-36;G.P.x=e.x-70;G.P.face=1;G.P.state='idle';G.P.st=100;G.P.inv=99;
          G.press('attack');G.release('attack');let mx=0,st='';for(let i=0;i<20;i++){G.step(1/60);mx=Math.max(mx,G.hitstop);}return mx;};
        const off=hit();for(let i=0;i<60;i++)G.step(1/60);G.SET.stop=2;const std=hit();return{off,std};});
      t.ok(hs.off===0&&hs.std>0,'傘擋: no hitstop with 頓格 關, some with 標準 '+JSON.stringify(hs));}
  }
  t.section('預兆高對比 rings stay above the 霧鎖 fog (QA7 L3)');
  {const pg=await t.page(H.DESKTOP,{tag:'fog',init:SPY});
    await t.boot(pg,{'gunpo-hc':'1'},{halt:true});
    const tr=await pg.evaluate(()=>{const g=__game;g.trialDate='2026-12-09';g.startTrial();for(let i=0;i<60*4;i++)g.step(1/60);const P=g.P;g.boss.x=P.x+700;g.boss.state='idle';P.inv=99;
      for(const dx of [180,330,480])g.proj.push({kind:'pillar',x:P.x+dx,t:.3,warn:.85,dmg:0,hit:true,life:1});return{fog:g.run.trial.fog,mods:g.run.trial.mods.join()};});
    t.ok(!!tr.fog,'2026-12-09 is a 霧鎖 trial for a fresh player ('+tr.mods+')');
    const d=await draw(pg);await t.shot(pg,'hc_fog');
    const fogAt=d.indexOf('fog'),lastHc=d.lastIndexOf('hc');
    t.ok(fogAt>=0&&lastHc>fogAt&&d.slice(fogAt).filter(k=>k==='hc').length>=3,'the three pillar rings are drawn again after the fog '+JSON.stringify(d));}
});
