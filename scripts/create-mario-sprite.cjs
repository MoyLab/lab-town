/* Reproducible, hand-pixelled 64px Mario atlas. No external dependencies. */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const C = {
  ink:'#38262b', red:'#df2838', redLight:'#ff5355', redShade:'#a92135',
  skin:'#f6b77c', light:'#ffdb9d', skinShade:'#ce8058', blush:'#e69469',
  hair:'#653b29', hairLight:'#8a5232', blue:'#247bd1', blueLight:'#55a7ea',
  blueShade:'#245393', blueDeep:'#243d68', gold:'#ffd86b', goldShade:'#c28a38',
  white:'#fff6df', whiteShade:'#c9d4db', shoe:'#714532', shoeLight:'#a86b42',
  sole:'#442d28', eye:'#304a72'
};
function canvas(w,h) {
  const data=Buffer.alloc(w*h*4);
  return {w,h,data};
}
function pixel(out,x,y,color) {
  if(x<0||y<0||x>=out.w||y>=out.h)return;
  const s=C[color]||color, i=(y*out.w+x)*4;
  out.data[i]=parseInt(s.slice(1,3),16);out.data[i+1]=parseInt(s.slice(3,5),16);
  out.data[i+2]=parseInt(s.slice(5,7),16);out.data[i+3]=255;
}
function rect(out,x,y,w,h,c) {
  for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)pixel(out,xx,yy,c);
}
function shape(out,pts,c,border='ink') {
  const mask=new Set();
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  for(let y=Math.min(...ys);y<Math.max(...ys);y++)for(let x=Math.min(...xs);x<Math.max(...xs);x++) {
    let inside=false;
    for(let i=0,j=pts.length-1;i<pts.length;j=i++) {
      const [xi,yi]=pts[i],[xj,yj]=pts[j];
      if((yi>y+.5)!==(yj>y+.5)&&(x+.5)<(xj-xi)*(y+.5-yi)/(yj-yi)+xi)inside=!inside;
    }
    if(inside)mask.add(y*out.w+x);
  }
  for(const k of mask){
    const x=k%out.w,y=Math.floor(k/out.w);
    const edge=border&&(!mask.has(k-1)||!mask.has(k+1)||!mask.has(k-out.w)||!mask.has(k+out.w));
    pixel(out,x,y,edge?border:c);
  }
}
function translated(points,dx,dy){return points.map(([x,y])=>[x+dx,y+dy]);}
function glove(o,x,y,flip=false) {
  shape(o,translated([[1,0],[6,0],[6,2],[8,2],[8,6],[6,6],[6,8],[1,8],[1,6],[0,6],[0,2],[1,2]],x,y),'white');
  rect(o,x+2,y+2,3,3,'white');rect(o,x+2,y+6,4,1,'whiteShade');
  pixel(o,x+(flip?5:2),y+3,'whiteShade');
}
function boot(o,x,bottom,w=11) {
  shape(o,[[x+2,bottom-6],[x+w-3,bottom-6],[x+w-3,bottom-4],[x+w,bottom-4],[x+w,bottom],[x,bottom],[x,bottom-4],[x+2,bottom-4]],'shoe');
  rect(o,x+3,bottom-5,w-6,2,'shoeLight');rect(o,x+1,bottom-2,w-2,1,'sole');
}
function frontLegs(o,step=0,seated=false) {
  if(seated) {
    shape(o,[[23,50],[32,50],[32,58],[27,61],[19,61],[18,56]],'blue');
    shape(o,[[32,50],[41,50],[46,56],[45,61],[37,61],[32,58]],'blue');
    rect(o,21,54,8,3,'blueLight');rect(o,35,54,8,3,'blueLight');
    boot(o,18,63,11);boot(o,35,63,11);return;
  }
  const left=step===1?-1:step===2?1:0, right=-left;
  const leftBottom=step===2?57:60,rightBottom=step===1?57:60;
  shape(o,[[24,48],[32,48],[31,55],[30+left,leftBottom-2],[23+left,leftBottom-2],[23,54]],'blue');
  shape(o,[[32,48],[40,48],[41,54],[40+right,rightBottom-2],[33+right,rightBottom-2],[33,54]],'blueShade');
  rect(o,25+left,51,3,5,'blueLight');rect(o,35+right,51,2,4,'blue');
  boot(o,21+left,leftBottom);boot(o,33+right,rightBottom);
}
function frontBody(o,step=0,back=false,seated=false) {
  frontLegs(o,step,seated);
  const swing=step===1?2:step===2?-2:0;
  // Red sleeves and white gloves swing opposite the leading leg.
  shape(o,translated([[21,35],[26,36],[25,46],[21,49],[16,46],[17,39]],0,-swing),'red');
  rect(o,18,39-swing,3,6,'redLight');glove(o,15,45-swing);
  shape(o,translated([[38,36],[43,35],[47,39],[48,46],[43,49],[39,46]],0,swing),'redShade');
  rect(o,43,40+swing,3,5,'red');glove(o,41,45+swing,true);
  shape(o,[[23,35],[41,35],[43,41],[42,50],[39,53],[25,53],[21,50],[21,41]],'red');
  rect(o,23,36,5,8,'redLight');rect(o,39,38,3,10,'redShade');
  shape(o,[[24,36],[28,36],[28,41],[36,41],[36,36],[40,36],[40,43],[42,45],[41,52],[23,52],[22,45],[24,43]],'blue');
  rect(o,25,37,2,6,'blueLight');rect(o,37,37,2,6,'blueLight');
  rect(o,25,45,13,5,'blue');rect(o,25,45,3,5,'blueLight');rect(o,39,45,2,5,'blueShade');
  if(back){
    rect(o,28,43,8,1,'blueLight');rect(o,28,44,1,5,'blueShade');rect(o,35,44,1,5,'blueShade');rect(o,29,49,6,1,'blueShade');
  } else {
    rect(o,25,42,3,3,'goldShade');rect(o,25,42,2,2,'gold');
    rect(o,36,42,3,3,'goldShade');rect(o,36,42,2,2,'gold');
    rect(o,29,45,6,1,'blueShade');rect(o,29,46,1,3,'blueShade');rect(o,34,46,1,3,'blueShade');
    rect(o,30,49,4,1,'blueShade');
  }
}
function frontHead(o,back=false) {
  // Ears, face and brown hair are deliberately separated from the cap.
  shape(o,[[18,22],[22,21],[24,25],[23,31],[20,32],[17,29],[17,25]],'skin');
  shape(o,[[42,21],[46,22],[47,25],[47,29],[44,32],[41,31],[40,25]],'skin');
  rect(o,19,25,2,4,'skinShade');rect(o,43,25,2,4,'skinShade');
  shape(o,[[22,18],[41,18],[44,22],[44,30],[41,35],[37,37],[27,37],[22,34],[20,29],[20,22]],back?'hair':'skin');
  if(back){
    rect(o,22,22,20,8,'hair');rect(o,24,26,4,6,'hairLight');rect(o,30,29,4,4,'hairLight');
    rect(o,39,25,3,6,'hairLight');rect(o,26,34,12,2,'skinShade');
    rect(o,21,21,22,2,'hairLight');
  } else {
    rect(o,22,21,3,9,'hair');rect(o,39,21,3,9,'hair');
    rect(o,23,20,4,3,'hair');rect(o,37,20,4,3,'hair');
    rect(o,26,21,4,7,'white');rect(o,34,21,4,7,'white');
    rect(o,28,23,2,4,'eye');rect(o,34,23,2,4,'eye');
    pixel(o,28,23,'blueLight');pixel(o,34,23,'blueLight');
    rect(o,26,21,4,1,'ink');rect(o,34,21,4,1,'ink');
    rect(o,22,28,4,3,'blush');rect(o,38,28,4,3,'blush');
    shape(o,[[24,29],[28,29],[29,30],[35,30],[36,29],[40,29],[40,32],[38,32],[38,34],[35,34],[34,35],[30,35],[29,34],[26,34],[26,32],[24,32]],'hair',null);
    rect(o,28,31,2,2,'hairLight');rect(o,35,31,2,2,'hairLight');
    shape(o,[[29,26],[35,26],[37,28],[37,30],[35,32],[29,32],[27,30],[27,28]],'skinShade',null);
    rect(o,29,26,6,4,'skin');rect(o,30,26,4,2,'light');
    rect(o,30,35,4,1,'skinShade');rect(o,30,34,4,1,'white');
  }
  shape(o,[[22,8],[40,8],[40,9],[44,9],[44,12],[47,12],[47,19],[44,21],[20,21],[17,19],[17,14],[19,14],[19,10],[22,10]],'red');
  rect(o,23,9,16,2,'redLight');rect(o,20,12,5,5,'redLight');rect(o,42,12,3,7,'redShade');
  if(back){
    rect(o,23,19,18,2,'redShade');rect(o,28,18,8,3,'hair');rect(o,29,18,6,1,'hairLight');
  } else {
    shape(o,[[28,11],[36,11],[38,13],[38,17],[36,19],[28,19],[26,17],[26,13]],'white',null);
    rect(o,28,13,2,4,'red');rect(o,34,13,2,4,'red');pixel(o,30,14,'red');pixel(o,33,14,'red');rect(o,31,15,2,2,'red');
    shape(o,[[18,19],[45,19],[47,21],[45,23],[20,23],[17,21]],'redShade');
    rect(o,20,20,23,1,'red');rect(o,22,20,14,1,'redLight');
  }
}
function front(step=0,back=false,seated=false){const o=canvas(64,64);frontBody(o,step,back,seated);frontHead(o,back);return o;}
function side(step=0) {
  const o=canvas(64,64);
  // Profile walking frames use real leg separation and alternating arm swing.
  const stride=step===1?6:step===2?-6:0;
  const frontX=32+stride,backX=27-stride;
  const farBottom=step?57:60;
  shape(o,[[27,46],[34,47],[backX+7,53],[backX+6,farBottom-2],[backX,farBottom-2],[backX,53]],'blueShade');
  boot(o,backX-2,farBottom,12);
  shape(o,[[31,46],[39,47],[frontX+7,53],[frontX+7,58],[frontX,58],[frontX-1,53]],'blue');
  rect(o,frontX+1,52,3,4,'blueLight');boot(o,frontX-1,60,12);
  const swing=step===1?5:step===2?-5:0;
  shape(o,translated([[34,36],[39,37],[43,43],[40,49],[35,46],[32,40]],swing,0),'redShade');
  glove(o,36+swing,44,true);
  shape(o,[[25,34],[36,34],[41,39],[42,48],[38,52],[26,52],[22,48],[22,39]],'red');
  shape(o,[[32,35],[37,36],[37,42],[41,43],[41,50],[38,52],[26,52],[24,47],[25,42],[30,42],[30,36]],'blue');
  rect(o,32,37,3,7,'blueLight');rect(o,33,42,3,3,'gold');rect(o,35,48,4,2,'blueShade');
  shape(o,translated([[24,36],[29,36],[31,41],[28,48],[24,49],[21,45],[21,40]],-swing,0),'red');
  rect(o,23-swing,38,3,6,'redLight');glove(o,22-swing,45);
  // Head in strict right profile; the left-facing row mirrors this exactly.
  shape(o,[[25,17],[40,17],[43,21],[43,25],[48,25],[50,27],[50,30],[47,32],[42,32],[42,35],[37,37],[27,36],[23,32],[22,24]],'skin');
  rect(o,28,20,13,6,'skin');rect(o,36,22,4,6,'white');rect(o,38,23,2,4,'eye');pixel(o,38,23,'blueLight');
  rect(o,36,21,4,1,'hair');rect(o,42,26,6,4,'skin');rect(o,43,26,4,2,'light');
  rect(o,39,30,8,3,'hair');rect(o,40,32,5,2,'hair');rect(o,39,34,3,1,'skinShade');
  rect(o,25,20,7,12,'hair');rect(o,23,22,6,9,'hair');rect(o,26,31,7,3,'hair');
  shape(o,[[28,24],[32,24],[34,26],[34,30],[32,32],[28,32],[26,30],[26,26]],'skin',null);
  rect(o,29,26,3,4,'skinShade');rect(o,28,26,2,3,'light');rect(o,33,26,2,5,'hair');
  shape(o,[[27,8],[39,8],[43,10],[46,13],[46,18],[50,18],[53,20],[53,22],[43,23],[26,22],[21,20],[21,14],[24,10],[27,10]],'red');
  rect(o,27,9,11,2,'redLight');rect(o,24,12,5,5,'redLight');rect(o,22,17,3,3,'redShade');
  rect(o,43,19,8,2,'redShade');rect(o,26,20,17,2,'redShade');
  rect(o,42,12,2,5,'white');rect(o,43,13,2,3,'white');pixel(o,43,14,'red');
  return o;
}
function mirror(o){const m=canvas(o.w,o.h);for(let y=0;y<o.h;y++)for(let x=0;x<o.w;x++)o.data.copy(m.data,(y*o.w+(o.w-1-x))*4,(y*o.w+x)*4,(y*o.w+x+1)*4);return m;}
function paste(dest,src,x,y){for(let row=0;row<src.h;row++)src.data.copy(dest.data,((y+row)*dest.w+x)*4,row*src.w*4,(row+1)*src.w*4);}
function crc32(buffer){let crc=0xffffffff;for(const byte of buffer){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;}
function chunk(type,data){const name=Buffer.from(type),size=Buffer.alloc(4),crc=Buffer.alloc(4);size.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([name,data])));return Buffer.concat([size,name,data,crc]);}
function png(out){
  const header=Buffer.alloc(13);header.writeUInt32BE(out.w);header.writeUInt32BE(out.h,4);header[8]=8;header[9]=6;
  const scan=Buffer.alloc((out.w*4+1)*out.h);
  for(let y=0;y<out.h;y++)out.data.copy(scan,y*(out.w*4+1)+1,y*out.w*4,(y+1)*out.w*4);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(scan)),chunk('IEND',Buffer.alloc(0))]);
}
const atlas=canvas(192,320);
for(let i=0;i<3;i++){
  paste(atlas,front(i),i*64,0);paste(atlas,mirror(side(i)),i*64,64);
  paste(atlas,side(i),i*64,128);paste(atlas,front(i,true),i*64,192);
}
paste(atlas,front(0,false,true),0,256);
const root=path.resolve(__dirname,'..');
const output=path.join(root,'site/assets/characters/custom/member-173225601.png');
fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,png(atlas));
// Format/occupancy checks guard the public atlas contract, not drawing details.
const occupancy=[];
for(let row=0;row<5;row++)for(let col=0;col<3;col++){
  let opaque=0;for(let y=row*64;y<(row+1)*64;y++)for(let x=col*64;x<(col+1)*64;x++)if(atlas.data[(y*atlas.w+x)*4+3])opaque++;
  occupancy.push(opaque);if((row<4||col===0)!==(opaque>0))throw new Error('Invalid atlas cell occupancy');
}
console.log(JSON.stringify({output,width:atlas.w,height:atlas.h,frames:13,occupancy,transparentPixels:atlas.data.filter((_,i)=>i%4===3&&atlas.data[i]===0).length}));
