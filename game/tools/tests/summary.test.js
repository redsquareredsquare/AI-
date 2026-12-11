// 旅程回顧 (the journey summary after the last boss) in three save states, at 960×540 and on a phone (844×390, touch):
// the right epithet and next-step entries for each state, every tap target at least 30 css px, and a screenshot of each.
// Ported from the 11c summary-variants.js (which printed these; here they are checked).
const H=require('./harness');
const CASES=[
  {name:'first-hard-nodeath',save:{diff:2,ch:3,ng:0,up:{},ess:10,elapsed:3312,stats:{hits:2100,perfect:88,deaths:0,counters:44,taken:60},cp:'shrine'},ach:[],
    ep:'不倒',items:['ng','shade','rush','trial','ring','dojo']},
  {name:'ng2-shade-beaten',save:{diff:0,ch:3,ng:1,up:{hp:3},ess:10,elapsed:1500,stats:{hits:900,perfect:12,deaths:3,counters:8,taken:90},cp:'shrine'},ach:['journey','shade','ch1','ch2'],best:'1400',
    ep:'行者',items:['ng','rush','trial','ring','dojo']},
  {name:'struggler',save:{diff:1,ch:3,ng:0,up:{},ess:10,elapsed:5400,stats:{hits:1300,perfect:9,deaths:21,counters:4,taken:400},cp:'shrine'},ach:[],best:'4000',
    ep:'百折',items:['ng','shade','rush','trial','ring','dojo']}];
H.test(async t=>{
  for(const C of CASES)for(const phone of [false,true]){
    const label=C.name+(phone?' phone':' 960');
    const pg=await t.page(phone?H.TOUCH:H.DESKTOP,{tag:label});
    const store={'gunpo-tutorial':'done','gunpo-save':C.save,'gunpo-ach':{u:C.ach,c:0,s:0}};if(C.best)store['gunpo-best-'+C.save.diff]=C.best;
    await t.boot(pg,store,{wait:300});
    await pg.evaluate(()=>{const g=__game;g.halt();g.press('start');g.release('start');for(let i=0;i<30;i++)g.step(1/60);g.startBoss();for(let i=0;i<120;i++)g.step(1/60);
      const B=g.boss;B.hp=0;B.state='dying';B.t=0;for(let i=0;i<60*12&&g.mode!=='story';i++)g.step(1/60);
      g.press('dodge');g.release('dodge');g.press('dodge');g.release('dodge');for(let i=0;i<60*3.2;i++)g.step(1/60);g.render();});
    await t.shot(pg,C.name+(phone?'-phone':'-960'));
    const r=await pg.evaluate(()=>({mode:__game.mode,j:__game.journey,hr:__game.hitRects.map(h=>[h.id,h.w,h.h])}));
    t.ok(r.mode==='win'&&!!r.j,label+': on the summary ('+r.mode+')');
    if(!r.j)continue;
    t.ok(r.j.ep===C.ep,label+': epithet '+r.j.ep+' (want '+C.ep+')');
    t.ok(JSON.stringify(r.j.items)===JSON.stringify(C.items),label+': entries '+r.j.items.join(','));
    const k=phone?390/540:1,small=r.hr.filter(h=>h[1]*k<30||h[2]*k<30);
    t.ok(r.hr.length>=C.items.length&&!small.length,label+': '+r.hr.length+' tap targets, none under 30 css px '+JSON.stringify(small));
    await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());
  }
},{timeout:180000});
