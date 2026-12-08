const members = [
  {sprite:0, icons:[0,1,2], route:[
    [43,10.1,"blueprint",3],[43,13],[47,15],[51,14],[51,12.1,"hammer",3],
    [51,14],[47,15],[47,20],[40,20],[40,18.1,"paper",3],
    [40,20],[47,20],[47,15],[43,13]
  ]},
  {sprite:1, icons:[3], route:[
    [21.25,18.05,"book",5],[21.25,19.2],[22.75,19.2,"notes",3],[21.25,19.2]
  ]},
  {sprite:2, icons:[0,4], route:[
    [44.35,10.65,"box",3],[44.35,12.15],[45,14,"chat",3],[44.35,12.15]
  ]},
  {sprite:3, icons:[6], travel:true},
];

const orchardWriters = [
  {sprite:1,icons:[],writing:true,orchard:true,route:[
    [19,55,"water",3],[24,55],[29,55,"water",3],[34.5,55],[34.5,60],[29,60,"water",3],[19,60],[16,60],[16,65],[19,65,"water",3],[16,65],[16,70],[24,70,"water",3],[16,70],[16,55],[61,55,"water",3],[69,55],[69,60],[66,60,"water",3],[69,60],[69,70],[61,70,"water",3],[69,70],[69,55],[16,55],
  ]},
  {sprite:2,icons:[],writing:true,orchard:true,route:[
    [39,60,"water",3],[44,60],[49,60,"water",3],[52,60],[52,70],[44,70,"water",3],[52,70],[52,65],[44,65,"water",3],[52,65],[52,55],[49,55],[44,55,"water",3],[39,55],[34.5,55],[34.5,60],
  ]},
].map(writer=>({...writer,route:writer.route.map(([x,y,...action])=>[x,y+orchardShiftY,...action])}));

const labTeacher={sprite:3,icons:[],teacher:true,travel:false,route:[
  [29,14.2,"notes",5],[29,17],[31.5,19,"chat",4],[29,17],
]};

const townDemo = true;
