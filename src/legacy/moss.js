import * as T from './vendor/three.module.min.js';

// Option B: compact rounded cushions with 3–4 softly fused broad bulges.
// Tuple: local x/z offset, WORLD radius/height, orientation, sculpt profile.
// World dimensions compensate for the island's non-uniform display scale.
export const mossPlan = [
 {id:'root-shelter',rock:'pine-main-ledge',at:[-1.49,.78],purpose:'根后避风处，大小三团错落',tone:0,
  tufts:[[0,0,.25,.34,-.4,0],[-.25,.06,.14,.19,.7,2],[.20,.10,.12,.155,-.8,1]]},
 {id:'root-forward',rock:'pine-main-ledge',at:[-.82,1.18],purpose:'前根旁一大一小，圆团贴地',tone:1,
  tufts:[[0,0,.23,.30,-.45,1],[.17,.15,.115,.16,-.3,3]]},
 {id:'root-left-pocket',rock:'pine-main-ledge',at:[-1.80,1.30],purpose:'窄角只放一小圆团，石台中央留空',tone:2,
  tufts:[[0,0,.16,.215,1.0,2]]},
 {id:'upper-root-shelf',rock:'pine-back-shoulder',at:[-2.06,.16],purpose:'高处内角一大一小，朝根靠拢',tone:1,
  tufts:[[0,0,.21,.285,-.2,3],[.22,.04,.105,.15,.9,0]]},
 {id:'windward-summit',rock:'summit-west',at:[-.53,-.91],purpose:'单团小圆苔，另一主峰留白',tone:2,
  tufts:[[0,0,.15,.20,.24,2]]},
 {id:'upper-terrace-back',rock:'character-platform',at:[1.27,-.39],purpose:'后缘两小团，不遮人物和玻璃罐',tone:0,
  tufts:[[0,0,.155,.21,-.7,3],[.19,-.055,.09,.12,.4,1]]},
 {id:'front-buttress-edge',rock:'front-right-main',at:[1.57,1.45],purpose:'前岩台一小团，周围保留大块裸石',tone:1,
  tufts:[[0,0,.18,.245,-.45,0]]},
 {id:'lower-left-shelf',rock:'left-outcrop',at:[-2.52,1.06],purpose:'下部窄岩台一大一小，错位搭配',tone:0,
  tufts:[[0,0,.17,.23,.7,2],[.18,-.08,.10,.14,-.6,3]]},
 {id:'rear-seam',rock:'back-east-buttress',at:[.57,-1.81],purpose:'背面两小圆团沿缝错位，保留断续留白',tone:2,
  tufts:[[0,0,.14,.195,.1,1],[.16,.18,.095,.13,-.5,0]]}
];

const material=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1,metalness:0});
const palette=[['#586d44','#91a05e','#b8c47e'],['#60744c','#98a766','#bec984'],['#5b7150','#91a369','#b6c38a']];
const profiles=[
 [[-.19,.37,-.10,.64],[-.49,.06,.39,.48],[.43,.20,.27,.55],[.10,.04,-.39,.54]],
 [[-.20,.37,-.08,.63],[-.48,.05,.40,.49],[.46,.22,.24,.54],[.12,.04,-.38,.53]],
 [[-.17,.33,-.12,.65],[-.43,.05,.37,.49],[.40,.16,.28,.54]],
 [[.12,.36,-.20,.63],[-.47,.13,.26,.53],[.43,.06,.39,.49],[-.09,.03,-.40,.53]]
];
const smoothMin=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25;};
function supportSurface(rock){
 const roof=[],rp=rock.geometry.attributes.position,ri=rock.geometry.index;
 for(let i=0;i<(ri?ri.count:rp.count);i+=3){
  const ids=[0,1,2].map(k=>ri?ri.getX(i+k):i+k),q=ids.map(k=>new T.Vector3().fromBufferAttribute(rp,k).applyMatrix4(rock.matrixWorld));
  const [a,b,c]=q,den=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
  if(Math.abs(den)<1e-10)continue;
  roof.push({a,b,c,den,x0:Math.min(a.x,b.x,c.x),x1:Math.max(a.x,b.x,c.x),z0:Math.min(a.z,b.z,c.z),z1:Math.max(a.z,b.z,c.z)});
 }
 return (x,z)=>{
  let best=-Infinity;
  for(const t of roof){
   if(x<t.x0-1e-7||x>t.x1+1e-7||z<t.z0-1e-7||z>t.z1+1e-7)continue;
   const {a,b,c,den}=t,u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/den;
   const v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/den,w=1-u-v;
   if(u>=-1e-7&&v>=-1e-7&&w>=-1e-7)best=Math.max(best,u*a.y+v*b.y+w*c.y);
  }
  return best===-Infinity?undefined:best;
 };
}

function makeTuft(rock,floor,center,spec,tone,identity){
 const [ox,oz,radius,height,angle,profile]=spec,cx=center[0]+ox,cz=center[1]+oz;
 const ground=floor(cx,cz);if(ground===undefined)throw new Error(identity+': unsupported center');
 // Slight continuous variations per authored placement; no repeated arrangement
 // or identical tuft. The shape itself is ONE sealed surface, without leaf plates.
 const relief=radius<.18?.65:1;
 const lobes=profiles[profile].map((q,i)=>q.map((v,k)=>k===3?v*(1+.025*Math.sin(angle*3+i)):v*relief));
 function sdf(x,y,z){let d=9;for(const [a,b,c,r] of lobes)d=smoothMin(d,Math.hypot(x-a,y-b,z-c)-r,.16);return d;}
 function shell(phi,a){
  const d=[Math.sin(phi)*Math.cos(a),Math.cos(phi),Math.sin(phi)*Math.sin(a)];let lo=0,hi=2;
  for(let n=0;n<22;n++){const r=(lo+hi)/2;if(sdf(d[0]*r,d[1]*r,d[2]*r)<0)lo=r;else hi=r;}
  return d.map(v=>v*(lo+hi)/2);
 }
 const S=64,R=26,points=[shell(0,0)];
 for(let j=1;j<=R;j++)for(let k=0;k<S;k++)points.push(shell(j/R*Math.PI/2,k/S*Math.PI*2));
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const p of points)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}
 const mx=(max[0]+min[0])/2,mz=(max[2]+min[2])/2;
 const ca=Math.cos(angle),sa=Math.sin(angle);
 function xz(q,fit){const x=(q[0]-mx)/(max[0]-min[0])*radius*2*fit,z=(q[2]-mz)/(max[2]-min[2])*radius*2*fit;return [cx+(x*ca-z*sa)/1.43,cz+(x*sa+z*ca)/1.26];}
 let fit=1;
 const rim=1+(R-1)*S;
 for(let t=0;t<8;t++){
  let ok=true;for(let k=rim;k<points.length;k++){const [x,z]=xz(points[k],fit),y=floor(x,z);if(y===undefined||Math.abs(y-ground)>.07){ok=false;break;}}
  if(ok)break;fit*=.94;
 }
 if(fit<.8)throw new Error(identity+': move this tuft to fit its ledge');
 const p=[],colors=[],idx=[],baseSamples=[],C=palette[tone];
 for(let i=0;i<points.length;i++){
  const q=points[i],[x,z]=xz(q,fit),f=floor(x,z);if(f===undefined)throw new Error(identity+': unsupported contour');
  const y=q[1]/max[1],surface=f+height*y-.003;
  p.push(x,surface,z);if(i>=rim)baseSamples.push([x,surface,z,f]);
  // Broad plant pigment gradient; very low-frequency tonal variation only.
  const shade=T.MathUtils.clamp(.25+.72*y+.055*Math.sin(q[0]*2.5+q[2]*1.7+angle),0,1);
  const c=new T.Color(C[0]).lerp(new T.Color(C[1]),Math.min(1,shade*1.6));
  c.lerp(new T.Color(C[2]),Math.max(0,shade-.45)*1.5);colors.push(...c.toArray());
 }
 for(let k=0;k<S;k++)idx.push(0,1+(k+1)%S,1+k);
 for(let j=0;j<R-1;j++)for(let k=0;k<S;k++){const a=1+j*S+k,b=1+j*S+(k+1)%S,c=a+S,d=b+S;idx.push(a,b,c,b,d,c);}
 const bottom=p.length/3;p.push(cx,ground-.018,cz);colors.push(...new T.Color(C[0]).toArray());
 for(let k=0;k<S;k++)idx.push(bottom,rim+k,rim+(k+1)%S);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
 const m=new T.Mesh(g,material);m.name=identity;m.castShadow=true;m.receiveShadow=true;
 m.userData.moss={rock:rock.name,spec,center:[cx,ground,cz],fit,baseSamples,style:'B-soft-rounded-cushion'};return m;
}
export function createMoss(rocks){
 rocks.updateMatrixWorld(true);const group=new T.Group();group.name='site-composed-moss';const surfaces=new Map();
 for(const plan of mossPlan){
  const rock=rocks.getObjectByName(plan.rock);if(!rock)throw new Error('Missing moss support: '+plan.rock);
  if(!surfaces.has(rock))surfaces.set(rock,supportSurface(rock));
  const patch=new T.Group();patch.name=plan.id;patch.userData.mossPlacement=plan;
  plan.tufts.forEach((s,i)=>patch.add(makeTuft(rock,surfaces.get(rock),plan.at,s,plan.tone,`${plan.id}-${i+1}`)));group.add(patch);
 }
 group.userData.moss={patches:mossPlan.length,tufts:mossPlan.reduce((s,p)=>s+p.tufts.length,0),reference:'moss-20261029/rounded-option-b-approved.png',style:'B-soft-rounded-cushion'};return group;
}
