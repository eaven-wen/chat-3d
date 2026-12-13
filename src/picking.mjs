// Group faces that share an entire edge and an OBJ group label. Two pieces
// touching at just one vertex keep separate identities; their shared point is pinned.
export function surfaceIndex(source) {
  const {faces,faceNames}=source;
  const vertices=source.vertices.length/3, faceCount=faces.length/3;
  const parent=Int32Array.from({length:faceCount},(_,i)=>i);
  const ownersByName=new Map(), offsets=new Uint32Array(vertices+1);
  // OBJ patches can duplicate positions along a seam. Join only opposite open
  // edges of the same named group. Keep the original indices for export.
  const canonical=new Uint32Array(vertices),points=new Map();
  for(let i=0;i<vertices;i++){
    const p=i*3,key=source.vertices[p]+','+source.vertices[p+1]+','+source.vertices[p+2];
    if(!points.has(key))points.set(key,i);
    canonical[i]=points.get(key);
  }
  function root(f){
    while(parent[f]!==f){parent[f]=parent[parent[f]];f=parent[f];}
    return f;
  }
  for(let f=0;f<faceCount;f++){
    const name=faceNames?.[f]??'';
    if(!ownersByName.has(name))ownersByName.set(name,new Map());
    const edges=ownersByName.get(name);
    for(let j=0;j<3;j++){
      const a=faces[f*3+j], b=faces[f*3+(j+1)%3];
      const key=Math.min(a,b)*vertices+Math.max(a,b);
      const previous=edges.get(key);
      if(previous===undefined)edges.set(key,{f,a,b,count:1});
      else {parent[root(f)]=root(previous.f);previous.count++;}
      offsets[a+1]++;
    }
  }
  const nameCount=ownersByName.size;
  const twins=new Map();
  function joinTwins(a,b){
    if(a===b)return;
    if(!twins.has(a))twins.set(a,new Set());
    if(!twins.has(b))twins.set(b,new Set());
    twins.get(a).add(b);twins.get(b).add(a);
  }
  for(const edges of ownersByName.values()){
    if(points.size===vertices)break;
    const borders=new Map();
    for(const edge of edges.values()){
      const a=canonical[edge.a],b=canonical[edge.b];
      const key=Math.min(a,b)*vertices+Math.max(a,b);
      let record=borders.get(key);
      if(!record){record={count:0,first:edge,second:null};borders.set(key,record);}
      record.count+=edge.count;
      if(edge!==record.first)record.second=edge;
    }
    for(const {count,first,second} of borders.values()){
      if(count===2&&second&&canonical[first.a]===canonical[second.b]&&canonical[first.b]===canonical[second.a]){
        parent[root(first.f)]=root(second.f);
        joinTwins(first.a,second.b);joinTwins(first.b,second.a);
      }
    }
  }
  ownersByName.clear();
  for(let v=1;v<offsets.length;v++)offsets[v]+=offsets[v-1];
  const next=offsets.slice(),incident=new Uint32Array(faces.length);
  for(let i=0;i<faces.length;i++)incident[next[faces[i]]++]=Math.floor(i/3);
  for(let f=0;f<faceCount;f++)parent[f]=root(f);
  const groups=new Map(),seam=new Uint8Array(vertices);
  let used=0;
  for(let v=0;v<vertices;v++){
    const start=offsets[v],end=offsets[v+1];
    if(start===end)continue;
    used++;
    const first=parent[incident[start]];
    for(let p=start;p<end;p++){
      const id=parent[incident[p]];
      if(first!==id)seam[v]=1;
      if(!groups.has(id))groups.set(id,[]);
      const ids=groups.get(id);
      if(ids[ids.length-1]!==v)ids.push(v);
    }
  }
  return {groups,component:parent,offsets,incident,seam,nameCount,used,twins};
}

function enqueue(heap,item) {
  let k=heap.length;
  heap.push(item);
  while(k>0){
    const p=(k-1)>>1;
    if(heap[p].distance<=item.distance)break;
    heap[k]=heap[p];k=p;
  }
  heap[k]=item;
}

function dequeue(heap) {
  const first=heap[0], last=heap.pop();
  if(!heap.length)return first;
  let k=0,child=1;
  while(child<heap.length){
    if(child+1<heap.length&&heap[child+1].distance<heap[child].distance)child++;
    if(heap[child].distance>=last.distance)break;
    heap[k]=heap[child];k=child;child=2*k+1;
  }
  heap[k]=last;
  return first;
}

export function pickSurface(model,faceIndex,hit,radius=.14,mode='auto'){
  const {source,positions}=model, {faces}=source;
  if(!Number.isInteger(faceIndex)||faceIndex<0||faceIndex>=faces.length/3)
    throw Error('请点在能看见的模型表面。');
  const idx=model.surfaceIndex??=surfaceIndex(source);
  const id=idx.component[faceIndex],group=idx.groups.get(id);
  const sourceName=source.faceNames?.[faceIndex]||'部件 '+(group[0]+1);
  const baseName=model.partNames?.get(id)??sourceName;
  const whole=mode==='component'||(mode==='auto'&&idx.groups.size>1
    &&(idx.nameCount>1||group.length<idx.used*.8));
  if(whole){
    return {name:baseName,baseName,sourceName,componentId:id,ids:group,pinned:group.filter(i=>idx.seam[i]),mode:'component'};
  }
  if(!Number.isFinite(radius)||radius<=0)throw Error('请设置大于零的点选范围。');
  // Hit coordinates are on the displayed mesh, which can be a deformed preview.
  // Measure brush distances in that same space. Settings still deform the original.
  const surface=model.target?.geometry?.attributes?.position?.array??positions;
  const heap=[], distance=new Map();
  function visit(i,d){
    if(d>=radius||d>=(distance.get(i)??Infinity))return;
    distance.set(i,d);enqueue(heap,{i,distance:d});
  }
  for(let j=0;j<3;j++){
    const i=faces[3*faceIndex+j],k=3*i;
    visit(i,Math.hypot(surface[k]-hit.x,surface[k+1]-hit.y,surface[k+2]-hit.z));
  }
  while(heap.length){
    const {i,distance:d}=dequeue(heap);
    if(distance.get(i)!==d)continue;
    for(const twin of idx.twins.get(i)??[])visit(twin,d);
    for(let p=idx.offsets[i];p<idx.offsets[i+1];p++){
      const f=idx.incident[p];
      if(idx.component[f]!==id)continue;
      for(let j=0;j<3;j++){
        const v=faces[3*f+j];
        if(v===i)continue;
        const step=Math.hypot(surface[3*i]-surface[3*v],surface[3*i+1]-surface[3*v+1],surface[3*i+2]-surface[3*v+2]);
        visit(v,d+step);
      }
    }
  }
  const ids=[...distance.keys()].sort((a,b)=>a-b);
  if(ids.length<3)throw Error('点到的表面顶点太稀。请扩大点选范围或切换到整块部件。');
  const strength=ids.map(i=>{
    const t=Math.min(1,(radius-distance.get(i))/(radius*.55));
    return t*t*(3-2*t);
  });
  return {name:baseName+' · 点击处附近',baseName,sourceName,componentId:id,ids,strength,pinned:ids.filter(i=>idx.seam[i]),mode:'patch',radius};
}

export function partArea(positions,part,locks){
  const weights=new Float64Array(positions.length/3),evalMask=new Uint8Array(weights.length);
  const locked=new Set(part.pinned??[]);
  for(const lock of locks)for(const i of lock.ids)locked.add(i);
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,low=Infinity,high=-Infinity;
  let affected=0,count=0;
  for(const [k,i] of part.ids.entries()){
    if(locked.has(i))continue;
    weights[i]=part.strength?.[k]??1;
    affected++;
    low=Math.min(low,positions[3*i+1]);high=Math.max(high,positions[3*i+1]);
    // Measure the strongly affected core. The feather band gradually returns
    // to the original surface and should not determine the reported width.
    if(weights[i]<.5)continue;
    evalMask[i]=1;count++;
    const x=positions[3*i],z=positions[3*i+2];
    x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);
  }
  if(affected<3)throw Error('这里已被保护、处在共用接缝，或剩余点太少。请换一个位置。');
  if(count<3||x1-x0<1e-6)throw Error('可测量的中心区域太小。请扩大选区，或选一个横向较宽的位置。');
  return {kind:'part',part,locks:[...locks],low,high,cx:(x0+x1)/2,cz:(z0+z1)/2,
    weights,evalMask,count,affected};
}
