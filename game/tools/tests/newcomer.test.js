// A newcomer's first session, on keyboard, touch (844×390) and gamepad: fresh save, title → 開始旅程 → difficulty → prologue
// → 新手教學 (every card done by a simple in-page "player") → 第一回 up to the first boss. Every hint / tutorial card / banner
// is logged with its time (out/newcomer/<dev>-log.txt) and screenshotted. Checked: the first input picks the device, the
// cards and hints name that device's buttons, all seven cards are completed, the tutorial is saved as done, the enemy and
// 分身術 hints appear on the way (and the shrine hint, if it shows, names the device's input), the boss is reached. Also: holding 互動 skips the tutorial (keyboard).
// NEWCOMER_DEVS=kb,touch,pad picks the devices. Ported from the 11c newcomer.js (a log-only walkthrough).
const H=require('./harness');const fs=require('fs'),path=require('path');
const DEVS=(process.env.NEWCOMER_DEVS||'kb,touch,pad').split(',');
// what each device's labels look like: the move card, the 分身術 hint, the shrine hint
const LABELS={kb:{move:'A / D',clone:/^O 分身術/,shrine:/按 F/},touch:{move:'◀',clone:/^化 分身術/,shrine:/輕觸/},pad:{move:'左搖桿',clone:/^LB 分身術/,shrine:/按 Back/}};
H.test(async t=>{
  await t.serve();   // over http: the tutorial / hints flags are written to localStorage
  for(const DEV of DEVS)await walk(t,DEV,false);
  if(DEVS.includes('kb'))await walk(t,'kb',true);
},{timeout:600000});
async function walk(t,DEV,SKIP){
  const tag=DEV+(SKIP?'-skip':'');t.section(tag);
  const p=await t.page(DEV==='touch'?H.TOUCH:H.DESKTOP,{pad:DEV==='pad',tag});
  await p.goto(t.URL);await p.waitForFunction(()=>window.__game&&window.__game.mode==='title');
  await p.waitForTimeout(400);
  // the first input comes from the real device, so the labels follow it
  if(DEV==='kb')await p.keyboard.press('ArrowDown');
  else if(DEV==='touch')await p.touchscreen.tap(30,370);
  else{await p.evaluate(()=>{window.__pad.axes[1]=1;});await p.waitForTimeout(120);await p.evaluate(()=>{window.__pad.axes[1]=0;});await p.waitForTimeout(120);}
  await p.waitForTimeout(200);
  const st=await p.evaluate(()=>({mode:__game.mode,sub:__game.titleSub,dev:__game.lastDev}));
  t.ok(st.mode==='title'&&st.sub==='main','first input leaves the title on its main menu '+JSON.stringify(st));
  if(DEV!=='touch')t.ok(st.dev===DEV,'first input picks the device ('+st.dev+')');
  await p.evaluate(()=>{const g=__game;g.halt();
    window.__log=[];window.__T=0;let lastH=null,lastC=null,lastB=null,lastToast=null;
    window.__watch=()=>{const h=g.hintMsg,cd=g.tutCard,bn=g.banner;const cl=cd?cd.id+'|'+cd.ph+'|'+cd.line+'|'+(cd.fb||(cd.soft?cd.gentle:cd.sub)):null;
      const t=Math.round(__T*10)/10,el=g.run?Math.round(g.run.elapsed*10)/10:0;
      if(h&&h!==lastH)__log.push({t,el,k:'hint',text:h,shot:1});lastH=h;
      if(cl&&cl!==lastC)__log.push({t,el,k:'card',text:cl,shot:cd.ph==='step'&&(!lastC||lastC.split('|')[0]!==cd.id)?1:0});lastC=cl;
      const bt=bn?bn.t+' / '+bn.s+(bn.v?' / '+bn.v:''):null;if(bt&&bt!==lastB)__log.push({t,el,k:'banner',text:bt});lastB=bt;};
  });
  let shotN=0;
  const snap=name=>{const n=tag+'-'+String(++shotN).padStart(2,'0')+'-'+name;return p.evaluate(()=>__game.render()).then(()=>t.shot(p,n));};
  async function run(sec,policy,stop){
    const pend=[];let done=false;
    while(sec>0&&!done){const r=await p.evaluate(([n,pol,stopS])=>{const g=__game,fresh=[];const L0=__log.length;
        const P=()=>g.P;let stopped=false;
        for(let i=0;i<n;i++){window.__pol&&window.__pol(pol);g.step(1/60);__T+=1/60;__watch();
          if(stopS&&eval(stopS)){stopped=true;break;}}
        for(let i=L0;i<__log.length;i++)fresh.push(__log[i]);return {fresh,stopped};},[30,policy,stop||null]);
      sec-=.5;for(const e of r.fresh)if(e.shot)pend.push({e,at:0});
      for(const q of pend.splice(0))await snap(q.e.k+'-'+q.e.text.slice(0,10).replace(/[^\w\u4e00-\u9fff]/g,''));
      if(r.stopped)done=true;}
    return done;
  }
  await p.evaluate(()=>{const g=__game;const K={};
    const tap=k=>{g.press(k);K[k]=2;};
    window.__pol=pol=>{for(const k in K){if(--K[k]<=0){g.release(k);delete K[k];}}
      const P=g.P;window.__f=(window.__f||0)+1;const f=__f;
      if(pol==='story'){if(f%40===0)tap('start');return;}
      if(!P)return;
      if(pol==='tut'){const c=g.tutCard;if(!c){g.release('right');return;}
        if(c.ph!=='step')return;
        if(c.id==='move'){if(f%120<50)g.press('right');else if(f%120<100){g.release('right');g.press('left');}else{g.release('left');if(f%120===110)tap('jump');}}
        else{g.release('left');g.release('right');}
        const post=g.enemies.find(e=>e.tut);
        if(c.id==='light'&&post){const dx=post.x-P.x;if(Math.abs(dx)>80||Math.sign(dx)!==P.face){g.press(dx>0?'right':'left');}else{g.release('right');g.release('left');if(f%9===0)tap('attack');}}
        if(c.id==='dodge'&&f%60===0)tap('dodge');
        if((c.id==='perfect'||c.id==='counter')&&post){const dx=post.x-P.x;if(Math.abs(dx)>120)g.press(dx>0?'right':'left');else{g.release('right');g.release('left');}
          if(post.state==='wind'&&post.t>=post.seq[0].w-.1&&P.state!=='dodge'&&!window.__dd){tap('dodge');window.__dd=1;}if(post.state!=='wind')window.__dd=0;
          if(P.counterT>0&&f%3===0)tap('attack');}
        if(c.id==='heavy'){if(f%90===0)g.press('heavy');if(f%90===60)g.release('heavy');}
        if(c.id==='heal'&&f%60===0)tap('heal');
        return;}
      if(pol==='walk'){   // walk right, swing at whatever is close, dodge now and then, drink when low; keep the monkey alive
        if(P.hp<P.maxHp*.25&&!g.bossStarted)P.hp=P.maxHp*.5;
        if(Math.abs(P.x-g.SHRINE_X)<60&&!window.__shr){window.__shr=f;}
        if(window.__shr&&f-window.__shr<300){g.release('right');if(f-window.__shr===200)tap('interact');if(g.shopOpen&&f-window.__shr>260)tap('dodge');return;}
        let near=null,nd=1e9;for(const e of g.enemies){if(e.dead||e.tut)continue;const d=Math.abs(e.x-P.x);if(d<nd){nd=d;near=e;}}
        if(near&&nd<130){g.release('right');if(f%10===0)tap('attack');if(f%97===0)tap('dodge');}else g.press('right');
        if(P.hp<P.maxHp*.45&&P.gourd>0&&f%30===0)tap('heal');
        if(g.shopOpen)tap('dodge');
        return;}
    };});
  // title: 開始旅程 → difficulty (the shown selection) → prologue
  await snap('title');
  await p.evaluate(()=>{const g=__game;for(let i=0;i<5&&g.titleSub!=='main';i++){g.press('dodge');g.release('dodge');}for(let i=0;i<9&&g.titleSel!==0;i++){g.press('up');g.release('up');}g.press('start');g.release('start');});   // 開始旅程
  await p.evaluate(()=>{__game.render();});
  t.ok(await p.evaluate(()=>__game.titleSub==='diff'),'開始旅程 opens the difficulty choice');
  await snap('diff');
  await p.evaluate(()=>{__game.press('start');__game.release('start');});
  t.ok(await p.evaluate(()=>__game.mode==='story'),'difficulty → prologue');
  await run(3,'none');await snap('prologue');
  t.ok(await run(40,'story','g.mode==="play"'),'the prologue leads into play');
  t.ok(await p.evaluate(()=>!!__game.tut),'a fresh save starts with the tutorial');
  await run(4,'none');await snap('banner');
  if(SKIP){await run(1.5,'none');await p.evaluate(()=>__game.press('interact'));await run(1.5,'none');await p.evaluate(()=>__game.release('interact'));await snap('skipped');
    t.ok(await p.evaluate(()=>(!__game.tut||__game.tut.mode==='skip')&&localStorage.getItem('gunpo-tutorial')==='done'),'holding 互動 for a second skips the tutorial (saved as done)');
    await run(3,'none');t.ok(await p.evaluate(()=>!__game.tut),'the 結界 burns away and play goes on');
    await p.context().close();t.contexts=t.contexts.filter(c=>c!==p.context());return;}
  t.ok(await run(200,'tut','!g.tut'),'the tutorial is completed');
  const T=await p.evaluate(()=>__T);t.ok(T<80,'tutorial done by '+Math.round(T)+' s');
  t.ok(await run(150,'walk','g.bossStarted'),'walked through 第一回 to the boss');
  await run(25,'walk');await snap('boss');
  const hk=await p.evaluate(()=>({done:__game.hintDone,tut:localStorage.getItem('gunpo-tutorial'),ls:JSON.parse(localStorage.getItem('gunpo-hints')||'[]')}));
  t.ok(hk.tut==='done','gunpo-tutorial saved as done');
  t.ok(['pango','shield','pine','archer','clone'].every(k=>hk.done.includes(k)&&hk.ls.includes(k)),'enemy / 分身 hints shown and remembered '+JSON.stringify(hk.ls));
  const log=await p.evaluate(()=>__log);
  fs.writeFileSync(path.join(t.out,tag+'-log.txt'),log.map(e=>String(e.t).padStart(6)+String(e.el).padStart(7)+' '+e.k.padEnd(6)+' '+e.text).join('\n')+'\n');
  const L=LABELS[DEV];
  // 識破 (perfect) hands straight over to 反擊 (counter) without a stamp of its own
  const cards=['move','light','dodge','counter','heavy','heal'];
  const stamped=cards.filter(id=>log.some(e=>e.k==='card'&&e.text.startsWith(id+'|stamp|')));
  t.ok(stamped.length===cards.length&&log.some(e=>e.k==='card'&&e.text.startsWith('perfect|step|')),'all seven cards done ('+stamped.join(',')+' stamped, perfect → counter)');
  const mv=log.find(e=>e.k==='card'&&e.text.startsWith('move|step|'));
  t.ok(mv&&mv.text.includes('⟦'+L.move),'move card names the '+DEV+' buttons: '+(mv&&mv.text.split('|')[2]));
  const cl=log.find(e=>e.k==='hint'&&/分身術/.test(e.text));t.ok(cl&&L.clone.test(cl.text),'分身術 hint: '+(cl&&cl.text));
  // the shrine hint retires itself once the 修習 panel has been opened, so a quick player may never see it
  const sh=log.find(e=>e.k==='hint'&&/土地祠/.test(e.text));
  if(sh)t.ok(L.shrine.test(sh.text),'shrine hint names the '+DEV+' input: '+sh.text);else t.log('    (shrine hint not needed: the shrine was opened first)');
  t.ok(log.some(e=>e.k==='banner'&&/^第一回/.test(e.text)),'第一回 banner shown');   // (the 土地祠 banner only shows when walking in, not when the shrine is opened first)
  await p.context().close();t.contexts=t.contexts.filter(c=>c!==p.context());
}
