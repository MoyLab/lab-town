const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
test('new URLs, stable positions after removal and tools beyond five buildings',()=>{
  const c={document:{documentElement:{hasAttribute:()=>true}}};
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../site/modules/town-catalog.js'),'utf8'),c);
  const rows=[2,7].map(number=>({id:'test'+number,kind:'tool',number,title:'工具'+number,
    url:'https://tools.moylab.org/app/'+number,expiresAt:'2099-01-01T00:00:00Z'}));
  const sites=[{number:1,building:4},{number:2,building:1}];
  const {resources}=c.townFromSnapshot({version:2,entries:rows,characters:[]});
  const tools=c.publishedTools(sites,resources);
  assert.equal(tools.length,2);
  assert.equal(tools[0].building,1);
  assert.equal(tools[0].name,'工具2');
  assert.equal(tools[1].number,7);
  assert.equal(tools[1].building,undefined);
  assert.equal(c.publishedTools(sites,resources,Date.parse('2100-01-01')).length,0);
});
