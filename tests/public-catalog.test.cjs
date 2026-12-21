const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const crypto = require("node:crypto");
const encode = value => Buffer.from(JSON.stringify(value)+"\n");
const info = rows => ({count:rows.length, sha256:crypto.createHash("sha256").update(encode(rows)).digest("hex")});

test("Pages accepts a v2 empty bootstrap but never a malformed or unsigned non-empty manifest", async () => {
  const blank = {members:[],activities:[],papers:[],patents:[],projects:[],resources:[],tools:[]};
  let manifest = {version:2, sourceSha256:null, modules:Object.fromEntries(Object.keys(blank).map(k=>[k,info([])]))};
  let requests = 0;
  const context = {crypto:crypto.webcrypto, TextDecoder, fetch:async url => {
    if (url === "data/manifest.json") return {status:200, ok:true, json:async()=>manifest};
    requests++;
    return {status:200, ok:true, arrayBuffer:async()=>encode([])};
  }};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../site/modules/town-catalog.js"),"utf8"),context);
  assert.equal((await context.loadModules()).projects.length,0);
  assert.equal(requests,7);
  requests = 0;
  const {modules} = manifest;
  for (const bad of [
    {version:2, modules},
    {...manifest,sourceSha256:"invalid"},
    {...manifest,modules:{...modules,unexpected:info([])}},
    {...manifest,modules:{...modules,members:info([{}])}},
    {...manifest,modules:{...modules,activities:{count:0,sha256:"a".repeat(64)}}},
    {...manifest,sourceSha256:"a".repeat(64),modules:{...modules,papers:{...info([]),count:-1}}},
  ]) {
    manifest = bad;
    await assert.rejects(context.loadModules());
    assert.equal(requests,0);
  }
});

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
  const parts = {members:[],activities:contents.characters,papers:rows,patents:[],projects:[],resources:[],tools:[]};
  const manifest = {version:2, sourceSha256:"0".repeat(64),
    modules:Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,info(v)]))};
  const context={document:{documentElement:{hasAttribute:()=>true}},location:{protocol:"https:"},
    crypto:crypto.webcrypto, TextDecoder, console:{warn(){}},
    fetch:async url=>{
      requests.push(url);
      return {ok:true,status:200,json:async()=>manifest,arrayBuffer:async()=>encode(parts[url.split('/')[1].split('.')[0]])};
    }};

  vm.createContext(context);
  for(const src of ["modules/town-catalog.js","atlas/regions.js"])
    vm.runInContext(fs.readFileSync(path.join(__dirname,"../site",src),"utf8"),context);
  const catalog = await context.loadTownCatalog();
  const sites = [{number:1,building:1}];
  assert.equal(context.publishedTools(sites, []).length,0);
  const tool = {url:"https://tools.moylab.org/atlas",number:1,category:"tool",visible:true,name:"Approved tool",expiresAt:future};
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
