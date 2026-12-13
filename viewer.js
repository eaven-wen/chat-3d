const container=document.querySelector('#scene'),canvas=container.querySelector('canvas');
const readout=document.querySelector('#readout'),controls=document.querySelector('#controls');
async function setup(){
  const T=await import('./src/legacy/vendor/three.module.min.js');
  async function load(file){
    const response=await fetch('./src/复算样例/'+file);
    if(!response.ok)throw Error(file);
    const points=[],faces=[];
    for(const line of (await response.text()).split('\n')){
      if(line.startsWith('v '))points.push(...line.trim().split(/\s+/).slice(1,4).map(Number));
      if(line.startsWith('f '))faces.push(...line.trim().split(/\s+/).slice(1).map(i=>Number(i)-1));
    }
    return {points,faces};
  }
  const [a,b,meta]=await Promise.all([load('V1.obj'),load('teapot-V2.obj'),fetch('./src/复算样例/测量.json').then(r=>r.json())]);
  if(!a.points.length||a.points.length!==b.points.length||a.faces.join()!==b.faces.join())throw Error('mesh');
  const colors=[],c=new T.Color();
  for(let i=0;i<a.points.length;i+=3){
    const d=Math.hypot(...[0,1,2].map(k=>b.points[i+k]-a.points[i+k]));
    colors.push(...c.set(d>1e-6?'#f58740':'#549c96').toArray());
  }
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,60);
  const group=new T.Group();scene.add(group);
  const frames=[a,b].map(({points,faces},i)=>{
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setIndex(faces);
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.07,side:T.DoubleSide}));
    mesh.position.set(-.18,-1.55,0);group.add(mesh);
    const xs=meta.selection.evaluated.map(id=>points[3*id]);
    return {mesh,width:(Math.max(...xs)-Math.min(...xs)).toFixed(6)};
  });
  const key=new T.DirectionalLight(0xfff7e6,2.6);key.position.set(-3,6,4);
  const back=new T.DirectionalLight(0xd1fffd,3);back.position.set(3,3,-3);
  scene.add(new T.HemisphereLight(0xf6fffd,0x566661,1.45),key,back);
  let close=false,selected=1,angle=.22,grab=null;
  function draw(){
    const w=container.clientWidth,h=container.clientHeight;
    const size=close?1.37:3.75;
    camera.left=-size;camera.right=size;camera.top=size*h/w;camera.bottom=-camera.top;
    camera.position.set(0,2.7,12);camera.lookAt(0,0,0);camera.updateProjectionMatrix();
    group.rotation.y=angle;group.position.set(close?-2.24:0,close?-.51:0,0);
    frames.forEach(({mesh},i)=>mesh.visible=i===selected);
    renderer.render(scene,camera);
  }
  function update(){
    for(const button of controls.querySelectorAll('[data-v]'))button.setAttribute('aria-pressed',String(+button.dataset.v===selected));
    readout.textContent='壶嘴宽 '+frames[selected].width+'　·　橙色为改动区域　·　拖动旋转';
    draw();
  }
  controls.onclick=e=>{
    if(e.target.hasAttribute('data-v'))selected=+e.target.dataset.v;
    if(e.target.id==='closeup'){close=!close;angle=close?0:.22;e.target.textContent=close?'看整个壶':'放大壶嘴'}
    update();
  };
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);grab=[e.clientX,angle]};
  canvas.onpointermove=e=>{if(!grab)return;angle=grab[1]+(e.clientX-grab[0])*.008;if(close)angle=Math.min(.55,Math.max(-.55,angle));draw()};
  canvas.onlostpointercapture=()=>grab=null;
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  new ResizeObserver(()=>{renderer.setSize(container.clientWidth,container.clientHeight,false);draw()}).observe(container);
  controls.hidden=false;update();
}
setup().catch(()=>{canvas.hidden=controls.hidden=true;document.querySelector('#fallback').hidden=false;readout.textContent='茶壶实测图 · 橙色为改动区域'});
