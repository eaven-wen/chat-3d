import * as T from 'three';
import {createLandscape} from './legacy/landscape.js';
import {createCharacter} from './legacy/character.js';
import {region} from './engine.mjs';

export const catalog={rock:{label:'瓶子里的云',target:'中央岩尖',band:1.1},tee:{label:'三通接头 · 原 CAD 三角网格',target:'下接口',band:4.5}};

export function parseTee(bytes) {
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),count=d.getUint32(80,true);
  if(84+count*50!==d.byteLength){
    const text=new TextDecoder().decode(bytes),coords=[];
    for(const [,x,y,z] of text.matchAll(/\bvertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g))coords.push(Number(x),Number(z),-Number(y));
    if(coords.length===0||coords.length%9||!coords.every(Number.isFinite))throw Error('三通 STL 无法读取。');
    return new Float32Array(coords);
  }
  const positions=new Float32Array(count*9);
  for(let i=0;i<count;i++)for(let j=0;j<3;j++) {
    const offset=84+i*50+12+j*12, index=i*9+j*3;
    positions[index]=d.getFloat32(offset,true);
    positions[index+1]=d.getFloat32(offset+8,true);
    positions[index+2]=-d.getFloat32(offset+4,true);
  }
  return positions;
}

export function asset(key,teeBytes){
  const entry=catalog[key];
  if(!entry)throw Error('没有这个模型。');
  let root,target;
  if(key==='rock'){
    const landscape=createLandscape();root=new T.Group();root.add(landscape.group);
    landscape.group.scale.set(1.43,1,1.26);
    // Keep the original surrounding rock, pine and character meshes in the study.
    const person=createCharacter();const [x,y,z]=landscape.characterPosition;
    person.position.set(x*1.43,y,z*1.26);person.rotation.y=-.08;person.scale.setScalar(landscape.characterScale);root.add(person);
    // Hide volumetric boxes, which require their own opaque-depth render pass.
    landscape.belt.visible=false;landscape.floating.visible=false;
    target=landscape.rocks.getObjectByName('front-central-keel');
  } else {
    const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(parseTee(teeBytes),3));geo.computeVertexNormals();
    target=new T.Mesh(geo,new T.MeshStandardMaterial({color:'#719da5',roughness:.65}));target.name='tee-source';
    root=new T.Group();root.add(target);
  }
  const positions=target.geometry.attributes.position.array.slice();
  let low=Infinity,top=-Infinity;
  for(let i=1;i<positions.length;i+=3){low=Math.min(low,positions[i]);top=Math.max(top,positions[i]);}
  const area=region(positions,{low,high:low+entry.band});
  root.updateMatrixWorld(true);
  return {root,target,positions,low,top,entry,area};
}

// OBJ stores the complete selected object (both tee bodies), with untouched topology.
export function obj(asset, positions, label='修形') {
  let text=`# ${label}\n# original coordinate scale retained\no ${asset.target.name}\n`;
  const [sx,sy,sz]=asset.target.getWorldScale(new T.Vector3()).toArray();
  for(let i=0;i<positions.length;i+=3)text+=`v ${positions[i]*sx} ${positions[i+1]*sy} ${positions[i+2]*sz}\n`;
  const index=asset.target.geometry.index;
  for(let i=0;i<(index?.count??positions.length/3);i+=3)text+=`f ${index?index.getX(i)+1:i+1} ${index?index.getX(i+1)+1:i+2} ${index?index.getX(i+2)+1:i+3}\n`;
  return text;
}
