const EPS = 1e-6;
export {describeEdit,askDirection};
export const BASE = {length:0,width:0};
export function plan(text,selection) {
  const scoped=resolveSelection(text,selection);
  if(scoped.reason)return {op:'protected',reason:scoped.reason};
  const q=normalizeShapeConstraints(scoped.text.trim());
  const question=q.replace(/[？?。！!\s]+$/u,'').replace(/^(?:先别改|先不要改|不用改)[，,\s]+/u,'').replace(/^(?:请)?(?:告诉我|说一下|解释一下)[，,\s]*/u,'');
  if (/^(?:(?:刚才|刚刚|上一步|上次|这次|现在)(?:具体|到底)?)?(?:(?:具体|到底)?改了(?:哪里|哪儿|什么|哪些地方|多少)|(?:收窄|变细|缩小)了多少|高度(?:有没有变|变了吗)|保护区(?:动了吗|有没有动))$/u.test(question))return {op:'details'};
  if (/^(?:(?:我)?(?:怎么|为什么)?(?:还是)?(?:没看(?:到|见|出)|看不(?:出|到|见))(?:来)?(?:哪里有|有什么|有|什么)?(?:变化|变动|改动|区别)|怎么(?:看|对比)(?:改前改后|修改前后|前后(?:的)?区别|变化))$/u.test(question))return {op:'details',compareView:true};
  if (/^(?:能不能|可不可以|可以|请)?(?:再)?(?:说|讲|解释)?(?:得)?(?:详细|具体|清楚)(?:一)?点(?:吗|呢)?[？?。！!]*$/u.test(q)) return {op:'details'};
  if(/(?:保持|维持|保留)原(?:样|状)|先别改/.test(q))
    return {op:'protected',reason:'已保持当前造型，本轮没有生成修改预览。'};
  if (/^(?:采用(?:这[一]?版)?|确认采用|保存此版|就这版|就用这[一]?版)[。！!\s]*$/.test(q)) return {op:'adopt'};
  if (/^(?:查看|看看)(?:当前)?版本[。！!\s]*$/.test(q)) return {op:'status'};
  if (/^(?:查看|打开|导出|回到|找回)(?:当前|上次)?已采用(?:版|版本)[。！!\s]*$/.test(q)) return {op:'viewAdopted'};
  const pick=/^(?:选|选择)\s*([AB])(?:\s*方案)?[。！!\s]*$/i.exec(q);
  if(pick) return {op:'pick',choice:pick[1].toUpperCase()};
  const commands=q.split(/[,，;；。]|然后|并且|同时|接着|顺便/).map(s=>s.trim()).filter(Boolean);
  const isCommand=s=>/改细|收窄|变细|拉长|延长|缩小|变宽|放宽|加宽|采用|(?:选|选择)\s*[AB]|减半|上色|打孔/i.test(s);
  const hasVersionAction=s=>/采用|(?:选|选择)\s*[AB]|减半/i.test(s);
  if(commands.filter(isCommand).length>1&&commands.some(hasVersionAction))
    return {op:'conflict',reason:'这句话有连续两步。先发第一步，看到该版的预览后再选择、减半或采用。'};
  const clean=q.normalize('NFKC').replace(/[\s,，。！!]/g,'')
    .replace(/百分之([零〇一二两三四五六七八九十]+)(?![点零〇一二两三四五六七八九十百千])/g,
      (raw,number)=>{const n=chinesePercent(number);return n===null?raw:n+'%';})
    .replace(/(?:别|不要)(?:再)?(?:拉长|改高度|改变高度)/g,'高度不变');
  const negativeWidth=/(?:不要|不用|别|不)(?:再|把这里)?(?:改细|变细|收窄|放宽|加宽|往里收|收拢)/;
  if(/壁厚|薄壁|内壁|外壁|壁.{0,4}(?:薄|厚)/u.test(clean))
    return {op:'conflict',reason:'当前工具能改选区外形，无法单独控制内外壁之间的厚度。要把整个选区收窄，请说“整体收窄”。'};
  if(/(?:嘴|口|边缘|这里|这块)(?:看着|感觉|还是)?(?:有点|有些|太|偏)厚/u.test(clean)&&!/厚重|厚实/u.test(clean))
    return {op:'conflict',reason:'你想把整个选区收窄，还是只让材料的壁变薄？前一种可以说“整体收窄”，后一种目前不支持。这次保留原形。'};
  if(/^(?:整体收窄|把整个选区收窄)$/.test(clean))return {op:'edit',axis:'width'};
  if(/^(?:先)?(?:别|不要|不用)(?:再)?(?:向下|往下)?(?:延伸|延长|拉长)(?:了)?$/.test(clean))return {op:'protected',reason:'已保留当前形状，末端没有继续延长。'};
  if(negativeWidth.test(clean))return {op:'conflict',reason:'已保持原来的粗细。请单独说想做的改动。'};
  if(/打孔|开孔|挖孔|旋转|上色|染色|变色|改色|改成.{0,4}色|加螺纹|切掉|切除|删除|扭转|平移|倒角/.test(clean))
    return {op:'conflict',reason:'当前选区支持改粗细或向下延伸。请单独描述其中一种修改。'};
  if(/(?:宽度|横向|两侧)(?:不变|照旧|保持)|(?:保持|不改)宽度/.test(clean)&&/放宽|加宽|改粗|撑开|扩大|变宽/.test(clean))
    return {op:'conflict',reason:'放宽会改变宽度。请确认是保持宽度，还是放宽选区。'};
  const stopOnly=/^(?:请)?(?:(?:先|暂时)?(?:别|不要|不用)(?:再)?(?:动|改|修改|收|收窄|往里收|拉长)(?:这里|这块|它|了)?|高度不变(?:了)?|先停一下|停一下)$/;
  if(stopOnly.test(clean))return {op:'conflict',reason:'已保持当前形状。你可以转动看看，或继续告诉我想改哪里。'};
  if(/^(?:刚才|这里|这个)?(?:太宽了|放宽得有点多|撑得太开了|张得太开了)(?:少一点|收回来一点)?$/.test(clean))return {op:'half',previous:'widen'};
  const opening=clean.replace(/[？?]/g,'').replace(/^(?:这个)?杯子?的口有点小/,'')
    .replace(/(?:高度不变|高度照旧|把手别动|把手不动|别动把手|杯底不动|周围不动)/g,'');
  const wider=/^(?:请|能不能|可以)?(?:只)?(?:把|让|将)?(?:杯口|瓶口|开口|顶部|选区|这里|这块|它)?(?:再|稍微)?(?:放宽|加宽|改粗|变粗|撑开|扩大|变宽)(?:(?:一|一些|一点|些|点)|([0-9]+(?:\.[0-9]+)?)%)?(?:吗)?$/.exec(opening);
  if(wider)return wider[1]===undefined?{op:'widen'}:{op:'widen',increase:Number(wider[1])};
  if(/放宽|加宽|撑开|扩大|变宽/.test(clean))return {op:'conflict',reason:'请先圈出要放宽的位置。可以说“这里放宽 8%”，其余地方会保持原形。'};
  // Match a complete request so an additional protected-part edit or a second quantity cannot be dropped.
  const ratio=/^(?:请)?(?:高度不变|高度照旧|保持高度)?(?:请|只)?(?:把|让|将)?(?:当前)?(?:山底|底部|岩尖|选区|评估区|这块|这里)?(?:的)?(?:(?:总宽度|总宽|整体宽度|宽度)(?:再)?(?:减少|减小|缩小|收窄)|(?:再)?(?:收窄|改细|变细))(\d+(?:\.\d+)?)%(?:高度不变|高度照旧|保持高度)?$/.exec(clean);
  if(ratio)return {op:'edit',axis:'width',reduction:Number(ratio[1])};
  if (/[0-9０-９]/.test(q) || /[零〇一二两三四五六七八九十百千万点半]+\s*(?:毫米|厘米|米|公分|mm|cm|%|％|百分之|倍|个单位)/i.test(q) || /百分之[零〇一二两三四五六七八九十百千万点]+/.test(q)) {
    const dimensional=/(?:毫米|厘米|公分|mm|cm|米)/i.test(clean);
    const reason=dimensional?'这条要求包含具体数值或单位。当前流程没有校准物理尺寸，无法核对毫米数。':'这条要求包含具体数值或单位。请说明是总宽变化还是每侧位移。';
    return {op:'numeric',reason:reason+' 如果愿意按当前评估区的总宽试改，可以输入「高度不变，底部总宽减少 5%」。'};
  }
  if (q.split(/[，。；、,.!?！？;]+/).some(c=>/(?:松树|小人|旁边岩石|其他岩|整座山|整个模型|另一侧孔)/.test(c)&&/(放大|缩小|移动|加高|变色|降低|收窄|收尖|调整|改动|改一下)/.test(c)&&!/(?:不动|不变|保留|照旧|刚调好|别动|不要改|别改)/.test(c))) return {op:'protected'};
  if (/幅度减半|少收一半|减小一半|收回来一半|减少一半|(?:刚才|上次|上一轮|上一次)(?:那次|的)?(?:改动|修改|调整|变化)(?:的)?(?:幅度)?减半/.test(q)) return {op:'half'};
  if (/^(?:(?:这个)?方向对了)?(?:但|不过)?(?:刚才|刚刚)?(?:收得有点多了?|收得太多了?|有点太窄了|只想少收一点|再少收一点)$/.test(clean)) return {op:'half',previous:'narrow'};
  const lockY=/高度(?:不变|照旧|保持)|(?:保持|不改)高度|(?:不|别)拉长/.test(q);
  const lockXZ=/宽度(?:不变|照旧|保持)|两侧(?:照旧|不变)|横向(?:照旧|不变)|(?:保持|不改)宽度/.test(q);
  if(/(?:不要|不用|别|不)(?:再)?(?:改细|变细)/.test(clean))return {op:'conflict',reason:'已保留当前粗细。'};
  const side=/改细|变细|细一些|细一点|两侧|两边|横向|收窄|收拢|往里收|向内|收进去/.test(q);
  const down=/向下|往下|下延|延长|拉长|拉低/.test(clean);
  if(side&&down&&!lockXZ)return {op:'conflict',reason:'这句话同时涉及收窄和向下延伸。请先选一种，看到预览后再做下一步。'};
  if ((lockY&&down)||(lockXZ&&side&&!down)||(lockY&&lockXZ&&(side||down))) return {op:'conflict', reason:lockY&&down?'向下延伸会改变最低点，和「高度照旧」冲突。可以改为「高度照旧，只收两侧」。':'横向内收会减少宽度，和「宽度照旧」冲突。可以只选一条轴修改。'};
  if (side&&(lockY||!down)&&!lockXZ) return {op:'edit',axis:'width'};
  if (down&&(lockXZ||!side)&&!lockY) return {op:'edit',axis:'length'};
  if (/钻石|再尖|更尖|收尖|(?:底部|底下|最下面).*尖一些|比较两种/.test(q)&&!lockY&&!lockXZ) return {op:'compare'};
  if (/太鼓|画.*轮廓|画一笔/.test(q)) return {op:'sketch'};
  return {op:'unknown'};
}

function normalizeShapeConstraints(text){
  const normalized=text.replace(/高度(?:别变|不要变|保持不变|保持原样)|(?:别|不要)改变高度/g,'高度不变');
  if (/^(?:这里|这块|当前选区)?(?:再)?(?:改细|变细|收窄)(?:一点|一些)?[，,、\s]*(?:再|改得|改|更)?(?:尖锐|收尖|尖)(?:一点|一些)?(?:[，,、\s]+(?:更好看|好看一点))?[。！!]*$/u.test(normalized.trim())) return '这里收窄一点';
  const clauses=normalized.split(/[，,。！!；;]/).map(s=>s.trim().replace(/^(?:但是|但|同时)/,'')).filter(Boolean);
  const sharpen=/^(?:(?:请|只|把|让|这里|这块|底部|山底|岩尖|选区)\s*)*(?:再尖|更尖|收尖|尖)(?:一点|一些|点)?$/;
  if(clauses.length===2&&clauses.includes('高度不变')&&clauses.some(s=>sharpen.test(s)))return '高度不变，只把这里收窄一点';
  return normalized;
}

function askDirection({selection,available}){
  const options=[['width','收窄一点'],['length','向下延长'],['widen','放宽一点']].filter(([axis])=>available.includes(axis)).map(([,text])=>'“'+text+'”');
  return '当前选中'+selection.target+'。'+(options.length?'想怎么改这一块？可以直接说'+options.join('、')+'。':'这个选区暂时没有可通过检查的改动。')+'这次保留当前形状。';
}

function describeEdit({selection,version,receipt},intent={}){
  const count=selection.affected??selection.evaluated;
  const locked=selection.protected?.length?'；保护的是'+selection.protected.join('、'):'';
  const scope='当前选中'+selection.target+'（'+count+' 个顶点）'+locked+'。';
  const current=version.current;
  const items=receipt?.candidates??[];
  const ids=version.pending.length?version.pending:current?[current]:[];
  const unit=selection.unitsPerEditUnit??1;
  const fmt=n=>Number((n*unit).toFixed(6));
  const lines=ids.map((id,i)=>{
    const item=items.find(p=>p.id===id)??(receipt?.adoptedMeasurement?.id===id?receipt.adoptedMeasurement:null);
    const s=item?.stats;
    if(!s||![s.sectionBefore,s.sectionAfter,s.heightBefore,s.heightAfter,s.outside,s.changed].every(Number.isFinite))return '';
    const percent=s.sectionBefore>0&&s.sectionAfter!==s.sectionBefore?'（'+(s.sectionAfter<s.sectionBefore?'收窄':'放宽')+Number((100*Math.abs(s.sectionAfter/s.sectionBefore-1)).toFixed(2))+'%）':'';
    return (ids.length>1?'方案 '+String.fromCharCode(65+i)+'：':'')+(selection.widthAxis??'X')+' 方向的实测宽度从 '+fmt(s.sectionBefore)+' 变为 '+fmt(s.sectionAfter)+percent+'，高度变化 '+fmt(s.heightAfter-s.heightBefore)+'，区外最大位移 '+fmt(s.outside)+'，移动了 '+s.changed+' 个顶点。';
  }).filter(Boolean);
  const tip=intent.compareView&&lines.length?(version.pending.length?'可以在同一视角比较 A、B 两张预览。':'点模型下方的“看修改前”，再点“看修改后”，可以在同一角度来回比较。'):'';
  return scope+(lines.join(' ')||'当前选区还没有可查看的测量记录。')+tip+'这次只说明，没有继续改形状。';
}

function chinesePercent(s){
  const digits='零一二三四五六七八九';
  s=s.replace(/两/g,'二').replace(/〇/g,'零');
  if(s.length===1&&digits.includes(s))return digits.indexOf(s);
  const tens=/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/.exec(s);
  return tens?(tens[1]?digits.indexOf(tens[1]):1)*10+(tens[2]?digits.indexOf(tens[2]):0):null;
}

// OBJ group labels are data, not a chair-specific vocabulary. A bare mention of
// a second named part requires clarification unless it explicitly asks to keep it.
function resolveSelection(text,selection){
  if(!selection?.target)return {text};
  const base=selection.targetBase||selection.target.split(' · ')[0];
  const names=[...new Set([selection.target,base,...selection.otherTargets??[],...selection.protected??[]])]
    .filter(n=>typeof n==='string'&&n&&text.includes(n)).sort((a,b)=>b.length-a.length);
  if(!names.length)return {text};
  const escape=s=>s.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&');
  const label=names.map(escape).join('|'),named='(?:'+label+')';
  const group=named+'(?:(?:和|及|、|与)'+named+')*';
  const protect=new RegExp('(?:不要动|不要改|别动|别改|保留|保护|锁住)'+group+
    '|'+group+'(?:都)?(?:不要动|不要改|别动|别改|不动|不改|保持不动|保持不变|保持原样|照旧|保留原样)','g');
  const selectedOnly=new RegExp('(?:保持|保留)('+[selection.target,base].map(escape).join('|')+')(?:的)?高度','g');
  const keepHeight=text.replace(selectedOnly,'保持高度');
  let lockedTarget=false;
  let remaining=keepHeight.replace(protect,phrase=>{
    if([...phrase.matchAll(new RegExp(label,'g'))].some(m=>m[0]===selection.target||m[0]===base))lockedTarget=true;
    return '';
  });
  if(lockedTarget)return {reason:'你要求保留当前点选的部位。要改另一处，请先点选它。'};
  if(!remaining.replace(/[\s，,。!！?？、]/g,''))return {reason:'已保留这些部位。请再说想怎么改当前选区。'};
  for(const match of remaining.matchAll(new RegExp(label,'g'))){
    const n=match[0];
    if(n!==selection.target&&n!==base)return {reason:'当前选中“'+selection.target+'”，指令还提到了“'+n+'”。请点选要改的部件，或明确说该部件保持原样。'};
  }
  // Reuse the same ratio grammar for a named OBJ part and for “这里”.
  remaining=remaining.replace(new RegExp(label,'g'),'这里');
  return {text:remaining};
}

export function region(positions, bounds) {
  if (!positions.length||positions.length%3||!Number.isFinite(bounds.low)||!Number.isFinite(bounds.high)||bounds.high<=bounds.low) throw Error('需要有效的底部选区。');
  let low=Infinity, max= -Infinity;
  for (let i=1;i<positions.length;i+=3) {if(!Number.isFinite(positions[i]))throw Error('网格含无效坐标。');low=Math.min(low,positions[i]);max=Math.max(max,positions[i]);}
  if (bounds.low>low+EPS||bounds.high>=max-EPS) throw Error('请选择包含最底部、但不覆盖全体的底部区域。');
  const widthBand=(bounds.high-bounds.low)*.62;
  let lx=Infinity,hx=-Infinity,lz=Infinity,hz=-Infinity,count=0;
  for(let i=0;i<positions.length;i+=3) {
    if(!Number.isFinite(positions[i])||!Number.isFinite(positions[i+2]))throw Error('网格含无效坐标。');
    if(positions[i+1]>=bounds.low&&positions[i+1]<=bounds.low+widthBand){lx=Math.min(lx,positions[i]);hx=Math.max(hx,positions[i]);lz=Math.min(lz,positions[i+2]);hz=Math.max(hz,positions[i+2]);count++;}
  }
  if (count<3||hx-lx<EPS) throw Error('选区下段缺少可测量的横向几何。');
  return {...bounds,cx:(lx+hx)/2,cz:(lz+hz)/2,count};
}

export function deform(src, area, settings) {
  if(!settings||!Number.isFinite(settings.width)||Math.abs(settings.width)>35||!Number.isFinite(settings.length)||settings.length<0||settings.length>35)throw Error('这次改动超出可预览范围。');
  const dst = src.slice(), height=area.high-area.low;
  for (let i=0;i<src.length;i+=3) {
    const y=src[i+1];
    const f=area.weights ? area.weights[i/3] :
      y<area.low||y>=area.high ? 0 : Math.min(1,(area.high-y)/height)**1.5;
    if(!f)continue;
    if(settings.length){
      // A selected part stretches down from its top. Surface brush strength
      // still controls the blend into surrounding faces.
      const distance=area.kind==='part'?Math.max(0,Math.min(height,area.high-y)):height;
      dst[i+1]=y-distance*settings.length/100*f;
    }
    if (settings.width) {
      const k=1-settings.width/100*f;
      dst[i]=area.cx+(src[i]-area.cx)*k;
      dst[i+2]=area.cz+(src[i+2]-area.cz)*k;
    }
  }
  return dst;
}

export function measure(src,dst,area,mask=src) {
  if(src.length!==dst.length) throw Error('网格的顶点数发生改变。');
  let beforeMin=Infinity,beforeMax=-Infinity,afterMin=Infinity,afterMax=-Infinity,lo0=Infinity,hi0=-Infinity,lo1=Infinity,hi1=-Infinity;
  let areaY=0,areaXZ=0,outside=0,changed=0,inward=0;
  let selectedBefore=Infinity,selectedAfter=Infinity;
  for(let i=0;i<src.length;i+=3){
    const [x,y,z]=[src[i],src[i+1],src[i+2]], [a,b,c]=[dst[i],dst[i+1],dst[i+2]];
    if(![a,b,c].every(Number.isFinite)) throw Error('修改后的网格含无效坐标。');
    beforeMin=Math.min(beforeMin,y);beforeMax=Math.max(beforeMax,y);afterMin=Math.min(afterMin,b);afterMax=Math.max(afterMax,b);
    const dxz=Math.hypot(a-x,c-z),dy=Math.abs(b-y),d=Math.hypot(dxz,dy);
    const sourceY=mask[i+1];
    if(area.weights ? !area.weights[i/3] : sourceY<area.low||sourceY>=area.high){outside=Math.max(outside,d);continue;}
    selectedBefore=Math.min(selectedBefore,y);selectedAfter=Math.min(selectedAfter,b);
    if(d>EPS)changed++;
    areaY=Math.max(areaY,dy);areaXZ=Math.max(areaXZ,dxz);
    inward=Math.max(inward,Math.hypot(x-area.cx,z-area.cz)-Math.hypot(a-area.cx,c-area.cz));
    if(area.evalMask ? area.evalMask[i/3] : sourceY<=area.low+(area.high-area.low)*.62){lo0=Math.min(lo0,x);hi0=Math.max(hi0,x);lo1=Math.min(lo1,a);hi1=Math.max(hi1,a);}
  }
  return {changed,outside,heightBefore:beforeMax-beforeMin,heightAfter:afterMax-afterMin,tipDown:beforeMin-afterMin,
    localTipDown:selectedBefore-selectedAfter,sectionBefore:hi0-lo0,sectionAfter:hi1-lo1,maxY:areaY,maxXZ:areaXZ,inward};
}

export function candidate(src,area,shape,from,axis,editor=deform) {
  const baseline=deform(src,area,from),target=deform(src,area,shape);
  function check(mesh){
    const stats=measure(baseline,mesh,area,src);
    const errors=[];
    if(stats.outside>EPS)errors.push('选区外顶点移动');
    if(!stats.changed)errors.push('选区未发生可测量变化');
    if(axis==='width'&&stats.maxY>EPS)errors.push('锁定高度发生变化');
    if(axis==='length'&&stats.maxXZ>EPS)errors.push('锁定横向坐标发生变化');
    if(axis==='width'&&((shape.width>from.width&&stats.sectionAfter>=stats.sectionBefore-EPS)||(shape.width<from.width&&stats.sectionAfter<=stats.sectionBefore+EPS)))errors.push('横向变化方向不符');
    if(axis==='length'&&Math.sign(stats.localTipDown??stats.tipDown)!==Math.sign(shape.length-from.length))errors.push('选区最低点变化方向不符');
    let residual=0;for(let i=0;i<mesh.length;i++)residual=Math.max(residual,Math.abs(mesh[i]-target[i]));
    if(residual>EPS) errors.push('生成坐标偏离目标');
    return {stats,errors};
  }
  const first=editor(src,area,shape), initial=check(first);
  if(!initial.errors.length)return {mesh:first,...initial,repaired:false};
  if(!initial.stats.changed)return {mesh:first,...initial,repaired:false};
  const fixed=first.slice();
  for(let i=0;i<src.length;i+=3){
    const y=src[i+1];
    if(area.weights ? !area.weights[i/3] : y<area.low||y>=area.high){fixed[i]=src[i];fixed[i+1]=src[i+1];fixed[i+2]=src[i+2];}
    else if(axis==='width')fixed[i+1]=baseline[i+1];
    else if(axis==='length'){fixed[i]=baseline[i];fixed[i+2]=baseline[i+2];}
  }
  const last=check(fixed);
  return {mesh:fixed,...last,repaired:!last.errors.length,firstErrors:initial.errors};
}

export function openSession(){return {current:{...BASE},adopted:{...BASE},trial:null,active:null,revision:0,versions:[]};}

// Keep the measurement band fixed in the original mesh as the tip changes shape.
function fitMeasuredWidth(ctx, origin, reduction) {
  const {area,positions}=ctx;
  if(!Number.isFinite(reduction)||reduction===0||Math.abs(reduction)>=100)
    return {reason:'宽度变化须大于 0% 且小于 100%。'};
  const edge=area.low+(area.high-area.low)*.62, entries=[];
  for(let i=0;i<positions.length;i+=3){
    const y=positions[i+1];
    if(area.evalMask ? area.evalMask[i/3] : y>=area.low&&y<=edge){
      const weight=area.weights?.[i/3]??((area.high-y)/(area.high-area.low))**1.5;
      entries.push([positions[i],weight]);
    }
  }
  function widthAt(amount){
    let low=Infinity, high=-Infinity;
    for(const [x,weight] of entries){
      const value=area.cx+(x-area.cx)*(1-amount/100*weight);
      const moved=positions instanceof Float32Array?Math.fround(value):value;
      low=Math.min(low,moved);high=Math.max(high,moved);
    }
    return high-low;
  }
  const initial=widthAt(origin.width), target=initial*(1-reduction/100);
  let low=reduction<0?-35:origin.width,high=reduction<0?origin.width:35;
  if(reduction<0&&target>widthAt(low)+EPS)return {reason:`从当前起点最多还能放宽约 ${((widthAt(low)/initial-1)*100).toFixed(2)}%。`};
  const minWidth=widthAt(high);
  if(target<minWidth-EPS){
    const remaining=(1-minWidth/initial)*100;
    const step=remaining>=1?1:0.1;
    const safe=Number((Math.floor(remaining/step)*step).toFixed(1));
    const reason=`从当前起点最多还能收窄约 ${remaining.toFixed(2)}%。`;
    if(safe>0 && initial*safe/100>EPS)
      return {reason:reason+` 可以输入「高度不变，这里收窄 ${safe}%」。`};
    return {reason:reason+' 这个起点可调整的余量已很小。可以保留当前形状。'};
  }
  for(let i=0;i<32;i++){
    const mid=(low+high)/2;
    if(widthAt(mid)>target)low=mid;else high=mid;
  }
  return {amount:high,initial,target};
}
export function transition(session,intent,ctx) {
  const reply=(note,next=session, previews=[])=>({note,next,previews});
  if(intent.op==='unknown')return reply('我还没听懂想怎么改。想让选中的地方变长，还是让两边往里收？也可以说“这里再尖一点”，先看看两种样子。');
  if(intent.op==='numeric')return reply(intent.reason);
  if(intent.op==='protected')return reply(intent.reason||'指令涉及受保护部件。请重新指定本次只修改的区域。');
  if(intent.op==='conflict')return reply(intent.reason||'两个轴向约束相互冲突。请明确一个修改方向。');
  if(intent.op==='sketch')return reply('可以用轮廓笔在正视示意上点一个目标边缘，也可直接说“两侧内收”。');
  if(intent.op==='status')return reply('已显示当前预览、已采用版本与下一次修改起点。');
  if(intent.op==='adopt'){
    if(session.trial||!session.active)return reply('请先选择或生成一个已通过网格检查的预览。');
    const id=(session.versions.at(-1)?.id??0)+1, shape={...session.current};
    const latest=session.versions.find(v=>v.id===session.revision);
    if(latest?.high===ctx.area.high&&latest.area===(ctx.area.weights?ctx.area:undefined)&&latest.shape.width===shape.width&&latest.shape.length===shape.length)
      return reply(`已经采用 V${latest.id}。`);
    const {axis,origin,base,lbl,reduction,increase}=session.active;
    const version={id,shape,high:ctx.area.high,candidateId:session.active.id,area:ctx.area.weights?ctx.area:undefined,
      edit:{id:session.active.id,axis,origin,base,shape,lbl,reduction,increase}};
    if(Number.isFinite(session.active.reduction))
      version.widthRequest={origin:{...session.active.origin},requestedReductionPercent:session.active.reduction};
    if(session.active.dify)version.dify=session.active.dify;
    if(Number.isFinite(increase))version.widthRequest={origin:{...origin},requestedIncreasePercent:increase};
    return reply(`已采用 V${id}。下一次新修改从这一版开始。`,{...session,adopted:shape,revision:id,versions:[...session.versions,version]});
  }
  if(!ctx?.area)return reply('请先在三维模型上点选底部控制区域。');
  const create=(axis,shape,base,lbl,origin=base)=>({axis,shape,base,lbl,origin,...candidate(ctx.positions,ctx.area,shape,base,axis)});
  const nextCandidate=(axis,label)=>{
    const cur=session.current;
    const bump=Number.isFinite(intent.value)?intent.value:(ctx.area.kind==='part'?8:20);
    return create(axis,{...cur,[axis]:Math.min(35,cur[axis]+bump)},cur,label);
  };
  if(intent.op==='compare'){
    const previews=[nextCandidate('length','A 向下延伸'),nextCandidate('width','B 两侧内收')];
    const passed=previews.filter(c=>!c.errors.length);
    if(passed.length===1){
      const active=passed[0];
      return reply('当前只有一种方向通过网格检查。已显示该预览。',{...session,current:active.shape,active,trial:null},passed);
    }
    if(!passed.length)return reply(previews.flatMap(c=>c.errors).join('；')+'。试一下尚有调整空间的方向。');
    return reply('“尖一点”可以有两种样子。A 把末端往下拉，B 把两边往里收。看旁边的对照图，点你喜欢的一张。',{...session,trial:previews},previews);
  }
  if(intent.op==='pick'){
    const active=session.trial?.[intent.choice==='A'?0:1];
    if(!active)return reply('请先生成一组候选。');
    return reply(`已选 ${intent.choice}。可以说“方向对了，幅度减半”。`,{...session,current:active.shape,active,trial:null},[active]);
  }
  if(intent.op==='half'&&session.trial)return reply('请先从这组候选中选 A 或 B，再调整幅度。');
  if(intent.op==='half'&&intent.previous==='narrow'&&
      (session.active?.axis!=='width'||session.active.shape.width<=session.active.origin.width))
    return reply('当前没有可以调轻的收窄预览。先选要改的地方，说“改细一点”，再看要不要收回来。');
  if(intent.op==='half'&&intent.previous==='widen'&&!Number.isFinite(session.active?.increase))return reply('当前没有刚放宽的预览。你可以选中想改的位置，再说“这里收窄一点”。');
  let active;
  if(intent.op==='widen'||(intent.op==='half'&&Number.isFinite(session.active?.increase))){
    if(session.trial)return reply('请先选一个方案，再接着改。');
    const refining=intent.op==='half';
    const amount=refining?session.active.increase/2:(intent.increase??8);
    if(!Number.isFinite(amount)||amount<=0)return reply('请给一个大于零的放宽比例。');
    const origin=refining?session.active.origin:session.current;
    const fit=fitMeasuredWidth(ctx,origin,-amount);
    if(fit.reason)return reply(fit.reason);
    active=create('width',{...origin,width:fit.amount},session.current,'横向放宽',origin);
    if(active.errors.length||Math.abs(active.stats.sectionAfter-fit.target)>EPS)return reply('本次宽度没有通过检查，请缩小幅度或重新选区。');
    active.increase=amount;
    return reply(`选中部位比这轮开始时宽了 ${Number(((active.stats.sectionAfter/fit.initial-1)*100).toFixed(3))}%，高度保持。可以说“太宽了，收回来一点”或“采用这版”。`,{...session,current:active.shape,active,trial:null},[active]);
  }
  const repeatRatio=intent.op==='half'&&Number.isFinite(session.active?.reduction);
  if((intent.op==='edit'&&intent.axis==='width'&&intent.reduction!==undefined)||repeatRatio){
    if(session.trial)return reply('请先选 A 或 B，确定这一轮的起点。');
    const origin=repeatRatio?session.active.origin:session.current;
    const reduction=repeatRatio?session.active.reduction/2:intent.reduction;
    const fit=fitMeasuredWidth(ctx,origin,reduction);
    if(fit.reason){
      const matching=session.versions.findLast(v=>(!ctx.area.weights||v.area?.weights===ctx.area.weights)&&v.high===ctx.area.high&&
        v.shape.width===origin.width&&v.shape.length===origin.length);
      const basis=matching?`V${matching.id}`:origin.width===0&&origin.length===0?(ctx.area.basisLabel??'原形'):
        `当前预览（延伸参数 ${Number(origin.length.toFixed(2))}，内收参数 ${Number(origin.width.toFixed(2))}）`;
      const adopted=session.revision?`已采用版为 V${session.revision}。`:'还没有已采用版。';
      return reply(`这次没有生成新形状。${fit.reason} 本次比例起点是${basis}。${adopted}`);
    }
    active=create('width',{...origin,width:fit.amount},session.current,'按总宽比例内收',origin);
    if(Math.abs(active.stats.sectionAfter-fit.target)>EPS) return reply('实测宽度未达到目标，请调整比例。');
    active.reduction=reduction;
    if(!active.errors.length){
      const actual=(1-active.stats.sectionAfter/fit.initial)*100;
      const measured=ctx.area.kind==='part'?'选区实测宽度':ctx.area.kind==='top'?'顶沿宽度':'选区下段宽度';
      const note=`${measured}比这轮开始时小了 ${Number(actual.toFixed(3))}%，高度保持。可以接着说“幅度减半”或“采用这版”。`;
      return reply(note,{...session,current:active.shape,active,trial:null},[active]);
    }
  }else if(intent.op==='edit')active=nextCandidate(intent.axis,intent.axis==='length'?'向下延伸':'两侧内收');
  else if(intent.op==='half'&&session.active){
    const {axis,origin,shape}=session.active;
    const mid={...shape,[axis]:(shape[axis]+origin[axis])/2};
    active=create(axis,mid,shape,'沿选中方向减半',origin);
  }
  if(!active)return reply('请先生成并选定返修方向。');
  if(active.errors.length)return reply(active.errors.join('；')+'。已采用版可继续使用。');
  return reply('预览通过网格检查。可继续返修，或说“采用”。',{...session,current:active.shape,active,trial:null},[active]);
}
