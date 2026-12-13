import * as T from './vendor/three.module.min.js';

// A deterministic, fused implicit surface. All views share the same geometry.
export function makeCloudGeometry(lobes, bounds, n=38) {
  const [lo,hi]=bounds, step=hi.map((v,i)=>(v-lo[i])/n);
  const blend=Math.max(...lobes.map(l=>Math.min(l[3],l[4],l[5])))*.22;
  function sdf(x,y,z){
    let d=1e3;
    for(const [cx,cy,cz,rx,ry,rz] of lobes){
      const q=Math.sqrt(((x-cx)/rx)**2+((y-cy)/ry)**2+((z-cz)/rz)**2);
      const b=(q-1)*Math.min(rx,ry,rz),k=blend;
      const h=Math.max(k-Math.abs(d-b),0)/k;
      d=Math.min(d,b)-h*h*k*.25;
    }
    return d+.0012*Math.sin(x*27+y*17)*Math.sin(z*23-y*12);
  }
  const points=[],values=[],positions=[],normals=[],indices=[],edgeMap=new Map();
  const at=(x,y,z)=>(x*(n+1)+y)*(n+1)+z;
  for(let x=0;x<=n;x++)for(let y=0;y<=n;y++)for(let z=0;z<=n;z++){
    const p=[lo[0]+x*step[0],lo[1]+y*step[1],lo[2]+z*step[2]];
    points.push(p); values.push(sdf(...p));
  }
  function edge(a,b){
    const key=a<b?a+':'+b:b+':'+a;if(edgeMap.has(key))return edgeMap.get(key);
    const t=values[a]/(values[a]-values[b]),p=points[a].map((v,i)=>v+(points[b][i]-v)*t);
    const e=.001,grad=[sdf(p[0]+e,p[1],p[2])-sdf(p[0]-e,p[1],p[2]),sdf(p[0],p[1]+e,p[2])-sdf(p[0],p[1]-e,p[2]),sdf(p[0],p[1],p[2]+e)-sdf(p[0],p[1],p[2]-e)];
    const len=Math.hypot(...grad),idx=positions.length/3;
    positions.push(...p);normals.push(...grad.map(v=>v/len));edgeMap.set(key,idx);return idx;
  }
  function triangle(a,b,c){
    const v=i=>new T.Vector3(...positions.slice(i*3,i*3+3));
    const cross=v(b).sub(v(a)).cross(v(c).sub(v(a)));
    const normal=new T.Vector3(...normals.slice(a*3,a*3+3));
    indices.push(...(cross.dot(normal)>0?[a,b,c]:[a,c,b]));
  }
  const tets=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
  for(let x=0;x<n;x++)for(let y=0;y<n;y++)for(let z=0;z<n;z++){
    const cube=[at(x,y,z),at(x+1,y,z),at(x+1,y+1,z),at(x,y+1,z),at(x,y,z+1),at(x+1,y,z+1),at(x+1,y+1,z+1),at(x,y+1,z+1)];
    for(const tet of tets){const ids=tet.map(i=>cube[i]),inside=ids.filter(i=>values[i]<0),outside=ids.filter(i=>values[i]>=0);
      if(inside.length===1){const a=inside[0];triangle(...outside.map(b=>edge(a,b)));}
      if(inside.length===3){const a=outside[0];triangle(...inside.map(b=>edge(a,b)));}
      if(inside.length===2){const [a,b]=inside,[c,d]=outside,p=edge(a,c),q=edge(a,d),r=edge(b,c),s=edge(b,d);triangle(p,q,r);triangle(q,s,r);}
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(indices);g.computeBoundingSphere();return g;
}

export function lathe(profile,segments=16){return new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),segments);}

export function mineralFaces(geometry,palette,seed=1){
  const g=geometry.index?geometry.toNonIndexed():geometry.clone(),pos=g.attributes.position,colors=[];
  const color=new T.Color();
  for(let i=0;i<pos.count;i+=3){
    const x=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3,y=(pos.getY(i)+pos.getY(i+1)+pos.getY(i+2))/3,z=(pos.getZ(i)+pos.getZ(i+1)+pos.getZ(i+2))/3;
    const v=Math.sin(x*19.1+y*29.7+z*37.9+seed)*43758.5453,f=v-Math.floor(v);
    color.set(palette[Math.min(palette.length-1,Math.floor(f*palette.length))]);
    for(let j=0;j<3;j++)colors.push(color.r,color.g,color.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));return g;
}

export function ribbon(points,width,material){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),v=[],idx=[];
  for(let i=0;i<=32;i++){
    const p=curve.getPoint(i/32),t=curve.getTangent(i/32),side=new T.Vector3().crossVectors(t,new T.Vector3(0,0,1)).normalize().multiplyScalar(width*.5);
    v.push(...p.clone().add(side).toArray(),...p.clone().sub(side).toArray());
    if(i<32){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();return new T.Mesh(g,material);
}
