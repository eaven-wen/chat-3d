import * as T from './vendor/three.module.min.js';
import {surfaceFacets,structuralFacets} from './rock-facets.js';

// Authored for the approved 27 October path/platform sheet. Macro sections shape
// each stone; unequal bevels and intermediate planes are actual geometry.
const V = a => new T.Vector3(...a);
const C = h => new T.Color(h);
const mix = T.MathUtils.lerp;
const stone = new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.96,flatShading:true});
const contours = [
 [[-.90,-.66],[.25,-1],[.93,-.50],[.79,.67],[.12,1],[-.89,.72]],
 [[-.80,-.86],[.68,-.74],[1,.13],[.60,.89],[-.78,.72],[-1,-.23]],
 [[-.92,-.56],[.36,-.92],[.96,-.32],[.77,.80],[-.62,.95],[-1,.21]],
 [[-.86,-.81],[.67,-.94],[.98,.38],[.45,.94],[-.92,.63]],
 [[-.95,-.35],[-.51,-.94],[.82,-.74],[.96,.57],[.13,1],[-.81,.76]]
];
function noise(x,y,z,s=0){return Math.sin(x*3.4+y*1.35+z*2.8+s)*.49+Math.sin(x*7.3-y*3.1+z*5.7+s*.73)*.25+Math.sin(x*12.1+y*6.7-z*9.3+s)*.12;}

function pigment(p,n,s,cap,minor){
  const colorBottom=s.colorBottom??s.bottom;
  const t=T.MathUtils.clamp((p.y-colorBottom)/(s.top-colorBottom),0,1);
  const patches=noise(p.x*1.4,p.y*.72,p.z*1.4,s.seed*.63);
  const ivory=C('#fae5c6'),pearl=C('#e6d3c5'),jade=C('#9cc9ad'),blue=C('#4c8aca'),lilac=C('#9b91b1');
  if(cap){const c=ivory.clone().lerp(C('#fff0d6'),.19+patches*.13);return c.multiplyScalar(.96+minor*.065);}
  const direction=T.MathUtils.smoothstep(n.x*.82+Math.abs(n.z)*.36,-.35,.80);
  const mineral=blue.clone().lerp(jade,T.MathUtils.clamp(T.MathUtils.smoothstep(t,.12,.65)*.78+patches*.37+minor*.22,0,1));
  mineral.lerp(C('#435e91'),(1-t)*.20);
  mineral.lerp(lilac,Math.max(0,-n.x)*.13+Math.max(0,-patches)*.09);
  const warm=T.MathUtils.clamp(T.MathUtils.smoothstep(t,.32,.98)*(.44+direction*.56)+Math.max(0,direction-.70)*.22,0,.97);
  mineral.lerp(ivory,T.MathUtils.clamp(warm+patches*.12,0,.98)*(s.name==='bedrock-core'?.45:1));
  if(t>.78)mineral.lerp(pearl,Math.max(0,n.x)*.12);
  return mineral.multiplyScalar(1+minor*.065);
}

function createStone(parent,s){
  const {x,z,rx,rz,top,bottom,seed,sections}=s,angle=s.angle||0;
  // A clipped polygon with unequal narrow chamfers, rather than a regular ring.
  const polygon=contours[seed%contours.length],outline=[];
  polygon.forEach((p,k)=>{
    const prev=polygon[(k+polygon.length-1)%polygon.length],next=polygon[(k+1)%polygon.length];
    const cut=.045+.050*(.5+.5*Math.sin(seed*1.6+k*2.1));
    outline.push([mix(p[0],prev[0],cut),mix(p[1],prev[1],cut)]);
    outline.push([mix(p[0],next[0],cut),mix(p[1],next[1],cut)]);
  });
  const rings=sections.map(([t,sx,sz,dx=0,dz=0],j)=>outline.map(([u0,v0],k)=>{
    // Broaden selected chamfers in the body, then fade to the unchanged cap.
    // This produces clean diagonal shoulders without twisting the stone.
    const shapeT=s.shapeBottom===undefined?t:(mix(bottom,top,t)-s.shapeBottom)/(top-s.shapeBottom);
    const corner=Math.floor(k/2),p=polygon[corner],near=polygon[(corner+(k%2?1:polygon.length-1))%polygon.length];
    const extra=Math.sin(Math.PI*shapeT)*(.035+.055*(.5+.5*Math.sin(seed+corner*2.3)))*(s.base?.55:1);
    const u=u0+(near[0]-p[0])*extra,v=v0+(near[1]-p[1])*extra;
    const cutPhase=Math.sin(Math.floor(k/2)*2.7+j*.61+seed)*.017*Math.sin(Math.PI*shapeT);
    const minor=1+.055*Math.sin(Math.floor(k/2)*1.35+seed*.8)+cutPhase,a=u*rx*sx*minor,b=v*rz*sz*minor;
    let px=x+dx+a*Math.cos(angle)-b*Math.sin(angle),pz=z+dz+a*Math.sin(angle)+b*Math.cos(angle);
    const py=mix(bottom,top,t)+(j===0?0:Math.sin(Math.floor(k/2)*1.27+seed)*.15*Math.sin(Math.PI*shapeT)+Math.sin(k*.83+seed)*.032*shapeT);
    if(s.maxX)px=Math.min(px,s.maxX(py,pz));
    if(s.minX)px=Math.max(px,s.minX(py,pz));
    if(s.frontLimit)pz=Math.min(pz,s.frontLimit(px,py));
    // Restore only the original terminal ring of the central keel. All higher
    // rings and every surrounding foundation stone retain their v31 geometry.
    if(j===0&&s.originalTip){
      const tip=s.originalTip,ma=1+.055*Math.sin(Math.floor(k/2)*1.35+seed*.8);
      const ta=u0*rx*tip.sx*ma,tb=v0*rz*tip.sz*ma;
      return new T.Vector3(x+tip.dx+ta*Math.cos(angle)-tb*Math.sin(angle),tip.y,z+tip.dz+ta*Math.sin(angle)+tb*Math.cos(angle));
    }
    return new T.Vector3(px,py,pz);
  }));
  const pos=[],norm=[],color=[];
  function writeFacet(q,r,u,normal,isCap){const nn=r.clone().sub(q).cross(u.clone().sub(q)).normalize(),mid=q.clone().add(r).add(u).multiplyScalar(1/3),patch=noise(mid.x*4.3,mid.y*3.7,mid.z*4.2,seed)*(s.foundationRefined?.35:1);for(const p of [q,r,u]){pos.push(...p);norm.push(...nn);color.push(...pigment(p,normal,s,isCap,patch).toArray());}}
  function facet(corners,cap=false){surfaceFacets(corners,seed,cap,writeFacet);}
  const triangle=(a,b,c,cap=false)=>facet([a,b,c],cap);
  const S=outline.length;
  for(let j=0;j<rings.length-1;j++)for(let k=0;k<S;k++){
    const n=(k+1)%S,a=rings[j][k],b=rings[j][n],c=rings[j+1][k],d=rings[j+1][n];
    const faceNormal=c.clone().sub(a).cross(b.clone().sub(a)).normalize();
    const inward=!!((s.maxX&&faceNormal.x>0)||(s.minX&&faceNormal.x<0)||(s.frontLimit&&faceNormal.z>0));
    structuralFacets([a,c,d,b],seed+j*31+k*137,writeFacet,{base:!!s.base,inward});
  }
  for(const [ring,isTop] of [[rings[0],false],[rings.at(-1),true]]){
    const center=ring.reduce((v,p)=>v.add(p),new T.Vector3()).multiplyScalar(1/S);
    for(let k=0;k<S;k++)isTop?triangle(center,ring[(k+1)%S],ring[k],!s.base):triangle(center,ring[k],ring[(k+1)%S]);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(norm,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.computeBoundingSphere();
  const mesh=new T.Mesh(g,stone);mesh.name=s.name;mesh.castShadow=true;mesh.receiveShadow=true;
  mesh.userData.rock={top,bottom:s.originalTip?.y??bottom,rx,rz,x,z,seed,sections,base:!!s.base,rim:!!s.rim,role:s.role||'buttress'};
  mesh.userData.stoneSurface=true;parent.add(mesh);return mesh;
}

const tall = [
  {name:'summit-west',x:-.50,z:-.83,top:8.70,bottom:.95,rx:.83,rz:.76,seed:11,angle:-.12,role:'summit',maxX:(y)=>.10-.035*(y-2),sections:[[0,1.13,1.10,-.12,.08],[.25,1.15,1.12,-.08,.06],[.57,1.05,1.04,0,.01],[.82,.91,.92,.06,-.03],[.94,.74,.78,.15,-.06],[.98,.69,.71,.16,-.06],[1,.59,.62,.14,-.07]]},
  {name:'summit-east',x:.62,z:-.73,top:7.92,bottom:.95,rx:.76,rz:.72,seed:23,angle:.08,role:'summit',minX:(y)=>.13-.035*(y-2),sections:[[0,1.13,1.10,0,0],[.24,1.18,1.12,.03,.05],[.53,1.12,1.05,.02,.03],[.82,.96,.94,-.03,.02],[.96,.85,.82,-.01,0],[1,.71,.71,0,0]]},
  {name:'character-platform',x:1.53,z:-.02,top:6.65,bottom:.78,rx:.80,rz:.77,seed:31,angle:.04,role:'platform',minX:(y)=>.73,sections:[[0,1.20,1.14,0,0],[.29,1.23,1.12,.03,.02],[.69,1.13,1.03,.02,.02],[.92,1.02,.98,0,0],[.984,1,1,0,0],[1,.92,.91,0,0]]},
  {name:'pine-main-ledge',x:-1.25,z:1.01,top:4.55,bottom:.28,rx:.91,rz:.77,seed:42,angle:-.10,role:'platform',maxX:()=>-.45,sections:[[0,1.14,1.12,-.03,0],[.27,1.17,1.13,-.02,.02],[.65,1.13,1.07,0,0],[.91,1.03,1.00,0,0],[.98,1.01,.97,0,0],[1,.91,.88,0,0]]},
  {name:'pine-back-shoulder',x:-2.01,z:.21,top:5.15,bottom:.22,rx:.63,rz:.64,seed:52,angle:.17,sections:[[0,1.21,1.14,.01,.02],[.32,1.21,1.17,-.02,.04],[.77,1.10,1.04,0,.01],[.96,.98,.96,.02,0],[1,.86,.86,.03,0]]},
  {name:'inner-left-shoulder',x:-.68,z:.21,top:4.97,bottom:.72,rx:.47,rz:.57,seed:61,angle:-.05,maxX:()=>-.20,sections:[[0,1.1,1.14,0,0],[.45,1.16,1.13,-.01,0],[.88,.97,.95,0,0],[.97,.87,.88,.03,0],[1,.79,.78,0,0]]},
  {name:'front-right-main',x:1.62,z:1.51,top:3.67,bottom:-.32,rx:.65,rz:.64,seed:73,angle:-.09,minX:()=>.85,sections:[[0,.77,.84,.05,-.04],[.32,1.16,1.11,.03,.02],[.61,1.16,1.08,0,0],[.91,.93,.94,-.02,0],[.985,.88,.87,-.04,0],[1,.78,.76,-.04,0]]},
  {name:'right-path-shoulder',x:.99,z:2.03,top:1.81,bottom:-.7,rx:.37,rz:.42,seed:82,minX:()=>.68,sections:[[0,.53,.66,.06,-.06],[.40,1.13,1.12,.02,0],[.84,1.02,.98,0,0],[.97,.86,.91,0,0],[1,.76,.79,0,0]]},
  {name:'left-outcrop',x:-2.51,z:1.02,top:1.91,bottom:-.40,rx:.51,rz:.58,seed:94,angle:.24,sections:[[0,.54,.67,.10,0],[.38,1.12,1.1,-.04,.02],[.65,1.16,1.06,-.08,0],[.94,.93,.93,0,0],[1,.75,.77,.02,0]]},
  {name:'front-left-step',x:-1.74,z:1.94,top:1.43,bottom:-1.17,rx:.51,rz:.46,seed:104,angle:-.14,sections:[[0,.30,.39,.13,-.08],[.44,1.08,1.10,0,.01],[.83,1.08,1.01,0,0],[.98,.95,.94,0,0],[1,.82,.82,0,0]]},
  {name:'left-path-step',x:-.90,z:2.09,top:1.12,bottom:-1.18,rx:.34,rz:.41,seed:112,maxX:()=>-.54,sections:[[0,.22,.32,.10,-.06],[.46,1.16,1.09,0,0],[.91,1.05,1.02,0,0],[1,.83,.85,0,0]]},
  {name:'east-side-low',x:2.33,z:.63,top:2.01,bottom:-.65,rx:.43,rz:.62,seed:121,angle:-.20,sections:[[0,.43,.52,-.05,0],[.38,1.21,1.06,.01,0],[.76,1.06,1.02,0,0],[.97,.90,.91,0,0],[1,.77,.77,0,0]]},
  {name:'east-rear-step',x:1.81,z:-1.23,top:3.70,bottom:.0,rx:.62,rz:.60,seed:132,angle:.15,sections:[[0,1.14,1.07,0,.03],[.32,1.16,1.1,0,0],[.74,1.06,.96,.02,0],[.97,.91,.87,0,0],[1,.77,.75,0,0]]},
  {name:'west-rear-step',x:-1.76,z:-1.15,top:3.86,bottom:.0,rx:.67,rz:.67,seed:144,angle:-.16,sections:[[0,1.05,1.06,0,.05],[.35,1.20,1.14,-.03,0],[.80,1.06,.96,0,0],[.97,.88,.85,0,0],[1,.76,.76,.03,0]]},
  {name:'back-west-buttress',x:-.63,z:-1.77,top:4.56,bottom:-.32,rx:.62,rz:.47,seed:155,sections:[[0,.75,.82,.01,.06],[.36,1.17,1.12,-.05,0],[.72,1.01,.98,0,0],[.95,.89,.92,.04,0],[1,.73,.76,.03,0]]},
  {name:'back-east-buttress',x:.60,z:-1.78,top:3.86,bottom:-.5,rx:.57,rz:.47,seed:165,sections:[[0,.66,.70,0,.1],[.35,1.17,1.08,0,.03],[.71,1.12,1.04,0,0],[.97,.91,.86,0,0],[1,.77,.74,0,0]]}
];

// An opaque closed core supports both the path and its surrounding rock masses.
// It is recessed behind the sculpted buttresses; no exposed circular bowl rim.
const foundation=[
 {name:'bedrock-core',x:0,z:0,top:.60,bottom:-3.10,rx:2.60,rz:2.15,seed:177,base:true,sections:[[0,.055,.06,.10,.25],[.25,.43,.45,.04,.16],[.57,.80,.81,0,.05],[.80,.98,.98,0,0],[1,.95,.95,0,0]]},
 {name:'front-central-keel',x:.08,z:1.96,top:.89,bottom:-3.18,rx:.82,rz:.70,seed:181,base:true,rim:true,sections:[[0,.04,.06,.15,-.85],[.23,.41,.46,.08,-.45],[.57,.86,.88,0,-.09],[.91,1.02,1.01,0,0],[1,.94,.94,0,0]]},
 {name:'front-left-foundation',x:-1.17,z:1.78,top:.82,bottom:-2.70,rx:.71,rz:.65,seed:192,base:true,rim:true,sections:[[0,.06,.09,1.01,-.81],[.30,.59,.64,.42,-.41],[.68,1.0,.99,0,0],[1,.97,.98,0,0]]},
 {name:'front-right-foundation',x:1.23,z:1.75,top:.86,bottom:-2.72,rx:.70,rz:.64,seed:201,base:true,rim:true,sections:[[0,.05,.08,-1.05,-.81],[.29,.60,.63,-.43,-.41],[.71,1.02,1.02,0,0],[1,.97,.98,0,0]]},
 {name:'west-foundation',x:-2.19,z:.32,top:.84,bottom:-1.96,rx:.77,rz:.85,seed:214,base:true,rim:true,sections:[[0,.12,.15,1.13,.10],[.36,.68,.65,.23,.04],[.76,1.04,1.02,0,0],[1,.96,.96,0,0]]},
 {name:'east-foundation',x:2.13,z:.19,top:.84,bottom:-2.02,rx:.77,rz:.85,seed:224,base:true,rim:true,sections:[[0,.10,.15,-1.14,.08],[.34,.65,.69,-.22,0],[.74,1.04,1.02,0,0],[1,.96,.96,0,0]]},
 {name:'back-west-foundation',x:-1.39,z:-1.41,top:.83,bottom:-2.29,rx:.90,rz:.70,seed:237,base:true,rim:true,sections:[[0,.08,.09,.86,.84],[.31,.66,.64,.22,.28],[.75,1.05,1.02,0,0],[1,.98,.94,0,0]]},
 {name:'back-east-foundation',x:1.24,z:-1.41,top:.84,bottom:-2.24,rx:.93,rz:.72,seed:241,base:true,rim:true,sections:[[0,.08,.09,-.82,.83],[.33,.65,.64,-.18,.27],[.76,1.05,1.03,0,0],[1,.97,.95,0,0]]}
];


function refineFoundation(s){
 // The core stays inside the buttresses. Seven unequal mineral masses now
 // describe the silhouette instead of a smooth bowl behind clipped fingers.
 if(s.name==='bedrock-core')return {...s,bottom:-2.86,colorBottom:s.bottom,sections:[
  [0,.24,.25,.03,.12],[.30,.40,.42,.02,.08],
  [.65,.70,.73,0,.03],[1,.95,.95,0,0]
 ],foundationRefined:true};
 // bottom, end-width, end-depth, inward lean x/z, lower shoulder height.
 const form={
  'front-central-keel':[-3.00,.45,.46,.04,-1.34,.24],
  'front-left-foundation':[-2.72,.47,.48,.85,-1.09,.30],
  'front-right-foundation':[-2.82,.43,.46,-.88,-1.07,.26],
  'west-foundation':[-2.45,.48,.48,1.54,-.04,.31],
  'east-foundation':[-2.52,.45,.48,-1.50,.01,.28],
  'back-west-foundation':[-2.64,.44,.48,1.01,.94,.27],
  'back-east-foundation':[-2.57,.47,.45,-.88,.95,.32]
 }[s.name];
 const [bottom,ex,ez,dx,dz,h]=form;
 const top=s.sections.at(-1);
 const originalTip=s.name==='front-central-keel'?{y:s.bottom,sx:s.sections[0][1],sz:s.sections[0][2],dx:s.sections[0][3],dz:s.sections[0][4]}:undefined;
 return {...s,bottom,colorBottom:s.bottom,foundationRefined:true,originalTip,sections:[
  [0,ex,ez,dx,dz],
  [h,.64,.67,dx*(1-h),dz*(1-h)],
  [.78,1.01,1.01,dx*.22,dz*.22],
  [1,top[1],top[2],0,0]
 ]};
}

function createPath(parent){
  // z, center x, half-width, y. The passage broadens into an unmarked terrace.
  const stations=[[2.42,-.02,.46,.94],[2.29,-.03,.65,.98],[1.83,.06,.63,1.00],[1.27,.25,.53,1.16],[.72,.23,.43,1.32],[.22,.19,.37,1.48],[.02,.22,.33,1.56]];
  const route=[];
  stations.forEach((r,i)=>{if(i>1&&i<stations.length-1){route.push([r[0]+.024,r[1],r[2],r[3]-.010]);route.push([r[0],r[1],r[2],r[3]-.018]);route.push([r[0]-.022,r[1],r[2],r[3]+.008]);}else route.push(r);});
  const top=[];
  for(let i=0;i<route.length;i++){const [z,x,w,y]=route[i];top.push(V([x-w,y+.006*Math.sin(z*3),z+.13*Math.sin(z*3.3)]));}
  for(let i=route.length-1;i>=0;i--){const [z,x,w,y]=route[i];top.push(V([x+w,y-.006*Math.sin(z*3),z-.12*Math.sin(z*3.3)]));}
  const p=[],n=[],colors=[];
  function face(a,b,c,cap){surfaceFacets([a,b,c],401,cap,(q,r,u,normal,isCap)=>{const nn=r.clone().sub(q).cross(u.clone().sub(q)).normalize(),mid=q.clone().add(r).add(u).multiplyScalar(1/3),variation=noise(mid.x*4,mid.y*2,mid.z*4);for(const v of [q,r,u]){p.push(...v);n.push(...nn);const col=isCap?C('#efdbbc').lerp(C('#d1d9bd'),.10+variation*.10).multiplyScalar(.96+variation*.055):C('#95c8b5').lerp(C('#f0dfc7'),T.MathUtils.clamp((v.y-.15)/.65,0,1));colors.push(...col.toArray());}});}
  const N=route.length;
  for(let i=0;i<N-1;i++){const a=top[i],b=top[2*N-1-i],c=top[i+1],d=top[2*N-2-i];face(a,b,c,true);face(b,d,c,true);}
  const lower=top.map(v=>new T.Vector3(v.x*.88,.38,v.z*.93));
  for(let i=0;i<top.length;i++){const k=(i+1)%top.length;face(top[i],top[k],lower[i],false);face(lower[i],top[k],lower[k],false);}
  // Closed floor, triangulated using the same strip correspondence.
  for(let i=0;i<N-1;i++){const a=lower[i],b=lower[2*N-1-i],c=lower[i+1],d=lower[2*N-2-i];face(a,c,b,false);face(b,c,d,false);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeBoundingSphere();
  const m=new T.Mesh(g,stone);m.name='continuous-mountain-path';m.castShadow=true;m.receiveShadow=true;m.userData.stoneSurface=true;m.userData.rock={role:'path',top:1.56,bottom:.38};parent.add(m);
  return route;
}

function embeddedRearStone(s){
 if(!['east-rear-step','west-rear-step','back-west-buttress','back-east-buttress'].includes(s.name))return s;
 const oldBottom=s.x<0?-2.48:-2.26,bottom=s.x<0?-1.28:-1.18,span=s.top-bottom;
 return {...s,bottom,colorBottom:oldBottom,shapeBottom:oldBottom,sections:[
  [0,.19,.21,-s.x*.48,-s.z*.43],
  [(-.70-bottom)/span,.63,.67,-s.x*.24,-s.z*.21],
  ...s.sections.map(([t,...rest])=>[(mix(s.bottom,s.top,t)-bottom)/span,...rest])
 ]};
}

export function createRocks(){const rocks=new T.Group();rocks.name='granite-mountain';foundation.forEach(s=>createStone(rocks,refineFoundation(s)));tall.forEach(s=>createStone(rocks,embeddedRearStone(s)));const route=createPath(rocks);rocks.userData.path=route;rocks.userData.reference='rock-design-review-20261027/05-mountain-path-platform.png';return rocks;}
