// The current town is the only roster, catalog and tool directory.
function buildTownRegions({outputs, projects, resources}, members, tools, demos = {}) {
  const records = new Map();
  function add(region, id, title, type, summary, detail, url, expiresAt) {
    if (!records.has(region)) records.set(region, []);
    const link = /^https:\/\//i.test(url) ? url : null;
    records.get(region).push({id, title, type, summary, detail, url: link, expiresAt});
  }
  for (const {kind,id,title,identifier,url,formatted,expiresAt} of outputs.filter(item => item.visible)) {
    const paper = kind === "paper";
    add(paper ? "papers" : "patents", id, title, paper ? "论文" : "专利",
      formatted ? identifier : (paper ? "DOI " : "专利号 ") + identifier, "打开原站查阅完整资料。", url, expiresAt);
  }
  for (const {id,name,plotId,stage,url,showcase,expiresAt} of projects.filter(item => item.visible)) {
    add("projects", id, name, showcase ? "公开项目" : stage === "finished" ? "已建成" : "建设中",
      plotId ? "小镇地块 " + plotId : "山城项目会馆", url ? "打开原站了解项目进展。" : "可在小镇的项目地块查看建筑。", url, expiresAt);
  }
  const categories = {news:"资讯", paper:"论文推荐", data:"数据集", tool:"工具", quota:"额度说明"};
  for (const {id,name,category,url,expiresAt} of resources.filter(item => item.visible)) {
    add("resources", id, name, categories[category], "资源农田 · " + categories[category], "打开原站查看资源。", url, expiresAt);
  }
  for (const tool of tools) {
    add("tools", "tool-" + (tool.number ?? tool.building), tool.name, "工具", "小镇工具街", "打开原站使用这项工具。", tool.url, tool.expiresAt);
  }
  for (const member of members) {
    const type = member.memberType === "teacher" ? "老师" : "学生";
    add("community", member.role, member.name, type, "实验室成员 · " + type, member.name + " 已入住小镇。");
    const district = member.district;
    if (district && Date.parse(district.expiresAt) > Date.now()) {
      add(district.regionId, "visitor-" + member.role, member.name, "到访计划",
        district.behavior === "stay" ? "计划在地标停留" : "计划在附近闲逛",
        "公开的游戏地点意图，不代表实际位置。", null, district.expiresAt);
    }
    const trip = member.activities.find(a => a.kind === "travel" && a.expiresAt > Date.now());
    if (trip && district?.regionId !== "travel") {
      add("travel", member.role, member.name, "差旅", "当前公开状态为差旅。", "这里只展示成员公开的活动状态。", null, new Date(trip.expiresAt).toISOString());
    }
  }
  function scene(id, label, [x, y, w, h] = [34, 15, 35, 38], labelOffsetX = 0) {
    return {asset: id + "-map.webp", width: 1536, height: 1024, building: {x, y, w, h, label, labelOffsetX}, spawn: [49, 72]};
  }

  const regions = [
    {
      id: "papers", title: "论文樱谷", kind: "论文", emblem: "✿", marker: [19, 33],
      scene: scene("papers", "樱花图书馆", [27, 9, 53, 41], 75),
      accent: "#a84f70", ink: "#692940", air: "#f9b5cd", effect: "petals",
      landmark: "樱花图书馆", empty: "樱花图书馆还在等第一册公开论文。",
      intro: "穿过樱花坡，到蓝穹顶图书馆翻阅研究手记。这里收藏论文，以及研究从问题到结论的故事。",
    },
    {
      id: "patents", title: "专利工坊", kind: "专利", emblem: "⚙", marker: [83, 34],
      scene: scene("patents", "铜轮发明坊", [22, 7, 61, 43], 85),
      accent: "#a76026", ink: "#713c17", air: "#ffcb81", effect: "sparks",
      landmark: "铜轮发明坊", empty: "工作台已经收拾好，等候首份公开专利。",
      intro: "跟着水车转向铜顶工坊。打开专利册页，看看一项技术方案由哪些部件和步骤组成。",
    },
    {
      id: "projects", title: "项目山城", kind: "项目", emblem: "▲", marker: [51, 24],
      scene: scene("projects", "山城项目会馆", [32, 4, 47, 47], 50),
      accent: "#a85036", ink: "#763426", air: "#efbe93", effect: "smoke",
      landmark: "山城项目会馆", empty: "山城已留出地块，等候首个公开项目。",
      intro: "沿山路向上，看看不同建设阶段的项目。每块工地都有自己的方向和阶段记录。",
    },
    {
      id: "resources", title: "资源田野", kind: "资源", emblem: "⟡", marker: [18, 74],
      scene: scene("resources", "玻璃温室", [29, 5, 43, 46], 105),
      accent: "#56723b", ink: "#344d29", air: "#d3ed8b", effect: "fireflies",
      landmark: "玻璃温室", empty: "菜畦已经翻好，等候第一批公开资源。",
      intro: "温室旁的菜畦种着五类资源。逛一圈，把够得着的材料收进自己的研究书签。",
    },
    {
      id: "tools", title: "工具星港", kind: "工具", emblem: "✦", marker: [78, 59],
      scene: scene("tools", "星港工具楼", [24, 1, 47, 49], -113),
      accent: "#505b9c", ink: "#3e477b", air: "#c4c9ff", effect: "stars",
      landmark: "星港工具楼", empty: "工具楼正在整备。",
      intro: "沿着靛蓝街灯走进星港工具楼。这里汇集小镇现有的公开工具，出门前可以先翻一翻用途。",
    },
    {
      id: "community", title: "小镇广场", kind: "成员与公告", emblem: "✚", marker: [47, 53],
      scene: {...scene("community", "实验室会馆", [44.86, 7.02, 8.2, 10.79], -45), type: "town", asset: null, width: 1440, height: 1168, spawn: [54, 24.35]},
      accent: "#97603b", ink: "#65412c", air: "#ffe2a4", effect: "smoke",
      landmark: "会馆与咖啡馆", empty: "广场公告栏正在等新消息。",
      intro: "在咖啡馆旁看一眼公告板，认识已经入住小镇的成员。",
    },
    {
      id: "travel", title: "远行海岸", kind: "差旅", emblem: "⚓", marker: [58, 87],
      scene: scene("travel", "海岸灯塔", [20, 1, 62, 52], 100),
      accent: "#397884", ink: "#295563", air: "#b4e7e4", effect: "waves",
      landmark: "灯塔与码头", empty: "暂时没有公开的远行记录，灯塔照常开放。",
      intro: "走到码头边的灯塔下，翻阅小镇成员公开的远行记录。",
    },
  ];

  for (const region of regions) {
    region.records = records.get(region.id) || [];
    for (const [id,title,type,summary,detail] of demos[region.id] || []) {
      region.records.push({id:"example-" + id, title, type, summary, detail, example:true});
    }
  }
  return regions;
}

// District positions use the same 16px grid as the main character controller.
// Each waypoint is an offset in world pixels from the tower, plus a pause in seconds.
function regionRoute(scene) {
  const offsets = scene.route || [[105,18,.85],[165,40,.9],[105,108,.7],[-150,100,1.2],[-155,-60,.8],[60,-60,.6]];
  const [x,y] = scene.spawn;
  return offsets.map(([dx,dy,wait]) => [(x*scene.width/100+dx)/16,(y*scene.height/100+dy)/16,null,wait]);
}
