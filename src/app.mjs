import * as T from 'three';
import {OrbitControls} from './legacy/vendor/OrbitControls.js';
import {SoftwareRenderer} from './legacy/software-renderer.js';
import {asset,obj} from './assets.mjs';
import {BASE,plan,describeEdit,askDirection,region,deform,measure,transition,openSession} from './engine.mjs';
import {exportPair} from './export-pair.mjs';
import {storageKey,snapshot,restoreSession,restorePreview} from './workspace.mjs';
import {readPreview} from './link.mjs';
import {parseObj, importedAsset, projectedArea, exportImported, topBand, protectArea} from './obj-import.mjs';
import {pickSurface,partArea} from './picking.mjs';
import {chairObj} from './chair.mjs';
import {exampleCup} from './cup.mjs';
import {unpack, bindReply} from './bridge.mjs';
import {visibleProjector} from './visible.mjs';

const fixed = n=>Number(n.toFixed(6)).toString();
// The studio copies the whole code-node output, whereas chat copies its message.
export function studioReply(text){
  const invalid=()=>new Error('请复制 Dify 的完整回复，或代码节点“输出”中的整份 JSON。');
  let message=text.trim(),path;
  if(message.startsWith('{')){
    let output;
    try{output=JSON.parse(message);}catch{throw invalid();}
    if(!output||Object.keys(output).some(k=>!['path','message','body'].includes(k))||
      ('body' in output&&(output.path!=='rule'||output.body!==''))||('path' in output&&!['rule','model'].includes(output.path))||
      typeof output.message!=='string')throw invalid();
    path=output.path;message=output.message.trim();
  }
  if(!message.startsWith('BRIDGE14 '))throw invalid();
  let reply;
  try{reply=JSON.parse(message.slice('BRIDGE14 '.length));}catch{throw invalid();}
  if(!reply||typeof reply.requestId!=='string'||typeof reply.stateId!=='string'||
      Object.keys(reply).some(k=>!['requestId','stateId','route','intent','reason','trace','receipt'].includes(k))||
      (path&&reply.route!==path))throw invalid();
  if(reply.reason!==undefined&&typeof reply.reason!=='string'||
      reply.trace!==undefined&&(!Array.isArray(reply.trace)||reply.trace.some(x=>typeof x!=='string')))throw invalid();
  // These two fields are short display labels. Links and commands have no role here.
  const labels=[reply.reason??'',...(reply.trace??[])];
  if(labels.some(x=>/(?:https?:\/\/|(?:javascript|data|file):|<\/?(?:script|iframe)\b|\b(?:powershell|cmd\.exe|curl|wget|bash|Invoke-Expression)\b)/i.test(x)))throw invalid();
  return reply;
}
function processingLabel(info){
  if(!info)return '';
  if(info.channel==='local')return '本地规则';
  if(info.channel==='sketch')return '手绘轮廓';
  if(info.route==='rule')return 'Dify · 明确指令直达';
  if(info.route==='model')return 'Dify · 模型解读';
  return 'Dify · 处理方式未标记';
}
// A click can select a candidate created on an earlier turn. Keep both sources.
export function recordProcessing(state,result,intent,processing){
  if(!processing)return;
  for(const p of result.previews){
    if(intent.op==='pick'){p.selectedBy=processing;continue;}
    if((intent.op==='half'||processing.route==='model')&&state.active){
      const prior=state.active.processing??state.active.dify;
      processing.previousTurn={candidateId:state.active.id,messageId:prior?.messageId??null,requestId:prior?.requestId??null,query:prior?.query??null};
    }
    p.processing=processing;
    if(processing.channel==='studio'||processing.channel==='api')p.dify=processing;
  }
  if(intent.op==='adopt'&&result.next.revision!==state.revision){
    const version=result.next.versions.at(-1);
    version.processing=state.active.processing;
    version.selectedBy=state.active.selectedBy;
    version.acceptedBy=processing;
  }
}
function readableCheck(stats,axis){
  const locked=axis==='width'&&stats.maxY<=1e-6?'高度保持。':
    axis==='length'&&stats.maxXZ<=1e-6?'横向位置保持。':'';
  return locked+(stats.outside===0?'选区外没有点移动。':'选区外最大位移为 '+fixed(stats.outside)+' 个编辑单位。');
}
const label = s=>`形变参数（延伸 ${Number(s.length.toFixed(2))}，内收 ${Number(s.width.toFixed(2))}）`;
function imported(raw) {
  try {
    const {op,axis,reduction}=JSON.parse(raw.slice(5));
    if(op==='compare')return {op};
    if(op==='edit'&&['length','width'].includes(axis)){
      if(reduction===undefined)return {op,axis};
      if(axis==='width'&&Number.isFinite(reduction))return {op,axis,reduction};
    }
  } catch {return null;}
  return null;
}

const versionBase=(data,v)=>v.area?.basisMesh??data.originalPositions??data.positions;
export function adoptedFile(data,v,includeObj=true) {
  if(!v)return;
  const area=v.area??region(data.positions,{low:data.low,high:v.high}),base=versionBase(data,v),mesh=deform(base,area,v.shape);
  const id=`V${v.id}${v.candidateId?' · '+v.candidateId:''}`;
  const name=`${data.source?data.entry.label.replace(/\.obj$/i,''):data.key}-V${v.id}`;
  const target=area.part?.name??(area.kind==='top'?'顶部一圈':data.source?'框选局部':data.entry.target);
  const evidence={model:data.entry.label,target,version:v.id,settings:v.shape,
    basis:area.basisLabel??'原形',coordinateSpace:'网格局部坐标',selection:{low:area.low,high:area.high},
    candidateId:v.candidateId,measurements:measure(base,mesh,area),
    processing:v.processing??v.dify??null,dify:v.dify??null};
  if(v.selectedBy)evidence.selectedBy=v.selectedBy;
  if(v.acceptedBy)evidence.acceptedBy=v.acceptedBy;
  const origin=v.edit?.origin??BASE;
  const initial=deform(base,area,origin),delta=measure(initial,mesh,area,base);
  const scale=data.unit??1;
  let top=-Infinity,bottom=Infinity;
  for(let i=0;i<base.length;i+=3){
    if(area.weights ? area.weights[i/3]>0 : base[i+1]>=area.low&&base[i+1]<area.high){
      top=Math.max(top,initial[i+1]);bottom=Math.min(bottom,initial[i+1]);
    }
  }
  evidence.editMeasurement={unit:data.source?'OBJ 原始单位':'网格局部单位',originSettings:origin,
    axis:v.edit?.axis??null,widthBefore:delta.sectionBefore*scale,widthAfter:delta.sectionAfter*scale,
    reductionPercent:delta.sectionBefore>0?100*(1-delta.sectionAfter/delta.sectionBefore):null,
    selectedHeightBefore:(top-bottom)*scale,tipExtension:delta.localTipDown*scale,
    tipExtensionPercent:top>bottom?delta.localTipDown/(top-bottom)*100:null,
    outsideMax:delta.outside*scale,maxVerticalDisplacement:delta.maxY*scale,
    currentTurn:{candidateId:v.candidateId,messageId:evidence.processing?.messageId??null},
    previousTurn:evidence.processing?.previousTurn??null};
  if(area.part||area.locks?.length){
    evidence.selection.target=area.part?.name??(area.kind==='top'?'顶部一圈':'框选局部');
    evidence.selection.protected=(area.locks??[]).map(l=>({name:l.name,vertices:l.ids.length,ids:Array.from(l.ids),maxDisplacement:l.ids.reduce((m,i)=>Math.max(m,Math.hypot(...[0,1,2].map(j=>(mesh[i*3+j]-base[i*3+j])*data.unit))),0)}));
  }
  if(data.source){
    evidence.coordinateSpace='归一化编辑坐标。轴映射与还原比例见 selection';
    Object.assign(evidence.selection,{heightAxis:data.axis,widthAxis:data.xAxis,objUnitsPerEditUnit:data.unit,
      affected:Array.from(area.weights.keys()).filter(i=>area.weights[i]>0),
      evaluated:Array.from(area.evalMask.keys()).filter(i=>area.evalMask[i]>0)});
  }
  if(v.widthRequest){
    const origin=deform(base,area,v.widthRequest.origin);
    const stats=measure(origin,mesh,area,base);
    evidence.widthRequest={...v.widthRequest,sectionBefore:stats.sectionBefore,sectionAfter:stats.sectionAfter,
      measuredReductionPercent:(1-stats.sectionAfter/stats.sectionBefore)*100};
    if(v.widthRequest.requestedIncreasePercent!==undefined){
      evidence.widthRequest.measuredIncreasePercent=-evidence.widthRequest.measuredReductionPercent;
      delete evidence.widthRequest.measuredReductionPercent;
    }
  }
  const objText=includeObj?(data.source?exportImported({...data,positions:data.originalPositions??data.positions},mesh,id):obj(data,mesh,id)):undefined;
  return {name:name+'.obj',obj:objText,measurement:evidence};
}

export function mount(teeBytes) {
  const el=id=>document.getElementById(id);
  const linked=readPreview(location.hash);
  const stage=el('stage');
  const scene=new T.Scene();scene.background=new T.Color('#d5e6ef');
  let renderer;
  try {renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true});}
  catch {renderer=new SoftwareRenderer();}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));stage.append(renderer.domElement);
  const overlay=document.createElement('canvas');
  overlay.id='selection-overlay';
  overlay.setAttribute('aria-hidden','true');
  stage.append(overlay);
  const overlayCtx=overlay.getContext('2d');
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,500);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=false;controls.enablePan=false;
  scene.add(new T.HemisphereLight('#fffdfa','#aabcc9',2.4));
  const sun=new T.DirectionalLight('#fff0d9',2.7);sun.position.set(-6,10,8);scene.add(sun);
  const assets=new Map(), sessions=new Map(), chats=new Map();
  let keyNow,data,state,selection=false,span=10,downAt=null;
  let lastSaved=null,pickMode='';
  let undoPoint=null;
  function remember(){
    undoPoint={positions:data.positions,area:data.area,locks:data.locks,state,receipt};
  }
  let draft=null, drag=null, stateRevision=0, packet=null, receipt=null, previewSequence=0;
  let activeTurn=null, retryDraft=null;
  const runId=crypto.randomUUID?.().slice(0,8)??Date.now().toString(36);
  const currentStateId=()=>runId+'.'+stateRevision;
  let comparisonView='current';
  const originMeasures=new WeakMap();
  const revised=p=>p?.origin&&p.base&&(p.origin.width!==p.base.width||p.origin.length!==p.base.length);
  function clearRetryDraft(){
    if(retryDraft&&el('request').value===retryDraft.query)el('request').value='';
    retryDraft=null;
  }
  const changed=()=>{
    leaveComparison();stateRevision++;packet=null;el('packet').value='';el('cloud-reply').value='';
    clearRetryDraft();
    if(!activeTurn?.applying)activeTurn=null;
  };
  function syncChatButtons(){
    const waiting=!!activeTurn,canEdit=!!data.area&&!draft&&!pickMode&&!selection&&comparisonView==='current';
    const selectedVersion=state.versions.find(v=>v.id===state.revision);
    const adoptedHere=!!state.active?.id&&selectedVersion?.candidateId===state.active.id&&
      (!data.area?.weights||selectedVersion?.area===data.area);
    el('request').disabled=!canEdit;
    el('request').placeholder=comparisonView!=='current'?'返回修改后才可继续':!canEdit?'请先在模型上选定部位':
      data.area?.kind==='top'?'杯口有点小，能不能放宽一点？':data.area?.part?'只把这里改细一点':'这里再尖一点，但别动周围';
    for(const key of ['fit','copy-packet','paste-reply','make-packet','use-reply'])el(key).disabled=waiting||!canEdit;
    el('send').disabled=waiting||!canEdit;
    el('send').textContent=waiting?'等待回复…':'发送';
    el('form').setAttribute('aria-busy',String(waiting));
    el('go-chat').hidden=!canEdit||!!linked;
    el('example').disabled=waiting||!canEdit;
    el('adopt').disabled=waiting||!canEdit||!state.active||!!state.trial||adoptedHere;
    el('adopt').textContent=adoptedHere?'已采用 V'+state.revision:'采用当前预览';
    el('half').disabled=waiting||!canEdit||!state.active||!!state.trial;
    for(const btn of el('cards').querySelectorAll('button'))btn.disabled=waiting||!canEdit;
  }
  function visibleMesh(){
    return data.area&&(state.current.length||state.current.width)
      ?deform(data.positions,data.area,state.current):data.positions;
  }
  function comparisonBase(){
    if(!data.area||draft||drag||pickMode||selection||state.trial)return null;
    return state.active?.base??(linked&&linked.mode!=='compare'?linked.basis:null);
  }
  function updateComparison(){
    const enabled=!!comparisonBase(),p=state.active,extra=!!(enabled&&revised(p));
    if(!enabled)comparisonView='current';
    const previous=comparisonView==='base',origin=comparisonView==='origin';
    el('preview-tools').hidden=!enabled;
    el('round-origin').hidden=!extra;
    el('round-origin').disabled=!!activeTurn;
    el('round-origin').textContent=origin?'看修改后':'看本轮起点';
    el('round-origin').setAttribute('aria-pressed',String(origin));
    el('before-after').disabled=!enabled||!!activeTurn;
    el('before-after').textContent=previous?'看修改后':extra?'看上一步':'看修改前';
    el('before-after').setAttribute('aria-pressed',String(previous));
    for(const id of ['plain-check','details-measure','versions'])el(id).hidden=previous||origin;
    let message=origin?'本轮起点':previous?(extra?'上一步':'修改前'):'修改后';
    if(enabled&&p?.stats){
      const s=previewMeasurement(p),unit=data.unit??1;
      const width=origin?s.sectionBefore:previous?p.stats.sectionBefore:s.sectionAfter;
      message+=p.axis==='length'?' · 最低点下移 '+fixed((origin?0:previous?s.localTipDown-p.stats.localTipDown:s.localTipDown)*unit)
        :' · '+(data.xAxis??'X')+' 宽 '+fixed(width*unit);
    }
    el('comparison-label').textContent=enabled?message+(previous||origin?' · 点“看修改后”继续':''):'';
  }
  function leaveComparison(){
    if(comparisonView==='current')return;
    comparisonView='current';showMesh(visibleMesh());updateComparison();syncChatButtons();
  }
  function persist(){
    if(data.source){sessions.set(keyNow,state);el('save-status').textContent='导入模型的版本保存在本页。关闭前可导出采用版。';return;}
    const saved=snapshot(state,data.area.high);
    sessions.set(keyNow,saved);
    try{
      const key=storageKey+'.'+keyNow;
      if(localStorage.getItem(key)!==lastSaved)throw Error('另一个标签页已保存。刷新后可接上其记录。');
      const value=JSON.stringify(saved);
      localStorage.setItem(key,value);
      lastSaved=value;
      el('save-status').textContent='已保存到当前浏览器';
    } catch(e){el('save-status').textContent=e.message.startsWith('另一个')?e.message:'浏览器无法保存，关闭前请导出采用版。';}
  }
  function showMesh(positions) {
    const geo=data.target.geometry;geo.attributes.position.array.set(positions);geo.attributes.position.needsUpdate=true;
    geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
    render();
  }
  const projected=new T.Vector3();
  let displayedArea=null,editableDots=[];
  function onScreen(positions,i){
    projected.fromArray(positions,i).applyMatrix4(data.target.matrixWorld).project(camera);
    return {x:(projected.x+1)*overlay.width/2,y:(1-projected.y)*overlay.height/2,z:projected.z};
  }
  function drawSelection(){
    overlayCtx.clearRect(0,0,overlay.width,overlay.height);
    if(!data)return;
    if(drag){
      const {left,right,top,bottom}=drag;
      overlayCtx.fillStyle='rgba(213,107,25,.12)';
      overlayCtx.strokeStyle='#ae4b07';overlayCtx.lineWidth=2;
      overlayCtx.fillRect(left,top,right-left,bottom-top);
      overlayCtx.strokeRect(left,top,right-left,bottom-top);
      return;
    }
    if(!el('selection-visible').checked)return;
    const coords=data.target.geometry.attributes.position.array;
    overlayCtx.fillStyle='#0074ab';
    const locks=data.locks??[],lockStride=Math.max(1,Math.ceil(locks.reduce((n,l)=>n+l.ids.length,0)/3500));
    for(const lock of locks)for(let j=0;j<lock.ids.length;j+=lockStride){
      const {x,y}=onScreen(coords,lock.ids[j]*3);overlayCtx.fillRect(x-2,y-2,4,4);
    }
    if(!data.area)return;
    overlayCtx.fillStyle='#d36b19';
    if(displayedArea!==data.area){
      displayedArea=data.area;editableDots=[];
      const stride=Math.max(1,Math.ceil((data.area.affected??coords.length/3)/3500));
      let count=0;
      for(let i=0;i<coords.length;i+=3){
        const selected=data.area.weights?data.area.weights[i/3]>0:
          data.positions[i+1]>=data.area.low&&data.positions[i+1]<data.area.high;
        if(selected&&count++%stride===0)editableDots.push(i);
      }
    }
    for(const offset of editableDots){
      const {x,y}=onScreen(coords,offset);
      overlayCtx.fillRect(x-1.3,y-1.3,2.6,2.6);
    }
  }
  function render(){renderer.render(scene,camera);drawSelection();}
  controls.addEventListener('change',render);
  let captureFrame=0;
  function refreshCandidateViews(){
    if(captureFrame||!state?.trial||el('cards').hidden)return;
    captureFrame=requestAnimationFrame(()=>{
      captureFrame=0;
      const images=el('cards').querySelectorAll('img');
      if(el('cards').hidden||!state?.trial||images.length!==state.trial.length+1)return;
      const current=visibleMesh();
      const crop=candidateCrop([current,...state.trial.map(p=>p.mesh)]);
      images[0].src=capture(current,crop);
      state.trial.forEach((candidate,i)=>{images[i+1].src=capture(candidate.mesh,crop);});
      showMesh(current);
    });
  }
  controls.addEventListener('end',refreshCandidateViews);
  function frame(inDetail) {
    if(inDetail&&data.source&&data.area?.weights){
      const bounds=new T.Box3(),point=new T.Vector3();
      const coords=data.target.geometry.attributes.position.array;
      for(let i=0;i<data.area.weights.length;i++){
        if(data.area.weights[i]>0)bounds.expandByPoint(point.fromArray(coords,i*3).applyMatrix4(data.target.matrixWorld));
      }
      if(!bounds.isEmpty()){
        const center=bounds.getCenter(new T.Vector3());
        // The bounding sphere fits in both dimensions even after an orbit.
        const diameter=bounds.getSize(new T.Vector3()).length();
        const w=stage.clientWidth,h=stage.clientHeight;
        span=Math.max(.025,diameter)*1.18*Math.max(1,h/w)/Math.max(1,.85*h/w);
        const offset=camera.position.clone().sub(controls.target);
        camera.zoom=1;controls.target.copy(center);camera.position.copy(center).add(offset);
        controls.update();resize();return;
      }
    }
    const bounds = new T.Box3().setFromObject(inDetail?data.target:data.root);
    const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
    span=Math.max(size.x,size.y,size.z)*(inDetail?.91:1.23);
    if(inDetail&&!data.source){center.y=data.low+(data.area?.high-data.low||data.entry.band)*.5;span=Math.max(data.entry.band*3.2,size.x*.6);}
    const direction=keyNow==='cup'?new T.Vector3(.18,.55,1):data.source?new T.Vector3(0,0,1):new T.Vector3(.22,.10,1);
    camera.zoom=1;controls.target.copy(center);camera.position.copy(center).addScaledVector(direction,span*2);controls.update();resize();
  }
  function resize(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h)return;const visible=Math.max(span,span*.85*h/w);camera.left=-visible*w/h/2;camera.right=-camera.left;camera.top=visible/2;camera.bottom=-camera.top;camera.updateProjectionMatrix();renderer.setSize(w,h);overlay.width=w;overlay.height=h;overlay.style.width=w+'px';overlay.style.height=h+'px';render();refreshCandidateViews();}
  new ResizeObserver(()=>data&&resize()).observe(stage);
  function status(note){
    updateComparison();
    el('workspace').dataset.comparing=String(!!state.trial);
    el('feedback').textContent=note;
    const currentVersion=state.versions.find(v=>v.candidateId&&v.candidateId===state.active?.id);
    el('versions').textContent=linked
      ? `Dify ${linked.mode==='adopted'?`已采用 V${linked.revision}`:'当前预览'} · ${label(state.current)}`
      : `${state.trial?'正在比较两种改法':currentVersion?'正在看 V'+currentVersion.id:state.active?'正在看试改预览':data.area?.basisLabel?'从'+data.area.basisLabel+'继续':'正在看原形'} · ${state.revision?'导出采用版 V'+state.revision:'采用后就能下载'}`;
    el('export').textContent=state.revision?'导出 V'+state.revision+' · OBJ':'导出 OBJ';
    el('export').disabled=el('restore').disabled=el('report').disabled=state.revision===0;
    el('bundle').disabled=state.revision===0;
    el('file-tools').hidden=!state.revision;
    el('file-reminder').hidden=!data.source||!state.revision||!!linked;
    el('undo').disabled=!undoPoint||!!draft;
    el('save-local').disabled=saving||state.revision===0;
    syncChatButtons();
    el('select').disabled=!!draft;
    const shown=state.trial?.[0]??state.active;
    const source=processingLabel(shown?.processing??shown?.dify);
    const check=state.trial?(data.source?'三张图放大同一选区，角度和比例相同。':'三张图使用同一个角度。'):state.active
      ?readableCheck(state.active.stats,state.active.axis):'';
    el('plain-check').textContent=[source,check].filter(Boolean).join('　');
    el('view-hint').textContent=draft?'确认哪一面朝上，再点选部位':
      pickMode==='lock'?'点要保护的表面，可连续点多处':pickMode==='edit'?'在模型上点要修改的表面':
      selection?(data.source?'拖出方框选择范围，Esc 取消':'点底部区域的上边缘，Esc 取消'):!data.area?'点“点要改的地方”，再点模型':'拖动旋转，滚轮缩放';
    el('focus').disabled=data.source&&!data.area;
    const list=el('history');list.replaceChildren();
    for(const v of [...state.versions].reverse()){
      const row=document.createElement('li'),name=document.createElement('span'),action=document.createElement('button');
      name.textContent='V'+v.id+' · '+(v.summary||'已保存的造型')+(v.id===state.revision?'（当前采用）':'');
      name.title=v.candidateId||'';
      action.type='button';action.textContent=`从 V${v.id} 继续`;action.onclick=()=>restoreVersion(v);
      row.append(name,action);list.append(row);
    }
    el('history-empty').hidden=!!state.versions.length;
  }
  function measureText(s){const unit=data.unit??1;return `变化顶点 ${s.changed} · 整体高度变化 ${fixed((s.heightAfter-s.heightBefore)*unit)} · 选区竖向最大位移 ${fixed(s.maxY*unit)} · 评估区 ${data.xAxis??'X'} 宽 ${fixed(s.sectionBefore*unit)} → ${fixed(s.sectionAfter*unit)} · 区外最大位移 ${fixed(s.outside*unit)}`;}
  function areaLabel(){
    el('area').textContent=data.source ? (data.area?`高度轴 ${data.axis} · 宽度轴 ${data.xAxis} · 橙点为 ${data.area.affected} 个可变顶点`:`高度轴 ${data.axis} · 请点选要改的地方`) :
      `编辑区域　${data.entry.target}，底部 ${fixed(data.area.high-data.low)} 个模型单位`;
    el('select').textContent=data.source?(data.area?'调整框选':'框选局部'):'重新点选底部范围';
    el('pick-tools').hidden=!data.source||!!draft||!!linked;
    el('pick-settings').hidden=el('pick-tools').hidden;
    el('pick-edit').setAttribute('aria-pressed',String(pickMode==='edit'));
    el('pick-lock').setAttribute('aria-pressed',String(pickMode==='lock'));
    el('pick-lock').textContent=pickMode==='lock'?'完成保护选择':'点要保护的地方';
    const areaName=targetName();
    el('pick-note').textContent='橙色要改 · '+areaName+(data.area?'（'+data.area.affected+' 个顶点）':'')+'　蓝色保护 · '+((data.locks??[]).map(l=>partName(l)+'（'+l.ids.length+' 点）').join('、')||'尚未指定');
    const part=data.area?.part;
    el('name-tools').hidden=part?.componentId==null;
    el('part-name').value=part?data.partNames?.get(part.componentId)??'':'';
    el('lock-list').replaceChildren();
    for(const lock of data.locks??[]){
      const remove=document.createElement('button');
      remove.type='button';remove.textContent='解除 '+partName(lock);
      remove.onclick=()=>{
        try{updateLocks(data.locks.filter(item=>item!==lock),visibleMesh(),pickMode);status('已解除'+partName(lock)+'的保护。');}
        catch(error){status(error.message);}
      };
      el('lock-list').append(remove);
    }
    el('pick-clear').hidden=!data.locks?.length;
    el('select').disabled=!!draft;
    el('selection-toggle').hidden=!!linked||(!data.area&&!data.locks?.length);
    el('depth-tools').hidden=!data.source||!!draft;
    el('top-band').hidden=!data.source||!!draft;
    if(data.area?.kind==='top')el('area').textContent='橙点是模型最上方四分之一。最上沿改得最多，往下逐渐减弱。转动看看范围。';
    el('example').textContent=data.area?.kind==='top'?'试试“这里放宽 8%”':'试试“这里再尖一点”';
    el('request').placeholder=data.area?.kind==='top'?'杯口有点小，能不能放宽一点？':data.area?.part?'只把这里改细一点':'这里再尖一点，但别动周围';
  }
  function selectArea(high){return region(data.positions,{low:data.low,high});}
  function previousView(view){
    if(!view){frame(false);return;}
    controls.target.fromArray(view.target);camera.position.fromArray(view.position);
    span=view.span;camera.zoom=view.zoom;el('selection-visible').checked=view.markers;
    controls.update();resize();
  }
  function load(key){
    clearRetryDraft();
    if(keyNow&&key!==keyNow&&assets.has(keyNow)){
      const view={position:camera.position.toArray(),target:controls.target.toArray(),span,zoom:camera.zoom,markers:el('selection-visible').checked};
      chats.set(keyNow,{conversation,chatUser,receipt,input:el('request').value,rows:Array.from(el('chat-log').children),view,undoPoint});
    }
    const chat=key!==keyNow?chats.get(key):null;
    undoPoint=chat?.undoPoint??null;
    conversation=chat?.conversation??'';chatUser=chat?.chatUser??crypto.randomUUID();
    el('chat-log').replaceChildren(...(chat?.rows??[]));
    el('request').value=chat?.input??'';el('saved-file').textContent='';
    changed();receipt=chat?.receipt??null;
    if(data)scene.remove(data.root);
    if(!assets.has(key)&&key==='chair')assets.set(key,importedAsset(parseObj(chairObj()),'前后腿重叠的椅子',key,'+Y'));
    if(!assets.has(key)&&key==='cup'){
      const cup=importedAsset(parseObj(exampleCup().obj),'带把手的杯子',key,'+Y');
      cup.area=topBand(cup.positions);assets.set(key,cup);
    }
    if(!assets.has(key))assets.set(key,asset(key,teeBytes));
    keyNow=key;data=assets.get(key);data.key=key;pickMode='';
    if(!chat?.view)el('selection-visible').checked=true;
    el('axis-tools').hidden=!draft;
    if(data.source){
      data.originalPositions??=data.positions;
      state=sessions.get(key)??openSession();
      selection=false;drag=null;controls.enabled=true;el('select').setAttribute('aria-pressed','false');
      scene.add(data.root);el('model-title').textContent=data.entry.label;
      areaLabel();el('cards').hidden=true;el('evidence').textContent='';
      previousView(chat?.view);
      showMesh(visibleMesh());
      if(state.trial){cards(state.trial);showComparison(state.trial);}
      else if(state.active)el('evidence').textContent=measureText(previewMeasurement(state.active));
      el('save-status').textContent='这个模型的编辑历史保存在当前页。关闭前可导出采用版。';
      status(state.trial?'已找回上次的两种预览。请点选 A 或 B。':state.active?'已恢复上次查看的造型。':data.area?.kind==='top'?'顶部已选好。说“放宽一点”，看一眼杯口的变化。':data.area?'当前选中'+targetName()+'，可以直接输入想怎么改。':'先点「点要改的地方」，再点模型。需要保护其他部位时，再点「点要保护的地方」。');
      return;
    }
    // Built-in scenes may have been edited in a second tab since the view was last open.
    undoPoint=null;
    let saved=sessions.get(key); lastSaved=null;
    try{
      lastSaved=linked?null:localStorage.getItem(storageKey+'.'+key);
      if(lastSaved!==null)saved=JSON.parse(lastSaved);
      el('save-status').textContent=saved?'已从当前浏览器恢复':'版本会保存到当前浏览器';
    }catch{el('save-status').textContent='无法读取浏览器记录，当前可继续编辑。';}
    try{data.area=selectArea(saved?.high??data.low+data.entry.band);state=restoreSession(saved,data);}
    catch{data.area=selectArea(data.low+data.entry.band);state=restoreSession(null,data);saved=null;}
    selection=false;drag=null;controls.enabled=true;el('select').setAttribute('aria-pressed','false');
    scene.add(data.root);el('model-title').textContent=data.entry.label;
    areaLabel();
    el('cards').hidden=true;el('cards').replaceChildren();el('evidence').textContent='';
    status(saved?'已找回上次在这个浏览器里改到的地方。':`已选好${data.entry.target}。先说“这里再尖一点”，或点下方示例。`);previousView(chat?.view);
    showMesh(deform(data.positions,data.area,state.current));
    if(state.trial){if(!chat?.view)frame(true);cards(state.trial);showComparison(state.trial);}
    else if(state.active)el('evidence').textContent=measureText(previewMeasurement(state.active));
    else if(saved)currentEvidence();
  }
  const thumbnail=document.createElement('canvas'),thumbnailCtx=thumbnail.getContext('2d');
  // All three images use one window, computed from the union of their selected points.
  // Fitting each result separately would hide a change in length or width.
  function candidateCrop(meshes){
    const weights=data.area?.weights,sw=overlay.width,sh=overlay.height;
    if(!data.source||!weights||!sw||!sh)return null;
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(let i=0;i<weights.length;i++){
      if(!weights[i])continue;
      for(const mesh of meshes){
        const {x,y}=onScreen(mesh,i*3);
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
    }
    if(right<0||left>sw||bottom<0||top>sh)return null;
    const aspect=1.55;
    const h=Math.min(sh,sw/aspect,Math.max(sh*.16,(bottom-top)*1.3,(right-left)*1.3/aspect));
    const w=h*aspect;
    return {x:Math.max(0,Math.min((left+right-w)/2,sw-w)),y:Math.max(0,Math.min((top+bottom-h)/2,sh-h)),w,h};
  }
  function capture(positions,crop){
    showMesh(positions);
    const full=renderer.domElement,scaleX=full.width/overlay.width,scaleY=full.height/overlay.height;
    const sx=crop?crop.x*scaleX:0,sy=crop?crop.y*scaleY:0;
    const sw=crop?crop.w*scaleX:full.width,sh=crop?crop.h*scaleY:full.height;
    const w=Math.max(1,Math.min(520,Math.round(sw))),h=Math.max(1,Math.round(w*sh/sw));
    if(thumbnail.width!==w||thumbnail.height!==h){thumbnail.width=w;thumbnail.height=h;}
    thumbnailCtx.drawImage(full,sx,sy,sw,sh,0,0,w,h);
    return thumbnail.toDataURL('image/png');
  }
  function cards(previews){
    const box=el('cards');box.replaceChildren();box.hidden=false;
    const options=[{lbl:'当前形状',mesh:deform(data.positions,data.area,state.current)},...previews];
    const crop=candidateCrop(options.map(p=>p.mesh));
    for(const [i,p] of options.entries()){
      const fig=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption');
      img.src=capture(p.mesh,crop);img.alt=p.lbl;caption.textContent=p.lbl;if(p.id)caption.title=p.id;fig.append(img,caption);
      if(i&&!linked){const b=document.createElement('button');const choice=i===1?'A':'B';
        b.textContent=i===1?'选 A，向下拉长':'选 B，两边收窄';b.onclick=()=>say('选 '+choice);
        img.classList.add('selectable');img.onclick=()=>b.click();fig.append(b);}
      box.append(fig);
    }
    showMesh(options[0].mesh);
  }
  function showComparison(previews){el('evidence').textContent=previews.map(p=>`${p.lbl}：${measureText(p.stats)}`).join('　｜　');}
  function currentEvidence(){
    el('evidence').textContent=measureText(state.active?previewMeasurement(state.active):
      measure(data.positions,deform(data.positions,data.area,state.current),data.area));
  }
  function previewMeasurement(p){
    if(!revised(p))return p.stats;
    const old=originMeasures.get(p);
    if(old?.area===data.area&&old?.mesh===p.mesh)return old.stats;
    const stats=measure(deform(data.positions,data.area,p.origin),p.mesh,data.area,data.positions);
    originMeasures.set(p,{area:data.area,mesh:p.mesh,stats});
    return stats;
  }
  function restoreVersion(version){
    try{
      data.positions=versionBase(data,version);
      data.area=version.area??selectArea(version.high);data.locks=data.area.locks??[];pickMode='';selection=false;controls.enabled=true;
      el('select').setAttribute('aria-pressed','false');
      const active=version.edit?restorePreview(version.edit,data):null;
      undoPoint=null;
      if(active)Object.assign(active,{processing:version.processing,dify:version.dify,selectedBy:version.selectedBy});
      state={...state,current:{...version.shape},adopted:{...version.shape},revision:version.id,trial:null,active};
      changed();receipt=null;
      el('cards').hidden=true;areaLabel();showMesh(deform(data.positions,data.area,state.current));currentEvidence();persist();
      status(`已回到 V${version.id}。继续修改和导出都从这一版开始。`);
    }catch(e){status(`无法恢复此版本：${e.message}`);}
  }
  function act(intent,processing,staged){
    try {
      if(intent.op==='viewAdopted'){
        const version=adopted();
        if(version)restoreVersion(version);
        else status('当前尚未采用任何方案。');
        return false;
      }
      if(!data.area){status('请先确认高度轴并在视图中框选局部。');return false;}
      if(intent.op==='details'){
        const context=makeRequest(processing.query);
        status(describeEdit(context,intent));return false;
      }
      if(intent.op==='unknown'){
        status(askDirection(makeRequest(processing.query)));return false;
      }
      if(intent.op==='edit'||intent.op==='compare'){
        selection=false;
        el('select').setAttribute('aria-pressed',String(selection));
        controls.enabled=true;
        if(selection)frame(true);
      }
      if(intent.op==='sketch')el('sketch').open=true;
      const result=staged??transition(state,intent,data);
      for(const p of result.previews)if(!p.id)p.id=`${runId}-P${++previewSequence}`;
      recordProcessing(state,result,intent,processing);
      if(state.active&&result.next.revision!==state.revision&&intent.op==='adopt'){
        const s=previewMeasurement(state.active),u=data.unit??1;
        result.next.versions.at(-1).summary=targetName()+' · '+(state.active.axis==='length'?
          '最低点下移 '+fixed(s.localTipDown*u):'宽 '+fixed(s.sectionBefore*u)+' → '+fixed(s.sectionAfter*u));
      }
      if(result.next!==state){
        if(intent.op==='adopt')undoPoint=null;
        else remember();
        state=result.next;changed();persist();
      }
      const p=result.previews[0];
      const target=targetName();
      const movement=intent.op==='half'?'将上次改动减半':p?.axis==='length'?'向下延伸':Number.isFinite(p?.increase)?'横向放宽':'横向收窄';
      const actionText=result.previews.length===1&&['edit','widen','half'].includes(intent.op)?target+'：'+movement+'。':'';
      let previewNote=result.note;
      if(actionText&&p.axis==='width'){
        const s=previewMeasurement(p),unit=data.unit??1;
        const change=s.sectionBefore?(s.sectionAfter/s.sectionBefore-1)*100:0;
        const percentage='，比本轮起点'+(change>0?'宽':'窄')+' '+Number(Math.abs(change).toFixed(3))+'%';
        previewNote='实测宽度 '+fixed(s.sectionBefore*unit)+' → '+fixed(s.sectionAfter*unit)+percentage+'。点“'+(revised(p)?'看本轮起点':'看修改前')+'”对比，满意再说“采用”。';
      }
      status(actionText+previewNote);
      if(result.previews.length===2){if(!data.source)frame(true);cards(result.previews);showComparison(result.previews);}
      else if(result.previews.length===1){
        const p=result.previews[0];
        el('cards').hidden=true;showMesh(p.mesh);el('evidence').textContent=measureText(previewMeasurement(p));
      }
      if(result.previews.length)receipt={candidates:result.previews.map(p=>({id:p.id,axis:p.axis,stats:previewMeasurement(p),
        requestedReductionPercent:p.reduction,requestedIncreasePercent:p.increase})),adopted:adopted()?.candidateId??null,note:result.note};
      return !!result.previews.length;
    } catch(e){status(`检查未通过：${e.message} 已采用版可继续使用。`);}
  }
  el('model').onchange=()=>{
    uploadSequence++;
    const key=el('model').value;
    if(draft){dropDraft();el('obj-file').value='';}
    load(key);
    try{if(!data.source)localStorage.setItem(storageKey+'.model',key);}catch{}
  };
  let uploadSequence=0;
  function releaseDraftAsset(key){
    const old=assets.get(key);
    if(!old)return;
    old.target.geometry.dispose();old.target.material.dispose();assets.delete(key);
  }
  function dropDraft(){
    if(!draft)return;
    releaseDraftAsset(draft.key);sessions.delete(draft.key);chats.delete(draft.key);
    Array.from(el('model').options).find(o=>o.value===draft.key)?.remove();
    draft=null;
  }
  function renderDirection(){
    if(!draft)return;
    const axis=el('height-axis').value;
    const next=importedAsset(draft.source,draft.name,draft.key,axis);
    releaseDraftAsset(draft.key);assets.set(draft.key,next);
    load(draft.key);el('model').value=draft.key;
    status('看看右边的模型。摆放合适就点“摆正了，点要改的地方”。');
  }
  el('obj-file').onchange=async e=>{
    const file=e.target.files[0];if(!file)return;
    const token=++uploadSequence;
    try{
      if(!/\.obj$/i.test(file.name)||file.size>12*1024*1024)throw Error('请选择不超过 12 MiB 的 OBJ。');
      const source=parseObj(await file.text());
      if(token!==uploadSequence)return;
      const previous=draft?.previous??keyNow;
      dropDraft();
      draft={source,name:file.name,key:`obj-${++previewSequence}`,previous};
      el('model').add(new Option(draft.name,draft.key));el('height-axis').value='+Y';
      renderDirection();
    }catch(error){if(token===uploadSequence){e.target.value='';status(error.message);}}
  };
  el('height-axis').onchange=renderDirection;
  el('turn-axis').onclick=()=>{const f=el('height-axis'),v=f.value;f.value=v[0]+({X:'Y',Y:'Z',Z:'X'})[v[1]];renderDirection();};
  el('flip-axis').onclick=()=>{const f=el('height-axis');f.value=(f.value[0]==='+'?'-':'+')+f.value[1];renderDirection();};
  el('cancel-upload').onclick=()=>{if(!draft)return;const previous=draft.previous;dropDraft();el('obj-file').value='';el('model').value=previous;load(previous);};
  el('confirm-axis').onclick=()=>{
    if(!draft)return;
    draft=null;el('axis-tools').hidden=true;el('obj-file').value='';
    setPick('edit');
  };
  el('focus').onclick=()=>frame(true);el('whole').onclick=()=>frame(false);
  el('go-chat').onclick=()=>el('request').focus();
  function toggleComparison(which){
    const base=comparisonBase();
    if(!base||activeTurn)return;
    comparisonView=comparisonView===which?'current':which;
    const shape=comparisonView==='origin'?state.active.origin:base;
    showMesh(comparisonView==='current'?visibleMesh():deform(data.positions,data.area,shape));
    updateComparison();syncChatButtons();
  }
  el('before-after').onclick=()=>toggleComparison('base');
  el('round-origin').onclick=()=>toggleComparison('origin');
  el('top-band').onclick=()=>{
    pickMode='';if(!data.source||draft)return;
    try{
      const shown=visibleMesh(),locks=data.locks??[];installArea(protectArea(shown,topBand(shown),locks),locks,shown);
      status('已选中当前造型的顶部一圈。可转动模型检查橙点。');
    }catch(error){status(error.message);}
  };
  el('selection-visible').onchange=drawSelection;
  el('select').onclick=()=>{
    changed();pickMode='';areaLabel();selection=!selection;el('select').setAttribute('aria-pressed',String(selection));
    controls.enabled=!selection||!data.source;
    if(selection&&!data.source)frame(true);
    status(selection?(data.source?'拖框选择局部。按所选范围取点，橙点显示实际作用范围。':'请点底部区域的上边缘。新选区从原形编辑，已采用版保留。'):'已取消选区操作。');
  };
  function setPick(mode){
    if(!data.source||draft)return;
    if(pickMode===mode){pickMode='';controls.enabled=true;areaLabel();status('已退出点选，可以拖动模型。');return;}
    changed();pickMode=mode;selection=false;drag=null;controls.enabled=false;
    el('select').setAttribute('aria-pressed','false');areaLabel();
    status(mode==='edit'?'在画面上点要改的部位。再按一次按钮可以取消点选。':'依次点要保护的部位。选好后点“完成保护选择”，即可转动模型或继续聊天。');
  }
  function installArea(area,locks,shown,mode=''){
    remember();
    const version=state.versions.find(v=>v.candidateId&&v.candidateId===state.active?.id);
    const basisLabel=version?'V'+version.id:state.active?'上次试改预览':data.area?.basisLabel??'原形';
    if(area){area.basisMesh=shown;area.basisLabel=basisLabel;}
    data.positions=shown;data.area=area;data.locks=locks;pickMode=mode;selection=false;drag=null;controls.enabled=!mode;
    el('select').setAttribute('aria-pressed','false');
    state={...state,current:{...BASE},active:null,trial:null};
    el('cards').hidden=true;el('evidence').textContent='';el('selection-visible').checked=true;
    changed();receipt=null;areaLabel();showMesh(data.positions);persist();
  }
  function updateLocks(locks,shown,mode=''){
    const previous=data.area,part=previous?.part;
    if(!previous){installArea(null,locks,shown,mode);return;}
    const updated=coords=>part?partArea(coords,part,locks):protectArea(coords,previous,locks);
    const next=updated(data.positions);
    if(next.weights.some((weight,i)=>weight!==previous.weights[i])){
      installArea(updated(shown),locks,shown,mode);return;
    }
    // Same mesh, basis and editable vertices. Existing previews remain valid.
    remember();
    data.area={...previous,locks:[...locks]};data.locks=locks;
    pickMode=mode;controls.enabled=!mode;selection=false;drag=null;
    changed();areaLabel();showMesh(visibleMesh());persist();
  }
  el('pick-edit').onclick=()=>setPick('edit');el('pick-lock').onclick=()=>setPick('lock');
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.isComposing||(!pickMode&&!selection))return;
    e.preventDefault();pickMode='';selection=false;drag=null;downAt=null;controls.enabled=true;
    el('select').setAttribute('aria-pressed','false');areaLabel();render();status('已退出选区工具，可以转动模型。');
  });
  el('name-form').onsubmit=e=>{
    e.preventDefault();
    const part=data.area?.part;
    if(part?.componentId==null)return;
    const alias=el('part-name').value.trim();
    if(alias&&!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,23}$/u.test(alias)){status('部件名可用中英文、数字、空格、短横线或下划线，最多 24 个字。');return;}
    const names=data.partNames??=new Map();
    if(alias===(names.get(part.componentId)??'')){status('当前部件名称为'+partName(part,true)+'。');return;}
    const taken=alias&&[...data.surfaceIndex.groups].some(([id,ids])=>id!==part.componentId&&
      [names.get(id),data.source.faceNames[id]||'部件 '+(ids[0]+1)].includes(alias));
    if(taken){status('模型里已有同名部件，请换一个名称。');return;}
    if(alias)names.set(part.componentId,alias);else names.delete(part.componentId);
    const refreshName=p=>({...p,baseName:partName(p,true),name:partName(p)});
    const locks=(data.locks??[]).map(refreshName);
    data.area={...data.area,part:refreshName(part),locks};data.locks=locks;
    changed();areaLabel();persist();status('当前选中'+targetName()+'。下一句可以直接用这个名字。');
  };
  el('pick-clear').onclick=()=>{
    try{updateLocks([],visibleMesh());status('已清除点选保护。');}
    catch(error){status(error.message);}
  };
  el('pick-radius').oninput=()=>{el('radius-readout').textContent=el('pick-radius').value+'%';};
  const pointer=e=>{const rect=stage.getBoundingClientRect();return [e.clientX-rect.left,e.clientY-rect.top];};
  function selectionBox(e){
    const [x,y]=pointer(e);
    return {left:Math.min(downAt[0],x),right:Math.max(downAt[0],x),top:Math.min(downAt[1],y),bottom:Math.max(downAt[1],y)};
  }
  renderer.domElement.addEventListener('pointerdown',e=>{
    downAt=[e.clientX,e.clientY];
    if(selection&&data.source){downAt=pointer(e);renderer.domElement.setPointerCapture(e.pointerId);drag=selectionBox(e);drawSelection();}
  });
  renderer.domElement.addEventListener('pointermove',e=>{if(drag){drag=selectionBox(e);drawSelection();}});
  renderer.domElement.addEventListener('pointercancel',()=>{drag=null;drawSelection();});
  renderer.domElement.addEventListener('pointerup',e=>{
    if(pickMode && data.source && downAt){
      if(Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>6)return;
      const [x,y]=pointer(e),ray=new T.Raycaster();
      ray.setFromCamera(new T.Vector2(x/stage.clientWidth*2-1,1-y/stage.clientHeight*2),camera);
      const hit=ray.intersectObject(data.target)[0];
      if(!hit){status('没有点中模型。请点在能看见的表面。');return;}
      try{
        const shown=visibleMesh();
        const pickData={...data,positions:shown};
        const p=pickSurface(pickData,hit.faceIndex,data.target.worldToLocal(hit.point.clone()),Number(el('pick-radius').value)/100,el('pick-kind').value);
        data.surfaceIndex=pickData.surfaceIndex;
        const locking=pickMode==='lock',locks=[...(data.locks??[])],target=locking?data.area?.part:p;
        if(locking&&locks.some(l=>l.ids.length===p.ids.length&&l.ids.every((id,j)=>id===p.ids[j]))){
          status('这处已经受到保护。可继续点其他部位，或点“完成保护选择”。');return;
        }
        if(locking)locks.push(p);
        if(locking)updateLocks(locks,shown,'lock');
        else if(target.name===data.area?.part?.name&&target.ids.length===data.area.part.ids.length&&target.ids.every((id,i)=>id===data.area.part.ids[i]&&(target.strength?.[i]??1)===(data.area.part.strength?.[i]??1))){
          pickMode='';controls.enabled=true;areaLabel();status('这块已经选好，可以接着修改。');return;
        }else installArea(partArea(shown,target,locks),locks,shown);
        status(locking?'已保护 '+locks.length+' 处。继续点下一处，或点“完成保护选择”。':'已选中 '+p.name+'。可以点保护区，或输入想怎么改。');
      }catch(error){status(error.message);}
      return;
    }
    if(drag){
      const box=selectionBox(e);drag=null;
      try{
        if(box.right-box.left<8||box.bottom-box.top<8)throw Error('框选太小，请拖出一个能覆盖多层顶点的范围。');
        const shown=visibleMesh();
        const project=el('depth-mode').value==='visible'
          ?visibleProjector(shown,data.source.faces,onScreen,box):(_,i)=>onScreen(shown,i);
        const locks=data.locks??[];
        installArea(protectArea(shown,projectedArea(shown,project,box),locks),locks,shown);
        status('选区已确认。可旋转检查橙点，继续修改当前造型。');
      }catch(error){drawSelection();status(error.message);}
      return;
    }
    if(!selection||!downAt||Math.hypot(e.clientX-downAt[0],e.clientY-downAt[1])>5)return;
    const r=renderer.domElement.getBoundingClientRect(),ptr=new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
    const ray=new T.Raycaster();ray.setFromCamera(ptr,camera);
    const first=ray.intersectObject(data.root,true).find(hit=>{for(let o=hit.object;o;o=o.parent)if(!o.visible)return false;return true;});
    if(first?.object!==data.target){status(`请点 ${data.entry.target}，它以外的部件受到保护。`);return;}
    try{const y=data.target.worldToLocal(first.point.clone()).y;
      const nextArea=selectArea(y);remember();data.area=nextArea;state={...state,current:{...BASE},trial:null,active:null};selection=false;el('select').setAttribute('aria-pressed','false');el('cards').hidden=true;el('evidence').textContent='';
      changed();receipt=null;
      showMesh(data.positions);areaLabel();persist();status('已选定范围，可以提出修改。');
    }catch(e){status(e.message);}
  });
  const hosted=['http:','https:'].includes(location.protocol)&&!document.querySelector('meta[name="workbench-mode"][content="static"]');
  const configuredPrefix=document.querySelector('meta[name="workbench-api"]')?.content;
  const apiPrefix=configuredPrefix??'/api';
  let connected=false, saving=false, conversation='', chatUser=crypto.randomUUID();
  let statusKnown=false,checkingStatus=null;
  function checkConnection(){
    if(!hosted)return Promise.resolve();
    if(checkingStatus)return checkingStatus;
    el('reconnect').disabled=true;
    el('mode').textContent='正在连接工作台…';
    checkingStatus=fetch(apiPrefix+'/status',{signal:AbortSignal.timeout(8000),cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error('工作台未就绪');
      const s=await r.json();
      if(typeof s.connected!=='boolean')throw Error('无法读取连接状态');
      statusKnown=!s.configured||s.connected;connected=s.connected;
      el('save-local').hidden=!!configuredPrefix||s.localSave!==true;
      el('mode').textContent=connected?(s.difyLocation==='local'?'本机 Dify 已连接':'Dify 已连接')
        :s.configured?'Dify 未响应 · 请重连':configuredPrefix?'尚未连接 Dify':'本地规则模式';
    }).catch(()=>{
      connected=false;statusKnown=false;
      el('mode').textContent='连接中断 · 可保留当前页重连';
    }).finally(()=>{
      checkingStatus=null;el('reconnect').disabled=false;el('reconnect').hidden=connected;
    });
    return checkingStatus;
  }
  el('reconnect').onclick=checkConnection;
  checkConnection();
  function message(who,text){
    const row=document.createElement('p');
    const author=document.createElement('strong');author.textContent=who+'　';
    row.dataset.speaker=who;row.append(author,document.createTextNode(text));el('chat-log').append(row);
    el('chat-log').scrollTop=el('chat-log').scrollHeight;
  }
  function partName(part,baseOnly=false){
    const name=data.partNames?.get(part.componentId)??part.sourceName??part.baseName??part.name;
    return !baseOnly&&part.mode==='patch'?name+' · 点击处附近':name;
  }
  function targetName(){
    if(data.area?.part)return partName(data.area.part);
    if(data.area?.kind==='top')return '顶部一圈';
    return data.source?(data.area?'框选局部':'尚未点选'):data.entry.target;
  }
  function targetContext(query){
    const target=targetName();
    const part=data.area?.part,displayBase=part?partName(part,true):target;
    const targetBase=part?.sourceName&&query.includes(part.sourceName)?part.sourceName:displayBase;
    if(data.source&&!data.namedParts)data.namedParts=[...new Set(data.source.faceNames)].filter(Boolean);
    const names=new Set([...(data.namedParts??[]),...(data.partNames?.values()??[])]);
    for(const component of data.partNames?.keys()??[]){
      names.add(data.source.faceNames[component]||'部件 '+(data.surfaceIndex.groups.get(component)[0]+1));
    }
    return {target,targetBase,protected:(data.locks??[]).map(l=>partName(l,true)),
      otherTargets:[...names].filter(name=>name!==targetBase&&name!==displayBase&&name!==part?.sourceName&&query.includes(name))};
  }
  function makeRequest(query){
    if(!data.area||selection||pickMode)throw Error('先在模型上完成点选或框选。');
    const available=['width','length'].filter(axis=>
      transition({...state,trial:null},{op:'edit',axis},data).previews.length);
    if(transition({...state,trial:null},{op:'widen',increase:0.1},data).previews.length)available.push('widen');
    const version=adopted();
    let adoptedMeasurement=null;
    if(version){
      const area=version.area??selectArea(version.high);
      const basis=version.edit?.origin??version.widthRequest?.origin??BASE;
      const originMesh=versionBase(data,version);
      const stats=measure(deform(originMesh,area,basis),deform(originMesh,area,version.shape),area,originMesh);
      adoptedMeasurement={id:version.candidateId??null,revision:version.id,stats,
        requestedReductionPercent:version.widthRequest?.requestedReductionPercent,requestedIncreasePercent:version.widthRequest?.requestedIncreasePercent};
    }
    const last=state.active?.processing??state.active?.dify;
    packet={requestId:crypto.randomUUID(),stateId:currentStateId(),query,available,
      previous:state.active?{candidateId:state.active.id,operation:Number.isFinite(state.active.increase)?'widen':state.active.axis,query:last?.query??null}:null,
      selection:{...targetContext(query),heightAxis:data.axis??'+Y',widthAxis:data.xAxis??'X',
        affected:data.area.affected??null,evaluated:data.area.count,unitsPerEditUnit:data.unit??1,
        coordinateSpace:data.source?'normalized':'mesh-local'},
      version:{current:state.active?.id??null,adopted:adopted()?.candidateId??null,
        revision:state.revision,pending:state.trial?.map(p=>p.id)??[]},
      receipt:receipt||adoptedMeasurement?{...receipt,adoptedMeasurement}:null};
    return packet;
  }
  function applyReply(reply,request,channel,apiTrace,staged){
      if(request!==packet)throw Error('这条回复对应的请求已经过期，请重新发送。');
      const intent=bindReply(reply,request,currentStateId());
      packet=null;
      if(!intent){status(reply.reason||'这条指令需要澄清。');return;}
      if(intent.op==='audit'){
        const item=reply.receipt?.adoptedMeasurement;
        const previews=reply.receipt?.candidates?.map(p=>p.id).join('、');
        status(item?`已收到采用版测量回执 · V${item.revision} · ${item.id??''} · ${measureText(item.stats)}`
          :previews?`已收到预览测量回执 · ${previews}`:'先生成预览再查看测量回执。');
        return;
      }
      const route=['rule','model'].includes(reply.route)?reply.route:'unknown';
      const processing={channel,route,query:request.query,requestId:request.requestId,stateId:request.stateId,trace:reply.trace,intent,...apiTrace};
      if(intent.op==='half'&&state.active?.id)processing.basedOnCandidate=state.active.id;
      const previewed=act(intent,processing,staged);
      if(previewed&&intent.op==='half'&&!request.query.includes('半'))
        status('先试上次改动的一半。'+el('feedback').textContent);
  }
  function studioRequest() {
    const query=el('request').value.trim();
    if(!query)throw Error('先在聊天框写下这次想怎么改。');
    if(!packet||packet.stateId!==currentStateId()||packet.query!==query){
      makeRequest(query);
      el('cloud-reply').value='';
    }
    el('packet').value='WORKBENCH14 '+JSON.stringify(packet);
    return el('packet').value;
  }
  function currentStudioRequest(){
    if(!packet||packet.query!==el('request').value.trim()||packet.stateId!==currentStateId())
      throw Error('选区、版本或原话已改变。请重新复制请求。');
    return packet;
  }
  function applyStudioText(text,req){
    const reply=studioReply(text);
    if(req!==currentStudioRequest())throw Error('回复对应的请求已经改变。请重新复制请求。');
    if(JSON.stringify(reply.receipt??null)!==JSON.stringify(req.receipt??null))
      throw Error('回复中的测量记录和这次请求不同。请复制同一次运行的输出。');
    applyReply(reply,req,'studio');message('你',req.query);message(processingLabel({channel:'studio',route:reply.route}),el('feedback').textContent);
  }
  el('make-packet').onclick=()=>{
    try{studioRequest();status('把请求复制到 Dify 工作室的预览中发送。');}
    catch(e){status(e.message);}
  };
  el('copy-packet').onclick=async()=>{
    let text;
    try{text=studioRequest();}catch(e){status(e.message);return;}
    try{
      await navigator.clipboard.writeText(text);
      status('请求已复制。打开课程 Dify 工作室，在预览中粘贴并发送。');
    }catch{
      el('manual-transfer').open=true;el('packet').select();
      status('浏览器没有写入剪贴板。请求已选中，可按 Ctrl+C 复制。');
    }
  };
  el('use-reply').onclick=()=>{
    try{applyStudioText(el('cloud-reply').value,currentStudioRequest());}catch(e){status(e.message);}
  };
  el('paste-reply').onclick=async()=>{
    let req,text;
    try{req=currentStudioRequest();}catch(e){status(e.message);return;}
    try{text=await navigator.clipboard.readText();}
    catch{
      el('manual-transfer').open=true;el('cloud-reply').focus();
      status('浏览器没有读取剪贴板。请把 Dify 回复粘贴到框中，点“应用 Dify 回复”。');return;
    }
    try{applyStudioText(text,req);}catch(e){status(e.message);}
  };
  async function chatCall(request,user,session){
    const response=await fetch(apiPrefix+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.timeout(35000),
      body:JSON.stringify({query:'WORKBENCH14 '+JSON.stringify(request),user,conversation_id:session})});
    const answer=await response.json();
    if(!response.ok){
      if(response.status>=500||response.status===401||response.status===403){
        connected=false;statusKnown=false;
        el('mode').textContent='Dify 调用失败 · 可重连';el('reconnect').hidden=false;
      }
      throw Error(answer.error||'Dify 调用失败，请重试。');
    }
    return answer;
  }
  function expectedPercent(p){
    return Number.isFinite(p?.increase)?p.increase:Number.isFinite(p?.reduction)?-p.reduction:null;
  }
  function stageReview(request,intent,sourceMessage){
    const staged=transition(state,intent,data);
    const previews=intent.op==='adopt'&&state.active&&!state.trial?[state.active]:staged.previews;
    const candidates=previews.map((p,i)=>{
      p.id??=request.requestId+'-P'+(i+1);
      let protectedMax=0;
      for(const lock of data.locks??[])for(const i of lock.ids){
        const j=3*i;
        protectedMax=Math.max(protectedMax,Math.hypot(p.mesh[j]-data.positions[j],p.mesh[j+1]-data.positions[j+1],p.mesh[j+2]-data.positions[j+2]));
      }
      return {id:p.id,axis:p.axis,expected:expectedPercent(p),protectedMax,stats:previewMeasurement(p)};
    });
    const active=state.active;
    return {staged,packet:{phase:'measurement',requestId:request.requestId+'-review',stateId:request.stateId,
      review:{sourceRequest:request.requestId,sourceMessage,target:request.selection.target,intent,
        version:request.version.current,chosen:request.version.pending[intent.choice==='A'?0:1]??null,
        prior:active?{id:active.id,axis:active.axis,percent:expectedPercent(active)}:null,
        candidates,reason:candidates.length?'':staged.note}}};
  }
  el('request').addEventListener('input',()=>{retryDraft=null;});
  el('form').onsubmit=async e=>{
    e.preventDefault();
    const field=el('request'),q=field.value.trim();
    if(!q||activeTurn||field.disabled)return;
    const model=keyNow, user=chatUser;
    const turn={stateId:currentStateId(),applying:false};
    const stillCurrent=()=>activeTurn===turn&&currentStateId()===turn.stateId&&model===keyNow&&user===chatUser;
    let waitingTimer;
    leaveComparison();activeTurn=turn;retryDraft=null;updateComparison();syncChatButtons();field.value='';
    message('你',q);
    try{
      if(hosted&&!statusKnown)await checkConnection();
      if(!stillCurrent())return;
      if(hosted&&!statusKnown)throw Error('暂时连不上工作台。请启动本机服务后再点发送，当前选区和原话已保留。');
      if(!data.area)throw Error('请先选中要改的部位。');
      if(configuredPrefix&&!connected)throw Error('此入口需要 Dify 服务。请确认接口配置，再点“重新连接”。');
      let processedBy='本地规则';
      if(connected){
        const request=packet?.query===q&&packet.stateId===currentStateId()?packet:makeRequest(q);
        status('正在等待 Dify 回复…');
        waitingTimer=setTimeout(()=>{
          if(stillCurrent()&&packet===request)status('Dify 仍在处理这句话，当前模型保持原样。');
        },4000);
        const answer=await chatCall(request,user,conversation);
        if(!stillCurrent())return;
        const reply=unpack('BRIDGE14',answer.answer);
        const intent=bindReply(reply,request,currentStateId());
        let staged,reviewTrace,verdict;
        if(reply.trace?.includes('mesh-review-v1')&&['edit','compare','widen','half','pick','adopt'].includes(intent?.op)){
          clearTimeout(waitingTimer);status('网页已测量候选，正在把结果交给 Dify 核对…');
          const review=stageReview(request,intent,answer.message_id);
          const returned=await chatCall(review.packet,user,answer.conversation_id);
          if(!stillCurrent())return;
          verdict=unpack('MESH14',returned.answer);
          if(typeof verdict.pass!=='boolean'||verdict.requestId!==review.packet.requestId||verdict.stateId!==request.stateId||
            verdict.sourceMessage!==answer.message_id||returned.conversation_id!==answer.conversation_id||
            JSON.stringify(verdict.ids)!==JSON.stringify(review.packet.review.candidates.map(c=>c.id)))
            throw Error('Dify 回执与本轮候选不匹配，请重试。');
          if(!verdict.pass){
            conversation=answer.conversation_id;packet=null;
            status(verdict.reason+' 本轮没有写入新版本。');message('Dify · 测量未通过',el('feedback').textContent);return;
          }
          staged=review.staged;
          reviewTrace={messageId:returned.message_id,sourceMessage:answer.message_id,candidates:verdict.ids,reason:verdict.reason};
        }
        turn.applying=true;
        applyReply(reply,request,'api',{conversationId:answer.conversation_id,messageId:answer.message_id,clientUser:user,...(reviewTrace?{meshReview:reviewTrace}:{})},staged);conversation=answer.conversation_id;
        if(verdict)status(el('feedback').textContent+' Dify 已核对：'+verdict.reason);
        processedBy=reply.intent?processingLabel({channel:'api',route:reply.route}):'Dify · 回复';
      }else{
        turn.applying=true;
        const local=plan(q,targetContext(q));
        const info={channel:'local',route:'local',query:q,intent:local};
        if(local.op==='half'&&state.active?.id)info.basedOnCandidate=state.active.id;
        const previewed=act(local,info);
        if(previewed&&local.op==='half'&&!q.includes('半'))status('先试上次改动的一半。'+el('feedback').textContent);
      }
      message(processedBy,el('feedback').textContent);
    }catch(error){
      if(stillCurrent()){
        if(hosted&&error.name==='TypeError'){
          connected=false;statusKnown=false;
          el('mode').textContent='连接中断 · 可保留当前页重连';el('reconnect').hidden=false;
        }
        const notice=error.name==='TimeoutError'||error.name==='AbortError'
          ?'这次等了 35 秒，预览仍是发送前的版本。再点“发送”会接着查询同一条请求。'
          :hosted&&error.name==='TypeError'?'连接中断，当前造型已保留。重新发送会先检查连接。':error.message;
        status(notice);message('工作台',notice);
        if(!field.value){field.value=q;retryDraft={query:q};}
      }
    }
    finally{
      clearTimeout(waitingTimer);
      if(activeTurn===turn){activeTurn=null;updateComparison();syncChatButtons();}
    }
  };
  function say(text){if(activeTurn||el('request').disabled)return;el('request').value=text;el('form').requestSubmit();}
  el('example').onclick=()=>say(data.area?.kind==='top'?'这里放宽 8%':'这里再尖一点');el('half').onclick=()=>say('刚才的改动减半');el('adopt').onclick=()=>say('采用这版');
  const adopted=()=>state.versions.find(v=>v.id===state.revision);
  el('restore').onclick=()=>restoreVersion(adopted());
  el('undo').onclick=()=>{
    if(!undoPoint)return;
    const previous=undoPoint;undoPoint=null;
    Object.assign(data,{positions:previous.positions,area:previous.area,locks:previous.locks});
    state=previous.state;receipt=previous.receipt;changed();
    drag=null;selection=false;pickMode='';controls.enabled=true;el('select').setAttribute('aria-pressed','false');
    el('cards').hidden=true;el('evidence').textContent='';areaLabel();showMesh(visibleMesh());
    if(state.trial){cards(state.trial);showComparison(state.trial);}
    else if(state.active)el('evidence').textContent=measureText(previewMeasurement(state.active));
    persist();status('已撤销上一步，接下来的修改从画面中的选区和造型继续。');
  };
  function download(file,name,type){
    const url=URL.createObjectURL(new Blob([file],{type})),a=document.createElement('a');
    a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  el('export').onclick=()=>{const file=adoptedFile(data,adopted(),true);if(file)download(file.obj,file.name,'text/plain');};
  el('bundle').onclick=async()=>{
    try{
      const file=adoptedFile(data,adopted(),true);
      if(file)download(await exportPair(file),file.name.replace(/\.obj$/i,'.zip'),'application/zip');
    }catch(error){status('打包失败：'+error.message);}
  };
  el('report').onclick=()=>{const file=adoptedFile(data,adopted(),false);if(file)download(JSON.stringify(file.measurement,null,2),file.name.replace(/\.obj$/,'-measurements.json'),'application/json');};
  el('save-local').onclick=async()=>{
    if(saving)return;
    const model=keyNow;
    try{
      const file=adoptedFile(data,adopted(),true);if(!file)return;
      saving=true;el('save-local').disabled=true;el('saved-file').textContent='正在保存 '+file.name+'…';
      const response=await fetch('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(file)});
      const saved=await response.json();
      if(!response.ok)throw Error(saved.error??'保存失败。请重试或使用「导出 OBJ」。');
      if(model===keyNow)el('saved-file').textContent='已保存 '+file.name+' 和测量记录。位置 '+(saved.file??saved.folder??file.name);
    }catch(error){if(model===keyNow)el('saved-file').textContent='未能保存。'+error.message;}
    finally{saving=false;el('save-local').disabled=!state.revision;}
  };

  const paper=el('outline'),ctx=paper.getContext('2d'),ink=[];let drawing=false;
  const draw=()=>{ctx.fillStyle='#f1f7f6';ctx.fillRect(0,0,280,85);ctx.strokeStyle='#a2b7b4';for(const x of [45,235]){ctx.beginPath();ctx.moveTo(x,6);ctx.lineTo(x,79);ctx.stroke();}ctx.strokeStyle='#225d55';ctx.lineWidth=2;ctx.beginPath();ink.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();};
  function stroke(e){const r=paper.getBoundingClientRect();ink.push([(e.clientX-r.left)*280/r.width,(e.clientY-r.top)*85/r.height]);draw();}
  paper.onpointerdown=e=>{ink.length=0;drawing=true;paper.setPointerCapture(e.pointerId);stroke(e);};paper.onpointermove=e=>{if(drawing)stroke(e);};paper.onpointerup=paper.onpointercancel=()=>{drawing=false;};
  el('clear').onclick=()=>{ink.length=0;draw();};el('fit').onclick=()=>{
    if(ink.length<3){status('在参考线内侧画一小段，至少三个采样点。');return;}
    const widths=ink.map(([x])=>Math.abs(x-140)/95);const desired=widths.reduce((a,b)=>a+b,0)/widths.length;
    if(desired>=1){status('这条线要求外扩；当前轮廓工具只拟合内收。');return;}
    const value=Math.min(35-state.current.width, (1-desired)*100);
    const residual=Math.sqrt(widths.reduce((a,b)=>a+(b-(1-value/100))**2,0)/widths.length);
    const intent={op:'edit',axis:'width',value};
    if(act(intent,{channel:'sketch',route:'local',intent}))el('evidence').textContent+=`　正视示意的归一化半宽拟合残差 ${fixed(residual)}。`;
  };
  draw();
  if(linked){
    el('linked-help').hidden=false;
    el('workspace').dataset.linked='true';
    load('rock');
    const baseline=linked.mode==='adopted'&&!linked.widthRequest?BASE:linked.basis;
    if(linked.mode==='adopted'){
      state.revision=linked.revision;
      state.adopted=linked.current;
      state.versions=[{id:linked.revision,shape:linked.current,high:data.area.high,widthRequest:linked.widthRequest}];
    }
    state.current=linked.current;
    frame(true);
    showMesh(deform(data.positions,data.area,state.current));
    if(linked.mode==='compare'){
      const result=transition(state,{op:'compare'},data);
      if(result.previews.length!==2)throw Error(result.note);
      state=result.next;
      cards(result.previews);
      showComparison(result.previews);
      status('三维候选已从原网格生成并复测。回到原 Dify 对话发送「选 A」或「选 B」。');
    }else{
      const stats=measure(deform(data.positions,data.area,baseline),deform(data.positions,data.area,state.current),data.area,data.positions);
      el('evidence').textContent=measureText(stats);
      if(linked.widthRequest){
        const actual=100*(1-stats.sectionAfter/stats.sectionBefore);
        status(`已采用 V${linked.revision}。相对本轮起点，要求收窄 ${linked.widthRequest.requestedReductionPercent}%，实测 ${fixed(actual)}%。可导出 OBJ 和测量记录。`);
      }else status(linked.mode==='adopted'?'已采用版可以导出。页面测量以原形为基准。':'三维预览已复测。回到原 Dify 对话，可继续说「幅度减半」或「采用」。');
    }
    return;
  }
  let initial=new URLSearchParams(location.search).get('model'); if(!['chair','rock','tee','cup'].includes(initial))initial='cup';
  el('model').value=initial;
  load(initial);
}
