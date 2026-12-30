/* ============ 音效(Web Audio) ============ */
let ctx=null;
function ac(){if(!ctx)ctx=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume();return ctx}
/* 音色表:w=[波形或脈衝占空比, 頻率倍數, 音量];a=起音;g=音量;dec=衰減到的比例(省略=持續);r=收音;vib=[顫音Hz,深度];lp=低通
 * 新增音色後在 index.html 的 <select id="tim"> 補一個 <option> */
const TIM={
 ocarina:{w:[['sine',1,1],['triangle',1,.15]],a:.04,g:.35,r:.08,vib:[5,.004]},
 fc:{w:[[.5,1,1]],a:.004,g:.16,r:.03},
 gb:{w:[[.25,1,1]],a:.004,g:.18,dec:.4,r:.03},
 snes:{w:[['triangle',1,.75],['sawtooth',1,.22],['sine',2,.15]],a:.035,g:.34,dec:.65,r:.18,vib:[5.2,.003],lp:1250},
 n64:{w:[['triangle',1,.8],['sine',2,.2],['sawtooth',1,.12]],a:.06,g:.3,r:.12,vib:[4.5,.003],lp:2200},
 sw:{w:[['sine',1,1],['sine',2,.42],['triangle',3,.14],['sine',4,.06],['sine',6.8,.03]],a:.006,g:.34,dec:.04,r:.48,lp:2600}
};
function pulse(c,d){const N=32,re=new Float32Array(N),im=new Float32Array(N);for(let n=1;n<N;n++)re[n]=2/(n*Math.PI)*Math.sin(n*Math.PI*d);return c.createPeriodicWave(re,im)}
/* 在時間 t 播放 MIDI 音 m,長 dur 秒。c 可傳入 OfflineAudioContext 以匯出聲音檔 */
function tone(m,t,dur,dest,c){
 c=c||ac();dest=dest||c.destination;
 const P=TIM[$('tim').value]||TIM.ocarina,f=440*Math.pow(2,(m-69)/12);
 const g=c.createGain(),mix=c.createGain(),src=[];let o2=mix;
 if(P.lp){const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=P.lp;mix.connect(lp);o2=lp}
 o2.connect(g);g.connect(dest);
 P.w.forEach(([ty,mu,gn])=>{
  const o=c.createOscillator(),og=c.createGain();
  if(typeof ty==='number')o.setPeriodicWave(pulse(c,ty));else o.type=ty;
  o.frequency.value=f*mu;og.gain.value=gn;o.connect(og);og.connect(mix);src.push(o);
  if(P.vib){const lf=c.createOscillator(),lg=c.createGain();lf.frequency.value=P.vib[0];lg.gain.value=f*mu*P.vib[1];lf.connect(lg);lg.connect(o.frequency);src.push(lf)}
 });
 const r=Math.min(P.r,dur*.4),rs=t+Math.max(P.a+.001,dur-r);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(P.g,t+P.a);
 if(P.dec)g.gain.exponentialRampToValueAtTime(P.g*P.dec,rs);else g.gain.setValueAtTime(P.g*.9,rs);
 g.gain.linearRampToValueAtTime(0,t+dur);
 src.forEach(x=>{x.start(t);x.stop(t+dur+.05)});
}
/* 試聽一個音(短) */
function blip(m){tone(m,ac().currentTime+.01,.45)}
