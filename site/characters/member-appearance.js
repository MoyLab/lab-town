// Appearance previews are local to this browser; they never publish member activity.
const memberAppearanceActions = [
  {id:'sip', label:'捧杯喝奶茶', sheet:'tea', row:0, durations:[650,400,450,650]},
  {id:'cheers', label:'奶茶干杯', sheet:'tea', row:1, durations:[500,250,650,300]},
  {id:'cuddle', label:'抱杯躺平', sheet:'tea', row:2, durations:[700,600,900,600]},
  {id:'carry', label:'背奶茶出发', sheet:'tea', row:3, durations:[170,170,170,170]},
  {id:'sleep', label:'趴着睡觉', sheet:'sleep', durations:[900,700,900,700]},
];
const memberBasePoses = [
  {id:'normal',label:'正常活动'}, {id:'front',label:'正面站立'},
  {id:'left',label:'朝左站立'}, {id:'right',label:'朝右站立'},
  {id:'back',label:'背面站立'}, {id:'sit',label:'坐姿'},
];
const memberPosePreviews = new Map();
const memberPosePickers = new Map();

function memberScale(member) {
  const value=member.characterScale;
  return typeof value==='number' && Number.isFinite(value) && value>=.25 && value<=2 ? value : 1;
}

function memberAnimationFrame(action,timeMs) {
  const duration=action.durations.reduce((sum,value)=>sum+value,0);
  let elapsed=((timeMs%duration)+duration)%duration;
  for(let index=0;index<action.durations.length;index++){
    if(elapsed<action.durations[index])return index;
    elapsed-=action.durations[index];
  }
  return 0;
}

async function loadMemberAnimationImages(member) {
  if(member.animationSet!=='calico' || !/^[a-z0-9-]+$/.test(member.role))return {};
  const loaded=await Promise.all(['tea','sleep'].map(async sheet=>{
    const image=new Image(); image.src=`assets/characters/custom/${member.role}-${sheet}.png`;
    try {
      await image.decode();
      // The generated atlases use equal square cells, including fractional source coordinates.
      if(image.naturalWidth<4 || image.naturalWidth!==image.naturalHeight)return [sheet,null];
      return [sheet,image];
    }catch{return [sheet,null];}
  }));
  return Object.fromEntries(loaded.filter(([,image])=>image));
}

function paintMemberAnimation(context,image,action,timeMs,x,y,size=54,mirror=false) {
  const frame=memberAnimationFrame(action,timeMs);
  const grid=action.sheet==='sleep'?2:4;
  const row=action.sheet==='sleep'?Math.floor(frame/2):action.row;
  const column=action.sheet==='sleep'?frame%2:frame;
  const tile=image.naturalWidth/grid;
  context.save();context.imageSmoothingEnabled=false;
  context.translate(x+(mirror?size:0),y);context.scale(mirror?-1:1,1);
  context.drawImage(image,column*tile,row*tile,tile,tile,0,0,size,size);
  context.restore();
}

function drawMemberSpecialAnimation(member,pose,time,context=ctx) {
  if(member.animationSet!=='calico' || member.travel)return false;
  const action=memberAppearanceActions.find(item=>item.id===member.poseAnimation);
  const image=action && member.animationImages?.[action.sheet];
  if(!image)return false;
  const x=Math.round(pose.x*16),y=Math.round(pose.y*16);
  context.fillStyle='#6d71465c';context.beginPath();context.ellipse(x,y,15,3,0,0,Math.PI*2);context.fill();
  paintMemberAnimation(context,image,action,time*1000,x-27,y-(action.sheet==='sleep'?46:52),54,
    action.id==='carry' && pose.direction==='left');
  return true;
}

function memberAppearancePreview(member,time) {
  const preview=memberPosePreviews.get(member.role);
  if(!preview)return null;
  const {mode,x,y}=preview;
  const pose=mode==='carry'
    ? routePosition([[x,y,null,.5],[x+2,y,null,.5]],time)
    : {x,y,direction:({front:'down',back:'up',left:'left',right:'right'})[mode]||'down',moving:false};
  return {member:{...member,icons:[],writing:false,travel:mode==='sit',poseAnimation:mode},pose};
}

function setMemberAppearancePreview(role,mode,{redraw=true}={}) {
  const entry=memberPosePickers.get(role);
  if(!entry || !entry.options.some(option=>option.id===mode))return false;
  if(mode==='normal')memberPosePreviews.delete(role);
  else memberPosePreviews.set(role,{mode,x:entry.x,y:entry.y});
  entry.select.value=mode;
  if(redraw && typeof render==='function')render();
  if(parent!==window)parent.postMessage({type:'member-pose-changed',role,mode},location.origin);
  return true;
}

function installMemberAppearanceControls(members) {
  const controls=document.querySelector('.controls');
  if(!controls)return;
  for(const member of members){
    if((!member.poseControls && member.animationSet!=='calico') || memberPosePickers.has(member.role))continue;
    const options=memberBasePoses.concat(member.animationSet==='calico'
      ? memberAppearanceActions.filter(action=>member.animationImages?.[action.sheet]):[]);
    const label=document.createElement('label');label.style.cssText='font-size:13px;display:inline-flex;align-items:center;gap:4px';
    label.append(document.createTextNode(member.name));
    const select=document.createElement('select');select.setAttribute('aria-label',`${member.name}的形态预览`);
    select.title='仅在当前浏览器预览，不改变成员活动状态';
    for(const item of options){const option=document.createElement('option');option.value=item.id;option.textContent=item.label;select.append(option);}
    const index=memberPosePickers.size;
    memberPosePickers.set(member.role,{select,options,x:36+index*4,y:21.3});
    select.addEventListener('change',()=>setMemberAppearancePreview(member.role,select.value));
    label.append(select);controls.append(label);
  }
  if(memberPosePickers.size && !document.getElementById('member-appearance-focus')){
    const button=document.createElement('button');button.id='member-appearance-focus';button.textContent='定位预览角色';
    button.addEventListener('click',focusMemberAppearances);controls.append(button);
  }
  if(parent!==window)parent.postMessage({type:'member-poses-ready'},location.origin);
}

function focusMemberAppearances(){
  const entries=[...memberPosePickers.values()];if(!entries.length)return;
  const center=entries.reduce((sum,entry)=>sum+entry.x,0)/entries.length;
  scale=Math.max(fit,Math.min(map.clientWidth/540,map.clientHeight/340));
  x=map.clientWidth/2-(center*16+centralOffset)*scale;
  y=map.clientHeight*.55-21.3*16*scale;draw();
}

window.addEventListener('message',event=>{
  if(event.source!==parent || parent===window || event.origin!==location.origin)return;
  if(event.data?.type==='member-pose')setMemberAppearancePreview(event.data.role,event.data.mode);
  if(event.data?.type==='member-focus')focusMemberAppearances();
});
