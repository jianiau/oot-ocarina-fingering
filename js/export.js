/* ============ 匯出:WAV(離線合成)、MIDI(標準 MIDI 檔) ============ */
function download(blob,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
const fileBase=()=>($('sname').value.trim()||'ocarina').replace(/[\\/:*?"<>|]/g,'_');

/* WAV:OfflineAudioContext 以所選音色與速度離線合成 → 16-bit PCM 單聲道(取樣率改 sr) */
$('exp').onclick=async()=>{
 if(!cur.length)return;
 const sr=44100,b=beat();let tot=0;cur.forEach(e=>tot+=e.b*b);
 const oc=new OfflineAudioContext(1,Math.ceil((tot+1)*sr),sr);let t=.05;
 cur.forEach(e=>{const d=e.b*b;if(!e.rest)tone(e.f?e.m:approx(e.m),t,d*.95,null,oc);t+=d});
 $('stat').textContent='匯出中…';
 const x=(await oc.startRendering()).getChannelData(0),n=x.length,ab=new ArrayBuffer(44+n*2),v=new DataView(ab);
 const w=(o,s)=>[...s].forEach((ch,i)=>v.setUint8(o+i,ch.charCodeAt(0)));
 w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
 v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
 for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.max(-1,Math.min(1,x[i]))*32767,true);
 download(new Blob([ab],{type:'audio/wav'}),`${fileBase()}-${$('tim').value}.wav`);
 $('stat').textContent='已匯出 WAV';
};

/* MIDI:SMF format 0,一拍 = 四分音符,480 tick;樂器 = GM 80 號 Ocarina(程式內為 79)。
 * 匯出的是「移調後」的實際音高(與卡片上顯示的音名相同),無法按的音照原音高輸出。 */
const MIDI_TPQ=480,MIDI_PROGRAM=79;
function midiBytes(){
 const d=[],vlq=n=>{const a=[n&127];while(n>>=7)a.unshift((n&127)|128);return a};
 const ev=(dt,...b)=>d.push(...vlq(dt),...b);
 const bpm=+$('bpm').value||100,us=Math.round(6e7/bpm),bpb=+$('bpb').value||4;
 const name=[...new TextEncoder().encode(fileBase())];
 ev(0,0xFF,0x03,...vlq(name.length),...name);                 // 曲名
 ev(0,0xFF,0x51,3,(us>>16)&255,(us>>8)&255,us&255);           // 速度
 ev(0,0xFF,0x58,4,bpb,2,24,8);                                 // 拍號 bpb/4
 ev(0,0xC0,MIDI_PROGRAM);                                      // 樂器
 let wait=0;
 cur.forEach(e=>{
  const t=Math.round(e.b*MIDI_TPQ);
  if(e.rest){wait+=t;return}
  const m=Math.max(0,Math.min(127,e.m));
  ev(wait,0x90,m,96);ev(t,0x80,m,0);wait=0;
 });
 ev(wait,0xFF,0x2F,0);
 const hdr=[0x4D,0x54,0x68,0x64,0,0,0,6,0,0,0,1,MIDI_TPQ>>8,MIDI_TPQ&255];
 const L=d.length,trk=[0x4D,0x54,0x72,0x6B,(L>>>24)&255,(L>>16)&255,(L>>8)&255,L&255];
 return new Uint8Array([...hdr,...trk,...d]);
}
$('expmid').onclick=()=>{
 if(!cur.length)return;
 download(new Blob([midiBytes()],{type:'audio/midi'}),fileBase()+'.mid');
 $('stat').textContent='已匯出 MIDI';
};
