// shared by audio.test.js and audio-mix.test.js: open the game with the AudioContext allowed to start, count every scheduled
// source (created / ended / live / most live at once) and meter the output, master, sfx and music buses (window.__M)
'use strict';
const SOURCE_COUNTER=()=>{   // count every scheduled source: started, ended, live now, most live at once
    const C=window.__ac={created:0,ended:0,live:0,peakLive:0,other:0};const BP=BaseAudioContext.prototype;
    for(const m of ['createOscillator','createBufferSource']){const o=BP[m];BP[m]=function(){const n=o.apply(this,arguments);C.created++;const st=n.start;let s=false;
      n.start=function(){if(!s){s=true;C.live++;if(C.live>C.peakLive)C.peakLive=C.live;n.addEventListener('ended',()=>{C.ended++;C.live--;});}return st.apply(this,arguments);};return n;};}
    for(const m of ['createGain','createBiquadFilter','createStereoPanner','createDynamicsCompressor','createConvolver','createDelay','createWaveShaper']){const o=BP[m];if(o)BP[m]=function(){C.other++;return o.apply(this,arguments);};}
  };
async function openAudio(t,H,tag){
  const pg=await t.page(H.DESKTOP,{tag,browser:{audio:true},init:SOURCE_COUNTER});
  await t.boot(pg,{},{wait:400});
  await pg.evaluate(()=>{__game.press('mute');__game.release('mute');});   // any press starts the audio (mute toggles; set back below)
  await H.sleep(200);
  await pg.evaluate(()=>{if(__gameAudio.muted){__game.press('mute');__game.release('mute');}
    // meters: the final output (after the limiter), the master bus (before compressor / limiter) and the sfx bus
    const A=__gameAudio,ac=A.ac,mk=(node)=>{const an=ac.createAnalyser();an.fftSize=2048;node.connect(an);return an;};
    const M=window.__M={};const buf=new Float32Array(2048);
    const L={out:mk(A.out),master:mk(A.master),sfx:mk(A.sfxBus),music:mk(A.musicBus)};
    for(const k in L)M[k]={peak:0,cur:0,rms:0,clip:0,win:0};
    setInterval(()=>{for(const k in L){L[k].getFloatTimeDomainData(buf);let pk=0,s=0;for(let i=0;i<buf.length;i++){const a=Math.abs(buf[i]);if(a>pk)pk=a;s+=buf[i]*buf[i];}
      const m=M[k];m.cur=pk;m.rms=Math.sqrt(s/buf.length);if(pk>m.peak)m.peak=pk;if(pk>m.win)m.win=pk;if(pk>=.999)m.clip++;}},20);
  });
  return pg;
}
// in the page: window.__met(samples, sampleRate) -> {peak, rms (dBFS over the whole clip), cent (energy-weighted spectral centroid, Hz),
// centHi (the same above 250 Hz, where the materials differ: the body thump dominates the full-band figure), len (ms of 10 ms frames
// within 30 dB of the loudest)}; 1024-point Hann frames, hop 512
const METRICS=()=>{window.__met=(d,sr)=>{sr=sr||44100;let pk=0,s=0;for(let i=0;i<d.length;i++){const a=Math.abs(d[i]);if(a>pk)pk=a;s+=d[i]*d[i];}
  const N=1024,re=new Float64Array(N),im=new Float64Array(N);let num=0,den=0,numH=0,denH=0;
  for(let o=0;o+N<=d.length;o+=512){for(let i=0;i<N;i++){re[i]=d[o+i]*(.5-.5*Math.cos(2*Math.PI*i/N));im[i]=0;}
    for(let i=1,j=0;i<N;i++){let b=N>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){const x=re[i];re[i]=re[j];re[j]=x;}}
    for(let len=2;len<=N;len<<=1){const a=-2*Math.PI/len,h=len/2;for(let i=0;i<N;i+=len)for(let k=0;k<h;k++){const c=Math.cos(a*k),sn=Math.sin(a*k),u=i+k+h,xr=re[u]*c-im[u]*sn,xi=re[u]*sn+im[u]*c;
      re[u]=re[i+k]-xr;im[u]=im[i+k]-xi;re[i+k]+=xr;im[i+k]+=xi;}}
    for(let k=1;k<N/2;k++){const e=re[k]*re[k]+im[k]*im[k],f=k*sr/N;num+=e*f;den+=e;if(f>250){numH+=e*f;denH+=e;}}}
  const dbv=x=>x>0?+(20*Math.log10(x)).toFixed(1):-999;
  const fr=Math.round(sr/100),e=[];for(let o=0;o+fr<=d.length;o+=fr){let q=0;for(let i=0;i<fr;i++)q+=d[o+i]*d[o+i];e.push(q/fr);}const mx=Math.max(...e);
  return{peak:dbv(pk),rms:dbv(Math.sqrt(s/d.length)),cent:Math.round(num/(den||1)),centHi:Math.round(numH/(denH||1)),len:e.filter(x=>x>mx*1e-3).length*10};};};
const db=v=>v>0?(20*Math.log10(v)).toFixed(1)+' dBFS':'-inf';
module.exports={openAudio,db,METRICS};
