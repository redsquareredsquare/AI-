// Headless balance/soak test.
// Usage: node game/tools/bot.js <runs> <difficulties e.g. 0,1,2> <reaction jitter multiplier> [rush=1,2,3[,4,g]] [rushng=1] [arena=1] [waves=30] [trial=YYYY-MM-DD] [story=1] [miss=0.15] [ng=1] [shop=0,8,2,…] [states=1] [generic=…] [secrets=1]
// Requires playwright. Plays full runs with a scripted player and prints win rate, deaths and what hurt the bot.
// rush=… plays the listed Boss 挑戰 fights (picked through the title menu, like a player would) instead of the story;
// add story=1 to run both. Boss numbers that the rush menu does not offer are reported and skipped. rushng=1 flips the menu's
// 一周目 / 二周目 switch first, so the fights are the bosses' 二周目 forms (心猿 has none and stays as it is). Each rush line also
// counts the result screen's 評等 (上上 / 上 / 中 / 下) over the wins.
// arena=1 plays 百妖擂台 (entered through the title menu) instead of the story, one run per sample until the bot falls or clears
// waves=N waves (default 30; a capped run is ended through the pause menu's 結束本場, which also settles its record). It picks 加持
// by BLESS_PRI and prints the waves reached per difficulty; add story=1 to run the story as well.
// trial=YYYY-MM-DD[,YYYY-MM-DD…] plays 今日試煉 as it falls on those dates (the date is forced through __game.trialDate, then the
// entry is picked in the Boss 挑戰 menu like a player would); always 修行, so the difficulty list is ignored. Add story=1 to run both.
//
// The scripted player only presses/releases inputs; it reads game state to decide. Each frame it:
//  1. lists every threat it can foresee (enemy wind-ups and active hitboxes, projectiles, delayed ground bursts),
//     as boxes in space and time;
//  2. simulates a few candidate inputs (keep going, step left/right/stand, jump, dodge left/right, spirit)
//     over the next ~0.8 s and keeps the cheapest one that takes no damage, delaying dodges until the hit is
//     close so they land as 識破 (perfect dodge) and can be countered;
//  3. otherwise plays offence: attacks only when the stamina left still pays for a dodge and the nearby enemies
//     cannot hit before the swing can be cancelled, charges heavies in long openings, backs off to regenerate,
//     heals when nothing can reach it, and uses 定身術 / 分身術 / 精魄 when they pay off.
// Unknown enemy types (e.g. a future boss) fall back to generic rules from their state names and from the
// timings of the hits they land on the bot.
// ng=N: plays the journey N times first (upgrades carry over through the save), then measures the (N+1)周目 run: elites and the
// bosses' 二周目 moves are known (threat models below), and still fall back to the generic rules if renamed.
// secrets=1: on story runs the bot also opens each chapter's 秘境 the way a player does (震岳 on the 墨痕石壁, standing still behind
// the 冰簾 and pressing 互動, two jumps up the burnt branch to the cliff cave), clears the room, takes its 法寶, walks out and
// wears the 法寶 at the next 土地祠 (秘境 ones only, 舊蒲團 / 福德印 before 刻字刀 since it never throws 收招; the six road relics stay off). Each sample starts with none found.
// miss=p: each enemy attack (per wind-up / swing / combo step) and each projectile is overlooked with probability p,
// like a human misreading a tell. The jitter multiplier alone only delays reactions (dodge timing stays inside the
// 識破 window), so the bot hardly dies below jitter ~6; miss= adds the attrition that real players suffer.
let chromium;try{({chromium}=require('playwright'));}catch(e){console.error('The bot needs Playwright: npm i -g playwright && npx playwright install chromium, then export NODE_PATH=$(npm root -g) so Node finds the global install');process.exit(2);}
const path=require('path');
const argv=process.argv.slice(2);
const pos=argv.filter(a=>!a.includes('=')),kv=Object.fromEntries(argv.filter(a=>a.includes('=')).map(a=>a.split('=')));
const N=parseInt(pos[0]||'10',10),DIFFS=(pos[1]||'0,1,2').split(',').map(Number),SKILL=parseFloat(pos[2]||'1');
const RUSH=kv.rush?kv.rush.split(',').map(s=>s.trim()).filter(Boolean):null;
const ARENA=kv.arena==='1',WAVES=Math.max(1,parseInt(kv.waves||'30',10)||30); // arena=1: 百妖擂台, waves=N caps a run
const TRIAL=kv.trial?kv.trial.split(',').map(s=>s.trim()).filter(s=>/^\d{4}-\d\d-\d\d$/.test(s)):null; // trial=YYYY-MM-DD: 今日試煉 on that date
const STORY=RUSH||ARENA||TRIAL?kv.story==='1':kv.story!=='0';
const GENERIC=kv.generic?kv.generic.split(','):[]; // e.g. generic=boss,wave: play that enemy / projectile kind with the unknown-type fallback (tests it)
const MISS=Math.max(0,Math.min(1,parseFloat(kv.miss||'0')||0));
const NG=Math.max(0,parseInt(kv.ng||'0',10)||0); // ng=1: measure 二周目 story runs (after playing the journey once with the same bot)
const RUSHNG=kv.rushng==='1'; // rushng=1: Boss 挑戰 in the bosses' 二周目 forms
const SECR=kv.secrets==='1'; // secrets=1: story runs also walk into each chapter's 秘境, clear it and wear what it gives (default: road only, no 法寶)
// shrine shopping order (UPG indices): 氣血 first like most players, then 裂地, 棍力, 識破, 筋骨, 葫蘆, 定身, 聚勢, 分身; shop=8,0,2,… overrides
const PRI=kv.shop?kv.shop.split(',').map(Number):[0,8,2,7,1,4,5,3,6];
// 百妖擂台 加持 the bot takes first when offered (survival, then damage, then the rest)
const BLESS_PRI=['stone','harvest','iron','riposte','gourd','nectar','sinew','drink','breach','surge','soul','mirror','ember','still'];
const URL='file://'+path.resolve(__dirname,'..','index.html');

// ---------------------------------------------------------------- in-page player brain
function installBot(opts){
 const g=__game,GR=g.GROUND,WORLD=3700,GEN=new Set((opts&&opts.generic)||[]),MISS=(opts&&opts.miss)||0;
 const ATK_HS=[.09,.10,.13,.14],ATK_HE=[.19,.21,.25,.40],ATK_DUR=[.34,.36,.42,.66],ATK_ST=[8,8,10,14];
 const HALF={boss:38,crane:42,shield:26,archer:22,brute:34,bat:24,imp:20,golem:55,wolf:38,pine:28,parasol:26,beetle:40,axeman:32,toad:76,hanba:27};
 const REACH={boss:270,crane:360,golem:300,brute:240,shield:220,wolf:240,imp:140,bat:220,archer:0,pine:200,parasol:420,beetle:300,axeman:300,toad:360,hanba:330};
 const KNOWN={wolf:1,shield:1,archer:1,bat:1,brute:1,imp:1,boss:1,crane:1,golem:1,pine:1,parasol:1,beetle:1,axeman:1,toad:1,hanba:1};
 const BOSSY={boss:1,crane:1,golem:1,axeman:1,toad:1,hanba:1}; // the 頭目 (12d) fight like small bosses
 const SUBM=g.SUBM||{}; // 頭目 move data (index.html SUBM): wind-ups w, active on, boxes [front from, to, height from, to], speeds
 const RX_REC=/recover|stagger|hurt|landed|broken|stun|tired|dizzy|roar|intro|rest|down|frozen/i;
 const RX_WIND=/wind|raise|charge|aim|prep|tell|ready|crouch|sigil|cast|gather|draw|focus|rise/i;
 const RX_ATK=/attack|slash|combo|thrust|lunge|slam|plunge|dash|swing|strike|counter|spin|cleave|stab|bite|leap|dive|smash|heavy|echo|burst/i;
 const sgn=v=>v>0?1:v<0?-1:0,clamp=(v,a,b)=>v<a?a:v>b?b:v;
 const ov=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
 const ag=()=>1/([1.4,1,.88][g.run?g.run.diff:1]||1); // mirrors DIFF[].cd in index.html
 const M12=g.MOVES12||null; // 12c boss moves: WOLF (沉月斬 / 焚月連牙), CRANE_RINGS (霜環三疊), POUND (三連崩拳), CORE (熔心爆), SH_THR (戳棍・旋棍), SH_POLE (立棍・墜)
 const ECHO_D=.4; // mirrors ECHO_D in index.html (心猿's 心魔餘影 replays its attacks this much later in phase 2)
 const BOSS_PACE={boss:.85,crane:1.1,golem:1.35}; // mirrors the per-boss idle cooldown factors in update{Boss,Crane,Golem}
 const ngPace=()=>{const r=g.run;if(!r||r.dojo)return 1;const n=r.rush?(r.rushNg?1:0):(r.ng|0);return 1+.22*n;}; // mirrors ngPace() / ngLv() (二周目 bosses act sooner, also a Boss 挑戰 二周目 form)
 const isBossy=e=>!!BOSSY[e.type]||(!!g.boss&&e===g.boss);
 const halfW=e=>e.type==='golem'&&e.rolling?62:(HALF[e.type]||30);
 const reachOf=e=>REACH[e.type]!==undefined?REACH[e.type]:230;
 const alive=e=>e&&!e.dead&&e.state!=='dying'&&e.state!=='dead'&&!e.held&&e.state!=='lair'; // held: waiting outside a 頭目 arena; lair: a 頭目 not yet woken
 // f===0: the enemy can still turn before the hit lands, so the box covers both sides
 const front=(e,f,near,far)=>f>0?[e.x+near,far-near]:f<0?[e.x-far,far-near]:[e.x-far,2*far];
 const owned=()=>{const r=g.run;if(!r)return[];if(r.rush||r.ng||r.ring)return[1,2,3];const o=[];for(let i=1;i<Math.min(4,r.ch);i++)o.push(i);return o;};
 const curSpirit=()=>{const o=owned();if(!o.length)return 0;return o.includes(g.run.spirit)?g.run.spirit:o[o.length-1];};
 const perfWin=()=>.22+([0,0,-.03][g.run?g.run.diff:1]||0)+.04*((g.run&&g.run.up&&g.run.up.parry)||0);
 const busy=P=>{const t=P.t;
  switch(P.state){
   case 'idle':case 'run':case 'jump':return{d:0,m:0};
   case 'attack':{const c=P.combo|0;return{d:Math.max(0,ATK_HE[c]-t),m:Math.max(0,ATK_DUR[c]-t)};}
   case 'charge':return{d:0,m:.7};
   case 'heavy':{const r=Math.max(0,.62-t);return{d:r,m:r};}
   case 'counter':{const r=Math.max(0,.46-t);return{d:r,m:r};}
   case 'air':{const r=Math.max(0,.34-t);return{d:r,m:r};}
   case 'plunge':return{d:.45,m:.45};
   case 'plungeLand':{const r=Math.max(0,.42-t);return{d:r,m:r};}
   case 'hurt':{const r=Math.max(0,.34-t);return{d:r,m:r};}
   case 'heal':{const r=Math.max(0,.85-t);return{d:r,m:r};}
   case 'dodge':{const r=Math.max(0,.36-t);return{d:r,m:r};}
   case 'dsweep':return{d:Math.max(0,.22-t),m:Math.max(0,.44-t)}; // 迴身掃 (light just after a dodge): mirrors DSW in index.html
   case 'finish':{const F=[[.3,.5],[.4,.66],[.31,.58]][P.fin|0]||[.4,.66];return{d:Math.max(0,F[0]-t),m:Math.max(0,F[1]-t)};} // 收招 (the bot never presses heavy mid-combo): mirrors FIN
   case 'spirit':{const k=P.spiritKind,e=k===1?.62:k===2?.5:.85;const r=Math.max(0,e-t);return{d:r,m:r};}
   default:return{d:9,m:9};
  }};

 // ---- threats: boxes {bx,by,w,h} active for t0..t1 seconds from now, moving at vx,vy from t0
 // (NaN-safe: unknown enemies may lack fields)
 function T(list,src,bx,by,w,h,t0,t1,o){if(!(t1>=0&&t1>=t0)||!isFinite(bx+by+w+h))return;const th={src,bx,by,w,h,t0:Math.max(0,t0),t1,vx:0,vy:0,melee:false,once:false};if(o)Object.assign(th,o);list.push(th);}
 // 松鬼's 根鞭 (proj 'roots'): a band running out along the lane at 820 px/s, each stretch up 0.22 s; k=1 is the 精 return band
 // (far end back to the trunk). t0 = seconds from now until that band starts. Mirrors rootsBand() in index.html.
 function rootsT(list,src,x0,dir,R,t0,k){const S=820,U=.22,n=6,sl=R/n;
  for(let i=0;i<n;i++){const a=i*sl,c=(i+1)*sl,ts=t0+(k?(R-c)/S:a/S),te=t0+(k?(R-a)/S:c/S)+U;if(te<0)continue;
   const xa=x0+dir*a,xb=x0+dir*c;T(list,src,Math.min(xa,xb)-2,GR-46,sl+4,46,ts,te,{once:true});}}
 function enemyThreats(b,e,list){
  const P=g.P,s=e.spd||1,t=e.t,tw=sgn(P.x-e.x)||e.face||1,src=e.type+':'+e.state,M={melee:true,once:true};
  switch(GEN.has(e.type)?'?':e.type){
   case 'wolf':
    if(e.state==='wind'){const W=e.w2?.34:.48,[x,w]=front(e,0,-10,174);if(!e.elite||e.w2)T(list,src,x,e.y-55,w,50,W-t,W+.32-t,M);} // 二周目 精狼: the first wind-up ends in a harmless feint
    else if(e.state==='lunge'&&t<.32){const [x,w]=front(e,e.face,-10,70+104*(1-t/.32));T(list,src,x,e.y-55,w,50,0,.32-t,M);}
    break;
   case 'shield':
    if(e.state==='wind'){const [x,w]=front(e,e.face,-5,200);T(list,src,x,e.y-104,w,44,.6-t,.76-t,M);}
    else if(e.state==='thrust'&&t<.16){const [x,w]=front(e,e.face,-5,200);T(list,src,x,e.y-104,w,44,0,.16-t,M);}
    else if(e.state==='bashWind'){const [x,w]=front(e,e.face,-5,150);T(list,src,x,e.y-112,w,108,.36-t,.5-t,M);} // 精盾 counter-bash
    else if(e.state==='bash'&&t<.14){const [x,w]=front(e,e.face,-5,150);T(list,src,x,e.y-112,w,108,0,.14-t,M);}
    break;
   case 'brute':
    if(e.state==='raise'){const [x,w]=front(e,e.face,-20,200);T(list,src,x,e.y-110,w,110,.9-t,1.05-t,M);
     T(list,'brute>wave',e.x+e.face*150-18,GR-42,36,42,.9-t,1.7-t,{vx:e.face*380});}
    else if(e.state==='slam'&&t<.15){const [x,w]=front(e,e.face,-20,200);T(list,src,x,e.y-110,w,110,0,.15-t,M);}
    break;
   case 'bat':
    if(e.state==='swoopWind'){const tx=P.x+(P.x-e.x)*.9;T(list,src,Math.min(e.x,tx)-20,GR-100,Math.abs(tx-e.x)+40,80,.6-t,1.05-t,M);}
    else if(e.state==='swoop'&&e.tx!==undefined){T(list,src,Math.min(e.x,e.tx)-20,GR-100,Math.abs(e.tx-e.x)+40,80,Math.max(0,.15-t),.6-t,M);}
    break;
   case 'imp':
    if(e.state==='wind')T(list,'imp>burst',e.x-105,GR-80,210,80,.6-t,.72-t,{once:true});
    break;
   case 'archer':
    if(e.state==='aim'){if(e.elite)for(const k of [-.24,0,.1])T(list,'archer>arrow',e.x+tw*34-14,e.y-68,28,8,1.1-t,2.7-t,{vx:tw*610,vy:k*610}); // 精弓 fan
     else T(list,'archer>arrow',e.x+tw*34-14,e.y-68,28,8,.9-t,2.5-t,{vx:tw*640});}
    break;
   case 'boss':{
    if(e.state==='cleave'&&M12){const w=e.wind,W=M12.WOLF,on=w+W.cleaveLunge*.5,off=w+W.cleaveLunge+W.cleaveOn; // 沉月斬: tall, so jumping does not clear it
     if(t<off){const f=t<w*.6-.03?0:e.face;const [x,ww]=front(e,f,-20,W.cleaveR+W.cleaveV*s*W.cleaveLunge);T(list,src,x,e.y-270,ww,270,on-t,off-t,M);}}
    else if(e.state==='fang'&&M12){const W=M12.WOLF,n=e.n|0;let x0=e.x,acc=0; // 焚月連牙: this lunge, then the next one (either way: it turns to the monkey in between)
     for(let k=n;k<Math.min(3,n+2);k++){const V=W.fangV[k]*s,L=W.fangL[k];let t0,t1,fs;
      if(k===n&&e.lunging){t0=0;t1=Math.max(0,L-t);fs=[e.face];}
      else{t0=acc+W.fangW[k]/s-(k===n?t:0);t1=t0+L;fs=k===n&&t>=W.fangW[k]/s*.7-.03?[e.face]:[-1,1];}
      for(const ff of fs)T(list,src,x0-60,e.y-150,120,150,Math.max(0,t0),t1,{melee:true,once:true,vx:ff*V});
      acc=Math.max(0,t1);if(fs.length===1)x0+=fs[0]*V*Math.max(0,t1-Math.max(0,t0));}}
    else if(e.state==='slash'){const w=e.wind;
     if(t<w+.17/s){const f=t<w*.8-.03?0:e.face;const [x,ww]=front(e,f,-10,185+280*s*.22);T(list,src,x,e.y-170,ww,170,w-t,w+.17/s-t,M);}
     else if((e.combo||0)<(e.phase===2?2:1)){const t0=(w+.5/s-t)+.3/s;const [x,ww]=front(e,0,-10,185+280*s*.22);T(list,src+'+',x,e.y-170,ww,170,t0,t0+.17/s,M);}}
    else if(e.state==='dash'){
     if(!e.dashStarted)for(const ff of [-1,1])T(list,src,e.x-60,e.y-150,120,150,.55/s-t,.55/s-t+.45,{melee:true,once:true,vx:ff*760*s});
     else if(t<.45)T(list,src,e.x-60,e.y-150,120,150,0,.45-t,{melee:true,once:true,vx:e.face*760*s});}
    else if(e.state==='arc'&&!e.thrown){const f=t<e.wind*.7?tw:e.face;T(list,src+'>arc',e.x+f*90-30,GR-60,60,60,e.wind-t,e.wind-t+.6,{vx:f*560*s});} // 二周目 回月斬
    else if(e.state==='leap'&&!e.landed){const wind=.4/s,air=.75/s,Tl=wind+air-t,tx=e.tx!==undefined?e.tx:e.x;
     const lx=e.lx!==undefined?e.lx:e.x;
     if(t<wind)T(list,src+'>body',lx-50,GR-150,100,150,Math.max(0,.15-t),wind-t,M);
     for(let k=0;k<1;k+=.08){const a=wind+k*air-t;if(a+.08*air<0)continue;const y=GR-Math.sin((k+.04)*Math.PI)*260;T(list,src+'>body',lx+(tx-lx)*(k+.04)-50,y-150,100,150,a,a+.08*air,M);}
     T(list,src+'>burst',tx-130,GR-80,260,80,Tl,Tl+.12,{once:true});
     T(list,src+'>wave',tx+30-18,GR-42,36,42,Tl,Tl+1.7,{vx:430*s});
     T(list,src+'>wave',tx-30-18,GR-42,36,42,Tl,Tl+1.7,{vx:-430*s});}
    break;}
   case 'golem':{
    if(e.state==='slam'&&t<e.wind+.18){const f=t<e.wind*.85-.03?0:e.face;const [x,w]=front(e,f,10,190);T(list,src,x,e.y-190,w,190,e.wind-t,e.wind+.18-t,M);
     if(!e.landed)for(const ff of f?[f]:[-1,1])T(list,src+'>wave',e.x+ff*190-18,GR-42,36,42,e.wind-t,e.wind-t+1.4,{vx:ff*400*s});}
    else if(e.state==='sweep'&&t<e.wind+.26){const f=t<e.wind*.85-.03?0:e.face;const [x,w]=front(e,f,-20,250);T(list,src,x,e.y-62,w,62,e.wind-t,e.wind+.26-t,M);}
    else if(e.state==='roll'){
     if(!e.rolling)for(const ff of [-1,1])T(list,src,e.x-68,e.y-120,136,120,.7/s-t,.7/s-t+.9,{melee:true,once:true,vx:ff*640*s});
     else T(list,src,e.x-68,e.y-120,136,120,0,.9-t,{melee:true,once:true,vx:e.face*640*s});}
    else if(e.state==='pound'&&M12){const Q=M12.POUND,f=t<.3?tw:e.face,ar=g.arena; // 三連崩拳: the fists not out yet
     for(let i=e.fired|0;i<3;i++){const x=clamp(e.x+f*Q.dx[i],ar?ar.l+40:0,ar?ar.r-40:WORLD),t0=(Q.at[i]-Q.warn)/s+Q.warn-t;T(list,src+'>nova',x-Q.r[i],GR-150,2*Q.r[i],150,t0,t0+.14,{once:true});
      if(i===2&&e.phase===2)for(const d of [-1,1])T(list,src+'>wave',x+d*40-18,GR-42,36,42,t0,t0+1.2,{vx:d*400*s});}}
    else if(e.state==='core'&&M12&&!e.landed){const C=M12.CORE,t0=C.at-t;T(list,src+'>nova',e.x-C.r,GR-150,2*C.r,150,t0,t0+.14,{once:true});} // 熔心爆 (once spawned, the nova itself)
    else if(e.state==='geyser'&&!e.fired){const f=t<.35?tw:e.face,n=e.phase===2?6:5;
     for(let i=0;i<n;i++){const px=clamp(e.x+f*(110+i*125),g.arena?g.arena.l+40:0,g.arena?g.arena.r-40:WORLD);const t0=(.45-t)+.8+i*.2;T(list,src+'>pillar',px-32,GR-230,64,230,t0,t0+.45,{once:true});}}
    break;}
   case 'crane':{
    if(e.state==='rings'&&M12){const R=M12.CRANE_RINGS,rr=R.r[e.phase===2?1:0]; // 霜環三疊: the bursts not out yet
     for(let i=e.fired|0;i<3;i++){const t0=(R.at[i]-R.warn)/s+R.warn-t;T(list,src+'>nova',e.x-rr[i],GR-150,2*rr[i],150,t0,t0+.14,{once:true});}}
    else if(e.state==='rebound'){const t0=(.42/s-t)+.5/s+.32/s,tx=clamp(P.x,g.arena?g.arena.l+50:0,g.arena?g.arena.r-50:WORLD); // 回翔: up again, then a dive at the monkey
     T(list,src+'>burst',tx-130,GR-80,260,80,t0,t0+.12,{once:true});T(list,src+'>body',tx-45,GR-125,90,125,t0-.1,t0+.02,M);}
    else if(e.state==='peck'){const w=e.wind;
     if(t<w+.2){const f=t<w*.8-.03?0:e.face;const [x,ww]=front(e,f,-10,230+520*s*.18);T(list,src,x,e.y-140,ww,62,w-t,w+.2-t,M);}
     else if(e.phase===2&&(e.combo||0)<1){const t0=(w+.55/s-t)+.32/s;const [x,ww]=front(e,0,-10,230+520*s*.18);T(list,src+'+',x,e.y-140,ww,62,t0,t0+.2,M);}}
    else if(e.state==='gust'){const f=t<.5/s?tw:e.face,max=e.phase===2?5:3;
     for(let k=(e.fired||0)+1;k<=max;k++){const ts=.5/s+(k-1)*.22/s-t;const y=k%2?GR-30:GR-72;T(list,'crane>feather',e.x+f*50-10,y-6,20,12,ts,ts+1.6,{vx:f*560});}}
    else if(e.state==='diveWind'||e.state==='dive'){const dw=e.state==='diveWind',Td=dw?(.5/s-t)+.32/s:.32/s-t,tx=e.tx!==undefined?e.tx:e.x;
     const sx=dw?e.x:(e.sx!==undefined?e.sx:e.x),sy=dw?e.y-30:(e.sy!==undefined?e.sy:e.y),D=.32/s;
     for(let k=0;k<1;k+=.1){const a=Td-D+k*D;if(a+.1*D<0)continue;const kk=k+.05;T(list,src+'>body',sx+(tx-sx)*kk-45,sy+(GR-sy)*kk*kk-125,90,125,a,a+.1*D,M);}
     T(list,src+'>burst',tx-130,GR-80,260,80,Td,Td+.12,{once:true});
     if(e.phase===2)[-1,1].forEach(d=>T(list,'crane>feather',tx+d*40-10,GR-32,20,12,Td,Td+1.4,{vx:d*520}));}
    break;}
   case 'pine': // 松鬼: roots lash along the lane from range, branch sweep up close (face fixed at the wind-up)
    if(e.state==='lashWind'){const t0=.75-t,x0=e.x+e.face*26;rootsT(list,src+'>roots',x0,e.face,430,t0,0);if(e.elite)rootsT(list,src+'>roots',x0,e.face,430,t0+430/820+.22+.35,1);}
    else if(e.state==='sweepWind'||(e.state==='sweep'&&t<.16)){const w=e.state==='sweep'?0:.55;T(list,src,e.face>0?e.x-10:e.x-150,e.y-150,160,118,w-t,w+.16-t,M);}
    break;
   case 'parasol':{ // 紙傘妖: rises, the strike ring tracks the monkey for 0.5 s, then a 0.24 s dive tip first
    if(e.state==='rise'||e.state==='dive'){const rs=e.state==='rise',D=.24,Td=rs?(.85-t)+D:D-t,tx=rs&&t<.5?P.x:(e.tx!==undefined?e.tx:e.x);
     const sx=rs?e.x:(e.sx!==undefined?e.sx:e.x),sy=rs?GR-200:(e.sy!==undefined?e.sy:e.y),pad=rs&&t<.5?20:0;
     for(let k=0;k<1;k+=.1){const a=Td-D+k*D;if(a+.1*D<0)continue;const kk=(k+.05)*(.45+.55*(k+.05));T(list,src+'>body',sx+(tx-sx)*kk-28-pad,sy+(GR-sy)*kk-80,56+2*pad,84,a,a+.1*D,M);}
     T(list,src+'>tip',tx-28-pad,GR-80,56+2*pad,84,Td,Td+.08,M);}
    else if(e.state==='landed'&&t<.06)T(list,src,e.x-28,GR-80,56,84,0,.06-t,M);
    break;}
   case 'beetle':{ // 熔甲蟲: curls (0.7 s, aims until 0.45 s) and rolls low at 560 px/s; vents a fire burst when crowded
    if(e.state==='curl'){const f=t<.45?tw:e.face,t0=.7-t;
     T(list,src+'>roll',e.x-32,GR-56,64,56,t0,t0+.6,{melee:true,once:true,vx:f*560});
     T(list,src+'>roll',e.x+f*336-32,GR-56,64,56,t0+.6,t0+.85,{melee:true,once:true,vx:f*400});}
    else if(e.state==='roll'&&t<.85)T(list,src,e.x-32,GR-56,64,56,0,.85-t,{melee:true,once:true,vx:e.vx||e.face*560});
    else if(e.state==='vent')T(list,src+'>burst',e.x-92,GR-80,184,80,.65-t,.65-t+.14,{once:true});
    break;}
   case 'shade':{ // 心猿 is read like an unknown enemy (learned timings), except its two 12c moves
    const echo=e.phase===2?[0,ECHO_D]:[0]; // phase 2: 心魔餘影 replays the same blow ECHO_D later
    if(e.state==='thrust'&&M12){const Q=M12.SH_THR,w=e.wind,lv=e.lv|0,ts=w+Q.spinAt; // 戳棍 (front, low) then 旋棍 (both sides, low)
     for(const d of echo){
      if(t<w+Q.on){const f=t<w*.7-.03?0:e.face;const [x,ww]=front(e,f,-4,Q.reach[lv]+62*s);T(list,src,x,e.y-112,ww,62,w-t+d,w+Q.on-t+d,M);}
      if(t<ts+Q.spinOn){const R=Q.spinR+(t<w+.1?62*s:0);T(list,src+'>spin',e.x-R,e.y-78,2*R,80,ts-t+d,ts+Q.spinOn-t+d,M);}}
     break;}
    if(e.state==='pole'&&M12&&!e.landed){const Q=M12.SH_POLE,ar=g.arena,tx=t<Q.lock/s?clamp(P.x,ar?ar.l+60:0,ar?ar.r-60:WORLD):e.tx,t1=Q.drop/s+Q.fall-t; // 立棍・墜: lands on the marked spot
     for(const d of echo){T(list,src+'>body',tx-60,GR-120,120,120,Math.max(0,t1-.08)+d,t1+.02+d,M);T(list,src+'>burst',tx-115,GR-80,230,80,t1+d,t1+.12+d,{once:true});
      for(const dd of [-1,1])T(list,src+'>wave',tx+dd*40-18,GR-42,36,42,t1+d,t1+d+1.5,{vx:dd*430*s});}
     break;}
    generic(b,e,list,tw,src,M);break;}
   case 'axeman':case 'toad':case 'hanba':subThreats(b,e,list,tw,src,M);break;
   default:generic(b,e,list,tw,src,M);
  }
 }
 // 頭目 (12d): mirrors update{Axeman,Toad,Hanba} and subHit in index.html. e.w is the wind-up already divided by e.spd.
 function subThreats(b,e,list,tw,src,M){
  const P=g.P,s=e.spd||1,t=e.t,w=e.w,st=e.state,D=SUBM[e.type]||{},m=D[st],ar=g.arena||{l:0,r:WORLD};
  if(!m)return;
  const box=(f,bx,t0,t1,o)=>{const [x,ww]=front(e,f,bx[0],bx[1]);T(list,src,x,e.y-bx[3],ww,bx[3]-bx[2],t0,t1,o||M);};
  const rainT=(xs,gap,warn)=>xs.forEach((x,i)=>{const t0=(w-t)+i*gap+warn;T(list,src+'>rain',x-22,GR-110,44,110,t0,t0+.15,{once:true});});
  if(e.type==='axeman'){
   if(st==='chop'||st==='rush'){if(t<w+m.on){const f=t<w*.8-.03?0:e.face,step=st==='rush'?m.step:26;box(f,[m.box[0],m.box[1]+step,m.box[2],m.box[3]],w-t,w+m.on-t);}
    if(st==='rush'&&(e.hitN|0)<1){const t0=Math.max(0,w+m.on-t),f=e.face||tw;box(0,[m.box[0],m.box[1]+m.step*2,m.box[2],m.box[3]],t0+m.w2/s-.02,t0+m.w2d/s+m.on);}}
   else if(st==='sweep'){if(t<w+m.on){const f=t<w*.85-.03?0:e.face;box(f,[m.box[0],m.box[1]+30,m.box[2],m.box[3]],w-t,w+m.on-t);}}
   else if(st==='log'){if(!e.did){const f=t<w*.8-.03?tw:e.face;T(list,src+'>log',e.x+f*50-28,GR-46,56,46,w-t,w-t+2.6,{vx:f*m.v*s});}}
   else if(st==='charge'){if(t<w){const f=t<w-.03?tw:e.face;T(list,src,e.x-34,e.y-140,68,140,w-t,w+m.on-t,{melee:true,once:true,vx:f*m.v*s});}
    else if(t<w+m.on)T(list,src,e.x-34,e.y-140,68,140,0,w+m.on-t,{melee:true,once:true,vx:e.face*m.v*s});}
  }else if(e.type==='toad'){
   if(st==='tongue'){if(t<w+m.on){const f=t<w*.8-.03?0:e.face;box(f,m.box,w-t,w+m.on-t);}}
   else if(st==='slide'){if(t<w){const f=t<w-.03?tw:e.face;T(list,src,e.x-80,e.y-78,160,78,w-t,w+m.on-t,{melee:true,once:true,vx:f*m.v*s});}
    else if(t<w+m.on)T(list,src,e.x-80,e.y-78,160,78,0,w+m.on-t,{melee:true,once:true,vx:e.face*m.v*s});}
   else if(st==='croak'){if(!e.did)T(list,src+'>burst',e.x-m.r,GR-80,2*m.r,80,w-t,w-t+.12,{once:true});}
   else if(st==='spit'){if(!e.did)rainT([-1,0,1].map(i=>clamp(P.x+i*m.spread,ar.l+40,ar.r-40)),m.gap,m.warn);}
   else if(st==='leap'&&!e.landed){const tx=e.tx!==undefined?e.tx:clamp(P.x,ar.l+70,ar.r-70),Tl=w+m.air-t;
    T(list,src+'>body',tx-70,GR-110,140,110,Math.max(0,w+m.air*.55-t),Tl,M);
    T(list,src+'>burst',tx-m.r,GR-80,2*m.r,80,Tl,Tl+.12,{once:true});
    for(const d of [-1,1])T(list,src+'>wave',tx+d*30-18,GR-42,36,42,Tl,Tl+1,{vx:d*m.wv*s});}
  }else if(e.type==='hanba'){
   if(st==='claw'){const lv=m.v*s*.7;
    if(t<w+m.on){const f=t<w*.85-.03?0:e.face;if(t<w){const [x,ww]=front(e,f,m.box[0],m.box[1]+lv*m.on);T(list,src,x,e.y-m.box[3],ww,m.box[3]-m.box[2],w-t,w+m.on-t,M);}
     else{const [x,ww]=front(e,e.face,m.box[0],m.box[1]);T(list,src,x,e.y-m.box[3],ww,m.box[3]-m.box[2],0,w+m.on-t,{melee:true,once:true,vx:e.face*lv});}}
    if(e.phase===2&&(e.hitN|0)<1){const t0=Math.max(0,w+m.on-t)+m.w2/s,x0=t<w+m.on?e.x+(e.face||tw)*lv*m.on:e.x;
     T(list,src+'+',x0-m.box[1]-lv*m.on,e.y-m.box[3],2*(m.box[1]+lv*m.on),m.box[3]-m.box[2],t0,t0+m.on,M);}}
   else if(st==='fissure'){if(!e.did){const f=t<w*.8-.03?tw:e.face;for(const d of e.phase===2?[f,-f]:[f])T(list,src+'>wave',e.x+d*40-18,GR-42,36,42,w-t,w-t+m.life,{vx:d*m.v*s});}}
   else if(st==='embers'){if(!e.did)rainT(m.spread.map(o=>clamp(P.x+o,ar.l+40,ar.r-40)),m.gap,m.warn);}
   else if(st==='drain'){if(!e.did)T(list,src+'>burst',e.x-m.r,GR-80,2*m.r,80,w-t,w-t+.12,{once:true});}
   else if(st==='dive'&&!e.landed){const t1=w+m.rise/s,t2=t1+m.hang/s,t3=t2+m.on/s,tx=e.tx!==undefined?e.tx:clamp(P.x,ar.l+50,ar.r-50),pad=t<t2-.14?30:0;
    T(list,src+'>body',tx-35-pad,GR-150,70+2*pad,150,Math.max(0,t2-t),t3-t,M);
    T(list,src+'>burst',tx-m.r-pad,GR-80,2*(m.r+pad),80,t3-t,t3-t+.12,{once:true});}
  }
 }
 function generic(b,e,list,tw,src,M){ // unknown enemy type: learned hit timings, then guesses from its state name and speed
    const t=e.t,hw=halfW(e),L=b.learn[e.type+':'+e.state];
    if(L){const t0=L.t-t;if(t0>-.3){const [x,w]=front(e,tw,-hw,L.d+30);T(list,src+'?',x,GR-230,w,230,Math.max(0,t0),Math.max(0,t0)+.3,M);}}
    else if(RX_WIND.test(e.state)){const t0=Math.max(.06,.45-t);const [x,w]=front(e,tw,-hw,200);T(list,src+'?',x,GR-200,w,200,t0,t0+.25,M);}
    else if(RX_ATK.test(e.state)&&t<.6&&!RX_REC.test(e.state)){const [x,w]=front(e,e.face||tw,-hw,190);T(list,src+'?',x,GR-200,w,200,0,.25,M);}
    if(Math.abs(e.vx||0)>300)T(list,src+'?',e.x-hw,GR-160,hw*2,160,0,.35,{melee:true,once:true,vx:e.vx});
 }
 function projThreats(b,list){
  const P=g.P,react=.08*b.SKILL;
  for(const p of g.proj){
   if(!p||typeof p.x!=='number'||!(p.life>0))continue;
   if(!b.seen.has(p)){b.seen.set(p,b.clock);if(MISS&&Math.random()<MISS)b.pmiss.add(p);}
   if(p.kind!=='burst'&&b.clock-b.seen.get(p)<react)continue;
   if(b.pmiss.has(p))continue; // overlooked (miss=)
   switch(GEN.has(p.kind)?'?':p.kind){
    case 'quake':break; // the player's own 裂地
    case 'log':if(!p.hit)T(list,'log',p.x-28,GR-46,56,46,0,p.life,{vx:p.vx||0});break; // 斷斧樵's 滾木: rolls along the ground (jump it or dodge)
    case 'wave':T(list,'wave',p.x-18,GR-42,36,42,0,p.life,{vx:p.vx||0});break;
    case 'burst':if(!p.spent){const r=p.r||130;T(list,'burst',p.x-r,GR-80,2*r,80,0,p.life+1/60,{once:true});}break;
    case 'arrow':T(list,'arrow',p.x-14,p.y-4,28,8,0,p.life,{vx:p.vx||0});break;
    case 'feather':{const vy=p.vy||0,tg=vy>0?(GR-2-p.y)/vy:p.life;T(list,'feather',p.x-10,p.y-6,20,12,0,Math.min(p.life,tg),{vx:p.vx||0,vy});break;}
    case 'pillar':if(!p.hit)T(list,'pillar',p.x-32,GR-230,64,230,p.warn-p.t,p.warn+.45-p.t,{once:true});break;
    case 'rain':if(!p.hit)T(list,'rain',p.x-22,GR-110,44,110,p.warn-p.t,p.warn+.15-p.t,{once:true});break;
    case 'arc':{const k=p.ret?1:0;if(p['h'+k])break;let vx;if(!p.ret)vx=(p.vx||0)*.6;else{const bx=g.boss?g.boss.x:p.x;vx=sgn(bx-p.x)*Math.min(860,180+(p.t-(p.tr||0))*900);}
     T(list,'arc',p.x-30,GR-60,60,60,0,.6,{vx,once:true});if(!p.ret&&g.boss)T(list,'arc',p.x-30,GR-60,60,60,.5,1.4,{vx:sgn(g.boss.x-p.x)*500,once:true});break;}
    case 'rift':if(!p.hit&&p.warn!==undefined)T(list,'rift',p.x-p.hw,GR-70,2*p.hw,70,p.warn-p.t,p.warn-p.t+.16,{once:true});break;
    case 'roots':{const R=p.reach||430,S=820;for(let k=0;k<(p.back?2:1);k++)if(!p['h'+k])rootsT(list,'roots',p.x0,p.dir,R,(k?R/S+.22+.35:0)-p.t,k);break;}
    case 'firepatch':if(p.life>.3)T(list,'firepatch',p.x-p.r-12,GR-26,2*p.r+24,26,Math.max(0,.4-p.t),p.life-.3);break;
    case 'nova':if(!p.hit)T(list,'nova',p.x-p.r,GR-150,2*p.r,150,p.warn-p.t,p.warn-p.t+.14,{once:true});break;
    case 'mirror':if(p.st!=='hover'){const land=p.st==='wind'?(.6-p.st_t)+.3:.3-p.st_t;T(list,'mirror',p.tx-100,GR-110,200,110,land-.12,land+.12,{once:true});}break;
    case 'magma':if(!p.hit&&p.n<3&&g.arena)T(list,'magma',g.arena.l-15,GR-p.h,g.arena.r-g.arena.l+30,p.h,p.warn-p.t,p.warn-p.t+.3,{once:true});break;
    case 'blade':{let vx;if(!p.ret)vx=(p.vx||0)*.8;else{const bx=g.boss?g.boss.x:p.x;vx=sgn(bx-p.x)*Math.min(950,250+p.t*450);}
     T(list,'blade',p.x-34,p.y-22,68,44,0,.7,{vx});break;}
    default:{ // unknown projectile/zone (future content): moving box, timed zone or short-lived area
     if(p.hit||p.spent||p.friendly||p.own==='player')break;
     const r=p.r||p.w/2||40;
     if(p.vx){const y=typeof p.y==='number'?p.y:GR-20;T(list,String(p.kind),p.x-r,y-r,2*r,2*r,0,Math.min(p.life,1.5),{vx:p.vx,vy:p.vy||0});}
     else if(p.warn!==undefined&&p.t!==undefined)T(list,String(p.kind),p.x-r,GR-240,2*r,240,p.warn-p.t,p.warn-p.t+.35,{once:true});
     else T(list,String(p.kind),p.x-r,GR-120,2*r,120,0,Math.min(p.life,.4),{once:true});
    }
   }
  }
 }
 function buildThreats(b){
  const list=[],P=g.P,react=.1*b.SKILL;
  for(const e of g.enemies){
   if(!alive(e)||e.frozen>0||Math.abs(e.x-P.x)>1200)continue;
   if(e.t<react&&!/lunge|thrust|slam|dash|roll|dive|swoop/.test(e.state)&&!(e.hitN>0&&(e.type==='axeman'||e.type==='hanba')))continue; // takes a moment to read a new tell (a 頭目's follow-up blow restarts e.t but is the same, already-read move)
   if(MISS){let m=b.emiss.get(e);if(!m||m.s!==e.state||e.t<m.t){m={s:e.state,x:Math.random()<MISS};b.emiss.set(e,m);}m.t=e.t;if(m.x)continue;} // overlooked this attack (miss=)
   try{enemyThreats(b,e,list);}catch(err){b.errs.add('threat '+e.type+': '+err.message);}
  }
  try{projThreats(b,list);}catch(err){b.errs.add('proj: '+err.message);}
  return list;
 }
 // a three-beat string (霜環三疊 / 三連崩拳): time until the next beat lands, else until the move ends (+ after)
 function beat(Q,s,t,after){for(let i=0;i<3;i++){const h=(Q.at[i]-Q.warn)/s+Q.warn;if(h+.1>t)return Math.max(0,h-t);}return Math.max(0,Q.at[2]/s-t)+after;}
 // ---- earliest time an enemy could hurt the player in melee (for deciding whether it is safe to commit)
 function pn(b,e){
  const s=e.spd||1,t=e.t,A=ag()*(BOSS_PACE[e.type]?BOSS_PACE[e.type]*ngPace():1),st=e.state,fz=e.frozen>0?e.frozen:0;let r=1;
  switch(GEN.has(e.type)?'?':e.type){
   case 'boss':{const nx=.45/s;
    r=st==='intro'?(1.6-t)+e.cd/A+nx:st==='idle'?Math.max(0,e.cd)/A+nx:
     st==='slash'?(t<e.wind+.17/s?Math.max(0,e.wind-t):(e.wind+.5/s-t)+((e.combo||0)<(e.phase===2?2:1)?.3/s:.6/s/A+nx)):
     st==='dash'?(e.dashStarted?0:.55/s-t):st==='leap'?(e.landed?(1.85/s-t)+.5/s/A+nx:0):st==='howl'?(1.6-t)+.4/A+nx:
     st==='cleave'?(t<e.wind+.24?Math.max(0,e.wind+.05-t):(e.wind+.95/s-t)+.5/s/A+nx):st==='fang'?(e.lunging?0:Math.max(0,(M12?M12.WOLF.fangW[e.n|0]:.5)/s-t)):
     st==='throw'?(e.thrown?1:.55/s-t+.4):st==='recover'?(.6/s-t)+.4/s/A+nx:st==='stagger'?(1.5-t)+.3/A+nx:st==='roar'?(1.4-t)+.4/A+nx:9;break;}
   case 'crane':{const nx=.5/s;
    r=st==='intro'?(1.6-t)+e.cd/A+nx:st==='idle'?Math.max(0,e.cd)/A+nx:
     st==='peck'?(t<e.wind+.2?Math.max(0,e.wind-t):(e.wind+.55/s-t)+(e.phase===2&&(e.combo||0)<1?.32/s:.6/s/A+nx)):
     st==='gust'?(1.8/s-t)+.5/s/A+nx:st==='landed'?(1.3/s-t)+.4/s/A+nx:st==='stagger'?(1.5-t)+.3/A+nx:st==='roar'?(1.4-t)+.4/A+nx:
     st==='rings'&&M12?beat(M12.CRANE_RINGS,s,t,.7/s+.6/s/A+nx):
     st==='rebound'?Math.max(0,(.42/s-t)+.5/s):(st==='diveWind'||st==='dive')?0:1;break;}
   case 'golem':{const nx=.7/s;
    r=st==='intro'?(1.8-t)+1.6/A+nx:st==='idle'?Math.max(0,e.cd)/A+nx:
     st==='slam'?(t<e.wind+.18?Math.max(0,e.wind-t):(e.wind+.95/s-t)+.7/s/A+nx):st==='sweep'?(t<e.wind+.26?Math.max(0,e.wind-t):(e.wind+.85/s-t)+.6/s/A+nx):
     st==='pound'&&M12?beat(M12.POUND,s,t,.9/s+.6/s/A+nx):
     st==='core'&&M12?(t<M12.CORE.at+.1?Math.max(0,M12.CORE.at-t):(M12.CORE.at+.5-t)+.65+.5/s/A+nx):
     st==='geyser'?(2.4/s-t)+.6/s/A+nx:st==='meteor'?(3.1-t)+.5/s/A+nx:st==='roll'?0:st==='recover'?(.95/s-t)+.5/s/A+nx:
     st==='stagger'?(1.8-t)+.4/A+nx:st==='roar'?(1.6-t)+.5/A+nx:1;break;}
   case 'brute':r=st==='walk'?Math.max(0,e.cd)/A+.9:st==='raise'?.9-t:st==='slam'?(.3-t)+1.1+1/A+.9:st==='recover'?(1.1-t)+1/A+.9:st==='stagger'?(1.3-t)+.6/A+.9:1;break;
   case 'shield':r=st==='bashWind'?.36-t:st==='bash'?(t<.14?0:(.3-t)+.85):st==='guard'?Math.max(0,e.cd)/A+.6:st==='wind'?.6-t:st==='thrust'?(t<.16?0:(.3-t)+.85+.8/A+.6):st==='recover'?(.85-t)+.8/A+.6:
     st==='hurt'?(e.stun-t)+.3/A+.6:st==='broken'?(1.4-t)+.5/A+.6:1;break;
   case 'wolf':r=st==='chase'?Math.max(0,.3/A-t)+.48:st==='feint'?(.26-t)+.34:st==='wind'?(e.w2?.34:.48)-t:st==='lunge'?(t<.32?0:(.42-t)+.75/A+.48):st==='recover'?(.75/A-t)+.48:st==='hurt'?(e.stun-t)+.48:1;break;
   case 'imp':r=st==='wind'?.6-t:st==='hurt'?(e.stun-t)+.6:.6;break;
   case 'bat':r=st==='hover'?Math.max(0,e.cd)/A+.6:st==='swoopWind'?.6-t:st==='swoop'?0:st==='hurt'?(e.stun-t)+.6:1;break;
   case 'archer':r=9;break;
   case 'pine':r=st==='root'?Math.min(Math.max(0,e.acd||0),Math.max(0,e.cd))/A+.55:st==='sweepWind'?.55-t:st==='sweep'?(t<.16?0:(.34-t)+.8/A+.55):
     st==='lashWind'?.75-t:st==='lash'?(.45-t)+.8/A+.55:st==='recover'?(.8/A-t)+.55:st==='hurt'?(e.stun-t)+.5/A+.55:1;break;
   case 'parasol':r=st==='drift'?Math.max(0,e.cd)/A+1.09:st==='rise'?(.85-t)+.24:st==='dive'?0:st==='landed'?(1.05-t)+.45+1.8/A+1.09:st==='lift'?(.45-t)+1.8/A+1.09:
     st==='spin'?(1.4-t)+Math.min(Math.max(0,e.cd),.6)/A+1.09:st==='hurt'?(e.stun-t)+.5/A+1.09:st==='stagger'?(1.6-t)+.45+1.09:1;break;
   case 'beetle':r=st==='crawl'?Math.max(0,e.cd)/A+.65:st==='curl'?.7-t:st==='roll'?0:st==='skid'?(.95/A-t)+1.2/A+.65:st==='vent'?.65-t:st==='venting'?(.5-t)+1.3/A+.65:
     st==='hurt'?(e.stun-t)+.4/A+.65:st==='stagger'?(1.3-t)+.5/A+.65:1;break;
   case 'axeman':case 'toad':case 'hanba':{ // 頭目 (12d): cooldowns run at aggr()*ngPace() like the bosses' (no per-boss pace)
    const D=SUBM[e.type]||{},m=D[st],A2=ag()*ngPace(),nx=(e.type==='hanba'?.5:e.type==='toad'?.45:.5)/s,nxt=.35/s/A2+nx;
    if(st==='lair')r=9;else if(st==='intro')r=(1.5-t)+.45/A2+nx;else if(st==='idle')r=Math.max(0,e.cd)/A2+nx;
    else if(st==='recover')r=(e.rec-t)+nxt;else if(st==='stagger')r=(1.3-t)+.35/A2+nx;else if(st==='roar')r=(1.2-t)+.3/A2+nx;
    else if(!m)r=.45;
    else if(st==='leap')r=e.landed?.1:Math.max(0,e.w+m.air*.55-t);
    else if(st==='dive')r=e.landed?.1:Math.max(0,e.w+(m.rise+m.hang)/s-t);
    else if(m.on&&m.box)r=t<e.w+m.on?Math.max(0,e.w-t):(st==='rush'||(st==='claw'&&e.phase===2))&&(e.hitN|0)<1?.3:m.rec/s+nxt;
    else r=Math.max(0,e.w+.2-t)+m.rec/s+nxt; // ranged moves: their projectiles are threats of their own
    break;}
   case 'shade':if(st==='thrust'&&M12){r=t<e.wind+.12?Math.max(0,e.wind-t):Math.max(0,e.wind+M12.SH_THR.spinAt-t);break;}
    if(st==='pole'&&M12){r=e.landed?.3:Math.max(0,M12.SH_POLE.drop/s+M12.SH_POLE.fall-t-.1);break;}
    // falls through to the learned / guessed timing
   default:{const L=b.learn[e.type+':'+st];r=L?Math.max(0,L.t-t):RX_REC.test(st)?.7:RX_ATK.test(st)?0:RX_WIND.test(st)?Math.max(0,.45-t):.45;}
  }
  r=Math.max(0,r)+fz;return isFinite(r)?r:.45;
 }
 // ---- simulate the player's own motion for a candidate input and report the first unavoided hit
 function sim(b,ths,plan,ctx){
  const P=g.P,HZ=.8,bz=ctx.busy,L=ctx.L,R=ctx.R,pad=plan.pad||2;
  let x=P.x,yo=Math.max(0,GR-P.y),vy=P.vy,ground=P.ground,inv=P.inv,dT=-1,dDir=P.dodgeDir||P.face;
  if(P.state==='dodge'){dT=P.t;inv=Math.max(inv,.28-P.t);}
  let started=!plan.act;const actAt=plan.act==='dodge'?Math.max(plan.at||0,bz.d):Math.max(plan.at||0,bz.m);
  let spT=-1,spK=0,hit=Infinity,contact=Infinity,src=null,dStart=-1;const spent=new Set();
  for(let tau=0,dt=1/60;tau<=HZ+1e-9;tau+=dt,dt=tau<.12?1/60:1/30){ // fine steps first: bursts last only 0.12 s
   if(!started&&tau>=actAt-1e-6){started=true;
    if(plan.act==='dodge'){dT=0;dDir=plan.dir;inv=Math.max(inv,tau+.28);dStart=tau;}
    else if(plan.act==='jump'){if(!ground)return{hit:-1,contact:-1,src:null,dStart};vy=-640;ground=false;}
    else if(plan.act==='spirit'){spT=0;spK=ctx.spirit;inv=Math.max(inv,tau+(spK===1?.62:spK===2?.5:.8));}}
   const pb={x:x-15-pad,y:GR-yo-88,w:30+2*pad,h:88};
   for(const th of ths){if(tau<th.t0||tau>th.t1||spent.has(th))continue;const k=tau-th.t0;
    if(ov(pb,{x:th.bx+th.vx*k,y:th.by+th.vy*k,w:th.w,h:th.h})){if(tau<contact)contact=tau;
     if(tau>=inv){if(tau<hit){hit=tau;src=th;}}else if(th.once)spent.add(th);}}
   if(hit<Infinity)break;
   let vx=0;
   if(dT>=0&&dT<.36){vx=dDir*560*(1-dT/.36);dT+=dt;}
   else if(spT>=0&&spT<.9){if(spK===1&&spT>=.08&&spT<.42)vx=plan.dir*1100;spT+=dt;}
   else if(tau>=bz.m){vx=plan.move*270;if(ground)vx+=ctx.drift;}
   x=clamp(x+vx*dt,L,R);
   if(!ground){vy+=1750*dt;yo-=vy*dt;if(yo<=0){yo=0;vy=0;ground=true;}}
  }
  return{hit,contact,src,dStart};
 }

 function newBrain(SKILL){
  const b={H:{},SKILL,learn:{},hits:{},shits:{},uhits:{},errs:new Set(),seen:new WeakMap(),pmiss:new WeakSet(),emiss:new WeakMap(),clock:0,
   stats:{spirit:{},spell:0,clone:0,dodge:0,perfect:0,counter:0,heal:0},
   prevHp:-1,prevP:null,prevPState:'idle',prevSt:100,prevX:0,prevY:GR,lastThreats:[],
   atkCd:0,heavyT:0,healCd:0,cycleCd:0,jit:.1,waiting:false,lastMode:''};
  b.set=(k,on)=>{if(on&&!b.H[k]){b.H[k]=1;g.press(k);}else if(!on&&b.H[k]){b.H[k]=0;g.release(k);}};
  b.tap=k=>{g.press(k);g.release(k);};
  b.releaseAll=()=>{for(const k in b.H)if(b.H[k]){b.H[k]=0;g.release(k);}};
  b.forget=()=>{b.H={};b.heavyT=0;};
  b.observe=()=>observe(b);b.tick=(dt,adv)=>tick(b,dt,adv);
  return b;
 }
 // ---- record what hurt the bot (old key format for bosses, plus |via= the actual hitbox/projectile)
 // who most likely landed a stage hit: a projectile that was next to the player a frame ago, else the nearest enemy mid-attack
function blame(b){const px=b.prevX;let best=null,bd=1e9;
 for(const p of b.lastProj||[]){if(p.kind==='quake'||p.own==='player')continue;const d=Math.abs(p.x-px)-(p.r||18);if(d<28&&d<bd){bd=d;best=p.kind;}}
 if(best)return best;
 let e0=null;bd=1e9;for(const e of g.enemies){if(e.dead)continue;const d=Math.abs(e.x-px);if(d>300)continue;const sc=d-(/lunge|thrust|slam|swoop|burst|slash|strike|dash/.test(e.state)?400:0);if(sc<bd){bd=sc;e0=e;}}
 return e0?e0.type+':'+e0.state:'?';}
function observe(b){
  const P=g.P,m=g.mode;
  if(P&&P===b.prevP&&b.prevHp>=0&&P.hp<b.prevHp&&(m==='play'||m==='dead')){
   const pb={x:b.prevX-15,y:b.prevY-88,w:30,h:88};let via=null,best=1e9;
   for(const th of b.lastThreats){if(th.t0>1/30+1e-6)continue;const k=Math.max(0,1/60-th.t0);
    if(ov(pb,{x:th.bx+th.vx*k-6,y:th.by+th.vy*k,w:th.w+12,h:th.h})){const pr=th.t0+(th.melee?0:.001);if(pr<best){best=pr;via=th.src;}}}
   const bs=g.bossStarted&&g.boss;let key;
   if(bs){const v=via?via.replace(/^[a-z]+:[A-Za-z]+\+?>?/,'')||via.split(':')[1]||via:'?';
    key=bs.type+':'+bs.state+(bs.phase===2?'*':'')+'|ps='+b.prevPState+(b.prevSt<16?'|LOWST':'')+'|bt='+(bs.state==='slash'?(Math.round((bs.t-bs.wind)*10)/10):'-')+(/slash|peck|combo/.test(bs.state)?'|c='+(bs.combo|0):'')+'|via='+v;}
   else key=via||g.enemies.filter(e=>!e.dead&&Math.abs(e.x-P.x)<260).map(e=>e.type+':'+e.state).join('/')||'?';
   b.hits[key]=(b.hits[key]||0)+1;
   const su=g.sub;if(su&&su.on&&su.e){const uk=su.e.type+':'+(su.e.lastAtk||su.e.state);b.uhits[uk]=(b.uhits[uk]||0)+1;} // 頭目 hits by the move that dealt them
   if(!bs&&!(g.sub&&g.sub.on)){const sk=blame(b);b.shits[sk]=(b.shits[sk]||0)+1;} // (頭目 hits are counted apart, by move) // stage hits by attacker, independent of what the bot saw
   if(!via||/\?$/.test(via)){ // learn the timing of unknown enemies' attacks
    let ne=null,nd=420;for(const e of g.enemies){if(!alive(e)||(KNOWN[e.type]&&!GEN.has(e.type)))continue;const d=Math.abs(e.x-b.prevX);if(d<nd){nd=d;ne=e;}}
    if(ne){const k=ne.type+':'+ne.state,L=b.learn[k];b.learn[k]={t:Math.min(L?L.t:9,Math.max(0,ne.t-.03)),d:Math.max(L?L.d:0,nd+20)};}}
  }
  if(P){b.prevHp=P.hp;b.prevP=P;}
 }
 function tick(b,dt,adv){
  const P=g.P;b.clock+=dt;
  if(g.mode!=='play'||g.shopOpen||!P||P.state==='dead'){b.releaseAll();b.lastMode=g.mode;b.prevPState=P?P.state:'';return;}
  if(b.lastMode!=='play'){b.forget();b.lastMode='play';}
  if(P.state==='spirit'&&b.prevPState!=='spirit'){const k=P.spiritKind;b.stats.spirit[k]=(b.stats.spirit[k]||0)+1;}
  if(P.state==='dodge'&&b.prevPState!=='dodge')b.stats.dodge++;
  if(P.state==='counter'&&b.prevPState!=='counter')b.stats.counter++;
  if(P.state==='heal'&&b.prevPState!=='heal')b.stats.heal++;
  b.atkCd-=dt;b.healCd-=dt;b.cycleCd-=dt;
  const ar=g.arena,L=ar?ar.l+20:30,R=ar?ar.r-20:WORLD-30;
  const E=g.enemies.filter(alive);
  let drift=0;for(const e of E)if(e.type==='crane'&&e.state==='gust'&&e.frozen<=0){const s=e.spd||1;if(e.t>.5/s&&e.t<1.4/s)drift+=e.face*150;}
  for(const e of E)if(M12&&e.type==='golem'&&e.state==='core'&&e.frozen<=0&&e.t<M12.CORE.at){const d=e.x-P.x;if(Math.abs(d)<M12.CORE.pullR&&Math.abs(d)>70)drift+=sgn(d)*M12.CORE.pull;} // 熔心爆 pulls the monkey in
  const ths=buildThreats(b);
  const ctx={busy:busy(P),L,R,spirit:curSpirit(),drift,E};
  const pl=plan(b,ctx,adv);
  const base={move:pl.move};
  const r0=sim(b,ths,base,ctx);
  let def=null,wait=false;
  if(r0.hit<Infinity){
   const opts=[],perf=perfWin(),R0=pl.reserve||16;
   for(const d of [-1,0,1])if(d!==pl.move&&ctx.busy.m<.05)opts.push({move:d,cost:d===0?.8:1});
   if(P.ground&&ctx.busy.m<.05)for(const d of [0,-1,1])opts.push({move:d,act:'jump',dir:d,cost:2+(d?.1:0)});
   if(P.st>=16&&ctx.busy.d<.17)for(const d of [-1,1])opts.push({move:0,act:'dodge',dir:d,cost:3});
   if((P.soul||0)>=100&&ctx.spirit&&P.ground&&ctx.busy.m<.05)opts.push({move:0,act:'spirit',dir:pl.dir||P.face,cost:pl.spiritOk?1.5:4});
   let bestSafe=null,bestUnsafe=null;
   for(const o of opts){const r=sim(b,ths,o,ctx);if(r.hit<0)continue;o.r=r;
    if(o.act==='dodge'){const pc=r.contact-r.dStart;if(r.hit===Infinity&&pc>=.01&&pc<perf-.015)o.cost=(r0.src&&r0.src.melee&&P.st>=R0+16)?.7:2.5;
     if(pl.tgt&&sgn(pl.tgt.x-P.x)===o.dir)o.cost-=.05;
     if((o.dir<0&&P.x-L<90)||(o.dir>0&&R-P.x<90))o.cost+=.3;}
    if(r.hit===Infinity){if(!bestSafe||o.cost<bestSafe.cost)bestSafe=o;}
    else if(!bestUnsafe||r.hit>bestUnsafe.r.hit+.02||(Math.abs(r.hit-bestUnsafe.r.hit)<=.02&&o.cost<bestUnsafe.cost))bestUnsafe=o;}
   if(bestSafe){def=bestSafe;
    if(def.act==='dodge'){ // hold the dodge until the hit is close, so it lands as 識破
     const later=sim(b,ths,{move:base.move,act:'dodge',dir:def.dir,at:Math.max(ctx.busy.d,0)+2/60},ctx);
     if(later.hit===Infinity&&r0.contact-ctx.busy.d>b.jit){def=null;wait=true;}}}
   else if(r0.hit>.25)wait=true;
   else def=bestUnsafe;
  }
  if(!def&&!wait)b.jit=clamp(.1+(Math.random()-.5)*.1*b.SKILL,.03,.2);
  b.waiting=wait;
  // ---- apply
  let move=pl.move,act=null,adir=pl.dir||P.face;
  if(def){move=def.move;act=def.act||null;if(def.act)adir=def.dir||adir;}
  else if(!wait||pl.act==='counter')act=pl.act;
  if(act==='counter'&&((r0.hit>.08&&r0.hit<.5)||ths.some(th=>th.t0>.08&&th.t0<.5&&th.bx<P.x+110&&th.bx+th.w>P.x-110&&th.by+th.h>GR-90)))act=null; // the next beat of a string (霜環三疊, 三連崩拳, ...) lands before the 0.46 s counter ends
  if(act&&pl.need&&act===pl.act&&!def){const rs=sim(b,ths,{move:act==='attack'||act==='heavy'?(pl.dir||0)*.25:0,pad:8},ctx);if(rs.contact<pl.need)act=null;} // swings lunge forward
  if(act==='jump'&&pl.jumpCheck&&!def&&sim(b,ths,{move:0,act:'jump',dir:0},ctx).hit!==Infinity)act=null;
  if(b.H.heavy){b.heavyT-=dt;if(b.heavyT<=0||def||(P.state!=='charge'&&P.state!=='idle'&&P.state!=='run'))b.set('heavy',false);}
  const actionable=['idle','run','jump'].includes(P.state);
  let hold=move;
  if(P.state==='attack')hold=(act==='attack'||P.queued)?adir:0;
  if(act==='dodge'||act==='spirit'||act==='attack')hold=adir;
  if(act==='jump')hold=def?def.dir:move;
  if(act==='attack'&&!actionable&&P.state!=='attack')act=null;
  if(act==='heavy'&&actionable&&P.ground){hold=0;}
  b.set('left',hold<0);b.set('right',hold>0);
  switch(act){
   case 'dodge':b.tap('dodge');break;
   case 'jump':if(actionable&&P.ground)b.tap('jump');break;
   case 'spirit':if(actionable&&P.ground)b.tap('spirit');break;
   case 'counter':b.tap('attack');b.atkCd=.1;break;
   case 'attack':if(b.atkCd<=0){b.tap('attack');b.atkCd=.1;}break;
   case 'heavy':if(actionable&&P.ground&&!b.H.heavy){b.set('heavy',true);b.heavyT=pl.charge||.3;}break;
   case 'heal':if(actionable&&P.ground){b.tap('heal');b.healCd=1;}break;
   case 'spell':if(actionable){b.tap('spell');b.stats.spell++;}break;
   case 'clone':if(actionable){b.tap('clone');b.stats.clone++;}break;
   case 'cycle':if(actionable&&P.ground){b.tap('spirit');b.cycleCd=.4;}break;
  }
  b.lastThreats=ths;b.lastProj=g.proj.map(p=>({kind:p.kind,x:p.x,r:p.r,own:p.own}));b.prevPState=P.state;b.prevSt=P.st;b.prevX=P.x;b.prevY=P.y;
 }
 // ---- offence and spacing
 function plan(b,ctx,adv){
  const P=g.P,E=ctx.E,out={move:0,act:null,dir:0,tgt:null,reserve:16,need:0};
  // counter right after a perfect dodge if an enemy is on that side
  if(P.counterT>0&&P.state!=='counter'&&E.some(e=>{const d=e.x-P.x;return Math.abs(d)<60||(Math.abs(d)<230&&sgn(d)===sgn(P.lastAtkX-P.x));})){out.act='counter';}
  let tgt=null,bd=1e9;for(const e of E){const d=Math.abs(e.x-P.x)-(e.y<GR-120&&e.type!=='bat'?60:0);if(d<bd){bd=d;tgt=e;}}
  if(!tgt||Math.abs(tgt.x-P.x)>900){out.move=adv?adv():0;return out;}
  out.tgt=tgt;
  const dx=tgt.x-P.x,ad=Math.abs(dx),dir=sgn(dx)||P.face,hw=halfW(tgt),bossy=isBossy(tgt),air=tgt.y<GR-60;
  out.dir=dir;
  const reach=hw+92;
  let safe=9;for(const e of E){const d=Math.abs(e.x-P.x)-halfW(e);if(d<reachOf(e)+40)safe=Math.min(safe,pn(b,e));}
  const R=(bossy?20:16)+(tgt.phase===2?8:0)+(E.filter(e=>Math.abs(e.x-P.x)<300).length>2?8:0);out.reserve=R;
  const actionable=['idle','run','jump'].includes(P.state);
  const lowHp=P.hp<P.maxHp*.5||P.hp<42;
  // spirits
  const sp=ctx.spirit,own=owned(),soul=P.soul||0;
  const inRange=k=>{const onG=tgt.y>=GR-120;if(k===1)return ad<=340&&onG;if(k===2)return ad<=600;if(k===3)return onG&&ad<=380;return ad<=300;};
  let pref=sp;if(own.length>1){if(own.includes(2)&&air)pref=2;else if(bossy&&own.includes(1))pref=1;else if(E.filter(e=>Math.abs(e.x-P.x)<400).length>=3&&own.includes(3))pref=3;else if(own.includes(1))pref=1;}
  out.spiritOk=soul>=100&&sp&&inRange(sp);
  if(out.act)return out;
  if(out.spiritOk&&actionable&&P.ground){out.act='spirit';out.move=0;return out;}
  if(soul<100&&own.length>1&&pref!==sp&&actionable&&P.ground&&b.cycleCd<=0&&safe>.4){out.act='cycle';}
  // 定身術: knock the crane out of the sky; freeze bosses (or a brute about to slam) when there is room to exploit it
  if(P.spellCd<=0&&actionable&&!out.act&&!(g.run&&g.run.trial&&g.run.trial.nospell)){ // 今日試煉 詞條 無定身術: no spell
   if(tgt.type==='crane'&&tgt.y<GR-100&&ad<500)out.act='spell';
   else if(bossy&&tgt.frozen<=0&&ad<240&&!/intro|stagger|landed|roar|dying/.test(tgt.state)&&(P.st>=45||lowHp))out.act='spell';
   else if(tgt.type==='brute'&&tgt.state==='raise'&&ad<240)out.act='spell';
  }
  if(P.cloneCd<=0&&actionable&&!out.act&&((bossy&&ad<350&&tgt.state!=='intro')||E.filter(e=>Math.abs(e.x-P.x)<350).length>=3))out.act='clone';
  if(out.act){out.move=0;return out;}
  // heal when nothing can reach in time
  if(lowHp&&P.gourd>0&&P.ground&&actionable&&b.healCd<=0&&P.hp<P.maxHp&&safe>=.95&&!b.waiting&&!g.proj.some(p=>p.kind==='rain'||p.kind==='pillar'||p.kind==='wave')){out.act='heal';out.need=.95;return out;}
  // spacing
  const low=P.exhaust||P.st<R+(bossy?10:4);
  const Lw=ctx.L,Rw=ctx.R,backRoom=dir>0?P.x-Lw:Rw-P.x;
  if((low&&safe<1.2)||(lowHp&&P.gourd>0&&safe<.95)){out.move=(ad<320&&backRoom>70)?-dir:0;if(tgt.type==='archer')out.move=dir;}
  else if(ad>reach-12)out.move=dir;
  else out.move=0;
  if(ad<18)out.move=0;
  if(tgt.type==='archer'&&ad>reach-12)out.move=dir;
  // attacks
  if(ad>reach+15||low&&!(P.state==='attack'))return out;
  if(air){ // bats (and unknown fliers): jump and swing; a crane up in the sky is left alone until it dives
   if(tgt.type==='crane'){out.move=ad<200?-dir:0;return out;}
   if(tgt.type==='parasol'){out.move=0;return out;} // rising to dive: the threat model moves the bot off the strike ring
   if(P.ground&&actionable&&ad<150&&safe>.5){out.act='jump';out.jumpCheck=true;}
   else if(!P.ground&&P.state==='jump'&&ad<150){out.act='attack';}
   return out;}
  const facingGuard=tgt.type==='shield'&&tgt.frozen<=0&&['guard','wind','idle'].includes(tgt.state)&&sgn(P.x-tgt.x)===tgt.face;
  const spun=tgt.type==='parasol'&&tgt.frozen<=0&&tgt.state==='spin'&&!tgt.torn; // light blows glance off the spinning canopy (傘擋)
  const armoured=(tgt.type==='beetle'&&tgt.shell>0&&tgt.state!=='stagger')||(tgt.type==='pine'&&tgt.frozen<=0); // light blows: ×0.2 / no flinch
  if(P.state==='attack'){const c=P.combo|0;
   if(c<3&&!P.queued&&P.t>ATK_HS[c]*.5){const left=ATK_DUR[c]-P.t,nx=c+1;
    if(!facingGuard&&!spun&&P.st-ATK_ST[nx]>=R&&safe>=left+(nx===3?.5:.27))out.act='attack';}
   return out;}
  if(!actionable||!P.ground)return out;
  const canHeavy=P.st>=14+(bossy?8:0);
  const rainy=E.some(e=>/meteor|storm|sky/.test(e.state)||(e.state==='howl'&&!e.howled))||g.proj.some(p=>p.kind==='rain'||p.kind==='pillar');
  if(facingGuard||spun){if(canHeavy&&safe>=.85&&!rainy){out.act='heavy';out.charge=.2;out.need=.85;}return out;}
  if(armoured&&canHeavy&&safe>=.85&&!rainy){out.act='heavy';out.charge=.2;out.need=.85;return out;}
  if(P.focus>=1&&canHeavy&&safe>=.95&&!rainy){out.act='heavy';out.charge=clamp(safe-.75,.15,.45);out.need=out.charge+.65;return out;}
  if(P.st-ATK_ST[0]>=R&&safe>=(bossy?.3:.26)){out.act='attack';out.need=.3;}
  return out;
 }
 window.__bot={newBrain};
}

// ---------------------------------------------------------------- run loops (in page)
function storyRuns({d,N,SKILL,PRI,NG,SECR}){
 const g=__game,out=[];
 if(g.tutorialOff)g.tutorialOff(); // no 新手教學 for the scripted player (it survives the localStorage.clear() below)
 // ng=N: each sample first plays the journey N times (upgrades and 靈蘊 carry over like a player's save), then goes back to the
 // title and picks 繼續旅程, so the measured run is the (N+1)周目 with whatever the earlier cycles bought.
 const toNext=()=>{for(let k=0;k<60*40&&g.mode!=='title';k++){g.step(1/60);if(k%20===0){g.press('start');g.release('start');}}
  if(g.mode!=='title')return false;g.press('start');g.release('start');for(let k=0;k<30;k++)g.step(1/60);return g.mode==='play';};
 for(let r=0;r<N;r++){
  try{localStorage.clear();}catch(e){}
  if(SECR)g.secForget();
  g.press('start');g.release('start');g.newRun(d);
  let res=null;
  for(let c=0;c<=(NG||0);c++){res=cycle();if(!res.won)break;if(c<(NG||0)&&!toNext()){res.won=false;res.fail='ng-continue';break;}}
  if(NG&&g.run&&res.won&&g.run.ng<NG)res.fail='ng '+g.run.ng;
  out.push(res);
 }
 return out;
 function cycle(){
  const b=__bot.newBrain(SKILL);
  let t=0,deaths={1:0,2:0,3:0},bossDeaths={1:0,2:0,3:0},subDeaths={1:0,2:0,3:0},fail=null,shopped={},stuckT=0,lastX=0,steps=0;
  // per chapter: hits / damage taken on the stage and in the boss arena, time spent in boss fights (all attempts) and in the winning one
  const M={};for(const c of [1,2,3])M[c]={sh:0,sd:0,bh:0,bd:0,bt:0,bw:0,cur:0,uh:0,ud:0,ut:0,uw:0,ucur:0}; // u*: the 頭目 fight (12d)
  let pP=null,pHp=0;
  const track=()=>{const P=g.P,c=g.worldCh,m=M[c];if(!m)return;
   const su=g.sub,subOn=!!(su&&su.on);
   if(P&&P===pP&&P.hp<pHp){if(g.bossStarted){m.bh++;m.bd+=pHp-P.hp;}else if(subOn){m.uh++;m.ud+=pHp-P.hp;}else{m.sh++;m.sd+=pHp-P.hp;}}
   if(subOn&&g.mode==='play'){m.ut+=dt;m.ucur+=dt;}else if(m.ucur>0){if(g.mode!=='dead'&&su&&su.e&&su.e.dead)m.uw=m.ucur;m.ucur=0;}
   pP=P;pHp=P?P.hp:0;
   if(g.bossStarted&&g.mode==='play'){m.bt+=dt;m.cur+=dt;}
   if(g.mode==='clear'||g.mode==='win'){if(m.cur>0){m.bw=m.cur;m.cur=0;}}else if(g.mode==='dead'||!g.bossStarted)m.cur=0;};
  const dt=1/60;
  // 秘境 (secrets=1): where to walk (null: the usual road goal) and a short scripted input sequence (macro) at an entrance
  const SX={in:0,clr:0,got:0,die:0,t:0,giveUp:{},tries:{}};let mac=null;
  const secGoal=()=>{if(!SECR)return null;const S=g.sec;if(!S)return null;
   if(S.in){const R=S.room,SR=g.SEC_ROOM;if(!R)return null;if(!R.cleared)return R.woke?null:SR.wake+160;if(R.orb)return R.orb.x;return SR.door;}
   const s=S.site;if(s&&s.kind==='ledge'&&g.P.plat)return 400;   // back out of the cliff cave: walk off the shelf to the left (walking right goes in again)
   if(!s||g.bossStarted||((S.done>>s.ch)&1)||SX.giveUp[s.ch])return null;return s.kind==='ledge'?330:s.kind==='wall'&&!s.open?s.x-78:s.x;};
  const secStep=()=>{const S=g.sec,P=g.P;if(!S)return false;
   if(S.tr){b.releaseAll();g.step(dt);return true;}
   if(S.in){SX.t+=dt;const R=S.room;if(R&&R.cleared&&!R.orb&&S.prompt&&S.prompt.k==='out'){b.releaseAll();g.press('interact');g.release('interact');g.step(dt);return true;}return false;}
   if(mac){const m=mac[0];if(m.f)m.f();m.n=(m.n||m.w||1)-1;if(m.n<=0)mac.shift();if(!mac.length)mac=null;g.step(dt);return true;}
   const s=S.site,goal=secGoal(),stopWalk=()=>{if(SX.walk){g.release(SX.walk);SX.walk=null;}};
   if(!s||goal==null){stopWalk();return false;}
   const near=d=>g.enemies.some(e=>!e.dead&&e.state!=='dying'&&!e.held&&e.state!=='lair'&&Math.abs(e.x-P.x)<d);
   // the brain chases whatever foe is within reach and can drift far past an entrance: walk back by hand when nothing is close
   if(Math.abs(P.x-goal)>12){if(near(300)||!['idle','run'].includes(P.state)){stopWalk();return false;}
    const k=goal<P.x?'left':'right';if(SX.walk!==k){b.releaseAll();stopWalk();g.press(k);SX.walk=k;}g.step(dt);return true;}
   stopWalk();
   if(!P.ground||!['idle','run'].includes(P.state))return false;
   if(near(420))return false;
   const n=SX.tries[s.ch]=(SX.tries[s.ch]||0)+1;if(n>40){SX.giveUp[s.ch]=1;return false;}
   b.releaseAll();const pr=(k,w)=>({f:()=>g.press(k),w:w||1}),rl=(k,w)=>({f:()=>g.release(k),w:w||1}),wt=w=>({w});
   if(s.kind==='wall'&&!s.open){mac=[pr('right',2),rl('right',2),pr('attack',1),rl('attack',13),pr('attack',1),rl('attack',8),pr('heavy',3),rl('heavy',60)];}
   else if(S.prompt){mac=[pr('interact',1),rl('interact',2)];}
   else if(s.kind==='fall'){mac=[wt(30)];}
   else if(s.kind==='ledge'){mac=[pr('jump',4),rl('jump',50),pr('jump',1),pr('right',5),rl('jump',60),rl('right',2)];}
   g.step(dt);return true;};
  const adv=()=>{const sg=secGoal();if(sg!=null){const P=g.P;return Math.abs(sg-P.x)<10?0:Math.sign(sg-P.x);}
   const P=g.P;const goal=!g.bossStarted?(shopped[g.worldCh+'s']?g.BOSS_TRIGGER+80:g.SHRINE_X):P.x;if(!shopped[g.worldCh+'s']&&Math.abs(P.x-g.SHRINE_X)<50&&!g.bossStarted)return 0;return Math.abs(goal-P.x)<10?0:Math.sign(goal-P.x);};
  while(steps<60*60*20){
   steps++;t+=dt;
   b.observe();track();
   const P=g.P,m=g.mode;
   if(m==='win')break;
   if(m==='story'){b.tick(dt);g.press('start');g.release('start');g.step(dt);continue;}
   if(m==='dead'){mac=null;if(SX.walk){g.release(SX.walk);SX.walk=null;}b.tick(dt);if(g.deadT>1.3){if(SECR&&g.sec.in)SX.die++;deaths[g.worldCh]++;if(g.bossStarted)bossDeaths[g.worldCh]++;else if(g.sub&&g.sub.on)subDeaths[g.worldCh]++;g.press('start');g.release('start');}g.step(dt);if(deaths[1]+deaths[2]+deaths[3]>40){fail='deaths';break;}continue;}
   if(m==='clear'){b.tick(dt);g.step(dt);if(steps%30===0){g.press('start');g.release('start');}continue;}
   if(g.shopOpen){b.tick(dt);
    // the 秘境 relics it has, best for this player first (it never throws 收招, so 刻字刀 comes last): 舊蒲團, 福德印, 刻字刀
    if(SECR){const r0=g.relic,want=['mat','seal','knife'].filter(id=>r0.got.includes(id)).slice(0,r0.slots);for(const id of r0.eq)if(!want.includes(id))g.relicToggle(id);for(const id of want)if(!g.relic.eq.includes(id))g.relicToggle(id);}
    let bought=true;while(bought){bought=false;for(const i of PRI){const it=g.UPG[i];const lv=g.run.up[it.id]||0;const c=Math.round(it.cost*(1+lv*.8));if(lv<it.max&&g.run.ess>=c){g.buy(i);bought=true;break;}}}
    g.closeShop();b.forget();g.step(dt);continue;}
   const E=g.enemies.filter(e=>!e.dead&&e.state!=='dying'&&!e.held&&e.state!=='lair');
   if(!g.bossStarted&&Math.abs(P.x-g.SHRINE_X)<50&&!shopped[g.worldCh+'s']&&E.every(e=>Math.abs(e.x-P.x)>500)&&['idle','run'].includes(P.state)){shopped[g.worldCh+'s']=1;b.releaseAll();g.openShop(1);g.step(dt);continue;}
   if(SECR&&m==='play'){const S=g.sec,was=SX.st;SX.st=S.in?(S.room&&S.room.cleared?2:1):0;if(SX.st===1&&!was)SX.in++;if(SX.st===2&&was===1)SX.clr++;if(secStep())continue;}
   b.tick(dt,adv);
   if(steps%300===0){if(Math.abs(P.x-lastX)<5&&E.length===0&&!g.bossStarted)stuckT++;else stuckT=0;lastX=P.x;if(stuckT>6){fail='stuck@'+Math.round(P.x);break;}}
   g.step(dt);
  }
  b.releaseAll();
  return {hits:b.hits,shits:b.shits,won:g.mode==='win',fail:fail||(g.mode!=='win'?'timeout'+(SECR?'@ch'+g.worldCh+':'+Math.round(g.P.x)+(g.sec.in?' in '+JSON.stringify(g.sec.room&&{w:g.sec.room.woke,c:g.sec.room.cleared,o:!!g.sec.room.orb,e:g.enemies.filter(e=>!e.dead).map(e=>e.type+':'+Math.round(e.x)+':'+e.state)}):' '+JSON.stringify(g.sec.site&&{k:g.sec.site.kind,o:g.sec.site.open,t:SX.tries[g.sec.site.ch]})+' mode '+g.mode+' st '+g.P.state+' y '+Math.round(g.P.y)):''):null),t:Math.round(t),deaths:deaths[1]+deaths[2]+deaths[3],d1:deaths[1],d2:deaths[2],d3:deaths[3],bd1:bossDeaths[1],bd2:bossDeaths[2],bd3:bossDeaths[3],ud1:subDeaths[1],ud2:subDeaths[2],ud3:subDeaths[3],uhits:b.uhits,
   ups:Object.values(g.run?g.run.up:{}).reduce((a,c)=>a+c,0),sec:SECR?{in:SX.in,clr:SX.clr,die:SX.die,t:Math.round(SX.t),skip:Object.keys(SX.giveUp).join(''),got:g.relic.got.filter(id=>['knife','mat','seal'].includes(id)).length,eq:g.relic.eq.join('+')}:null,ess:g.run?g.run.ess:0,ch:g.worldCh,ng:g.run?g.run.ng||0:0,stats:b.stats,errs:[...b.errs],M};
 }
}
// Pick a Boss 挑戰 entry through the title menu (fresh page: menu cursor on 開始旅程, rush cursor on the first boss, difficulty 修行).
function rushEnter({c,d,ng}){
 const g=__game,tap=k=>{g.press(k);g.release(k);};
 if(g.mode!=='title')return{ok:false,why:'not on title ('+g.mode+')'};
 for(let i=0;i<8&&g.titleSub!=='rush';i++){if(g.titleSub!=='main')tap('dodge');tap('down');tap('start');}
 if(g.titleSub!=='rush')return{ok:false,why:'rush menu not found'};
 if(ng){tap('heavy');if(!g.rushRec||g.rushRec.ng!==1)return{ok:false,why:'二周目 switch did not turn on'};} // on the first card, before moving (心猿 refuses the switch)
 if(c==='g')tap('left');else for(let i=1;i<c;i++)tap('right');
 if(d===0)tap('up');else if(d===2)tap('down');
 tap('start');
 const r=g.run;
 if(g.mode!=='play'||!r||!r.rush)return{ok:false,why:'challenge did not start'};
 if(r.diff!==d)return{ok:false,why:'difficulty '+r.diff+' instead of '+d};
 if(c==='g'?!r.gauntlet:(r.gauntlet||r.ch!==c))return{ok:false,why:'menu has no boss '+c+' (got '+(r.gauntlet?'gauntlet':'boss '+r.ch)+')'};
 if(ng&&c!==4&&!r.rushNg)return{ok:false,why:'challenge started without its 二周目 form'};
 if(r.ng)return{ok:false,why:'run.ng='+r.ng+' in Boss 挑戰'};
 return{ok:true,boss:g.boss?g.boss.type:'?',ng:!!r.rushNg};
}
// 今日試煉: force the date, open the Boss 挑戰 menu and step right past 三王連戰 to the trial entry
function trialEnter({date}){
 const g=__game,tap=k=>{g.press(k);g.release(k);};
 if(g.mode!=='title')return{ok:false,why:'not on title ('+g.mode+')'};
 g.trialDate=date;
 for(let i=0;i<8&&g.titleSub!=='rush';i++){if(g.titleSub!=='main')tap('dodge');tap('down');tap('start');}
 if(g.titleSub!=='rush')return{ok:false,why:'rush menu not found'};
 for(let i=0;i<6&&g.rushSel!==5;i++)tap('right');
 if(g.rushSel!==5)return{ok:false,why:'no 今日試煉 entry in the rush menu'};
 tap('start');
 const r=g.run;
 if(g.mode!=='play'||!r||!r.rush||!r.trial)return{ok:false,why:'trial did not start'};
 if(r.trial.date!==date)return{ok:false,why:'trial date '+r.trial.date+' instead of '+date};
 return{ok:true,boss:g.boss?g.boss.type:'?',mods:r.trial.mods.join('+'),diff:r.diff};
}
function rushRuns({N,SKILL,gauntlet}){
 const g=__game,out=[],dt=1/60,LIMIT=60*60*(gauntlet?15:5);
 for(let r=0;r<N;r++){
  if(r>0){ // retry from the result screen like a player (start after the delay)
   let k=0;while(g.mode!=='play'&&k++<600){g.step(dt);if(k%20===0){g.press('start');g.release('start');}}
   if(g.mode!=='play'){out.push({err:'could not restart ('+g.mode+')'});break;}}
  const b=__bot.newBrain(SKILL);let steps=0,maxCh=g.run.ch;const bst={};let ps='',pt=0,starts={};
  while(steps<LIMIT&&g.mode==='play'){steps++;b.observe();b.tick(dt,()=>g.boss&&!g.boss.dead?Math.sign(g.boss.x-g.P.x):0);
   const bs=g.boss;if(bs){const k=bs.state+(bs.frozen>0?'(frozen)':'');bst[k]=(bst[k]||0)+dt;if(bs.state!==ps||bs.t<pt)starts[bs.state]=(starts[bs.state]||0)+1;ps=bs.state;pt=bs.t;}
   g.step(dt);if(g.run.ch>maxCh)maxCh=g.run.ch;}
  b.observe();
  const bs=g.boss,won=g.mode==='win';
  const rr=won&&g.rushRes?g.rushRes:null;
  out.push({won,fail:won?null:g.mode==='dead'?'dead':'timeout',t:Math.round((g.run.elapsed||0)*10)/10,taken:g.run.stats.taken||0,perfect:g.run.stats.perfect||0,grade:rr?rr.G.g:-1,pts:rr?rr.G.tot:0,
   gsp:rr?rr.G.sp:0,ghp:rr?rr.G.hp:0,gpp:rr?rr.G.pp:0,hp:g.P?Math.round(g.P.hp/g.P.maxHp*100):0,
   bossHp:bs?Math.round(Math.max(0,bs.hp)/bs.maxHp*100):-1,bossType:bs?bs.type:'?',stage:maxCh,hits:b.hits,stats:b.stats,errs:[...b.errs],bst,starts});
  b.releaseAll();
  if(!won&&g.mode==='play')break; // timed out mid-fight: there is no result screen to retry from, so stop this boss here
 }
 return out;
}

// 百妖擂台: pick it in the title menu (by its label), then the difficulty on its own menu, like a player
function ringEnter({d}){
 const g=__game,tap=k=>{g.press(k);g.release(k);};
 if(g.mode!=='title')return{ok:false,why:'not on title ('+g.mode+')'};
 const idx=(g.mainLabels||[]).findIndex(l=>l.startsWith('百妖擂台'));if(idx<0)return{ok:false,why:'no 百妖擂台 in the title menu'};
 for(let i=0;i<10&&g.titleSel!==idx;i++)tap('down');tap('start');
 if(g.titleSub!=='ring')return{ok:false,why:'arena menu did not open'};
 for(let i=0;i<3&&g.diffSel!==d;i++)tap('right');tap('start');
 const r=g.run;if(g.mode!=='play'||!r||!r.ring)return{ok:false,why:'arena did not start'};
 if(r.diff!==d)return{ok:false,why:'difficulty '+r.diff+' instead of '+d};
 if(r.ng||r.rush)return{ok:false,why:'arena run carries ng/rush flags'};
 return{ok:true};
}
function ringRuns({N,SKILL,WAVES,PRI}){
 const g=__game,out=[],dt=1/60,tap=k=>{g.press(k);g.release(k);},LIMIT=60*60*90;
 for(let r=0;r<N;r++){
  if(r>0){ // 再戰 from the result screen, or 開始 on the arena menu after a capped run
   let k=0;while(g.mode!=='play'&&k++<900){g.step(dt);if(k%20===0)tap('start');}
   if(g.mode!=='play'||!g.ring){out.push({err:'could not restart ('+g.mode+')'});break;}}
  const b=__bot.newBrain(SKILL),picks=[];let steps=0,capped=false,waveT=[],w0=0,t0=0;
  const near=()=>{let best=null,bd=1e9;for(const e of g.enemies)if(!e.dead&&e.state!=='dying'){const d=Math.abs(e.x-g.P.x);if(d<bd){bd=d;best=e;}}
   if(best)return Math.sign(best.x-g.P.x)||0;const c=(g.arena.l+g.arena.r)/2;return Math.abs(c-g.P.x)>40?Math.sign(c-g.P.x):0;};
  while(steps<LIMIT&&g.mode==='play'){steps++;
   const R=g.ring;
   if(g.ringPick){b.releaseAll();const K=g.ringPick;if(K.t<.7){g.step(dt);continue;}   // the screen ignores 確定 for 0.6 s
    let best=0,bi=99;K.opts.forEach((id,i)=>{const k=PRI.indexOf(id);if(k>=0&&k<bi){bi=k;best=i;}});
    for(let i=0;i<5&&g.ringPick.sel!==best;i++)tap('right');picks.push(K.opts[best]);tap('start');
    if(g.ringPick){out.push({err:'加持 choice did not close'});return out;}
    g.step(dt);continue;}
   if(R.cleared>w0){waveT.push(g.run.elapsed-t0);t0=g.run.elapsed;w0=R.cleared;}
   if(R.cleared>=WAVES){capped=true;break;}
   b.observe();b.tick(dt,near);g.step(dt);}
  b.observe();b.releaseAll();
  const R=g.ring,dead=g.mode==='dead';
  out.push({wave:R.wave,cleared:R.cleared,t:Math.round(g.run.elapsed),kills:R.kills,score:R.score,boss:R.bossKills,taken:g.run.stats.taken||0,perfect:g.run.stats.perfect||0,
   capped,dead,fail:capped||dead?null:'timeout',picks,waveT,hits:b.hits,stats:b.stats,errs:[...b.errs],resW:g.ringRes?g.ringRes.w:-1});
  if(!dead){ // capped (or timed out): 結束本場 from the pause menu, which settles the record and returns to the arena menu
   tap('pause');tap('down');tap('down');tap('start');
   if(g.mode!=='title'||g.titleSub!=='ring'){out.push({err:'pause → 結束本場 did not return to the arena menu'});break;}
   out[out.length-1].resW=g.ringRes?g.ringRes.w:-1;}
 }
 return out;
}

// ---------------------------------------------------------------- node side
const avgOf=(res,k)=>(res.reduce((a,r)=>a+r[k],0)/Math.max(1,res.length)).toFixed(1);
const SPN={1:'狼',2:'鶴',3:'岩'};
function spiritSummary(res){
 const tot={};let spell=0,clone=0,counter=0;
 res.forEach(r=>{Object.entries(r.stats.spirit).forEach(([k,v])=>tot[k]=(tot[k]||0)+v);spell+=r.stats.spell;clone+=r.stats.clone;counter+=r.stats.counter;});
 const n=Math.max(1,res.length),all=Object.values(tot).reduce((a,c)=>a+c,0);
 const per=Object.keys(tot).sort().map(k=>(SPN[k]||k)+' '+(tot[k]/n).toFixed(1)).join(', ');
 return `spirit ${(all/n).toFixed(1)}${per?' ('+per+')':''}  spell ${(spell/n).toFixed(1)}  clone ${(clone/n).toFixed(1)}  counters ${(counter/n).toFixed(1)}`;
}
function stageLine(res){const agg={};res.forEach(r=>Object.entries(r.shits||{}).forEach(([k,v])=>agg[k]=(agg[k]||0)+v));const tot=Object.values(agg).reduce((a,c)=>a+c,0)||1;
 return 'STAGE HITS '+Math.round(tot)+' total: '+Object.entries(agg).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>k+' '+Math.round(v/tot*100)+'%').join(', ');}
function subLine(res){const agg={};res.forEach(r=>Object.entries(r.uhits||{}).forEach(([k,v])=>agg[k]=(agg[k]||0)+v));const tot=Object.values(agg).reduce((a,c)=>a+c,0);
 return '頭目 HITS '+tot+' total'+(tot?': '+Object.entries(agg).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+Math.round(v/tot*100)+'%').join(', '):'');}
function hitsLine(res){const agg={};res.forEach(r=>Object.entries(r.hits||{}).forEach(([k,v])=>agg[k]=(agg[k]||0)+v));return 'HITS '+JSON.stringify(Object.entries(agg).sort((a,b)=>b[1]-a[1]).slice(0,14));}
async function freshPage(b,errs){
 const pg=await b.newPage({viewport:{width:960,height:540}});
 pg.on('pageerror',e=>errs.push(e.message+' @'+(e.stack||'').split('\n')[1]));
 await pg.goto(URL);await pg.evaluate(()=>{try{localStorage.clear();localStorage.setItem('gunpo-ach',JSON.stringify({u:['journey'],c:0,s:0}));}catch(e){}}); // unlock the secret 4th rush boss
 await pg.reload();await pg.waitForTimeout(800);
 await pg.evaluate(()=>__game.halt());
 await pg.evaluate(installBot,{generic:GENERIC,miss:MISS});
 if(SECR)await pg.evaluate(()=>{window.__bot.secrets=true;});
 return pg;
}
(async()=>{
 const b=await chromium.launch();const errs=[],botErrs=new Set();
 console.log(`runs ${N}  jitter ${SKILL}${MISS?'  miss '+MISS:''}${SECR?'  with 秘境':''}${NG?'  story at '+(NG+1)+'周目 (ng='+NG+')':''}`);
 if(STORY){
  const pg=await freshPage(b,errs);
  for(const d of DIFFS){
   const res=await pg.evaluate(storyRuns,{d,N,SKILL,PRI,NG,SECR});
   res.forEach(r=>r.errs.forEach(e=>botErrs.add(e)));
   const w=res.filter(r=>r.won).length,avg=k=>avgOf(res,k);
   console.log(hitsLine(res));
   console.log(stageLine(res));
   console.log(subLine(res));
   const mAvg=(c,k)=>(res.reduce((a,r)=>a+r.M[c][k],0)/Math.max(1,res.length));
   console.log('  per ch: '+[1,2,3].map(c=>`ch${c} stage hits ${mAvg(c,'sh').toFixed(1)} (dmg ${mAvg(c,'sd').toFixed(0)}) | boss hits ${mAvg(c,'bh').toFixed(1)} (dmg ${mAvg(c,'bd').toFixed(0)}) fight ${mAvg(c,'bw').toFixed(1)}s (all tries ${mAvg(c,'bt').toFixed(1)}s)`).join('  ;  ')+`  heals ${avgOf(res.map(r=>({h:r.stats.heal})),'h')}`);
   console.log('  頭目: '+[1,2,3].map(c=>`ch${c} hits ${mAvg(c,'uh').toFixed(1)} (dmg ${mAvg(c,'ud').toFixed(0)}) fight ${mAvg(c,'uw').toFixed(1)}s (all tries ${mAvg(c,'ut').toFixed(1)}s) deaths ${avgOf(res,'ud'+c)}`).join('  ;  '));
   if(SECR)console.log('  秘境: entered '+avgOf(res.map(r=>r.sec),'in')+' / cleared '+avgOf(res.map(r=>r.sec),'clr')+' per run, 法寶 got '+avgOf(res.map(r=>r.sec),'got')+' / 3, deaths inside '+avgOf(res.map(r=>r.sec),'die')+', time inside '+avgOf(res.map(r=>r.sec),'t')+'s, worn at the end: '+[...new Set(res.map(r=>r.sec.eq||'—'))].join(' | ')+(res.some(r=>r.sec.skip)?'  given up: ch '+res.map(r=>r.sec.skip).filter(Boolean).join(','):''));
   console.log(`diff ${d}: win ${w}/${res.length}  avgTime ${avg('t')}s  deaths ${avg('deaths')} (ch1 ${avg('d1')}, ch2 ${avg('d2')}, ch3 ${avg('d3')}; boss1 ${avg('bd1')}, boss2 ${avg('bd2')}, boss3 ${avg('bd3')})  ups ${avg('ups')}  ${spiritSummary(res)}  fails:`,[...new Set(res.filter(r=>r.fail).map(r=>r.fail))].join(','));
  }
  await pg.close();
 }
 if(RUSH){
  for(const c0 of RUSH){const c=c0==='g'?'g':parseInt(c0,10);
   if(c!=='g'&&!(c>=1))continue;
   for(const d of DIFFS){
    const pg=await freshPage(b,errs);
    const ent=await pg.evaluate(rushEnter,{c,d,ng:RUSHNG});
    if(!ent.ok){console.log(`rush ${c0} diff ${d}: skipped — ${ent.why}`);await pg.close();continue;}
    const res=await pg.evaluate(rushRuns,{N,SKILL,gauntlet:c==='g'});
    await pg.close();
    const bad=res.filter(r=>r.err);bad.forEach(r=>console.log('  ',r.err));
    const ok=res.filter(r=>!r.err);ok.forEach(r=>r.errs.forEach(e=>botErrs.add(e)));
    const wins=ok.filter(r=>r.won),avgW=k=>wins.length?avgOf(wins,k):'-';
    const lost=ok.filter(r=>!r.won);
    console.log(hitsLine(ok));
    if(kv.states==='1'){const agg={},st={};ok.forEach(r=>{for(const k in r.bst)agg[k]=(agg[k]||0)+r.bst[k];for(const k in r.starts)st[k]=(st[k]||0)+r.starts[k];});const tot=Object.values(agg).reduce((a,c)=>a+c,0)||1,n=Math.max(1,ok.length);
     console.log('  boss states (share of time, starts/fight): '+Object.entries(agg).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+Math.round(v/tot*100)+'%'+(st[k]?' x'+(st[k]/n).toFixed(1):'')).join(', '));}
    const GN=['下','中','上','上上'],gc=[0,0,0,0];wins.forEach(r=>{if(r.grade>=0)gc[r.grade]++;});
    console.log(`rush ${c0} (${ent.boss}${ent.ng?' 二周目':''}) diff ${d}: win ${wins.length}/${ok.length}  winTime ${avgW('t')}s  hitsTaken ${avgOf(ok,'taken')}  hpLeft ${avgW('hp')}%  bossHpOnLoss ${lost.length?avgOf(lost,'bossHp')+'%':'-'}${c==='g'?'  stage '+avgOf(ok,'stage'):''}  ${spiritSummary(ok)}  fails:`,[...new Set(ok.filter(r=>r.fail).map(r=>r.fail))].join(','));
    if(wins.length)console.log(`  評等 ${[3,2,1,0].map(i=>GN[i]+' '+gc[i]).join(' · ')}  points ${avgW('pts')} (速 ${avgW('gsp')} 穩 ${avgW('ghp')} 巧 ${avgW('gpp')})  識破 ${avgW('perfect')}`);
   }
  }
 }
 if(TRIAL){
  for(const date of TRIAL){
   const pg=await freshPage(b,errs);
   const ent=await pg.evaluate(trialEnter,{date});
   if(!ent.ok){console.log(`trial ${date}: skipped — ${ent.why}`);await pg.close();continue;}
   const res=await pg.evaluate(rushRuns,{N,SKILL,gauntlet:false});
   const rec=await pg.evaluate(dd=>{const r=__game.trialRec[dd];return r?{t:r.t,g:r.g,w:r.w,a:r.a}:null;},date);
   await pg.close();
   res.filter(r=>r.err).forEach(r=>console.log('  ',r.err));
   const ok=res.filter(r=>!r.err);ok.forEach(r=>r.errs.forEach(e=>botErrs.add(e)));
   const wins=ok.filter(r=>r.won),avgW=k=>wins.length?avgOf(wins,k):'-',lost=ok.filter(r=>!r.won);
   console.log(hitsLine(ok));
   console.log(`trial ${date} (${ent.boss} · ${ent.mods}) diff ${ent.diff}: win ${wins.length}/${ok.length}  winTime ${avgW('t')}s  hitsTaken ${avgOf(ok,'taken')}  hpLeft ${avgW('hp')}%  bossHpOnLoss ${lost.length?avgOf(lost,'bossHp')+'%':'-'}  ${spiritSummary(ok)}  fails:`,[...new Set(ok.filter(r=>r.fail).map(r=>r.fail))].join(','));
   console.log(`  record ${rec?'best '+(rec.t?rec.t.toFixed(1)+'s':'-')+' grade '+rec.g+' wins '+rec.w+' / '+rec.a:'none'}`);
  }
 }
 if(ARENA){
  for(const d of DIFFS){
   const pg=await freshPage(b,errs);
   const ent=await pg.evaluate(ringEnter,{d});
   if(!ent.ok){console.log(`arena diff ${d}: skipped — ${ent.why}`);await pg.close();continue;}
   const res=await pg.evaluate(ringRuns,{N,SKILL,WAVES,PRI:BLESS_PRI});
   const rec=await pg.evaluate(dd=>{const r=__game.ringRec[dd];return r?{w:r.w,s:r.s,a:r.a}:null;},d);
   await pg.close();
   res.filter(r=>r.err).forEach(r=>console.log('  ',r.err));
   const ok=res.filter(r=>!r.err);ok.forEach(r=>r.errs.forEach(e=>botErrs.add(e)));
   if(!ok.length)continue;
   const ws=ok.map(r=>r.cleared),capped=ok.filter(r=>r.capped).length,bad=ok.filter(r=>r.resW!==r.cleared).length;
   const pk={};ok.forEach(r=>r.picks.forEach(id=>pk[id]=(pk[id]||0)+1));
   const wt=[];ok.forEach(r=>r.waveT.forEach((t,i)=>{(wt[i]=wt[i]||[]).push(t);}));
   console.log(hitsLine(ok));
   console.log(`arena diff ${d}: waves cleared avg ${avgOf(ok,'cleared')} (min ${Math.min(...ws)}, max ${Math.max(...ws)}${capped?', '+capped+'/'+ok.length+' reached the cap of '+WAVES:''})  per run [${ws.join(',')}]  time ${avgOf(ok,'t')}s  kills ${avgOf(ok,'kills')}  bosses ${avgOf(ok,'boss')}  score ${avgOf(ok,'score')}  hitsTaken ${avgOf(ok,'taken')}  ${spiritSummary(ok)}  fails:`,[...new Set(ok.filter(r=>r.fail).map(r=>r.fail))].join(','));
   console.log(`  record ${rec?'w '+rec.w+' s '+rec.s+' runs '+rec.a:'none'}${bad?'  (settled waves differ from the run in '+bad+' runs)':''}  wave secs ${wt.slice(0,30).map(a=>Math.round(a.reduce((x,y)=>x+y,0)/a.length)).join(' ')}`);
   console.log('  加持 picks '+Object.entries(pk).sort((a,b)=>b[1]-a[1]).map(([k,v])=>k+' '+v).join(', '));
  }
 }
 console.log('errors',errs.slice(0,5));
 if(botErrs.size)console.log('bot errors',[...botErrs].slice(0,5));
 await b.close();
})();
