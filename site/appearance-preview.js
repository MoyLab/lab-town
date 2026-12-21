(async()=>{
  const catRole='member-334454412',rheinRole='member-53003663';
  const frame=document.querySelector('#town');
  const catSelect=document.querySelector('#cat-mode'),rheinSelect=document.querySelector('#rhein-mode');
  const catOptions=memberBasePoses.concat(memberAppearanceActions);
  for(const [select,options] of [[catSelect,catOptions],[rheinSelect,memberBasePoses]]){
    for(const item of options){const option=document.createElement('option');option.value=item.id;option.textContent=item.label;select.append(option);}
  }
  rheinSelect.value='front';
  const selections=new Map([[catRole,catSelect],[rheinRole,rheinSelect]]);
  function status(){document.querySelector('#preview-status').textContent=
    `娘口三三：${catSelect.selectedOptions[0].textContent} · Rhein：${rheinSelect.selectedOptions[0].textContent}`;}
  function send(role){frame.contentWindow.postMessage({type:'member-pose',role,mode:selections.get(role).value},location.origin);status();}
  function focus(){frame.contentWindow.postMessage({type:'member-focus'},location.origin);}
  for(const [role,select] of selections)select.addEventListener('change',()=>send(role));
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin || event.source!==frame.contentWindow)return;
    if(event.data?.type==='member-poses-ready'){for(const role of selections.keys())send(role);focus();}
    if(event.data?.type==='member-pose-changed'){
      const select=selections.get(event.data.role);
      if(select && [...select.options].some(option=>option.value===event.data.mode)){select.value=event.data.mode;status();}
    }
  });
  document.querySelector('#locate').addEventListener('click',focus);
  let playing=true,elapsed=0,previous;
  document.querySelector('#pause').onclick=event=>{playing=!playing;event.target.textContent=playing?'暂停上方动画':'播放上方动画';event.target.setAttribute('aria-pressed',String(!playing));};
  const load=async name=>{const image=new Image();image.src=`assets/characters/custom/${name}.png`;await image.decode();return image;};
  const [cat,rhein,animations]=await Promise.all([load(catRole),load(rheinRole),loadMemberAnimationImages({role:catRole,animationSet:'calico'})]);
  function portrait(canvas,image,mode,special){
    const context=canvas.getContext('2d');context.clearRect(0,0,96,96);context.imageSmoothingEnabled=false;
    const action=memberAppearanceActions.find(item=>item.id===mode);
    if(action && special?.[action.sheet])return paintMemberAnimation(context,special[action.sheet],action,elapsed,0,0,96);
    const row=mode==='normal'?Math.floor(elapsed/2400)%4:({front:0,left:1,right:2,back:3,sit:4})[mode]??0;
    const column=mode==='normal'?1+Math.floor(elapsed/160)%2:0;
    context.drawImage(image,column*64,row*64,64,64,0,0,96,96);
  }
  function tick(now){if(previous!==undefined && playing)elapsed+=Math.min(now-previous,100);previous=now;
    portrait(document.querySelector('#cat-portrait'),cat,catSelect.value,animations);
    portrait(document.querySelector('#rhein-portrait'),rhein,rheinSelect.value);
    requestAnimationFrame(tick);}
  status();requestAnimationFrame(tick);
})().catch(error=>{console.error(error);document.querySelector('#preview-status').textContent='角色预览加载失败，请检查本地服务。';});
