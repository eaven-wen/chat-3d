import * as T from 'three';

// Work in a face-local frame for files far from the origin. Earcut handles a
// concave boundary; reject a crossed or non-planar face before triangulating.
export function triangulateFace(indices, vertices, fail){
  const p=indices.map(i=>new T.Vector3().fromArray(vertices,i*3));
  const origin=p[0].clone(), normal=new T.Vector3(), cross=new T.Vector3();
  for(const v of p)v.sub(origin);
  const scale=Math.max(...p.map(v=>v.length()));
  if(!scale)fail('面顶点重合。');
  for(const v of p)v.multiplyScalar(1/scale);
  for(let i=0;i<p.length;i++)normal.add(cross.crossVectors(p[i],p[(i+1)%p.length]));
  if(normal.length()<1e-12)fail('面的边界交叉或面积为零。');
  normal.normalize();
  if(p.some(v=>Math.abs(normal.dot(v))>1e-6))fail('多边形不在同一平面，请先将该面三角化。');
  const axis=['x','y','z'].sort((a,b)=>Math.abs(normal[b])-Math.abs(normal[a]))[0];
  const [u,v]=['x','y','z'].filter(k=>k!==axis);
  const ring=p.map(pt=>new T.Vector2(pt[u],pt[v]));
  const turn=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const on=(a,b,c)=>Math.abs(turn(a,b,c))<=1e-12 && c.x>=Math.min(a.x,b.x)-1e-12 && c.x<=Math.max(a.x,b.x)+1e-12 && c.y>=Math.min(a.y,b.y)-1e-12 && c.y<=Math.max(a.y,b.y)+1e-12;
  const n=ring.length;
  for(let i=0;i<n;i++)for(let j=i+2;j<n;j++){
    if(i===0&&j===n-1)continue;
    const a=ring[i],b=ring[(i+1)%n],c=ring[j],d=ring[(j+1)%n];
    if(on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b)||
       (turn(a,b,c)*turn(a,b,d)<0 && turn(c,d,a)*turn(c,d,b)<0))fail('多边形边界自交或重合，请先清理网格。');
  }
  const sign=Math.sign(T.ShapeUtils.area(ring)), triangles=T.ShapeUtils.triangulateShape(ring,[]);
  if(triangles.length!==n-2)fail('多边形不能完整三角化。');
  return triangles.map(([a,b,c])=>Math.sign(turn(ring[a],ring[b],ring[c]))===sign?[a,b,c]:[a,c,b]);
}
