// Also embedded in the Dify code node. Inputs are measurements of the staged mesh.
export function reviewMesh(packet) {
  const r=packet.review;
  const fail=reason=>({pass:false,reason});
  if(!r||!r.sourceMessage||!r.sourceRequest||!Array.isArray(r.candidates))return fail('缺少对话编号或候选回执。');
  if(!r.candidates.length)return fail(r.reason||'这次没有生成可用的几何候选。');
  const {intent,prior,chosen,version}=r;
  const rows=r.candidates;
  if(!['edit','widen','compare','half','pick','adopt'].includes(intent?.op)||
     rows.length>2||rows.length>1&&intent.op!=='compare'||
     new Set(rows.map(c=>c.id)).size!==rows.length)return fail('候选与本轮操作不对应。');
  if(intent.op==='compare'&&rows.length===2&&new Set(rows.map(c=>c.axis)).size!==2)return fail('两个候选没有不同的修改方向。');
  const descriptions=[];
  for(const c of rows){
    const s=c.stats;
    if(!c.id||!['width','length'].includes(c.axis)||!s||
       ![s.sectionBefore,s.sectionAfter,s.maxY,s.maxXZ,s.changed,s.outside,s.localTipDown].every(Number.isFinite)||
       Math.min(s.sectionBefore,s.sectionAfter,s.maxY,s.maxXZ,s.outside)<0||!Number.isInteger(s.changed)||s.changed<1)
      return fail('缺少有效的顶点测量，或选区没有变化。');
    if(s.outside>1e-6)return fail('选区外有顶点移动。');
    if(!Number.isFinite(c.protectedMax)||c.protectedMax<0||c.protectedMax>1e-6)return fail('保护区的位移没有通过检查。');
    if(intent.op==='pick'&&c.id!==chosen||intent.op==='adopt'&&c.id!==version||
       intent.op==='edit'&&c.axis!==intent.axis||intent.op==='widen'&&c.axis!=='width'||
       intent.op==='half'&&(!prior||prior.id!==version||c.axis!==prior.axis))return fail('候选部位、方向或返修起点对不上。');
    if(c.axis==='length'){
      if(s.maxXZ>1e-6||s.localTipDown<=0)return fail('延伸没有保持横向位置，或尖端没有向下移动。');
      descriptions.push('向下延伸，横向位置保持');continue;
    }
    if(s.maxY>1e-6||s.sectionBefore<=0)return fail('横向修改没有保持高度，或原宽度无效。');
    const percent=(s.sectionAfter/s.sectionBefore-1)*100;
    const expected=intent.op==='half'&&Number.isFinite(prior?.percent)?prior.percent/2:
      Number.isFinite(intent.reduction)?-intent.reduction:Number.isFinite(intent.increase)?intent.increase:c.expected;
    if(!Number.isFinite(expected)&&!(intent.op==='widen'?percent>0:percent<0)||
       Number.isFinite(expected)&&(expected===0||Math.abs(percent-expected)>0.0001))
      return fail('选区实测宽度与要求的方向或比例不符。');
    descriptions.push((percent>0?'放宽 ':'收窄 ')+Number(Math.abs(percent).toFixed(4))+'%，高度保持');
  }
  return {pass:true,reason:descriptions.join('；')+'，选区外位移通过检查。'};
}
