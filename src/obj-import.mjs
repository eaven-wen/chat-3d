import * as T from 'three';
import {triangulateFace} from './polygon.mjs';

const sourceLayout=new WeakMap();

export function parseObj(text){
  const vertices=[], faces=[],faceNames=[],layout=[]; let name='';
  for(const [i,line] of text.split(/\r?\n/).entries()){
    const [kind,...args]=line.split('#')[0].trim().split(/\s+/);
    const fail=message=>{throw Error(`OBJ 第 ${i+1} 行：${message}`);};
    if(['g','o','s','vt','vn','mtllib','usemtl'].includes(kind))layout.push([kind,args.join(' ')]);
    if(kind==='g'||kind==='o')name=args.join(' ').slice(0,100);
    if(kind==='v'){
      if(![3,4,6].includes(args.length) || (args.length===4&&Number(args[3])!==1) || args.some(x=>!Number.isFinite(Number(x)) || Math.abs(Number(x))>1e9))
        fail('需要三个有限的顶点坐标，坐标绝对值上限为 10⁹。');
      layout.push(['v',vertices.length,args.slice(3).join(' ')]);
      vertices.push(...args.slice(0,3).map(Number));
      if(vertices.length>600000)fail('顶点数超过 200,000。');
    }
    if(kind==='f'){
      if(args.length<3||args.length>128)fail('每个面需有 3 到 128 个顶点。');
      const indices=args.map(ref=>{
        if(!/^-?\d+(?:\/-?\d+(?:\/-?\d+)?|\/\/-?\d+)?$/.test(ref)) fail('无效的面索引。');
        const n=Number(ref.split('/')[0]);
        const index=n<0 ? vertices.length/3+n : n-1;
        if(!Number.isSafeInteger(index)||index<0||(n<0&&index>=vertices.length/3))fail('面索引越界。');
        return index;
      });
      if(new Set(indices).size!==indices.length)fail('面包含重复顶点。');
      if(indices.length>3&&indices.some(index=>index>=vertices.length/3))fail('多边形引用了尚未定义的顶点。');
      const tris=indices.length===3?[[0,1,2]]:triangulateFace(indices,vertices,fail);
      for(const corners of tris){
        faces.push(...corners.map(k=>indices[k]));faceNames.push(name);
        layout.push(['f',corners.map(k=>args[k])]);
      }
      if(faces.length>1200000)fail('三角面数超过 400,000。');
    }
  }
  if(!faces.length || faces.some(i=>i>=vertices.length/3))throw Error('OBJ 缺少有效三角面，或面索引越界。');
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<faces.length;i+=3){
    a.fromArray(vertices,faces[i]*3);
    b.fromArray(vertices,faces[i+1]*3).sub(a);
    c.fromArray(vertices,faces[i+2]*3).sub(a);
    if(!b.cross(c).lengthSq())throw Error('OBJ 含有零面积三角面，请清理后重新导出。');
  }
  const source={vertices:Float64Array.from(vertices),faces:Uint32Array.from(faces),faceNames};
  sourceLayout.set(source,layout);
  return source;
}

export function importedAsset(source, name, key, axis){
  const vertical='XYZ'.indexOf(axis[1]), sign=axis[0]==='-'?-1:1;
  const x=(vertical+2)%3,z=(vertical+1)%3;
  const box=new T.Box3().setFromArray(source.vertices), center=box.getCenter(new T.Vector3()).toArray();
  const size=box.getSize(new T.Vector3()).toArray();
  const unit=Math.max(...size);
  const positions=source.vertices.map((_,i)=>{
    const base=i-i%3,j=[x,vertical,z][i%3];
    return (source.vertices[base+j]-center[j]) / unit * (i%3===1?sign:i%3===2?sign:1);
  });
  const geometry=new T.BufferGeometry();
  geometry.setIndex(new T.BufferAttribute(source.faces,1));
  geometry.setAttribute('position',new T.BufferAttribute(Float32Array.from(positions),3));
  geometry.computeVertexNormals();
  const target=new T.Mesh(geometry,new T.MeshStandardMaterial({color:'#74999c',side:T.DoubleSide,roughness:.8}));
  target.name='imported-mesh';
  const root=new T.Group();
  root.add(target);
  return {key,source,root,target,positions,axis,unit,xAxis:'XYZ'[x],x,vertical,z,sign,center,area:null,
    entry:{label:name,target:'导入网格'}};
}

export function exportImported(data, edited, id){
  const {source,positions,unit,x,vertical,z,sign}=data;
  const text=[`# 版本 ${id}`];
  function vertex(i,suffix=''){
    const xyz=Array.from(source.vertices.subarray(i,i+3));
    xyz[x]+=(edited[i]-positions[i])*unit;
    xyz[vertical]+=(edited[i+1]-positions[i+1])*unit*sign;
    xyz[z]+=(edited[i+2]-positions[i+2])*unit*sign;
    return 'v '+xyz.join(' ')+(suffix?' '+suffix:'');
  }
  const layout=sourceLayout.get(source);
  if(layout){
    const changed=edited.some((value,i)=>value!==positions[i]);
    for(const [kind,value,extra] of layout){
      if(kind==='v')text.push(vertex(value,extra));
      else if(kind==='f'){
        const refs=changed?value.map(ref=>ref.split('/').slice(0,2).join('/').replace(/\/$/,'')):value;
        text.push('f '+refs.join(' '));
      }else if(kind!=='vn'||!changed)text.push(kind+' '+value);
    }
    return text.join('\n')+'\n';
  }
  for(let i=0;i<edited.length;i+=3)text.push(vertex(i));
  let previous='';
  for(let i=0;i<source.faces.length;i+=3){const name=source.faceNames?.[i/3]||''; if(name!==previous){text.push('g '+name);previous=name;}text.push('f '+Array.from(source.faces.subarray(i,i+3),v=>v+1).join(' '));}
  return text.join('\n')+'\n';
}

export function projectedArea(positions, project, box){
  const {left,right,top,bottom}=box;
  const active=[];
  for(let i=0;i<positions.length;i+=3){
    const p=project(positions,i);
    const edge=Math.min(p.x-left,right-p.x,p.y-top,bottom-p.y);
    if(edge>0)active.push({index:i/3,y:positions[i+1],x:positions[i],z:positions[i+2],edge});
  }
  if(active.length<4 || active.length===positions.length/3)throw Error('框内须有至少四个顶点，并留出一部分模型在框外。');
  let low=Infinity,high=-Infinity;
  for(const p of active){low=Math.min(low,p.y);high=Math.max(high,p.y);}
  if(high-low<1e-6)throw Error('选区没有足够的高度。请框住至少两层顶点。');
  const weights=new Float64Array(positions.length/3),evalMask=new Uint8Array(weights.length);
  const feather=Math.min(right-left,bottom-top)*.12;
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,count=0,affected=0;
  for(const p of active){
    const f=Math.min(1,p.edge/feather);
    weights[p.index]=((high-p.y)/(high-low))**1.5 * f*f*(3-2*f);
    if(weights[p.index]>0)affected++;
    if(weights[p.index] && p.y<=low+.62*(high-low)){
      evalMask[p.index]=1;
      count++;
      minX=Math.min(minX,p.x);maxX=Math.max(maxX,p.x);
      minZ=Math.min(minZ,p.z);maxZ=Math.max(maxZ,p.z);
    }
  }
  if(count<3 || maxX-minX<1e-6)throw Error('选区下段的横向宽度无法测量。请从正面框住该处两侧。');
  return {low,high,cx:(minX+maxX)/2,cz:(minZ+maxZ)/2,weights,evalMask,count,affected};
}

// Work in the orientation the user confirmed. Both sides of a rim are included.
export function topBand(positions){
  let minY=Infinity,high=-Infinity;
  for(let i=1;i<positions.length;i+=3){minY=Math.min(minY,positions[i]);high=Math.max(high,positions[i]);}
  const height=(high-minY)/4,low=high-height;
  if(!(height>1e-6))throw Error('模型没有足够的高度，请检查摆放方向。');
  const weights=new Float64Array(positions.length/3),evalMask=new Uint8Array(weights.length);
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,count=0,affected=0;
  for(let i=0;i<positions.length;i+=3){
    const [x,y,z]=positions.subarray(i,i+3);
    if(y<=low)continue;
    const t=(y-low)/height;
    weights[i/3]=t*t*(3-2*t);affected++;
    if(high-y>height*1e-5)continue;
    evalMask[i/3]=1;count++;
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
  }
  if(count<3||maxX-minX<1e-6||maxZ-minZ<1e-6)
    throw Error('最高处没有足够宽的平面。请改用鼠标框选。');
  return {kind:'top',low,high,cx:(minX+maxX)/2,cz:(minZ+maxZ)/2,weights,evalMask,count,affected};
}

// Keep the original box or rim so removing a lock restores exactly those vertices.
export function protectArea(positions,area,locks){
  const original=area.unlockedArea??area;
  if(!locks.length&&!area.unlockedArea)return {...original,locks:[]};
  const weights=locks.length?original.weights.slice():original.weights;
  const evalMask=locks.length?original.evalMask.slice():original.evalMask;
  let affected=original.affected,count=original.count;
  for(const lock of locks)for(const i of lock.ids){
    if(weights[i]>0){weights[i]=0;affected--;}
    if(evalMask[i]){evalMask[i]=0;count--;}
  }
  if(count<3)throw Error('保护范围盖住了要测量的位置。请缩小保护区，或换一块选区。');
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(let i=0;i<evalMask.length;i++){
    if(!evalMask[i])continue;
    const x=positions[i*3],z=positions[i*3+2];
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);
  }
  if(maxX-minX<1e-6)throw Error('剩下的选区测不出宽度。请缩小保护区，或重新框住两侧。');
  return {...original,...(locks.length?{unlockedArea:original}:{}),locks:[...locks],weights,evalMask,count,affected,cx:(minX+maxX)/2,cz:(minZ+maxZ)/2};
}
