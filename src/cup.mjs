// A hollow cup with concentric inner and outer rims. Axes match a Y-up OBJ.
export function exampleCup(){
  const vertices=[],faces=[],segments=48;
  const vertex=(x,y,z)=>{vertices.push([x,y,z]);return vertices.length;};
  const stitch=(a,b)=>{
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      faces.push([a[i],b[i],a[j]],[a[j],b[i],b[j]]);
    }
  };
  const ring=(r,y)=>Array.from({length:segments},(_,i)=>{
    const angle=2*Math.PI*i/segments;
    return vertex(r*Math.cos(angle),y,r*Math.sin(angle));
  });
  const profile=[[29,0],[30,2],[31,8],[34,24],[37,44],[38,58],[38.8,68],[39.5,75],[40,80],
    [37,80],[36.5,75],[35.8,68],[35,58],[34,44],[31,24],[28,8],[27,5]];
  const rings=profile.map(([r,y])=>ring(r,y));
  for(let i=1;i<rings.length;i++)stitch(rings[i-1],rings[i]);
  const bottom=vertex(0,0,0),floor=vertex(0,5,0);
  for(let i=0;i<segments;i++){
    const j=(i+1)%segments;
    faces.push([bottom,rings[0][i],rings[0][j]],[floor,rings.at(-1)[j],rings.at(-1)[i]]);
  }
  const bodyVertices=vertices.length;
  let last,first;
  for(let i=0;i<=28;i++){
    const a=Math.PI/2-i*Math.PI/28;
    const points=Array.from({length:12},(_,j)=>{
      const b=j*2*Math.PI/12;
      return vertex(33+(24+3*Math.cos(b))*Math.cos(a),36+(17+3*Math.cos(b))*Math.sin(a),3*Math.sin(b));
    });
    if(last)stitch(last,points);else first=points;
    last=points;
  }
  for(let i=1;i<first.length-1;i++)faces.push([first[0],first[i+1],first[i]],[last[0],last[i],last[i+1]]);
  const obj=[...vertices.map(v=>'v '+v.join(' ')),...faces.map(f=>'f '+f.join(' '))].join('\n')+'\n';
  return {obj,bodyVertices};
}
