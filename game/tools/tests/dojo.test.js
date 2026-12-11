// 修行場: no tutorial in the dojo, the 木人 winds up with its ring and a real L press in the gold window is recorded as 識破.
// Runs in real time.
'use strict';
const H=require('./harness');
const sleep=H.sleep;
async function waitFor(pg,fn,arg,ms=15000,step=40){const t0=Date.now();while(Date.now()-t0<ms){const v=await pg.evaluate(fn,arg);if(v)return v;await sleep(step);}return null;}
H.test(async t=>{
  const pg=await t.page(H.DESKTOP);
await t.boot(pg,{},{wait:1000});
await pg.evaluate(()=>{__game.startDojo();__game.setDojoMode(1);});await sleep(4000);
t.ok(await pg.evaluate(()=>__game.tut===null),'no tutorial in the dojo');
const dx=await pg.evaluate(()=>{const d=__game.enemies.find(e=>e.type==='dummy');return d.x-__game.P.x;});
await pg.keyboard.down('KeyD');await sleep(Math.max(0,(dx-140)/270*1000));await pg.keyboard.up('KeyD');
let ok=false;
for(let k=0;k<5&&!ok;k++){const r=await waitFor(pg,()=>{const e=__game.enemies.find(e=>e.type==='dummy');if(e.state!=='wind')return null;const c=e.seq[e.si];const r=c.w-e.t;return r<=.15?r:null;},null,8000,8);
  if(k===0)await t.shot(pg,'dojo_ring');
  await pg.keyboard.press('KeyL');ok=!!await waitFor(pg,()=>__game.dojo.st.perfect>0,null,1200);}
t.ok(ok,'dojo: 識破 on the 木人 is recorded');
});
