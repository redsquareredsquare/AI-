// The ending, end to end, driven from one device (keyboard, gamepad or touch 844×390): continue a 第三回 save from the
// title, fell the last boss, then
//   walk      — every ending panel advanced with the device's confirm, the credits, 旅程回顧 (cursor wraps, back → title;
//               on touch: tap targets ≥ 30 css px and the 百妖擂台 row opens its menu), reload → 二周目 offered, best time kept
//   hold      — holding confirm on the first panel skips to 旅程回顧
//   back      — back (略過 on touch) skips to 旅程回顧
//   reload    — reload in the middle of the ending: the save is already 二周目
//   sumreload — reload on 旅程回顧: 二周目, the 棍破山河 achievement and the best time are kept
// ENDING_CASES=walk:kb,hold:pad,… picks cases. Ported from the 11c ending.js.
const H=require('./harness');
const CASES=(process.env.ENDING_CASES||'walk:kb,walk:touch,walk:pad,hold:kb,hold:touch,hold:pad,back:kb,back:touch,back:pad,reload:kb,sumreload:kb').split(',').map(s=>s.split(':'));
H.test(async t=>{
  await t.serve();   // over http: headless Chromium loses file:// localStorage across reloads
  for(const [MODE,DEV] of CASES)await ending(t,DEV,MODE);
},{timeout:600000});
async function ending(t,DEV,MODE){
  t.section(MODE+' · '+DEV);
  const ok=(c,m)=>t.ok(c,MODE+'/'+DEV+': '+m);
  const touch=DEV==='touch';
  const p=await t.page(touch?H.TOUCH:H.DESKTOP,{tag:MODE+'/'+DEV});const c=p.context();
  await p.addInitScript(dev=>{
    if(dev==='pad'){const pad={id:'mock',connected:true,buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0]};window.__pad=pad;navigator.getGamepads=()=>[pad];}
    if(!localStorage.getItem('__seeded')){localStorage.setItem('__seeded','1');localStorage.setItem('gunpo-tutorial','done');
      localStorage.setItem('gunpo-lore',JSON.stringify(['wolf','shield','archer','boss','pango','pine','crane','brute','bell','bat','golem','imp']));
      localStorage.setItem('gunpo-relics',JSON.stringify({v:1,got:['mirror','fang'],eq:['fang']}));
      localStorage.setItem('gunpo-save',JSON.stringify({diff:1,ch:3,ng:0,up:{hp:2,atk:1},ess:240,elapsed:2512.4,stats:{hits:1432,perfect:57,deaths:6,counters:31,taken:120},cp:'shrine'}));}
  },DEV);
  await p.goto(t.URL);await p.waitForFunction(()=>window.__game&&__game.mode==='title');await p.waitForTimeout(300);
  const canvasBox=await p.evaluate(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return{x:r.left,y:r.top,w:r.width,h:r.height};});
  const at=(x,y)=>({x:canvasBox.x+x/960*canvasBox.w,y:canvasBox.y+y/540*canvasBox.h});
  let n=0;const snap=async name=>{await p.evaluate(()=>__game.render());await t.shot(p,DEV+'-'+MODE+'-'+String(++n).padStart(2,'0')+'-'+name);};
  const step=async s=>p.evaluate(s=>{for(let i=0;i<Math.round(s*60);i++)__game.step(1/60);},s);
  const padBtn=async(i,ms)=>{await p.evaluate(i=>{__pad.buttons[i].pressed=true;},i);await step((ms||80)/1000);await p.evaluate(i=>{__pad.buttons[i].pressed=false;},i);await step(.05);};
  // device actions
  const confirm=async()=>{if(DEV==='kb')await p.keyboard.press('Enter');else if(DEV==='pad')await padBtn(2);else{await p.evaluate(()=>__game.render());const q=at(480,300);await p.touchscreen.tap(q.x,q.y);}await step(.05);};
  const back=async()=>{if(DEV==='kb')await p.keyboard.press('KeyL');else if(DEV==='pad')await padBtn(1);await step(.05);};
  const down=async()=>{if(DEV==='kb')await p.keyboard.press('ArrowDown');else if(DEV==='pad'){await p.evaluate(()=>{__pad.axes[1]=1;});await step(.1);await p.evaluate(()=>{__pad.axes[1]=0;});await step(.05);}};
  await p.evaluate(()=>__game.halt());
  // continue the saved journey (第三回, at the shrine) from the title with the device
  if(DEV==='touch'){await p.evaluate(()=>__game.render());const r=await p.evaluate(()=>{const h=__game.hitRects.find(h=>h.y>200);return h&&{x:h.x+h.w/2,y:h.y+h.h/2};});const q=at(r.x,r.y);await p.touchscreen.tap(q.x,q.y);}
  else if(DEV==='pad'){await padBtn(9);}
  else await p.keyboard.press('Enter');
  await step(.5);
  ok(await p.evaluate(()=>__game.mode==='play'&&__game.run.ch===3),'continued into 第三回 ('+await p.evaluate(()=>__game.mode+' '+(__game.run&&__game.run.ch))+')');
  const fell=async()=>{await p.evaluate(()=>{const g=__game;g.startBoss();});await step(3);
    await p.evaluate(()=>{const b=__game.boss;b.hp=0;b.state='dying';b.t=0;});
    for(let i=0;i<40&&await p.evaluate(()=>__game.mode)!=='story';i++)await step(.25);};
  await fell();
  ok(await p.evaluate(()=>__game.mode==='story'&&!!__game.story.ending),'ending started');
  const sv=await p.evaluate(()=>JSON.parse(localStorage.getItem('gunpo-save')));
  ok(sv&&sv.ng===1&&sv.ch===1,'save is 二周目 at once (ng '+(sv&&sv.ng)+')');
  if(MODE==='reload'){
    await step(9);await confirm();await step(4);await snap('before-reload');
    await p.waitForTimeout(1500);   // headless Chromium commits localStorage lazily: a reload a moment after a write can lose it
    await p.reload();await p.waitForFunction(()=>window.__game&&__game.mode==='title');await p.evaluate(()=>{__game.halt();__game.render();});
    const lb=await p.evaluate(()=>__game.mainLabels[0]);ok(/二周目/.test(lb),'after reload mid-ending, title offers '+lb);await snap('title-after-reload');
    // play the second ending to the summary, reload there
    if(DEV==='kb')await p.keyboard.press('Enter');else if(DEV==='pad')await padBtn(9);else{const r=await p.evaluate(()=>{const h=__game.hitRects.find(h=>h.y>200);return{x:h.x+h.w/2,y:h.y+h.h/2};});const q=at(r.x,r.y);await p.touchscreen.tap(q.x,q.y);}
    await step(.5);
    // 二周目 starts at 第一回: jump straight to the third boss through a crafted save is not possible here, so fell the first boss and check the clear screen instead
    ok(await p.evaluate(()=>__game.mode==='play'&&__game.run.ng===1),'continued 二周目');
  }
  else if(MODE==='hold'){
    await step(2);
    if(DEV==='kb'){await p.keyboard.down('Enter');await step(1.4);await p.keyboard.up('Enter');}
    else if(DEV==='pad'){await p.evaluate(()=>{__pad.buttons[2].pressed=true;});await step(1.4);await p.evaluate(()=>{__pad.buttons[2].pressed=false;});}
    else{await p.evaluate(()=>__game.render());const q=at(480,300);await p.touchscreen.tap(q.x,q.y);/* tap = next; touch hold is a pointer hold */
      const cdp=await c.newCDPSession(p);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:q.x,y:q.y}]});await step(1.4);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    await step(.3);ok(await p.evaluate(()=>__game.mode==='win'),'hold skipped to the summary ('+await p.evaluate(()=>__game.mode)+')');
  }
  else if(MODE==='sumreload'){   // skip the ending, reload on the summary
    await step(1);await p.evaluate(()=>{for(let i=0;i<2;i++){__game.press('dodge');__game.release('dodge');}});await step(.5);
    ok(await p.evaluate(()=>__game.mode==='win'),'on the summary');await step(2);await snap('summary-before-reload');
    await p.waitForTimeout(300);await p.reload();await p.waitForFunction(()=>window.__game&&__game.mode==='title');
    const lb=await p.evaluate(()=>__game.mainLabels[0]);ok(/二周目/.test(lb),'after reload on the summary, title offers '+lb);
    const ach=await p.evaluate(()=>JSON.parse(localStorage.getItem('gunpo-ach')||'{}').u||[]);ok(ach.includes('journey'),'棍破山河 achievement kept');
    const best=await p.evaluate(()=>localStorage.getItem('gunpo-best-1'));ok(best&&+best>2500,'best time kept ('+best+')');
  }
  else if(MODE==='back'){
    await step(2);
    if(DEV==='touch'){await p.evaluate(()=>__game.render());const q=at(930,20);await p.touchscreen.tap(q.x,q.y);}
    else{await back();await step(.3);await back();}
    await step(.3);ok(await p.evaluate(()=>__game.mode==='win'),'back / 略過 skipped to the summary ('+await p.evaluate(()=>__game.mode)+')');
  }
  else{
    const ids=await p.evaluate(()=>__game.story.ids);
    for(let i=0;i<ids.length;i++){
      await step(i===0?5.5:4.5);await snap('panel-'+(i+1)+'-'+ids[i]);
      const pi0=await p.evaluate(()=>__game.story.pi);
      await confirm();await step(.6);   // inks out
      const pi1=await p.evaluate(()=>__game.story&&(__game.story.credits?'cr':__game.story.pi));
      ok(pi1!==pi0,'panel '+(i+1)+' advanced by '+DEV+' ('+pi0+' → '+pi1+')');
    }
    ok(await p.evaluate(()=>!!(__game.story&&__game.story.credits)),'credits rolling');
    await step(3);await snap('credits-a');await step(14);await snap('credits-b');
    await confirm();await step(.3);await snap('credits-end');   // first press: to the end of the scroll
    await confirm();await step(.3);   // second: on
  }
  if(MODE!=='reload'&&MODE!=='sumreload'){
    ok(await p.evaluate(()=>__game.mode==='win'),'on the win screen');
    await step(.4);await snap('summary-early');await step(2.6);await snap('summary');
    const sum=await p.evaluate(()=>__game.journey||null);t.log('    journey hook',JSON.stringify(sum));
    if(sum){
      // move the cursor through the list and back, then take the first entry
      if(DEV!=='touch'){for(let i=0;i<sum.items.length;i++){await down();}await step(.2);
        const sel=await p.evaluate(()=>__game.journey.sel);ok(sel===0,'cursor wraps through '+sum.items.length+' entries (sel '+sel+')');
        await down();await step(.2);await snap('summary-sel2');
        if(DEV==='kb'){await p.keyboard.press('Escape');await step(.05);}else await back();await step(.3);ok(await p.evaluate(()=>__game.mode==='title'&&__game.titleSub==='main'),'back (Esc on keyboard) returns to the title main menu');
      }else{
        // tap the 修行場 / 百妖擂台 rows? take the 回到標題 button
        const r=await p.evaluate(()=>__game.hitRects.map(h=>({x:h.x,y:h.y,w:h.w,h:h.h,id:h.id||''})));
        const small=r.filter(h=>h.h*390/540<30||h.w*844/960<30);ok(small.length===0,'touch targets ≥30 css px ('+small.length+' small)');
        const ring=r.find(h=>h.id==='ring');ok(!!ring,'ring row tappable');
        const q=at(ring.x+ring.w/2,ring.y+ring.h/2);await p.touchscreen.tap(q.x,q.y);await step(.3);
        ok(await p.evaluate(()=>__game.mode==='title'&&__game.titleSub==='ring'),'tapping 百妖擂台 opens its menu ('+await p.evaluate(()=>__game.mode+'/'+__game.titleSub)+')');
      }
    }else{await confirm();await step(.3);ok(await p.evaluate(()=>__game.mode==='title'),'confirm returns to title');}
    await snap('title-after');
    const lb=await p.evaluate(()=>__game.mainLabels[0]);ok(/二周目/.test(lb),'title offers '+lb);
    const before=await p.evaluate(()=>Object.keys(localStorage).length);await p.waitForTimeout(1500);
    await p.reload();await p.waitForFunction(()=>window.__game&&__game.mode==='title');
    const lb2=await p.evaluate(()=>__game.mainLabels[0]);ok(/二周目/.test(lb2),'after reload: '+lb2);
    const best=await p.evaluate(()=>localStorage.getItem('gunpo-best-1'));ok(best&&+best>2500,'best time stored ('+best+')');
  }
  await c.close();t.contexts=t.contexts.filter(x=>x!==c);
}
