// Audio mix: every enemy tell is audible on its own (sfx bus, music off) and below full scale; the music ducks under a heavy
// blow and comes back; 松鬼's 根鞭 has its own voice key (QA7: it used to share the pillar's and fell silent right after one);
// a pile-up of every sfx at once, over and over, on top of 焚天谷's phase-2 Boss fight never clips the output.
'use strict';
const H=require('./harness');
const {openAudio,db}=require('./audio-lib');
const TELLS=[['pineLash','松鬼 根鞭'],['pineSweep','松鬼 橫掃'],['paraRise','紙傘妖 升空'],['paraDive','紙傘妖 俯衝'],['beetleCurl','熔甲蟲 蜷身'],['beetleVent','熔甲蟲 噴火'],
  ['paraOpen','紙傘妖 開傘'],['paraBlock','傘擋'],['shell','甲'],['roots','根鞭 出'],['tremor','tremor'],['heave','heave'],['swoop','swoop'],['growl','growl'],['fuse','fuse'],['glint','glint'],['draw','draw']];
H.test(async t=>{
  const sleep=H.sleep;
  t.section('tells alone, ducking, voice keys');
  {const pg=await openAudio(t,H,'tells');const ev=(f,a)=>pg.evaluate(f,a);
    await ev(()=>{__game.tutorialOff();setInterval(()=>{const P=__game.P;if(P&&P.hp>0)P.hp=P.maxHp;},50);});
    await ev(()=>{__game.newRun(1);__game.run.ch=3;});for(let i=0;i<80&&await ev(()=>__game.mode)!=='play';i++){await t.act(pg,'start');await sleep(120);}
    await ev(()=>{__game.enemies.forEach(e=>e.dead=true);__game.halt();});   // freeze the world: no enemies, no game sounds
    await ev(()=>{__gameAudio.musicBus.gain.value=0;window.__E={e:0,n:0,pk:0};const an=__gameAudio.ac.createAnalyser();an.fftSize=1024;__gameAudio.sfxBus.connect(an);const buf=new Float32Array(1024);
      setInterval(()=>{an.getFloatTimeDomainData(buf);let s=0,pk=0;for(const v of buf){s+=v*v;const a=Math.abs(v);if(a>pk)pk=a;}__E.e+=s/buf.length;__E.n++;if(pk>__E.pk)__E.pk=pk;},10);});
    await sleep(1200);
    const quiet=[],loud=[];
    for(const [k,n] of TELLS){await ev(()=>{__E.e=0;__E.n=0;__E.pk=0;});await ev(k=>__gameAudio.sfx[k](),k);await sleep(900);
      const r=await ev(()=>({pk:__E.pk,p:__E.e/Math.max(1,__E.n)}));t.log('  '+(n+' '.repeat(14)).slice(0,14)+' peak '+db(r.pk).padEnd(12)+' loudness '+db(Math.sqrt(r.p)));
      if(!(r.pk>.003))quiet.push(k);if(!(r.pk<1))loud.push(k);await sleep(200);}
    t.ok(!quiet.length,'every tell is audible on its own'+(quiet.length?' (silent: '+quiet.join(', ')+')':''));
    t.ok(!loud.length,'no tell reaches full scale on the sfx bus'+(loud.length?' ('+loud.join(', ')+')':''));
    // the music ducks under a heavy blow (mDuck), then recovers
    const d=await ev(async()=>{const A=__gameAudio,s=[];A.sfx.heavy();for(let i=0;i<10;i++){s.push(+A.duckG.gain.value.toFixed(3));await new Promise(r=>setTimeout(r,40));}
      await new Promise(r=>setTimeout(r,900));s.push(+A.duckG.gain.value.toFixed(3));return s;});
    t.ok(Math.min(...d)<.8&&d[d.length-1]>.95,'music ducks under sfx.heavy() and recovers ('+d.join(' ')+')');
    // voice keys: 根鞭 right after a howl pillar still sounds (QA7 N1)
    const v=await ev(async()=>{const A=__gameAudio,ac=A.ac;let n=0;const o=BaseAudioContext.prototype.createOscillator;
      ac.createOscillator=function(){n++;return o.apply(ac,arguments);};const cnt=f=>{n=0;f();return n;};
      await new Promise(r=>setTimeout(r,700));const pil=cnt(()=>A.sfx.pillar()),after=cnt(()=>A.sfx.pineLash());delete ac.createOscillator;return{pil,after};});
    t.ok(v.pil>0&&v.after>0,'根鞭 right after a pillar still makes sound (its own voice key) '+JSON.stringify(v));}

  t.section('pile-up over a phase-2 Boss fight');
  {const pg=await openAudio(t,H,'pile-up');const ev=(f,a)=>pg.evaluate(f,a);
    await ev(()=>{__game.tutorialOff();setInterval(()=>{const P=__game.P;if(P&&P.hp>0)P.hp=P.maxHp;},50);});
    await ev(()=>{__game.newRun(1);__game.run.ch=3;});for(let i=0;i<80&&await ev(()=>__game.mode)!=='play';i++){await t.act(pg,'start');await sleep(120);}
    await ev(()=>{const g=__game;g.enemies.forEach(e=>e.dead=true);g.P.x=g.BOSS_TRIGGER;g.startBoss();});await sleep(5000);
    await ev(()=>{const B=__game.boss;B.hp=Math.floor(B.maxHp*.2);});for(let i=0;i<60&&await ev(()=>__gameAudio.ms)!=='boss2';i++)await sleep(200);
    t.ok(await ev(()=>__gameAudio.ms)==='boss2','焚天谷 Boss in phase 2 (boss2 music)');
    await sleep(2000);await ev(()=>{__M.out.peak=0;__M.master.peak=0;__M.out.clip=0;});
    const r=await ev(async()=>{const S=__gameAudio.sfx,ks=Object.keys(S).filter(k=>!['menu','fb','charge','spin'].includes(k));let n=0,bad=[];
      for(let burst=0;burst<8;burst++){for(let rep=0;rep<3;rep++){for(const k of ks){try{S[k](rep);n++;}catch(e){bad.push(k+': '+e.message);}}await new Promise(r=>setTimeout(r,30));}await new Promise(r=>setTimeout(r,450));}
      await new Promise(r=>setTimeout(r,1500));return{n,ks:ks.length,bad:bad.slice(0,5)};});
    const M=await ev(()=>__M),A=await ev(()=>window.__ac);
    t.log('  '+r.ks+' sfx kinds ×3 ×8 bursts ('+r.n+' calls): output peak '+db(M.out.peak)+', master (before compressor / limiter) '+db(M.master.peak)+', peak live sources '+A.peakLive);
    t.ok(!r.bad.length,'every sfx can be called with a variant argument '+JSON.stringify(r.bad));
    t.ok(M.out.peak<1&&M.out.clip===0,'the pile-up never clips the output (peak '+db(M.out.peak)+', clip frames '+M.out.clip+')');
    await sleep(2500);const A2=await ev(()=>window.__ac);
    t.ok(A2.live<A.peakLive&&A2.live<200,'live sources drain after the pile-up ('+A.peakLive+' at most → '+A2.live+')');}
});
