const seedlingIcon=new Image();
seedlingIcon.src="assets/decorations/seedling.png";
const memberSprites = new Image();
memberSprites.src = "assets/characters/members-v2.png";
const memberFrames = [[[102,25,134,272],[407,36,128,264],[719,29,130,271],[1026,29,132,271]],[[99,340,128,271],[411,351,119,263],[715,341,132,273],[1023,345,127,269]],[[106,653,124,272],[407,665,121,263],[721,657,130,271],[1029,659,126,269]],[[101,966,136,273],[410,975,126,265],[718,971,130,269],[1028,969,135,271]]];
const statusIcons = new Image();
statusIcons.src = "assets/characters/status-icons.png";
const extraLandmarks = new Image();
extraLandmarks.src = "assets/decorations/travel-landmarks.png";
const extraFrames = [[197, 21, 355, 648], [860, 23, 448, 646], [1511, 275, 592, 393]];
const iconFrames = [
  [96,93,246,296],[540,93,246,296],[979,111,250,255],[1391,125,319,245],
  [104,578,233,194],[515,538,296,262],[1000,464,190,370],[1397,485,308,342],
];

// Locations are feet positions in 16 px map units. Action points also specify the pause duration.
function routePosition(route, time) {
  const legs = route.map((point,i) => {
    const next=route[(i+1)%route.length];
    const dx=next[0]-point[0],dy=next[1]-point[1];
    return {point,dx,dy,travel:Math.hypot(dx,dy)/2.1};
  });
  const duration=legs.reduce((sum,leg)=>sum+(leg.point[3]||0)+leg.travel,0);
  let elapsed=time%duration;
  for(const {point,dx,dy,travel} of legs) {
    const hold=point[3]||0;
    if(elapsed<=hold+travel) {
      const moving=elapsed>hold;
      const progress=moving?(elapsed-hold)/travel:0;
      const direction=Math.abs(dx)>Math.abs(dy)?(dx<0?"left":"right"):(dy<0?"up":"down");
      return {x:point[0]+dx*progress,y:point[1]+dy*progress,direction,moving,action:moving?null:point[2]};
    }
    elapsed-=hold+travel;
  }
}

function statusIcon(index,x,y,size,context=ctx) {
  const extra=index>=iconFrames.length;
  const [sx,sy,sw,sh]=extra?extraFrames[index-iconFrames.length]:iconFrames[index];
  const scale=size/Math.max(sw,sh);
  const w=Math.round(sw*scale),h=Math.round(sh*scale);
  context.drawImage(extra?extraLandmarks:statusIcons,sx,sy,sw,sh,Math.round(x-w/2),Math.round(y-h/2),w,h);
}

function drawMember(member,pose,time,context=ctx) {
  const factor=typeof memberScale==='function'?memberScale(member):1;
  const x=Math.round(pose.x*16),y=Math.round(pose.y*16);
  context.save();context.translate(x,y);context.scale(factor,factor);context.translate(-x,-y);
  try {
    if(typeof drawMemberSpecialAnimation!=='function' || !drawMemberSpecialAnimation(member,pose,time,context))
      drawMemberBase(member,pose,time,context);
  } finally {context.restore();}
}

function drawMemberBase(member,pose,time,context=ctx) {
  const x=Math.round(pose.x*16),y=Math.round(pose.y*16);
  const row={down:0,left:1,right:2,up:3}[pose.direction];
  const [sx,sy,sw,sh]=memberFrames[row][member.sprite] || memberFrames[row][0];
  const height=38;
  const scale=height/sh;
  const width=Math.round(sw*scale);
  const step=pose.moving?Math.sin(time*20):0;
  const bob=pose.moving?Math.round((1-Math.abs(step))*1.5):0;
  const pixels=(color,left,top,w,h)=>{
    context.fillStyle=color;
    context.fillRect(x-8+left,y-height+top,w,h);
  };
  if (!member.travel) {
    context.fillStyle="#6d71465c";
    context.beginPath();
    context.ellipse(x,y,9,3,0,0,Math.PI*2);
    context.fill();
  }
  const left=-Math.round(width/2);
  if (member.characterImage) {
    const tile=64;
    const size=44;
    const column=member.travel || !pose.moving ? 0 : 1+Math.floor(time*8)%2;
    const frameRow=member.travel ? 4 : row;
    const anchor=Math.round(60*size/tile);
    context.drawImage(member.characterImage,column*tile,frameRow*tile,tile,tile,
      x-Math.round(size/2),y-anchor,size,size);
  } else if(member.travel) {
    const torso=Math.round(sh*.7);
    const drawn=Math.round(torso*scale);
    context.drawImage(memberSprites,sx,sy,sw,torso,x+left,y-drawn,width,drawn);
  } else if(pose.moving) {
    const upper=Math.round(sh*.76);
    const upperHeight=Math.round(upper*scale);
    const legHeight=height-upperHeight;
    const split=Math.floor(sw/2);
    const half=Math.floor(width/2);
    const sideways=row===1 || row===2;
    const stride=Math.round(step*(sideways?3:1));
    const lift=Math.round(step*3);
    const top=y-height-bob;
    for(const [sourceX,sourceWidth,destX,destWidth,sign] of [
      [sx,split,left,half,1],[sx+split,sw-split,left+half,width-half,-1],
    ]) {
      context.drawImage(memberSprites,sourceX,sy+upper,sourceWidth,sh-upper,
        x+destX+stride*sign,top+upperHeight-2-Math.max(0,lift*sign),
        destWidth,legHeight+2);
    }
    context.drawImage(memberSprites,sx,sy,sw,upper,x+left,top,width,upperHeight);
  } else {
    context.drawImage(memberSprites,sx,sy,sw,sh,x+left,y-height,width,height);
  }
  if(pose.action) {
    const beat=Math.floor(time*3)%2;
    if(pose.action==="book" || pose.action==="blueprint" || pose.action==="paper" || pose.action==="notes") {
      pixels(pose.action==="blueprint"?"#8ac5dd":"#fff0cf",8,16,7,4);
      pixels("#ab7c65",11,17,2+beat,1);
    } else if(pose.action==="hammer") {
      pixels("#845936",13,13-beat*3,2,6);
      pixels("#929999",12,12-beat*3,4,2);
    } else if(pose.action==="coffee" || pose.action==="coffee-pickup") {
      const sip=pose.action==="coffee";
      const cupY=sip?14-beat:22;
      pixels("#164987",10,cupY,5,6);
      pixels("#f0f1e9",9,cupY-1,7,2);
      pixels("#71a3cb",11,cupY+2,2,1);
      if(sip && beat) pixels("#f2e6cc",11,cupY-4,1,2);
    } else if(pose.action==="water") {
      pixels("#537b80",10,23,7,5);
      pixels("#88acaf",11,22,4,2);
      pixels("#537b80",17,24,3,2);
      pixels("#79bedd",20+beat,26+beat,2,2);
      pixels("#a8d8eb",23+beat,28+beat,1,2);
    } else if(pose.action==="box") {
      pixels("#b47e46",9,16-beat,7,6);
      pixels("#e5b070",10,17-beat,5,2);
    }
  }
  if(member.orchard) {
    pixels("#8c6941",2,2,13,3);
    pixels("#d6ab69",4,-1,9,3);
  }
  if(!member.travel) {
    const writing=member.writing && !member.teacher;
    const count=member.icons.length+Number(writing);
    const size=14, spacing=18;
    const firstX=x-(count-1)*spacing/2;
    const iconY=y-height-10;
    if(writing) {
      context.drawImage(seedlingIcon,387,367,559,531,firstX-size/2,iconY-size/2,size,size);
    }
    member.icons.forEach((icon,i)=>statusIcon(icon,firstX+(i+Number(writing))*spacing,iconY,size,context));
  }
}

function drawTravelStatus(member,x,y,time) {
  const sway=Math.sin(time*4);
  const float=Math.round(Math.sin(time*3.2)*2);
  ctx.save();
  ctx.translate(Math.round(x+sway*2),y-38+float);
  ctx.rotate(sway*.045);

  const outline=[[-10,-14],[10,-14],[10,-12],[14,-12],[14,-9],[16,-9],
    [16,8],[13,8],[13,12],[5,12],[0,17],[-2,12],
    [-12,12],[-12,10],[-16,10],[-16,-9],[-13,-9],[-13,-12],[-10,-12]];
  ctx.beginPath();
  for(const [index,[px,py]] of outline.entries()) {
    if(index===0) ctx.moveTo(px,py);
    else ctx.lineTo(px,py);
  }
  ctx.closePath();
  ctx.fillStyle="#fff3d9";
  ctx.strokeStyle="#c6aa83";
  ctx.lineWidth=2;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle="#fffaf0";
  ctx.fillRect(-10,-11,20,2);
  statusIcon(member.icons[0],0,-1,21);
  ctx.restore();
}
