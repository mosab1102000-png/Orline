// Offline QR Model 2, version 2-L (25x25, one RS block, mask 0), byte mode.
// This narrow encoder is for ORLINE training serial IDs, not arbitrary links.
function qrGF(a,b){
 let v=0;for(let i=0;i<8;i++){if(b&1)v^=a;b>>=1;a=(a<<1)^((a&128)?0x11d:0);}return v;
}
export function normalizePassport(input){
 const id=String(input??'').trim().toUpperCase();
 if(!/^ORL-[A-Z0-9-]{1,28}$/.test(id))throw Error('أدخل رقم ORL صالحًا من جواز القطعة، وليس رابطًا.');
 return id;
}
export function passportQR(input){
 const id=normalizePassport(input),bits=[];
 const append=(value,n)=>{for(let i=n-1;i>=0;i--)bits.push((value>>>i)&1);};
 append(4,4);append(id.length,8);for(const ch of id)append(ch.charCodeAt(0),8);
 append(0,Math.min(4,272-bits.length));while(bits.length%8)bits.push(0);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((a,b)=>a*2+b,0));
 for(let i=0;data.length<34;i++)data.push(i%2?17:236);
 let gen=[1],r=1;
 for(let j=0;j<10;j++){const g=Array(gen.length+1).fill(0);gen.forEach((a,i)=>{g[i]^=a;g[i+1]^=qrGF(a,r);});gen=g;r=qrGF(r,2);}
 const rem=[...data,...Array(10).fill(0)];
 for(let i=0;i<34;i++){const f=rem[i];for(let j=0;j<gen.length;j++)rem[i+j]^=qrGF(gen[j],f);}
 const code=[...data,...rem.slice(34)];
 const size=25,m=Array.from({length:size},()=>Array(size).fill(null));
 const put=(x,y,v)=>{if(x>=0&&y>=0&&x<size&&y<size)m[y][x]=!!v;};
 for(const [cx,cy] of [[3,3],[21,3],[3,21]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));put(cx+x,cy+y,d!==2&&d!==4);}
 for(let i=8;i<17;i++){put(i,6,i%2===0);put(6,i,i%2===0);}
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)put(18+x,18+y,Math.max(Math.abs(x),Math.abs(y))!==1);
 const fmt=0x77c4,fb=i=>((fmt>>i)&1)!==0;
 for(let i=0;i<=5;i++)put(8,i,fb(i));put(8,7,fb(6));put(8,8,fb(7));put(7,8,fb(8));for(let i=9;i<15;i++)put(14-i,8,fb(i));
 for(let i=0;i<8;i++)put(size-1-i,8,fb(i));for(let i=8;i<15;i++)put(8,size-15+i,fb(i));put(8,size-8,true);
 let bit=0,up=true;
 for(let x=size-1;x>0;x-=2){if(x===6)x--;for(let i=0;i<size;i++){const y=up?size-1-i:i;for(let k=0;k<2;k++){const xx=x-k;if(m[y][xx]!==null)continue;const v=bit<code.length*8?((code[bit>>3]>>(7-bit%8))&1):0;put(xx,y,v^((xx+y)%2===0?1:0));bit++;}}up=!up;}
 return m;
}
export function passportSVG(id){
 const m=passportQR(id),path=m.flatMap((row,y)=>row.map((dark,x)=>dark?'M'+(x+4)+' '+(y+4)+'h1v1h-1z':'')).join('');
 return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="QR Gold ID" viewBox="0 0 33 33" shape-rendering="crispEdges"><rect width="33" height="33" fill="#fff"/><path d="'+path+'" fill="#000"/></svg>';
}
