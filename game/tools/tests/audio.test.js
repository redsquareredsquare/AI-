// Audio in real time: plays each chapter's field (walking into its enemies), then its Boss into phase 2, with the audio running.
// Checks the music mode per chapter, the phase-2 layer fading in / throbbing / going away (pause, the kill, leaving the fight,
// the monkey falling), mute, the music slider, the context suspending while the page is hidden, live source counts staying
// bounded (no leak), no clipping at the output. AUDIO_FIELD=<seconds> sets the field walk per chapter (default 14).
'use strict';
const H=require('./harness');
const {openAudio,db}=require('./audio-lib');
const FIELD=+(process.env.AUDIO_FIELD||14);
H.test(async t=>{
  const pg=await openAudio(t,H,'audio');const log=(...a)=>t.log(...a);const sleep=H.sleep;
  const ev=(f,a)=>pg.evaluate(f,a);
  const tap=k=>ev(k=>{__game.press(k);__game.release(k);},k);
  await ev(()=>{__game.tutorialOff();window.__keep=1;setInterval(()=>{const P=__game.P;if(window.__keep&&P&&P.hp>0)P.hp=P.maxHp;},50);});
  const st=await ev(()=>({s:__gameAudio.ac.state,t:__gameAudio.ac.currentTime}));await sleep(500);
  const st2=await ev(()=>__gameAudio.ac.currentTime);t.ok(st.s==='running'&&st2>st.t+.3,'audio context running ('+st.s+')');
  await sleep(2500);log('title mode',await ev(()=>__gameAudio.mode),'ms',await ev(()=>__gameAudio.ms));
  t.ok(await ev(()=>__gameAudio.mode)==='yu','title stays in 羽調');
  const live=[];const snap=async tag=>{const r=await ev(()=>({...window.__ac,t:__gameAudio.ac.currentTime}));live.push([tag,r.live]);return r;};
  const expect={1:'zhi',2:'shang',3:'jue',4:'yu'},bossMode={1:'yu',2:'yu',3:'jue',4:'yu'};
  for(const ch of [1,2,3,4]){
    t.section('chapter '+ch);
    await ev(ch=>{__game.newRun(1);__game.run.ch=ch;},ch);
    for(let i=0;i<80&&await ev(()=>__game.mode)!=='play';i++){await tap('start');await sleep(120);}
    t.ok(await ev(()=>__game.mode)==='play','in play');
    await sleep(1500);
    t.ok(await ev(()=>__gameAudio.mode)===expect[ch],'field mode '+expect[ch]+' (got '+await ev(()=>__gameAudio.mode)+')');
    t.ok(await ev(()=>__gameAudio.ms)==='explore','music state explore');
    // walk right into the stage's enemies (kept alive), stopping now and then so they wind up
    await ev(()=>window.__M.out.win=0);
    for(let s=0;s<FIELD;s++){await ev(s=>{if(s%3!==2)__game.press('right');else __game.release('right');if(s%2)__game.press('attack');else __game.release('attack');},s);await sleep(1000);}
    await ev(()=>{__game.release('right');__game.release('attack');});
    const f=await snap('ch'+ch+' field');log('  field: out peak',db(await ev(()=>__M.out.win)),'live sources',f.live,'peak live',f.peakLive);
    t.ok(await ev(()=>__gameAudio.p2)===null,'no phase-2 layer in the field');
    // the Boss
    await ev(()=>{const g=__game;g.enemies.forEach(e=>{if(!e.dead&&e!==g.boss)e.dead=true;});g.P.x=g.BOSS_TRIGGER;g.startBoss();});
    await sleep(6000);
    t.ok(['boss'].includes(await ev(()=>__gameAudio.ms)),'boss music ('+await ev(()=>__gameAudio.ms)+')');
    t.ok(await ev(()=>__gameAudio.mode)===bossMode[ch],'boss mode '+bossMode[ch]+' (got '+await ev(()=>__gameAudio.mode)+')');
    t.ok(await ev(()=>__gameAudio.p2)===null,'no phase-2 layer in phase 1');
    await ev(()=>{const B=__game.boss;B.hp=Math.floor(B.maxHp*.45);});
    for(let i=0;i<60&&await ev(()=>__gameAudio.ms)!=='boss2';i++)await sleep(200);
    t.ok(await ev(()=>__gameAudio.ms)==='boss2','boss2 music');
    await sleep(600);const g1=await ev(()=>__gameAudio.p2);await sleep(2600);const g2=await ev(()=>__gameAudio.p2);
    t.ok(g1&&g2&&g2.g>g1.g&&g2.g>.02,'layer fades in ('+(g1&&g1.g.toFixed(3))+' -> '+(g2&&g2.g.toFixed(3))+')');
    const fs=[];for(let i=0;i<12;i++){const p=await ev(()=>__gameAudio.p2);if(p)fs.push(Math.round(p.f));await sleep(60);}
    t.ok(Math.max(...fs)>Math.min(...fs)*1.3,'layer throbs on the beat (cutoff '+Math.min(...fs)+'..'+Math.max(...fs)+' Hz)');
    await ev(()=>window.__M.out.win=0);await sleep(8000);
    const bp=await snap('ch'+ch+' boss2');log('  boss2: out peak',db(await ev(()=>__M.out.win)),'live sources',bp.live,'peak live',bp.peakLive);
    // pause removes it, unpausing brings it back
    await tap('pause');await sleep(400);t.ok(await ev(()=>__gameAudio.p2)===null,'pause removes the layer');
    await sleep(1600);await tap('pause');await sleep(400);t.ok(await ev(()=>__game.paused)===false&&await ev(()=>__gameAudio.p2)!==null,'unpause brings it back');
    await sleep(1500);
    if(ch===1||ch===3){   // the kill
      await ev(()=>{__game.boss.hp=1;});
      for(let i=0;i<150&&!['dying'].includes(await ev(()=>__game.boss&&__game.boss.state));i++){
        await ev(i=>{const g=__game,B=g.boss,P=g.P;if(!B)return;P.x=B.x-70;P.face=1;if(i%2)g.press('attack');else g.release('attack');},i);await sleep(90);}
      const s1=await ev(()=>__game.boss&&__game.boss.state);await sleep(300);
      t.ok(s1==='dying'&&await ev(()=>__gameAudio.p2)===null,'the kill removes the layer ('+s1+', ms '+await ev(()=>__gameAudio.ms)+')');
      await sleep(5000);
    }else if(ch===2){   // leaving the fight: pause -> 回到標題
      await tap('pause');await sleep(300);await ev(()=>{__game.press('down');__game.release('down');__game.press('down');__game.release('down');});await tap('attack');await sleep(1200);
      t.ok(await ev(()=>__game.mode)==='title'&&await ev(()=>__gameAudio.p2)===null,'leaving for the title removes the layer (mode '+await ev(()=>__game.mode)+')');
      await sleep(1500);t.ok(await ev(()=>__gameAudio.mode)==='yu','title back in 羽調');
    }else{   // the monkey falls
      await ev(()=>{window.__keep=0;__game.P.hp=1;});
      for(let i=0;i<200&&await ev(()=>__game.mode)!=='dead';i++)await sleep(150);
      t.ok(await ev(()=>__game.mode)==='dead','monkey fell');await sleep(500);
      t.ok(await ev(()=>__gameAudio.p2)===null,'falling removes the layer');await ev(()=>window.__keep=1);
      await sleep(3000);
    }
    await snap('ch'+ch+' after');
  }
  // mute and page hidden
  await ev(()=>{__game.newRun(1);__game.run.ch=1;});for(let i=0;i<80&&await ev(()=>__game.mode)!=='play';i++){await tap('start');await sleep(120);}
  await sleep(2000);
  await tap('mute');await sleep(600);await ev(()=>__M.out.win=0);await sleep(1200);
  const mw=await ev(()=>__M.out.win);t.ok(mw<1e-4,'mute silences the output (peak '+db(mw)+')');await tap('mute');await sleep(800);
  await ev(()=>__M.out.win=0);await sleep(1500);t.ok(await ev(()=>__M.out.win)>1e-3,'unmute restores ('+db(await ev(()=>__M.out.win))+')');
  // volume sliders: pause -> 設定 -> the music row, all the way down
  const rows=await ev(()=>__game.setRows());log('settings rows',rows.join(' / '));
  await tap('pause');await sleep(200);await tap('down');await tap('attack');await sleep(200);
  const mi=rows.findIndex(r=>/音樂/.test(r));for(let i=0;i<mi;i++)await tap('down');
  for(let i=0;i<12;i++)await tap('left');await sleep(400);
  const mg=await ev(()=>({set:__game.SET.music,g:__gameAudio.musicBus.gain.value}));t.ok(mg.set===0&&mg.g<.001,'music slider to 0 silences musicBus ('+JSON.stringify(mg)+')');
  for(let i=0;i<12;i++)await tap('right');await sleep(400);
  const mg2=await ev(()=>({set:__game.SET.music,g:__gameAudio.musicBus.gain.value}));t.ok(mg2.g>.3,'music slider back up ('+JSON.stringify(mg2)+')');
  await tap('dodge');await sleep(100);await tap('pause');await sleep(300);
  // page hidden: the context suspends, and resumes when shown
  await ev(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});await sleep(500);
  const hs=await ev(()=>__gameAudio.ac.state);
  await ev(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));});await sleep(500);
  const hs2=await ev(()=>__gameAudio.ac.state);t.ok(hs==='suspended'&&hs2==='running','hidden suspends, shown resumes ('+hs+' / '+hs2+')');
  const fin=await snap('end');
  const M=await ev(()=>__M);
  log('live sources over time:',live.map(([k,v])=>k+'='+v).join(', '));
  log('sources created',fin.created,'ended',fin.ended,'live',fin.live,'peak live',fin.peakLive);
  log('overall peak: out',db(M.out.peak),'master(pre-limiter)',db(M.master.peak),'clip frames',M.out.clip);
  t.ok(M.out.peak<1&&M.out.clip===0,'no clipping at the output');
  const lv=live.map(x=>x[1]);t.ok(Math.max(...lv)<400&&fin.live<150,'live sources stay bounded');
},{timeout:480000});
