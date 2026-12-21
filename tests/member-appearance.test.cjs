const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
function context(failTea=false){
  const scope={window:{addEventListener(){}},Image:class {
    naturalWidth=1254; naturalHeight=1254;
    async decode(){if(failTea && this.src.endsWith('-tea.png'))throw Error('missing');}
  }};
  vm.createContext(scope);vm.runInContext(fs.readFileSync(path.join(root,'site/characters/member-appearance.js'),'utf8'),scope);return scope;
}
test('per-character scale has safe defaults and preserves 2/3',()=>{
  const s=context();assert.equal(s.memberScale({}),1);assert.equal(s.memberScale({characterScale:2/3}),2/3);
  for(const v of [0,-1,Infinity,NaN,99,'0.5'])assert.equal(s.memberScale({characterScale:v}),1);
});
test('all actions loop at their timing boundaries',()=>{
  const s=context();const actions=vm.runInContext('memberAppearanceActions',s);assert.equal(actions.length,5);
  for(const a of actions){let t=0;for(let i=0;i<4;i++){assert.equal(s.memberAnimationFrame(a,t),i);assert.equal(s.memberAnimationFrame(a,t+a.durations[i]-1),i);t+=a.durations[i];}assert.equal(s.memberAnimationFrame(a,t),0);}
});
test('missing animation sheet does not prevent other sheets or base avatar loading',async()=>{
  const s=context(true);const images=await s.loadMemberAnimationImages({role:'member-1',animationSet:'calico'});
  assert.equal(images.tea,undefined);assert.ok(images.sleep);
  assert.deepEqual(Object.keys(await s.loadMemberAnimationImages({role:'../bad',animationSet:'calico'})),[]);
});
test('sleep atlas uses four distinct 2x2 crops and carry uses 4x4',()=>{
  const s=context();const calls=[];const ctx={save(){},restore(){},translate(){},scale(){},drawImage(...args){calls.push(args)}};
  const actions=vm.runInContext('memberAppearanceActions',s);const image={naturalWidth:1254};
  const sleep=actions.find(a=>a.id==='sleep');for(const t of [0,900,1600,2500])s.paintMemberAnimation(ctx,image,sleep,t,0,0);
  assert.deepEqual(calls.map(a=>a.slice(1,5)),[[0,0,627,627],[627,0,627,627],[0,627,627,627],[627,627,627,627]]);
  calls.length=0;s.paintMemberAnimation(ctx,image,actions.find(a=>a.id==='carry'),0,0,0);assert.deepEqual(calls[0].slice(1,5),[0,940.5,313.5,313.5]);
});
test('registered users have exactly the intended names and four final assets',()=>{
  const roster=JSON.parse(fs.readFileSync(path.join(root,'site/member-status/roster.json')));
  assert.equal(roster['334454412'].name,'娘口三三');assert.equal(roster['53003663'].name,'Rhein');
  assert.equal(roster['334454412'].memberType,'student');assert.equal(roster['53003663'].memberType,'student');
  for(const file of ['member-334454412.png','member-334454412-tea.png','member-334454412-sleep.png','member-53003663.png'])assert.ok(fs.existsSync(path.join(root,'site/assets/characters/custom',file)));
  assert.equal(Object.values(roster).filter(member=>member.name.startsWith('Rhein')).length,1);
});
