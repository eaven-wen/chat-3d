export function tipEditor(mesh) {
  const g=mesh.geometry, p=g.attributes.position, base=p.array.slice();
  const bottom=mesh.userData.rock.bottom, limit=bottom+1.1;
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(let i=0;i<base.length;i+=3) if(Math.abs(base[i+1]-bottom)<.001){
    minX=Math.min(minX,base[i]);maxX=Math.max(maxX,base[i]);
    minZ=Math.min(minZ,base[i+2]);maxZ=Math.max(maxZ,base[i+2]);
  }
  const x=(minX+maxX)/2,z=(minZ+maxZ)/2, normals=g.attributes.normal.array.slice();
  return percent=>{
    if(!Number.isFinite(percent)||percent<0||percent>35)throw Error('收尖幅度须在 0 至 35 之间');
    p.array.set(base);let changed=0;
    for(let i=0;i<base.length;i+=3){
      if(base[i+1]>=limit||percent===0)continue;
      const weight=Math.min(1,(limit-base[i+1])/1.1)**1.5, t=percent/100*weight;
      p.array[i]=x+(base[i]-x)*(1-t); p.array[i+1]-=1.1*t;
      p.array[i+2]=z+(base[i+2]-z)*(1-t);changed++;
    }
    p.needsUpdate=true;
    if(percent){g.computeVertexNormals();}else{g.attributes.normal.array.set(normals);g.attributes.normal.needsUpdate=true;}
    g.computeBoundingSphere();g.computeBoundingBox();return changed;
  };
}
