import {plan} from './engine.mjs';

const operations=['compare','edit','widen','pick','half','adopt','viewAdopted','status','audit'];
export function unpack(prefix, text){
  const line=text.split(/\r?\n/).find(value=>value.trim().startsWith(prefix+' '));
  if(!line)throw Error('请粘贴完整的一行 '+prefix+' 回复。');
  return JSON.parse(line.trim().slice(prefix.length+1));
}

export function reviewPacket(query, primary, independent){
  const request=unpack('WORKBENCH14',query);
  if(!request.requestId||!request.stateId||typeof request.query!=='string')throw Error('先在工作台生成请求。');
  function decode(text){
    try{
      const {op,axis}=JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''));
      return operations.includes(op) && (op!=='edit'||['width','length'].includes(axis)) ? {op,axis} : null;
    }catch{return null;}
  }
  const explicit=plan(request.query,request.selection);
  const left=decode(primary),right=decode(independent);
  const trace=[left,right].map(value=>value?[value.op,value.axis].filter(Boolean).join('/'):'无有效判定');
  let intent=null,reason='';
  if(['conflict','numeric','protected'].includes(explicit.op)){
    reason=explicit.reason||'指令涉及受保护部件，请把修改限定在选区内。';
  }else if(request.query.trim()==='查看测量回执'){
    intent={op:'audit'};
  }else if(['adopt','viewAdopted','pick','half','status'].includes(explicit.op)){
    intent=explicit;
  }else if(!left||!right||trace[0]!==trace[1]){
    reason='两路判断不同。请明确是沿高度延伸、横向内收，还是比较两种。';
  }else if(explicit.op==='unknown'&&left.op==='half'&&request.version.current&&!request.version.pending.length){
    intent={op:'half'};
  }else if(!['edit','compare','widen'].includes(left.op)){
    reason='请描述想怎样修改当前选区。';
  }else if(explicit.op!=='unknown'&&(explicit.op!==left.op||explicit.axis!==left.axis)){
    reason='模型判断与原话中的方向或约束有冲突，请重新指定。';
  }else if(left.op==='widen'&&!request.available.includes('widen')||left.op==='edit'&&explicit.reduction===undefined&&!request.available.includes(left.axis)){
    reason='该方向在当前选区和版本上没有通过几何检查的预览。请换方向或调整选区。';
  }else{
    intent=explicit.op==='unknown'?left:explicit;
  }
  return {requestId:request.requestId,stateId:request.stateId,intent,reason,trace,
    receipt:request.receipt??null};
}

export function bindReply(reply, request, stateId){
  if(!request||!reply||request.stateId!==stateId||reply.requestId!==request.requestId||reply.stateId!==stateId)
    throw Error('回复对应的选区或版本已变动。请生成新请求。');
  if(!reply.intent)return null;
  let action=reply.intent;
  const explicit=plan(request.query,request.selection);
  // Older published drafts return only "half". Keep the direction named by the user.
  if(action.op==='half'&&action.previous===undefined&&explicit.op==='half'&&explicit.previous==='narrow')
    action={...action,previous:'narrow'};
  if(action.op==='widen'&&(!request.available.includes('widen')||action.increase!==explicit.increase))
    throw Error('回复里的放宽要求与当前选区或指定比例不一致。');
  if(!operations.includes(action.op)|| (action.op==='edit'&&!['width','length'].includes(action.axis))||
    (action.op==='pick'&&!['A','B'].includes(action.choice)))throw Error('Dify 回复中的指令无效。');
  const fields={edit:['op','axis','reduction'],widen:['op','increase'],pick:['op','choice'],half:['op','previous']};
  if(Object.keys(action).some(key=>!(fields[action.op]??['op']).includes(key)))
    throw Error('回复含有这条操作不支持的参数。请重新生成请求。');
  if(action.op==='edit'&&action.reduction===undefined&&!request.available.includes(action.axis))
    throw Error('选区当前不支持回复中的方向。');
  if(action.op==='compare'&&!request.available.some(axis=>['width','length'].includes(axis)))
    throw Error('当前没有可比较的几何方案。');
  if(explicit.op==='unknown'&&!['edit','widen','compare'].includes(action.op)&&
    !(action.op==='audit'&&request.query.trim()==='查看测量回执')&&
    !(action.op==='half'&&request.version?.current&&!request.version.pending?.length))
    throw Error('这条原话没有确认该版本操作。请重新说明要做什么。');
  if(['conflict','numeric','protected'].includes(explicit.op)||
     (explicit.op!=='unknown'&&(action.op!==explicit.op||action.axis!==explicit.axis||
      action.choice!==explicit.choice||action.reduction!==explicit.reduction||action.previous!==explicit.previous)))
    throw Error('回复与用户原话的方向、限制或比例不一致。');
  if(action.reduction!==undefined&&action.reduction!==explicit.reduction)
    throw Error('回复包含原话没有指定的比例。');
  const shapeEdit=action.op==='edit'||action.op==='compare';
  if(shapeEdit&&action.axis!=='width'&&/高度(?:不变|照旧|保持)|(?:保持|不改)高度|(?:不|别)拉长/.test(request.query))
    throw Error('该方向会改变高度。请指定横向内收。');
  if(shapeEdit&&action.axis!=='length'&&/宽度(?:不变|照旧|保持)|两侧(?:不变|照旧)|(?:保持|不改)宽度/.test(request.query))
    throw Error('该方向会改变宽度。请指定向下延伸。');
  return action;
}
