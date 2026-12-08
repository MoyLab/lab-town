const orchardArt=new Image();
orchardArt.src="batch-04/orchard-trees.png";
const orchardFrames={"paper":[50,63,1043,704],"patent":[1195,31,655,746]};
const orchardShiftY=-3;
const orchardRows = [54,59,64,69];
const orchardTrees = ["paper","patent","paper"].flatMap((kind,group)=>
  orchardRows.flatMap((y,row)=>[0,1,2].map((column)=>({
    kind,x:[19,39,56][group]+column*5,y:y+orchardShiftY,id:`${kind}-${(group===2?12:0)+row*3+column+1}`,
  }))));
const orchardPaths = [
  [[34.5,46],[34.5,70+orchardShiftY]],
  ...[
  [[16,55],[52,55]],
  [[16,60],[52,60]],
  [[16,65],[52,65]],
  [[16,70],[52,70]],
  [[16,55],[16,70]],
  [[52,55],[52,70]],
  ].map(path=>path.map(([x,y])=>[x,y+orchardShiftY])),
];
const orchardExtensionPaths = [
  ...orchardRows.map(y=>[[52,y+1+orchardShiftY],[69,y+1+orchardShiftY]]),
  [[69,55+orchardShiftY],[69,70+orchardShiftY]],
];
const orchardResults = new Map();
const orchardWriters = [
  {sprite:1,icons:[],writing:true,orchard:true,route:[
    [19,55,"water",3],[24,55],[29,55,"water",3],[34.5,55],[34.5,60],[29,60,"water",3],[19,60],[16,60],[16,65],[19,65,"water",3],[16,65],[16,70],[24,70,"water",3],[16,70],[16,55],[61,55,"water",3],[69,55],[69,60],[66,60,"water",3],[69,60],[69,70],[61,70,"water",3],[69,70],[69,55],[16,55],
  ]},
  {sprite:2,icons:[],writing:true,orchard:true,route:[
    [39,60,"water",3],[44,60],[49,60,"water",3],[52,60],[52,70],[44,70,"water",3],[52,70],[52,65],[44,65,"water",3],[52,65],[52,55],[49,55],[44,55,"water",3],[39,55],[34.5,55],[34.5,60],
  ]},
].map(writer=>({...writer,route:writer.route.map(([x,y,...action])=>[x,y+orchardShiftY,...action])}));
function drawOrchardTree(tree) {
  const {x,y,kind,id}=tree;
  const [sx,sy,sw,sh]=orchardFrames[kind];
  const height=kind==="paper"?49:57;
  const width=Math.round(sw*height/sh);
  const baseX=Math.round(x*16-width/2),baseY=y*16;
  const canopySource=Math.round(sh*.79),canopyHeight=Math.round(height*.79);
  const pivot=baseY-height+canopyHeight;
  const breeze=Math.sin(seconds*1.9+x*.6+y*.22);
  ctx.drawImage(orchardArt,sx,sy+canopySource,sw,sh-canopySource,
    baseX,pivot,width,height-canopyHeight);
  ctx.save();
  ctx.translate(baseX,pivot);
  ctx.transform(1,0,-breeze*2.1/canopyHeight,1,0,0);
  ctx.drawImage(orchardArt,sx,sy,sw,canopySource,0,-canopyHeight,width,canopyHeight);
  ctx.restore();
  const result=orchardResults.get(id);
  const age=result?seconds-result.time:0;
  if(!result) return;
  const cx=x*16,cy=y*16-(kind==="paper"?33:39);
  const clusters=kind==="paper"
    ? [[-20,2],[0,-9],[19,0],[-10,9],[14,8],[-24,8]]
    : [[-12,-4],[0,-12],[12,-4],[-9,5],[7,7],[15,4]];
  for(const [i,[dx,dy]] of clusters.entries()) {
    if(!paused && age<.18*i) continue;
    const px=Math.round(cx+dx+breeze),py=Math.round(cy+dy);
    ctx.fillStyle=kind==="paper"?"#9b4039":"#ae602a";
    ctx.fillRect(px-2,py,6,5);
    ctx.fillStyle=kind==="paper"?"#e56856":"#ffab3e";
    ctx.fillRect(px-1,py-1,5,4);
    ctx.fillStyle="#f9d68f";
    ctx.fillRect(px,py,1,1);
    ctx.fillStyle="#596b39";
    ctx.fillRect(px+1,py-2,2,1);
  }
}
function installOrchard() {
  const nav=document.querySelector("#orchard-links");
  for(const tree of orchardTrees) sceneryLayers.push(sceneryLayer(tree.y,()=>drawOrchardTree(tree)));
  for(const kind of ["paper","patent"]) {
    const capacity=orchardTrees.filter(tree=>tree.kind===kind).length;
    const button=document.querySelector("#harvest-"+kind);
    button.addEventListener("click",()=>{
      const tree=orchardTrees.find(candidate=>candidate.kind===kind && !orchardResults.has(candidate.id));
      if(!tree) return;
      const count=orchardTrees.filter(candidate=>candidate.kind===kind && orchardResults.has(candidate.id)).length+1;
      const label=kind==="paper"?"论文":"专利";
      orchardResults.set(tree.id,{time:seconds});
      const link=document.createElement("a");
      link.className="tool-link orchard-link";
      link.href=`orchard-result.html#${tree.id}`;
      link.title=`${label}示例成果 ${count}`;
      link.setAttribute("aria-label",link.title);
      link.style.left=`${tree.x*16+centralOffset-(kind==="paper"?35:27)}px`;
      link.style.top=`${tree.y*16-(kind==="paper"?49:57)}px`;
      link.style.width=kind==="paper"?"70px":"54px";
      link.style.height=kind==="paper"?"49px":"57px";
      nav.append(link);
      button.disabled=count>=capacity;
      document.querySelector("#orchard-status").textContent=`${label}果树已挂果 ${count}/${capacity}，点击树冠查看。`;
      render();
    });
  }
}
