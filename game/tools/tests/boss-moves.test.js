// 妖王新招 (task 12c): every new boss move, forced with __game.bossMove, in a 挑戰 fight (普通):
//   * its telegraph (a 預兆高對比 ring with 高對比 on) shows well before its hitbox / blast is live;
//   * a 識破 (a dodge just before the blow) turns it aside — no damage, the 識破 counter fires;
//   * the ring really is drawn with SET.hc on and not with it off;
// and the 怒變 at half HP on all four bosses: the boss turns every blow aside for the whole roar, the shockwave pushes the player
// back without hurting, the projectiles in flight are cleared, and nothing hurts the player during it or just after.
// Screenshots (telegraph / active frame of each move, the 怒變 mid-roar) land in out/boss-moves/.
'use strict';
const H=require('./harness');
const HINTS=JSON.stringify(['air','spell','clone','focus','shrine','dodge','heal','counter','heavy','pango','shield','pine','archer','bat','imp','brute','bell','ash','parasol','beetle','crane','thrust','pole','spirit']);
const DONE={'gunpo-ach':JSON.stringify({u:['journey'],c:0,s:0}),'gunpo-tutorial':'done','gunpo-hints':HINTS};
// boss chapter, move, phase, variant, player offset from the boss (px, toward the player)
const MOVES=[
  {c:1,m:'cleave',ph:1,v:0,dx:150,name:'狼王 沉月斬 (短)'},
  {c:1,m:'cleave',ph:2,v:1,dx:150,name:'狼王 沉月斬 (長, 怒)'},
  {c:1,m:'fang',ph:2,dx:260,name:'狼王 焚月連牙'},
  {c:2,m:'rings',ph:1,dx:80,name:'玄鶴 霜環三疊'},
  {c:2,m:'redive',ph:2,dx:200,name:'玄鶴 回翔'},
  {c:3,m:'pound',ph:1,dx:120,name:'熔山 三連崩拳'},
  {c:3,m:'core',ph:2,dx:170,name:'熔山 熔心爆'},
  {c:4,m:'thrust',ph:1,v:1,dx:170,name:'心猿 戳棍・旋棍'},
  {c:4,m:'pole',ph:2,dx:220,name:'心猿 立棍・墜'}];
H.test(async t=>{
  const E=(pg,f,a)=>pg.evaluate(f,a);
  const enter=(pg,c)=>E(pg,c=>{const g=__game,tap=k=>{g.press(k);g.release(k);};
    for(let i=0;i<8&&g.titleSub!=='rush';i++){if(g.titleSub!=='main')tap('dodge');tap('down');tap('start');}
    if(g.rushRec.ng)tap('heavy');
    for(let i=0;i<6&&g.rushSel!==c-1;i++)tap('right');for(let i=0;i<4&&g.diffSel!==1;i++)tap('down');tap('start');
    for(let i=0;i<60*6;i++){g.P.inv=9;g.step(1/60);}return g.mode==='play'&&!!g.boss&&g.ngLv()===0;},c);
  // start move M with the player dx px away; opts: hc, dodgeAt (frame to press dodge), stopAt (frame to stop at, for a screenshot)
  const play=(pg,M,o)=>E(pg,([M,o])=>{const g=__game,B=g.boss,P=g.P;
    const mid=(g.arena.l+g.arena.r)/2,bx=mid-M.dx/2;
    for(const k of ['attack','heavy','dodge','down','left','right','jump'])g.release(k);
    P.x=bx+M.dx;P.y=g.GROUND;P.vy=0;P.vx=0;P.face=-1;P.state='idle';P.t=0;P.inv=0;P.maxHp=P.hp=999;P.st=P.maxSt;P.exhaust=false;P.perfect=false;
    B.hp=B.phase===2||M.ph===2?Math.min(B.hp,B.maxHp*.45):B.maxHp;B.dodgeCd=99;
    g.SET.hc=!!o.hc;g.hcSpy=[];
    const st0=g.bossMove(M.m,{x:bx,phase:M.ph,v:M.v});
    const r={st0,tele:-1,box:-1,hurt:-1,perfect:0,rings:0,ringsOff:0,frames:0};const taken0=g.run.stats.taken,perf0=g.run.stats.perfect;
    const live=()=>!!g.enemyHit(B)||g.proj.some(p=>p.kind==='nova'?p.t>=p.warn:true);
    for(let i=0;i<60*5;i++){
      if(i===o.dodgeAt){g.press('dodge');g.release('dodge');}
      g.step(1/60);P.st=P.maxSt;
      g.hcSpy=[];g.render();const n=g.hcSpy.length;r.rings+=n;
      if(n&&r.tele<0)r.tele=i;
      if(r.box<0&&live()){r.box=i;r.why=JSON.stringify([g.enemyHit(B),g.proj.map(p=>p.kind+":"+(p.t||0).toFixed(2)+"/"+p.warn)]);}
      if(r.hurt<0&&g.run.stats.taken>taken0)r.hurt=i;
      if(g.run.stats.perfect>perf0)r.perfect=1;
      if(i===o.stopAt||(o.stopAt===undefined&&(r.hurt>=0||r.perfect)&&i>(r.hurt<0?0:r.hurt)+2))break;}
    r.end=B.state;r.hp=P.hp;r.dmgTaken=g.run.stats.taken-taken0;
    // the same frame with 高對比 off draws no ring
    g.SET.hc=false;g.hcSpy=[];g.render();r.ringsOff=g.hcSpy.length;g.SET.hc=!!o.hc;g.hcSpy=null;
    return r;},[M,o||{}]);
  const reset=pg=>E(pg,()=>{const g=__game,B=g.boss;B.state='idle';B.t=0;B.cd=99;B.vx=0;B.y=g.GROUND;B.frozen=0;
    g.proj.length=0;for(let i=0;i<40;i++){B.cd=99;B.state=B.state==='dying'?B.state:'idle';g.P.inv=9;g.step(1/60);}g.P.inv=0;});

  let pg=null,cur=0;
  for(const M of MOVES){
    if(M.c!==cur){if(pg){await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}
      pg=await t.page(H.DESKTOP,{tag:'boss'+M.c});await t.boot(pg,DONE,{halt:true});cur=M.c;
      t.section(['','蒼牙狼王','玄鶴禪仙','熔山魔君','心猿'][M.c]);
      t.ok(await enter(pg,M.c),'in the 挑戰 fight');}
    await reset(pg);
    const a=await play(pg,M,{hc:true});
    t.ok(a.st0&&a.tele>=0&&a.box>=0&&a.hurt>=0,M.name+': starts ('+a.st0+'), telegraphs, then lands ('+JSON.stringify(a)+')');
    t.ok(a.tele>=0&&a.box-a.tele>=18,M.name+': the 預兆 ring shows ≥0.3 s before the hitbox (ring f'+a.tele+', hitbox f'+a.box+')');
    t.ok(a.rings>0&&a.ringsOff===0,M.name+': 高對比 on draws the ring ('+a.rings+' ring-frames), off draws none');
    t.ok(a.hurt>=a.box,M.name+': no damage before the hitbox is live');
    await reset(pg);
    const d=await play(pg,M,{hc:true,dodgeAt:Math.max(0,a.hurt-2)});
    t.ok(d.perfect===1&&d.dmgTaken===0&&d.hp===999,M.name+': a dodge 2 frames before the blow is a 識破 (perfect '+d.perfect+', hits taken '+d.dmgTaken+')');
    await reset(pg);
    const tag=M.m+(M.v!==undefined?M.v:'')+'-p'+M.ph;
    await play(pg,M,{stopAt:Math.round((a.tele+a.box)/2)});await t.shot(pg,'c'+M.c+'-'+tag+'-tele');
    await reset(pg);
    await play(pg,M,{stopAt:a.box+1});await t.shot(pg,'c'+M.c+'-'+tag+'-active');
    await reset(pg);
    if(M===MOVES[MOVES.length-1]||M.c!==MOVES[MOVES.indexOf(M)+1].c){
      // ---- 怒變 on this boss (the fight was reset to phase 1 for it) ----
      await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());
      pg=await t.page(H.DESKTOP,{tag:'rage'+M.c});await t.boot(pg,DONE,{halt:true});
      t.ok(await enter(pg,M.c),'怒變: a fresh fight');
      const r=await E(pg,()=>{const g=__game,B=g.boss,P=g.P,R=g.RAGE;
        B.state='idle';B.t=0;B.cd=99;B.vx=0;B.y=g.GROUND;B.frozen=0;
        const mid=(g.arena.l+g.arena.r)/2;B.x=mid-60;P.x=mid+60;P.face=-1;P.state='idle';P.inv=0;P.maxHp=P.hp=999;
        g.proj.push({kind:'nova',x:P.x,y:g.GROUND-60,r:120,t:0,warn:.5,dmg:20});   // a blast already on its way: the roar clears it
        B.hp=Math.floor(B.maxHp*.5)-1;const taken0=g.run.stats.taken;
        const o={roar:-1,end:-1,projAfter:-1,hp0:B.hp,immune:true,x0:P.x-B.x,xMax:0,hurtDuring:0,hurtAfter:0,rage:0,zoom:0};
        for(let i=0;i<60*4;i++){g.step(1/60);g.render();
          if(B.state==='roar'){if(o.roar<0){o.roar=i;o.projAfter=g.proj.filter(p=>p.kind!=='quake').length;o.rage=!!g.rageFx;}
            const h=B.hp;g.damageEnemy(B,{dmg:60,heavy:true});if(B.hp!==h)o.immune=false;
            o.xMax=Math.max(o.xMax,Math.abs(P.x-B.x));}
          else if(o.roar>=0&&o.end<0)o.end=i;
          if(g.run.stats.taken>taken0){if(o.end<0)o.hurtDuring=1;else if(i-o.end<36)o.hurtAfter=1;}
          if(o.end>=0&&i-o.end>36)break;}
        o.hp1=B.hp;o.phase=B.phase;o.dur=(o.end-o.roar)/60;return o;});
      t.ok(r.roar>=0&&r.roar<8&&r.phase===2,'怒變: the boss roars into phase 2 at half HP ('+JSON.stringify(r)+')');
      t.ok(r.dur>1.2&&r.dur<=2.05,'怒變: it lasts under ~2 s ('+r.dur.toFixed(2)+' s)');
      t.ok(r.immune&&r.hp1===r.hp0,'怒變: every blow during the roar is turned aside (hp '+r.hp0+' → '+r.hp1+')');
      t.ok(r.projAfter===0&&r.rage,'怒變: projectiles in flight are cleared; the arena changes (rageFx)');
      t.ok(r.xMax>Math.abs(r.x0)+80,'怒變: the shockwave pushes the player back ('+Math.round(Math.abs(r.x0))+' → '+Math.round(r.xMax)+' px)');
      t.ok(!r.hurtDuring&&!r.hurtAfter,'怒變: no damage during it or in the 0.6 s after');
      // a mid-roar screenshot (shockwave) for the eye
      await E(pg,()=>{const g=__game,B=g.boss,P=g.P;B.phase=1;B.spd=1;B.state='idle';B.cd=99;B.hp=Math.floor(B.maxHp*.5)-1;P.x=B.x+120;P.inv=9;
        let k=0;for(let i=0;i<300;i++){g.step(1/60);if(B.state==='roar'&&++k>22)break;}g.render();});
      await t.shot(pg,'c'+M.c+'-rage');}
  }
  if(pg){await pg.context().close();t.contexts=t.contexts.filter(c=>c!==pg.context());}
});
