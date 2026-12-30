/* ============ 我的歌曲(存在瀏覽器 localStorage)、草稿自動保存、JSON 備份 ============
 * oot-songs:{歌名: {src, mode, key, bpm, shift, bpb, t}}
 * oot-draft:目前正在編輯的內容(重新整理不會不見)
 * 要多存哪些設定,改 SFIELDS(都是元素 id) */
const SK='oot-songs',DK='oot-draft',SFIELDS=['src','mode','key','bpm','shift','bpb'];
function songsGet(){try{const o=JSON.parse(localStorage.getItem(SK)||'{}');return o&&typeof o==='object'?o:{}}catch(e){return{}}}
function songsSet(o){try{localStorage.setItem(SK,JSON.stringify(o));return true}catch(e){smsg('⚠ 無法儲存(瀏覽器不允許 localStorage)');return false}}
function snap(){const o={};SFIELDS.forEach(k=>o[k]=$(k).value);o.t=Date.now();return o}
function applySnap(o){
 SFIELDS.forEach(k=>{if(o[k]===undefined)return;const el=$(k),old=el.value;el.value=o[k];if(el.tagName==='SELECT'&&el.value!==String(o[k]))el.value=old});
 undoS.length=0;redoS.length=0;stop();
 render();sel=cur.length-1;selByUser=false;showSel();
}
let smsgT=null;
function smsg(t){$('smsg').textContent=t;clearTimeout(smsgT);smsgT=setTimeout(()=>$('smsg').textContent='',4000)}
function saveDraft(){try{localStorage.setItem(DK,JSON.stringify(snap()))}catch(e){}}
function loadDraft(){try{const o=JSON.parse(localStorage.getItem(DK)||'null');if(o&&typeof o.src==='string'){applySnap(o);return true}}catch(e){}return false}

/* 歌曲選單:「我的歌曲」(u:歌名)+「範例」(p:歌名) */
function buildSongList(selVal){
 const s=$('song'),U=songsGet();s.innerHTML='';
 s.add(new Option('— 選擇歌曲 —',''));
 const gu=document.createElement('optgroup');gu.label='我的歌曲';
 const names=Object.keys(U).sort((a,b)=>(U[b].t||0)-(U[a].t||0));
 names.forEach(n=>gu.appendChild(new Option(n,'u:'+n)));
 if(!names.length){const o=new Option('(還沒有,輸入歌名後按 💾 儲存)','');o.disabled=true;gu.appendChild(o)}
 const gp=document.createElement('optgroup');gp.label='範例(時之笛歌曲)';
 for(const k in PRE)gp.appendChild(new Option(k,'p:'+k));
 s.append(gu,gp);s.value=selVal||'';
}
$('song').onchange=e=>{
 const v=e.target.value;if(!v)return;const n=v.slice(2);
 if(v[0]==='u'){const o=songsGet()[n];if(o)applySnap(o)}
 else applySnap({src:PRE[n],mode:'note',shift:0});
 $('sname').value=n;$('automsg').textContent='';
};
$('ssave').onclick=()=>{
 const n=$('sname').value.trim();if(!n){smsg('請先在左邊輸入歌名');$('sname').focus();return}
 const U=songsGet(),had=n in U;U[n]=snap();
 if(songsSet(U)){buildSongList('u:'+n);smsg(had?`已覆蓋「${n}」`:`已儲存「${n}」`)}
};
$('sdel').onclick=e=>{
 const v=$('song').value;if(!v.startsWith('u:')){smsg('先在選單選一首「我的歌曲」');return}
 const n=v.slice(2);
 confirm2(e.currentTarget,()=>{const U=songsGet();delete U[n];if(songsSet(U)){buildSongList();smsg(`已刪除「${n}」`)}});
};
$('sexp').onclick=()=>{
 const U=songsGet(),n=Object.keys(U).length;if(!n){smsg('還沒有儲存的歌曲');return}
 download(new Blob([JSON.stringify({app:'oot-ocarina',v:1,songs:U},null,1)],{type:'application/json'}),'ocarina-songs.json');
 smsg(`已匯出 ${n} 首`);
};
$('simp').onclick=()=>$('simpf').click();
$('simpf').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{
  const j=JSON.parse(await f.text()),src=j.songs||j,U=songsGet();let c=0;
  for(const n in src){const o=src[n];if(o&&typeof o.src==='string'){U[n]=o;c++}}
  if(!c)throw 0;
  if(songsSet(U)){buildSongList();smsg(`已匯入 ${c} 首(同名會覆蓋)`)}
 }catch(err){smsg('⚠ 檔案格式不對')}
};
