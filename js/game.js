/* ============ 遊戲模式:音符下落(獨立的 AudioContext,以其時鐘驅動畫面) ============
 * 欄位順序(共 9 欄):0=降半音 1=搖桿↓ | 2~6=D4 F4 A4 B4 D5 | 7=搖桿↑ 8=升半音
 * 每個音 = 基本音欄 + 需要同時按的修飾欄
 * LEAD 預備秒數、LK 修飾欄位置、LCOL 欄位顏色、LSUB 欄位副標 */
const LEAD=2,LK={Z:0,D:1,U:7,R:8};
const LCOL=['#2dd4bf','#f472b6','#60a5fa','#f87171','#4ade80','#facc15','#c084fc','#f472b6','#fb923c'];
const LSUB=['降半音','降全音','D4','F4','A4','B4','D5','升全音','升半音'];
let GN=[],GT=0,gctx=null,gmaster=null,gstate='idle',gpos=-LEAD,gstart=0,gdrag=false;
function buildGame(){
 gstop();GN=[];let t=0;const b=beat();
 cur.forEach(e=>{
  const d=e.b*b;
  if(!e.rest){const m=e.f?e.m:approx(e.m),f=e.f||fing(m),ln=[2+f.i];if(f.o)MODS[f.o].forEach(k=>ln.push(LK[k]));GN.push({t,d,ln,m,bad:!e.f,nm:nm(e.m)})}
  t+=d;
 });
 GT=t;$('gseek').max=GT.toFixed(2);resetJudge(-1e9);
}
const gnow=()=>gstate==='idle'?gpos:gctx.currentTime-gstart;
function gsched(from){
 if(gmaster)gmaster.disconnect();
 gmaster=gctx.createGain();gmaster.connect(gctx.destination);
 if(jOn())return;
 GN.forEach(n=>{if(n.t>=from-.001)tone(n.m,gstart+n.t,n.d*.95,gmaster,gctx)});
}
function gstop(){
 if(gmaster){gmaster.disconnect();gmaster=null}
 if(gctx&&gctx.state==='suspended')gctx.resume();
 gstate='idle';gpos=-LEAD;$('gplay').textContent='▶ 開始';
}
function gseekTo(p){
 p=Math.max(-LEAD,Math.min(GT,p));
 if(jOn())resetJudge(p);
 if(gstate==='idle')gpos=p;else{gstart=gctx.currentTime-p;gsched(p)}
}
$('gplay').onclick=async()=>{
 if(gstate==='playing'){await gctx.suspend();gstate='paused';$('gplay').textContent='▶ 繼續';return}
 if(gstate==='paused'){await gctx.resume();gstate='playing';$('gplay').textContent='⏸ 暫停';return}
 if(!GN.length)return;
 stop();
 if(!gctx)gctx=new (window.AudioContext||window.webkitAudioContext)();
 await gctx.resume();gstart=gctx.currentTime-gpos;resetJudge(gpos);gsched(gpos);
 gstate='playing';$('gplay').textContent='⏸ 暫停';
};
$('gstop').onclick=gstop;
$('gprev').onclick=()=>{const n=gnow();let p=-LEAD;GN.forEach(x=>{if(x.t<n-.2)p=x.t});gseekTo(p)};
$('gnext').onclick=()=>{const n=gnow(),x=GN.find(x=>x.t>n+.05);if(x)gseekTo(x.t)};
$('gseek').addEventListener('pointerdown',()=>gdrag=true);
$('gseek').addEventListener('pointerup',()=>gdrag=false);
$('gseek').addEventListener('input',()=>gseekTo(+$('gseek').value));

/* ---------- 欄位順序(可調整):LORD[畫面位置] = 邏輯欄位;LPOS 為反查 ---------- */
const LPRE={sw2d:[1,7,0,8,2,3,5,6,4],sw2c:[1,7,0,8,5,6,4,3,2],pad:[1,7,0,8,5,3,6,4,2]};
let LORD=[0,1,2,3,4,5,6,7,8],LPOS=[],lmode='pos',lcustom=null;
const lnames=()=>{const L=labels(),M=modl();return [M.Z,M.D,L.main[0],L.main[1],L.main[2],L.main[3],L.main[4],M.U,M.R]};
function saveLanes(){try{localStorage.setItem('oot-lanes',JSON.stringify({m:lmode,c:lcustom}))}catch(e){}}
try{const o=JSON.parse(localStorage.getItem('oot-lanes')||'null');if(o&&Array.isArray(o.c)&&o.c.length===9&&[...o.c].sort().join()==='0,1,2,3,4,5,6,7,8'){lcustom=o.c;lmode=o.m}else if(o&&['pos','pitch'].includes(o.m))lmode=o.m}catch(e){}
function updLanes(){
 const v=$('ver').value;
 LORD=lmode==='pitch'?[0,1,2,3,4,5,6,7,8]:(lmode==='custom'&&lcustom)?lcustom.slice():(LPRE[v]||LPRE.pad).slice();
 LPOS=[];LORD.forEach((l,p)=>LPOS[l]=p);$('lmode').value=lmode;
 const nz=lnames(),e=$('led');e.innerHTML='';
 LORD.forEach((l,p)=>{
  const d=document.createElement('div');d.className='lc';
  d.innerHTML=`<div><b>${nz[l]}</b></div><div class="sub">${LSUB[l]}</div>`;
  const a=document.createElement('button'),b=document.createElement('button');a.textContent='◀';b.textContent='▶';
  a.onclick=()=>moveLane(p,-1);b.onclick=()=>moveLane(p,1);d.append(a,b);e.appendChild(d);
 });
}
function moveLane(p,d){const q=p+d;if(q<0||q>8)return;const a=LORD.slice();[a[p],a[q]]=[a[q],a[p]];lcustom=a;lmode='custom';saveLanes();updLanes()}
$('lmode').onchange=e=>{lmode=e.target.value;if(lmode==='custom'&&!lcustom)lcustom=LORD.slice();saveLanes();updLanes()};

/* ---------- 遊玩模式:輸入、判定、計分 ----------
 * GK 鍵盤對應(由左到右);Wd() 判定寬度(秒);judge() 各等級分數;scoreText() 評級門檻 */
const GK='asdfghjkl',LEFF={0:-1,1:-2,7:2,8:1},held=new Set(),ptr=new Map();
let js={},gj=null;
const jOn=()=>$('gjudge').checked;
const Wd=()=>[.05,.09,.14].map(x=>x*(+$('jscale').value||1));
function resetJudge(from){
 js={p:0,g:0,o:0,miss:0,combo:0,max:0,pts:0,n:0,done:false};gj=null;
 GN.forEach(n=>{n.hit={};n.res=n.t<from-.001?'skip':null;if(n.res===null)js.n++});
}
function gaudio(){
 if(!gctx)gctx=new (window.AudioContext||window.webkitAudioContext)();
 if(gctx.state==='suspended'&&gstate!=='paused')gctx.resume();
 if(!gmaster){gmaster=gctx.createGain();gmaster.connect(gctx.destination)}
}
function judge(n){
 const W=Wd(),offs=n.ln.map(x=>n.hit[x]),worst=Math.max(...offs.map(Math.abs)),avg=offs.reduce((a,b)=>a+b,0)/offs.length;
 let g,pt,col;
 if(worst<=W[0]){g='PERFECT';pt=100;col='#fde047';js.p++}else if(worst<=W[1]){g='GREAT';pt=70;col='#4ade80';js.g++}else{g='GOOD';pt=40;col='#60a5fa';js.o++}
 n.res=g;js.pts+=pt;js.combo++;js.max=Math.max(js.max,js.combo);
 gj={txt:g+(avg>.03?' · LATE':avg<-.03?' · EARLY':''),col,t:performance.now()};
 gaudio();tone(n.m,gctx.currentTime+.005,Math.min(n.d,2)*.95,gmaster,gctx);
}
function lanePress(l){
 if(!jOn())return;
 held.add(l);
 if(gstate==='playing'){
  const now=gnow(),w=Wd()[2];let best=null;
  GN.forEach(n=>{if(n.res===null&&n.ln.includes(l)&&n.hit[l]===undefined){const dt=Math.abs(now-n.t);if(dt<=w&&(!best||dt<best.dt))best={n,dt}}});
  if(best){const n=best.n;n.hit[l]=now-n.t;if(n.ln.every(x=>n.hit[x]!==undefined))judge(n);return}
 }
 if(l>=2&&l<=6){ // 自由演奏:基本音 + 目前按住的修飾
  let o=0;held.forEach(x=>{o+=LEFF[x]||0});o=Math.max(-3,Math.min(3,o));
  gaudio();tone(OC[l-2]+o,gctx.currentTime+.005,.45,gmaster,gctx);
 }
}
document.addEventListener('keydown',e=>{
 if(!jOn()||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.key.length!==1||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
 const p=GK.indexOf(e.key.toLowerCase());if(p<0)return;e.preventDefault();lanePress(LORD[p]);
});
document.addEventListener('keyup',e=>{const p=e.key.length===1?GK.indexOf(e.key.toLowerCase()):-1;if(p>=0)held.delete(LORD[p])});
window.addEventListener('blur',()=>held.clear());
$('gc').addEventListener('pointerdown',e=>{
 if(!jOn())return;e.preventDefault();$('gc').setPointerCapture(e.pointerId);
 const l=LORD[Math.max(0,Math.min(8,Math.floor(e.offsetX/($('gc').clientWidth/9))))];ptr.set(e.pointerId,l);lanePress(l);
});
const prel=e=>{const l=ptr.get(e.pointerId);if(l!==undefined){held.delete(l);ptr.delete(e.pointerId)}};
$('gc').addEventListener('pointerup',prel);$('gc').addEventListener('pointercancel',prel);
$('gjudge').addEventListener('change',()=>{resetJudge(gstate==='idle'?-1e9:gnow());if(gstate!=='idle')gsched(gnow())});
function scoreText(){
 const acc=js.n?js.pts/js.n:0,rk=acc>=95?'S':acc>=85?'A':acc>=70?'B':acc>=50?'C':'D';
 return `PERFECT ${js.p} · GREAT ${js.g} · GOOD ${js.o} · MISS ${js.miss} · 最大連擊 ${js.max} · 準確率 ${acc.toFixed(1)}%`+(js.done?` · 評級 ${rk}`:'');
}

/* ---------- 繪製(每一幀) ---------- */
const gc=$('gc'),gx=gc.getContext('2d');
function gdraw(){
 const dpr=window.devicePixelRatio||1,W=gc.clientWidth,H=gc.clientHeight;
 if(W&&(gc.width!==Math.round(W*dpr)||gc.height!==Math.round(H*dpr))){gc.width=Math.round(W*dpr);gc.height=Math.round(H*dpr)}
 gx.setTransform(dpr,0,0,dpr,0,0);
 const now=gnow(),LH=48,J=H-LH,look=+$('gspd').value,pps=J/look,lw=W/9,b=beat(),bpb=+$('bpb').value||4;
 if(gstate!=='idle'&&now>GT+.6){if(jOn())js.done=true;gstop()}
 if(jOn()&&gstate==='playing')GN.forEach(n=>{if(n.res===null&&now>n.t+Wd()[2]){n.res='MISS';js.miss++;js.combo=0;gj={txt:'MISS',col:'#ef4444',t:performance.now()}}});
 gx.fillStyle='#0b0f14';gx.fillRect(0,0,W,H);
 for(let i=0;i<9;i++){gx.fillStyle=i%2?'#0f151c':'#121a23';gx.fillRect(i*lw,0,lw,J)}
 gx.lineWidth=1;gx.strokeStyle='#1f2b38';for(let i=1;i<9;i++){gx.beginPath();gx.moveTo(i*lw,0);gx.lineTo(i*lw,J);gx.stroke()}
 for(let k=Math.max(0,Math.floor(now/b));k<=Math.ceil((now+look)/b);k++){
  const y=J-(k*b-now)*pps;gx.strokeStyle=k%bpb?'#1c2733':'#34475a';gx.beginPath();gx.moveTo(0,y);gx.lineTo(W,y);gx.stroke();
 }
 const act=new Set(),nz=lnames();
 GN.forEach(n=>{
  const yh=J-(n.t-now)*pps,yt=J-(n.t+n.d*.95-now)*pps;
  if(yt>J||yh<0)return;
  const on=n.t<=now&&now<=n.t+n.d*.95,bot=Math.min(yh,J);let top=Math.max(yt,0);
  n.ln.forEach((l,j)=>{
   const x=LPOS[l]*lw+3,w=lw-6;if(on)act.add(l);
   gx.shadowColor=LCOL[l];gx.shadowBlur=on?16:0;gx.fillStyle=LCOL[l];gx.globalAlpha=j?.85:1;
   /* ★ 下落方塊文字:gtxt = both 都顯示 / name 音名 / key 按鍵 / none 不顯示
      基本音欄(j===0)可顯示「音名」;每個方塊都可顯示該欄的「按鍵」名稱(nz[l])。要改顯示內容改 lines。 */
   const gm=$('gtxt').value,lines=[];
   if(j===0&&(gm==='name'||gm==='both'))lines.push(n.nm);
   if(gm==='key'||gm==='both')lines.push(nz[l]);
   const mh=Math.max(12,lines.length*13+4),tp=bot-Math.max(bot-top,mh);
   gx.fillRect(x,tp,w,bot-tp);gx.shadowBlur=0;gx.globalAlpha=1;
   if(n.bad){gx.strokeStyle='#ff4d4d';gx.lineWidth=2;gx.strokeRect(x,tp,w,bot-tp);gx.lineWidth=1}
   gx.fillStyle='#0b0f14';gx.font='bold 12px system-ui,sans-serif';gx.textAlign='center';
   lines.forEach((t,i)=>gx.fillText(t,x+w/2,bot-4-(lines.length-1-i)*13,w-2));
  });
 });
 act.forEach(l=>{gx.globalAlpha=.3;gx.fillStyle=LCOL[l];gx.fillRect(LPOS[l]*lw,J-90,lw,90);gx.globalAlpha=1});
 gx.fillStyle='#e5e7eb';gx.fillRect(0,J-2,W,3);
 gx.fillStyle='#0b0f14';gx.fillRect(0,J+1,W,LH);
 gx.textAlign='center';
 const on_=jOn();
 LORD.forEach((l,p)=>{
  const x=p*lw;
  if(act.has(l)||held.has(l)){gx.globalAlpha=.4;gx.fillStyle=LCOL[l];gx.fillRect(x+1,J+3,lw-2,LH-5);gx.globalAlpha=1}
  gx.fillStyle='#e5e7eb';gx.font='bold 12px system-ui,sans-serif';gx.fillText(nz[l],x+lw/2,J+24,lw-4);
  gx.fillStyle='#8da2b8';gx.font='10px system-ui,sans-serif';gx.fillText(LSUB[l],x+lw/2,J+39);
  if(on_)gx.fillText(GK[p].toUpperCase(),x+lw/2,J+12);
 });
 if(js.combo>1){gx.textAlign='right';gx.fillStyle='#fde68a';gx.font='bold 24px system-ui,sans-serif';gx.fillText(js.combo+' COMBO',W-10,32);gx.textAlign='center'}
 if(gj){const a=1-(performance.now()-gj.t)/700;if(a>0){gx.globalAlpha=a;gx.fillStyle=gj.col;gx.font='bold 26px system-ui,sans-serif';gx.fillText(gj.txt,W/2,J-110);gx.globalAlpha=1}}
 $('gscore').textContent=on_?scoreText():'';
 if(now<0){gx.fillStyle='rgba(255,255,255,.85)';gx.font='bold 54px system-ui,sans-serif';gx.fillText(Math.ceil(-now),W/2,J/2)}
 const k=GN.filter(n=>n.t<=now+.001).length,f=s=>{s=Math.max(0,s);return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')};
 $('gpos').textContent=GN.length?`第 ${k}/${GN.length} 個 · ${f(now)} / ${f(GT)}`:'';
 if(!gdrag)$('gseek').value=Math.max(0,now);
 requestAnimationFrame(gdraw);
}
