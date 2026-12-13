// Y up, Z toward the viewer. Both pairs of legs coincide in a front view.
export function chairObj(){
  const lines=['# 教学用椅子，模型单位。正面朝 +Z。'];
  let vertices=0;
  function piece(name,cx,cz,rings){
    lines.push('g '+name);
    const start=vertices+1, sides=8;
    for(const [y,width,depth] of rings){
      const r=Math.min(width,depth)*.14, x=width/2,z=depth/2;
      for(const [dx,dz] of [[-x+r,-z],[x-r,-z],[x,-z+r],[x,z-r],[x-r,z],[-x+r,z],[-x,z-r],[-x,-z+r]]){
        lines.push('v '+[cx+dx,y,cz+dz].map(v=>Number(v.toFixed(6))).join(' '));vertices++;
      }
    }
    const face=(a,b,c)=>lines.push('f '+[a,b,c].join(' '));
    for(let j=0;j<rings.length-1;j++)for(let k=0;k<sides;k++){
      const a=start+j*sides+k,b=start+j*sides+(k+1)%sides;
      face(a,a+sides,b);face(b,a+sides,b+sides);
    }
    const end=start+(rings.length-1)*sides;
    for(let k=1;k<sides-1;k++){face(start,start+k,start+k+1);face(end,end+k+1,end+k);}
  }
  for(const [label,x,z] of [['左前腿',-16,16],['左后腿',-16,-16],['右前腿',16,16],['右后腿',16,-16]]){
    piece(label,x,z,[[0,3.6,3.6],[2,4,4],[22,4.5,4.5],[40,5,5]]);
  }
  piece('椅面',0,0,[[40,40,39],[40.8,42,41],[43,42,41],[43.8,40,39]]);
  for(const [name,x] of [['左靠背柱',-16],['右靠背柱',16]])
    piece(name,x,-16,[[43.8,3.8,4],[58,3.6,3.8],[73,3.5,3.7]]);
  piece('椅背',0,-16,[[58,32,3.3],[59,35,4],[72,35,4],[73,32,3.3]]);
  return lines.join('\n')+'\n';
}
