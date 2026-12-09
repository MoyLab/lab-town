"use strict";
{
const glyphs={m:['00000','00000','11011','10101','10101','10101','10101','00000','00000'],o:['00000','00000','01110','11011','11011','11011','01110','00000','00000'],y:['00000','00000','10001','10001','10001','01111','00001','10001','01110'],l:['01100','00100','00100','00100','00100','00100','01110','00000','00000'],a:['00000','00000','01110','00001','01111','10001','01111','00000','00000'],b:['10000','10000','11110','10001','10001','10001','11110','00000','00000']};
{
const canvas=document.querySelector('.brand canvas');
const ctx=canvas.getContext('2d');
for(let y=0;y<16;y++) for(let x=0;x<16;x++){
const d=Math.hypot(x-7.5,y-7.5); if(d>8)continue;
ctx.fillStyle=d>6.4?'#ead5ad':'#51362b';ctx.fillRect(x,y,1,1);
}
ctx.fillStyle='#f9f4e8';
for(let i=0;i<3;i++){ctx.fillRect(4+i,5+i,1,2);ctx.fillRect(11-i,5+i,1,2);}
ctx.fillRect(4,5,1,6);ctx.fillRect(11,5,1,6);ctx.fillRect(7,8,2,1);
ctx.fillStyle='#d45c3d';ctx.fillRect(7,11,2,2);
const letters=[... 'moylab'].flatMap((c,i)=>glyphs[c].flatMap((row,y)=>[...row].flatMap((p,x)=>p==='1'?[[21+i*8+x,3+y+(i===1||i===4?1:0)]]:[])));
for(const [x,y] of letters){ctx.fillStyle='#a17243';ctx.fillRect(x-1,y,3,4);}
for(const [x,y] of letters){ctx.fillStyle='#553623';ctx.fillRect(x-1,y-1,3,3);}
const occupied=new Set(letters.map(([x,y])=>x+','+y));
for(const [x,y] of letters){ctx.fillStyle=occupied.has(x+','+(y-1))?'#dda45f':'#ffe0a2';ctx.fillRect(x,y,1,1);}
}

const icons={
map:['110011011','122112121','123212121','123212321','122312321','122212221','121212221','121122211','110011000'],
home:['000100000','001210000','012221000','122222100','011111000','012321000','012121000','012121000','011111000'],
tree:['000111000','001333100','013333310','133233331','133333321','011333110','000121000','000121000','001111100'],
plot:['000000000','111111110','122222210','133333310','122222210','133333310','122222210','111111110','000000000']};
for(const canvas of document.querySelectorAll('.tool-icon')){
 const ctx=canvas.getContext('2d');
 icons[canvas.dataset.icon].forEach((row,y)=>[...row].forEach((p,x)=>{
   if(p==='0')return;
   ctx.fillStyle=['','#66452d','#f6cb7d','#748045'][Number(p)];
   ctx.fillRect(x,y,1,1);
 }));
}

const destinations=document.querySelector('.destinations');
document.addEventListener('click', event => {
  if (!destinations.contains(event.target)) destinations.open=false;
});
destinations.addEventListener('keydown', event => {
  if (event.key === 'Escape' && destinations.open) {
    destinations.open=false;
    destinations.querySelector('summary').focus();
  }
});
for (const choice of destinations.querySelectorAll('button')) {
  choice.addEventListener('click', () => {
    if (destinations.open) {
      destinations.open=false;
      destinations.querySelector('summary').focus();
    }
  });
}
}
