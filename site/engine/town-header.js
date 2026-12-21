"use strict";
{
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
