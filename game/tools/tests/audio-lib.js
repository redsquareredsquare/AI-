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
const db=v=>v>0?(20*Math.log10(v)).toFixed(1)+' dBFS':'-inf';
module.exports={openAudio,db};
