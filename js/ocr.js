/* ============ 看圖填譜:簡譜辨識(純 JS,無外部相依) ============
 * 流程:取得圖片(開檔 / 貼上 / 拖曳 / 分享畫面擷取)→ 框出一排 → analyze() 切出元件 → assemble() 組成音符 → 校正 → 加入樂譜
 *
 * analyze():灰階 → 二值化(門檻預設 Otsu 自動)→ 8 連通元件 → 依「數字高度 H」分類:
 *   數字(高 ≈ H,位在數字帶)、上點 / 下點(小方點在數字帶上 / 下)、附點(小點在數字帶內)、
 *   底線(扁平、在數字帶下;依垂直掃描的線段數判斷 1 或 2 條)、延長線 –(扁平、在數字帶內)、
 *   小節線(細長、比 H 高很多)、連結線(扁平弧線在數字帶上)。其他(小節編號框等)忽略。
 * 數字辨識:把元件縮成 ON×ON 的灰階向量,與各字型畫出的 0–7 / # / b 範本比相關係數(加長寬比懲罰),
 *   使用者校正過的樣本也會加入(存在 localStorage 'oot-ocr-samples'),越用越準。
 * 可調參數:OCR_CFG(比例都是相對於數字高度 H) */
const OCR_CFG={ON:20,lowConf:0.06,dot:0.32,flat:0.32,bar:1.3,near:0.7,maxSamples:400};
const OCR={src:null,crop:null,R:null,sel:-1,tpl:null,samples:[],stream:null,drag:null};
const OCR_FONTS=['Arial','Helvetica','Verdana','Tahoma','Segoe UI','Times New Roman','Georgia','Microsoft JhengHei','PingFang TC','system-ui','sans-serif','serif'];
const OCR_CLS=[['0','0'],['1','1'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['7','7'],['#','#'],['♯','#'],['b','b'],['♭','b']];
const median=a=>{if(!a.length)return 0;const s=a.slice().sort((x,y)=>x-y);return s[s.length>>1]};

/* ---------- 特徵向量:把元件(遮罩)保持長寬比縮放到 ON×ON ---------- */
const _oc1=document.createElement('canvas'),_oc2=document.createElement('canvas');
function normVec(get,w,h){
 const ON=OCR_CFG.ON;_oc1.width=w;_oc1.height=h;
 const x1=_oc1.getContext('2d'),id=x1.createImageData(w,h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(get(x,y))id.data[(y*w+x)*4+3]=255;
 x1.putImageData(id,0,0);
 _oc2.width=_oc2.height=ON;const x2=_oc2.getContext('2d',{willReadFrequently:true});
 x2.clearRect(0,0,ON,ON);x2.imageSmoothingEnabled=true;x2.imageSmoothingQuality='high';
 const s=(ON-2)/Math.max(w,h),dw=Math.max(1,w*s),dh=Math.max(1,h*s);
 x2.drawImage(_oc1,(ON-dw)/2,(ON-dh)/2,dw,dh);
 const d=x2.getImageData(0,0,ON,ON).data,v=new Float32Array(ON*ON);
 for(let i=0;i<ON*ON;i++)v[i]=d[i*4+3]/255;
 return v;
}
/* 標準化(減平均、除長度),之後內積 = 相關係數 */
function zvec(v){let m=0;for(const x of v)m+=x;m/=v.length;let n=0;const z=new Float32Array(v.length);for(let i=0;i<v.length;i++){z[i]=v[i]-m;n+=z[i]*z[i]}n=Math.sqrt(n)||1;for(let i=0;i<z.length;i++)z[i]/=n;return z}
function buildTemplates(){
 const T=[],c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d',{willReadFrequently:true});
 OCR_FONTS.forEach(f=>['bold','normal'].forEach(wt=>OCR_CLS.forEach(([ch,cls])=>{
  x.fillStyle='#fff';x.fillRect(0,0,96,96);x.fillStyle='#000';x.font=`${wt} 64px "${f}"`;x.textBaseline='middle';x.textAlign='center';x.fillText(ch,48,50);
  const d=x.getImageData(0,0,96,96).data;let x0=96,y0=96,x1=-1,y1=-1;
  for(let y=0;y<96;y++)for(let xx=0;xx<96;xx++)if(d[(y*96+xx)*4]<128){if(xx<x0)x0=xx;if(xx>x1)x1=xx;if(y<y0)y0=y;if(y>y1)y1=y}
  if(x1<0)return;const w=x1-x0+1,h=y1-y0+1;
  T.push({c:cls,ar:w/h,z:zvec(normVec((a,b)=>d[((y0+b)*96+x0+a)*4]<128,w,h))});
 })));
 return T;
}
/* 使用者校正的樣本:向量量化成 0–9 字串存起來 */
function loadSamples(){try{OCR.samples=(JSON.parse(localStorage.getItem('oot-ocr-samples')||'[]')).map(s=>({c:s.c,ar:s.ar,z:zvec(Float32Array.from(s.v,ch=>+ch/9))}))}catch(e){OCR.samples=[]}}
function learn(d,cls){
 let a=[];try{a=JSON.parse(localStorage.getItem('oot-ocr-samples')||'[]')}catch(e){}
 a.push({c:cls,ar:+d.ar.toFixed(3),v:Array.from(d.v,x=>Math.round(x*9)).join('')});
 while(a.length>OCR_CFG.maxSamples)a.shift();
 try{localStorage.setItem('oot-ocr-samples',JSON.stringify(a))}catch(e){}
 loadSamples();
}
function classify(d){
 if(!OCR.tpl)OCR.tpl=buildTemplates();
 const best={};
 const score=(t,bonus)=>{let s=0;for(let i=0;i<t.z.length;i++)s+=t.z[i]*d.z[i];s-=0.6*Math.abs(Math.log(d.ar/t.ar));s+=bonus;if(best[t.c]===undefined||s>best[t.c])best[t.c]=s};
 OCR.tpl.forEach(t=>score(t,0));OCR.samples.forEach(t=>score(t,0.05));
 const r=Object.entries(best).sort((a,b)=>b[1]-a[1]);
 d.cls=r[0][0];d.conf=r.length>1?r[0][1]-r[1][1]:1;
}

/* ---------- 影像分析 ---------- */
function otsu(L){
 const h=new Array(256).fill(0);L.forEach(v=>h[v]++);const n=L.length;let sum=0;for(let i=0;i<256;i++)sum+=i*h[i];
 let sB=0,wB=0,best=0,T=128;
 for(let t=0;t<256;t++){wB+=h[t];if(!wB)continue;const wF=n-wB;if(!wF)break;sB+=t*h[t];const mB=sB/wB,mF=(sum-sB)/wF,v=wB*wF*(mB-mF)**2;if(v>best){best=v;T=t}}
 return T;
}
function analyze(){
 const r=OCR.crop,W=r.w,Hh=r.h;
 const px=OCR.src.getContext('2d',{willReadFrequently:true}).getImageData(r.x,r.y,W,Hh).data,n=W*Hh,L=new Uint8Array(n);
 let mean=0;for(let i=0;i<n;i++){L[i]=(px[i*4]*.299+px[i*4+1]*.587+px[i*4+2]*.114)|0;mean+=L[i]}
 if(mean/n<110)for(let i=0;i<n;i++)L[i]=255-L[i];          // 深色背景:反白
 const T=+$('othr').value||otsu(L);$('othrv').textContent=(+$('othr').value?'':'自動 ')+T;
 const bin=new Uint8Array(n);for(let i=0;i<n;i++)bin[i]=L[i]<T?1:0;
 /* 8 連通元件 */
 const lab=new Int32Array(n),comps=[],st=[];
 for(let i=0;i<n;i++){if(!bin[i]||lab[i])continue;
  const c={id:comps.length+1,x0:W,y0:Hh,x1:0,y1:0,area:0};lab[i]=c.id;st.push(i);
  while(st.length){const p=st.pop(),x=p%W,y=(p/W)|0;c.area++;if(x<c.x0)c.x0=x;if(x>c.x1)c.x1=x;if(y<c.y0)c.y0=y;if(y>c.y1)c.y1=y;
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=W||yy>=Hh)continue;const q=yy*W+xx;if(bin[q]&&!lab[q]){lab[q]=c.id;st.push(q)}}}
  c.w=c.x1-c.x0+1;c.h=c.y1-c.y0+1;c.cx=(c.x0+c.x1)/2;c.cy=(c.y0+c.y1)/2;c.fill=c.area/(c.w*c.h);comps.push(c)}
 /* 估計數字高度 H 與數字帶(top~bot) */
 const cand=comps.filter(c=>c.area>=6&&c.h>=6&&c.h/c.w>=1.05&&c.h/c.w<=6);
 if(!cand.length)return null;
 const hs=cand.map(c=>c.h).sort((a,b)=>a-b),M=hs[Math.floor(hs.length*.8)];
 const H=median(cand.filter(c=>c.h>=.7*M).map(c=>c.h));
 let digits=cand.filter(c=>Math.abs(c.h-H)<=.28*H);
 const top=median(digits.map(c=>c.y0)),bot=median(digits.map(c=>c.y1)),mid=(top+bot)/2;
 digits=digits.filter(c=>Math.abs(c.cy-mid)<=.3*H);
 const R={H,top,bot,T,W,Hh,digits,ups:[],downs:[],aug:[],ulines:[],dashes:[],bars:[],arcs:[],other:[]},C=OCR_CFG;
 const isD=new Set(digits);
 comps.forEach(c=>{
  if(isD.has(c)||c.area<2)return;
  if(c.h>C.bar*H&&c.w<.35*H){R.bars.push(c);return}
  if(c.y1<top+.1*H&&c.w>=.5*H&&c.h<=.7*H&&c.fill<.5&&c.w>c.h*1.5){R.arcs.push(c);return}
  if(c.h<=C.flat*H&&c.w>=.35*H&&c.w>c.h*2.5){
   if(c.cy>=top&&c.cy<=bot){R.dashes.push(c);return}
   if(c.cy>bot){ // 底線:在元件中央垂直掃描,數有幾段 = 幾條線
    let runs=0,prev=0;const x=Math.round(c.cx);
    for(let y=c.y0;y<=c.y1;y++){const on=lab[y*W+x]===c.id?1:0;if(on&&!prev)runs++;prev=on}
    c.n=Math.max(1,Math.min(3,runs));R.ulines.push(c);return}
  }
  if(c.w<=C.dot*H&&c.h<=C.dot*H&&c.fill>=.4&&Math.max(c.w,c.h)<=2.2*Math.min(c.w,c.h)){
   if(c.cy<top)R.ups.push(c);else if(c.cy>bot)R.downs.push(c);else R.aug.push(c);return}
  R.other.push(c);
 });
 /* 數字分類 */
 digits.forEach(d=>{d.v=normVec((x,y)=>lab[(d.y0+y)*W+d.x0+x]===d.id,d.w,d.h);d.z=zvec(d.v);d.ar=d.w/d.h;classify(d)});
 digits.sort((a,b)=>a.cx-b.cx);
 return R;
}

/* ---------- 組成音符(依目前的分類;校正後只重跑這段) ---------- */
function assemble(R){
 const H=R.H,key=+$('key').value,notes=R.digits.filter(d=>/^[0-7]$/.test(d.cls));
 notes.forEach(d=>{d.up=0;d.dn=0;d.lines=0;d.dot=false;d.acc=0;d.tieFrom=null});
 const near=(x,lim)=>{let b=null,bd=lim;notes.forEach(d=>{const k=Math.abs(d.cx-x);if(k<bd){bd=k;b=d}});return b};
 R.ups.forEach(c=>{const d=near(c.cx,OCR_CFG.near*H);if(d)d.up++});
 R.downs.forEach(c=>{const d=near(c.cx,OCR_CFG.near*H);if(d)d.dn++});
 R.ulines.forEach(u=>notes.forEach(d=>{if(d.cx>=u.x0-1&&d.cx<=u.x1+1)d.lines+=u.n}));
 R.aug.forEach(c=>{let b=null;notes.forEach(d=>{if(d.cx<c.cx&&c.x0-d.x1<.8*H&&(!b||d.cx>b.cx))b=d});if(b)b.dot=true});
 R.digits.filter(a=>a.cls==='#'||a.cls==='b').forEach(a=>{let b=null;notes.forEach(d=>{if(d.cx>a.cx&&d.x0-a.x1<.8*H&&(!b||d.cx<b.cx))b=d});if(b)b.acc=a.cls==='#'?1:-1});
 notes.forEach(d=>{d.m=d.cls==='0'?null:60+key+DEG[+d.cls-1]+d.acc+12*(d.up-d.dn+(d.oadj||0));d.b=Math.pow(.5,Math.min(d.lines,3))*(d.dot?1.5:1)});
 R.arcs.forEach(a=>{const l=near(a.x0+.15*H,.9*H),r=near(a.x1-.15*H,.9*H);if(l&&r&&l!==r&&l.m===r.m&&l.m!==null)r.tieFrom=l});
 /* 依 x 排序:音符、延長線、小節線 */
 const items=[...notes.map(d=>({t:'n',x:d.cx,d})),...R.dashes.map(c=>({t:'-',x:c.cx})),...R.bars.map(c=>({t:'|',x:c.cx}))].sort((a,b)=>a.x-b.x);
 const out=[];let last=null;
 items.forEach(it=>{
  if(it.t==='|'){if(out.length&&out[out.length-1]!=='|')out.push('|');return}
  if(it.t==='-'){if(last)last.b+=1;return}
  const d=it.d;
  if(d.tieFrom&&last&&last.src===d.tieFrom){last.b+=d.b;last.src=d;return}
  last={m:d.m,b:d.b,src:d};out.push(last);
 });
 while(out[0]==='|')out.shift();while(out[out.length-1]==='|')out.pop();
 /* 每小節拍數檢查 */
 const sums=[];let acc=0;out.forEach(e=>{if(e==='|'){sums.push(acc);acc=0}else acc+=e.b});if(acc)sums.push(acc);
 R.out=out;R.sums=sums;
 $('otext').value=out.map(e=>e==='|'?'|':tok(e.m,'num',key)+(e.b!==1?':'+fmtB(e.b):'')).join(' ');
 const bpb=+$('bpb').value||4,low=R.digits.filter(d=>d.conf<OCR_CFG.lowConf).length;
 $('ocheck').innerHTML=(sums.length?'各小節拍數:'+sums.map((s,i)=>Math.abs(s-bpb)<1e-6?fmtB(s):`<b style="color:var(--bad)">${fmtB(s)}${i===0||i===sums.length-1?'?':'⚠'}</b>`).join(' · ')+` (每小節應為 ${bpb} 拍;頭尾可能是不完整的小節)`:'')
  +(low?`<br>有 ${low} 個數字信心較低(橘框),請確認。`:'');
 drawResult();
}

/* ---------- 畫面:原圖 + 框選 ---------- */
function drawSrc(){
 const c=$('osrc'),s=OCR.src;if(!s){c.hidden=true;$('oempty').hidden=false;return}
 c.hidden=false;$('oempty').hidden=true;
 if(c.width!==s.width||c.height!==s.height){c.width=s.width;c.height=s.height}
 const x=c.getContext('2d');x.drawImage(s,0,0);
 const r=OCR.crop;if(!r)return;
 const k=s.width/(c.clientWidth||s.width);
 x.fillStyle='rgba(0,0,0,.35)';
 x.fillRect(0,0,s.width,r.y);x.fillRect(0,r.y+r.h,s.width,s.height-r.y-r.h);x.fillRect(0,r.y,r.x,r.h);x.fillRect(r.x+r.w,r.y,s.width-r.x-r.w,r.h);
 x.strokeStyle='#ef4444';x.lineWidth=2*k;x.strokeRect(r.x,r.y,r.w,r.h);
 /* 8 個控制點:拖曳邊 / 角可調整大小 */
 const hs=7*k;x.fillStyle='#fff';x.lineWidth=1.5*k;
 [[0,0],[.5,0],[1,0],[0,.5],[1,.5],[0,1],[.5,1],[1,1]].forEach(([u,v])=>{const px=r.x+u*r.w,py=r.y+v*r.h;x.fillRect(px-hs/2,py-hs/2,hs,hs);x.strokeRect(px-hs/2,py-hs/2,hs,hs)});
}
function srcXY(e){const c=$('osrc'),b=c.getBoundingClientRect();return[Math.max(0,Math.min(c.width,(e.clientX-b.left)*c.width/b.width)),Math.max(0,Math.min(c.height,(e.clientY-b.top)*c.height/b.height))]}
/* 框選操作:框內拖曳 = 移動;拖邊 / 角 = 調整大小;框外拖曳 = 重新框 */
function cropHit(x,y){
 const r=OCR.crop;if(!r)return'new';
 const c=$('osrc'),tol=10*c.width/(c.clientWidth||c.width);
 if(x<r.x-tol||x>r.x+r.w+tol||y<r.y-tol||y>r.y+r.h+tol)return'new';
 const m=(Math.abs(x-r.x)<=tol?'l':Math.abs(x-r.x-r.w)<=tol?'r':'')+(Math.abs(y-r.y)<=tol?'t':Math.abs(y-r.y-r.h)<=tol?'b':'');
 return m||'move';
}
const CROP_CUR={new:'crosshair',move:'move',l:'ew-resize',r:'ew-resize',t:'ns-resize',b:'ns-resize',lt:'nwse-resize',rb:'nwse-resize',rt:'nesw-resize',lb:'nesw-resize'};
$('osrc').addEventListener('pointerdown',e=>{
 if(!OCR.src)return;e.preventDefault();$('osrc').setPointerCapture(e.pointerId);
 const p=srcXY(e);OCR.drag={mode:cropHit(...p),p,orig:OCR.crop&&{...OCR.crop},moved:false};
});
$('osrc').addEventListener('pointermove',e=>{
 const c=$('osrc'),[x,y]=srcXY(e),D=OCR.drag;
 if(!D){if(OCR.src)c.style.cursor=CROP_CUR[cropHit(x,y)];return}
 const[a,b]=D.p,W=c.width,H=c.height,o=D.orig;
 if(!D.moved&&Math.hypot(x-a,y-b)<4*W/(c.clientWidth||W))return;   // 還沒真的拖動
 D.moved=true;
 if(D.mode==='new'){OCR.crop={x:Math.round(Math.min(a,x)),y:Math.round(Math.min(b,y)),w:Math.round(Math.abs(x-a)),h:Math.round(Math.abs(y-b))}}
 else if(D.mode==='move'){OCR.crop={...o,x:Math.round(Math.max(0,Math.min(W-o.w,o.x+x-a))),y:Math.round(Math.max(0,Math.min(H-o.h,o.y+y-b)))}}
 else{
  let x0=o.x,x1=o.x+o.w,y0=o.y,y1=o.y+o.h;
  if(D.mode.includes('l'))x0=x;if(D.mode.includes('r'))x1=x;if(D.mode.includes('t'))y0=y;if(D.mode.includes('b'))y1=y;
  OCR.crop={x:Math.round(Math.min(x0,x1)),y:Math.round(Math.min(y0,y1)),w:Math.round(Math.abs(x1-x0)),h:Math.round(Math.abs(y1-y0))};
 }
 drawSrc();
});
$('osrc').addEventListener('pointerup',()=>{
 const D=OCR.drag;if(!D)return;OCR.drag=null;
 if(!D.moved)return;                                               // 只是點一下:保留原本的框
 if(!OCR.crop||OCR.crop.w<10||OCR.crop.h<8){OCR.crop=D.orig;drawSrc();return}
 saveCrop();runOCR();
});
function saveCrop(){try{localStorage.setItem('oot-ocr-crop',JSON.stringify(OCR.crop))}catch(e){}}

/* ---------- 畫面:辨識結果(放大的框選區 + 標註),點數字可校正 ---------- */
function drawResult(){
 const R=OCR.R,c=$('ocv');if(!R){c.hidden=true;return}
 const r=OCR.crop,k=Math.max(1,Math.min(4,($('t-ocr').clientWidth-24)/r.w)),pad=18;
 c.hidden=false;c.width=Math.round(r.w*k);c.height=Math.round(r.h*k)+pad*2;
 const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);
 x.imageSmoothingEnabled=false;x.drawImage(OCR.src,r.x,r.y,r.w,r.h,0,pad,r.w*k,r.h*k);
 const box=(o,col,lw=1.5)=>{x.strokeStyle=col;x.lineWidth=lw;x.strokeRect(o.x0*k-1,o.y0*k+pad-1,o.w*k+2,o.h*k+2)};
 R.ups.concat(R.downs,R.aug).forEach(o=>box(o,'#06b6d4'));
 R.ulines.forEach(o=>box(o,'#a855f7'));R.dashes.forEach(o=>box(o,'#eab308'));
 R.bars.forEach(o=>box(o,'#9ca3af'));R.arcs.forEach(o=>box(o,'#ec4899'));
 x.font='bold 13px system-ui,sans-serif';x.textAlign='center';
 R.digits.forEach((d,i)=>{
  const note=/^[0-7]$/.test(d.cls);
  box(d,i===OCR.sel?'#2563eb':!note&&d.cls!=='#'&&d.cls!=='b'?'#d1d5db':d.conf<OCR_CFG.lowConf?'#f97316':'#16a34a',i===OCR.sel?3:2);
  const o=note?d.up-d.dn+(d.oadj||0):0,lb=d.cls==='x'?'✕':d.cls+(o>0?'↑'.repeat(o):o<0?'↓'.repeat(-o):'');
  x.fillStyle=d.conf<OCR_CFG.lowConf?'#c2410c':'#15803d';x.fillText(lb,d.cx*k,13);
  if(note&&d.b!==1){x.fillStyle='#7c3aed';x.fillText(frac(d.b),d.cx*k,c.height-4)}
 });
}
$('ocv').addEventListener('click',e=>{
 const R=OCR.R;if(!R)return;const c=$('ocv'),b=c.getBoundingClientRect(),k=c.width/OCR.crop.w;
 const px=(e.clientX-b.left)*c.width/b.width/k,py=((e.clientY-b.top)*c.height/b.height-18)/k;
 let best=-1,bd=1e9;R.digits.forEach((d,i)=>{const dd=Math.abs(d.cx-px)+Math.abs(d.cy-py)*.3;if(dd<bd&&dd<R.H){bd=dd;best=i}});
 OCR.sel=best;showFix();drawResult();
});
function showFix(){
 const d=OCR.R&&OCR.R.digits[OCR.sel];$('ofix').hidden=!d;if(!d)return;
 $('ofixl').textContent=`第 ${OCR.sel+1} 個:辨識為「${d.cls==='x'?'不是音符':d.cls}」(信心 ${(d.conf*100).toFixed(0)})→ 改成`;
 document.querySelectorAll('#ofixb button').forEach(b=>b.classList.toggle('act',b.dataset.c===d.cls));
}
function buildFix(){
 const B=$('ofixb');B.innerHTML='';
 [['0','0'],['1','1'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['7','7'],['#','#'],['b','♭'],['x','不是音符']].forEach(([c,t])=>{
  const b=document.createElement('button');b.dataset.c=c;b.textContent=t;
  b.onclick=()=>{const d=OCR.R.digits[OCR.sel];if(!d)return;d.cls=c;d.conf=1;learn(d,c);assemble(OCR.R);showFix()};B.appendChild(b);
 });
 /* 八度校正(例如八度點被遮住):只改這一個音,不學習 */
 [[-1,'八度 −'],[1,'八度 +']].forEach(([o,t])=>{const b=document.createElement('button');b.textContent=t;b.style.marginLeft=o<0?'8px':'';
  b.onclick=()=>{const d=OCR.R.digits[OCR.sel];if(!d)return;d.oadj=(d.oadj||0)+o;assemble(OCR.R);showFix()};B.appendChild(b)});
}

/* ---------- 執行 ---------- */
function runOCR(){
 if(!OCR.src||!OCR.crop){$('omsg').textContent='先在圖上框出一排簡譜';return}
 const r=OCR.crop;r.x=Math.max(0,Math.min(r.x,OCR.src.width-1));r.y=Math.max(0,Math.min(r.y,OCR.src.height-1));
 r.w=Math.min(r.w,OCR.src.width-r.x);r.h=Math.min(r.h,OCR.src.height-r.y);
 const t0=performance.now();drawSrc();OCR.R=analyze();OCR.sel=-1;showFix();
 if(!OCR.R){$('omsg').textContent='⚠ 找不到數字,試著調整框選範圍或門檻';$('otext').value='';$('ocheck').textContent='';drawResult();return}
 assemble(OCR.R);
 $('omsg').textContent=`找到 ${OCR.R.out.filter(e=>e!=='|').length} 個音(${Math.round(performance.now()-t0)} ms)`;
}
$('orun').onclick=runOCR;
$('othr').addEventListener('input',()=>{if(OCR.crop&&OCR.src)runOCR()});
$('otext').addEventListener('keydown',e=>{if(e.key==='Enter')$('oins').click()});
/* 改調:只影響音高,重組即可 */
$('okey').addEventListener('input',()=>{$('key').value=$('okey').value;render();if(OCR.R)assemble(OCR.R)});

/* 加入樂譜:插在選取的音後面 / 取代整份 */
function ocrEv(){return parse($('otext').value,'num',+$('key').value).ev}
$('oins').onclick=()=>{
 const add=ocrEv();if(!add.length){$('omsg').textContent='沒有可加入的音';return}
 const {ev}=parse(),i=sel+1;ev.splice(i,0,...add);commit(ev,i+add.length-1);
 $('omsg').textContent=`已加入 ${add.length} 個音`;
};
$('orep').onclick=e=>confirm2(e.currentTarget,()=>{const add=ocrEv();commit(add,add.length-1);$('omsg').textContent=`已取代為 ${add.length} 個音`});

/* ---------- 取得圖片 ---------- */
function setSource(img,w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0,w,h);
 OCR.src=c;if(OCR.crop&&(OCR.crop.x+OCR.crop.w>w||OCR.crop.y+OCR.crop.h>h))OCR.crop=null;
 drawSrc();
 if(OCR.crop&&$('oauto').checked)runOCR();else{OCR.R=null;drawResult();$('omsg').textContent='在圖上拖曳,框出一排簡譜'}
}
async function loadBlob(b){
 try{const im=await createImageBitmap(b);setTab('ocr');setSource(im,im.width,im.height)}catch(e){$('omsg').textContent='⚠ 無法讀取這個圖片'}
}
$('ofile').onclick=()=>$('ofilei').click();
$('ofilei').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)loadBlob(f)};
document.addEventListener('paste',e=>{
 const it=[...(e.clipboardData||{}).items||[]].find(i=>i.type.startsWith('image/'));
 if(!it)return;e.preventDefault();loadBlob(it.getAsFile());
});
$('t-ocr').addEventListener('dragover',e=>e.preventDefault());
$('t-ocr').addEventListener('drop',e=>{e.preventDefault();const f=[...e.dataTransfer.files].find(f=>f.type.startsWith('image/'));if(f)loadBlob(f)});

/* 分享畫面:選影片所在的分頁 / 視窗,按「擷取」抓當下那一格 */
$('oshare').onclick=async()=>{
 if(!navigator.mediaDevices||!navigator.mediaDevices.getDisplayMedia){$('omsg').textContent='⚠ 這個瀏覽器不支援分享畫面';return}
 try{
  const s=await navigator.mediaDevices.getDisplayMedia({video:true,audio:false});OCR.stream=s;
  const v=$('ovid');v.srcObject=s;v.hidden=false;await v.play();
  $('ograb').disabled=false;$('ounshare').disabled=false;$('oshare').disabled=true;
  s.getVideoTracks()[0].addEventListener('ended',unshare);
  $('omsg').textContent='分享中:到影片那邊暫停在要抓的位置,回來按「📸 擷取」';
 }catch(e){$('omsg').textContent='已取消分享'}
};
function unshare(){
 if(OCR.stream)OCR.stream.getTracks().forEach(t=>t.stop());OCR.stream=null;
 const v=$('ovid');v.srcObject=null;v.hidden=true;
 $('ograb').disabled=true;$('ounshare').disabled=true;$('oshare').disabled=false;
}
$('ounshare').onclick=unshare;
$('ograb').onclick=()=>{const v=$('ovid');if(!v.videoWidth)return;setSource(v,v.videoWidth,v.videoHeight)};

function initOCR(){
 KEYS.forEach(([n,v])=>$('okey').add(new Option(n,v)));
 buildFix();loadSamples();
 try{const c=JSON.parse(localStorage.getItem('oot-ocr-crop')||'null');if(c&&c.w>0)OCR.crop=c}catch(e){}
 drawSrc();
}
