import * as T from './vendor/three.module.min.js';

export function buildCloudField(lobes,bounds,n=64,clean=false){
  const [lo,hi]=bounds,data=new Uint8Array(n*n*n*4),density=new Float32Array(n*n*n),span=hi.map((v,i)=>v-lo[i]);
  const distance=clean?new Float32Array(n*n*n):null;
  const radius=Math.max(...lobes.map(l=>Math.min(...l.slice(3)))),blend=radius*.23,edge=radius*.075;
  const index=(x,y,z)=>(z*n+y)*n+x;
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const px=lo[0]+x/(n-1)*span[0],py=lo[1]+y/(n-1)*span[1],pz=lo[2]+z/(n-1)*span[2];let value=0,peak=0;
    let signed=1e3;
    for(const [cx,cy,cz,rx,ry,rz] of lobes){const q=((px-cx)/rx)**2+((py-cy)/ry)**2+((pz-cz)/rz)**2;
      if(clean){const d=(Math.sqrt(q)-1)*Math.min(rx,ry,rz),h=Math.max(blend-Math.abs(signed-d),0)/blend;signed=Math.min(signed,d)-h*h*blend*.25;}
      else if(q<3.8){const v=Math.exp(-2.8*q);value+=v;peak=Math.max(peak,v);}}
    if(clean){
      // Broad fused puffs with a thin airy boundary. No high-frequency noise,
      // separate sphere shells or a Gaussian fog filling the whole box.
      signed+=radius*(.024*Math.sin(px*5.1+py*2.3)*Math.sin(pz*4.7-py*2.1)+.009*Math.sin(px*12.3+pz*8.7)*Math.cos(py*13.1-pz*5.6));
      distance[index(x,y,z)]=signed;
      density[index(x,y,z)]=.82*(1-T.MathUtils.smoothstep(signed,-edge,edge));continue;
    }
    const billow=clean?1:.86+.13*Math.sin(px*28+Math.sin(pz*17))*Math.sin(py*31-pz*21)+.06*Math.sin(px*53+py*29)*Math.cos(pz*47);
    density[index(x,y,z)]=Math.min(1,Math.max(0,(clean?peak+.38*value-.11:peak+.25*value-.11))*1.6*billow);
  }
  const get=(x,y,z)=>density[index(Math.max(0,Math.min(n-1,x)),Math.max(0,Math.min(n-1,y)),Math.max(0,Math.min(n-1,z)))];
  const dist=(x,y,z)=>distance[index(Math.max(0,Math.min(n-1,x)),Math.max(0,Math.min(n-1,y)),Math.max(0,Math.min(n-1,z)))];
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=index(x,y,z),d=density[k];if(d<.001)continue;
    const source=clean?dist:get,sgn=clean?-1:1;
    const gx=sgn*(source(x+1,y,z)-source(x-1,y,z))/span[0],gy=sgn*(source(x,y+1,z)-source(x,y-1,z))/span[1],gz=sgn*(source(x,y,z+1)-source(x,y,z-1))/span[2],len=Math.hypot(gx,gy,gz)||1;
    const facing=(-gx*-.45-gy*.75-gz*.50)/len;
    let optical=0;for(let s=1;s<=7;s++)optical+=get(x-Math.round(s*.65),y+s,z+Math.round(s*.65))*.10;
    const illumination=clean?Math.max(.15,Math.min(1,.37+.39*facing+.24*Math.exp(-optical*1.5))):Math.max(.20,Math.min(1,.38+.28*facing+.34*Math.exp(-optical*2)));
    data[k*4]=Math.round(d*255);data[k*4+1]=Math.round(illumination*255);data[k*4+2]=0;data[k*4+3]=255;
  }
  return{data,n,bounds,extinction:clean?10.0/Math.max(radius,.35):19.0,clean,time:0,deform:0};
}

export function createCloudVolume(lobes,bounds,options={}){
  const field=buildCloudField(lobes,bounds,options.resolution||64,options.clean||false),texture=new T.Data3DTexture(field.data,field.n,field.n,field.n);texture.format=T.RGBAFormat;texture.type=T.UnsignedByteType;texture.minFilter=T.LinearFilter;texture.magFilter=T.LinearFilter;texture.unpackAlignment=1;texture.needsUpdate=true;
  const [lo,hi]=bounds,span=new T.Vector3(...hi).sub(new T.Vector3(...lo)),center=new T.Vector3(...lo).add(new T.Vector3(...hi)).multiplyScalar(.5);
  const material=new T.ShaderMaterial({transparent:true,toneMapped:false,depthWrite:false,depthTest:false,side:T.BackSide,uniforms:{opaqueDepth:{value:null},depthEnabled:{value:false},screenSize:{value:new T.Vector2(1,1)},modelToClip:{value:new T.Matrix4()},billowTime:{value:0},billowStrength:{value:0},highlight:{value:new T.Color().setRGB(1,.991,.965)},shade:{value:new T.Color(options.clean?'#a9bde4':'#b3b6d0')},cloudTexture:{value:texture},boundMin:{value:new T.Vector3(...lo)},boundMax:{value:new T.Vector3(...hi)},inverseModel:{value:new T.Matrix4()},worldRay:{value:new T.Vector3()},extinction:{value:field.extinction}},vertexShader:`varying vec3 localPoint;void main(){localPoint=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,fragmentShader:`
    precision highp sampler3D;
    uniform sampler2D opaqueDepth;uniform bool depthEnabled;uniform vec2 screenSize;uniform mat4 modelToClip;uniform vec3 shade;uniform vec3 highlight;uniform sampler3D cloudTexture;uniform vec3 boundMin;uniform vec3 boundMax;uniform vec3 worldRay;uniform mat4 inverseModel;uniform float extinction;uniform float billowTime;uniform float billowStrength;varying vec3 localPoint;
    vec2 boxHit(vec3 ro,vec3 rd){vec3 t0=(boundMin-ro)/rd,t1=(boundMax-ro)/rd;vec3 a=min(t0,t1),b=max(t0,t1);return vec2(max(max(a.x,a.y),a.z),min(min(b.x,b.y),b.z));}
    void main(){vec3 rd=normalize(mat3(inverseModel)*worldRay);vec3 ro=localPoint-rd*20.0;vec2 hit=boxHit(ro,rd);if(hit.x>hit.y)discard;if(depthEnabled){float sceneZ=texture2D(opaqueDepth,gl_FragCoord.xy/screenSize).x;vec4 ca=modelToClip*vec4(ro+rd*hit.x,1.0),cb=modelToClip*vec4(ro+rd*hit.y,1.0);float za=ca.z/ca.w*.5+.5,zb=cb.z/cb.w*.5+.5;if(sceneZ<=za)discard;if(sceneZ<zb)hit.y=mix(hit.x,hit.y,clamp((sceneZ-za)/(zb-za),0.0,1.0));}float stepSize=(hit.y-hit.x)/96.0;vec4 sum=vec4(0.0);for(int i=0;i<96;i++){vec3 p=ro+rd*(hit.x+(float(i)+.5)*stepSize);vec3 q=p+billowStrength*vec3(sin(p.y*1.7+billowTime*.21)*cos(p.z*1.2),sin(p.x*1.4-billowTime*.17)*.55,sin(p.x*1.1+p.y*1.3+billowTime*.13)*.45);vec2 v=texture(cloudTexture,(q-boundMin)/(boundMax-boundMin)).rg;float alpha=1.0-exp(-v.x*stepSize*extinction);vec3 col=mix(shade,highlight,v.y);sum.rgb+=(1.0-sum.a)*alpha*col;sum.a+=(1.0-sum.a)*alpha;if(sum.a>.995)break;}float coverage=smoothstep(.08,.88,sum.a);if(coverage<.003)discard;gl_FragColor=vec4(sum.rgb/max(sum.a,.001),coverage);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }
    `});
  const mesh=new T.Mesh(new T.BoxGeometry(span.x,span.y,span.z).translate(...center),material);mesh.name='soft-volume-cloud';mesh.userData.volume=field;mesh.castShadow=false;mesh.receiveShadow=false;mesh.onBeforeRender=(_renderer,_scene,camera)=>{material.uniforms.billowTime.value=field.time;material.uniforms.billowStrength.value=field.deform;material.uniforms.inverseModel.value.copy(mesh.matrixWorld).invert();camera.getWorldDirection(material.uniforms.worldRay.value);material.uniforms.modelToClip.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);};return mesh;
}

export function sampleCloudField(field,x,y,z,result){
  const {n,data,bounds}=field,[lo,hi]=bounds;const fx=(x-lo[0])/(hi[0]-lo[0])*(n-1),fy=(y-lo[1])/(hi[1]-lo[1])*(n-1),fz=(z-lo[2])/(hi[2]-lo[2])*(n-1);
  if(fx<0||fy<0||fz<0||fx>n-1||fy>n-1||fz>n-1){result[0]=0;result[1]=1;return;}
  const ix=Math.min(n-2,Math.floor(fx)),iy=Math.min(n-2,Math.floor(fy)),iz=Math.min(n-2,Math.floor(fz)),tx=fx-ix,ty=fy-iy,tz=fz-iz;let d=0,l=0;
  for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const w=(dx?tx:1-tx)*(dy?ty:1-ty)*(dz?tz:1-tz),i=(((iz+dz)*n+iy+dy)*n+ix+dx)*4;d+=data[i]*w;l+=data[i+1]*w;}
  result[0]=d/255;result[1]=l/255;
}

export function drawCloudVolume(mesh,camera,w,h,pixels,depth){
  const field=mesh.userData.volume,[lo,hi]=field.bounds,inv=mesh.matrixWorld.clone().invert(),corners=[];
  for(const x of [lo[0],hi[0]])for(const y of [lo[1],hi[1]])for(const z of [lo[2],hi[2]])corners.push(new T.Vector3(x,y,z).applyMatrix4(mesh.matrixWorld).project(camera));
  const minX=Math.max(0,Math.floor(Math.min(...corners.map(p=>(p.x+1)*w*.5)))),maxX=Math.min(w-1,Math.ceil(Math.max(...corners.map(p=>(p.x+1)*w*.5)))),minY=Math.max(0,Math.floor(Math.min(...corners.map(p=>(1-p.y)*h*.5)))),maxY=Math.min(h-1,Math.ceil(Math.max(...corners.map(p=>(1-p.y)*h*.5))));
  const origin=new T.Vector3(-1,1,-1).unproject(camera).applyMatrix4(inv),xStep=new T.Vector3(-1+2/w,1,-1).unproject(camera).applyMatrix4(inv).sub(origin),yStep=new T.Vector3(-1,1-2/h,-1).unproject(camera).applyMatrix4(inv).sub(origin),worldDirection=new T.Vector3();camera.getWorldDirection(worldDirection);
  const worldScale=new T.Vector3().setFromMatrixScale(mesh.matrixWorld).x,ray=worldDirection.applyMatrix3(new T.Matrix3().setFromMatrix4(inv)),rd=[ray.x,ray.y,ray.z],result=[0,0],stride=2,range=camera.far-camera.near;
  const shade=mesh.material.uniforms?.shade?.value ?? new T.Color().setRGB(field.clean?.397:.45,field.clean?.509:.47,field.clean?.776:.64),highlight=mesh.material.uniforms?.highlight?.value ?? new T.Color().setRGB(1,field.clean?.991:.98,field.clean?.965:.92);
  const gamma=x=>255*(x<=.0031308?12.92*x:1.055*Math.pow(x,1/2.4)-.055);
  for(let py=minY;py<=maxY;py+=stride)for(let px=minX;px<=maxX;px+=stride){
    const p=origin.clone().addScaledVector(xStep,px+stride*.5).addScaledVector(yStep,py+stride*.5),ro=[p.x,p.y,p.z];let near=-Infinity,far=Infinity;
    for(let axis=0;axis<3;axis++){const a=(lo[axis]-ro[axis])/rd[axis],b=(hi[axis]-ro[axis])/rd[axis];near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));}
    const center=Math.min(h-1,py+1)*w+Math.min(w-1,px+1);far=Math.min(far,(depth[center]+1)*range*.5);if(near>=far)continue;
    const steps=52,ds=(far-near)/steps;let alpha=0,red=0,green=0,blue=0;
    for(let i=0;i<steps;i++){const t=near+(i+.5)*ds;let qx=ro[0]+rd[0]*t,qy=ro[1]+rd[1]*t,qz=ro[2]+rd[2]*t;const a0=field.deform||0,t0=field.time||0;sampleCloudField(field,qx+a0*Math.sin(qy*1.7+t0*.21)*Math.cos(qz*1.2),qy+a0*Math.sin(qx*1.4-t0*.17)*.55,qz+a0*Math.sin(qx*1.1+qy*1.3+t0*.13)*.45,result);if(result[0]<.002)continue;const a=1-Math.exp(-result[0]*ds*field.extinction*ray.length()),weight=(1-alpha)*a,lit=result[1];red+=weight*(shade.r+(highlight.r-shade.r)*lit);green+=weight*(shade.g+(highlight.g-shade.g)*lit);blue+=weight*(shade.b+(highlight.b-shade.b)*lit);alpha+=weight;if(alpha>.995)break;}
    if(alpha<.003)continue;const r=gamma(red/alpha),g=gamma(green/alpha),b=gamma(blue/alpha);alpha=T.MathUtils.smoothstep(alpha,.08,.88);if(alpha<.001)continue;
    for(let dy=0;dy<stride&&py+dy<h;dy++)for(let dx=0;dx<stride&&px+dx<w;dx++){const k=((py+dy)*w+px+dx)*4,old=pixels[k+3]/255,out=alpha+old*(1-alpha);pixels[k]=(r*alpha+pixels[k]*old*(1-alpha))/out;pixels[k+1]=(g*alpha+pixels[k+1]*old*(1-alpha))/out;pixels[k+2]=(b*alpha+pixels[k+2]*old*(1-alpha))/out;pixels[k+3]=out*255;}
  }
}
