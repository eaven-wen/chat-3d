import * as T from './vendor/three.module.min.js';

// Motion is driven only by elapsed active time. Pausing, hiding the tab and
// changing inspection views cannot accumulate a wall-clock jump.
export function createCloudMotion(meshes){
  let elapsed=0,spread=0,target=0,paused=false;
  const entries=meshes.map((mesh,i)=>({mesh,home:mesh.position.clone(),phase:i*1.71,
    drift:mesh.userData.cloudMotion.drift,offset:new T.Vector3(...mesh.userData.cloudMotion.spreadOffset)}));
  function apply(){
    for(const {mesh,home,phase,drift,offset} of entries){
      const airborne=mesh.parent.name==='independent-airborne-clouds';
      const a=elapsed*(airborne?.12:.085)+phase,breathe=Math.sin(elapsed*.19+phase);
      mesh.position.copy(home).addScaledVector(offset,spread);
      mesh.position.x+=Math.sin(a)*drift;
      mesh.position.y+=Math.sin(a*.81+phase)*drift*.40;
      mesh.position.z+=Math.cos(a*.72)*drift*.50;
      mesh.scale.set(1+spread*(airborne?.14:.025)+breathe*.013,1-spread*.035-breathe*.008,1+spread*(airborne?.04:.02)+Math.sin(a*.9)*.012);
      mesh.rotation.y=Math.sin(a*.51)*.018;
      mesh.userData.volume.time=elapsed+phase;
      mesh.userData.volume.deform=(airborne?.024:.018)*(1+spread*.2);
    }
  }
  apply();
  return {
    update(dt){if(paused||dt<=0)return false;elapsed+=dt;spread=target+(spread-target)*Math.exp(-dt*.72);if(Math.abs(spread-target)<.0001)spread=target;apply();return true;},
    setSpread(value){target=T.MathUtils.clamp(value,0,1);},
    setPaused(value){paused=!!value;},
    getState:()=>({elapsed,spread,target,paused}),
    reset(){elapsed=0;spread=target=0;apply();}
  };
}
