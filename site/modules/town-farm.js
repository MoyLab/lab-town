const farmArt=new Image();
farmArt.src="assets/decorations/resource-crops.png";
const cropFrames=[[53, 169, 317, 381], [477, 180, 310, 370], [871, 257, 352, 293], [1316, 209, 421, 341], [1737, 231, 371, 319]];

const farmPath=[[22,31],[21.6,32.5],[21.6,34.25],[20.9,34.25]];
const cropTypes=[
  ["news","资讯","向日葵"],
  ["paper","论文推荐","小麦"],
  ["data","数据集分享","草莓"],
  ["tool","工具分享","胡萝卜"],
  ["quota","API 与算力额度","南瓜"],
];
const cropSlots=[[0,5],[-7,10],[7,11]];
const bedsPerCrop=2;
const cropCapacity=bedsPerCrop*cropSlots.length;
const cropCounts=new Map(cropTypes.map(([id])=>[id,bedsPerCrop]));
const farmBounds={left:11.55,right:21.05,top:29.95,bottom:37.1};
const cropBeds=[
  [12.65,14.48,16.31,18.14,19.97].map((x,i)=>({x,y:31.45+(i%2)*.15})),
  [12.8,14.63,16.46,18.29,20.12].map((x,i)=>({x,y:35.63-(i%2)*.16})),
];

function farmClearsProp({index,x,y}) {
  const halfWidth=index===23?1.75:.8;
  const height=index===23?3.35:1;
  return x+halfWidth>farmBounds.left && x-halfWidth<farmBounds.right
    && y>farmBounds.top && y-height<farmBounds.bottom;
}

function drawFarmSoil() {
  for(const [column,bed] of cropBeds.flat().entries()) {
    const x=Math.round(bed.x*16),y=Math.round(bed.y*16);
    for(const [color,dx,dy,w,h] of [
      ["#91a459",-14,-9,28,26],["#819553",-12,-11,24,30],
      ["#bb9866",-13,-8,26,23],["#b18b59",-11,-10,22,27],
      ["#916743",-13,-7,26,21],["#a47a51",-10,-8,20,24],
    ]) {
      ctx.fillStyle=color;
      ctx.fillRect(x+dx,y+dy,w,h);
    }
    for(let row=0;row<3;row++) {
      const furrow=y-3+row*6;
      ctx.fillStyle="#815a3c";
      ctx.fillRect(x-11+row,furrow,22-row,2);
      ctx.fillStyle="#bd925d";
      ctx.fillRect(x-10+row,furrow+2,18-row,1);
    }
    for(let i=0;i<16;i++) {
      const dx=(i*11+column*3)%25-12;
      const dy=(i*5+column*2)%21-7;
      ctx.fillStyle=i%3===0?"#c39b64":"#a37149";
      ctx.fillRect(x+dx,y+dy,1+i%2,1);
    }
  }

  // Small stepping stones connect the lane to the open aisle between beds.
  for(const [column,[x,y]] of [[20.7,34.25],[20.1,34.2],[19.52,34.07],
    [18.89,34.18],[18.27,34.02],[17.62,34.0],[17.05,33.91],
    [16.49,34.08],[15.93,33.99],[15.36,34.05],[14.78,33.98],[14.15,34.07],[13.56,33.99],[12.97,34.04],[12.35,34.14]].entries()) {
    const px=Math.round(x*16),py=Math.round(y*16);
    ctx.fillStyle="#8a8860";
    ctx.fillRect(px-4,py-1,8,4);
    ctx.fillStyle=column%2?"#d6be97":"#c9b48c";
    ctx.fillRect(px-3,py-2,6,4);
    ctx.fillRect(px-4,py-1,8,2);
  }
  for(const [index,x,y] of [[26,11.45,32.45],[24,11.6,36.1],[26,17.3,37.1],[26,20.5,37.15]]) {
    drawProp({index,x,y});
  }
}
function drawFarmCrop(column,bed,row) {
  const [sx,sy,sw,sh]=cropFrames[column];
  const [dx,dy]=cropSlots[row];
  const duration=seconds*1.4+column*.7+row;
  const height=column===0?15:13;
  const width=Math.round(height*sw/sh);
  const x=Math.round(bed.x*16)+dx,y=Math.round(bed.y*16)+dy;
  ctx.save();
  ctx.translate(x,y);
  ctx.transform(1,0,Math.sin(duration)*.03,1,0,0);
  ctx.drawImage(farmArt,sx,sy,sw,sh,-Math.floor(width/2),-height,width,height);
  ctx.restore();
}

function installPublishedResources(resources) {
  const links = document.querySelector("#resource-links");
  for (const [column, [category]] of cropTypes.entries()) {
    const records = resources.filter(resource => resource.category === category).sort((a, b) => a.id.localeCompare(b.id));
    for (const [index, resource] of records.slice(0, cropCapacity).entries()) {
      const bed = cropBeds[index % bedsPerCrop][column];
      const slot = Math.floor(index / bedsPerCrop);
      const [dx, dy] = cropSlots[slot];
      const x = Math.round(bed.x * 16) + dx;
      const y = Math.round(bed.y * 16) + dy;
      sceneryLayers.push(sceneryLayer(y / 16, () => drawFarmCrop(column, bed, slot)));
      addTownLink(links, resource.name, resource.url, x - 6, y - 15, 12, 15);
    }
  }
}
function installFarm() {
  const select=document.querySelector("#resource-type");
  const button=document.querySelector("#share-resource");
  for(const [id,label,crop] of cropTypes) {
    const option=document.createElement("option");
    option.value=id;
    option.textContent=`${label} · ${crop}`;
    select.append(option);
  }
  for(let column=0;column<cropTypes.length;column++) {
    for(const [bedIndex,beds] of cropBeds.entries()) {
      const bed=beds[column];
      for(const [slot,offset] of cropSlots.entries()) {
        const shareIndex=slot*bedsPerCrop+bedIndex;
        sceneryLayers.push(sceneryLayer(bed.y+offset[1]/16,()=>{
          if(shareIndex<cropCounts.get(cropTypes[column][0])) drawFarmCrop(column,bed,slot);
        }));
      }
    }
  }
  const sync=()=>{button.disabled=cropCounts.get(select.value)>=cropCapacity;};
  select.addEventListener("change",sync);
  button.addEventListener("click",()=>{
    const type=cropTypes.find(([id])=>id===select.value);
    if(!type || cropCounts.get(type[0])>=cropCapacity) return;
    cropCounts.set(type[0],cropCounts.get(type[0])+1);
    document.querySelector("#farm-status").textContent=`示例${type[1]}已分享，农田里长出一株${type[2]}。`;
    sync();
    render();
  });
  sync();
}
