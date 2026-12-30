/* ============ 啟動:事件綁定、分頁、初始載入 ============ */
KEYS.forEach(([n,v])=>$('key').add(new Option(n,v)));

/* 右欄分頁(會記住上次的分頁) */
let curTab='game';
function setTab(t){
 curTab=t;
 document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('act',b.dataset.t===t));
 document.querySelectorAll('.pane').forEach(p=>p.classList.toggle('act',p.id==='t-'+t));
 try{localStorage.setItem('oot-tab',t)}catch(e){}
}
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>setTab(b.dataset.t));

/* 設定改變 → 重算 */
['shift','ver','range','key','bpb'].forEach(id=>$(id).addEventListener('input',render));
$('key').addEventListener('input',()=>{if(OCR.R)assemble(OCR.R)});
/* 切換簡譜 / 音名:把目前樂譜轉成新格式的文字 */
let lastMode=$('mode').value;
$('mode').addEventListener('input',()=>{
 const {ev}=parse(undefined,lastMode);lastMode=$('mode').value;
 $('src').value=serialize(ev);render();
});
$('src').addEventListener('input',()=>{render();sel=cur.length-1;selByUser=false;showSel(false)});
$('bpm').addEventListener('input',()=>{buildGame();saveDraft()});
$('ver').addEventListener('input',buildOcButtons);
document.querySelectorAll('.cl').forEach(i=>i.addEventListener('input',()=>{render();buildOcButtons()}));

/* 初始載入:網址參數 > 上次草稿 > 預設範例 */
buildPiano();buildPalette();buildSongList();initOCR();
try{setTab(localStorage.getItem('oot-tab')||'game')}catch(e){setTab('game')}
const u=loadFromURL();
if(u.has){lastMode=$('mode').value;render();sel=cur.length-1;showSel(false)}
else if(!loadDraft()){applySnap({src:PRE['薩爾達搖籃曲'],mode:'note',shift:0});$('song').value='p:薩爾達搖籃曲';$('sname').value='薩爾達搖籃曲'}
lastMode=$('mode').value;
if(u.auto)$('auto').click();
requestAnimationFrame(gdraw);
