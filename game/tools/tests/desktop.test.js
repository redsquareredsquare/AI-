// Desktop (mouse + keyboard, no touch) is untouched by the touch work: the on-screen pad stays hidden, the settings carry no
// 觸控配置 row, the title / settings / 百妖錄 / pause / shop screens have their usual tap areas, and a mouse click on a
// title row resolves through the same hit areas.
// With DESK_BASE=<git revision or path to another game/index.html> the hit areas and settings rows of every screen are also
// compared one for one with that copy (the 11a desk.js check), e.g.  DESK_BASE=5bd8182 node desktop.test.js
const H=require('./harness');const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process'),{pathToFileURL}=require('url');
function dump(pg){
  return pg.evaluate(()=>{const g=__game;g.halt();const out={};const st=n=>{for(let i=0;i<n;i++)g.step(1/60);g.render();};const P=k=>{g.press(k);g.release(k);};
    const snap=n=>{out[n]=g.hitRects.map(h=>[h.x,h.y,h.w,h.h].map(v=>Math.round(v*10)/10).join(','));out[n+'Tags']=g.hitRects.map(h=>h.tag||'');};
    const title=p=>{const i=g.mainLabels.findIndex(l=>l.startsWith(p));while(g.titleSel!==i)P('down');P('attack');st(3);};
    st(5);snap('title');out.labels=g.mainLabels.slice();title('設定');snap('set0');out.rows0=g.setRows();P('spell');st(2);snap('set1');out.rows1=g.setRows();P('dodge');st(2);
    title('百妖錄');snap('lore');P('dodge');st(2);
    g.tutorialOff();P('start');g.newRun(1);for(let k=0;k<4000&&g.mode!=='play';k++){g.step(1/60);if(k%10===0)P('start');}st(30);
    out.padPlay=getComputedStyle(document.getElementById('pad')).display;
    P('pause');st(2);snap('pause');P('pause');st(2);g.openShop(0);st(3);snap('shop');g.closeShop();st(2);
    out.pad=getComputedStyle(document.getElementById('pad')).display;out.dev=g.lastDev;return out;});
}
async function load(t,url){const pg=await t.page(H.DESKTOP);await pg.goto(url);await pg.evaluate(()=>localStorage.clear());await pg.reload();
  await pg.waitForFunction(()=>window.__game&&__game.mode==='title');await pg.waitForTimeout(500);return pg;}
H.test(async t=>{
  const a=await dump(await load(t,t.URL));
  t.ok(a.pad==='none'&&a.padPlay==='none','the touch pad stays hidden on a desktop (title / play: '+a.padPlay+' / '+a.pad+')');
  t.ok(a.dev!=='touch','no touch device detected ('+a.dev+')');
  t.ok(![...a.rows0,...a.rows1].includes('觸控配置'),'no 觸控配置 (touch layout editor) row in the settings');
  t.ok(a.title.length>=a.labels.length,'every title item has a tap area ('+a.title.length+' for '+a.labels.length+' items)');
  t.ok(!a.titleTags.some(g=>/^title\d/.test(g)),'title uses the desktop list, not the touch button grid');
  for(const k of ['set0','set1','lore','pause','shop'])t.ok(a[k].length>0,k+' screen has tap areas ('+a[k].length+')');
  // a real mouse click on the 設定 row opens the settings
  {const pg=await load(t,t.URL);
    const r=await pg.evaluate(()=>{const g=__game;g.render();const i=g.mainLabels.findIndex(l=>l.startsWith('設定'));const h=g.hitRects[i];return h&&{x:h.x+h.w/2,y:h.y+h.h/2};});
    const b=await t.canvasBox(pg);await pg.mouse.click(b.l+r.x/960*b.w,b.t+r.y/540*b.h);await pg.waitForTimeout(150);
    t.ok(await pg.evaluate(()=>__game.mode==='title'&&__game.titleSub==='settings'),'a mouse click on 設定 opens the settings');
    t.ok(await pg.evaluate(()=>getComputedStyle(document.getElementById('pad')).display==='none'&&__game.lastDev!=='touch'),'still no pad after a mouse click');}
  // optional: compare with another copy of the game
  const B=process.env.DESK_BASE;
  if(B){let file=B;
    if(!fs.existsSync(B)){file=path.join(t.out,'base-index.html');
      fs.writeFileSync(file,execFileSync('git',['show',B+':game/index.html'],{cwd:path.dirname(t.GAME),maxBuffer:64<<20}));}
    t.section('compare with '+B);
    const c=await dump(await load(t,pathToFileURL(path.resolve(file)).href));
    for(const k of Object.keys(c)){if(/Tags$/.test(k))continue;const same=JSON.stringify(a[k])===JSON.stringify(c[k]);
      t.ok(same,'same '+k+(same?'':'\n      new  '+JSON.stringify(a[k])+'\n      base '+JSON.stringify(c[k])));}}
},{timeout:180000});
