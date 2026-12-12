// 頭目 (task 12d): the mid-stage sub-boss of each chapter — 斷斧樵 (黑松嶺), 寒潭蟾 (竹海寒寺), 涸河魃 (焚天谷).
// Per chapter: it waits in its lair past the 土地祠 and wakes only when the monkey crosses its trigger; the arena locks (walls,
// player held inside, the rest of the stage held outside), the small name card plays; each move shows its tell (pose + 預兆高對比
// ring + a known sfx) before any hitbox or projectile can hurt; 識破 works on it; heavy blows break its poise (破勢) and set the
// boss recoil; the win opens the arena, gives 靈蘊 and its 百妖錄 page; a death in the fight sends the monkey back to the 頭目's
// 土地祠 (checkpoint 'mid' in the same save), with the 頭目 back in its lair; once beaten it stays beaten (also after a reload).
// Then the counts: 20 百妖錄 pages with full entries, 百妖齊錄 asking for all 20 without revoking an old unlock, 斬將奪關, and the
// 二周目 scaling. Halted pages stepped with __game.step; screenshots of the card and each tell land in out/subboss/.
'use strict';
const H=require('./harness');
const HINTS=JSON.stringify(['air','spell','clone','focus','shrine','dodge','heal','counter','heavy','pango','shield','pine','archer','bat','imp','brute','bell','ash','parasol','beetle','crane','thrust','pole','spirit']);
const save=(ch,o)=>JSON.stringify(Object.assign({diff:1,ch,ng:0,up:{hp:3,atk:3},ess:0,elapsed:500,stats:{hits:0,perfect:0,deaths:0,counters:0,taken:0},cp:'start'},o||{}));
const TYPE={1:'axeman',2:'toad',3:'hanba'},P2={rush:2,slide:2,drain:2};
H.test(async t=>{
  const E=(pg,f,a)=>pg.evaluate(f,a);
  const boot=async(pg,ch,o,extra)=>{await t.boot(pg,Object.assign({'gunpo-tutorial':'done','gunpo-hints':HINTS,'gunpo-hc':'1','gunpo-save':save(ch,o)},extra||{}),{halt:true});
    await E(pg,()=>{const g=__game;g.press('start');g.release('start');for(let i=0;i<60;i++)g.step(1/60);});};
  // walk the monkey (teleport in small steps, invulnerable) to x, stepping the game
  const walk=(pg,x)=>E(pg,x=>{const g=__game,P=g.P;P.inv=99;for(let i=0;i<600&&Math.abs(P.x-x)>4;i++){P.x+=Math.sign(x-P.x)*Math.min(6,Math.abs(x-P.x));P.inv=99;g.step(1/60);}return P.x;},x);
  const wake=async pg=>{const W=await E(pg,()=>__game.SUB_AT);await walk(pg,W.trig+12);await E(pg,()=>{for(let i=0;i<60*2.2;i++)__game.step(1/60);});};

  for(const ch of [1,2,3]){
    const type=TYPE[ch];
    t.section('chapter '+ch+' · '+type);
    const pg=await t.page(H.DESKTOP,{tag:type});await boot(pg,ch);
    // ---- placement: lair, trigger, shrine before it, the boss shrine well after
    const A=await E(pg,()=>{const g=__game,e=g.sub.e,W=g.SUB_AT;return{type:e&&e.type,st:e&&e.state,x:e&&e.x,W,on:g.sub.on,shrine:g.SHRINE_X,trig:g.BOSS_TRIGGER,
      inArena:g.enemies.filter(o=>o!==e&&!o.dead&&o.x>W.l-20&&o.x<W.r+20).map(o=>o.type+'@'+Math.round(o.x))};});
    t.ok(A.type===type&&A.st==='lair'&&A.x===A.W.lair&&!A.on,'the stage has its 頭目 waiting in the lair '+JSON.stringify({type:A.type,st:A.st,x:A.x}));
    t.ok(A.W.shrine<A.W.l&&A.W.l<A.W.trig&&A.W.trig<A.W.lair&&A.W.lair<A.W.r&&A.W.r<A.shrine-200,'order: 土地祠 '+A.W.shrine+' < arena '+A.W.l+' < trigger '+A.W.trig+' < lair < arena end '+A.W.r+' < boss shrine '+A.shrine);
    t.ok(A.inArena.length===0,'no regular enemy starts inside the arena '+JSON.stringify(A.inArena));
    // ---- the 土地祠 before it lights and becomes the checkpoint
    await walk(pg,A.W.trig-40);
    const B=await E(pg,()=>{const g=__game;let s=null;try{s=JSON.parse(localStorage.getItem('gunpo-save'));}catch(e){}return{on:g.sub.on,lit:g.sub.midLit,cp:g.checkpoint,saved:s&&s.cp,st:g.sub.e.state};});
    t.ok(!B.on&&B.st==='lair'&&B.lit&&B.cp==='mid'&&B.saved==='mid','walking up to it: the 頭目 sleeps, its 土地祠 is lit and saved as the checkpoint '+JSON.stringify(B));
    // ---- crossing the trigger: arena, card, the rest held
    await walk(pg,A.W.trig+12);
    const C=await E(pg,()=>{const g=__game,e=g.sub.e;g.step(1/60);return{on:g.sub.on,st:e.state,ar:g.arena&&{l:g.arena.l,r:g.arena.r},cine:g.cine,
      loose:g.enemies.filter(o=>o!==e&&!o.dead&&!o.held).length,seen:g.enemies.filter(o=>o!==e&&!o.dead&&o.x>g.arena.l-250&&o.x<g.arena.r+250).length};});
    t.ok(C.on&&C.st==='intro'&&C.ar&&C.ar.l===A.W.l&&C.ar.r===A.W.r,'crossing x '+A.W.trig+' starts the fight and locks the arena '+JSON.stringify(C.ar));
    t.ok(C.cine&&C.cine.small&&C.cine.name.length===3&&C.cine.seal,'the small name card plays '+JSON.stringify(C.cine));
    t.ok(C.loose===0&&C.seen===0,'every other enemy is held, out of sight beyond the walls (loose '+C.loose+', near '+C.seen+')');
    await E(pg,()=>{for(let i=0;i<70;i++)__game.step(1/60);__game.render();});await t.shot(pg,'card_'+type);
    const D=await E(pg,()=>{const g=__game,P=g.P,a=g.arena;const r=[];for(const x of [a.r+300,a.l-300]){P.x=x;P.vx=0;g.step(1/60);r.push(Math.round(P.x));}for(let i=0;i<40;i++)g.step(1/60);
      return{x:r,l:a.l,r:a.r,wall:g.sub.wall,st:g.sub.e.state};});
    t.ok(D.x[0]<=D.r-19&&D.x[1]>=D.l+19&&D.wall>.9,'the monkey cannot leave: '+JSON.stringify(D));
    // ---- each move: a tell (HC ring, cue sound, wind-up) well before anything can hurt
    const moves=await E(pg,()=>Object.keys(__game.SUBM[__game.sub.e.type]));
    t.ok(moves.length>=4&&moves.length<=5,type+' has '+moves.length+' moves: '+moves.join(', '));
    for(const mv of moves){
      const R=await E(pg,([mv,ph])=>{const g=__game,e=g.sub.e,P=g.P;g.proj.length=0;e.state='idle';e.cd=99;e.y=g.GROUND;e.air=0;e.frozen=0;e.hp=e.maxHp;e.poise=100;
        e.x=(g.arena.l+g.arena.r)/2+60;P.x=e.x-(mv==='tongue'?240:mv==='log'||mv==='fissure'?260:130);P.vx=0;P.inv=99;P.state='idle';
        g.subMove(mv,ph);const cue=g.SUBM[e.type][mv].cue;g.SET.hc=true;let first=-1,rings=0,wind=0,dt=1/60;
        for(let i=0;i<60*3.5;i++){
          const hb=g.enemyHit(e),hot=g.proj.some(p=>p.sub&&p.life>0&&(p.kind==='rain'?p.t>=p.warn:true));
          if((hb||hot)&&first<0){first=i*dt;break;}
          if(i%3===0){g.hcSpy=[];g.render();rings+=g.hcSpy.length;g.hcSpy=null;}
          if(e.state===mv&&e.t<e.w)wind=e.t;
          g.step(dt);P.inv=99;}
        e.cd=99;return{first,rings,wind:Math.round(wind*100)/100,cue,hasCue:typeof __gameAudio.sfx[cue]==='function'};},[mv,P2[mv]||1]);
      t.ok(R.first>=.3&&R.rings>0&&R.hasCue,mv+': first hit after '+R.first.toFixed(2)+' s of tell, '+R.rings+' HC rings drawn during it, cue sfx '+R.cue);
      // a frame of the tell, for looking at
      await E(pg,([mv,ph])=>{const g=__game,e=g.sub.e;g.proj.length=0;e.state='idle';e.y=g.GROUND;e.air=0;g.subMove(mv,ph);const n=Math.round(e.w*.75*60);for(let i=0;i<n&&e.state===mv;i++){g.step(1/60);g.P.inv=99;}g.render();},[mv,P2[mv]||1]);
      await t.shot(pg,'tell_'+type+'_'+mv);
      await E(pg,()=>{const g=__game,e=g.sub.e;g.proj.length=0;e.state='idle';e.cd=99;e.y=g.GROUND;e.air=0;e.phase=1;e.spd=1;for(let i=0;i<20;i++)g.step(1/60);});
    }
    // ---- 識破: dodge just before the first melee move lands
    const mel=moves.find(m=>['chop','tongue','claw'].includes(m));
    const F=await E(pg,mel=>{const g=__game,e=g.sub.e,P=g.P;g.proj.length=0;e.state='idle';e.cd=99;e.x=(g.arena.l+g.arena.r)/2+60;P.x=e.x-(mel==='tongue'?200:90);P.face=1;P.vx=0;
      for(let i=0;i<30;i++){P.inv=99;g.step(1/60);}P.inv=0;P.hp=P.maxHp;P.state='idle';P.st=P.maxSt;const hp=P.hp,pf=g.run.stats.perfect;g.subMove(mel,1);
      let pressed=false;for(let i=0;i<120;i++){if(!pressed&&e.t>=e.w-.07){g.press('dodge');g.release('dodge');pressed=true;}g.step(1/60);}
      return{hp0:hp,hp:P.hp,perfect:g.run.stats.perfect-pf,pressed};},mel);
    t.ok(F.pressed&&F.hp===F.hp0&&F.perfect===1,'識破 on '+mel+': no damage, one perfect dodge '+JSON.stringify(F));
    // ---- 破勢 and the boss recoil
    const G=await E(pg,()=>{const g=__game,e=g.sub.e;e.state='idle';e.cd=99;e.y=g.GROUND;e.air=0;e.hp=e.maxHp;let n=0;
      for(;n<12&&e.state!=='stagger';n++){g.damageEnemy(e,{dmg:4,heavy:true,lv:2});g.step(1/60);}
      return{st:e.state,n,rc:!!e.rc,hp:e.hp,max:e.maxHp};});
    t.ok(G.st==='stagger'&&G.rc,'heavy blows break its poise (破勢 after '+G.n+') and set the hit recoil '+JSON.stringify(G));
    // ---- a death in the fight: back to the 頭目's 土地祠, the 頭目 back in its lair at full health
    const K=await E(pg,()=>{const g=__game,e=g.sub.e,P=g.P;e.state='idle';e.cd=99;for(let i=0;i<120;i++)g.step(1/60);e.hp=Math.round(e.maxHp*.4);P.inv=0;P.hp=1;P.state='idle';
      e.x=P.x+110;e.face=-1;g.subMove(e.type==='toad'?'tongue':e.type==='hanba'?'claw':'chop',1);
      for(let i=0;i<180&&g.mode!=='dead';i++)g.step(1/60);const died=g.mode==='dead';
      for(let i=0;i<60*4&&g.mode==='dead';i++){g.step(1/60);if(g.deadT>1.4&&i%10===0){g.press('start');g.release('start');}}
      for(let i=0;i<30;i++)g.step(1/60);const s=g.sub,W=g.SUB_AT;
      return{died,mode:g.mode,px:Math.round(g.P.x),sh:W.shrine,on:s.on,st:s.e&&s.e.state,full:s.e&&s.e.hp===s.e.maxHp,cp:g.checkpoint,
        before:g.enemies.filter(o=>!o.dead&&o!==s.e&&o.x<W.shrine).length,arena:!!g.arena};});
    t.ok(K.died&&K.mode==='play'&&Math.abs(K.px-K.sh)<80&&K.cp==='mid','after a death in the fight the monkey restarts at the 頭目 土地祠 (x '+K.px+' by '+K.sh+')');
    t.ok(!K.on&&!K.arena&&K.st==='lair'&&K.full&&K.before===0,'… with the 頭目 asleep again at full health, the arena open and the cleared road behind not refilled '+JSON.stringify(K));
    // ---- the win: open arena, 靈蘊, its page, saved as beaten
    await wake(pg);
    const W=await E(pg,()=>{const g=__game,e=g.sub.e,ess=g.run.ess;e.state='idle';e.cd=99;e.hp=1;g.damageEnemy(e,{dmg:20,heavy:true,lv:1});const dying=e.state;
      for(let i=0;i<60*3;i++){g.P.inv=99;g.step(1/60);}let s=null;try{s=JSON.parse(localStorage.getItem('gunpo-save'));}catch(x){}
      return{dying,dead:e.dead,on:g.sub.on,arena:!!g.arena,held:g.enemies.filter(o=>o.held).length,ess:g.run.ess-ess,lore:g.loreGot.includes(e.type),bit:g.run.subs,saved:s&&s.subs,cp:s&&s.cp};});
    t.ok(W.dying==='dying'&&W.dead&&!W.on&&!W.arena&&W.held===0,'beaten: it dies into ink, the walls fall and the stage moves again '+JSON.stringify(W));
    t.ok(W.ess>=100&&W.lore&&(W.bit>>ch&1)===1&&W.saved===W.bit&&W.cp==='mid','… gives '+W.ess+' 靈蘊 and its 百妖錄 page, and the save remembers it (subs '+W.saved+', cp '+W.cp+')');
    await E(pg,()=>{for(let i=0;i<60;i++)__game.step(1/60);__game.render();});await t.shot(pg,'won_'+type);
    // ---- beaten stays beaten: a later death and a reload restart at the shrine with no 頭目
    const L2=await E(pg,()=>{const g=__game,P=g.P;P.inv=0;P.hp=1;P.state='idle';g.proj.push({kind:'burst',x:P.x,r:60,life:.12,dmg:50});
      for(let i=0;i<60&&g.mode!=='dead';i++)g.step(1/60);const died=g.mode==='dead';
      for(let i=0;i<60*4&&g.mode==='dead';i++){g.step(1/60);if(g.deadT>1.4&&i%10===0){g.press('start');g.release('start');}}
      for(let i=0;i<30;i++)g.step(1/60);return{died,mode:g.mode,px:Math.round(g.P.x),sub:g.sub.e,cp:g.checkpoint};});
    t.ok(L2.died&&L2.mode==='play'&&Math.abs(L2.px-A.W.shrine)<80&&!L2.sub&&L2.cp==='mid','a later death: back at the 頭目 土地祠, and the beaten 頭目 is gone '+JSON.stringify(L2));
    await t.reload(pg,{halt:true});
    const Q=await E(pg,()=>{const g=__game;g.press('start');g.release('start');for(let i=0;i<60;i++)g.step(1/60);return{mode:g.mode,px:Math.round(g.P.x),sub:g.sub.e,beaten:g.sub.beaten};});
    t.ok(Q.mode==='play'&&Math.abs(Q.px-A.W.shrine)<80&&!Q.sub&&(Q.beaten>>ch&1)===1,'繼續旅程 after a reload: at the 頭目 土地祠, the 頭目 still beaten '+JSON.stringify(Q));
  }

  t.section('a save from before the 頭目 (no subs field, cp shrine) and 二周目 scaling');
  {const pg=await t.page(H.DESKTOP,{tag:'old save'});await boot(pg,2,{cp:'shrine'});
    const r=await E(pg,()=>{const g=__game;return{px:Math.round(g.P.x),sub:g.sub.e&&g.sub.e.type,beaten:g.sub.beaten,mode:g.mode};});
    t.ok(r.mode==='play'&&r.px>2300&&!r.sub,'an old save at the boss 土地祠 loads there, with no 頭目 behind it to fight '+JSON.stringify(r));
    const hp=[];for(const ng of [0,1,2]){await boot(pg,1,{ng});hp.push(await E(pg,()=>__game.sub.e.maxHp));}
    t.ok(hp[0]<hp[1]&&hp[1]<hp[2],'二周目 / 三周目: more health ('+hp.join(' → ')+')');}

  t.section('百妖錄 and achievement counts');
  {const OLD=['wolf','shield','archer','bat','brute','imp','boss','crane','golem','shade','pango','bell','ash','pine','parasol','beetle'];   // 16 kinds + player = the 17 old pages
    const pg=await t.page(H.DESKTOP,{tag:'counts'});
    await boot(pg,1,{},{'gunpo-lore':JSON.stringify(OLD),'gunpo-ach':JSON.stringify({u:['journey','lore'],c:0,s:0})});
    const r=await E(pg,()=>{const g=__game,L=g.LORE,A=g.ACH,a=A.find(x=>x.id==='lore'),s=A.find(x=>x.id==='subs');
      const bad=L.filter(l=>!(Array.isArray(l.poem)&&l.poem.length===4&&l.poem.every(p=>[...p].length===7)&&l.lore&&l.tip&&l.name&&l.title));
      return{n:L.length,ids:L.map(l=>l.id),bad:bad.map(l=>l.id),goal:a.goal,cond:a.cond,prog:a.prog(),subs:s&&{goal:s.goal,prog:s.prog()},got:g.achGot,ach:A.length,
        stat:['axeman','toad','hanba'].every(k=>k in g.SUB_DEF)};});
    t.ok(r.n===20&&['axeman','toad','hanba'].every(id=>r.ids.includes(id)),'百妖錄 has 20 pages, the three 頭目 among them');
    t.ok(r.bad.length===0,'every page has a 七言絕句, 來歷 and 應對 '+JSON.stringify(r.bad));
    t.ok(r.goal===20&&r.cond.includes('20'),'百妖齊錄 asks for all 20 pages ('+r.cond+')');
    t.ok(r.got.includes('lore')&&r.prog===17,'an old save that had all 17 pages keeps 百妖齊錄 (progress now '+r.prog+' / 20)');
    t.ok(r.subs&&r.subs.goal===3&&r.subs.prog===0&&r.ach===24,'斬將奪關 counts the three 頭目 pages (0 / 3), 24 achievements in all (洞天尋幽 added with the 秘境)');
    // the 頭目 pages are earned in order: two beaten → 2 / 3, the third → unlocked
    for(const ch of [1,2,3]){const keep=await E(pg,()=>({'gunpo-lore':localStorage.getItem('gunpo-lore')||'[]','gunpo-ach':localStorage.getItem('gunpo-ach')||'{}'}));   // boot() starts from a clean storage: carry the pages over
      await boot(pg,ch,{},keep);
      await wake(pg);await E(pg,()=>{const g=__game,e=g.sub.e;e.hp=1;g.damageEnemy(e,{dmg:20,heavy:true,lv:1});for(let i=0;i<60*3;i++){g.P.inv=99;g.step(1/60);}});}
    const z=await E(pg,()=>({got:__game.achGot,prog:__game.ACH.find(x=>x.id==='subs').prog()}));
    t.ok(z.got.includes('subs')&&z.prog===3,'beating all three unlocks 斬將奪關 ('+z.prog+' / 3)');}

  t.section('phone (844×390, touch): the card and a tell');
  {const pg=await t.page(H.TOUCH,{tag:'phone'});await boot(pg,3);
    const W=await E(pg,()=>__game.SUB_AT);await walk(pg,W.trig+12);await E(pg,()=>{for(let i=0;i<70;i++)__game.step(1/60);__game.render();});await t.shot(pg,'phone_card_hanba');
    await E(pg,()=>{for(let i=0;i<60*1.2;i++)__game.step(1/60);});
    await E(pg,()=>{const g=__game;g.subMove('dive',1);for(let i=0;i<60;i++)g.step(1/60);g.render();});await t.shot(pg,'phone_hanba_dive');
    const r=await E(pg,()=>({on:__game.sub.on,mode:__game.mode}));t.ok(r.on&&r.mode==='play','the fight runs on a phone '+JSON.stringify(r));}
});
