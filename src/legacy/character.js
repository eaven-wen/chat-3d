import * as T from './vendor/three.module.min.js';

const V=p=>new T.Vector3(...p);
// Deliberate broad cloth facets: silhouette folds are geometry, not painted stripes.
function foldedCloth(rows,segments=16,{pleat=.035,softness=0}={}){
  const source=ringSurface(rows,segments,{pleat}),p=source.attributes.position;
  // Offset intermediate ring heights so the folds form irregular triangular planes,
  // instead of horizontal accordion bands. Keep both hems exactly level.
  for(let j=1;j<rows.length-1;j++)for(let i=0;i<=segments;i++){
    const k=j*(segments+1)+i,a=(i%segments)/segments*Math.PI*2;
    const wobble=.021*Math.sin(a*3+j*1.9)+.012*Math.cos(a*5-j*.8);
    p.setY(k,p.getY(k)+wobble);
    const f=1+.025*Math.sin(a*4+j*1.5);p.setX(k,rows[j].x+(p.getX(k)-rows[j].x)*f);
  }
  const g=softenFacets(source,.24);
  if(softness){const n=g.attributes.normal;for(let i=0;i<n.count;i++){const y=n.getY(i);n.setY(i,y*(1-softness));}g.normalizeNormals();}
  return g;
}
function ringSurface(rows,segments=24,{close=true,pleat=0,phase=0}={}){
  const pos=[],uv=[],ind=[];
  rows.forEach((r,j)=>{for(let i=0;i<=segments;i++){
    const a=i/segments*Math.PI*2+phase,fold=1+pleat*(Math.cos(a*6+.4)+.3*Math.cos(a*10-j*.1));
    pos.push(r.x+Math.cos(a)*r.rx*fold,r.y,r.z+Math.sin(a)*r.rz*fold);uv.push(i/segments,j/(rows.length-1));
    if(j<rows.length-1&&i<segments){let q=j*(segments+1)+i;ind.push(q,q+segments+1,q+1,q+1,q+segments+1,q+segments+2);}
  }});
  if(close){for(const j of [0,rows.length-1]){const center=pos.length/3;pos.push(rows[j].x,rows[j].y,rows[j].z);uv.push(.5,j?1:0);for(let i=0;i<segments;i++){const a=j*(segments+1)+i;ind.push(...(j?[center,a+1,a]:[center,a,a+1]));}}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ind);g.computeVertexNormals();return g;
}
function clothPanels(geometry){
  const g=geometry.index?geometry.toNonIndexed():geometry,p=g.attributes.position,n=g.attributes.normal;
  for(let i=0;i+5<p.count;i+=6){
    const a=new T.Vector3().fromBufferAttribute(p,i),b=new T.Vector3().fromBufferAttribute(p,i+1),c=new T.Vector3().fromBufferAttribute(p,i+2),d=new T.Vector3().fromBufferAttribute(p,i+3),e=new T.Vector3().fromBufferAttribute(p,i+4),f=new T.Vector3().fromBufferAttribute(p,i+5);
    const normal=b.sub(a).cross(c.sub(a)).add(e.sub(d).cross(f.sub(d))).normalize();
    for(let j=0;j<6;j++)n.setXYZ(i+j,normal.x,normal.y,normal.z);
  }
  return g;
}
// A sewn wrap collar. Both panels run all the way from the neck to the actual
// shirt surface; their diagonal overlap is a seam, not a floating ribbon.
function softCollar(sign,shirt,underlapel=null){
  const pos=[],idx=[],N=48,M=8,seam=[];
  // Each collar half is a long folded lapel. Its free edge travels from the
  // nape around its own side of the neck, then diagonally across the chest.
  // A radial annulus produces a bib and cannot reproduce a crossing lapel.
  const free=new T.CatmullRomCurve3([
    [sign*.04,1.775,-.105],[sign*.102,1.775,-.055],[sign*.12,1.765,.015],
    [sign*.110,1.735,.080],[sign*.040,1.680,.155],[-sign*.11,1.625,.18],[-sign*.255,1.570,.14]
  ].map(V));
  const sewn=new T.CatmullRomCurve3([
    [sign*.055,1.68,-.13],[sign*.175,1.68,-.075],[sign*.22,1.66,.04],
    [sign*.195,1.625,.13],[sign*.095,1.595,.18],[-sign*.08,1.575,.19],[-sign*.255,1.55,.14]
  ].map(V));
  for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
    const v=j/M,t=i/N,pathT=t*(sign<0?.73:1),inner=free.getPoint(pathT),nominal=sewn.getPoint(pathT),radial=new T.Vector3(nominal.x,0,nominal.z).normalize();let y=nominal.y,hit;
    for(let k=0;k<40&&!hit;k++,y-=.001){const origin=radial.clone().multiplyScalar(2);origin.y=y;hit=new T.Raycaster(origin,radial.clone().negate()).intersectObject(shirt).find(h=>h.point.dot(radial)>0);}
    if(!hit)throw new Error('Lapel must be sewn into the actual shirt.');
    const q=inner.lerp(hit.point,v),out=new T.Vector3(q.x,0,q.z).normalize(),fold=Math.sin(v*Math.PI);
    q.addScaledVector(out,.004*fold);q.y+=.003*fold;
    const origin=out.clone().multiplyScalar(2);origin.y=q.y;const support=new T.Raycaster(origin,out.clone().negate()).intersectObject(shirt).find(h=>h.point.dot(out)>0);
    if(support&&j<M){const clearance=.005*fold+.004*(1-v),gap=q.clone().sub(support.point).dot(out);if(gap<clearance)q.addScaledVector(out,clearance-gap);}
    // The outer left lapel is slightly raised at its diagonal fold, then
    // returns to zero at the outer seam. It closes on the wearer's right.
    if(sign>0&&t>.40&&j<M)q.z+=.006*Math.sin(Math.PI*v*.5+Math.PI*.5)*(T.MathUtils.smoothstep(t,.40,.65));
    if(underlapel&&j<M&&q.z>0){const h=new T.Raycaster(new T.Vector3(q.x,q.y,2),new T.Vector3(0,0,-1)).intersectObject(underlapel).find(h=>h.point.z>0);if(h&&q.z<h.point.z+.008)q.z=h.point.z+.008;}
    // The upper lapel tail merges back into the shirt before it reaches the
    // shoulder strap, instead of lifting the strap with a second fabric tip.
    if(sign>0&&t>.86&&j<M){const rayOut=new T.Vector3(q.x,0,q.z).normalize(),o=rayOut.clone().multiplyScalar(2);o.y=q.y;const h=new T.Raycaster(o,rayOut.clone().negate()).intersectObject(shirt).find(h=>h.point.dot(rayOut)>0);if(h)q.lerp(h.point,T.MathUtils.smoothstep(t,.86,1));}
    pos.push(...q);if(j===M)seam.push(pos.length/3-1);
    if(j<M&&i<N){const k=j*(N+1)+i;idx.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1);}
  }
  const frontCount=pos.length/3,face=new T.BufferGeometry();face.setAttribute('position',new T.Float32BufferAttribute(pos,3));face.setIndex(idx);face.computeVertexNormals();
  const normals=face.attributes.normal,frontIndices=idx.slice();
  for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){const k=j*(N+1)+i,thickness=j===M?.0015:.0055;pos.push(pos[k*3]-normals.getX(k)*thickness,pos[k*3+1]-normals.getY(k)*thickness,pos[k*3+2]-normals.getZ(k)*thickness);}
  for(let i=0;i<frontIndices.length;i+=3)idx.push(frontIndices[i]+frontCount,frontIndices[i+2]+frontCount,frontIndices[i+1]+frontCount);
  const edge=[];for(let j=0;j<=M;j++)edge.push(j*(N+1));for(let i=1;i<=N;i++)edge.push(M*(N+1)+i);for(let j=M-1;j>=0;j--)edge.push(j*(N+1)+N);for(let i=N-1;i>0;i--)edge.push(i);
  for(let i=0;i<edge.length;i++){const a=edge[i],b=edge[(i+1)%edge.length];idx.push(a,b,a+frontCount,b,b+frontCount,a+frontCount);}
  face.dispose();const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();
  g.userData={shirtSeam:seam,lapel:sign>0?'left-over-right':'under-right',closure:'right',underlapelEndT:sign<0?.73:1,mergedTail:sign>0,crossingEdge:[free.getPoint(2/6).toArray(),free.getPoint(1).toArray()]};return g;
}
// One continuous back collar, sewn across the whole nape instead of two
// half-panels that stop at the centre and leave a slit.
function backCollar(shirt){
  const N=40,M=6,pos=[],idx=[],seam=[];
  for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){
    const v=j/M,a=Math.PI-.23+(Math.PI+.46)*i/N,out=new T.Vector3(Math.cos(a),0,Math.sin(a)),origin=out.clone().multiplyScalar(2);origin.y=1.665+.012*Math.abs(Math.cos(a));
    const hit=new T.Raycaster(origin,out.clone().negate()).intersectObject(shirt).find(h=>h.point.dot(out)>0);
    if(!hit)throw new Error('Back collar must meet the shirt.');
    const inner=new T.Vector3(.113*Math.cos(a),1.773,.103*Math.sin(a)),q=inner.lerp(hit.point,v);q.addScaledVector(out,.005*Math.sin(v*Math.PI));q.y+=.003*Math.sin(v*Math.PI);if(j<M){const r=out.clone().multiplyScalar(2);r.y=q.y;const body=new T.Raycaster(r,out.clone().negate()).intersectObject(shirt).find(h=>h.point.dot(out)>0);if(body){const gap=q.clone().sub(body.point).dot(out),target=.003*Math.sin(v*Math.PI);if(gap<target)q.addScaledVector(out,target-gap);}}pos.push(...q);if(j===M)seam.push(pos.length/3-1);
    if(j<M&&i<N){const k=j*(N+1)+i;idx.push(k,k+1,k+N+1,k+1,k+N+2,k+N+1);}
  }
  const frontCount=pos.length/3,face=new T.BufferGeometry();face.setAttribute('position',new T.Float32BufferAttribute(pos,3));face.setIndex(idx);face.computeVertexNormals();const normals=face.attributes.normal,front=idx.slice();
  for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){const k=j*(N+1)+i,h=j===M?.0015:.005;pos.push(pos[k*3]-normals.getX(k)*h,pos[k*3+1]-normals.getY(k)*h,pos[k*3+2]-normals.getZ(k)*h);}
  for(let i=0;i<front.length;i+=3)idx.push(front[i]+frontCount,front[i+2]+frontCount,front[i+1]+frontCount);
  const edge=[];for(let j=0;j<=M;j++)edge.push(j*(N+1));for(let i=1;i<=N;i++)edge.push(M*(N+1)+i);for(let j=M-1;j>=0;j--)edge.push(j*(N+1)+N);for(let i=N-1;i>0;i--)edge.push(i);
  for(let i=0;i<edge.length;i++){const a=edge[i],b=edge[(i+1)%edge.length];idx.push(a,b,a+frontCount,b,b+frontCount,a+frontCount);}
  face.dispose();const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();g.userData.shirtSeam=seam;return g;
}
let bambooMaps;
function bambooSurface(){
  if(bambooMaps)return bambooMaps;
  const S=512,color=new Uint8Array(S*S*4),height=new Uint8Array(S*S*4);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const warp=x/S*96,weft=y/S*48,fx=warp%1,fy=weft%1,over=(Math.floor(warp)+Math.floor(weft))%2,edge=Math.min(over?fx:fy,1-(over?fx:fy)),basket=T.MathUtils.smoothstep(edge,.025,.19),grain=Math.sin(x*1.77+y*.13)*Math.sin(y*2.19+x*.07),tone=.93+.055*basket+.013*Math.sin(Math.floor(warp)*13.7+Math.floor(weft)*7.3)+.008*grain,k=(y*S+x)*4;
    color[k]=239*tone;color[k+1]=202*tone;color[k+2]=151*tone;color[k+3]=255;
    const h=115+35*basket+4*grain;for(let c=0;c<3;c++)height[k+c]=h;height[k+3]=255;
  }
  const map=new T.DataTexture(color,S,S,T.RGBAFormat);map.colorSpace=T.SRGBColorSpace;
  const bump=new T.DataTexture(height,S,S,T.RGBAFormat);
  for(const texture of [map,bump]){texture.wrapS=T.RepeatWrapping;texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;}
  bambooMaps={map,bump};return bambooMaps;
}
function roundedBag(keys){
  const nodes=[],pos=[],idx=[],N=108,golden=Math.PI*(3-Math.sqrt(5));
  // Unordered, jittered spherical nodes have no common latitude rings. Their
  // convex hull gives unequal triangles before the mesh is sculpted into cloth.
  for(let i=0;i<N;i++){const y=T.MathUtils.clamp(1-2*(i+.5)/N+.018*Math.sin(i*11.13),-.995,.995),a=i*golden+.32*Math.sin(i*5.73),r=Math.sqrt(1-y*y);nodes.push([r*Math.cos(a),y,r*Math.sin(a)]);}
  // Extra vertices follow the three gathers and the ridges between them. Sparse
  // random nodes alone smooth the pouch opening into an uncreased dome.
  for(const y of [.46,.69,.86,.96])for(const a of [3.75,4.00,4.39,4.81,5.13,5.45,5.74]){const h=y+.002*Math.sin(a*9+y*17),r=Math.sqrt(1-h*h);nodes.push([r*Math.cos(a),h,r*Math.sin(a)]);}
  nodes.push([0,-1,0],[0,1,0]);
  for(let i=0;i<nodes.length-2;i++)for(let j=i+1;j<nodes.length-1;j++)for(let k=j+1;k<nodes.length;k++){
    const a=nodes[i],b=nodes[j],c=nodes[k],ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    if(nx*nx+ny*ny+nz*nz<1e-12)continue;
    let sign=0,face=true;for(let l=0;l<nodes.length;l++){if(l===i||l===j||l===k)continue;const p=nodes[l],d=(p[0]-a[0])*nx+(p[1]-a[1])*ny+(p[2]-a[2])*nz;if(Math.abs(d)<1e-9)continue;const side=d>0?1:-1;if(sign&&side!==sign){face=false;break;}sign=side;}
    if(face)idx.push(...(nx*a[0]+ny*a[1]+nz*a[2]>0?[i,j,k]:[i,k,j]));
  }
  const profile=new T.CatmullRomCurve3(keys.map(r=>new T.Vector3(r.rx,r.y,r.rz))),centers=new T.CatmullRomCurve3(keys.map(r=>new T.Vector3(0,r.y,r.z))),low=keys[0].y,high=keys.at(-1).y;
  for(const [sx,sy,sz]of nodes){
    const y=low+(sy+1)*.5*(high-low);let lo=0,hi=1;for(let j=0;j<18;j++){const t=(lo+hi)/2;if(profile.getPoint(t).y<y)lo=t;else hi=t;}
    const t=(lo+hi)/2,r=profile.getPoint(t),center=centers.getPoint(t),a=Math.atan2(sz,sx),pole=Math.hypot(sx,sz)<1e-8,x=pole?0:Math.cos(a)*r.x;let z=center.z+(pole?0:Math.sin(a)*r.z);
    if(!pole&&sz<0){const h=T.MathUtils.smoothstep(y,1.35,1.565),spread=1.59-y;for(const [start,slope,deep]of[[-.10,-.48,.038],[.009,.10,.052],[.108,.42,.032]])z+=h*deep*Math.exp(-Math.pow((x-(start+slope*spread))/.035,2));}
    z+=.115*T.MathUtils.smoothstep(y,1.45,1.575);
    const crown=T.MathUtils.smoothstep(y,1.47,1.58),scallop=.007*Math.sin(a*7+.4)*crown;
    pos.push(x,sy===1?1.572:y+scallop,z);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);return g;
}
function softenFacets(geometry,amount=.45){
  geometry.computeVertexNormals();const g=geometry.index?geometry.toNonIndexed():geometry,p=g.attributes.position,n=g.attributes.normal;
  for(let i=0;i<p.count;i+=3){const a=new T.Vector3().fromBufferAttribute(p,i),b=new T.Vector3().fromBufferAttribute(p,i+1),c=new T.Vector3().fromBufferAttribute(p,i+2),face=b.sub(a).cross(c.sub(a)).normalize();
    for(let j=0;j<3;j++){const normal=new T.Vector3().fromBufferAttribute(n,i+j).lerp(face,1-amount).normalize();n.setXYZ(i+j,...normal);}
  }return g;
}
function colorCloth(g,base,tint,strength=.08){
  const a=new T.Color(base),b=new T.Color(tint),p=g.attributes.position,c=[];
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),t=strength*(.5+.5*Math.sin(x*15+z*13+y*4));const v=a.clone().lerp(b,t);c.push(v.r,v.g,v.b);}
  g.setAttribute('color',new T.Float32BufferAttribute(c,3));return g;
}
function colorBag(g){
  const base=new T.Color('#cbd4bf'),cool=new T.Color('#a4bec6'),warm=new T.Color('#d9dcc5'),p=g.attributes.position,colors=[];
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),noise=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453,t=.25*T.MathUtils.smoothstep(1.53-y,.06,.40)+.065*Math.exp(-Math.pow((x+.13)/.20,2))+.018*(noise-Math.floor(noise)),c=base.clone().lerp(cool,t).lerp(warm,.12*T.MathUtils.smoothstep(y,1.40,1.58));colors.push(c.r,c.g,c.b);}
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));return g;
}
function sweptSleeve(points,radii,{straight=false}={}){
  const curve=straight?new T.LineCurve3(V(points[0]),V(points.at(-1))):new T.CatmullRomCurve3(points.map(V)),sizes=radii.map(r=>new T.Vector3(r[0],r[1],0)),rad=straight?new T.LineCurve3(sizes[0],sizes.at(-1)):new T.CatmullRomCurve3(sizes),pos=[],ind=[],N=straight?1:8,S=straight?12:16;
  for(let j=0;j<=N;j++){
    const t=j/N,p=curve.getPoint(t),tangent=curve.getTangent(t),u=new T.Vector3(0,0,1).cross(tangent).normalize(),v=tangent.clone().cross(u).normalize(),r=rad.getPoint(t);
    for(let i=0;i<=S;i++){const a=(i+(straight?.5:0))/S*Math.PI*2,fold=straight?1:1+.012*Math.cos(a*4),q=p.clone().addScaledVector(u,Math.cos(a)*r.x*fold).addScaledVector(v,Math.sin(a)*r.y*fold);pos.push(...q);if(j<N&&i<S){const k=j*(S+1)+i;ind.push(k,k+1,k+S+1,k+1,k+S+2,k+S+1);}}
  }
  // Close the sleeve root with an inset fabric gusset inside the torso. An
  // open tube rim leaves sky visible between the sleeve and shoulder yoke.
  const rootCenter=V(points[0]);rootCenter.x*=.5;rootCenter.y-=.045;
  const rootIndex=pos.length/3;pos.push(...rootCenter);
  for(let i=0;i<S;i++)ind.push(rootIndex,i+1,i);
  // The inner return and narrow hem are part of the fabric, rather than a hoop.
  const end=curve.getPoint(1),tangent=curve.getTangent(1),u=new T.Vector3(0,0,1).cross(tangent).normalize(),v=tangent.clone().cross(u).normalize(),r=rad.getPoint(1),offset=pos.length/3;
  for(let j=0;j<2;j++)for(let i=0;i<=S;i++){const a=(i+(straight?.5:0))/S*Math.PI*2,p=end.clone().addScaledVector(tangent,-j*.065).addScaledVector(u,Math.cos(a)*(r.x-.012)).addScaledVector(v,Math.sin(a)*(r.y-.012));pos.push(...p);if(i<S){const k=offset+j*(S+1)+i;if(j===0){const outer=N*(S+1)+i;ind.push(outer,k,outer+1,outer+1,k,k+1);}else {const prev=k-(S+1);ind.push(prev,k,prev+1,prev+1,k,k+1);}}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ind);g.computeVertexNormals();const result=clothPanels(g);result.userData.sewnRoot={center:rootCenter.toArray(),rim:Array.from(new Float32Array(pos.slice(0,(S+1)*3)))};return result;
}
function band(points,width=.09,thickness=.009,garments=[],underarm=[],supportSplit=[.42,.48],pack=null){
  const curve=new T.CatmullRomCurve3(points.map(V)),pos=[],idx=[],supportDirections=[],N=72,S=10;
  const [overEnd,underStart]=supportSplit;
  // Include the actual pouch in support rays: back cloth terminates on the
  // sack surface instead of snapping from a shoulder patch into empty space.
  const outer=pack?[...garments,pack]:garments,innerSupports=pack?[...underarm,pack]:underarm;
  for(let j=0;j<=N;j++){
    const p=curve.getPoint(j/N),t=curve.getTangent(j/N),out=new T.Vector3(p.x*.8,Math.max(0,p.y-1.45)*5,p.z*1.8).normalize(),u=t.clone().cross(out).normalize(),v=u.clone().cross(t).normalize(),shoulder=Math.exp(-Math.pow((j/N-.20)/.12,2)),puff=thickness;
    supportDirections.push(out.toArray());
    for(let i=0;i<=S;i++){const a=i/S*Math.PI*2,q=p.clone().addScaledVector(u,Math.cos(a)*width*(1-.33*T.MathUtils.smoothstep(j/N,.48,.83))*.5).addScaledVector(v,Math.sin(a)*puff);
      if(j/N>.045&&j/N<.90){
        const origin=q.clone().addScaledVector(out,2),ray=new T.Raycaster(origin,out.clone().negate()),accept=h=>h.point.clone().sub(p).dot(out)>-.40&&h.face.normal.dot(out)>.03,hit=ray.intersectObjects(j/N<underStart?outer:innerSupports,false).find(accept);
        if(hit){const attached=hit.point.clone();if(j/N>overEnd&&j/N<underStart){const inner=ray.intersectObjects(innerSupports,false).find(accept);if(inner)attached.lerp(inner.point,T.MathUtils.smoothstep(j/N,overEnd,underStart));}const fitted=attached.addScaledVector(out,.009+puff*(1+Math.sin(a)));if(j/N<.32&&q.clone().sub(fitted).dot(out)>0)q.lerp(fitted,T.MathUtils.smoothstep(j/N,.22,.32));else q.copy(fitted);}
      }
      pos.push(...q);if(j<N&&i<S){const k=j*(S+1)+i;idx.push(k,k+S+1,k+1,k+1,k+S+1,k+S+2);}}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.userData={rows:N,columns:S,supportDirections,supportSplit};
  // Re-form the rear shoulder as a cloth strip with coherent cross sections.
  // Independent support rays may pull its two edges to different collar facets,
  // making a scalloped edge. Keep each short section flat and move it as a unit.
  const pp=g.attributes.position,centers=[];
  for(let j=0;j<=24;j++){const c=new T.Vector3();for(let i=0;i<S;i++)c.add(new T.Vector3().fromBufferAttribute(pp,j*(S+1)+i));centers.push(c.multiplyScalar(1/S));}
  for(let pass=0;pass<2;pass++){const old=centers.map(c=>c.clone());for(let j=1;j<24;j++)centers[j].copy(old[j]).multiplyScalar(.5).addScaledVector(old[j-1],.25).addScaledVector(old[j+1],.25);}
  const stripTangents=centers.map((c,j)=>centers[Math.min(24,j+1)].clone().sub(centers[Math.max(0,j-1)]).normalize()),widthFrames=[];
  widthFrames[24]=stripTangents[24].clone().cross(new T.Vector3(...supportDirections[24])).normalize();
  // Parallel transport keeps the width direction from twitching with every
  // change in a support-ray normal around the shoulder.
  for(let j=23;j>=0;j--){const t=stripTangents[j],u=widthFrames[j+1].clone();u.addScaledVector(t,-u.dot(t));widthFrames[j]=u.normalize();}
  for(let j=1;j<=23;j++){
    const out=new T.Vector3(...supportDirections[j]),t=stripTangents[j],u=widthFrames[j],v=u.clone().cross(t).normalize(),blend=1-T.MathUtils.smoothstep(j/N,.25,.34),c=centers[j];
    for(let i=0;i<=S;i++){const a=i/S*Math.PI*2,k=j*(S+1)+i,q=c.clone().addScaledVector(u,Math.cos(a)*width*.5).addScaledVector(v,Math.sin(a)*thickness),old=new T.Vector3().fromBufferAttribute(pp,k);q.lerp(old,1-blend);pp.setXYZ(k,...q);}
    if(j/N>.045){let move=0;for(let i=0;i<=S;i++){const q=new T.Vector3().fromBufferAttribute(pp,j*(S+1)+i),hit=new T.Raycaster(q.clone().addScaledVector(out,2),out.clone().negate()).intersectObjects(j/N<overEnd?outer:innerSupports,false).find(h=>h.point.clone().sub(q).dot(out)>-.4&&h.face.normal.dot(out)>.03);if(hit)move=Math.max(move,.007-q.clone().sub(hit.point).dot(out));}
      if(move>0)for(let i=0;i<=S;i++){const k=j*(S+1)+i,q=new T.Vector3().fromBufferAttribute(pp,k).addScaledVector(out,move);pp.setXYZ(k,...q);}}
  }
  // Vertex attachment alone can still cut a sharp sleeve corner between
  // vertices. Relax those cloth triangles outwards while sharing their motion
  // with adjacent rows, so the pad stays continuous rather than growing spikes.
  const positions=g.attributes.position;
  for(let pass=0;pass<5;pass++){
    const moves=new Float32Array(positions.count);let count=0;
    for(let k=0;k<idx.length;k+=3){
      const ids=idx.slice(k,k+3),row=ids.reduce((s,i)=>s+Math.floor(i/(S+1)),0)/3,t=row/N;if(t<.14||t>.88||(t>overEnd&&t<underStart))continue;
      const q=new T.Vector3();for(const i of ids)q.add(new T.Vector3().fromBufferAttribute(positions,i));q.multiplyScalar(1/3);
      const j=Math.floor(row),out=new T.Vector3(...supportDirections[j]).lerp(new T.Vector3(...supportDirections[j+1]),row-j).normalize(),hit=new T.Raycaster(q.clone().addScaledVector(out,2),out.clone().negate()).intersectObjects(t<overEnd?outer:innerSupports,false).find(h=>h.point.clone().sub(q).dot(out)>-.4&&h.face.normal.dot(out)>.03);
      if(hit){const gap=q.clone().sub(hit.point).dot(out);if(gap<.004){for(const i of ids)moves[i]=Math.max(moves[i],.005-gap);count++;}}
    }
    if(!count)break;
    for(let j=1;j<=23;j++){let move=0;for(let i=0;i<=S;i++)move=Math.max(move,moves[j*(S+1)+i]);for(let i=0;i<=S;i++)moves[j*(S+1)+i]=move;}
    for(let j=0;j<=N;j++){const a=j*(S+1),b=a+S;moves[a]=moves[b]=Math.max(moves[a],moves[b]);}
    for(let j=0;j<=N;j++)for(let i=0;i<=S;i++){
      const k=j*(S+1)+i;let move=moves[k];for(const [dj,di]of[[-1,0],[1,0],[0,-1],[0,1]]){const a=j+dj,b=(i+di+S)%S;if(a>=0&&a<=N)move=Math.max(move,moves[a*(S+1)+b]*.45);}
      if(move){const q=new T.Vector3().fromBufferAttribute(positions,k).addScaledVector(new T.Vector3(...supportDirections[j]),move);positions.setXYZ(k,q.x,q.y,q.z);}
    }
  }
  g.computeVertexNormals();return g;
}
function shoeGeometry(){
  const centers=[[-.19,.075,.035,.035],[-.16,.085,.10,.07],[-.09,.12,.13,.095],[.015,.11,.145,.075],[.14,.075,.14,.042],[.23,.064,.105,.03],[.27,.061,.035,.012]];
  const path=new T.CatmullRomCurve3(centers.map(r=>new T.Vector3(r[0],r[1],r[2]))),heights=new T.CatmullRomCurve3(centers.map(r=>new T.Vector3(r[3],0,0))),p=[],idx=[],N=12,S=12;
  for(let j=0;j<=N;j++){const r=path.getPoint(j/N),hh=heights.getPoint(j/N).x;for(let i=0;i<=S;i++){const a=i/S*Math.PI*2;p.push(Math.cos(a)*r.z,Math.max(.04,r.y+Math.sin(a)*hh),r.x);if(j<N&&i<S){const k=j*(S+1)+i;idx.push(k,k+1,k+S+1,k+1,k+S+2,k+S+1);}}}
  for(const j of [0,N]){const r=path.getPoint(j/N),center=p.length/3;p.push(0,r.y,r.x);for(let i=0;i<S;i++){const k=j*(S+1)+i;idx.push(...(j===0?[center,k+1,k]:[center,k,k+1]));}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(idx);g.computeVertexNormals();return softenFacets(g,.20);
}
function soleGeometry(){
  const shape=new T.Shape();shape.moveTo(-.095,-.17);shape.bezierCurveTo(-.15,-.14,-.15,.16,-.105,.245);shape.quadraticCurveTo(0,.30,.105,.245);shape.bezierCurveTo(.15,.16,.15,-.14,.095,-.17);shape.quadraticCurveTo(0,-.21,-.095,-.17);
  const g=new T.ExtrudeGeometry(shape,{depth:.025,steps:1,bevelEnabled:true,bevelSegments:2,bevelSize:.008,bevelThickness:.008,curveSegments:10});g.rotateX(Math.PI/2);g.translate(0,.043,0);return g;
}

export function createCharacter({reaching=true}={}){
  const child=new T.Group();child.name='approved-character';
  const upperBody=new T.Group();upperBody.name='upper-body';upperBody.position.y=-.055;child.add(upperBody);
  const material=(color,other={})=>new T.MeshStandardMaterial({color,roughness:.92,...other});
  const shirtMat=material('#fff8f0',{side:T.DoubleSide}),skin=material('#ffe1ca',{userData:{skin:true}}),cloth=material('#ffffff',{vertexColors:true}),shoeMat=material('#685344'),soleMat=material('#51473d'),strapMat=material('#b4bea5');
  const add=(g,m,p=[0,0,0],s=[1,1,1],parent=upperBody)=>{const o=new T.Mesh(g,m);o.position.set(...p);o.scale.set(...s);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;};
  // Each trouser leg expands outwards from the hip and gathers just above the ankle.
  for(const sign of [-1,1]){
    const foot=new T.Group();foot.position.set(sign*.235,0,.035);foot.rotation.y=sign*.09;foot.scale.set(.86,.92,.80);child.add(foot);add(shoeGeometry(),shoeMat,[0,0,0],[1,1,1],foot);add(soleGeometry(),soleMat,[0,0,0],[1,1,1],foot);
    add(new T.SphereGeometry(1,20,16),skin,[sign*.238,.215,-.005],[.072,.09,.072],child);
    const keys=[{x:sign*.238,y:.255,z:.025,rx:.123,rz:.142},{x:sign*.24,y:.29,z:.023,rx:.165,rz:.21},{x:sign*.23,y:.39,z:.02,rx:.216,rz:.275},{x:sign*.215,y:.58,z:.012,rx:.207,rz:.26},{x:sign*.18,y:.75,z:0,rx:.177,rz:.205},{x:sign*.145,y:.88,z:0,rx:.135,rz:.14}];
    const leg=add(colorCloth(foldedCloth(keys,14,{pleat:.035}),'#bdc3b2','#a7bab5',.12),cloth,[0,0,0],[1,1,1],child);leg.name=sign<0?'left-flared-trouser':'right-flared-trouser';

  }
  // Straight-sided A-line body. The sleeves are separate garments, not a cape.
  const torsoKeys=[{x:0,y:.825,z:.03,rx:.425,rz:.285},{x:0,y:.86,z:.027,rx:.419,rz:.28},{x:0,y:1.16,z:.012,rx:.38,rz:.245},{x:0,y:1.40,z:0,rx:.345,rz:.215},{x:0,y:1.565,z:0,rx:.33,rz:.195},{x:0,y:1.615,z:0,rx:.31,rz:.180},{x:0,y:1.65,z:0,rx:.29,rz:.15},{x:0,y:1.675,z:0,rx:.23,rz:.13},{x:0,y:1.715,z:0,rx:.148,rz:.11}];
  const shirtSegments=16,shirtPhase=Math.PI/shirtSegments;
  const shirtShell=ringSurface(torsoKeys,shirtSegments,{phase:shirtPhase,close:false});
  // Carry the V opening through the entire shoulder yoke. Meridians must stay
  // ordered; lowering only the last ring folds the cloth back through itself.
  const shirtP=shirtShell.attributes.position;
  for(let row=0;row<torsoKeys.length;row++){
    const rise=Math.max(0,(torsoKeys[row].y-1.565)/(1.715-1.565));
    for(let i=0;i<=shirtSegments;i++){const a=i/shirtSegments*Math.PI*2+shirtPhase,drop=.055*Math.pow(Math.max(0,Math.sin(a)),1.4);shirtP.setY(row*(shirtSegments+1)+i,torsoKeys[row].y-rise*drop);}
  }
  shirtShell.computeVertexNormals();
  const shirtNormals=shirtShell.toNonIndexed().attributes.normal,shirtGeometry=clothPanels(shirtShell),sn=shirtGeometry.attributes.normal,sp=shirtGeometry.attributes.position;
  // Ease the chest into the yoke without a horizontal shelf in the shading.
  for(let i=0;i<sn.count;i++){const blend=.70*T.MathUtils.smoothstep(sp.getY(i),1.38,1.64),n=new T.Vector3().fromBufferAttribute(sn,i).lerp(new T.Vector3().fromBufferAttribute(shirtNormals,i),blend).normalize();sn.setXYZ(i,...n);}
  const top=add(shirtGeometry,shirtMat);top.name='tailored-hip-length-shirt';
  const fitMesh=new T.Mesh(top.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));fitMesh.updateMatrixWorld();
  // The blank face has diffuse shading only: cast/specular artifacts must never
  // resemble eyes, lips or a dent. It still casts its shadow onto the collar.
  const faceMaterial=new T.MeshLambertMaterial({color:'#ffe1ca',emissive:'#ffe1ca',emissiveIntensity:.12,userData:{skin:true,faceless:true}});
  const head=add(new T.SphereGeometry(1,64,48),faceMaterial,[0,2.11,.015],[.38,.38,.38]);head.name='rounded-child-head';head.receiveShadow=false;
  add(new T.CylinderGeometry(.092,.105,.18,24),skin,[0,1.69,0]);
  // Soft overlapping collar cloth, with a small amount of stacked volume.
  const collarMaterial=material('#f5e9de',{side:T.DoubleSide}),collarTopMaterial=material('#fff6eb',{side:T.DoubleSide});
  add(backCollar(fitMesh),collarMaterial).name='continuous-back-collar';
  const innerLapel=add(softCollar(-1,fitMesh),collarMaterial);innerLapel.name='wide-crossed-collar';
  const innerLapelSupport=new T.Mesh(innerLapel.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));innerLapelSupport.updateMatrixWorld();
  add(softCollar(1,fitMesh,innerLapelSupport),collarTopMaterial).name='wide-crossed-collar';
  const leftPts=[[-.24,1.60,-.008],[-.59,1.015,.04]],leftR=[[.085,.10],[.175,.165]];
  add(sweptSleeve(leftPts,leftR,{straight:true}),shirtMat).name='left-wide-sleeve';
  add(new T.SphereGeometry(1,24,16),skin,[-.635,.944,.065],[.064,.095,.065]).rotation.z=-.28;
  const rightPts=reaching?[[.24,1.60,-.008],[.38,1.65,.035],[.49,1.71,.13],[.69,1.795,.23]]:leftPts.map(([x,y,z])=>[-x,y,z]),rightR=reaching?[[.085,.10],[.114,.113],[.15,.13],[.177,.145]]:leftR;
  add(sweptSleeve(rightPts,rightR,{straight:!reaching}),shirtMat).name='raised-wide-sleeve';
  const axis=V(rightPts.at(-1)).sub(V(rightPts.at(-2))).normalize(),palm=V(rightPts.at(-1)).addScaledVector(axis,.087);
  const palmMesh=add(new T.SphereGeometry(1,24,16),skin,reaching?palm.toArray():[.635,.944,.065],reaching?[.104,.064,.070]:[.064,.10,.065]);palmMesh.rotation.z=reaching?.35:.28;
  const thumb=palm.clone().add(new T.Vector3(.025,.067,.022));if(reaching)add(new T.SphereGeometry(1,20,14),skin,thumb.toArray(),[.055,.044,.047]);
  const pinch=palm.clone().add(new T.Vector3(.079,.036,.018));
  // A gathered soft cloth pack. Its straps close underneath the armpits.
  const bagKeys=[{x:0,y:1.045,z:-.30,rx:0,rz:0},{x:0,y:1.075,z:-.33,rx:.18,rz:.065},{x:0,y:1.16,z:-.35,rx:.27,rz:.12},{x:0,y:1.27,z:-.35,rx:.298,rz:.14},{x:0,y:1.40,z:-.33,rx:.28,rz:.12},{x:0,y:1.50,z:-.34,rx:.215,rz:.085},{x:0,y:1.575,z:-.325,rx:.145,rz:.060},{x:0,y:1.595,z:-.32,rx:0,rz:0}];
  const bagG=roundedBag(bagKeys);
  // The front cloth surface follows the back of the shirt. Keep a tiny clearance.
  const bp=bagG.attributes.position;
  for(let i=0;i<bp.count;i++){
    const x=bp.getX(i),y=bp.getY(i),z=bp.getZ(i);
    if(z>-.31){const hits=new T.Raycaster(new T.Vector3(x,y,-2),new T.Vector3(0,0,1)).intersectObject(fitMesh);if(hits.length){const target=hits[0].point.z-.008;bp.setZ(i,Math.min(target,z+.055));}}
  }
  bagG.computeVertexNormals();
  const bag=add(colorBag(softenFacets(bagG,.48)),cloth);bag.name='pale-cloth-backpack';
  // Soft cloth loops broaden over the shoulder, framing the overlapping collar.
  // They taper down the chest, turn under each arm and join the shallow pack.
  const garmentNames=new Set(['tailored-hip-length-shirt','wide-crossed-collar','continuous-back-collar','left-wide-sleeve','raised-wide-sleeve']),garments=upperBody.children.filter(o=>garmentNames.has(o.name)).map(o=>{const m=new T.Mesh(o.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));m.updateMatrixWorld();return m;});
  const packSupport=new T.Mesh(bag.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));packSupport.updateMatrixWorld();
  for(const sign of [-1,1]){
    const mouthX=sign*.12,mouthY=1.550,mouthHits=new T.Raycaster(new T.Vector3(mouthX,mouthY,-2),new T.Vector3(0,0,1)).intersectObject(packSupport),mouthZ=mouthHits[0].point.z+.012;
    const pts=[[mouthX,mouthY,mouthZ],[sign*.255,1.625,-.14],[sign*.29,1.68,-.025],[sign*.27,1.64,.095],[sign*.26,1.48,.16],[sign*.30,1.36,.145],[sign*.34,1.27,.073],[sign*.345,1.225,-.024],[sign*.31,1.19,-.155],[sign*.265,1.17,-.26],[sign*.23,1.16,-.34]];
    const strap=add(band(pts,.085,.005,garments,garments.filter(m=>m.geometry===top.geometry||m.geometry.userData.shirtSeam),reaching&&sign>0?[.22,.28]:[.42,.48],packSupport),strapMat);strap.name='continuous-underarm-strap';
    strap.userData.centerline=pts;strap.userData.halfThickness=.005;strap.userData.packAnchors=[pts[0],pts.at(-1)];strap.userData.directMouthJoin=true;
  }
  const hat=new T.Group();hat.name='tilted-bamboo-hat';hat.position.set(-.025,2.17,-.01);hat.rotation.set(-.36,0,.055);upperBody.add(hat);
  const R=.82,H=.49,bamboo=bambooSurface(),hatMat=material('#ffffff',{side:T.DoubleSide,map:bamboo.map,bumpMap:bamboo.bump,bumpScale:.003,roughness:.98,envMapIntensity:.15}),underside=material('#e4cfae',{side:T.DoubleSide,map:bamboo.map,bumpMap:bamboo.bump,bumpScale:.002,roughness:1});
  const hatProfile=[[0,H],[.014,H-.001],[.033,H-.010],[.11,.432],[.26,.337],[.44,.225],[.63,.111],[R,0]];
  const cone=new T.LatheGeometry(hatProfile.map(p=>new T.Vector2(...p)).reverse(),96);for(let i=0;i<cone.attributes.position.count;i++){const p=cone.attributes.position;cone.attributes.uv.setY(i,1-Math.hypot(p.getX(i),p.getZ(i))/R);}add(cone,hatMat,[0,0,0],[1,1,1],hat).name='bamboo-hat-shell';
  const innerProfile=hatProfile.map(([r,y])=>new T.Vector2(r*.988,y-.012));add(new T.LatheGeometry(innerProfile,96),underside,[0,0,0],[1,1,1],hat);
  const weave=material('#e5be87',{roughness:1});
  for(let i=0;i<24;i++){const a=i/24*Math.PI*2,pts=hatProfile.slice(1).map(([r,y])=>new T.Vector3(Math.cos(a)*r,y+.003,Math.sin(a)*r));add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),24,.0018,4,false),weave,[0,0,0],[1,1,1],hat);}
  for(const r of [.24,.43,.62,.817]){const y=H*(1-r/R);const ring=add(new T.TorusGeometry(r,r>.8?.005:.0018,6,96),weave,[0,y+.002,0],[1,1,1],hat);ring.rotation.x=Math.PI/2;}
  child.userData={pinch:pinch.add(new T.Vector3(0,-.055,0)).toArray(),hatTiltRadians:.36,strapCount:2,trouserHemY:.255,headHeight:.76,headWidth:.76,shirtHemY:.77,reaching};
  return child;
}
