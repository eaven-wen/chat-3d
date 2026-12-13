// Called by the Dify code node. Keep all externally referenced helpers in the
// generated node, which runs in Dify's isolated JavaScript environment.
export function quickRoute({query}) {
  const model = {path:'model', message:''};
  if (typeof query !== 'string' || !query.startsWith('WORKBENCH14 ')) return model;
  let packet;
  try { packet = JSON.parse(query.slice('WORKBENCH14 '.length)); }
  catch { return {path:'rule',message:'无法读取选区。请在工作台重新生成请求。'}; }
  if (!packet || typeof packet.requestId !== 'string' || !packet.requestId ||
      typeof packet.stateId !== 'string' || !packet.stateId) {
    return {path:'rule',message:'缺少本轮请求或版本标识。请在工作台重新生成请求。'};
  }
  function reply(intent, reason, trace) {
    return {path:'rule',message:'BRIDGE14 '+JSON.stringify({
      requestId:packet.requestId,stateId:packet.stateId,route:'rule',
      intent,reason,trace:[trace],receipt:packet.receipt??null
    })};
  }
  const {selection,version,available} = packet;
  if (!selection || typeof selection.target !== 'string' || !selection.target.trim() ||
      !Number.isInteger(selection.evaluated) || selection.evaluated < 1 ||
      !Array.isArray(available) || !Array.isArray(version?.pending) ||
      typeof packet.query !== 'string' || !packet.query.trim()) {
    return reply(null,'请在网页点好要改的部位，再发这句话。','缺少有效选区或版本');
  }
  if (![selection.protected,selection.otherTargets].every(xs=>Array.isArray(xs)&&xs.every(x=>typeof x==='string')) ||
      (selection.targetBase!=null && typeof selection.targetBase!=='string')) {
    return reply(null,'部位名称无法读取，请重新点选。','选区格式不完整');
  }
  const resolved=resolveSelection(packet.query,selection);
  const intent=plan(packet.query,selection);
  if(intent.op==='details')return reply(null,describeEdit(packet,intent),'说明当前选区和对应预览的网格实测');
  if (['conflict','numeric','protected'].includes(intent.op)) {
    return reply(null,intent.reason||'请保留保护区，只描述点中部位的改动。','范围、单位或要求冲突');
  }
  // A full sentence must match. Substring matches in the shared general parser
  // are useful hints for models but can drop a second clause or a negation.
  const q=normalizeShapeConstraints(resolved.text).normalize('NFKC').trim().replace(/[。！!]+$/u,'').replace(/[\s,，]/gu,'');
  const target='(?:这里|这块|选区|当前选区|它)';
  if(intent.op==='compare'&&/^(?:这里|这块|选区)?(?:再尖一点|收尖一点|更尖一些|比较两种)$/.test(q)){
    if(!available.some(a=>a==='width'||a==='length'))return reply(null,askDirection(packet),'核对可用方向');
    return reply(intent,'','比较可行的实际轮廓');
  }
  if(intent.op==='edit'&&intent.axis==='length'&&/^(?:请)?(?:把)?(?:这里|这块|它|选区)?(?:再)?(?:向下|往下)?(?:拉长|延长|延伸)(?:一点|一些)?$/.test(q)){
    return available.includes('length')?reply(intent,'','沿选区向下延伸'):reply(null,askDirection(packet),'当前无法延伸');
  }
  // plan only returns widen for a complete, single widening request, including its percentage.
  if(intent.op==='widen'){
    return available.includes('widen')?reply(intent,'','横向放宽当前选区'):reply(null,askDirection(packet),'当前无法放宽');
  }
  const amount='(?:一点|一点点|一些|些|点|[0-9]+(?:\\.[0-9]+)?%|百分之[零〇一二两三四五六七八九十]+)?';
  const side=new RegExp('^(?:请)?(?:高度不变|高度照旧|保持高度)?(?:只)?(?:把|将|让)?'+target+'?(?:的)?(?:再|稍微)?(?:改细|收窄|变细|总宽减少|总宽度减少|宽度减少)'+amount+'(?:高度不变|高度照旧|保持高度)?$');
  if (intent.op==='edit' && intent.axis==='width' && side.test(q)) {
    if (!available.includes('width') && intent.reduction===undefined)
      return reply(null,'当前选区无法继续收窄。请调整选区。','当前方向不可用');
    return reply(intent,'','已核对选区，按明确的横向收窄要求执行');
  }
  if (intent.op==='half' && (intent.previous==='narrow' ||
      /^(?:(?:这个)?方向对了)?(?:但)?(?:刚才的改动减半|刚才那次改动减半|上次的改动减半|幅度减半|少收一半)$/.test(q))) {
    if (!version.current || version.pending.length) return reply(null,'先选中一个预览，再说幅度减半。','核对本轮返修起点');
    return reply(intent,'','沿当前候选的起点和方向减半');
  }
  if (intent.op==='pick') {
    if (version.pending.length < (intent.choice==='B'?2:1)) return reply(null,'当前没有对应的候选，请先生成预览。','核对候选列表');
    return reply(intent,'','在本轮候选中选择');
  }
  if (intent.op==='adopt') {
    if (!version.current || version.pending.length) return reply(null,'先选定要采用的预览。','核对待采用版本');
    return reply(intent,'','采用当前预览');
  }
  if (intent.op==='viewAdopted' || intent.op==='status') return reply(intent,'','查询当前版本');
  if (packet.query.trim()==='查看测量回执') return reply({op:'audit'},'','读取工作台回执');
  return model;
}
