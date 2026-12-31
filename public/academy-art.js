// Original educational vector illustrations (not photographs or verified artefact reproductions).
const artEsc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function acArt(kind,uid,title,labels=[]){
 const id='ac-'+String(uid).replace(/[^a-z0-9-]/gi,'-');
 const g=`url(#${id}-gold)`,ink='#F7E0A3',dim='#8C713C',blue='#72C6BD',cream='#E5E2D5';
 const path=(d,fill='none',stroke=dim,sw=3)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
 const line=(x1,y1,x2,y2,c=dim,w=2)=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
 const circle=(x,y,r,fill=g,stroke=ink,sw=1.5)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
 const rect=(x,y,w,h,rx=5,fill=g,stroke=ink)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
 const text=(x,y,s,size=18,c=cream)=>`<text x="${x}" y="${y}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${size}" font-weight="600" fill="${c}">${artEsc(s)}</text>`;
 const bar=(x,y,w,h)=>path(`M${x} ${y+h}L${x+14} ${y}H${x+w-14}L${x+w} ${y+h}Z`,g,ink,2)+line(x+14,y+9,x+w-14,y+9,'#F7E0A3',1.4)+text(x+w/2,y+h-8,'Au',Math.min(18,h*.44),'#4D3413');
 const coin=(x,y,r)=>circle(x,y,r,g)+circle(x,y,r*.79,'none','#F5DC95',2)+circle(x,y,r*.67,'none','#76541F',1)+text(x,y+8,'Au',r*.61,'#493315');
 const ring=(x,y,r)=>circle(x,y,r,'none','#C89947',12)+circle(x,y,r,'none','#F5DB97',3)+path(`M${x-16} ${y-r-1}L${x-8} ${y-r-16}H${x+8}L${x+16} ${y-r-1}L${x} ${y-r+11}Z`,blue,ink,2);
 let body='';
 if(kind==='cosmos'){
  body=Array.from({length:36},(_,i)=>circle((i*73+29)%760+20,(i*37+13)%190+12,i%6===0?2.1:0.9,i%5===0?ink:'#B4C1D7','none')).join('')+`<ellipse cx="310" cy="104" rx="101" ry="38" transform="rotate(-23 310 104)" fill="none" stroke="${blue}" stroke-width="2" opacity=".7"/><ellipse cx="490" cy="104" rx="101" ry="38" transform="rotate(23 490 104)" fill="none" stroke="${ink}" stroke-width="2" opacity=".7"/>`+circle(315,105,31,'#B7D0E3',blue,2)+circle(485,105,31,g,ink,2)+path('M349 90Q400 50 451 90M348 123Q400 162 452 123','none',ink,2)+circle(400,105,26,g,ink,3)+text(400,112,'Au',22,'#3C2A13')+text(400,190,'r-process',15,ink);
 }else if(kind==='river'){
  body=path('M0 100L90 30 176 94 230 48 346 122 440 56 570 115 660 46 800 104V230H0Z','#333C43','#647075',1)+path('M0 156Q140 103 280 163T560 155T800 152V230H0Z','#294C53',blue,2)+Array.from({length:18},(_,i)=>{const x=(i*137)%770+15,y=166+(i*29)%50;return circle(x,y,3+i%5,i%3===0?g:'#6B6C62','none');}).join('')+path('M293 160l22-15 19 9 4 19-27 7Z',g,ink,2)+path('M486 185l21-14 20 11-11 20-22 2Z',g,ink,2);
 }else if(['pyramid','desert','abydos'].includes(kind)){
  body=circle(616,54,34,g,'none')+path('M0 178Q134 146 290 170T555 150T800 170V230H0Z','#635034','#6B593D',1);
  if(kind==='abydos'){body+=rect(252,58,296,18,2,g)+rect(269,80,262,100,0,'#7D6945',dim)+Array.from({length:6},(_,i)=>rect(284+i*44,83,14,92,1,g,ink)).join('')+rect(249,176,303,13,1,g)+path('M252 55L400 32 548 55Z',g,ink,2);}
  else body+=path('M105 175L280 39 420 175Z',g,ink,2)+path('M280 39L280 175 420 175Z','#8F6932','#BA9753',2)+path('M364 175L510 72 641 175Z','#9F7A43',ink,2)+path('M510 72L511 175 641 175Z','#6B512C',dim,1);
  if(kind==='desert')body+=path('M0 199Q150 175 275 196T530 198T800 184','none',blue,12);
 }else if(kind==='mask'){
  body=path('M296 52Q400 15 504 52L557 175 484 201 450 151H350L316 201 243 175Z',g,ink,2)+Array.from({length:7},(_,i)=>path(`M${286-i*5} ${66+i*15}L${335-i*1} ${70+i*14}M${514+i*5} ${66+i*15}L${465+i} ${70+i*14}`,'none','#244E68',7)).join('')+path('M349 61Q400 44 451 61L454 111Q440 163 400 181Q360 163 346 111Z',g,ink,2)+path('M360 103q19-10 31 2M410 105q13-12 30-2M400 107l-7 28 13 2M383 148q17 7 34 0','none','#624018',3);
 }else if(kind==='bracelet'||kind==='jewelry'){
  body=Array.from({length:24},(_,i)=>{const a=i*2*Math.PI/24;return circle(270+Math.cos(a)*104,114+Math.sin(a)*72,11,[g,blue,'#4C73A4','#87549C'][i%4],ink,1);}).join('')+ring(565,132,54)+coin(595,66,22);
 }else if(kind==='museum'){
  body=rect(220,29,360,174,8,'#15232A',dim)+rect(238,45,324,137,3,'#21313A','#50605D')+rect(258,181,284,15,2,g)+coin(346,108,48)+ring(466,127,38)+path('M215 22L586 22M239 52L560 172','none','#B2EDDC',1.3);
 }else if(kind==='craft'){
  body=bar(120,134,180,60)+path('M330 160Q420 83 508 156','none',ink,15)+Array.from({length:10},(_,i)=>circle(342+i*17,151-Math.sin(i/9*Math.PI)*49,8,i%2?blue:g,ink)).join('')+ring(622,126,58)+line(310,117,350,117,dim,2)+line(510,117,550,117,dim,2);
 }else if(kind==='atom'){
  body=rect(92,33,192,154,14,'#2A302C',dim)+text(188,80,'79',20,ink)+text(188,138,'Au',68,ink)+text(188,167,'196.967',17,cream)+Array.from({length:3},(_,i)=>`<ellipse cx="520" cy="114" rx="138" ry="48" transform="rotate(${i*60-50} 520 114)" fill="none" stroke="${i%2?blue:ink}" stroke-width="2" opacity=".7"/>`).join('')+circle(520,114,30,g)+circle(610,76,8,blue)+circle(400,123,8,blue)+circle(536,207,8,g);
 }else if(kind==='purity'){
  body=[75,87.5,91.67,99.99].map((v,i)=>{const x=118+i*160;return rect(x,35,88,140,7,'#28323A','#465058')+rect(x,175-v*1.4,88,v*1.4,6,g,ink)+text(x+44,199,['18K','21K','22K','999.9'][i],18,ink)+text(x+44,163,i===3?'99.99%':v+'%',14,'#36260F');}).join('');
 }else if(kind==='weight'){
  body=line(400,30,400,182,ink,6)+line(250,74,550,74,ink,5)+circle(400,72,11,g)+path('M250 75L180 151H320ZM550 75L480 151H620Z','none',ink,3)+bar(204,117,92,34)+bar(502,117,96,34)+rect(321,185,158,10,3,g)+text(250,177,'12 g',20,cream)+text(550,177,'10 g',20,cream);
 }else if(kind==='compare'){
  body=[18,21,22,24].map((v,i)=>{const x=125+i*183;return circle(x,105,58,'#2A3639',dim,3)+circle(x,105,44,i===3?g:'#A98542',ink,2)+text(x,114,v+'K',23,'#30220E')+text(x,190,Math.round(v/24*10000)/100+'%',16,ink);}).join('');
 }else if(kind==='bullion'){
  body=[1,5,10,31].map((v,i)=>{let w=70+i*26,h=28+i*13,x=104+i*163-w/2;return bar(x,172-h,w,h)+text(x+w/2,198,i===3?'1 oz':v+' g',16,ink);}).join('')+path('M70 165H733','none','#746B52',1);
 }else if(kind==='coin'){body=coin(280,117,81)+coin(465,111,70)+coin(604,130,48);}
 else if(kind==='lab'){
  body=rect(130,51,242,128,9,'#354149',dim)+rect(151,70,200,74,5,'#183037',blue)+path('M166 126L190 108 216 130 246 86 278 119 310 89 336 110','none',blue,3)+line(251,180,251,202,dim,7)+rect(188,198,126,9,3,g)+path('M447 55L575 55 614 100 562 140 513 107 475 151 443 125 477 81Z',g,ink,2)+path('M583 142L625 183M568 152L592 193','none',blue,3)+bar(574,185,121,34);
 }else if(kind==='shield'){
  body=path('M400 32l100 33v67q-24 48-100 76-76-28-100-76V65Z',g,ink,3)+path('M357 114l30 30 58-69','none','#234A46',11)+rect(111,69,134,116,7,'#233137',blue)+line(131,104,224,104,cream,2)+line(131,128,224,128,cream,2)+line(131,153,205,153,cream,2)+coin(603,121,51);
 }else if(['receipt','contract'].includes(kind)){
  body=path('M265 20H524V205L509 193 493 205 477 193 461 205 445 193 429 205 413 193 397 205 381 193 365 205 349 193 333 205 317 193 301 205 285 193 265 205Z','#ECE5CB',ink,2)+text(394,55,'ORLINE',22,'#493716')+Array.from({length:4},(_,i)=>line(290,79+i*24,496-(i%2)*32,79+i*24,'#91825D',3)).join('')+circle(502,166,26,g)+path('M490 166l9 9 15-20','none','#244944',4)+coin(621,130,51);
 }else if(['chart','fx','drivers','scenario','profit','spread'].includes(kind)){
  body=path('M82 28V188H720','none','#829098',2)+[0,1,2,3].map(i=>line(83,48+i*42,720,48+i*42,'#384148',1)).join('');
  if(kind==='scenario')body+=path('M106 116L270 116 430 116 690 49','none',blue,4)+path('M106 116H690','none',ink,4)+path('M106 116H430L690 177','none','#DA7E7C',4)+[49,116,177].map((y,i)=>circle(690,y,5,[blue,ink,'#DA7E7C'][i])).join('');
  else if(kind==='profit'||kind==='spread')body+=[130,104,55,27].map((h,i)=>rect(164+i*145,188-h,83,h,5,i===3?blue:g,ink)).join('');
  else if(kind==='fx')body+=rect(124,55,185,93,8,'#24333C',blue)+text(216,95,'XAU/USD',22,ink)+text(216,125,'oz',18,cream)+path('M329 102H460M440 88L460 102 440 116','none',ink,4)+rect(475,55,185,93,8,'#24333C',blue)+text(567,95,'EGP/g',23,ink)+text(567,125,'÷31.1035 × FX',14,cream);
  else body+=path('M94 160L160 139 223 152 287 89 356 111 430 68 510 100 561 50 630 75 704 37','none',ink,4)+path('M94 112L160 136 223 106 287 137 356 112 430 151 510 127 561 151 630 121 704 145','none',blue,3);
 }else if(kind==='vault'||kind==='coverage'){
  body=rect(244,28,312,169,15,'#3C464B','#BCC1B3')+rect(261,42,278,141,12,'#1D292E',dim)+bar(294,130,98,36)+bar(406,130,98,36)+bar(342,90,114,34)+circle(524,112,19,g)+line(524,93,524,131,ink,3)+line(505,112,543,112,ink,3)+rect(215,197,371,9,3,g);
 }else if(kind==='balance'){
  body=line(400,29,400,182,ink,6)+line(229,80,571,80,ink,5)+circle(400,80,13,g)+path('M229 80L160 159H298ZM571 80L502 159H640Z','none',ink,3)+bar(183,125,91,34)+coin(571,131,28)+rect(320,185,160,12,4,g);
 }else if(kind==='identity'||kind==='investment'||kind==='risk'||kind==='practice'||kind==='closing'||kind==='flow'||kind==='timeline'){
  const steps=kind==='timeline'?5:4;body=line(117,116,682,116,dim,3)+Array.from({length:steps},(_,i)=>{const x=117+i*565/(steps-1);return circle(x,116,41,'#263139',ink,2)+circle(x,116,32,i%2===0?g:'#3D6261',ink,1)+text(x,123,i+1,22,i%2===0?'#38290D':cream)+line(x,159,x,185,dim,1.5);}).join('');
 }else body=bar(180,123,180,61)+coin(505,110,62)+ring(650,150,40);
 const titleText=artEsc(title||'رسم توضيحي');
 return `<figure class="ac-art" aria-label="${titleText}"><svg viewBox="0 0 800 230" role="img" aria-label="${titleText}" xmlns="http://www.w3.org/2000/svg"><title>${titleText}</title><defs><linearGradient id="${id}-gold" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#FFF0B8"/><stop offset=".46" stop-color="#D9B05E"/><stop offset="1" stop-color="#916326"/></linearGradient><linearGradient id="${id}-bg" x1="0" x2="1"><stop stop-color="#182832"/><stop offset="1" stop-color="#171811"/></linearGradient></defs><rect width="800" height="230" fill="url(#${id}-bg)"/><rect x="12" y="12" width="776" height="206" rx="15" fill="none" stroke="#7E67354D"/>${body}</svg>${labels.length?`<div class="ac-art-labels">${labels.map((v,i)=>`<span><b>${i+1}</b>${artEsc(v)}</span>`).join('')}</div>`:''}<figcaption>رسم مفاهيمي تعليمي أصلي · ليس صورة أثرية أو بيانات فحص أو أسعارًا حية؛ الأرقام في نص الدرس</figcaption></figure>`;
}
