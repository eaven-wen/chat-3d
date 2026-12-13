import * as T from './vendor/three.module.min.js';
const random=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
function circle(a,b,c){const d=2*(a[0]*(b[1]-c[1])+b[0]*(c[1]-a[1])+c[0]*(a[1]-b[1]));if(Math.abs(d)<1e-11)return null;const aa=a[0]**2+a[1]**2,bb=b[0]**2+b[1]**2,cc=c[0]**2+c[1]**2,x=(aa*(b[1]-c[1])+bb*(c[1]-a[1])+cc*(a[1]-b[1]))/d,y=(aa*(c[0]-b[0])+bb*(a[0]-c[0])+cc*(b[0]-a[0]))/d;return [x,y,(x-a[0])**2+(y-a[1])**2];}
function triangulate(pts){const n=pts.length,p=[...pts,[-8,-8],[8,-8],[0,10]];let ts=[[n,n+1,n+2]];for(let i=0;i<n;i++){const edges=new Map(),keep=[];for(const t of ts){const c=circle(...t.map(k=>p[k]));if(c&&(p[i][0]-c[0])**2+(p[i][1]-c[1])**2<c[2]+1e-10){for(let j=0;j<3;j++){const a=t[j],b=t[(j+1)%3],key=[a,b].sort((x,y)=>x-y).join(',');edges.has(key)?edges.delete(key):edges.set(key,[a,b]);}}else keep.push(t);}for(const e of edges.values())keep.push([...e,i]);ts=keep;}return ts.filter(t=>t.every(i=>i<n));}

// Irregular triangulation inside each broad authored face. Boundary samples are
// shared exactly with adjoining faces, without repeated latitude-like bands.
export function surfaceFacets(corners,seed,cap,emit,grainRelief=true){
 const tri=corners.length===3,uv=tri?[[0,0],[1,0],[0,1]]:[[0,0],[1,0],[1,1],[0,1]],samples=[];
 for(let e=0;e<corners.length;e++){const k=(e+1)%corners.length,N=Math.max(1,Math.ceil(corners[e].distanceTo(corners[k])/.29));for(let i=0;i<N;i++)samples.push([T.MathUtils.lerp(uv[e][0],uv[k][0],i/N),T.MathUtils.lerp(uv[e][1],uv[k][1],i/N),true]);}
 const spanU=corners[0].distanceTo(corners[1]),spanV=corners[0].distanceTo(corners.at(-1));
 const U=Math.max(1,Math.ceil(spanU/.30)),W=Math.max(1,Math.ceil(spanV/.30));
 for(let i=0;i<U;i++)for(let j=0;j<W;j++){const u=(i+.17+.66*random(seed+i*71+j*17))/U,v=(j+.17+.66*random(seed+i*27+j*131))/W;if((!tri||u+v<.95)&&random(seed+i*31+j*89)>.13)samples.push([u,v,false]);}
 const normal=corners[1].clone().sub(corners[0]).cross(corners.at(-1).clone().sub(corners[0])).normalize();
 const points=samples.map(([u,v,edge])=>{
  const q=tri?corners[0].clone().multiplyScalar(1-u-v).addScaledVector(corners[1],u).addScaledVector(corners[2],v):corners[0].clone().multiplyScalar((1-u)*(1-v)).addScaledVector(corners[1],u*(1-v)).addScaledVector(corners[2],u*v).addScaledVector(corners[3],(1-u)*v);
  if(!edge&&!cap&&grainRelief){const grain=Math.sin(q.x*5.1+q.y*2.4+q.z*4.3+seed)*.5+Math.sin(q.x*11.3-q.y*5.1+q.z*8.7)*.25;q.addScaledVector(normal,grain*.011);}
  return q;
 });
 // Very shallow creases have almost collinear samples. Preserve their shared
 // edge vertices with a fan instead of an ill-conditioned circumcircle test.
 const altitude=corners[1].clone().sub(corners[0]).cross(corners.at(-1).clone().sub(corners[0])).length()/Math.max(spanU,spanV,1e-8);
 if(altitude<.075){
  const boundary=points.filter((_,i)=>samples[i][2]),center=corners.reduce((a,b)=>a.add(b),new T.Vector3()).multiplyScalar(1/corners.length);
  for(let i=0;i<boundary.length;i++){
   let a=boundary[i],b=boundary[(i+1)%boundary.length];
   const n=a.clone().sub(center).cross(b.clone().sub(center));if(n.lengthSq()<1e-16)continue;
   if(n.dot(normal)<0)[a,b]=[b,a];emit(center,a,b,normal,cap);
  }
  return;
 }
 // Delaunay distances use world-space proportions. Normalized square distances
 // made tall faces degenerate into long thin horizontal triangles.
 const axisU=corners[1].clone().sub(corners[0]).normalize(),axisV=normal.clone().cross(axisU);
 const metric=points.map(q=>{const d=q.clone().sub(corners[0]);return [d.dot(axisU),d.dot(axisV)];});
 const extent=Math.max(spanU,spanV,1);
 for(const t of triangulate(metric.map(p=>p.map(v=>v/extent)))){let [a,b,c]=t.map(k=>points[k]);const nn=b.clone().sub(a).cross(c.clone().sub(a));if(nn.lengthSq()<1e-13)continue;if(nn.dot(normal)<0)[b,c]=[c,b];emit(a,b,c,normal,cap);}
}

// Secondary stone structure: two unequal ridge points divide a broad wall
// into six real planes. The shared outer boundary is unchanged. Pigment is
// still evaluated using the original broad-face normal, so the new relief
// changes illumination rather than repainting the approved mineral palette.
export function structuralFacets(corners,seed,emit,{base=false,inward=false}={}){
 const [a,b,c,d]=corners;
 const n=b.clone().sub(a).cross(d.clone().sub(a)).normalize();
 const height=(a.distanceTo(b)+d.distanceTo(c))*.5;
 const width=(a.distanceTo(d)+b.distanceTo(c))*.5;
 if(height<.65||width<.36){surfaceFacets(corners,seed,false,emit,false);return;}
 const at=(u,v)=>a.clone().multiplyScalar((1-u)*(1-v)).addScaledVector(b,u*(1-v)).addScaledVector(c,u*v).addScaledVector(d,(1-u)*v);
 const depth=Math.min(width*.075,height*.045,base?.035:.065);
 const sign=inward?-1:random(seed+17)>.36?1:-1;
 const low=at(.20+.13*random(seed+1),.34+.13*random(seed+3)).addScaledVector(n,sign*depth*(.70+.28*random(seed+5)));
 const high=at(.69+.13*random(seed+7),.51+.14*random(seed+9)).addScaledVector(n,sign*depth*(.65+.34*random(seed+11)));
 const facets=[[a,b,high],[b,c,high],[c,d,low],[d,a,low],[a,high,low],[c,low,high]];
 for(const f of facets)surfaceFacets(f,seed,false,(q,r,s)=>emit(q,r,s,n,false),false);
}
