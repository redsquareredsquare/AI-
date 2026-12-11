// Shared harness for the browser tests in this folder.
// Every test opens game/index.html of THIS checkout (resolved from this file), so a copy of the repo always tests itself.
// A test file is a plain node script:
//   const H=require('./harness');
//   H.test(async t=>{const pg=await t.page();await t.boot(pg,{'gunpo-tutorial':'done'},{halt:true});t.ok(...);});
// It prints one line per check ("  ok   …" / "  FAIL …"), then "RESULT: PASS (n checks)" or "RESULT: FAIL (k of n failed)",
// and exits 1 on any failed check, uncaught exception, timeout or page / console error (unless allowErrors is set).
'use strict';
const path=require('path'),fs=require('fs'),{pathToFileURL}=require('url');
let playwright;
try{playwright=require('playwright');}catch(e){console.error('These tests need Playwright: npm i -g playwright && npx playwright install chromium, then export NODE_PATH=$(npm root -g) so Node finds the global install');process.exit(2);}
const {chromium,devices}=playwright;

const GAME=path.resolve(__dirname,'..','..','index.html');
const URL=pathToFileURL(GAME).href;
const OUT_ROOT=process.env.TEST_OUT||path.join(__dirname,'out');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DESKTOP={viewport:{width:960,height:540},deviceScaleFactor:1};
const PHONE=Object.assign({},devices['iPhone 13 landscape'],{deviceScaleFactor:1});   // 750×342 css, touch, coarse pointer
const TOUCH={viewport:{width:844,height:390},deviceScaleFactor:1,isMobile:true,hasTouch:true};
// a stub gamepad: window.__pad.buttons[i].pressed / value, window.__pad.axes
const PAD_STUB=()=>{window.__pad={id:'stub pad',connected:true,index:0,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};navigator.getGamepads=()=>[window.__pad];};

class T{
  constructor(name){
    this.name=name;this.checks=0;this.fails=[];this.errs=[];this.contexts=[];this.browsers=[];
    this.out=path.join(OUT_ROOT,name);fs.mkdirSync(this.out,{recursive:true});
    this.URL=URL;this.GAME=GAME;this.sleep=sleep;this.servers=[];
  }
  // serve this checkout's game folder over http and make boot() use it (headless Chromium can lose file:// localStorage
  // written just before a reload); returns the page URL
  serve(){const http=require('http'),dir=path.dirname(GAME),base=path.basename(GAME);
    return new Promise(res=>{const s=http.createServer((q,r)=>{let u=decodeURIComponent(q.url.split('?')[0]);if(u==='/')u='/'+base;const f=path.join(dir,u);
      if(!f.startsWith(dir+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile()){r.writeHead(404);r.end();return;}
      r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream'});fs.createReadStream(f).pipe(r);});
      s.listen(0,'127.0.0.1',()=>{this.servers.push(s);this.URL='http://127.0.0.1:'+s.address().port+'/'+base;res(this.URL);});});}
  log(...a){console.log(...a);}
  section(s){console.log('\n== '+s);}
  ok(c,msg){this.checks++;if(c)console.log('  ok   '+msg);else{this.fails.push(msg);console.log('  FAIL '+msg);}return !!c;}
  near(a,b,e){return Math.abs(a-b)<=(e===undefined?.01:e);}
  // launch a browser (one is shared unless options differ); audio:true lets the AudioContext start without a gesture
  async launch(o={}){
    const key=JSON.stringify(o);const have=this.browsers.find(b=>b.key===key);if(have)return have.b;
    const args=[];if(o.audio)args.push('--autoplay-policy=no-user-gesture-required');if(o.args)args.push(...o.args);
    const b=await chromium.launch({args});this.browsers.push({key,b});return b;
  }
  // a fresh context + page; ctx = playwright context options (default 960×540 desktop), o.init = init script, o.pad = gamepad stub,
  // o.browser = launch options, o.fonts = true to fetch the real web font (default: blocked, so tests never wait on the network)
  async page(ctx,o={}){
    const b=await this.launch(o.browser||{});
    const c=await b.newContext(Object.assign({},ctx||DESKTOP));this.contexts.push(c);
    if(!o.fonts)await c.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.fulfill({status:200,contentType:'text/css',body:''}));
    if(o.pad)await c.addInitScript(PAD_STUB);
    if(o.init)await c.addInitScript(o.init);
    const pg=await c.newPage();const tag=o.tag?o.tag+': ':'';
    pg.on('pageerror',e=>this.errs.push(tag+'pageerror: '+e.message+' '+String(e.stack||'').split('\n')[1]));
    pg.on('console',m=>{if(m.type()==='error')this.errs.push(tag+'console: '+m.text());});
    return pg;
  }
  // load the game with exactly this localStorage (values that are not strings are JSON.stringified), wait for it, optionally halt the rAF loop
  async boot(pg,store,o={}){
    await pg.goto(this.URL);
    await pg.evaluate(st=>{localStorage.clear();for(const k in st)localStorage.setItem(k,typeof st[k]==='string'?st[k]:JSON.stringify(st[k]));},store||{});
    await pg.reload();
    await pg.waitForFunction(()=>window.__game&&window.__game.mode,null,{timeout:15000});
    await pg.waitForTimeout(o.wait===undefined?700:o.wait);
    if(o.halt)await pg.evaluate(()=>__game.halt());
  }
  async reload(pg,o={}){await pg.reload();await pg.waitForFunction(()=>window.__game&&window.__game.mode,null,{timeout:15000});await pg.waitForTimeout(o.wait===undefined?600:o.wait);if(o.halt)await pg.evaluate(()=>__game.halt());}
  E(pg,fn,arg){return pg.evaluate(fn,arg);}
  // halted pages: advance n frames of 1/60 s, then draw once
  step(pg,n,render=true){return pg.evaluate(([n,r])=>{for(let i=0;i<n;i++)__game.step(1/60);if(r)__game.render();},[n||1,render]);}
  // press + release a game action (not a key) through the input hooks
  act(pg,a){return pg.evaluate(a=>{__game.press(a);__game.release(a);},a);}
  // poll fn in the page until it returns something truthy (or ms passes); returns that value or null
  async until(pg,fn,ms=15000,arg,every=50){const t0=Date.now();while(Date.now()-t0<ms){const v=await pg.evaluate(fn,arg);if(v)return v;await sleep(every);}return null;}
  // the canvas rectangle in css pixels, and a tap / click at game coordinates (960×540 space)
  canvasBox(pg){return pg.evaluate(()=>{const r=document.getElementById('c').getBoundingClientRect();return{l:r.left,t:r.top,w:r.width,h:r.height};});}
  async tapGame(pg,x,y,wait=150){const r=await this.canvasBox(pg);await pg.touchscreen.tap(r.l+x/960*r.w,r.t+y/540*r.h);if(wait)await pg.waitForTimeout(wait);}
  // hit rects (the game's tap targets) matching a predicate source like "h.tag==='relicRow2'"; renders first
  hitRects(pg,pred){return pg.evaluate(src=>{__game.render();const f=new Function('h','return '+src);return __game.hitRects.filter(h=>f(h)).map(h=>({x:h.x,y:h.y,w:h.w,h:h.h,tag:h.tag}));},pred);}
  async tapRect(pg,pred,which=0,wait=150){const R=await this.hitRects(pg,pred);const h=which<0?R[R.length+which]:R[which];if(!h)return false;await this.tapGame(pg,h.x+h.w/2,h.y+h.h/2,wait);return true;}
  async shot(pg,name){if(process.env.TEST_SHOTS==='0')return;try{await pg.screenshot({path:path.join(this.out,name+'.png')});}catch(e){console.log('  (screenshot '+name+' failed: '+e.message+')');}}
  async close(){for(const c of this.contexts)await c.close().catch(()=>{});for(const b of this.browsers)await b.b.close().catch(()=>{});for(const s of this.servers)s.close();this.contexts=[];this.browsers=[];this.servers=[];}
}

// run one test body. o.timeout (ms, default 10 min; env TEST_TIMEOUT overrides), o.allowErrors to not fail on page errors
function test(fn,o={}){
  const file=require.main&&require.main.filename||'test';
  const name=path.basename(file).replace(/\.test\.js$/,'').replace(/\.js$/,'');
  const t=new T(name);const t0=Date.now();
  let done=false;
  const finish=async(extra)=>{
    if(done)return;done=true;
    if(extra)t.ok(false,extra);
    await t.close();
    if(!o.allowErrors)t.ok(t.errs.length===0,'no page / console errors'+(t.errs.length?' '+JSON.stringify(t.errs.slice(0,8)):''));
    const secs=((Date.now()-t0)/1000).toFixed(0);
    if(t.fails.length){console.log('\nFAILED CHECKS:\n'+t.fails.map(f=>'  - '+f).join('\n'));console.log(`RESULT: FAIL (${t.fails.length} of ${t.checks} failed, ${secs}s)`);}
    else console.log(`RESULT: PASS (${t.checks} checks, ${secs}s)`);
    process.exit(t.fails.length?1:0);
  };
  const limit=+(process.env.TEST_TIMEOUT||o.timeout||600000);
  const timer=setTimeout(()=>finish('timed out after '+(limit/1000)+' s'),limit);timer.unref&&timer.unref();
  console.log('test '+name+' → '+URL);
  Promise.resolve().then(()=>fn(t)).then(()=>finish(),e=>finish('uncaught: '+(e&&e.stack||e)));
}

module.exports={test,URL,GAME,OUT_ROOT,DESKTOP,PHONE,TOUCH,PAD_STUB,devices,sleep};
