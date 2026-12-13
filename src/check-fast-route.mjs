import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {bindReply,unpack} from './bridge.mjs';

const app=JSON.parse(readFileSync(new URL('快速返修.yml',import.meta.url),'utf8'));
const {nodes,edges}=app.workflow.graph;
const byId=new Map(nodes.map(n=>[n.id,n]));
const edgeTo=(id,handle)=>edges.filter(e=>e.source===id&&e.sourceHandle===handle).map(e=>e.target);
assert.deepEqual(edgeTo('100','source'),['110']);
assert.deepEqual(edgeTo('110','source'),['120']);
assert.deepEqual(edgeTo('120','true'),['130']);
assert.deepEqual(edgeTo('120','false'),['200','210']);
assert.equal(byId.get('130').data.answer,'{{#110.message#}}');
for(const e of edges) {
  assert.equal(e.data.sourceType,byId.get(e.source).data.type);
  assert.equal(e.data.targetType,byId.get(e.target).data.type);
}
const selection={target:'左前腿',targetBase:'左前腿',protected:['椅面'],otherTargets:['后腿'],evaluated:32};
const base={requestId:'req',stateId:'scene-1',selection,available:['length','width'],
  version:{current:'width-ca',pending:[],revision:0},receipt:null};
const cases=[
  ['刚才具体改了哪里？',null],['怎么看不出变化？',null],['先别改，告诉我刚才收窄了多少',null],
  ['别向下延长',null],['向下延长','edit'],['向下延长',null,{available:['width']}],
  ['放宽一点','widen',{available:['widen']}],['这里再尖一点','compare'],
  ['这里放宽 8%','widen',{available:['widen']},8],
  ['把左前腿放宽百分之十二，椅面保持原样','widen',{available:['widen']},12],
  ['这里放宽 8%',null,{available:['length']}],['这里放宽8毫米',null,{available:['widen']}],
  ['改细一点，然后采用',null],
  ['左前腿不是要改细，是想保持原样',null],['保持原样',null],
  ['这里再尖一点，但高度别变','edit'],['再尖一点，但高度别变','edit'],
  ['高度保持不变，收尖一点','edit'],['这里再尖一点，但高度别变',null,{available:['length']}],
  ['椅面保持原样，只把左前腿改细一点','edit'],
  ['只把左前腿改细一点','edit'],['高度不变，只把这块收窄 5%','edit',{},5],
  ['左前腿宽度减少百分之五','edit',{},5],['高度照旧，只把灯罩收窄 5%','edit',{selection:{...selection,target:'灯罩',targetBase:'灯罩'}},5],
  ['底座不动，把灯罩收窄 5%','edit',{selection:{...selection,target:'灯罩',targetBase:'灯罩',protected:['底座']}},5],
  ['方向对了，幅度减半','half'],['刚才的改动减半','half'],['刚才的改动减半',null,{version:{...base.version,current:null}}],
  ['刚才收得有点多','half'],['这个方向对了，但刚才收得有点多','half'],
  ['刚才收得有点多',null,{version:{...base.version,current:null}}],
  ['刚才收得有点多',null,{version:{...base.version,pending:['a','b']}}],
  ['刚才收得有点多，但我想先看看','model'],
  ['选 B','pick',{version:{...base.version,pending:['length-a','width-b']}}],['选 B',null],
  ['采用这版','adopt'],['查看测量回执','audit'],['查看当前版本','status'],['找回已采用版','viewAdopted'],
  ['左前腿收窄5毫米',null],['左前腿收窄5%，椅面也改细',null],
  ['不要把左前腿改细一点',null],['别再收窄',null],['把后腿收窄5%',null],
  ['高度不变，向下拉长',null],['收窄一点并打孔',null],['左前腿改细一点','edit'],
  ['只把左前腿改细一点',null,{available:[]}],['宽度保持不变，左前腿改细',null],
  ['像钻石一样再尖一点','model'],['那个感觉不对，再修修','model'],
  ['感觉太挤了，可能改细一点会好看','model'],
  ['把右边新插进去的海星改细一点','model'],['如果很难就别把左前腿改细一点',null],
  ['只把左前腿改细一点也许还得顺手圆一下','model'],
  ['如果我说幅度减半你会怎么做','model'],['刚才的改动减半',null,{version:{...base.version,pending:['a','b']}}],
  ['只把左前腿改细一点',null,{selection:{...selection,evaluated:0}}],
];
function run(id,input){return runInNewContext(byId.get(id).data.code+'\nmain(input)',{input},{timeout:700});}
for(const [query,expected,patch={},percentage] of cases){
  const packet={...base,query,...patch};
  const output=run('110',{query:'WORKBENCH14 '+JSON.stringify(packet)});
  if(expected==='model'){assert.equal(output.path,'model',query);continue;}
  assert.equal(output.path,'rule',query);
  const reply=unpack('BRIDGE14',output.message);
  assert.equal(reply.route,'rule');assert.equal(reply.intent?.op??null,expected,query);
  assert.equal(reply.requestId,packet.requestId);assert.equal(reply.stateId,packet.stateId);
  if(percentage!==undefined)assert.equal(expected==='widen'?reply.intent.increase:reply.intent.reduction,percentage);
  if(expected===null)assert.ok(reply.reason,query);
  else assert.deepEqual(bindReply(reply,packet,'scene-1'),reply.intent,query);
}
const msg='WORKBENCH14 '+JSON.stringify({...base,query:'这里再尖一点'});
const reviewed=run('220',{query:msg,primary:'{"op":"compare"}',independent:'{"op":"compare"}'});
assert.equal(unpack('BRIDGE14',JSON.parse(reviewed.command).text).route,'model');
assert.equal(run('110',{query:'山底再尖一点'}).path,'model');
assert.equal(run('110',{query:'WORKBENCH14 broken'}).path,'rule');
console.log('Dify 导出代码验证通过。'+cases.length+' 条工作台指令，另检验草稿边、普通山石对话、损坏请求和双模型回执标记。');
