import * as T from './vendor/three.module.min.js';
import {drawCloudVolume} from './cloud-volume.js';

// Depth-tested, smoothly shaded fallback using the exact production meshes.
export class SoftwareRenderer {
  constructor(){this.domElement=document.createElement('canvas');this.ctx=this.domElement.getContext('2d');this.buffer=document.createElement('canvas');this.bufferCtx=this.buffer.getContext('2d');this.pixelRatio=1;this.shadowMap={};this.info={render:{triangles:0,calls:0}};this.frame=0;this.loop=null;this.raf=0;this.isSoftware=true;this.clothShadowCache=new WeakMap();}
  setPixelRatio(v){this.pixelRatio=Math.min(v,1.25);}
  setClearColor(){}
  setSize(w,h){this.staticFrame=null;this.width=w;this.height=h;this.domElement.width=this.buffer.width=Math.round(w*this.pixelRatio);this.domElement.height=this.buffer.height=Math.round(h*this.pixelRatio);this.domElement.style.width=w+'px';this.domElement.style.height=h+'px';this.image=this.bufferCtx.createImageData(this.buffer.width,this.buffer.height);this.depth=new Float32Array(this.buffer.width*this.buffer.height);}
  setAnimationLoop(fn){this.loop=fn;cancelAnimationFrame(this.raf);if(fn){const tick=()=>{if(!this.loop)return;this.raf=requestAnimationFrame(tick);if(++this.frame%4===0)this.loop();};this.raf=requestAnimationFrame(tick);}}
  render(scene,camera){
    if(!this.image)return;
    const w=this.buffer.width,h=this.buffer.height,pixels=this.image.data,depth=this.depth;pixels.fill(0);depth.fill(Infinity);
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),light=new T.Vector3(-.5,.75,.65).normalize(),view=new T.Vector3();camera.getWorldDirection(view).negate();
    const key=scene.children.find(o=>o.isDirectionalLight);if(key)light.copy(key.position).sub(key.target.position).normalize();
    const half=light.clone().add(view).normalize();let transparent=[];const opaque=[],volumes=[];let drawCalls=0,triangles=0;
    const night=scene.userData.environmentNight||0;
    const signatures=[w,h,night,...vp.elements,...light.toArray()];
    scene.traverseVisible(o=>{if(!o.isMesh)return;if(o.userData.volume){volumes.push(o);return;}const m=o.material,g=o.geometry;signatures.push(o.uuid,...o.matrixWorld.elements,g.id,g.index?.version,...Object.values(g.attributes).map(a=>a.version),m.id,m.version,m.color?.getHex(),m.opacity,m.transmission,m.side,m.vertexColors,m.map?.id,m.map?.version);});
    const staticKey=signatures.join(','),cached=this.staticFrame?.key===staticKey?this.staticFrame:null;
    // Contact shading makes overlapping collar fabric readable in compatible mode.
    // Cache world-space vertex rays so orbiting does not repeat intersection work.
    const receivers=/^(tailored-hip-length-shirt|left-wide-sleeve|raised-wide-sleeve|wide-crossed-collar|stacked-back-collar)$/;
    const casters=[];scene.traverseVisible(o=>{if(o.isMesh&&(receivers.test(o.name)||/^(bamboo-hat-shell|pale-cloth-backpack|continuous-underarm-strap|rounded-child-head)$/.test(o.name)))casters.push(o);});
    const shadowKey=light.toArray().join(',')+casters.map(o=>o.uuid+o.matrixWorld.elements.join(',')).join('|');
    const ray=new T.Raycaster();ray.near=.003;ray.far=10;
    const shadowFor=mesh=>{
      if(!key||!receivers.test(mesh.name)||casters.length<2)return null;
      const old=this.clothShadowCache.get(mesh);if(old?.key===shadowKey)return old.data;
      const data=new Float32Array(mesh.geometry.attributes.position.count),p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal,nm=new T.Matrix3().getNormalMatrix(mesh.matrixWorld),targets=casters.filter(o=>o!==mesh),q=new T.Vector3(),normal=new T.Vector3(),hits=[];
      for(let i=0;i<p.count;i++){normal.fromBufferAttribute(n,i).applyMatrix3(nm).normalize();data[i]=1;if(normal.dot(light)<=0)continue;q.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).addScaledVector(normal,.004);ray.set(q,light);hits.length=0;ray.intersectObjects(targets,false,hits);if(hits.length)data[i]=.12;}
      this.clothShadowCache.set(mesh,{key:shadowKey,data});return data;
    };
    if(!cached)scene.traverseVisible(mesh=>{
      if(!mesh.isMesh)return;if(mesh.userData.volume)return;const g=mesh.geometry,m=mesh.material;if(Array.isArray(m)||(m.map&&!m.map.isDataTexture))return;
      drawCalls++;const pos=g.attributes.position,norm=g.attributes.normal,col=g.attributes.color,index=g.index,mvp=new T.Matrix4().multiplyMatrices(vp,mesh.matrixWorld),nm=new T.Matrix3().getNormalMatrix(mesh.matrixWorld),verts=new Float32Array(pos.count*7);
      const shadows=shadowFor(mesh),p=new T.Vector3(),n=new T.Vector3(),c=new T.Color(),isGlass=!!m.transmission,isCloud=mesh.userData.softCloud===true;
      for(let i=0;i<pos.count;i++){
        p.fromBufferAttribute(pos,i).applyMatrix4(mvp);n.fromBufferAttribute(norm,i).applyMatrix3(nm).normalize();
        if(m.side===T.DoubleSide&&n.dot(view)<0)n.negate();
        c.copy(m.color);if(m.map?.isDataTexture&&g.attributes.uv){const uv=g.attributes.uv,img=m.map.image,x=((Math.floor(uv.getX(i)*img.width)%img.width)+img.width)%img.width,y=((Math.floor(uv.getY(i)*img.height)%img.height)+img.height)%img.height,k=(y*img.width+x)*4,tex=new T.Color().setRGB(img.data[k]/255,img.data[k+1]/255,img.data[k+2]/255,m.map.colorSpace);c.multiply(tex);}if(m.vertexColors&&col)c.multiply(new T.Color().fromBufferAttribute(col,i));
        let a=m.opacity??1;const dot=n.dot(light),visibility=shadows?.[i]??1,brightness=m.userData.skin ? .85+.15*Math.max(dot,0) : .72+.28*Math.max(dot,0)*visibility;
        if(isGlass){const fresnel=Math.pow(1-Math.abs(n.dot(view)),3);a=.012+.30*fresnel;c.set('#b0d1da');c.lerp(new T.Color('#ffffff'),Math.pow(Math.max(0,n.dot(half)),50)*.8);}
        else if(isCloud){const t=Math.max(0,Math.min(1,(dot+.5)/1.5));c.set('#dedce9').lerp(new T.Color('#fff8e9'),t);c.multiplyScalar(.96);}
        else{c.multiplyScalar(brightness);if(n.y<-.1)c.lerp(new T.Color('#b3c5ce'),.025);}
        if(night){c.multiply(new T.Color().setRGB(1-.53*night,1-.41*night,1-.17*night));}
        c.convertLinearToSRGB();const o=i*7;verts[o]=(p.x+1)*w*.5;verts[o+1]=(1-p.y)*h*.5;verts[o+2]=p.z;verts[o+3]=c.r*255;verts[o+4]=c.g*255;verts[o+5]=c.b*255;verts[o+6]=a;
      }
      const count=index?index.count:pos.count;
      for(let i=0;i<count;i+=3){const a=(index?index.getX(i):i)*7,b=(index?index.getX(i+1):i+1)*7,c=(index?index.getX(i+2):i+2)*7;
        const area=(verts[b]-verts[a])*(verts[c+1]-verts[a+1])-(verts[b+1]-verts[a+1])*(verts[c]-verts[a]);if(Math.abs(area)<.00001||(area>0&&m.side!==T.DoubleSide))continue;
        const tri={verts,a,b,c,z:(verts[a+2]+verts[b+2]+verts[c+2])/3,area};(isGlass||m.transparent?transparent:opaque).push(tri);
      }
    });
    function raster(t,blend){
      const v=t.verts,{a,b,c}=t,x0=v[a],y0=v[a+1],x1=v[b],y1=v[b+1],x2=v[c],y2=v[c+1];
      const minX=Math.max(0,Math.floor(Math.min(x0,x1,x2))),maxX=Math.min(w-1,Math.ceil(Math.max(x0,x1,x2))),minY=Math.max(0,Math.floor(Math.min(y0,y1,y2))),maxY=Math.min(h-1,Math.ceil(Math.max(y0,y1,y2)));
      if(minX>maxX||minY>maxY)return;triangles++;
      const denom=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2),ia=1/denom,dax=(y1-y2)*ia,dbx=(y2-y0)*ia;
      for(let y=minY;y<=maxY;y++){
        let wa=((y1-y2)*(minX+.5-x2)+(x2-x1)*(y+.5-y2))*ia,wb=((y2-y0)*(minX+.5-x2)+(x0-x2)*(y+.5-y2))*ia;
        for(let x=minX;x<=maxX;x++,wa+=dax,wb+=dbx){const wc=1-wa-wb;if(wa<-.00001||wb<-.00001||wc<-.00001)continue;const z=wa*v[a+2]+wb*v[b+2]+wc*v[c+2],k=y*w+x;if(z>depth[k]+.000001)continue;
          const o=k*4,red=wa*v[a+3]+wb*v[b+3]+wc*v[c+3],green=wa*v[a+4]+wb*v[b+4]+wc*v[c+4],blue=wa*v[a+5]+wb*v[b+5]+wc*v[c+5];
          if(!blend){depth[k]=z;pixels[o]=red;pixels[o+1]=green;pixels[o+2]=blue;pixels[o+3]=255;}
          else{const alpha=wa*v[a+6]+wb*v[b+6]+wc*v[c+6],old=pixels[o+3]/255,out=alpha+old*(1-alpha);if(out<.00001)continue;pixels[o]=(red*alpha+pixels[o]*old*(1-alpha))/out;pixels[o+1]=(green*alpha+pixels[o+1]*old*(1-alpha))/out;pixels[o+2]=(blue*alpha+pixels[o+2]*old*(1-alpha))/out;pixels[o+3]=out*255;}
        }
      }
    }
    if(cached){pixels.set(cached.pixels);depth.set(cached.depth);transparent=cached.transparent;triangles=cached.triangles;drawCalls=cached.drawCalls;}
    else{for(const t of opaque)raster(t,false);this.staticFrame={key:staticKey,pixels:pixels.slice(),depth:depth.slice(),transparent,triangles,drawCalls};}
    volumes.sort((a,b)=>new T.Vector3().setFromMatrixPosition(b.matrixWorld).distanceToSquared(camera.position)-new T.Vector3().setFromMatrixPosition(a.matrixWorld).distanceToSquared(camera.position));for(const volume of volumes)drawCloudVolume(volume,camera,w,h,pixels,depth);transparent.sort((a,b)=>b.z-a.z);for(const t of transparent)raster(t,true);
    this.bufferCtx.putImageData(this.image,0,0);
    const ctx=this.ctx;ctx.clearRect(0,0,w,h);const center=new T.Vector3(0,-.65,0).project(camera),sx=(center.x+1)*w*.5,sy=(1-center.y)*h*.5,rad=w/(camera.right-camera.left)*camera.zoom*1.25;
    ctx.save();ctx.translate(sx,sy);ctx.scale(1,.18);const grad=ctx.createRadialGradient(0,0,0,0,0,rad);grad.addColorStop(0,'rgba(75,100,126,.15)');grad.addColorStop(1,'rgba(75,100,126,0)');ctx.fillStyle=grad;ctx.fillRect(-rad,-rad,rad*2,rad*2);ctx.restore();ctx.drawImage(this.buffer,0,0);
    this.info.render.triangles=triangles;this.info.render.calls=drawCalls;
  }
}
