/* ============ 顯示(按法卡片)、一鍵平移、播放控制 ============ */
let cur=[];   // 目前樂譜(已移調):[{m,b,f}|{rest,b}],索引與 parse().ev 相同
function render(){
 const {ev,err}=parse(),sh=+$('shift').value||0,mode=$('mode').value,bpb=+$('bpb').value||4;
 $('syn').textContent=mode==='num'
  ?"簡譜:數字 1–7,高八度加 ' ,低八度加 , ,升降 #1 b3,休止 0,延長 - 或 1:2(2 拍)、1:0.5(半拍),| 小節線可省略"
  :"音名:C4 F#4 Bb3(省略八度=4),休止 0 或 r,延長 - 或 D4:2(2 拍)、D4:0.5(半拍)。"+(err.length?" ⚠ 無法辨識:"+err.join(' '):'');
 $('cust').hidden=$('ver').value!=='custom';
 $('verhint').textContent=VERHINT[$('ver').value];
 cur=ev.map(e=>e.m===null?{rest:1,b:e.b}:{m:e.m+sh,b:e.b,f:fing(e.m+sh)});
 const out=$('out');out.innerHTML='';let ok=0,tot=0,txt=[],acc=0;
 cur.forEach((e,n)=>{
  const d=document.createElement('div');d.className='card';d.id='c'+n;
  const bt=e.b!==1?` <span class="nm">${frac(e.b)}拍</span>`:'';
  const jp=mode==='num'&&!e.rest?jpHTML(ev[n].m,e.b):'';
  if(e.rest){d.innerHTML=`<div class="nm">休止${bt}</div><div>—</div>`;txt.push('(休)')}
  else{tot++;
   if(e.f){ok++;d.innerHTML=`<div>${jp}<span class="nm">${nm(e.m)}</span>${bt}</div>${fchip(e.f)}`;txt.push(fdesc(e.f))}
   else{const am=approx(e.m);d.classList.add('bad');d.innerHTML=`<div>${jp}<span class="nm">${nm(e.m)}</span>${bt}</div><div class="badt">✗ 無法按</div><div class="sub">近似 ${nm(am)}</div>${fchip(fing(am))}`;txt.push('✗'+nm(e.m))}}
  d.onclick=()=>pick(n);out.appendChild(d);
  acc+=e.b;if(n<cur.length-1&&isBar(acc,bpb)){const b=document.createElement('div');b.className='bar';out.appendChild(b)}
 });
 if(!cur.length)out.innerHTML='<div class="hint">還沒有音符。用上面的「加入」按鈕、數字鍵 1–7,或「鍵盤」分頁的琴鍵來填譜。</div>';
 $('cnt').textContent=tot?`可按 ${ok}/${tot} 個音 · 共 ${fmtB(acc)} 拍`:'';
 $('txt').textContent=txt.join(' → ');
 if(idx>=cur.length)idx=0;if(playing||idx>0)mark(idx);
 if(sel>=cur.length)sel=cur.length-1;showSel(false);
 updLanes();buildGame();
 document.querySelectorAll('.w,.k').forEach(k=>k.classList.toggle('oc',!!fing(+k.dataset.m)));
 $('okey').value=$('key').value;
 saveDraft();
}

/* 一鍵平移:試 −24~+24,依序比 ①可按音數最多 ②總難度最低 ③平移幅度最小 */
$('auto').onclick=()=>{
 const ns=parse().ev.filter(e=>e.m!==null);if(!ns.length)return;
 const oct=$('octonly').checked;let best=null;
 for(let s=-24;s<=24;s++){
  if(oct&&s%12!==0)continue;
  let c=0,cost=0;ns.forEach(e=>{const f=fing(e.m+s);if(f){c++;cost+=f.c}});
  const k=[-c,cost,Math.abs(s)];
  if(!best||k[0]<best.k[0]||(k[0]===best.k[0]&&(k[1]<best.k[1]||(k[1]===best.k[1]&&k[2]<best.k[2]))))best={s,k,c};
 }
 $('shift').value=best.s;render();
 const lo=Math.min(...ns.map(e=>e.m)),hi=Math.max(...ns.map(e=>e.m));
 $('automsg').textContent=`已平移 ${best.s>0?'+':''}${best.s} 半音(${nm(lo)}–${nm(hi)} → ${nm(lo+best.s)}–${nm(hi+best.s)}),可按 ${best.c}/${ns.length}`+(best.c<ns.length?`;樂譜音域共 ${hi-lo} 半音,超過可按範圍,仍有 ${ns.length-best.c} 個音需改編`:'');
};

/* ============ 播放控制:逐音排程,可暫停 / 繼續 / 前後移動 ============ */
let idx=0,playing=false,tmr=null,master=null;
const beat=()=>60/(+$('bpm').value||100);
function mark(n){
 document.querySelectorAll('.card.on').forEach(x=>x.classList.remove('on'));
 const el=$('c'+n);if(el){el.classList.add('on');el.scrollIntoView({block:'nearest',inline:'nearest'})}
 $('pos').textContent=cur.length?`第 ${n+1}/${cur.length} 個`:'';
}
function silence(){if(master){master.disconnect();master=null}}
function sound(n){
 const e=cur[n];if(!e||e.rest)return;silence();
 const c=ac();master=c.createGain();master.connect(c.destination);
 tone(e.f?e.m:approx(e.m),c.currentTime+.01,Math.min(e.b*beat(),2)*.95,master);
}
function step(){
 if(!playing)return;
 if(idx>=cur.length){stop();return}
 mark(idx);sound(idx);
 tmr=setTimeout(()=>{idx++;step()},cur[idx].b*beat()*1000);
}
function pause(){playing=false;clearTimeout(tmr);silence();$('play').textContent='▶ 繼續'}
function stop(){
 playing=false;clearTimeout(tmr);silence();idx=0;$('play').textContent='▶ 播放';
 document.querySelectorAll('.card.on').forEach(x=>x.classList.remove('on'));$('pos').textContent='';
}
function go(n){
 if(!cur.length)return;
 n=Math.max(0,Math.min(cur.length-1,n));clearTimeout(tmr);silence();idx=n;mark(idx);
 if(playing)step();else sound(idx);
}
$('play').onclick=()=>{
 if(playing){pause();return}
 if(!cur.length)return;if(idx>=cur.length)idx=0;
 gstop();playing=true;$('play').textContent='⏸ 暫停';step();
};
$('stop').onclick=stop;
$('prev').onclick=()=>nav(-1);
$('next').onclick=()=>nav(1);
