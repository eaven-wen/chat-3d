import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const flow=JSON.parse(readFileSync(new URL('./本机点选返修.yml',import.meta.url),'utf8'));
const run=(id,args)=>{
  const node=flow.workflow.graph.nodes.find(n=>n.id===id);
  return runInNewContext(node.data.code+'\nmain(args)',{args},{timeout:1000});
};
const source={requestId:'sample',stateId:'s1',query:'壶嘴看着还是有点钝，但别拉长',
  available:['length','width','widen'],version:{current:null,pending:[]},selection:{target:'壶嘴',protected:['壶身'],otherTargets:[],evaluated:12}};
const query='WORKBENCH14 '+JSON.stringify(source);
const modelBody=content=>JSON.stringify({choices:[{message:{content}}]});
const decide=(first,second,status)=>JSON.parse(run('160',{query,body:modelBody(first),second:modelBody(second),status:200,secondStatus:status}).message.slice(9));
assert.equal(decide('横向收窄','横向收窄',200).intent.axis,'width');
assert.match(decide('横向收窄','向下延伸',200).reason,/不同/);
assert.equal(decide('横向收窄','向下延伸',200).intent,null);
assert.equal(decide('向下延伸','向下延伸',200).intent,null);
assert.equal(decide('横向收窄','横向收窄',503).intent,null);
const base={requestId:'sample-review',stateId:'s1',phase:'measurement',review:{sourceRequest:'sample',sourceMessage:'m1',intent:{op:'edit',axis:'width',reduction:5},candidates:[
  {id:'p1',axis:'width',protectedMax:0,stats:{sectionBefore:20,sectionAfter:19,maxY:0,maxXZ:1,outside:0,changed:10,localTipDown:0}}]}};
const measured=p=>run('180',{query:'WORKBENCH14 '+JSON.stringify(p)}).gate;
assert.equal(measured(base),'pass');
for(const [field,value] of [['sectionAfter',19.1],['outside',0.01],['maxY',0.01],['changed',0],['sectionBefore',null]]){
  const p=structuredClone(base);p.review.candidates[0].stats[field]=value;assert.equal(measured(p),'fail',field);
}
const p=structuredClone(base);p.review.candidates[0].protectedMax=.01;assert.equal(measured(p),'fail');
console.log('离线运行已发布 DSL 的代码节点：判断一致、分歧、违反锁高、复读不可用，以及正常回执和六种异常回执均符合预期。');
