/* ============ 視覺編輯器:點按 / 快捷鍵填譜,改完寫回文字輸入框 ============
 * 樂譜的「正本」仍是 #src 的文字;每次編輯 = parse() → 改陣列 → serialize() 寫回 → render()。
 * sel:選取的音的索引(新音插在它後面);-1 = 插在最前面。
 * selByUser:是使用者點選 / 方向鍵選的(true)還是剛輸入的(false);
 *   true 時按「拍長」會修改選取的音,false 時只設定下一個音的拍長。 */
let sel=-1,selByUser=false,dur=1,pmod=0,octBase=0;
const undoS=[],redoS=[];
const DURS=[0.25,0.5,0.75,1,1.5,2,3,4];
const shiftV=()=>+$('shift').value||0;

function showSel(scroll=true){
 document.querySelectorAll('.card.sel').forEach(x=>x.classList.remove('sel'));
 document.querySelectorAll('#out .caret').forEach(x=>x.remove());
 const out=$('out'),cr=document.createElement('div');cr.className='caret';
 const el=sel>=0?$('c'+sel):null;
 if(el){el.classList.add('sel');el.after(cr)}else if(cur.length)out.prepend(cr);
 if(scroll)(el||cr).scrollIntoView({block:'nearest',inline:'nearest'});
 updPal();
}
function updPal(){
 const e=cur[sel],edit=selByUser&&e;
 document.querySelectorAll('#durs button').forEach(b=>b.classList.toggle('act',Math.abs(+b.dataset.b-(edit?e.b:dur))<1e-6));
 document.querySelectorAll('#emod button').forEach(b=>b.classList.toggle('act',+b.dataset.o===pmod));
 document.querySelectorAll('#eoct button').forEach(b=>b.classList.toggle('act',+b.dataset.o===octBase));
 $('eundo').disabled=!undoS.length;$('eredo').disabled=!redoS.length;
 $('emsg').textContent=edit
  ?`已選取第 ${sel+1} 個音(${e.rest?'休止':nm(e.m)}):按「拍長」會改它,↑↓ 改音高,新的音插在它後面`
  :`下一個音:${frac(dur)} 拍`+(sel<cur.length-1?`,插在第 ${sel+1} 個之後`:'')+'。點卡片可選取修改。';
}
/* 點卡片 */
function pick(n){sel=n;selByUser=true;showSel();go(n)}
/* ← →(播放中則移動播放位置) */
function nav(d){
 if(!cur.length)return;
 if(playing){const n=Math.max(0,Math.min(cur.length-1,idx+d));sel=n;selByUser=true;showSel();go(n);return}
 sel=Math.max(-1,Math.min(cur.length-1,sel+d));selByUser=true;showSel();
 if(sel>=0)go(sel);
}
function commit(ev,newSel,byUser=false){
 undoS.push({s:$('src').value,sel});if(undoS.length>300)undoS.shift();redoS.length=0;
 $('src').value=serialize(ev);sel=newSel;selByUser=byUser;render();showSel();
}
function restore(from,to){
 if(!from.length)return;
 to.push({s:$('src').value,sel});const x=from.pop();
 $('src').value=x.s;sel=x.sel;selByUser=false;render();showSel();
}
/* 插入一個音;m 為「未移調」的音高,null = 休止 */
function insertNote(m){
 const {ev}=parse(),i=sel+1;
 ev.splice(i,0,{m,b:dur});commit(ev,i);
 if(m!==null)blip(m+shiftV());
}
/* 修改選取的音 */
function editSel(fn,keepUser=true){
 if(sel<0)return;const {ev}=parse(),e=ev[sel];if(!e)return;
 if(fn(e)===false)return;
 commit(ev,sel,keepUser&&selByUser);
 if(e.m!==null)blip(e.m+shiftV());
}
function setDur(b){
 dur=b;
 if(selByUser&&sel>=0)editSel(e=>{e.b=b});else updPal();
}
function delSel(){
 if(sel<0)return;const {ev}=parse();ev.splice(sel,1);
 commit(ev,Math.min(sel-1,ev.length-1));
}
const pitchSel=d=>editSel(e=>{if(e.m===null)return false;e.m+=d});
const scaleSel=k=>editSel(e=>{const b=+(e.b*k).toFixed(3);if(b<0.125||b>16)return false;e.b=b});
const extSel=()=>editSel(e=>{e.b+=1});

/* 兩段式確認(避免瀏覽器對話框):第一次點變成「確定?」,3 秒內再點才執行 */
function confirm2(btn,fn){
 if(btn.dataset.armed){delete btn.dataset.armed;btn.textContent=btn.dataset.lbl;fn();return}
 btn.dataset.lbl=btn.textContent;btn.dataset.armed=1;btn.textContent='確定?';
 setTimeout(()=>{if(btn.dataset.armed){delete btn.dataset.armed;btn.textContent=btn.dataset.lbl}},3000);
}

/* ---------- 輸入盤 ---------- */
function buildPalette(){
 const D=$('durs');D.innerHTML='';
 DURS.forEach(b=>{const x=document.createElement('button');x.dataset.b=b;x.textContent=frac(b);x.title=frac(b)+' 拍';x.onclick=()=>setDur(b);D.appendChild(x)});
 const O=$('eoct');O.innerHTML='';
 [[-1,'低'],[0,'中'],[1,'高']].forEach(([o,t])=>{const x=document.createElement('button');x.dataset.o=o;x.textContent=t;x.onclick=()=>{octBase=o;updPal()};O.appendChild(x)});
 buildOcButtons();
}
/* 時之笛按鈕與修飾(依按法版本顯示按鍵名稱;版本改變時重建) */
function buildOcButtons(){
 const M=$('emod');M.innerHTML='';
 [-3,-2,-1,0,1,2,3].forEach(o=>{const x=document.createElement('button');x.dataset.o=o;x.textContent=modName(o);x.title=o?`${o>0?'+':''}${o} 半音(只套用到下一個音)`:'不加修飾';x.onclick=()=>{pmod=o;buildOcButtons()};M.appendChild(x)});
 const B=$('ebtn');B.innerHTML='';
 OC.forEach((m,i)=>{const x=document.createElement('button');x.innerHTML=`${chip(i,true)}<span class="nm">${nm(m+pmod)}</span>`;x.title='加入 '+nm(m+pmod);
  x.onclick=()=>{insertNote(m+pmod-shiftV());if(pmod){pmod=0;buildOcButtons()}};B.appendChild(x)});
 updPal();
}
$('erest').onclick=()=>insertNote(null);
$('edot').onclick=()=>scaleSel(1.5);
$('eext').onclick=extSel;
$('edel').onclick=delSel;
$('eundo').onclick=()=>restore(undoS,redoS);
$('eredo').onclick=()=>restore(redoS,undoS);
$('eclr').onclick=e=>confirm2(e.currentTarget,()=>{if(parse().ev.length)commit([],-1)});
/* 點按鈕不搶焦點,這樣按完按鈕後空白鍵 / 數字鍵仍然有效 */
document.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()});

/* ---------- 快捷鍵 ---------- */
document.addEventListener('keydown',e=>{
 if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
 const mod=e.ctrlKey||e.metaKey,game=curTab==='game';
 if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?restore(redoS,undoS):restore(undoS,redoS);return}
 if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();restore(redoS,undoS);return}
 if(mod)return;
 if(e.code==='Space'){e.preventDefault();(game?$('gplay'):$('play')).click();return}
 if(game&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){e.preventDefault();$(e.key==='ArrowLeft'?'gprev':'gnext').click();return}
 const dg=e.code.match(/^(?:Digit|Numpad)([0-7])$/);
 if(dg){
  e.preventDefault();const d=+dg[1];
  if(!d){insertNote(null);return}
  const o=octBase+(e.shiftKey?1:0)-(e.altKey?1:0);
  insertNote(60+(+$('key').value)+DEG[d-1]+12*o);return;
 }
 const k=e.key;
 if(k==='ArrowLeft'||k==='ArrowRight'){e.preventDefault();nav(k==='ArrowLeft'?-1:1)}
 else if(k==='ArrowUp'||k==='ArrowDown'){e.preventDefault();pitchSel((k==='ArrowUp'?1:-1)*(e.shiftKey?12:1))}
 else if(k==='Backspace'||k==='Delete'){e.preventDefault();delSel()}
 else if(k==='['){scaleSel(0.5)}
 else if(k===']'){scaleSel(2)}
 else if(k==='.'){scaleSel(1.5)}
 else if(k==='-'){extSel()}
});
