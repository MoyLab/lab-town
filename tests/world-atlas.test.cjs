const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const atlas = path.resolve(__dirname, "../site/atlas");
const context = {window:{}};
vm.createContext(context);
for (const name of ["regions.js", "examples.js"]) {
  vm.runInContext(fs.readFileSync(path.join(atlas, name),"utf8"), context);
}
const catalog = {
  projects:[{id:"build",name:"A",visible:true,stage:"finished",plotId:"C01"},{id:"hidden",visible:false}],
  outputs:[{id:"article",kind:"paper",visible:true,url:"https://example.org/paper"},
    {id:"secret",kind:"paper",visible:false},{id:"pat",kind:"patent",visible:true}],
  resources:[{id:"open",category:"tool",visible:true,url:"javascript:bad"},{id:"private",visible:false}],
};
const members = [
  {name:"A",role:"a",memberType:"teacher",activities:[{kind:"travel",expiresAt:Date.now()+60000}]},
  {name:"B",role:"b",memberType:"student",activities:[{kind:"travel",expiresAt:1}]},
];
const regions = demos => context.buildTownRegions(catalog, members, [{name:"Tool",building:0}], demos);

test("atlas uses the live roster, filtered catalog, tools and unexpired trips",()=>{
  const lists = Object.fromEntries(regions().map(r=>[r.id,r.records]));
  assert.deepEqual(Object.fromEntries(Object.entries(lists).map(([k,rows]) => [k,Array.from(rows,r=>r.id)])),{
    papers:["article"],patents:["pat"],projects:["build"],resources:["open"],
    community:["a","b"],travel:["a"],tools:["tool-0"],
  });
  assert.equal(lists.projects[0].type,"已建成");
  assert.equal(lists.community[0].type,"老师");
  assert.equal(lists.resources[0].url,null);
  assert.equal(lists.papers[0].url,"https://example.org/paper");
});

test("local examples are opt-in and marked separately from public records",()=>{
  const demo = regions(context.window.atlasExamples);
  for (const region of regions()) {
    const preview = demo.find(r=>r.id===region.id);
    assert.equal(preview.records.filter(r=>!r.example).length,region.records.length);
    assert.ok(!region.records.some(r=>r.example));
    assert.equal(new Set(preview.records.map(r=>r.id)).size,preview.records.length);
  }
  assert.ok(demo.find(r=>r.id==="papers").records.some(r=>r.example));
});

test("districts have distinct maps, valid landmarks, and walkable bounds",()=>{
  const districts = regions().filter(r=>r.id!=="community");
  assert.equal(districts.length,6);
  assert.equal(new Set(districts.map(r=>r.scene.asset)).size,districts.length);
  for (const {scene,marker} of districts) {
    const {x,y,w,h,label}=scene.building;
    assert.ok(label && x>=0 && y>=0 && x+w<=100 && y+h<=100);
    assert.ok(marker.every(n=>n>=0 && n<=100));
    assert.ok(fs.existsSync(path.join(atlas,"assets",scene.asset)));
    const route=context.regionRoute(scene);
    assert.ok(route.length>1);
    for(const [px,py,,wait] of route) {
      assert.ok(px>0 && px*16<scene.width && py>0 && py*16<scene.height && wait>=0);
    }
  }
});
