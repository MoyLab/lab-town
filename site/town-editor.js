const editorKey="lab-town-layout-v2";
const editorObjects=new Map();
const editorHistory=[];
const editorPalette={
  "树":["prop",23],"灌木":["prop",24],"芦苇":["prop",25],"野花":["prop",26],
  "花圃":["prop",30],"长椅":["prop",27],"路灯":["prop",28],"路牌":["prop",29],
  "会馆":["site",0,8,8],"图书馆":["site",1,8,7],"银行":["site",2,8,7],
  "公告板":["site",3,2,2],"红飞机":["site",4,2,2],"黄飞机":["site",5,2,2],
  "蓝飞机":["site",6,2,2],"石桥":["site",7,5,3],"工地":["site",8,6,5],
};
let editorEdits=structuredClone(defaultTownLayout.edits);
let editorAdded=structuredClone(defaultTownLayout.added);
try {
  const stored=typeof townDemo !== "undefined" && JSON.parse(localStorage.getItem(editorKey)||"null");
  if(stored) {
    editorEdits=stored.edits||{};
    editorAdded=stored.added||[];
  }
} catch {}
let editorOpen=false,editorAction="select",editorSelected=null;

function editorAttach(id,source,drawObject,width,height) {
  editorObjects.set(id,{source,width,height});
  const current=()=>({...source,...editorEdits[id]});
  sceneryLayers.push({
    get y(){return current().y;},
    draw(){const object=current();if(!object.deleted) drawObject(object);},
  });
}
function editorPosition(id) {
  const record=editorObjects.get(id);
  if(record) return {...record.source,...editorEdits[id],width:record.width,height:record.height};
  const added=editorAdded.find(object=>object.id===id);
  if(added) return {...added,width:added.w||2,height:added.h||2};
}
function editorLayers() {
  const layers=editorAdded.map(object=>sceneryLayer(object.y,()=>{
    if(object.kind==="prop") drawProp(object);
    else drawSite(object);
  }));
  if(editorOpen && editorSelected) {
    const object=editorPosition(editorSelected);
    if(object && !object.deleted) layers.push(sceneryLayer(999,()=>{
      ctx.strokeStyle="#fff1b0";
      ctx.lineWidth=2;
      ctx.setLineDash([4,3]);
      ctx.strokeRect((object.x-object.width/2)*16,(object.y-object.height)*16,object.width*16,object.height*16);
      ctx.setLineDash([]);
    }));
  }
  return layers;
}
function editorSave() {
  try {
    localStorage.setItem(editorKey,JSON.stringify({edits:editorEdits,added:editorAdded}));
  } catch {
    document.querySelector("#editor-status").textContent="浏览器未允许本机保存，本次会话仍可编辑。";
  }
}
function editorRemember() {
  editorHistory.push(JSON.stringify({edits:editorEdits,added:editorAdded}));
  if(editorHistory.length>40) editorHistory.shift();
}
function editorStatus(message) {
  document.querySelector("#editor-status").textContent=message;
  document.querySelector("#editor-move").disabled=!editorSelected;
  document.querySelector("#editor-delete").disabled=!editorSelected;
  document.querySelector("#editor-undo").disabled=!editorHistory.length;
}
function editorPlace(event) {
  if(!editorOpen || editorAction==="pan" || !event.isPrimary || event.button!==0) return false;
  const bounds=world.getBoundingClientRect();
  const px=(event.clientX-bounds.left)/scale;
  const py=(event.clientY-bounds.top)/scale;
  if(px<0 || px>=town.width || py<0 || py>=town.height) return false;
  const x=Math.round((px-centralOffset)/8)/2,y=Math.round(py/8)/2;
  if(editorAction==="select") {
    const ids=[...editorObjects.keys(),...editorAdded.map(object=>object.id)];
    editorSelected=ids.map(id=>({id,...editorPosition(id)}))
      .filter(object=>!object.deleted && Math.abs(px-centralOffset-object.x*16)<=object.width*8
        && py<=object.y*16+4 && py>=(object.y-object.height)*16)
      .sort((a,b)=>b.y-a.y)[0]?.id||null;
    editorStatus(editorSelected?"已选中，可移动或删除。":"点一个建筑或摆件来选择。");
  } else {
    editorRemember();
    if(editorAction==="move") {
      const added=editorAdded.find(object=>object.id===editorSelected);
      if(added) Object.assign(added,{x,y});
      else editorEdits[editorSelected]={...editorEdits[editorSelected],x,y};
    } else {
      const [kind,sprite,w,h]=editorPalette[document.querySelector("#editor-asset").value];
      editorSelected="custom-"+crypto.randomUUID();
      editorAdded.push({id:editorSelected,kind,index:sprite,sprite,x,y,w,h});
    }
    editorAction="select";
    editorStatus("已放置。");
    editorSave();
  }
  render();
  return true;
}
function installMapEditor() {
  const toggle=document.querySelector("#editor-toggle");
  const panel=document.querySelector("#editor-panel");
  const palette=document.querySelector("#editor-asset");
  for(const name of Object.keys(editorPalette)) {
    const option=document.createElement("option");
    option.textContent=name;
    palette.append(option);
  }
  toggle.addEventListener("click",()=>{
    editorOpen=!editorOpen;
    panel.hidden=!editorOpen;
    toggle.setAttribute("aria-pressed",String(editorOpen));
    world.classList.toggle("editing",editorOpen);
    editorAction="select";
    editorStatus("点选地图物件，或选择素材后点「放置」。按住空格拖动地图。");
    render();
  });
  document.querySelector("#editor-pan").addEventListener("click",()=>{
    editorAction="pan"; editorStatus("拖动查看地图，点「选择物件」返回编辑。");
  });
  document.querySelector("#editor-select").addEventListener("click",()=>{
    editorAction="select"; editorStatus("点地图上的建筑或摆件。");
  });
  document.querySelector("#editor-add").addEventListener("click",()=>{
    editorAction="add"; editorStatus("点地图上的空地放置。");
  });
  document.querySelector("#editor-move").addEventListener("click",()=>{
    editorAction="move"; editorStatus("点目标位置移动。");
  });
  document.querySelector("#editor-delete").addEventListener("click",()=>{
    if(!editorSelected) return;
    editorRemember();
    if(editorObjects.has(editorSelected)) editorEdits[editorSelected]={deleted:true};
    else editorAdded=editorAdded.filter(object=>object.id!==editorSelected);
    editorSelected=null;
    editorAction="select";
    editorStatus("已删除，可撤销。");
    editorSave();
    render();
  });
  document.querySelector("#editor-undo").addEventListener("click",()=>{
    if(!editorHistory.length) return;
    const restored=JSON.parse(editorHistory.pop());
    editorEdits=restored.edits;
    editorAdded=restored.added;
    editorSelected=null;
    editorAction="select";
    editorStatus("已撤销。");
    editorSave();
    render();
  });
  document.querySelector("#editor-export").addEventListener("click",()=>{
    const url=URL.createObjectURL(new Blob([JSON.stringify({edits:editorEdits,added:editorAdded},null,2)],{type:"application/json"}));
    const link=document.createElement("a");
    link.href=url;
    link.download="town-layout.json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
}
