const coffeeArt=new Image();
coffeeArt.src="batch-04/coffee-shop.png";
const coffeeShop={x:20.6,y:26.2,frame:[152,95,1099,976]};
const coffeeHours=new Intl.DateTimeFormat("en-GB",{
  timeZone:"Asia/Shanghai",weekday:"short",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",
});
const labTeacher={sprite:3,icons:[],teacher:true,travel:false,route:[
  [29,14.2,"notes",5],[29,17],[31.5,19,"chat",4],[29,17],
]};
let coffeePreviewStart=null;
let coffeeElapsed=null;

function coffeeWindow(now,teacher) {
  if(!teacher || teacher.travel) return null;
  const parts=Object.fromEntries(coffeeHours.formatToParts(now).map(({type,value})=>[type,value]));
  return parts.weekday==="Wed" && parts.hour==="14" ? Number(parts.minute)*60+Number(parts.second) : null;
}

function coffeePose(member,pose,index,elapsed) {
  if(elapsed===null || member.teacher || member.travel) return pose;
  const pickup=8+index*6;
  if(elapsed<pickup+6 && elapsed<50) {
    const progress=Math.max(0,Math.min(1,(elapsed-(pickup-5))/5));
    const x=coffeeShop.x+(index%2===0?-.45:.45);
    if(elapsed<pickup-5) return {...pose};
    if(elapsed<pickup+3) return {
      x,y:coffeeShop.y+2.5-progress*1.65,direction:"up",moving:progress<1,
      action:progress===1?"coffee-pickup":null,
    };
    return {x,y:coffeeShop.y+.85+(elapsed-pickup-3)*.55,direction:"down",moving:true};
  }
  const sipPeriod=coffeePreviewStart===null?92:11;
  if(elapsed>=pickup+6 && ((elapsed-pickup-6+index*7)%sipPeriod)<2.4) {
    return {...pose,moving:false,action:"coffee"};
  }
  return pose;
}

function drawCoffeeShop() {
  const [sx,sy,sw,sh]=coffeeShop.frame;
  const w=88,h=Math.round(w*sh/sw);
  const x=Math.round(coffeeShop.x*16),y=Math.round(coffeeShop.y*16);
  ctx.drawImage(coffeeArt,sx,sy,sw,sh,x-36,y-h,w,h);
}

function installCoffee() {
  sceneryLayers.push(sceneryLayer(coffeeShop.y,drawCoffeeShop));
  const button=document.querySelector("#coffee-preview");
  button.addEventListener("click",()=>{
    coffeePreviewStart=coffeePreviewStart===null?seconds:null;
    button.textContent=coffeePreviewStart===null?"演示领咖啡":"结束咖啡演示";
    button.setAttribute("aria-pressed",String(coffeePreviewStart!==null));
    town.closest("main").dispatchEvent(new Event("town-coffee-view"));
    render();
  });
}
