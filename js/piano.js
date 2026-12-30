/* ============ 琴鍵(C4–C6):點擊發聲,並可加入樂譜 ============
 * 改鍵盤範圍:下面的 for(let m=60;m<=84;m++)(MIDI 60 = C4) */
function press(m){
 if($('append').checked)insertNote(m-shiftV());   // insertNote 會發聲
 else blip(m);
}
function buildPiano(){
 const kb=$('kb');let x=0;const W=40;
 for(let m=60;m<=84;m++){
  const n=m%12,blk=[1,3,6,8,10].includes(n);
  const d=document.createElement('div');d.dataset.m=m;
  if(!blk){d.className='w';d.style.left=x+'px';d.innerHTML=(n===0||OC.includes(m)?nm(m):'')+'';x+=W}
  else{d.className='k';d.style.left=(x-13)+'px'}
  d.onmousedown=e=>{e.preventDefault();press(m)};
  d.ontouchstart=e=>{e.preventDefault();press(m)};
  kb.appendChild(d);
 }
 kb.style.width=x+'px';
}
