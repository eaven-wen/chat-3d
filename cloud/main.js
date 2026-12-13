import * as T from 'three';
import {OrbitControls} from '../src/legacy/vendor/OrbitControls.js';
import {RoomEnvironment} from '../src/legacy/vendor/RoomEnvironment.js';
import {makeCloudGeometry,lathe,mineralFaces,ribbon} from '../src/legacy/geometry.js';
import {SoftwareRenderer} from '../src/legacy/software-renderer.js';
import {createCharacter} from '../src/legacy/character.js';
import {createCloudVolume} from '../src/legacy/cloud-volume.js';
import {createLandscape} from '../src/legacy/landscape.js';
import {createEnvironment} from '../src/legacy/environment.js';

const stage=document.querySelector('#stage'),loading=document.querySelector('#loading');
try { await start(); } catch(error){loading.hidden=true;document.querySelector('#error').hidden=false;console.error(error);}

async function start(){
const scene=new T.Scene();
let renderer;
try{renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});}catch{renderer=new SoftwareRenderer();stage.dataset.renderMode='compatible';document.querySelector('.scene-caption small').textContent='立体习作 · 兼容显示';}
let dirty=true;
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setClearColor(0,0);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=1.0;
stage.appendChild(renderer.domElement);renderer.domElement.setAttribute('aria-label','黄山浮岛、苍翠松树和环绕云海，小人站在石台上抓云，身旁是玻璃罐');
renderer.domElement.setAttribute('tabindex','0');
const camera=new T.OrthographicCamera(-3,3,2.5,-2.5,.1,60);
camera.position.set(4.3,3.05,8.7);
const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(.35,1.27,.18);controls.enableDamping=true;controls.dampingFactor=.08;controls.enablePan=false;controls.minPolarAngle=.06;controls.maxPolarAngle=Math.PI*.82;controls.minZoom=.72;controls.maxZoom=2.3;controls.rotateSpeed=.65;controls.autoRotateSpeed=.65;
controls.update();controls.saveState();
if(!renderer.isSoftware){const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();const env=pmrem.fromScene(room,.04);scene.environment=env.texture;scene.environmentIntensity=.3;room.dispose();pmrem.dispose();}
const hemisphere=new T.HemisphereLight('#f3f7ff','#ddd9ce',1.6);scene.add(hemisphere);
const sun=new T.DirectionalLight('#fff8ef',2.3);sun.position.set(-3.5,7,5);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-9;sun.shadow.camera.right=9;sun.shadow.camera.top=12;sun.shadow.camera.bottom=-9;sun.shadow.camera.far=70;sun.shadow.normalBias=.035;sun.shadow.bias=-.0002;sun.shadow.radius=4;scene.add(sun);
const fill=new T.DirectionalLight('#dfedff',1.1);fill.position.set(4,2,-3);scene.add(fill);
const root=new T.Group();scene.add(root);
const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.88,...extra});
const add=(parent,g,m,p=[0,0,0],scale=[1,1,1])=>{const mesh=new T.Mesh(g,m);mesh.position.set(...p);mesh.scale.set(...scale);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;};
// The plinth is an isolated stone fragment, not the future full mountain scene.
const rockG=new T.CylinderGeometry(1.55,1.31,.46,9,2).toNonIndexed();
const rp=rockG.attributes.position;
for(let i=0;i<rp.count;i++){const x=rp.getX(i),y=rp.getY(i),z=rp.getZ(i);rp.setXYZ(i,x*(1+.035*Math.sin(z*8)),y>.2?.24:y+.025*Math.sin(x*5+z*4),z*.7);}
rockG.computeVertexNormals();
const rockC=[];const temp=new T.Color();
for(let i=0;i<rp.count;i+=3){const normal=new T.Vector3().fromBufferAttribute(rockG.attributes.normal,i);const avgY=(rp.getY(i)+rp.getY(i+1)+rp.getY(i+2))/3;let palette=normal.y>.6?['#f9e1ca','#f7ddc7','#f7decb']:avgY<0?['#a7c5c7','#b3cbbb','#c8cebb','#a7bccb','#d2cabb']:['#ddcfc1','#e4d0ba','#becbbb'];temp.set(palette[(i/3*7)%palette.length]);for(let j=0;j<3;j++)rockC.push(temp.r,temp.g,temp.b);}
rockG.setAttribute('color',new T.Float32BufferAttribute(rockC,3));const rock=add(root,rockG,mat('#ffffff',{vertexColors:true,flatShading:true}),[0,-.24,0]);rock.rotation.y=.17;
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=256;shadowCanvas.height=256;const ctx=shadowCanvas.getContext('2d'),gr=ctx.createRadialGradient(128,128,0,128,128,128);gr.addColorStop(0,'rgba(72,100,94,.22)');gr.addColorStop(.45,'rgba(72,100,94,.10)');gr.addColorStop(1,'rgba(72,100,94,0)');ctx.fillStyle=gr;ctx.fillRect(0,0,256,256);
const shadowTex=new T.CanvasTexture(shadowCanvas),shadow=new T.Mesh(new T.PlaneGeometry(4.2,3),new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.set(0,-.64,0);root.add(shadow);
const child=createCharacter();child.position.set(-.70,0,.035);child.rotation.y=-.08;root.add(child);child.updateMatrixWorld(true);
const hand=child.localToWorld(new T.Vector3(...child.userData.pinch));
const standingChild=createCharacter({reaching:false});standingChild.position.copy(child.position);standingChild.rotation.copy(child.rotation);standingChild.visible=false;root.add(standingChild);
// Blended lobes and a softly curved taper from the child's hand into the cloud.
const cloudLobes=[[-.92,-.29,0,.065,.052,.052],[-.80,-.27,.01,.11,.085,.09],[-.65,-.22,-.01,.15,.12,.13],[-.49,-.15,.01,.19,.16,.17],[-.30,-.03,.0,.245,.215,.23],[-.03,.04,0,.30,.25,.27],[.28,.10,0,.33,.29,.30],[.60,.11,-.01,.33,.29,.29],[.91,.02,.0,.28,.25,.26],[.11,.31,-.01,.24,.25,.23],[.40,.42,-.01,.26,.26,.24],[.68,.35,.01,.25,.26,.24],[.92,.23,.01,.235,.23,.235],[.10,-.17,.01,.24,.21,.23],[.39,-.20,0,.28,.23,.25],[.73,-.17,.01,.27,.23,.24],[.27,.08,.23,.22,.22,.18],[.65,.04,.24,.22,.21,.18],[.39,.13,-.22,.24,.23,.19]];
const cloudBounds=[[-1.07,-.52,-.54],[1.28,.79,.56]];
const cloudMat=mat('#fffdf6',{roughness:1,metalness:0});
// Slight wrap lighting softens shadow transitions while keeping actual three-dimensional shading.
cloudMat.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>','#include <lights_fragment_begin>\n reflectedLight.indirectDiffuse += vec3(0.075, 0.071, 0.065);');};
const cloudMesh=createCloudVolume(cloudLobes,cloudBounds,{clean:true,resolution:72});root.add(cloudMesh);cloudMesh.rotation.y=-.18;cloudMesh.scale.setScalar(1.26);
const tailAnchor=new T.Vector3(-.94,-.29,0).multiplyScalar(1.26).applyAxisAngle(new T.Vector3(0,1,0),-.18);cloudMesh.position.copy(hand).sub(tailAnchor);
// Open glass profile, outer wall followed by inner wall: a round-bellied small jar.
const jar=new T.Group();jar.position.set(.66,.015,.43);root.add(jar);
const profile=[[0,.025],[.16,.025],[.25,.07],[.307,.18],[.315,.29],[.28,.41],[.205,.50],[.15,.535],[.15,.60],[.177,.61],[.18,.635],[.168,.649],[.143,.641],[.131,.62],[.131,.539],[.19,.486],[.264,.40],[.297,.29],[.289,.18],[.235,.087],[.15,.046],[0,.046]];
const glass=new T.MeshPhysicalMaterial({color:'#effaff',metalness:0,roughness:.055,transmission:1,thickness:.025,ior:1.35,clearcoat:.5,envMapIntensity:1.3,attenuationColor:'#d7eee9',attenuationDistance:3,side:T.DoubleSide});
const bottle=add(jar,lathe(profile,64),glass);bottle.castShadow=false;bottle.receiveShadow=false;jar.scale.setScalar(1.15);
const lipMat=new T.MeshPhysicalMaterial({color:'#d8e8e7',roughness:.1,metalness:.05,transparent:true,opacity:.5,depthWrite:false});
for(const [r,y,w] of [[.162,.635,.012],[.173,.052,.008]]){const ring=add(jar,new T.TorusGeometry(r,w,8,64),lipMat,[0,y,0]);ring.rotation.x=Math.PI/2;ring.castShadow=false;}
const inside=new T.Group();inside.name='bottled-cloud';jar.add(inside);
const miniLobes=[[0,0,0,.12,.08,.09],[-.10,-.01,0,.075,.06,.07],[.10,-.015,0,.073,.06,.07],[.01,.075,0,.075,.073,.067],[-.062,.05,0,.073,.065,.06]];
const jarCloud=add(inside,makeCloudGeometry(miniLobes,[[-.21,-.1,-.12],[.21,.17,.12]],renderer.isSoftware?24:36),cloudMat,[0,.24,0]);jarCloud.castShadow=false;jarCloud.userData.softCloud=true;
// Expand the approved study as a single transformed group; character geometry stays untouched.
const landscape=createLandscape();scene.add(landscape.group);landscape.group.scale.set(1.43,1,1.26);
root.scale.setScalar(landscape.characterScale);
root.position.set(landscape.characterPosition[0]*1.43+.70*landscape.characterScale,landscape.characterPosition[1],landscape.characterPosition[2]*1.26-.035*landscape.characterScale);
rock.visible=false;shadow.visible=false;
const pineStudyRocks=new T.Group();pineStudyRocks.name='pine-study-rocks';landscape.group.add(pineStudyRocks);for(const o of landscape.rocks.children)if(o.name.includes('pine-')||o.userData.rock?.top===4.55)pineStudyRocks.add(o.clone());pineStudyRocks.visible=false;
const pineTree=landscape.group.getObjectByName('huangshan-solitary-pine');
let environmentClouds=true;
const volumeMeshes=[],glassMeshes=[];
scene.traverse(o=>{if(o.userData.volume)volumeMeshes.push(o);if(o.isMesh&&o.material.transmission>0)glassMeshes.push(o);});
const environment=createEnvironment({scene,sun,fill,hemisphere,volumes:volumeMeshes,cloudMaterial:cloudMat,element:document.querySelector('main')});
const dayButton=document.getElementById('day'),nightButton=document.getElementById('night');
function selectTime(night){environment.setNight(night,window.matchMedia('(prefers-reduced-motion: reduce)').matches);dayButton.setAttribute('aria-pressed',String(!night));nightButton.setAttribute('aria-pressed',String(night));dirty=true;}
dayButton.onclick=()=>selectTime(false);nightButton.onclick=()=>selectTime(true);
let depthTarget;
if(!renderer.isSoftware){depthTarget=new T.WebGLRenderTarget(1,1);depthTarget.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType);depthTarget.depthTexture.minFilter=T.NearestFilter;depthTarget.depthTexture.magFilter=T.NearestFilter;}
function renderWorld(){
 if(depthTarget){const size=renderer.getDrawingBufferSize(new T.Vector2());if(depthTarget.width!==size.x||depthTarget.height!==size.y)depthTarget.setSize(size.x,size.y);
 const hidden=[...volumeMeshes,...glassMeshes],states=hidden.map(o=>o.visible);hidden.forEach(o=>o.visible=false);
 renderer.setRenderTarget(depthTarget);renderer.render(scene,camera);renderer.setRenderTarget(null);hidden.forEach((o,i)=>o.visible=states[i]);
 for(const o of volumeMeshes){o.material.uniforms.opaqueDepth.value=depthTarget.depthTexture;o.material.uniforms.depthEnabled.value=true;o.material.uniforms.screenSize.value.copy(size);}}
 renderer.render(scene,camera);
}
const toggleClouds=document.getElementById('clouds');toggleClouds.onclick=()=>{environmentClouds=!environmentClouds;landscape.belt.visible=environmentClouds&&!rocksOnly&&!mossReview;landscape.floating.visible=environmentClouds&&!rocksOnly&&!mossReview;toggleClouds.setAttribute('aria-pressed',String(environmentClouds));toggleClouds.textContent=environmentClouds?'隐藏山间云':'显示山间云';syncCloudControls();dirty=true;};
const cloudMotion=landscape.cloudMotion,spreadButton=document.getElementById('cloud-spread'),pauseButton=document.getElementById('cloud-pause');
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');cloudMotion.setPaused(reducedMotion.matches);
function cloudAnimationVisible(){return environmentClouds&&landscape.group.visible&&landscape.belt.visible;}
function syncCloudControls(){const state=cloudMotion.getState();spreadButton.disabled=pauseButton.disabled=!cloudAnimationVisible();spreadButton.setAttribute('aria-pressed',String(state.target===1));spreadButton.textContent=state.target===1?'让云聚拢':'让云舒展';pauseButton.setAttribute('aria-pressed',String(state.paused));pauseButton.textContent=state.paused?'继续云动':'暂停云动';}
spreadButton.onclick=()=>{cloudMotion.setSpread(cloudMotion.getState().target===1?0:1);cloudMotion.setPaused(false);syncCloudControls();dirty=true;};
pauseButton.onclick=()=>{cloudMotion.setPaused(!cloudMotion.getState().paused);syncCloudControls();dirty=true;};
reducedMotion.addEventListener('change',event=>{cloudMotion.setPaused(event.matches);syncCloudControls();dirty=true;});
// Dedicated controls keep the study's camera and lighting deterministic.
function setFull(full){dirty=true;inside.visible=full;for(const [id,on] of [['full',full],['empty',!full]]){document.getElementById(id).classList.toggle('selected',on);document.getElementById(id).setAttribute('aria-pressed',String(on));}}
document.getElementById('full').onclick=()=>setFull(true);document.getElementById('empty').onclick=()=>setFull(false);
const rotate=document.getElementById('rotate');function setRotate(v){dirty=true;controls.autoRotate=v;rotate.setAttribute('aria-pressed',String(v));}
rotate.onclick=()=>setRotate(!controls.autoRotate);
document.getElementById('reset').onclick=()=>setView(rocksOnly?'rocks':mossReview?'moss':'scene');
controls.addEventListener('start',()=>setRotate(false));controls.addEventListener('change',()=>{dirty=true;});
const note=document.getElementById('note'),about=document.getElementById('about');function showNote(v){note.hidden=!v;about.setAttribute('aria-expanded',String(v));}
about.onclick=()=>showNote(note.hidden);document.getElementById('close-note').onclick=()=>showNote(false);document.addEventListener('keydown',e=>{if(e.key==='Escape')showNote(false);});
let currentView='scene',rocksOnly=false,mossReview=false;
function setView(view){
 currentView=view;setRotate(false);camera.zoom=1;
 if(['moss','mosslayout'].includes(view))mossReview=true;else if(!['wside','wback','top','bottom'].includes(view))mossReview=false;
 if(view==='rocks'||view==='path')rocksOnly=true;else if(view==='scene'||['pine','pineback','pineside','pinetop','pineleaf','detail','jar','front','side','back','moss','mosslayout'].includes(view))rocksOnly=false;
 const whole=['scene','rocks','path','wside','wback','top','bottom','moss','mosslayout'].includes(view),detail=view==='detail',pineView=['pine','pineback','pineside','pinetop','pineleaf'].includes(view);
 landscape.group.visible=whole||pineView;
 for(const o of landscape.group.children)o.visible=rocksOnly?o===landscape.rocks:pineView?(o===pineTree||o===pineStudyRocks||o===landscape.moss):o!==pineStudyRocks;
 for(const patch of landscape.moss.children)patch.visible=!pineView||patch.userData.mossPlacement.rock.startsWith('pine-');
 if(!pineView&&!rocksOnly){landscape.belt.visible=environmentClouds&&!mossReview;landscape.floating.visible=environmentClouds&&!mossReview;}
 for(const o of root.children)o.visible=view==='jar'?o===jar:(pineView||rocksOnly)?false:(whole||detail)?o!==standingChild&&o!==rock&&o!==shadow:o===standingChild;
 root.updateMatrixWorld(true);
 if(whole){controls.target.set(0,2.85,0);const positions={moss:[1,7.8,8],mosslayout:[4,12.8,24],scene:[4.0,12.8,24],rocks:[4.0,12.8,24],path:[4.5,8.0,12],wside:[-24,12.8,.6],wback:[.6,12.8,-24],top:[7,21,14],bottom:[.5,-15,20]};camera.position.set(...positions[view]);if(view==='path')controls.target.set(.10,1.5,1.5);if(view==='moss')controls.target.set(-1.65,4.65,1.38);}
 else if(pineView){const target=landscape.group.localToWorld(new T.Vector3(...(view==='pineleaf'?[-2.95,6.45,1.1]:[-2.15,6.12,1.05])));controls.target.copy(target);camera.position.copy(target).add(new T.Vector3(...(view==='pineback'?[0,1,-10]:view==='pineside'?[-10,1.2,2]:view==='pinetop'?[0,14,.6]:view==='pineleaf'?[1,1.3,6]:[.8,1.6,10])));}
 else if(view==='jar'){
  controls.target.copy(jar.localToWorld(new T.Vector3(0,.33,0)));
  camera.position.copy(controls.target).add(new T.Vector3(0,1.5,8).multiplyScalar(landscape.characterScale));
 }
 else if(detail){const target=root.localToWorld(new T.Vector3(.35,1.27,.18));controls.target.copy(target);camera.position.copy(target).add(new T.Vector3(3.95,1.78,8.52).multiplyScalar(landscape.characterScale));}
 else{const target=child.localToWorld(new T.Vector3(0,1.38,0)),offset=view==='front'?new T.Vector3(0,.55,8):view==='side'?new T.Vector3(-8,.55,.7):new T.Vector3(0,.55,-8);offset.applyAxisAngle(new T.Vector3(0,1,0),child.rotation.y).multiplyScalar(landscape.characterScale);controls.target.copy(target);camera.position.copy(target).add(offset);}
 const lightAngle=(whole||detail||view==='jar'||pineView)?0:child.rotation.y+(view==='front'?0:view==='side'?-Math.PI/2:Math.PI);
 sun.position.set(-8,17,12).applyAxisAngle(new T.Vector3(0,1,0),lightAngle);fill.position.set(9,8,-8).applyAxisAngle(new T.Vector3(0,1,0),lightAngle);
 for(const b of document.querySelectorAll('button[data-view]'))b.setAttribute('aria-pressed',String(b.dataset.view===view));
 stage.dataset.view=view;syncCloudControls();controls.update();resize();dirty=true;
}
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>setView(b.dataset.view);
const canvas=renderer.domElement;canvas.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-','Home'].includes(e.key)){e.preventDefault();if(e.key==='Home')controls.reset();else if(e.key==='+'||e.key==='-'){camera.zoom=T.MathUtils.clamp(camera.zoom*(e.key==='+'?1.1:.9),.72,2.3);camera.updateProjectionMatrix();}else {const off=camera.position.clone().sub(controls.target),s=new T.Spherical().setFromVector3(off);s.theta+=e.key==='ArrowLeft'?.15:e.key==='ArrowRight'?-.15:0;s.phi=T.MathUtils.clamp(s.phi+(e.key==='ArrowUp'?-.1:e.key==='ArrowDown'?.1:0),.38,Math.PI*.56);camera.position.copy(controls.target).add(new T.Vector3().setFromSpherical(s));controls.update();}}});
function resize(){dirty=true;const w=stage.clientWidth,h=stage.clientHeight,aspect=w/h;const frustum=currentView==='jar'?Math.max(1.08,1.06/aspect)*landscape.characterScale:currentView==='moss'?Math.max(2.85,3.1/aspect):currentView==='pineleaf'?1.60:['pine','pineback','pineside','pinetop'].includes(currentView)?Math.max(6.8,7.4/aspect):currentView==='path'?5.4:['scene','rocks','wside','wback','top','bottom','mosslayout'].includes(currentView)?Math.max(14.4,12.6/aspect):(currentView==='detail'?Math.max(4.9,5.0/aspect):Math.max(4.15,2.8/aspect))*landscape.characterScale;camera.left=-frustum*aspect/2;camera.right=frustum*aspect/2;camera.top=frustum/2;camera.bottom=-frustum/2;camera.updateProjectionMatrix();renderer.setSize(w,h);}
new ResizeObserver(resize).observe(stage);resize();
const clock=new T.Clock();
function frame(){const elapsed=clock.getDelta(),dt=Math.min(elapsed,.12),changed=controls.update(dt),cloudChanged=cloudAnimationVisible()&&cloudMotion.update(elapsed),environmentChanged=environment.update(elapsed);if(dirty||changed||cloudChanged||environmentChanged){renderWorld();canvas.dataset.night=environment.getState().night.toFixed(4);canvas.dataset.cloudTime=cloudMotion.getState().elapsed.toFixed(3);canvas.dataset.cloudSpread=cloudMotion.getState().spread.toFixed(3);canvas.dataset.zoom=camera.zoom.toFixed(3);canvas.dataset.azimuth=controls.getAzimuthalAngle().toFixed(3);dirty=false;loading.hidden=true;}}
renderer.setAnimationLoop(frame);
let inView=true;
function updateLoop(){
 if(document.hidden||!inView){renderer.setAnimationLoop(null);return}
 clock.getDelta();dirty=true;renderer.setAnimationLoop(frame);
}
document.addEventListener('visibilitychange',updateLoop);
new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;updateLoop()}).observe(stage);// Read-only diagnostics are useful for later geometry and performance reviews.
setView('scene');
stage.dataset.version='0.32.0';
window.cloudStudy={getState:()=>({renderMode:renderer.isSoftware?'compatible':'webgl',cloudInBottle:inside.visible,autoRotate:controls.autoRotate,zoom:camera.zoom,triangles:renderer.info.render.triangles,drawCalls:renderer.info.render.calls,pine:pineTree.userData.pine,cloudMotion:cloudMotion.getState(),environment:environment.getState()}),version:'0.32.0'};
}
