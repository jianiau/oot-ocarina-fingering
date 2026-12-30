/* ============ 核心:常數、樂譜解析 / 輸出、按法計算、按鍵名稱 ============
 * 所有 js 都是一般 <script>(非 module),共用全域;載入順序見 index.html 底部。
 *
 * 設定區(常改的地方)
 * OC   :時之笛 5 個基本音的 MIDI 編號 D4 F4 A4 B4 D5
 * PRE  :範例歌曲(音名格式)
 * COST :各偏移量的「難度」,數字越小越優先(見 fing())
 */
const $=id=>document.getElementById(id);
const OC=[62,65,69,71,74];
const COST={0:0,1:1,'-1':1,2:1.5,'-2':1.5,3:2.5,'-3':2.5};
const MODS={'1':['R'],'2':['U'],'3':['R','U'],'-1':['Z'],'-2':['D'],'-3':['Z','D']};
const NAMES=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const nm=m=>NAMES[((m%12)+12)%12]+(Math.floor(m/12)-1);
const KEYS=[['C',0],['C#/Db',1],['D',2],['Eb',3],['E',4],['F',5],['F#',6],['G',7],['Ab',8],['A',9],['Bb',10],['B',11]];
const DEG=[0,2,4,5,7,9,11],DN=['1','#1','2','#2','3','4','#4','5','#5','6','#6','7'];
const BASE={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const PRE={'薩爾達搖籃曲':'B4:2 D5 A4:3 B4:2 D5 A4:3','艾波娜之歌':'D5 B4 A4:2 D5 B4 A4:2 D5 B4 A4 B4 A4:2',
'太陽之歌':'A4 F4 D5:2 A4 F4 D5:2','時之歌':'A4 D4 F4:2 A4 D4 F4:2','暴風雨之歌':'D4 F4 D5:2 D4 F4 D5:2',
'森林的小步舞曲':'D4 D5 B4 A4 B4 A4','火焰的波麗露':'F4 D4 F4 D4 A4 F4 A4 F4','水之小夜曲':'D4 F4 A4 A4 B4',
'精神的安魂曲':'D4 F4 D4 A4 F4 D4','暗影的夜想曲':'B4 A4 A4 D4 B4 A4 F4','光明的序曲':'D5 A4 D5 A4 B4 D5'};

/* ============ 按法計算:MIDI → 基本音 + 修飾(R/Z/搖桿) ============ */
function fing(m){const ch=$('range').value==='chrom';let b=null;OC.forEach((x,i)=>{const o=m-x;if(Math.abs(o)>3||(!ch&&o!==0))return;const c=COST[o];if(!b||c<b.c)b={i,o,c}});return b}
function approx(m){for(let d=1;d<40;d++){if(fing(m-d))return m-d;if(fing(m+d))return m+d}return 62}

/* ============ 按鍵名稱:各版本配置(新增版本改這裡 + index.html 的 <select id="ver">) ============ */
function modl(){const v=$('ver').value;if(v==='custom'){const c=[...document.querySelectorAll('.cl')].map(i=>i.value);return{R:c[5],Z:c[6],U:c[7],D:c[8]}}if(v==='sw2d')return{R:'↑',Z:'↓',U:'左搖桿↑',D:'左搖桿↓'};if(v==='sw2c')return{R:'L',Z:'ZL',U:'左搖桿↑',D:'左搖桿↓'};return v==='n64'?{R:'R',Z:'Z',U:'搖桿↑',D:'搖桿↓'}:{R:'R',Z:'ZL',U:'左搖桿↑',D:'左搖桿↓'}}
function labels(){
 const v=$('ver').value,main=['A','C↓','C→','C←','C↑'];
 let sub=['','','','',''];
 if(v==='sw1')sub=['A 鍵','右搖桿 ↓','右搖桿 →','右搖桿 ←','右搖桿 ↑'];
 if(v==='sw2d')return{main:['L','R','A','Y','X'],sub:['','','','','']};
 if(v==='sw2c')return{main:['R','B','A','Y','X'],sub:['','','','','']};
 if(v==='custom'){const c=[...document.querySelectorAll('.cl')].map(i=>i.value);return{main:c,sub}}
 return{main,sub};
}
const VERHINT={sw2d:'Switch 2 重製版・預設配置:L/R/A/Y/X = D4/F4/A4/B4/D5,↑ 升半音、↓ 降半音,左搖桿上下 = 升降全音。',sw2c:'Switch 2 重製版・經典配置:R/B/A/Y/X = D4/F4/A4/B4/D5,L 升半音、ZL 降半音,左搖桿上下 = 升降全音。',sw1:'Switch NSO 的 N64:右搖桿 = C 鍵。',n64:'N64 原版:A 與 4 個 C 鍵。',custom:''};
function chip(i,noSub){const L=labels();return `<span class="chip ${i===0&&!/^sw2/.test($('ver').value)?'a':'c'}">${L.main[i]}</span>${L.sub[i]&&!noSub?`<div class="sub">${L.sub[i]}</div>`:''}`}
function fchip(f){const L=modl();return chip(f.i)+(f.o?`<div>${MODS[f.o].map(k=>`<span class="chip m">${L[k]}</span>`).join('')}</div>`:'')}
function fdesc(f){const L=modl();return [labels().main[f.i]].concat(f.o?MODS[f.o].map(k=>L[k]):[]).join('+')}
/* 修飾偏移 o 的顯示名稱,例如 +3 → "R+搖桿↑" */
function modName(o){const L=modl();return o?MODS[o].map(k=>L[k]).join('+'):'無'}

/* ============ 樂譜解析:簡譜 / 音名 → [{m: MIDI|null, b: 拍數}] ============ */
function parse(s=$('src').value,mode=$('mode').value,tk=+$('key').value){
 const ev=[],err=[];
 const push=(m,b)=>ev.push({m,b});
 if(mode==='num'){
  const re=/([#b♯♭]?)([0-7])([',’]*)(?::(\d+(?:\.\d+)?))?|(-)/g;let x;
  while((x=re.exec(s))){
   if(x[5]){if(ev.length)ev[ev.length-1].b+=1;continue}
   const d=+x[2],b=x[4]?+x[4]:1;
   if(d===0){push(null,b);continue}
   const acc=/[#♯]/.test(x[1])?1:/[b♭]/.test(x[1])?-1:0;
   const o=(x[3].match(/['’]/g)||[]).length-(x[3].match(/,/g)||[]).length;
   push(60+tk+DEG[d-1]+acc+12*o,b);
  }
 }else{
  s.split(/[\s|]+/).filter(Boolean).forEach(t=>{
   if(t==='-'){if(ev.length)ev[ev.length-1].b+=1;return}
   let m=t.match(/^[0rR](?::(\d+(?:\.\d+)?))?$/);
   if(m){push(null,m[1]?+m[1]:1);return}
   m=t.match(/^([A-Ga-g])([#b♯♭]?)(-?\d)?(?::(\d+(?:\.\d+)?))?$/);
   if(!m){err.push(t);return}
   const acc=/[#♯]/.test(m[2])?1:/[b♭]/.test(m[2])?-1:0,o=m[3]!==undefined?+m[3]:4;
   push((o+1)*12+BASE[m[1].toUpperCase()]+acc,m[4]?+m[4]:1);
  });
 }
 return{ev,err};
}

/* ============ 樂譜輸出:[{m,b}] → 文字(視覺編輯器改完後寫回輸入框) ============ */
const fmtB=b=>String(+(+b).toFixed(3));
/* 拍數的顯示:0.5 → ½、1.5 → 1½ */
function frac(b){const w=Math.floor(b+1e-9),f={0.25:'¼',0.5:'½',0.75:'¾'}[+(b-w).toFixed(3)];return f?(w||'')+f:fmtB(b)}
/* 單一音的文字:簡譜 3' / #4, ;音名 E5;休止 0 */
function tok(m,mode=$('mode').value,tk=+$('key').value){
 if(m===null)return '0';
 if(mode==='note')return nm(m);
 const r=m-(60+tk),o=Math.floor(r/12);
 return DN[((r%12)+12)%12]+(o>0?"'".repeat(o):o<0?','.repeat(-o):'');
}
/* 卡片上顯示的簡譜(HTML):數字上 / 下加點 = 高 / 低八度;底線 1 條 = ½ 拍、2 條 = ¼ 拍(同紙本簡譜) */
function jpHTML(m,b,tk=+$('key').value){
 const r=m-(60+tk),o=Math.floor(r/12),d=DN[((r%12)+12)%12],u=b>=1?0:b>=0.5?1:b>=0.25?2:3;
 return `<span class="jp"><i>${'•'.repeat(Math.max(0,o))}</i><span class="u${u}">${d}</span><i>${'•'.repeat(Math.max(0,-o))}</i></span>`;
}
const isBar=(acc,bpb)=>acc>1e-9&&Math.abs(acc/bpb-Math.round(acc/bpb))<1e-6;
function serialize(ev,mode=$('mode').value,tk=+$('key').value,bpb=+$('bpb').value||4){
 const out=[];let acc=0;
 ev.forEach((e,i)=>{
  out.push(tok(e.m,mode,tk)+(e.b!==1?':'+fmtB(e.b):''));
  acc+=e.b;if(i<ev.length-1&&isBar(acc,bpb))out.push('|');
 });
 return out.join(' ');
}
