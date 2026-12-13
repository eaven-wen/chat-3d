import * as T from './vendor/three.module.min.js';
const V=a=>new T.Vector3(...a),col=h=>new T.Color(h);
const wood=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1});
const green=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.95});
const rnd=(n)=>{const q=Math.sin(n*127.1+311.7)*43758.5453;return q-Math.floor(q);};
function batch(material,name){return {p:[],n:[],c:[],idx:[],material,name};}
function append(b,g,color,matrix=new T.Matrix4()) {const p=g.attributes.position,n=g.attributes.normal,off=b.p.length/3,normalMatrix=new T.Matrix3().getNormalMatrix(matrix);for(let i=0;i<p.count;i++){const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(matrix),nn=new T.Vector3().fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();b.p.push(...v);b.n.push(...nn);const shade=.88+.12*Math.max(0,nn.y);let c=color.clone().multiplyScalar(shade);if(b.name==='pine-sculpted-needle-sprays'){const up=T.MathUtils.smoothstep(nn.y,-.35,.8);c=col('#2b5548').lerp(color,.44+.56*up);c.lerp(col('#829b69'),Math.pow(Math.max(0,nn.y),3)*.13);}else if(b.material===wood){const face=T.MathUtils.clamp(.43-nn.x*.24+nn.z*.20+nn.y*.12,0,1);c=col('#625c52').lerp(col('#c8af88'),face);}b.c.push(c.r,c.g,c.b);}const ind=g.index?.array||Array.from({length:p.count},(_,i)=>i);for(const i of ind)b.idx.push(i+off);}
function finish(b,parent){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(b.n,3));g.setAttribute('color',new T.Float32BufferAttribute(b.c,3));g.setIndex(b.idx);g.computeBoundingSphere();const m=new T.Mesh(g,b.material);m.name=b.name;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function branch(b,points,radii,seed=0){const curve=new T.CatmullRomCurve3(points.map(V),false,'catmullrom',.18),N=Math.max(6,(points.length-1)*4),S=9,frames=curve.computeFrenetFrames(N,false),p=[],idx=[];for(let i=0;i<=N;i++){const t=i/N,f=t*(radii.length-1),j=Math.min(radii.length-2,Math.floor(f)),r=T.MathUtils.lerp(radii[j],radii[j+1],f-j),q=curve.getPoint(t);for(let k=0;k<S;k++){const a=2*Math.PI*k/S,rr=r*(1+.035*Math.sin(k*2+seed));p.push(...q.clone().addScaledVector(frames.normals[i],Math.cos(a)*rr).addScaledVector(frames.binormals[i],Math.sin(a)*rr));}}
for(let i=0;i<N;i++)for(let k=0;k<S;k++){const a=i*S+k,bb=i*S+(k+1)%S,c=a+S,d=bb+S;idx.push(a,bb,c,bb,d,c);}p.push(...curve.getPoint(0),...curve.getPoint(1));const start=p.length/3-2;for(let k=0;k<S;k++)idx.push(start,(k+1)%S,k,start+1,N*S+k,N*S+(k+1)%S);const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();
// Broad facets follow the solid limb; no bark scales or longitudinal rope grooves.
const flat=g.toNonIndexed(),sm=flat.attributes.normal.clone();flat.computeVertexNormals();for(let i=0;i<sm.count;i++){const nn=new T.Vector3().fromBufferAttribute(flat.attributes.normal,i).lerp(new T.Vector3().fromBufferAttribute(sm,i),.30).normalize();flat.attributes.normal.setXYZ(i,...nn);}append(b,flat,col('#aa9376'));g.dispose();flat.dispose();}
// Solid tapered pine needles, gathered into a small directional spray. Their
// elliptical cross-section is deliberately broad enough to read at miniature
// scale, while their pointed ends distinguish pine shoots from broad leaves.
function needle(){
 const S=8,R=6,p=[0,0,0],idx=[];
 for(let r=1;r<R;r++){
  const t=r/R,w=Math.pow(Math.sin(Math.PI*t),.78);
  for(let k=0;k<S;k++){const a=k/S*Math.PI*2;p.push(Math.cos(a)*w,.60*Math.sin(a)*w+.20*Math.sin(Math.PI*t),t);}
 }
 const end=p.length/3;p.push(0,.06,1);
 for(let k=0;k<S;k++){
  const next=(k+1)%S;idx.push(0,1+next,1+k);
  for(let r=0;r<R-2;r++){const a=1+r*S+k,b=1+r*S+next;idx.push(a,b,a+S,b,b+S,a+S);}
  idx.push(end,1+(R-2)*S+k,1+(R-2)*S+next);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
// Each tuple is [x offset, y offset, z offset, width radius, depth radius,
// height radius, fan heading]. Different tiers have individually authored maps.
const crowns=[
 {c:[-2.23,6.43,1.04],origin:[-2.05,6.25,1.02],seed:101,clumps:[
  [-.90,-.02,.03,.39,.30,.25,-1.1],[-.52,.20,-.27,.43,.32,.30,-.8],
  [-.05,.32,-.09,.47,.37,.34,.1],[.39,.17,-.22,.37,.29,.27,.8],
  [.67,-.03,.16,.38,.30,.26,1.2],[-.39,.02,.38,.42,.31,.29,-.4],
  [.16,.08,.37,.39,.31,.28,.5]]},
 // Lower this complete bough while its original trunk attachment stays fixed.
 {c:[-3.12,5.00,1.13],origin:[-2.23,5.16,1.07],seed:202,clumps:[
  [-1.00,-.07,.01,.38,.28,.24,-1.4],[-.65,.16,-.22,.43,.31,.29,-1],
  [-.19,.28,-.06,.48,.35,.33,-.5],[.36,.17,-.26,.42,.30,.28,.7],
  [.73,-.01,.08,.35,.27,.25,1.2],[-.55,.00,.38,.40,.28,.27,-.7],
  [.03,.07,.35,.41,.30,.29,.1]]},
 {c:[-.92,5.27,1.04],origin:[-1.83,5.25,1.06],seed:303,clumps:[
  [-.46,.10,-.12,.35,.28,.27,-.7],[-.02,.25,-.13,.42,.31,.30,.2],
  [.50,.02,.01,.34,.27,.25,1.1],[-.27,-.05,.31,.35,.28,.26,-.5],
  [.20,.03,.34,.37,.28,.27,.6]]},
 {c:[-1.55,6.16,1.17],origin:[-1.96,6.06,1.02],seed:404,clumps:[
  [-.17,.05,.12,.33,.27,.25,-.3],[.19,.20,-.08,.34,.26,.26,.7],
  [.45,-.03,.22,.29,.24,.22,1.1]]}
];
export function createDetailedPine(parent){
 const tree=new T.Group();tree.name='huangshan-solitary-pine';parent.add(tree);
 const trunk=batch(wood,'single-solid-pine-trunk'),limbs=batch(wood,'pine-connected-branches'),leaves=batch(green,'pine-sculpted-needle-sprays');
 branch(trunk,[[-1.05,3.77,1.10],[-1.30,4.06,1.10],[-1.70,4.51,1.08],[-2.03,4.97,1.06],[-2.30,5.22,1.07]],[.22,.235,.205,.15,.105]);
 branch(trunk,[[-1.79,4.63,1.08],[-1.89,5.12,1.07],[-1.78,5.65,1.05],[-1.96,6.07,1.02],[-2.20,6.36,1.02]],[.162,.145,.104,.074,.026]);
 const roots=[ [[-1.17,3.94,1.16],[-.99,3.77,1.34],[-.72,3.71,1.56],[-.52,3.68,1.66]], [[-1.24,3.91,1.12],[-1.48,3.76,1.38],[-1.67,3.70,1.53]], [[-1.17,3.90,1.07],[-1.07,3.76,.88],[-.92,3.68,.74]] ];roots.forEach((a,i)=>branch(trunk,a,a.map((_,k)=>.12*Math.pow(1-k/(a.length-.7),1.4)+.003),i));
 const tip=needle();let sprays=0,tufts=0;const volumes=[];
 for(const {c,origin,seed,clumps} of crowns){
  // The left bough slopes gently down; its branch, twigs and foliage move together.
  const end=[c[0],c[1]+.06,c[2]],mid=V(origin).lerp(V(end),.54);mid.y-=.035;
  branch(limbs,[origin,mid.toArray(),end],[seed===202?.115:.085,.055,.012],seed);
  clumps.forEach(([dx,dy,dz,sx,sz,sy,heading],i)=>{
   const center=V([c[0]+dx,c[1]+dy,c[2]+dz]),key=seed+i*13;
   const rotation=new T.Quaternion().setFromEuler(new T.Euler(.04*Math.sin(key),heading,.09*Math.sin(i*2)));tufts++;
   volumes.push({center:center.toArray(),radii:[sx,sy,sz],crown:seed});
   // A tapered split from the bough rises into each individual mass.
   const attach=V(origin).lerp(V(end),.28+.45*(i/(clumps.length-1))),joint=attach.clone().lerp(center,.58);
   joint.y=Math.min(center.y-sy*.62,joint.y-.035);
   branch(limbs,[attach.toArray(),joint.toArray(),[center.x,center.y-sy*.30,center.z]],[.047+.013*(sx/.48),.028,.010],key);
   // Overlapping bundles of tapered needles follow the volume in three dimensions.
   // Sampling includes the lower shoulders, so the front never exposes a smooth
   // ball or a horizontal cutoff. Each crown remains its own designed grouping.
   for(let k=0;k<19;k++){
    const a=k*2.399963+heading+.14*Math.sin(key),e=-.45+1.43*((k+.5)/19),r=Math.sqrt(1-e*e);
    const local=V([Math.cos(a)*sx*r*.60,sy*e*.72,Math.sin(a)*sz*r*.60]);
    local.applyQuaternion(rotation);const q=center.clone().add(local);
    const stalk=V([center.x,center.y-sy*.30,center.z]),fork=stalk.clone().lerp(q,.52);
    branch(limbs,[stalk.toArray(),fork.toArray(),q.toArray()],[.014,.009,.003],key+k);
    const yaw=a+Math.PI/2,el=e*.92+.06*Math.sin(k+key);
    const tint=T.MathUtils.clamp(.16+.40*e+dy*.8+.06*Math.sin(key),.08,.78),shade=col('#326653').lerp(col('#91aa76'),tint);
    for(let n=-2;n<=2;n++){
     const az=yaw+n*.19,tilt=el+.09*Math.cos(n*1.7+k),direction=V([Math.sin(az)*Math.cos(tilt),Math.sin(tilt),Math.cos(az)*Math.cos(tilt)]);
     const rot=new T.Quaternion().setFromUnitVectors(V([0,0,1]),direction),len=(.34+.08*rnd(key+k*7))*(1-.06*Math.abs(n));
     append(leaves,tip,shade,new T.Matrix4().compose(q,rot,V([.044,.080,len])));sprays++;
    }
   }

  });
 }
 finish(trunk,tree);finish(limbs,tree);finish(leaves,tree);tip.dispose();
 tree.userData.pine={sprays,tufts,crowns:4,secondaryTrees:0,volumes,
  reference:'pine-canopy-trial-20261029.png',style:'staggered volumetric pine shoots, sparse five-needle bundles'};
 return tree;
}
