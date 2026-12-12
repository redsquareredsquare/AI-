// Hit and wind-up sounds (task 12f), with the audio running:
//   * materials: every enemy type (each 百妖錄 page, 燼星, the 修行場 dummy; the 4 bosses and 3 頭目 by name) resolves to one of the
//     seven materials, every material is used, and a real blow on each enemy of a stage sends that enemy's material to the impact;
//   * offline clips (OfflineAudioContext, dry sfx buses): light / heavy / heavy3 on each material — peak, RMS and spectral centroid
//     are logged; every material differs from every other one, heavier blows are louder and lower, a blocked blow is duller and
//     quieter than a light hit, repeats are not identical, nothing reaches full scale;
//   * the sfx dip under a heavy3 / finisher (and none under a light hit);
//   * signature cues: every 12c boss move, the 怒變 of each boss and every 頭目 move plays its own wind-up (real time, the same
//     voice limits as in play) before its hitbox or blast is live, each of them making sound, and the music dips for it; within
//     one fight no two signatures sound alike;
//   * a long Boss fight (AUDIO_FIGHT s, default 60) of constant blows: the live AudioNode count (Chrome's WebAudio domain, after a
//     forced GC) does not grow, the output never clips, every impact carried the Boss's material.
'use strict';
const H=require('./harness');
const {openAudio,db,METRICS}=require('./audio-lib');
const FIGHT=+(process.env.AUDIO_FIGHT||60);
const MATS=['flesh','feather','stone','wood','clay','spirit','armour'];
// boss chapter, move (bossMove), phase, variant, distance to the player, the signatures it must play
const MOVES=[
  {c:1,m:'cleave',ph:1,v:0,dx:150,sig:['cleave','cleaveGlint'],name:'狼王 沉月斬'},
  {c:1,m:'fang',ph:2,dx:260,sig:['fangTell','fang'],name:'狼王 焚月連牙'},
  {c:2,m:'rings',ph:1,dx:80,sig:['rings','frostRing'],name:'玄鶴 霜環三疊'},
  {c:2,m:'redive',ph:2,dx:200,sig:['redive'],name:'玄鶴 回翔'},
  {c:3,m:'pound',ph:1,dx:120,sig:['pound','fist'],name:'熔山 三連崩拳'},
  {c:3,m:'core',ph:2,dx:170,sig:['core'],name:'熔山 熔心爆'},
  {c:4,m:'thrust',ph:1,v:1,dx:170,sig:['shThrust'],name:'心猿 戳棍・旋棍'},
  {c:4,m:'pole',ph:2,dx:220,sig:['shPole','shDrop'],name:'心猿 立棍・墜'}];
const SUBS={1:'axeman',2:'toad',3:'hanba'},P2={rush:2,slide:2,drain:2};
// the signatures one player hears in one fight, rendered offline and compared pairwise
const GROUPS={狼王:[['cleave'],['cleaveGlint'],['fangTell'],['fang',0],['fang',2],['rage']],玄鶴:[['rings'],['frostRing',0],['frostRing',2],['redive'],['rage']],
  熔山魔君:[['pound'],['fist',0],['fist',2],['core'],['rage']],心猿:[['shThrust',.55],['shPole'],['shDrop'],['rage']],
  斷斧樵:[['axeChop',.62],['axeSweep',.62],['axeLog',.75],['axeCharge',.5],['axeRush']],寒潭蟾:[['toadTongue',.56],['toadLeap',.45],['toadSpit',.6],['toadCroak',.8],['toadSlide',.45]],
  涸河魃:[['hbClaw'],['hbFissure',.6],['hbEmbers',.7],['hbDive',.35],['hbDrain',.9]]};
H.test(async t=>{
  const sleep=H.sleep;
  const pg=await openAudio(t,H,'hits');const ev=(f,a)=>pg.evaluate(f,a);await ev(METRICS);
  // the game is halted and stepped from here on, in real time (6 frames per 0.1 s), so the voice limits work as in play
  await ev(()=>{__game.tutorialOff();__game.halt();
    window.__run=async(secs,fn)=>{for(let i=0;i<secs*60;i++){window.__frame=i;if(fn&&fn(i)===false)break;__game.step(1/60);if(i%6===5)await new Promise(r=>setTimeout(r,100));}};
    // spy: every sfx call (name, arg, sources it started), and every impact's material
    const A=__gameAudio,S=A.sfx,C=window.__ac;window.__log=[];window.__imp=[];
    for(const k of Object.keys(S)){const f=S[k];S[k]=function(a,b){const n0=C.created;const r=f.apply(this,arguments);__log.push({k,a,n:C.created-n0,f:window.__frame|0});if(k==='impact')__imp.push([a,b]);return r;};}});
  const toPlay=async ch=>{await ev(ch=>{__game.newRun(1);__game.run.ch=ch;},ch);
    for(let i=0;i<80&&await ev(()=>__game.mode)!=='play';i++){await t.act(pg,'start');await ev(()=>__run(.12));}return await ev(()=>__game.mode)==='play';};

  t.section('materials');
  const M=await ev(MATS=>{const A=__gameAudio,g=__game,types=g.LORE.map(l=>l.id).filter(id=>id!=='player').concat(['cinder','dummy']);
    const r={},bad=[];for(const ty of types){const m=A.matOf({type:ty,shell:2});r[ty]=m;if(!MATS.includes(m))bad.push(ty+':'+m);}
    return{r,bad,types:types.length,used:[...new Set(Object.values(r))],soft:A.matOf({type:'beetle',shell:0}),unknown:Object.keys(A.MAT).filter(k=>!types.includes(k))};},MATS);
  t.log('  '+Object.entries(M.r).map(([k,v])=>k+'='+v).join(' '));
  t.ok(!M.bad.length&&M.types>=21,'every enemy type ('+M.types+') resolves to a material '+JSON.stringify(M.bad));
  t.ok(['boss','crane','golem','shade','axeman','toad','hanba'].every(k=>MATS.includes(M.r[k])),'the 4 bosses and 3 頭目 are tagged: 狼王 '+M.r.boss+', 玄鶴 '+M.r.crane+', 熔山魔君 '+M.r.golem+', 心猿 '+M.r.shade+', 斷斧樵 '+M.r.axeman+', 寒潭蟾 '+M.r.toad+', 涸河魃 '+M.r.hanba);
  t.ok(MATS.every(m=>M.used.includes(m))&&!M.unknown.length,'all seven materials are in use, no tag for an unknown type '+JSON.stringify(M.unknown));
  t.ok(M.soft==='flesh','a 熔甲蟲 without its shell is soft underneath ('+M.soft+')');
  // a real blow on each enemy of each road
  for(const ch of [1,2,3]){
    t.ok(await toPlay(ch),'chapter '+ch+' in play');
    const R=await ev(()=>{const g=__game,A=__gameAudio;const out=[];const seen=new Set();
      for(const e of g.enemies){if(e.dead||seen.has(e.type))continue;seen.add(e.type);const keep={state:e.state,held:e.held,under:e.under,hp:e.hp};
        e.held=0;if(e.state==='lair'||e.state==='lurk')e.state='idle';e.under=false;e.hp=1e5;e.frozen=0;
        __imp.length=0;g.P.x=e.x-90;g.P.face=1;
        for(let k=0;k<12&&!__imp.length;k++){g.damageEnemy(e,{x:e.x-60,y:e.y-160,w:120,h:160,dmg:1,heavy:k%2===1,breaker:k%2===1,knock:0});}
        out.push({type:e.type,want:A.matOf(e),got:__imp.length?__imp[0][1]:null,kind:__imp.length?__imp[0][0]:null});Object.assign(e,keep);}
      return out;});
    t.log('  ch'+ch+': '+R.map(r=>r.type+'→'+r.got+(r.kind?'('+r.kind+')':'')).join(' '));
    t.ok(R.length>=4&&R.every(r=>r.got===r.want),'chapter '+ch+': a blow on each enemy type plays its material '+JSON.stringify(R.filter(r=>r.got!==r.want)));
    await ev(()=>{__game.enemies.forEach(e=>e.dead=true);});
  }

  t.section('offline clips: light / heavy / heavy3 on each material');
  const O=await ev(async MATS=>{const A=__gameAudio,avg=async(f,n)=>{const s={peak:-999,rms:0,cent:0,centHi:0,len:0};for(let i=0;i<n;i++){const m=__met(await A.offline(.6,f));s.peak=Math.max(s.peak,m.peak);s.rms+=m.rms/n;s.cent+=m.cent/n;s.centHi+=m.centHi/n;s.len+=m.len/n;}
      s.rms=+s.rms.toFixed(1);s.cent=Math.round(s.cent);s.centHi=Math.round(s.centHi);s.len=Math.round(s.len);return s;};
    const r={};for(const k of ['light','heavy','heavy3']){r[k]={none:await avg(S=>S.impact(k,null),6)};for(const m of MATS)r[k][m]=await avg(S=>S.impact(k,m),8);/* 8 renders each: the per-hit pitch / time variation must average out (with 4, clay vs spirit at heavy3 sometimes fell inside 8 %) */}
    r.blocked={};for(const b of ['armour','rage','stone','evade'])r.blocked[b]=await avg(S=>S.blocked(b),3);
    const a=await A.offline(.4,S=>S.impact('light','wood')),b=await A.offline(.4,S=>S.impact('light','wood'));let same=true;for(let i=0;i<a.length;i++)if(a[i]!==b[i]){same=false;break;}
    let pk=0;for(const k of ['light','heavy','heavy3','light4','dsweep','heavy1','heavy2','rise','pound','pierce','counter','clone'])for(const m of [null].concat(MATS)){const d=await A.offline(.8,S=>S.impact(k,m));for(const v of d)pk=Math.max(pk,Math.abs(v));}
    return{r,same,pk};},MATS);
  for(const k of ['light','heavy','heavy3']){t.log('  '+k);for(const m of ['none'].concat(MATS)){const x=O.r[k][m];t.log('    '+(m+'        ').slice(0,8)+' peak '+(x.peak+' dBFS').padEnd(11)+' RMS '+(x.rms+' dBFS').padEnd(11)+' centroid '+String(x.cent).padStart(5)+' Hz   above 250 Hz '+String(x.centHi).padStart(5)+' Hz   length '+x.len+' ms');}}
  t.log('  blocked');for(const b in O.r.blocked){const x=O.r.blocked[b];t.log('    '+(b+'        ').slice(0,8)+' peak '+(x.peak+' dBFS').padEnd(11)+' RMS '+(x.rms+' dBFS').padEnd(11)+' centroid '+String(x.cent).padStart(5)+' Hz   above 250 Hz '+String(x.centHi).padStart(5)+' Hz   length '+x.len+' ms');}
  const differ=(a,b)=>Math.abs(a.centHi-b.centHi)/Math.max(a.centHi,b.centHi)>=.08||Math.abs(a.rms-b.rms)>=1||Math.abs(a.len-b.len)/Math.max(a.len,b.len)>=.25;
  for(const k of ['light','heavy','heavy3']){const same=[];for(let i=0;i<MATS.length;i++){if(!differ(O.r[k][MATS[i]],O.r[k].none))same.push(MATS[i]+'=none');for(let j=i+1;j<MATS.length;j++)if(!differ(O.r[k][MATS[i]],O.r[k][MATS[j]]))same.push(MATS[i]+'='+MATS[j]);}
    t.ok(!same.length,k+': every material sounds different (centroid above 250 Hz ≥ 8% apart, RMS ≥ 1 dB or length ≥ 25%) from the others and from no material '+JSON.stringify(same));}
  t.ok(MATS.concat(['none']).every(m=>O.r.light[m].rms<O.r.heavy[m].rms&&O.r.heavy[m].rms<O.r.heavy3[m].rms&&O.r.heavy3[m].cent<O.r.light[m].cent),'on every material heavy is louder than light and heavy3 louder and lower still');
  const L0=O.r.light.none;t.ok(Object.values(O.r.blocked).every(x=>x.rms<L0.rms)&&['armour','rage','stone'].every(b=>O.r.blocked[b].centHi<L0.centHi*.6),'blocked blows are quieter than a light hit and dull (no crack: centroid above 250 Hz under 60% of a light hit\'s)');
  t.ok(!O.same,'two renders of the same hit differ (pitch / time / level variation)');
  t.ok(O.pk<.95,'no impact on any material reaches full scale, dry before the master chain ('+db(O.pk)+')');

  t.section('sfx dip');
  const dip=await ev(async()=>{const A=__gameAudio,g=A.sfxDip.gain,run=async k=>{await new Promise(r=>setTimeout(r,600));A.sfx.impact(k,'stone');let lo=1;for(let i=0;i<12;i++){lo=Math.min(lo,g.value);await new Promise(r=>setTimeout(r,15));}
      await new Promise(r=>setTimeout(r,700));return{lo:+lo.toFixed(3),end:+g.value.toFixed(3)};};return{light:await run('light'),heavy3:await run('heavy3'),pound:await run('pound')};});
  t.ok(dip.heavy3.lo<.75&&dip.pound.lo<.8&&dip.heavy3.end>.95&&dip.pound.end>.95,'heavy3 and 震岳 dip the rest of the sfx bus and it comes back '+JSON.stringify(dip));
  t.ok(dip.light.lo>.97,'a light hit does not ('+dip.light.lo+')');

  t.section('signature cues: 12c boss moves, 怒變');
  const runMove=(M)=>ev(async M=>{const g=__game,B=g.boss,P=g.P,sleep=ms=>new Promise(r=>setTimeout(r,ms));
    const mid=(g.arena.l+g.arena.r)/2,bx=mid-M.dx/2;P.x=bx+M.dx;P.y=g.GROUND;P.vy=0;P.vx=0;P.face=-1;P.state='idle';P.t=0;P.inv=99;P.maxHp=P.hp=999;B.dodgeCd=99;
    if(M.ph===2&&B.phase!==2)B.hp=Math.min(B.hp,B.maxHp*.45);
    __log.length=0;window.__frame=0;let live=-1,was=false,duck=1;const edges=[];const st=g.bossMove(M.m,{x:bx,phase:M.ph,v:M.v});
    await __run(3.2,i=>{P.inv=99;P.hp=999;duck=Math.min(duck,__gameAudio.duckG.gain.value);
      const on=!!(g.enemyHit(B)||g.proj.some(p=>p.kind==='nova'?p.t>=p.warn:p.kind!=='quake'));if(on&&!was)edges.push(i);was=on;});
    live=M.m==='redive'?(edges.find(f=>__log.some(x=>x.k==='redive'&&x.f<f))??-1):edges.length?edges[0]:-1;   // 回翔 announces the second dive
    const sig=__log.filter(x=>M.sig.includes(x.k));B.state='idle';B.t=0;B.cd=99;g.proj.length=0;
    return{st,live,duck:+duck.toFixed(2),calls:sig.map(x=>x.k+(x.a!==undefined&&typeof x.a==='number'?'('+(+x.a.toFixed(2))+')':'')+'@'+x.f+(x.n?'':'·silent')),first:sig.length?sig[0].f:-1,
      have:M.sig.filter(k=>sig.some(x=>x.k===k&&x.n>0))};},M);
  let cur=0;
  for(const M of MOVES){
    if(M.c!==cur){cur=M.c;await toPlay(M.c);
      await ev(async()=>{const g=__game;g.enemies.forEach(e=>e.dead=true);g.P.x=g.BOSS_TRIGGER;g.startBoss();await __run(2.6,()=>{g.P.inv=99;g.P.hp=g.P.maxHp;if(g.boss)g.boss.cd=99;});});
      // 怒變 first (phase 1 → 2), then the moves
      const R=await ev(async()=>{const g=__game,B=g.boss,P=g.P;B.state='idle';B.t=0;B.cd=99;B.hp=Math.floor(B.maxHp*.45);__log.length=0;let duck=1,ph=0;
        await __run(1.6,i=>{P.inv=99;duck=Math.min(duck,__gameAudio.duckG.gain.value);if(B.state==='roar'&&!ph)ph=i;});
        const r=__log.filter(x=>x.k==='rage');return{rage:r.length,n:r.length?r[0].n:0,at:r.length?r[0].f:-1,roar:ph,phase:B.phase,duck:+duck.toFixed(2)};});
      t.ok(R.rage===1&&R.n>0&&R.phase===2&&R.duck<.6,['','蒼牙狼王','玄鶴禪仙','熔山魔君','心猿'][M.c]+' 怒變: its in-breath cue plays as the roar starts and the music steps back '+JSON.stringify(R));}
    const r=await runMove(M);
    t.ok(r.st&&r.have.length===M.sig.length,M.name+': plays '+M.sig.join(' + ')+' with sound '+JSON.stringify(r.calls));
    t.ok(r.first>=0&&(r.live<0||r.first<r.live-6),M.name+': the signature comes before the blow it announces is live (cue f'+r.first+', live f'+r.live+')');
    t.ok(r.duck<.9,M.name+': the music dips under it (mDuck '+r.duck+')');
  }

  t.section('signature cues: 頭目 moves');
  for(const ch of [1,2,3]){
    await toPlay(ch);
    const ok=await ev(async()=>{const g=__game;g.enemies.forEach(e=>{if(e!==g.sub.e)e.dead=true;});g.P.x=g.SUB_AT.trig+12;g.subStart();const on=!!g.sub.on;
      await __run(2.6,()=>{g.P.inv=99;});return on;});
    const moves=await ev(()=>Object.keys(__game.SUBM[__game.sub.e.type]));
    for(const mv of moves){
      const r=await ev(async([mv,ph])=>{const g=__game,e=g.sub.e,P=g.P,sleep=ms=>new Promise(r=>setTimeout(r,ms));g.proj.length=0;e.state='idle';e.cd=99;e.y=g.GROUND;e.air=0;e.frozen=0;e.hp=e.maxHp;e.poise=100;
        e.x=(g.arena.l+g.arena.r)/2+60;P.x=e.x-(mv==='tongue'?240:mv==='log'||mv==='fissure'?260:130);P.vx=0;P.inv=99;P.state='idle';
        __log.length=0;window.__frame=0;let live=-1,duck=1;g.subMove(mv,ph);const want=g.SUBM[e.type][mv].cue;
        await __run(2.4,i=>{if(e.state==='idle')e.cd=99;   // the AI must not pick a move of its own in the window (a same-kind cue within 0.3 s is rate-limited, by design)
          const hot=g.enemyHit(e)||g.proj.some(p=>p.sub&&p.life>0&&(p.kind==='rain'?p.t>=p.warn:true));if(hot&&live<0)live=i;P.inv=99;duck=Math.min(duck,__gameAudio.duckG.gain.value);});
        const c=__log.filter(x=>x.k===want);e.state='idle';e.cd=99;g.proj.length=0;
        return{want,n:c.length,sound:c.length?c[0].n:0,first:c.length?c[0].f:-1,live,duck:+duck.toFixed(2),d:c.length&&typeof c[0].a==='number'?+c[0].a.toFixed(2):null};},[mv,P2[mv]||1]);
      t.ok(ok&&r.n>=1&&r.sound>0&&r.first<=1&&(r.live<0||r.first<r.live-6)&&r.duck<.9,SUBS[ch]+' '+mv+': its own wind-up '+r.want+(r.d?'('+r.d+' s)':'')+' with sound ('+r.sound+' sources), before the blow (cue f'+r.first+', live f'+r.live+'), music '+r.duck);
    }
    await ev(()=>{__game.sub.e.dead=true;});
  }

  t.section('signatures within one fight sound different');
  const G=await ev(async GROUPS=>{const A=__gameAudio,out={};for(const g in GROUPS){out[g]=[];for(const [k,a] of GROUPS[g]){const d=await A.offline(1.6,S=>S[k](a));
      // envelope length: 10 ms frames above -30 dB of the loudest
      const fr=441,e=[];for(let o=0;o+fr<=d.length;o+=fr){let s=0;for(let i=0;i<fr;i++)s+=d[o+i]*d[o+i];e.push(s/fr);}const mx=Math.max(...e);const len=e.filter(x=>x>mx*1e-3).length*10;
      out[g].push(Object.assign({k:k+(a!==undefined?'('+a+')':''),len},__met(d)));}}return out;},GROUPS);
  for(const g in G){t.log('  '+g+': '+G[g].map(x=>x.k+' '+x.rms+' dB/'+x.centHi+' Hz/'+x.len+' ms').join(' · '));
    const same=[];for(let i=0;i<G[g].length;i++)for(let j=i+1;j<G[g].length;j++){const a=G[g][i],b=G[g][j];
      if(!(Math.abs(a.centHi-b.centHi)/Math.max(a.centHi,b.centHi)>=.15||Math.abs(a.rms-b.rms)>=2||Math.abs(a.len-b.len)/Math.max(a.len,b.len)>=.3))same.push(a.k+'≈'+b.k);}
    t.ok(!same.length&&G[g].every(x=>x.peak<-6&&x.rms>-48),g+': no two signatures alike (centroid 15%, RMS 2 dB or length 30% apart), each audible and under -6 dBFS peak '+JSON.stringify(same));}

  t.section('a '+FIGHT+' s Boss fight: AudioNodes, peak');
  const cdp=await pg.context().newCDPSession(pg);let cr=0;const ids=new Set();cdp.on('WebAudio.audioNodeCreated',e=>{cr++;ids.add(e.node.nodeId);});cdp.on('WebAudio.audioNodeWillBeDestroyed',e=>ids.delete(e.nodeId));await cdp.send('WebAudio.enable');
  await cdp.send('HeapProfiler.enable');const gc=async()=>{for(let i=0;i<3;i++){await cdp.send('HeapProfiler.collectGarbage');await sleep(200);}};
  await toPlay(1);
  await ev(async()=>{const g=__game;g.enemies.forEach(e=>e.dead=true);g.P.x=g.BOSS_TRIGGER;g.startBoss();await __run(4,()=>{g.P.hp=g.P.maxHp;});});await gc();const n0=ids.size;await ev(()=>{__imp.length=0;__M.out.peak=0;__M.out.clip=0;});
  const samples=[];
  for(let s=0;s<FIGHT;s++){
    await ev(async s=>{const g=__game;for(let k=0;k<4;k++){const B=g.boss,P=g.P;if(!B||B.dead)return;const side=P.x<B.x?-1:1;if(Math.abs(P.x-B.x)>110)P.x=B.x+side*90;P.face=-side;
        if(s%5===4){if(k===0)g.press('heavy');if(k===3)g.release('heavy');}else if(k%2===0)g.press('attack');else g.release('attack');
        await __run(.25,()=>{P.hp=P.maxHp;if(B.hp<B.maxHp*.3)B.hp=B.maxHp*.8;});}},s);
    if(s%15===14){await gc();samples.push([s+1,ids.size]);}}
  await ev(()=>{for(const k of ['attack','heavy'])__game.release(k);});
  const F=await ev(()=>({imp:__imp.length,mats:[...new Set(__imp.map(x=>x[1]))],kinds:[...new Set(__imp.map(x=>x[0]))],want:__gameAudio.matOf(__game.boss),out:__M.out.peak,clip:__M.out.clip,live:__ac.live}));
  await sleep(3000);await gc();const n1=ids.size;
  t.log('  live AudioNodes created since the count began (after a forced GC): start '+n0+', '+samples.map(([s,n])=>s+' s: '+n).join(', ')+', 3 s after the last blow: '+n1+' (created '+cr+')');
  t.log('  '+F.imp+' impacts ('+F.kinds.join(' ')+'), material '+F.mats.join(' ')+'; output peak '+db(F.out));
  t.ok(F.imp>=FIGHT*.6&&F.mats.length===1&&F.mats[0]===F.want,'every impact in the fight carried the Boss\'s material ('+F.want+', '+F.imp+' impacts)');
  const mx=Math.max(...samples.map(x=>x[1]));
  // music and ambience voices come and go (a bell rings for seconds), so the count wanders by about a hundred; a leak would keep
  // thousands of the impacts' and cues' nodes
  t.ok(n1<n0+200&&mx<n0+300&&n1-n0<cr*.03,'no AudioNode growth over the fight (start '+n0+', most '+mx+', end '+n1+' of '+cr+' created)');
  t.ok(F.out<1&&F.clip===0,'the output never clips ('+db(F.out)+', clip frames '+F.clip+')');
},{timeout:600000});
