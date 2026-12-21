const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

test("Only Pages omits credentials. The authenticated workbench retains its same-origin session", async () => {
  for (const pages of [true, false]) {
    const requests = [];
    const context = {document:{documentElement:{hasAttribute:()=>pages}},location:{protocol:"https:"},
      console:{warn(){}}, fetch:async (url,opts) => {
        requests.push([url, opts.credentials, opts.mode, opts.redirect]);
        return {ok:false};
      }};
    vm.createContext(context);
    vm.runInContext(fs.readFileSync(path.join(__dirname,"../site/modules/town-catalog.js"),"utf8"),context);
    assert.equal((await context.loadTownCatalog()).outputs.length,0);
    assert.deepEqual(requests,[[pages?"data/manifest.json":"town-catalog.json",
      pages?"omit":"same-origin","same-origin","error"]]);
  }
});

test("Pages needs just the same-origin snapshot, excludes expired rows, maps arXiv and overflow", async () => {
  const requests = [];
  const future = "2099-01-01T00:00:00Z";
  const rows = Array.from({length:25},(_,i)=>({kind:"paper",id:String(i),title:"Paper "+i,
    url:"https://arxiv.org/abs/2401.12345",expiresAt:future}));
  rows.push({kind:"project",id:"a",title:"Demo",expiresAt:future,url:"https://doi.org/10.1234/s"});
  rows.push({kind:"patent",id:"old",title:"Expired",expiresAt:"2000-01-01T00:00:00Z"});
  const contents={version:2, members:[], entries:rows, characters:[
    {id:"member-123", activity:{kind:"writing",expiresAt:future},
     presence:{regionId:"papers",placeId:"sakura-library",behavior:"stay",expiresAt:future}},
  ]};
  const crypto = require("node:crypto");
  const parts = {members:[],activities:contents.characters,papers:rows,patents:[],projects:[],resources:[],tools:[]};
  const manifest = {version:2, modules:Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,{
    count:v.length,sha256:crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex')}]))};
  const context={document:{documentElement:{hasAttribute:()=>true}},location:{protocol:"https:"},
    crypto:crypto.webcrypto, TextDecoder, console:{warn(){}},
    fetch:async url=>{
      requests.push(url);
      return {ok:true,json:async()=>manifest,arrayBuffer:async()=>Buffer.from(JSON.stringify(parts[url.split('/')[1].split('.')[0]]))};
    }};

  vm.createContext(context);
  for(const src of ["modules/town-catalog.js","atlas/regions.js"])
    vm.runInContext(fs.readFileSync(path.join(__dirname,"../site",src),"utf8"),context);
  const catalog = await context.loadTownCatalog();
  const sites = [{name:"Static art",building:1,url:"https://www.modelgo.li/"}];
  assert.equal(context.publishedTools(sites, []).length,0);
  const tool = {url:sites[0].url,name:"Approved tool",expiresAt:future};
  assert.equal(context.publishedTools(sites,[tool])[0].name,tool.name);
  assert.equal(context.publishedTools(sites,[{...tool,expiresAt:"2002-02-01T00:00:00Z"}]).length,0);
  assert.equal(requests[0],"data/manifest.json");
  assert.equal(requests.length,8);
  assert.equal(catalog.outputs.length,25);
  assert.equal(catalog.outputs[0].treeId,"paper-1");
  assert.equal(catalog.outputs[24].treeId,null);
  assert.equal(catalog.projects[0].plotId,"C01");
  const status = context.publicCharacter("123");
  assert.equal(status.activities[0].kind,"writing");
  assert.equal(status.district.regionId,"papers");
  const regions=context.buildTownRegions(catalog,[{role:"mario",name:"Mario",activities:[],...status}],[]);
  assert.equal(regions[0].records.filter(r=>r.type==="论文").length,25);
  assert.match(regions[0].records[0].summary,/arXiv/);
  assert.ok(regions[0].records.some(r=>r.title==="Mario"));
  parts.papers=[];
  assert.equal((await context.loadTownCatalog()).projects.length,0);
  assert.equal(context.publicCharacter("123").activities.length,0);
});
