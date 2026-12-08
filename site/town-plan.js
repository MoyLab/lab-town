const townPlots = [
  [4.5,8],[4.5,15],[3.08,27],[4.1,42],[4.5,49],
  [19.5,6.6],[26,6.6],[54,36],[43,9],[51,11],
].map(([x,y],i)=>({id:`C${String(i+1).padStart(2,"0")}`,x,y,building:i%5}));
const expansionPlots = Object.fromEntries(["right","left"].map(side=>{
  const xs=side==="right"?[63.5,71.5]:[-11.5,-3.5];
  const prefix=side==="right"?"R":"L";
  return [side,[8,16,24,32,40].flatMap((y,row)=>xs.map((x,col)=>({
    id:`${prefix}${String(row*2+col+1).padStart(2,"0")}`,x,y,building:(row+col*2)%5,
  })))];
}));
const planRoads = [
  [[.7,9],[.7,49.6]],
  [[.7,20],[3,20]],
  ...townPlots.slice(0,5).map(({x,y})=>[[.7,Math.min(y+1,49.6)],[x,Math.min(y+1,49.6)],[x,y]]),
  [[16.25,20],[16.25,8],[26,8],[26,6.6]],
  [[19.5,8],[19.5,6.6]],
  [[56,20],[58,20],[58,37],[54,37],[54,36]],
];

const completionRoad=[[31,20],[47,20],[47,15],[51,14],[51,11]];
