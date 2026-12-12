// 畫面 (task 12e), presentation only:
//   * the staff smear (__game.smearSpy logs every ribbon drawn) shows for every swing type (light 1-3, the spin, 重擊, 空中, 識破反擊,
//     the 收招 撩雲 / 震岳) only while the swing is on, never in idle / run / jump frames, is gone once the swing ends, and is the
//     cheaper ribbon on 畫面效果 低;
//   * the foreground layer (__game.fg) draws on 高 in every chapter, never on 低, never above the ground band, never over the
//     player, an enemy, the bottom HUD band (boss / 頭目 bar) or (touch) the pad clusters; a 頭目's death still dissolves and ends its fight;
//   * 熔山魔君: its hurtbox is exactly the old one in every move (enemyBox formula), and drawing never changes the boss state;
//   * the four bosses' collapse draws through the dying state without touching the hurtbox, and nothing draws with a
//     non-finite number (every Canvas 2D call with a NaN / Infinity argument is logged by a wrapper in an init script).
// Halted pages stepped with __game.step. Screenshots land in out/visuals/.
'use strict';
const H=require('./harness');
const HINTS=JSON.stringify(['air','spell','clone','focus','shrine','dodge','heal','counter','heavy','pango','shield','pine','archer','bat','imp','brute','bell','ash','parasol','beetle','crane','thrust','pole','spirit']);
const BASE={'gunpo-ach':JSON.stringify({u:['journey'],c:0,s:0}),'gunpo-tutorial':'done','gunpo-hints':HINTS};
// log every Canvas 2D call made with a non-finite number (the canvas silently drops those, so a NaN in a pose would just vanish)
const NAN_SPY=()=>{window.__nan=[];const P=CanvasRenderingContext2D.prototype;
  for(const m of ['moveTo','lineTo','quadraticCurveTo','bezierCurveTo','arc','arcTo','ellipse','rect','fillRect','strokeRect','clearRect','translate','rotate','scale','transform','setTransform','drawImage','createLinearGradient','createRadialGradient','fillText','strokeText']){
    const f=P[m];if(!f)continue;P[m]=function(...a){for(const v of a)if(typeof v==='number'&&!Number.isFinite(v)){if(window.__nan.length<20)window.__nan.push(m+'('+a.map(x=>typeof x==='number'?+x.toFixed?.(2):typeof x).join(',')+')');break;}return f.apply(this,a);};}
  const ga=Object.getOwnPropertyDescriptor(P,'globalAlpha'),lw=Object.getOwnPropertyDescriptor(P,'lineWidth');
  for(const [k,d] of [['globalAlpha',ga],['lineWidth',lw]])if(d&&d.set)Object.defineProperty(P,k,{get:d.get,set(v){if(!Number.isFinite(v)&&window.__nan.length<20)window.__nan.push(k+'='+v);d.set.call(this,v);},configurable:true});};
H.test(async t=>{
  const E=(pg,f,a)=>pg.evaluate(f,a);
  const nan=async(pg,what)=>{const n=await E(pg,()=>{const r=window.__nan.slice();window.__nan.length=0;return r;});t.ok(n.length===0,what+': no drawing call with a NaN / Infinity'+(n.length?' '+JSON.stringify(n):''));};
  const enter=(pg,c)=>E(pg,c=>{const g=__game,tap=k=>{g.press(k);g.release(k);};
    for(let i=0;i<8&&g.titleSub!=='rush';i++){if(g.titleSub!=='main')tap('dodge');tap('down');tap('start');}
    if(g.rushRec.ng)tap('heavy');
    for(let i=0;i<6&&g.rushSel!==c-1;i++)tap('right');for(let i=0;i<4&&g.diffSel!==1;i++)tap('down');tap('start');
    for(let i=0;i<60*6;i++){g.P.inv=9;g.step(1/60);}return g.mode==='play'&&!!g.boss;},c);
  const story=pg=>E(pg,()=>{const g=__game,tap=k=>{g.press(k);g.release(k);};tap('start');for(let k=0;k<4000&&g.mode!=='play';k++){g.step(1/60);if(k%10===0)tap('start');}return g.mode;});

  // ---------- 1. the staff smear ----------
  for(const fx of [1,0]){const lo=!fx;
    t.section('staff smear, 畫面效果 '+(fx?'高':'低'));
    const pg=await t.page(H.DESKTOP,{tag:'smear'+fx,init:NAN_SPY});await t.boot(pg,Object.assign({},BASE,{'gunpo-fx':fx?'1':'0'}),{halt:true});
    await E(pg,()=>{__game.startDojo();for(let i=0;i<60*4;i++)__game.step(1/60);});
    // every frame: [state, combo, fin, ribbons drawn, ribbons drawn on the cheap path]
    await E(pg,()=>{const g=__game;window.F=[];window.rec=n=>{for(let i=0;i<n;i++){g.step(1/60);g.smearSpy=[];g.render();const s=g.smearSpy;
      F.push([g.P.state,g.P.combo,g.P.fin,s.length,s.filter(x=>/:lo$/.test(x)).length]);}g.smearSpy=null;};
      window.tap=k=>{g.press(k);g.release(k);};
      window.reset=()=>{const d=g.enemies.find(e=>e.type==='dummy'),P=g.P;P.x=d.x-110;P.face=1;P.vx=0;P.st=P.maxSt;P.exhaust=false;P.state='idle';P.t=0;P.focus=0;P.counterT=0;
        for(const k of ['attack','heavy','dodge','down','left','right','jump'])g.release(k);for(let i=0;i<20;i++)g.step(1/60);};
      window.untilS=(src,max)=>{const f=new Function('g','return '+src);for(let i=0;i<max;i++){if(f(g))return i;rec(1);}return -1;};});
    const r=await E(pg,()=>{const g=__game,P=g.P,seg={};const mark=(k,fn)=>{const a=F.length;fn();seg[k]=[a,F.length];};
      reset();mark('light',()=>{tap('attack');for(let j=1;j<4;j++){rec(10);tap('attack');untilS('g.P.state==="attack"&&g.P.combo==='+j,40);}untilS('g.P.state==="idle"',120);rec(30);});
      reset();mark('heavy',()=>{g.press('heavy');rec(40);g.release('heavy');untilS('g.P.state==="heavy"',30);untilS('g.P.state==="idle"',120);rec(30);});
      reset();mark('air',()=>{tap('jump');rec(10);tap('attack');untilS('g.P.ground&&g.P.state==="idle"',150);rec(30);});
      reset();mark('counter',()=>{P.counterT=.3;P.lastAtkX=P.x+60;tap('attack');untilS('g.P.state==="counter"',10);untilS('g.P.state==="idle"',120);rec(30);});
      for(const n of [1,2]){reset();mark('fin'+(n-1),()=>{tap('attack');for(let j=1;j<n;j++){rec(10);tap('attack');untilS('g.P.combo==='+j,40);}rec(3);tap('heavy');untilS('g.P.state==="idle"',150);rec(30);});}
      const out={};for(const k in seg){const fr=F.slice(seg[k][0],seg[k][1]);
        out[k]={states:[...new Set(fr.map(f=>f[0]))],drawn:fr.filter(f=>f[3]>0).length,drawnStates:[...new Set(fr.filter(f=>f[3]>0).map(f=>f[0]+(f[0]==='attack'?f[1]:f[0]==='finish'?f[2]:'')))],
          lo:fr.reduce((a,f)=>a+f[4],0),all:fr.reduce((a,f)=>a+f[3],0),idleDrawn:fr.filter(f=>f[3]>0&&['idle','run','jump','fall'].includes(f[0])).length,
          tail:fr.slice(-30).reduce((a,f)=>a+f[3],0),lastDrawn:fr.reduce((a,f,i)=>f[3]>0?i:a,-1),firstIdle:fr.findIndex((f,i)=>i>0&&f[0]==='idle'&&fr[i-1][0]!=='idle')};}
      return out;});
    const ok=(k,want)=>{const x=r[k];t.ok(want.every(w=>x.drawnStates.includes(w)),k+': the smear draws for '+want.join(' / ')+' (drawn in '+x.drawn+' frames: '+x.drawnStates.join(',')+')');};
    ok('light',['attack0','attack1','attack2','attack3']);ok('heavy',['heavy']);ok('air',['air']);ok('counter',['counter']);ok('fin0',['finish0']);ok('fin1',['finish1']);
    const ALLOWED=/^(attack\d|heavy|air|counter|finish\d|vault)$/;
    for(const k in r){const x=r[k];
      t.ok(x.drawnStates.every(s=>ALLOWED.test(s))&&x.idleDrawn===0,k+': no smear outside the swing (idle / run / jump frames with a smear: '+x.idleDrawn+'; states '+x.drawnStates.join(',')+')');
      t.ok(x.tail===0,k+': gone once the swing is over (ribbons in the last 30 idle frames: '+x.tail+')');
      t.ok(lo?x.lo===x.all:x.lo===0,k+': '+(lo?'畫面效果 低 draws only the cheap ribbon':'畫面效果 高 draws the full ribbon')+' ('+x.lo+' of '+x.all+')');}
    // a mid-arc frame for the eye
    await E(pg,()=>{reset();tap('attack');rec(1);for(let j=1;j<3;j++){rec(9);tap('attack');untilS('g.P.combo==='+j,40);}untilS('g.P.t>.1',20);});await t.shot(pg,'smear-light3-'+(fx?'hi':'lo'));
    await nan(pg,'smear ('+(fx?'高':'低')+')');
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}

  // ---------- 2. the foreground layer ----------
  const fgRun=async(dev,fx,c)=>{const pg=await t.page(dev==='touch'?H.TOUCH:H.DESKTOP,{tag:'fg'+dev+fx+c,init:NAN_SPY});
    await t.boot(pg,Object.assign({},BASE,{'gunpo-fx':fx?'1':'0','gunpo-save':JSON.stringify({diff:1,ch:c,ng:0,up:{},ess:0,elapsed:600,stats:{},cp:'start'})}),{halt:true});
    const mode=await story(pg);
    const r=await E(pg,()=>{const g=__game,P=g.P;let frames=0,drawn=0,maxN=0,bad=[];const cv=document.getElementById('c').getBoundingClientRect(),s=cv.width/960;
      let pads=[],padsSeen=0;const padRects=()=>g.touchUI?[...document.querySelectorAll('#pad .grp.l, #pad .grp.r')].map(el=>{const b=el.getBoundingClientRect();return{x:(b.left-cv.left)/s,y:(b.top-cv.top)/s,w:b.width/s,h:b.height/s,n:'pad'};}).filter(b=>b.w>0):[];
      const ov=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
      // walk right through the first stretch of the chapter (enemies on, the player invulnerable), drawing every 4th frame
      for(let i=0;i<60*14;i++){P.inv=99;P.hp=P.maxHp;g.press('right');g.step(1/60);if(i%4)continue;g.render();frames++;pads=padRects();padsSeen=Math.max(padsSeen,pads.length);
        const F=g.fg;if(F.rects.length)drawn++;maxN=Math.max(maxN,F.rects.length);
        const pb=(()=>{const a=g.toScreen(P.x-24,P.y-100),b=g.toScreen(P.x+24,P.y+4);return{x:a[0],y:a[1],w:b[0]-a[0],h:b[1]-a[1],n:'player'};})();
        const eb=g.enemies.filter(e=>!e.dead).map(e=>{const b=g.enemyBox(e),q=g.toScreen(b.x,b.y),q2=g.toScreen(b.x+b.w,b.y+b.h);return{x:q[0],y:q[1],w:q2[0]-q[0],h:q2[1]-q[1],n:e.type};});
        for(const R of F.rects){if(R.y<F.top-6)bad.push('above the ground band y='+R.y.toFixed(1));
          for(const z of [pb,...eb,...pads])if(ov(R,z))bad.push('over '+z.n+' '+JSON.stringify([R.x|0,R.y|0,R.w|0,z.x|0,z.y|0,z.w|0,z.h|0]));}
        if(bad.length>6)break;}
      g.release('right');
      return{frames,drawn,maxN,bad:bad.slice(0,6),pads:padsSeen,touch:!!g.touchUI,ex:g.fg.ex.length};});
    return {pg,r,mode};};
  for(const c of [1,2,3,4]){t.section('foreground, chapter '+c);
    for(const [dev,fx] of [['desk',1],['desk',0],['touch',1]]){const {pg,r,mode}=await fgRun(dev,fx,c);
      t.ok(mode==='play','ch'+c+' '+dev+': in play');
      if(fx)t.ok(r.drawn>0,'ch'+c+' '+dev+' 高: the foreground draws ('+r.drawn+' of '+r.frames+' frames, up to '+r.maxN+' pieces)');
      else t.ok(r.drawn===0,'ch'+c+' '+dev+' 低: no foreground at all ('+r.drawn+' frames)');
      t.ok(r.bad.length===0,'ch'+c+' '+dev+': no piece above the ground band or over the player / an enemy'+(dev==='touch'?' / the pad clusters ('+r.pads+' clusters)':'')+(r.bad.length?' '+JSON.stringify(r.bad):''));
      if(dev==='touch')t.ok(r.touch&&r.pads===2,'touch: both pad clusters are on screen and checked');
      if(fx&&c<4)await t.shot(pg,'fg-ch'+c+'-'+dev);
      await nan(pg,'foreground ch'+c+' '+dev);
      await pg.context().close();t.contexts=t.contexts.filter(x=>x!==pg.context());}}
  // a boss fight: the bottom band (boss bar) stays clear
  for(const dev of ['desk','touch']){const pg=await t.page(dev==='touch'?H.TOUCH:H.DESKTOP,{tag:'fgboss'+dev,init:NAN_SPY});await t.boot(pg,Object.assign({},BASE,{'gunpo-fx':'1'}),{halt:true});
    t.ok(await enter(pg,1),dev+': in the 挑戰 fight');
    const r=await E(pg,()=>{const g=__game;let bad=0,n=0;for(let i=0;i<240;i++){g.P.inv=99;g.press(i%120<60?'right':'left');g.step(1/60);g.release('right');g.release('left');if(i%4)continue;g.render();
      for(const R of g.fg.rects){n++;if(R.x<810&&R.x+R.w>150)bad++;}}return{bad,n};});
    t.ok(r.bad===0,dev+' boss fight: no foreground piece over the boss bar band ('+r.n+' pieces drawn, '+r.bad+' over it)');
    await nan(pg,'foreground boss '+dev);await pg.context().close();t.contexts=t.contexts.filter(x=>x!==pg.context());}

  // the 頭目 fights (task 12d): the 頭目 bar band stays clear while the fight is on, and its death (the shared dissolve) still plays out
  for(const c of [1,2,3]){for(const dev of ['desk','touch']){const pg=await t.page(dev==='touch'?H.TOUCH:H.DESKTOP,{tag:'fgsub'+c+dev,init:NAN_SPY});
    await t.boot(pg,Object.assign({},BASE,{'gunpo-fx':'1','gunpo-save':JSON.stringify({diff:1,ch:c,ng:0,up:{hp:3,atk:3},ess:0,elapsed:500,stats:{},cp:'start'})}),{halt:true});
    await story(pg);
    const r=await E(pg,()=>{const g=__game,P=g.P,W=g.SUB_AT;if(!W||!g.sub||!g.sub.e)return{none:true};
      for(let i=0;i<900&&Math.abs(P.x-(W.trig+12))>4;i++){P.x+=Math.sign(W.trig+12-P.x)*Math.min(6,Math.abs(W.trig+12-P.x));P.inv=99;g.step(1/60);}
      let n=0,bad=0,on=0;const ov=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
      for(let i=0;i<60*6;i++){P.inv=99;P.hp=P.maxHp;g.press(i%160<80?'left':'right');g.step(1/60);g.release('left');g.release('right');if(i%3)continue;g.render();
        const e=g.sub.e;if(!g.sub.on||!e||e.dead||e.state==='lair')continue;on++;
        const eb=(()=>{const b=g.enemyBox(e),q=g.toScreen(b.x,b.y),q2=g.toScreen(b.x+b.w,b.y+b.h);return{x:q[0],y:q[1],w:q2[0]-q[0],h:q2[1]-q[1]};})();
        for(const R of g.fg.rects){n++;if((R.x<810&&R.x+R.w>150)||ov(R,eb))bad++;}}
      const e=g.sub.e;e.state='idle';e.cd=99;e.hp=1;g.damageEnemy(e,{dmg:20,heavy:true,lv:1});const dying=e.state;let fr=0;
      for(let i=0;i<60*4&&!e.dead;i++){P.inv=99;g.step(1/60);g.render();fr++;}
      for(let i=0;i<30;i++){g.step(1/60);g.render();}
      return{on,n,bad,dying,dead:!!e.dead,fr,open:!g.sub.on};});
    if(r.none){t.ok(false,'ch'+c+': no 頭目 on the stage');}
    else{t.ok(r.on>20&&r.bad===0,'頭目 ch'+c+' '+dev+': no foreground piece over the 頭目 bar band or the 頭目 ('+r.n+' pieces in '+r.on+' fight frames, '+r.bad+' over)');
      t.ok(r.dying==='dying'&&r.dead&&r.open&&r.fr>10,'頭目 ch'+c+' '+dev+': its death still sinks into ink and ends the fight ('+JSON.stringify({dying:r.dying,dead:r.dead,frames:r.fr,open:r.open})+')');}
    await nan(pg,'頭目 ch'+c+' '+dev);await pg.context().close();t.contexts=t.contexts.filter(x=>x!==pg.context());}}

  // ---------- 3. 熔山魔君: the hurtbox, every move ----------
  t.section('熔山魔君 hurtbox');
  {const pg=await t.page(H.DESKTOP,{tag:'golem',init:NAN_SPY});await t.boot(pg,Object.assign({},BASE,{'gunpo-fx':'1'}),{halt:true});
    t.ok(await enter(pg,3),'in the 熔山魔君 fight');
    const MV=[[null,1],['slam',1],['sweep',1],['geyser',1],['pound',1],['magma',1],['meteor',2],['roll',2],['core',2],['stagger',1],['roar',2],['recover',1]];
    for(const [mv,ph] of MV){
      const r=await E(pg,([mv,ph])=>{const g=__game,P=g.P,B=g.boss,mid=(g.arena.l+g.arena.r)/2;
        P.x=mid+170;P.y=g.GROUND;P.state='idle';P.t=0;P.maxHp=P.hp=999;g.proj.length=0;B.phase=ph;B.spd=ph===2?1.28:1;
        B.x=mid-60;B.y=g.GROUND;B.state='idle';B.t=0;B.cd=99;B.vx=0;B.frozen=0;B.rolling=false;for(let i=0;i<20;i++){B.cd=99;B.state='idle';g.step(1/60);}
        if(mv==='stagger'||mv==='roar'||mv==='recover'){B.state=mv;B.t=0;B.stD=-1;}else if(mv)g.bossMove(mv,{x:mid-60,phase:ph});
        const snap=()=>JSON.stringify([B.x,B.y,B.t,B.state,B.hp,B.rolling,B.vx,B.vy,B.face,g.enemyBox(B),g.enemyHit(B)]);
        let n=0,bad=[],rolled=0,mut=0,states=new Set();
        for(let i=0;i<60*4;i++){P.inv=99;P.hp=999;g.step(1/60);n++;states.add(B.state);
          const b=g.enemyBox(B),want=B.rolling?{x:B.x-62,y:B.y-124,w:124,h:124}:{x:B.x-55,y:B.y-205,w:110,h:205};if(B.rolling)rolled++;
          if(JSON.stringify(b)!==JSON.stringify(want)&&bad.length<3)bad.push(JSON.stringify([B.state,b,want]));
          if(i%3===0){const a=snap();g.render();if(snap()!==a)mut++;}
          if(B.state==='idle'&&mv&&i>10)break;}
        return{n,bad,rolled,mut,states:[...states]};},[mv,ph]);
      t.ok(r.bad.length===0&&r.mut===0,(mv||'idle')+': hurtbox is the old one in every frame, drawing changes nothing ('+r.n+' frames, states '+r.states.join(',')+(r.rolled?', rolling '+r.rolled:'')+(r.bad.length?'; '+r.bad.join(' '):'')+(r.mut?'; render changed the boss '+r.mut+'×':'')+')');}
    await nan(pg,'熔山魔君 moves');
    await pg.context().close();t.contexts=t.contexts.filter(x=>x!==pg.context());}

  // ---------- 4. the bosses' collapse ----------
  for(const fx of [1,0]){t.section('boss collapse, 畫面效果 '+(fx?'高':'低'));
    for(const c of [1,2,3,4]){const pg=await t.page(H.DESKTOP,{tag:'col'+c+fx,init:NAN_SPY});await t.boot(pg,Object.assign({},BASE,{'gunpo-fx':fx?'1':'0'}),{halt:true});
      t.ok(await enter(pg,c),'boss '+c+': in the fight');
      const r=await E(pg,()=>{const g=__game,P=g.P,B=g.boss,mid=(g.arena.l+g.arena.r)/2;P.x=mid-120;P.face=1;B.x=mid+40;B.y=g.GROUND;B.state='idle';B.cd=99;
        for(let i=0;i<20;i++){B.cd=99;B.state='idle';B.x=mid+40;B.y=g.GROUND;P.inv=99;g.step(1/60);}
        B.hp=1;g.damageEnemy(B,{dmg:30,st:0,knock:100,heavy:true,lv:0},1);const st=B.state,box0=JSON.stringify(g.enemyBox(B));let n=0,moved=0,mut=0;
        for(let i=0;i<60*4&&!B.dead&&B.state==='dying';i++){P.inv=99;g.step(1/60);const a=JSON.stringify([B.t,B.x,B.y,g.enemyBox(B)]);g.render();if(JSON.stringify([B.t,B.x,B.y,g.enemyBox(B)])!==a)mut++;n++;}
        return{st,n,mut,dead:!!B.dead||B.state!=='dying'};});
      t.ok(r.st==='dying'&&r.n>30&&r.mut===0,'boss '+c+': collapses and dissolves through the dying state ('+r.n+' frames), drawing never moves it or its hurtbox');
      await nan(pg,'boss '+c+' collapse');
      await pg.context().close();t.contexts=t.contexts.filter(x=>x!==pg.context());}}
},{timeout:900000});
