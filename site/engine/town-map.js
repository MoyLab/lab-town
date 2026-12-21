const town = document.getElementById("town-canvas");
const isTownDemo = typeof townDemo !== "undefined";
const ctx = town.getContext("2d");
const tileSize = 16;
const terrain = new Image();
const objects = new Image();
const projectAtlas = new Image();
projectAtlas.src = "assets/buildings/project-buildings.png";
terrain.src = "assets/terrain/scenery-v2.png";
objects.src = "assets/terrain/buildings-and-props.png";

const sites = [
  {sprite:0, x:29,y:13,w:8,h:8,label:"实验室会馆"},
  {sprite:1, x:21.25,y:17,w:8,h:7,label:"图书馆"},
  {sprite:2, x:40,y:17,w:8,h:7,label:"银行"},
  {sprite:3, x:31,y:20,w:2,h:2,label:"公告板"},
  {sprite:4, x:45.4,y:26.8,w:2,h:2,travel:true},
  {sprite:5, x:49,y:26.5,w:2,h:2},
  {sprite:6, x:52.6,y:26.8,w:2,h:2},
  {sprite:6, x:47.1,y:30,w:2,h:2},
  {sprite:4, x:51,y:30,w:2,h:2},
  {sprite:8, x:43,y:9,w:6,h:5,label:"筹备地块"},
  {sprite:10,x:51,y:11,w:6,h:6,completion:true,label:"施工地块"},
  {sprite:7,x:11,y:21,w:5,h:3,riverBridge:true},
];
const toolSites = [
  {number:1, building:4, x:16.5,y:43, sign:[25,"#435e70","#7c9ba6"]},
  {number:2, building:1, x:25.5,y:43, sign:[24,"#735033","#bd8d54"]},
  {number:3, building:0, x:34.5,y:43, sign:[26,"#78483a","#b87761"]},
  {number:4, building:2, x:43.5,y:43, sign:[25,"#3e6258","#83a58d"]},
  {number:5, building:3, x:53,y:43, sign:[24,"#694b35","#b1865b"]},
];
const spriteBounds = [
  [8,0,341,369],[355,53,370,310],[733,66,352,298],[1110,84,311,277],
  [47,430,272,273],[417,430,262,270],[780,433,262,268],[1090,435,348,265],
  [0,770,351,294],[365,802,356,250],[735,739,342,318],[1094,794,344,204]
];

const propBounds = [
  [27,35,397,357], [508,113,322,244], [921,58,348,299], [1410,139,280,205],
  [37,559,363,200], [516,546,324,259], [1059,465,101,378], [1419,496,271,343],
];
const propStyles = {
  23:[0,52],24:[1,18],25:[2,17],26:[3,11],
  30:[4,15],27:[5,16],28:[6,29],29:[7,24],
};
const props = [];
function drawTile(index,x,y) {
  props.push({index,x,y});
}
function drawProp({index,x,y}) {
  const [sprite,baseHeight] = propStyles[index];
  const [sx,sy,sw,sh] = propBounds[sprite];
  const height = sprite === 0 ? baseHeight + (x*7+y*13)%21-10 : baseHeight;
  const width = Math.round(height*sw/sh);
  const left=Math.round(x*16-width/2), base=Math.round(y*16);
  if (![23,24,25,26,30].includes(index)) {
    ctx.drawImage(terrain,sx,sy,sw,sh,left,base-height,width,height);
    if(index===28) {
      ctx.fillStyle="rgba(255,222,134,.23)";
      ctx.fillRect(left+1,base-height+6,width-2,4);
    }
    return;
  }
  const isTree=index===23;
  const isReed=index===25;
  const hinge=isTree?.77:isReed?.88:index===30?.70:1;
  const upperSource=Math.round(sh*hinge);
  const upperHeight=Math.round(height*hinge);
  const pivot=base-height+upperHeight;
  if (hinge<1) {
    ctx.drawImage(terrain,sx,sy+upperSource,sw,sh-upperSource,
      left,pivot,width,height-upperHeight);
  }
  const speed=isTree||isReed?1.9:1.25;
  const amplitude=isTree?2.6:isReed?1.4:index===24?.48:.7;
  const sway=Math.sin(seconds*speed+x*.6+y*.22)*amplitude;
  ctx.save();
  ctx.translate(left,pivot);
  ctx.transform(1,0,-sway/upperHeight,1,0,0);
  ctx.drawImage(terrain,sx,sy,sw,upperSource,0,-upperHeight,width,upperHeight);
  ctx.restore();
}
const ground = document.createElement("canvas");
const centralWidth=960;
const centralOffset=240;
ground.width = centralWidth / 2;
ground.height = town.height / 2;
const brush = ground.getContext("2d", {alpha:false});
const roads = [
  ...orchardPaths,
  farmPath,
  [[20.6,26.2],[20.6,28.9],[26,29]],
  [[3,20],[28,20],[36,20],[56,20]],
  [[29,13],[29,18],[31,20],[31,23],[28.5,27],[28.5,34],[30,35]],
  [[21.25,17],[21.25,20]],
  [[40,17],[40,20]],
  ...(isTownDemo ? [[[43,9],[43,13],[47,15],[47,20]],[[51,11],[51,14],[47,15]]] : []),
  [[47,20],[47,23],[48.2,25]],
  [[28.5,27],[26,29],[22,31]],
  [[30,35],[30,46]],
  [[34.5,43],[34.5,46]],
  [[16.5,43],[16.5,46],[53,46],[53,43]],
  [[25.5,43],[25.5,46]],
  [[43.5,43],[43.5,46]],
];
const segments = roads.flatMap(points => points.slice(1).map((end,i) => [points[i],end]));
function distance(x,y,[[ax,ay],[bx,by]]) {
  const dx=bx-ax,dy=by-ay;
  const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
  return Math.hypot(x-ax-t*dx,y-ay-t*dy);
}
function variation(x,y) {
  return ((x*374761393 ^ y*668265263) >>> 0) % 100;
}
function shoreDistance(x,y) {
  const river=11+2.7*Math.sin(y/6.4);
  const pond=(Math.hypot((x-36)/5.4,(y-30.5)/3.3)-1)*3.4;
  return Math.min(Math.abs(x-river)-1.9,pond);
}
function roadDistance(x,y) {
  return Math.min(...segments.map(segment=>distance(x,y,segment)));
}
const travel = {x:49,y:27.6,rx:6.8,ry:4.5};
function travelDistance(x,y) {
  return Math.hypot((x-travel.x)/travel.rx,(y-travel.y)/travel.ry);
}
const pavingColors = [
  [220,199,166], [226,207,177], [214,192,160],
  [218,201,177], [231,212,182], [211,191,165],
];
function pavingColor(px,py) {
  const row=Math.floor(py/5);
  const shifted=px+(row%2)*5+(row%3);
  const column=Math.floor(shifted/10);
  const bx=shifted%10,by=py%5;
  const color=pavingColors[variation(column,row)%pavingColors.length];
  if (bx===0 || by===4 || (bx===9 && by===0)) return [198,179,148];
  const bevel=by===0?7:by===3?-4:0;
  return color.map(channel=>channel+bevel);
}
function paintGround() {
  const pixels=brush.createImageData(ground.width,ground.height);
  for(let py=0;py<ground.height;py++) {
    for(let px=0;px<ground.width;px++) {
      const x=px/8,y=py/8,n=variation(px,py);
      const river=11+2.7*Math.sin(y/6.4);
      const shore=shoreDistance(x,y);
      const edge=roadDistance(x,y);
      const crossing=y>19.25&&y<20.75&&Math.abs(x-river)<2.65;
      const plaza=Math.hypot((x-31)/5.5,(y-20)/3.25);
      const travelEdge=travelDistance(x,y);
      let rgb;
      const pavingEdge=.58+(n%7)/105;
      const travelEntrance=x>=46 && x<=49 && y>=20 && y<=25;
      const travelPaving=travelEdge<=.94;
      const toolPaving=y>=42 && x>=15 && x<=54 && edge<pavingEdge && shore>0;
      if (crossing || plaza<.98+(n%5)/180 || ((x<42 || travelEntrance) && edge<pavingEdge && shore>0) || travelPaving || toolPaving) {
        rgb=pavingColor(px,py);
      } else if (shore<-.32) {
        const ripple=py%7===0 && (px+py*3)%29<10;
        rgb=ripple?[134,208,202]:shore<-.75?[76,169,181]:[96,189,190];
      } else if (shore<.28) {
        rgb=shore<0?[131,196,169]:n<30?[167,177,106]:[196,190,132];
      } else if (travelEdge>.94 && travelEdge<1.04 && edge>1) {
        rgb=n<24?[169,146,119]:[204,185,152];

      } else if (edge<.74+(n%7)/40 || plaza<1.08) {
        const onStoneShoulder=plaza<1.08 || x<42;
        rgb=onStoneShoulder
          ? (n<19?[190,169,126]:n<38?[208,190,146]:[218,190,145])
          : (n<24?[188,157,114]:[220,187,137]);
      } else {
        const sun=Math.sin(x*.38)*Math.cos(y*.52);
        rgb=sun>.35?[166,193,105]:[153,183,94];
        if(n<6) rgb=[131,164,78];
        if(n>94) rgb=[179,203,116];
      }
      const offset=(py*ground.width+px)*4;
      const shade=n%5-2;
      pixels.data.set([rgb[0]+shade,rgb[1]+shade,rgb[2]+shade,255],offset);
    }
  }
  brush.putImageData(pixels,0,0);
  ctx.drawImage(ground,0,0,centralWidth,town.height);
}
function scenery() {
  const trees = [[3,5],[7,11],[17,6],[24,6],[35,5],[56,6],[7,27],[21,34],[27,35],[42.1,23.3],[56.9,26.7],[54.9,34.5]];
  const gardens = [
    {flowers:[[5,8],[6.1,8.4]], shrubs:[[4.5,7.5],[6.7,7.1]]},
    {flowers:[[19,28],[20,28.4],[19.8,29.2]], shrubs:[[18.1,27.2]]},
    {flowers:[[25,32],[26,32.5]], shrubs:[[24.4,31.4]]},
  ];
  function plant(index,x,y,radius) {
    const offsets=[-radius,0,radius];
    const onGrass=offsets.every(dx=>offsets.every(dy=>
      shoreDistance(x+dx,y+dy)>.34 && roadDistance(x+dx,y+dy)>.94));
    if(onGrass) drawTile(index,x,y);
  }
  for(const [x,y] of [[24,24],[36,24],[24,28]]) plant(30,x,y,.55);
  for(const garden of gardens) {
    for(const [x,y] of garden.shrubs) plant(24,x,y,.55);
    for(const [x,y] of garden.flowers) {
      if (trees.every(([tx,ty])=>Math.hypot(x-tx,y-ty)>.9)) plant(26,x,y,.35);
    }
  }
  for(const [x,y] of [[21,21],[25,19],[35,21],[39,19],[47,21],[30.8,23.7]]) drawTile(28,x,y);
  for(const [x,y] of [[27,22],[35,22],[42,25]]) drawTile(27,x,y);
  for(const [x,y] of [[27,19],[46,18],[29.5,34.4]]) drawTile(29,x,y);
  for(const [x,y] of [[9,8],[7.9,12],[9.9,27],[14.6,35],[32.5,29],[36,33.5],[40.5,31]]) {
    if(Math.abs(shoreDistance(x,y))<.65 && roadDistance(x,y)>1) drawTile(25,x,y);
  }
  for(let i=0;i<28;i++) {
    const angle=i*2*Math.PI/28;
    const x=travel.x+Math.cos(angle)*(travel.rx+.45);
    const y=travel.y+Math.sin(angle)*(travel.ry+.55);
    if (trees.every(([tx,ty])=>Math.hypot(x-tx,y-ty)>1.05)) plant(i%5===0?24:26,x,y,.32);
  }
  for(const [x,y] of [[16,48.6],[24,49],[31,48.6],[39,49],[48,48.8],[56,49]]) plant(23,x,y,.54);
  for(const [x,y] of [[20,45.1],[28.35,44.7],[38.5,45.1],[48.5,45.1]]) plant(30,x,y,.5);
  for(const [x,y] of trees) plant(23,x,y,.54);
}
function drawRiverBridge(site) {
  const x=Math.round(site.x*16),y=Math.round((site.y-1)*16);
  const left=x-44,right=x+44;
  // The bridge deck shares the road's center line and stone pattern.
  ctx.fillStyle="#5e594b";
  ctx.fillRect(left+5,y-9,right-left-10,25);
  ctx.fillStyle=districtPaving;
  ctx.fillRect(left,y-10,right-left,20);
  for(const railY of [y-14,y+9]) {
    ctx.fillStyle="#807361";
    ctx.fillRect(left+5,railY+2,right-left-10,5);
    ctx.fillStyle="#c7b08e";
    ctx.fillRect(left+5,railY,right-left-10,3);
    ctx.fillStyle="#9f896d";
    for(let px=left+9;px<right-7;px+=10) ctx.fillRect(px,railY+2,1,4);
    for(const px of [left+4,right-9]) {
      ctx.fillStyle="#7e6c57";
      ctx.fillRect(px,railY-2,6,10);
      ctx.fillStyle="#d9c3a0";
      ctx.fillRect(px-1,railY-3,8,3);
    }
  }
}
function drawSite(site, rock=0) {
  if(site.riverBridge) {drawRiverBridge(site);return;}
  const [sx,sy,sw,sh]=spriteBounds[site.sprite];
  const factor=Math.min(site.w*tileSize/sw,site.h*tileSize/sh);
  const w=Math.round(sw*factor),h=Math.round(sh*factor);
  ctx.save();
  ctx.translate(site.x*16,site.y*16);
  ctx.rotate(rock);
  ctx.drawImage(objects,sx,sy,sw,sh,-Math.floor(w/2),-h,w,h);
  ctx.restore();
}
const motion=document.querySelector("#motion");
let paused=matchMedia("(prefers-reduced-motion: reduce)").matches;
let seconds=0;
let previousFrame;
let frameId;
const fixedMap=document.createElement("canvas");
fixedMap.width=centralWidth;
fixedMap.height=town.height;
const finishedButton=document.querySelector("#celebrate");
const destination=document.querySelector("#destination");
const sceneryLayers = [];
const publishedProjectPaths = [];
function sceneryLayer(y, draw) {
  return {y,draw};
}
const projectSite=sites.find(site=>site.completion);
const traveler=isTownDemo ? members.find(member=>member.travel) : null;
const publicRides=isTownDemo ? [] : sites.filter(site=>[4,5,6].includes(site.sprite));
let completed=false;
let celebrationStart=0;
const ripples=[];
for(let y=2;y<36;y+=1.6) {
  for(let x=6;x<44;x+=1.23) {
    if(Math.abs(y-20)>1.2 && shoreDistance(x,y)<-.73) ripples.push([x*16,y*16]);
  }
}
function drawRipples() {
  for(const [x,y] of ripples) {
    const wave=(Math.sin(seconds*2.1+x*.12+y*.1)+1)/2;
    ctx.fillStyle=`rgba(180,237,221,${.08+wave*.26})`;
    ctx.fillRect(Math.round(x+wave*3),Math.round(y),Math.round(4+wave*6),1);
  }
}
const signGlyphs = {
  A:[2,5,7,5,5], C:[3,4,4,4,3], D:[6,5,5,5,6], E:[7,4,6,4,7],
  F:[7,4,6,4,4], G:[3,4,5,5,3], I:[7,2,2,2,7], L:[4,4,4,4,7],
  M:[5,7,7,5,5], N:[5,7,7,7,5], O:[2,5,5,5,2], S:[3,4,2,1,6],
  K:[5,5,6,5,5], Q:[2,5,5,7,3], R:[6,5,6,5,5], U:[5,5,5,5,7],
  T:[7,2,2,2,2], X:[5,5,2,5,5], Y:[5,5,2,2,2], ".":[0,0,0,0,2],
};
function toolSign(site) {
  const [height,wood,edge]=site.sign;
  const name=site.name.toUpperCase();
  const pixel=[...name].every(c=>c===" " || signGlyphs[c]);
  const limit=pixel?16:8;
  let split=name.lastIndexOf(" ",limit);
  if(split<limit/2)split=limit;
  const lines=name.length<=limit?[name]:[name.slice(0,split),name.slice(split).trim().slice(0,limit)];
  const width=Math.max(...lines.map(line=>line.length*(pixel?4:8)))+7;
  const boardHeight=lines.length===1?11:17;
  const x=Math.round(site.x*tileSize-width/2);
  const y=site.y*tileSize-height-(boardHeight-11);
  ctx.fillStyle="#35291f77";
  ctx.fillRect(x+1,y+2,width,boardHeight-1);
  ctx.fillStyle=wood;
  ctx.fillRect(x,y,width,boardHeight);
  ctx.fillStyle=edge;
  ctx.fillRect(x,y,width,1);
  ctx.fillRect(x,y+boardHeight-1,width,1);
  ctx.fillRect(x+1,y+4,1,1);
  ctx.fillRect(x+width-2,y+4,1,1);
  ctx.fillStyle="#fff0c9";
  lines.forEach((line,lineIndex)=>{
    if(!pixel) {
      ctx.save();
      ctx.font="8px sans-serif";
      ctx.textAlign="center";
      ctx.fillText(line,Math.round(site.x*tileSize),y+9+lineIndex*7,width-6);
      ctx.restore();
      return;
    }
    const left=Math.round(site.x*tileSize-line.length*2);
    [...line].forEach((char,i)=>{
      signGlyphs[char]?.forEach((mask,row)=>{
        for(let col=0;col<3;col++) if(mask & (4>>col)) {
          ctx.fillRect(left+i*4+col,y+3+lineIndex*6+row,1,1);
        }
      });
    });
  });
}
function installToolBuildings(tools) {
  const links=document.querySelector("#tool-links");
  for(const site of toolSites) {
    const building=projectBuildings[site.building];
    const [sx,sy,sw,sh]=building.frames[1];
    const scale=Math.min(98/sw,96/sh);
    const width=Math.round(sw*scale),height=Math.round(sh*scale);
    const x=Math.round(site.x*tileSize-(building.door-sx)*scale);
    const y=site.y*tileSize-height;
    const tool=tools.find(item=>item.number===site.number);
    sceneryLayers.push(sceneryLayer(site.y,()=>{
      ctx.drawImage(projectAtlas,sx,sy,sw,sh,x,y,width,height);
      if(tool && Date.parse(tool.expiresAt)>Date.now()) toolSign(tool);
    }));
    if(!tool) continue;
    const link=document.createElement("a");
    link.className="tool-link";
    link.href=tool.url;
    link.rel="noopener noreferrer";
    link.addEventListener("click",event=>{
      if(Date.parse(tool.expiresAt)<=Date.now()) event.preventDefault();
    });
    link.title=tool.name;
    link.style.left=`${x+centralOffset}px`;
    link.style.top=`${y}px`;
    link.style.width=`${width}px`;
    link.style.height=`${height}px`;
    const sign=document.createElement("span");
    sign.textContent=tool.name;
    link.append(sign);
    links.append(link);
    function expire() {
      const remaining=Date.parse(tool.expiresAt)-Date.now();
      if(remaining<=0){link.remove();return;}
      setTimeout(expire,Math.min(remaining,2147483647));
    }
    expire();
  }
}

function installPublishedProjects(projects) {
  const links = document.querySelector("#project-links");
  for (const project of projects) {
    const plot = townPlots.find(plot => plot.id === project.plotId);
    const approach = projectApproaches[project.plotId];
    if (!plot || !approach) continue;
    const [doorX, doorY] = approach.at(-1);
    const action = project.stage === "construction" ? "hammer" : "paper";
    publishedProjectRoutes.set(project.id, {label: project.name, approach: [[33,20], ...approach], stops: [[doorX, doorY, action, 5]]});
    publishedProjectPaths.push([[33,20], ...approach]);

    const building = projectBuildings[project.building];
    const [sx, sy, sw, sh] = building.frames[project.stage === "finished" ? 1 : 0];
    const scale = Math.min(98 / sw, 96 / sh);
    const width = Math.round(sw * scale), height = Math.round(sh * scale);
    const x = Math.round(plot.x * tileSize - (building.door - sx) * scale);
    const y = Math.round(plot.y * tileSize - height);
    sceneryLayers.push(sceneryLayer(plot.y, () => {
      ctx.drawImage(projectAtlas, sx, sy, sw, sh, x, y, width, height);
      drawMemberName(project.name, plot.x * tileSize, plot.y * tileSize + 10);
    }));
    if (project.url) addTownLink(links, project.name, project.url, x, y, width, height);
  }
}
function drawCompletion() {
  const building=projectBuildings[1];
  const [sx,sy,sw,sh]=building.frames[1];
  const x=projectSite.x*16,y=projectSite.y*16;
  const scale=Math.min(projectSite.w*16/sw,projectSite.h*16/sh);
  ctx.drawImage(projectAtlas,sx,sy,sw,sh,Math.round(x-(building.door-sx)*scale),
    Math.round(y-sh*scale),Math.round(sw*scale),Math.round(sh*scale));
  const glow=.08+(Math.sin(seconds*1.6)+1)*.04;
  ctx.fillStyle=`rgba(255,211,116,${glow})`;
  ctx.fillRect(x-25,y-18,7,8);
  ctx.fillRect(x+21,y-18,7,8);
  const age=seconds-celebrationStart;
  if(age>=6) return;
  for(const offset of [-25,25]) {
    ctx.fillStyle="#765643";
    ctx.fillRect(x+offset,y-5,2,17);
    ctx.fillStyle=offset<0?"#ed9daa":"#f7da79";
    ctx.fillRect(x+offset+2,y-6,6,4);
  }
  ctx.fillStyle="#db7569";
  ctx.fillRect(x-24,y,49,3);
  const colors=["#f7da79","#ed9daa","#9fc9b1","#ffefcb"];
  for(let i=0;i<28;i++) {
    const t=(age+i*.17)%2.8;
    ctx.fillStyle=colors[i%colors.length];
    ctx.fillRect(Math.round(x+(i%9-4)*9+Math.sin(t*3+i)*5),
      Math.round(y-43+t*(9+i%4)),2+(i%2),2);
  }
}
function publishedRidePose(index) {
  const ride = publicRides[index];
  if (!ride) return null;
  const [, , sw, sh] = spriteBounds[ride.sprite];
  const height = Math.round(sh * Math.min(ride.w * tileSize / sw, ride.h * tileSize / sh));
  return {x: ride.x + .15, y: (Math.round(ride.y * 16) - height + 14) / 16,
    direction: "down", moving: false, action: null};
}
function drawRide(ride, passenger = traveler) {
  if (!passenger) {
    drawSite(ride);
    return;
  }
  const sway=Math.sin(seconds*4)*.13;
  const [sx,sy,sw,sh]=spriteBounds[ride.sprite];
  const size=Math.min(ride.w*tileSize/sw,ride.h*tileSize/sh);
  const w=Math.round(sw*size), h=Math.round(sh*size);
  const cut=Math.round(sh*.71);
  const top=Math.round(cut*size);
  const x=Math.round(ride.x*16),y=Math.round(ride.y*16);
  const left=x-Math.floor(w/2);
  const pivot=y-h+top;
  ctx.drawImage(objects,sx,sy+cut,sw,sh-cut,left,pivot,w,h-top);
  ctx.save();
  ctx.translate(x,pivot);
  ctx.rotate(sway);
  ctx.translate(-x,-pivot);
  ctx.drawImage(objects,sx,sy,sw,cut,left,y-h,w,top+1);
  const seatY=y-h+14;
  drawMember(passenger,{x:ride.x+.15,y:seatY/16,direction:"down"},seconds);
  ctx.restore();
  drawTravelStatus(passenger,x,seatY-7,seconds);
  if (!isTownDemo) drawMemberName(passenger.name, x, y+11);

}

const expandButton=document.querySelector("#expand");
const expansionNote=document.querySelector("#expansion-note");
let expansion=0;
let expansionAt=0;
const planSelector=document.querySelector("#town-plan");
let planView="current";

const pavingPatch=document.createElement("canvas");
pavingPatch.width=240;
pavingPatch.height=60;
const pavingBrush=pavingPatch.getContext("2d");
const pavingPixels=pavingBrush.createImageData(240,60);
for(let y=0;y<60;y++) for(let x=0;x<240;x++) {
  pavingPixels.data.set([...pavingColor(Math.floor(x/2),Math.floor(y/2)),255],(y*240+x)*4);
}
pavingBrush.putImageData(pavingPixels,0,0);
const districtPaving=ctx.createPattern(pavingPatch,"repeat");

const meadowPatch=document.createElement("canvas");
meadowPatch.width=96;
meadowPatch.height=96;
const meadowBrush=meadowPatch.getContext("2d");
meadowBrush.fillStyle="#a0bd68";
meadowBrush.fillRect(0,0,96,96);
for(let y=0;y<96;y+=2) for(let x=0;x<96;x+=2) {
  const n=variation(x,y);
  if(n>17) continue;
  meadowBrush.fillStyle=n<8?"#91b25b":"#aec777";
  meadowBrush.fillRect(x,y,n<8?2:4,2);
}
const districtMeadow=ctx.createPattern(meadowPatch,"repeat");

const plannedRoadCache=new Map();
function districtRoads(side) {
  const plots=expansionPlots[side];
  const spine=side==="left"?-7.5:67.5;
  const paths=[[[side==="left"?3:56,20],[spine,20]],[[spine,9],[spine,41]]];
  for(let i=0;i<plots.length;i+=2) {
    const left=plots[i],right=plots[i+1],y=left.y;
    paths.push([[left.x,y],[left.x,y+1],[right.x,y+1],[right.x,y]]);
  }
  return paths;
}
function pathSections(paths) {
  return paths.flatMap(points=>points.slice(1).map((end,i)=>[points[i],end]));
}
function activeRoads(right,left) {
  if(planView==="finished") return {stone:[...roads,...orchardExtensionPaths,...planRoads,...districtRoads("right"),...districtRoads("left")],dirt:[]};
  return {
    stone:[...orchardExtensionPaths,...publishedProjectPaths,...(completed && planView==="current"?[completionRoad]:[])],
    dirt:[...(right?districtRoads("right"):[]),...(left?districtRoads("left"):[]),
      ...(planView==="plots"?planRoads:[])],
  };
}
let clearedRoads=[];
function hidesProp(prop) {
  const width=prop.index===23?1.65:prop.index===30?.85:.45;
  return clearedRoads.some(section=>distance(prop.x,prop.y,section)<.86+width);
}
function drawPlannedRoads(right,left) {
  const key=`${right}/${left}/${planView}/${completed}`;
  const {stone,dirt}=activeRoads(right,left);
  clearedRoads=pathSections([...stone,...dirt]);
  if(!clearedRoads.length) return;
  if(!plannedRoadCache.has(key)) {
    const layer=document.createElement("canvas");
    layer.width=town.width/2;
    layer.height=town.height/2;
    const brush=layer.getContext("2d");
    const image=brush.createImageData(layer.width,layer.height);
    const sections=[...pathSections(stone).map(section=>({section,paved:true})),
      ...pathSections(dirt).map(section=>({section,paved:false}))];
    for(let py=0;py<layer.height;py++) for(let px=0;px<layer.width;px++) {
      const tx=px-centralOffset/2,x=tx/8,y=py/8;
      const n=variation(tx,py);
      if(x>=0 && x<60 && shoreDistance(x,y)<=.28) continue;
      let stoneEdge=Infinity,dirtEdge=Infinity;
      for(const {section:[start,end],paved} of sections) {
        if(x<Math.min(start[0],end[0])-.86 || x>Math.max(start[0],end[0])+.86 ||
           y<Math.min(start[1],end[1])-.86 || y>Math.max(start[1],end[1])+.86) continue;
        const edge=distance(x,y,[start,end]);
        if(paved) stoneEdge=Math.min(stoneEdge,edge);
        else dirtEdge=Math.min(dirtEdge,edge);
      }
      const paving=stoneEdge<.58+(n%7)/105;
      if(!paving && Math.min(stoneEdge,dirtEdge)>=.74+(n%7)/40) continue;
      if(!paving && x>=0 && x<60 && roadDistance(x,y)<.65) continue;
      const color=paving?pavingColor(tx+240,py):
        stoneEdge<=dirtEdge?(n<19?[190,169,126]:n<38?[208,190,146]:[218,190,145]):
        n<24?[188,157,114]:[220,187,137];
      image.data.set([...color,255],(py*layer.width+px)*4);
    }
    brush.putImageData(image,0,0);
    plannedRoadCache.set(key,layer);
  }
  ctx.drawImage(plannedRoadCache.get(key),-centralOffset,0,town.width,town.height);
}

function drawPlot(plot,mode) {
  const x=plot.x*16,y=plot.y*16;
  if(mode==="finished") {
    ctx.fillStyle="#899e54";
    ctx.beginPath();
    ctx.ellipse(x,y-8,44,13,0,0,Math.PI*2);
    ctx.fill();
    ctx.fillStyle=districtPaving;
    ctx.fillRect(x-6,y-4,12,15);
    for(const [index,px,py] of [[26,plot.x-2.75,plot.y+.45],[24,plot.x+2.75,plot.y+.45]]) {
      if((px<0 || px>=60 || shoreDistance(px,py)>.75) && !hidesProp({index,x:px,y:py})) drawProp({index,x:px,y:py});
    }
    const building=projectBuildings[plot.building];
    const [sx,sy,w,h]=building.frames[1];
    const scale=Math.min(projectSite.w*tileSize/w,projectSite.h*tileSize/h);
    ctx.drawImage(projectAtlas,sx,sy,w,h,Math.round(x-(building.door-sx)*scale),
      Math.round(y-h*scale),Math.round(w*scale),Math.round(h*scale));
    return;
  } else if(mode==="plots") {
    ctx.fillStyle="rgba(231,204,142,.46)";
    ctx.fillRect(x-29,y-53,58,54);
    ctx.strokeStyle="#805e43";
    ctx.setLineDash([3,3]);
    ctx.strokeRect(x-29,y-53,58,54);
    ctx.setLineDash([]);
  } else {
    drawProp({index:26,x:plot.x-1.1,y:plot.y-.6});
    drawProp({index:30,x:plot.x+.7,y:plot.y-.4});
    return;
  }
  ctx.fillStyle="#684e37";
  ctx.fillRect(x-14,y+2,28,13);
  ctx.fillStyle="#fff0cc";
  ctx.font="bold 10px monospace";
  ctx.textAlign="center";
  ctx.fillText(plot.id,x,y+12);
  ctx.textAlign="start";
}

function drawWoods(side,open) {
  const start=side==="left"?-15:60;
  ctx.fillStyle=districtMeadow;
  ctx.fillRect(start*16,0,240,town.height);
  const rows=Math.floor((town.height/16-2)/3.1)+1;
  for(let row=0;row<rows;row++) {
    for(let col=0;col<6;col++) {
      const x=start+1.25+col*2.4+((row+col)%3)*.31;
      const y=2+row*3.1+(row>=16?((col*3+row)%5-2)*.22:0);
      const nearOrchard=side==="right" && y>=49 && x<71.5;
      if(nearOrchard || hidesProp({index:23,x,y})) continue;
      if(open) {
        const nearPlot=expansionPlots[side].some(plot=>
          Math.abs(x-plot.x)<3.25 && y>plot.y-5.8 && y<plot.y+2.25);
        const spine=side==="left"?-7.5:67.5;
        if(nearPlot || (Math.abs(x-spine)<1.6 && y>=7 && y<=42) || Math.abs(y-20)<1.9) continue;
      }
      drawProp({index:23,x,y});
    }
  }
}

function drawDistrict(side) {
  for(const plot of expansionPlots[side]) drawPlot(plot,planView);
  if(planView!=="current") return;
  const first=expansionPlots[side][0];
  drawSite({sprite:8,x:first.x,y:first.y,w:3.4,h:3.2});
  const age=seconds-expansionAt;
  if(age>=4 || (side==="right"?expansion!==1:expansion!==2)) return;
  const center=side==="left"?-7:68;
  for(let i=0;i<20;i++) {
    const p=(age+i*.13)%2.8;
    ctx.fillStyle=["#f3d77a","#d3a069","#e7edb5"][i%3];
    ctx.fillRect(center*16+(i%7-3)*17+Math.sin(p*2+i)*7,265+p*21,3,2);
  }
}
const memberFootsteps = TownFootsteps.create();
function render() {
  if (window.TownAtlas?.drawRegion(seconds)) return;
  ctx.clearRect(0,0,town.width,town.height);
  ctx.save();
  ctx.translate(centralOffset,0);
  ctx.drawImage(fixedMap,0,0);
  const right=planView!=="current" || expansion>=1;
  const left=planView!=="current" || expansion>=2;
  {const {stone,dirt}=activeRoads(right,left);clearedRoads=pathSections([...stone,...dirt]);}
  drawWoods("right",right);
  drawWoods("left",left);
  drawPlannedRoads(right,left);
  if(right) drawDistrict("right");
  if(left) drawDistrict("left");
  if(planView==="plots") for(const plot of townPlots) drawPlot(plot,planView);
  drawRipples();
  drawFarmSoil();
  const previewElapsed=coffeePreviewStart===null?null:(seconds-coffeePreviewStart)*2;
  const elapsed=isTownDemo && previewElapsed===null?coffeeWindow(new Date(),labTeacher):previewElapsed;
  const visitors=isTownDemo ? [...members.filter(member=>!member.travel),...orchardWriters,labTeacher] : [];
  const positions=visitors.filter(member=>!member.travel).map((member,index)=>({
    member,pose:coffeePose(member,routePosition(member.route,seconds),index,elapsed),
  }));
  if(completed && seconds-celebrationStart<6) {
    positions[0].pose={x:projectSite.x-.75,y:projectSite.y+1.35,direction:"down"};
    positions[2].pose={x:projectSite.x+.75,y:projectSite.y+1.35,direction:"down"};
  }
  const layers=sceneryLayers.concat(positions.map(({member,pose})=>
    sceneryLayer(pose.y,()=>drawMember(member,pose,seconds))));
  const seats=[];
  const publishedPositions=publishedMemberPoses(seconds, publicRides.length);
  TownFootsteps.draw(ctx, memberFootsteps.update([...positions, ...publishedPositions], seconds), seconds);
  for (const {member, pose, rideIndex} of publishedPositions) {
    if (pose) layers.push(sceneryLayer(pose.y, () => drawPublishedMember(member, pose, seconds)));
    else seats[rideIndex]=member;
  }
  for (const [index, ride] of publicRides.entries()) {
    layers.push(sceneryLayer(ride.y, () => drawRide(ride, seats[index])));
  }
  layers.push(...editorLayers());
  if(planView==="finished") for(const plot of townPlots) layers.push(sceneryLayer(plot.y,()=>drawPlot(plot,"finished")));
  layers.sort((a,b)=>a.y-b.y);
  for(const layer of layers) layer.draw();
  ctx.restore();
}
function animate(now) {
  if(previousFrame!==undefined && !window.TownAtlas?.frozen()) seconds+=Math.min((now-previousFrame)/1000,.05);
  previousFrame=now;
  render();
  frameId=requestAnimationFrame(animate);
}
function setMotion() {
  window.TownAtlas?.syncMotion?.();
  motion.textContent=paused?"播放动画":"暂停动画";
  motion.setAttribute("aria-pressed",String(paused));
  cancelAnimationFrame(frameId);
  previousFrame=undefined;
  if(!paused) frameId=requestAnimationFrame(animate);
}
Promise.all([loadTownCatalog(),terrain.decode(),objects.decode(),statusIcons.decode(),memberSprites.decode(),extraLandmarks.decode(),projectAtlas.decode(),orchardArt.decode(),seedlingIcon.decode(),coffeeArt.decode(),farmArt.decode()]).then(([{projects, outputs, resources}])=>{
  ctx.imageSmoothingEnabled=false;
  paintGround();
  fixedMap.getContext("2d").drawImage(town,0,0,centralWidth,town.height,0,0,centralWidth,town.height);
  scenery();
  for(const [index,original] of props.entries()) editorAttach("prop-"+index,original,prop=>{
    if(planView!=="current" && townPlots.some(plot=>Math.abs(prop.x-plot.x)<3.2 && prop.y>plot.y-6 && prop.y<plot.y+.45)) return;
    const nearCoffee=Math.abs(prop.x-coffeeShop.x-.5)<3.3 &&
      prop.y>coffeeShop.y-5.2 && prop.y<coffeeShop.y+1.15;
    if(nearCoffee || farmClearsProp(prop) || ([23,24,25,26,30].includes(prop.index) && hidesProp(prop))) return;
    drawProp(prop);
  },original.index===23?3.5:2,original.index===23?3.5:1.8);
  for(const [index,original] of sites.entries()) {
    if (!isTownDemo && (original.completion || original.sprite===8 || publicRides.includes(original))) continue;
    const draw=site=>{
    if(planView!=="current" && (site.completion || site.sprite===8)) return;
    if(site.travel) drawRide(site);
    else if(site.completion && completed) drawCompletion();
    else drawSite(site);
    };
    if(original.travel || original.completion) sceneryLayers.push(sceneryLayer(original.y,()=>draw(original)));
    else editorAttach("site-"+index,original,draw,original.w,original.h);
  }
  const tools=publishedTools(toolSites, resources);
  resources=resources.filter(r=>!Number.isInteger(r.number));
  installToolBuildings(tools);
  installPublishedProjects(projects);
  installOrchard(outputs);
  installPublishedResources(resources);
  installCoffee();
  if (isTownDemo) {
    installFarm();
    installMapEditor();
  }
  render();
  loadPublishedMembers(publicPage ? publicCharacter : null).then(() => {
    render();
    window.TownAtlas?.start({projects, outputs, resources}, publishedMembers, tools);
  });
  planSelector?.addEventListener("change",()=>{
    planView=planSelector.value;
    expandButton.disabled=planView!=="current" || expansion===2;
    town.closest("main").dispatchEvent(new CustomEvent("town-plan-view",{detail:planView}));
    render();
  });
  let noticeTimer;
  expandButton?.addEventListener("click",()=>{
    if(expansion>=2 || planView!=="current") return;
    expansion++;
    expansionAt=seconds;
    expandButton.textContent=expansion===1?"演示左侧扩建":"扩建完成";
    expandButton.disabled=expansion===2;
    expansionNote.hidden=false;
    expansionNote.textContent=expansion===1?"恭喜扩建 · 右侧新区已开放":"恭喜扩建 · 左侧新区已开放";
    clearTimeout(noticeTimer);
    noticeTimer=setTimeout(()=>{expansionNote.hidden=true;},4000);
    town.closest("main").dispatchEvent(new CustomEvent("town-expansion",{detail:expansion}));
    render();
  });
  motion.addEventListener("click",()=>{paused=!paused;setMotion();});
  finishedButton?.addEventListener("click",()=>{
    completed=!completed;
    celebrationStart=seconds;
    finishedButton.textContent=completed?"恢复施工":"预览竣工";
    finishedButton.setAttribute("aria-pressed",String(completed));
    render();
  });
  destination?.addEventListener("change",()=>{traveler.icons[0]=Number(destination.value);render();});
  setMotion();
}).catch(()=>{
  ctx.fillStyle="#fff";
  ctx.font="18px system-ui";
  ctx.fillText("小镇素材加载失败，请检查地图文件夹是否完整。",24,40);
});
