// Helper (not a test): layout audit of the current frame on a touch page, shared by touch-layout and touch-tour.
// Reports page overflow, a canvas outside the viewport, canvas hit areas whose effective size (as the game's own tap
// resolver sees them) is under 30 css px, hit areas off screen, and pad buttons covering hit areas or given HUD zones.
'use strict';
// layout audit of the current frame: page overflow, small canvas hit areas, pad buttons covering canvas hit areas / HUD
async function audit(pg,label,{hud}={}){
  return pg.evaluate(({label,hud})=>{
    const g=__game,cv=document.getElementById('c'),r=cv.getBoundingClientRect(),s=r.width/960,out=[];
    const de=document.documentElement;
    if(de.scrollWidth>innerWidth+1||de.scrollHeight>innerHeight+1)out.push('page overflow '+de.scrollWidth+'x'+de.scrollHeight);
    if(r.left<-1||r.top<-1||r.right>innerWidth+1||r.bottom>innerHeight+1)out.push('canvas outside viewport');
    const rects=g.hitRects.map(h=>({x:r.left+h.x*s,y:r.top+h.y*s,w:h.w*s,h:h.h*s,tag:h.tag}));
    // effective target: how far a finger can land from the centre and still get this hit area (the game's own tap resolver when it has one)
    const tol=12/s,res=(px,py)=>g.hitAt?g.hitAt((px-r.left)/s,(py-r.top)/s,tol):g.hitRects.slice().reverse().find(h=>{const x=(px-r.left)/s,y=(py-r.top)/s;return x>=h.x&&x<=h.x+h.w&&y>=h.y&&y<=h.y+h.h;});
    const eff=(H,h)=>{const cx=h.x+h.w/2,cy=h.y+h.h/2;let a=0,b=0,c=0,d=0;while(a<80&&res(cx,cy-a-1)===H)a++;while(b<80&&res(cx,cy+b+1)===H)b++;while(c<200&&res(cx-c-1,cy)===H)c++;while(d<200&&res(cx+d+1,cy)===H)d++;return[c+d+1,a+b+1];};
    rects.forEach((h,i)=>{const H=g.hitRects[i];if(res(h.x+h.w/2,h.y+h.h/2)!==H)return;const [ew,eh]=eff(H,h);h.ew=ew;h.eh=eh;});
    for(const h of rects){if(h.ew!==undefined&&Math.min(h.ew,h.eh)<29.5)out.push('small hit '+Math.round(h.ew)+'x'+Math.round(h.eh)+' @'+Math.round(h.x)+','+Math.round(h.y));
      if(h.x<-1||h.y<-1||h.x+h.w>innerWidth+1||h.y+h.h>innerHeight+1)out.push('hit offscreen @'+Math.round(h.x)+','+Math.round(h.y));}
    const btns=[...document.querySelectorAll('#pad .b')].filter(b=>b.offsetParent!==null||getComputedStyle(b).position==='fixed').map(b=>({k:b.dataset.k,r:b.getBoundingClientRect()})).filter(b=>b.r.width>0);
    const ov=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
    for(const b of btns){const br={x:b.r.left,y:b.r.top,w:b.r.width,h:b.r.height};
      if(br.x<-1||br.y<-1||br.x+br.w>innerWidth+1||br.y+br.h>innerHeight+1)out.push('pad '+b.k+' offscreen');
      for(const h of rects)if(ov(br,h))out.push('pad '+b.k+' covers hit @'+Math.round(h.x)+','+Math.round(h.y)+' '+Math.round(h.w)+'x'+Math.round(h.h));
      for(const z of hud||[]){const zr={x:r.left+z.x*s,y:r.top+z.y*s,w:z.w*s,h:z.h*s};if(ov(br,zr))out.push('pad '+b.k+' covers '+z.n);}}
    return {label,mode:g.mode,sub:g.titleSub,issues:[...new Set(out)]};
  },{label,hud});
}
module.exports={audit};
