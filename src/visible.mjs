// The editor uses an orthographic camera. Compare the projected vertex with
// every triangle covering that screen location, including triangles outside the selection.
export function visibleProjector(positions, faces, project, box){
  const points=[], bins=new Map(), scale=32;
  for(let i=0;i<positions.length;i+=3){
    const p=project(positions,i);
    points.push(p);
    if(p.x<box.left||p.x>box.right||p.y<box.top||p.y>box.bottom)continue;
    const key=Math.floor(p.x/scale)+','+Math.floor(p.y/scale);
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(p);
  }
  for(let i=0;i<faces.length;i+=3){
    const a=points[faces[i]],b=points[faces[i+1]],c=points[faces[i+2]];
    const dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y,det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-12)continue;
    const x0=Math.floor(Math.max(box.left,Math.min(a.x,b.x,c.x))/scale);
    const x1=Math.floor(Math.min(box.right,Math.max(a.x,b.x,c.x))/scale);
    const y0=Math.floor(Math.max(box.top,Math.min(a.y,b.y,c.y))/scale);
    const y1=Math.floor(Math.min(box.bottom,Math.max(a.y,b.y,c.y))/scale);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      for(const p of bins.get(x+','+y)??[]){
        if(p.hidden)continue;
        const u=((p.x-a.x)*ey-(p.y-a.y)*ex)/det;
        const v=(dx*(p.y-a.y)-dy*(p.x-a.x))/det;
        if(u>=-1e-9&&v>=-1e-9&&u+v<=1+1e-9 &&
          p.z>a.z+u*(b.z-a.z)+v*(c.z-a.z)+1e-8)p.hidden=true;
      }
    }
  }
  return (_,i)=>points[i/3].hidden?{x:Infinity,y:Infinity}:points[i/3];
}
