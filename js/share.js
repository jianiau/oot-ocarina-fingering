/* ============ 分享網址(GET 參數) ============
 * 範例:?mode=note&score=D4%20F4%20A4&bpm=100&ver=sw2d&timbre=fc
 * ★ 要新增 / 修改可帶入的參數,改下面 SHARE 表:[URL 參數名, 元素 id]
 * 另有 auto=1(載入後自動「一鍵平移」)、s=(score 的短別名)。 */
const SHARE=[['mode','mode'],['key','key'],['score','src'],['ver','ver'],['shift','shift'],['bpm','bpm'],['timbre','tim'],['range','range'],['bpb','bpb']];
function loadFromURL(){
 const q=new URLSearchParams(location.search);
 if(q.has('s')&&!q.has('score'))q.set('score',q.get('s'));
 SHARE.forEach(([k,id])=>{
  if(!q.has(k))return;const el=$(id),v=q.get(k),old=el.value;el.value=v;
  if(el.tagName==='SELECT'&&el.value!==v)el.value=old; // 不合法的選項值忽略
 });
 return{has:q.has('score'),auto:q.get('auto')==='1'};
}
function shareURL(){
 const q=new URLSearchParams();
 SHARE.forEach(([k,id])=>q.set(k,$(id).value));
 return location.origin+location.pathname+'?'+q.toString();
}
$('share').onclick=async()=>{
 const u=shareURL(),b=$('shareurl');$('sharerow').hidden=false;b.value=u;let ok=false;
 try{await navigator.clipboard.writeText(u);ok=true}catch(e){b.select()}
 try{history.replaceState(null,'',u)}catch(e){}
 $('sharemsg').textContent=ok?'已複製':'請手動複製';
};
