import * as T from './vendor/three.module.min.js';

// A reversible four-second journey. Lighting is separate from model materials.
export function createDayNight({duration=4}={}){
 let progress=0,target=0;
 return {setNight(value,instant=false){target=value?1:0;if(instant)progress=target;},
 update(dt){const previous=progress;const step=(Number.isFinite(dt)?Math.max(0,dt):0)/duration;progress+=Math.sign(target-progress)*Math.min(Math.abs(target-progress),step);return progress!==previous;},
 getState(){return {progress,night:progress*progress*(3-2*progress),target,transitioning:progress!==target};}};
}
export function createEnvironment({scene,sun,fill,hemisphere,volumes,cloudMaterial,element}){
 const motion=createDayNight();
 const dayShade=volumes.map(o=>o.material.uniforms.shade.value.clone());
 const dayHighlight=new T.Color().setRGB(1,.991,.965),nightShade=new T.Color('#637db9'),nightHighlight=new T.Color('#e1e9ff');
 const colors={sun:[new T.Color('#fff8ef'),new T.Color('#c4d6ff')],fill:[new T.Color('#dfedff'),new T.Color('#789fd8')],sky:[new T.Color('#f3f7ff'),new T.Color('#869ac7')],ground:[new T.Color('#ddd9ce'),new T.Color('#3e576f')]};
 const mix=(pair,n)=>pair[0].clone().lerp(pair[1],n);
 let applied=-1;
 function apply(){const {night:n}=motion.getState();if(n===applied)return false;applied=n;
 sun.color.copy(mix(colors.sun,n));sun.intensity=T.MathUtils.lerp(2.3,1.15,n);
 fill.color.copy(mix(colors.fill,n));fill.intensity=T.MathUtils.lerp(1.1,.55,n);
 hemisphere.color.copy(mix(colors.sky,n));hemisphere.groundColor.copy(mix(colors.ground,n));hemisphere.intensity=T.MathUtils.lerp(1.6,.88,n);
 scene.environmentIntensity=T.MathUtils.lerp(.3,.13,n);
 scene.userData.environmentNight=n;
 for(let i=0;i<volumes.length;i++){const u=volumes[i].material.uniforms;u.shade.value.copy(dayShade[i]).lerp(nightShade,n);u.highlight.value.copy(dayHighlight).lerp(nightHighlight,n);}
 cloudMaterial.color.set('#fffdf6').lerp(new T.Color('#b7c9ef'),n);
 element.style.setProperty('--night',n.toFixed(5));element.dataset.timeOfDay=n===0?'day':n===1?'night':'transition';
 element.style.color=new T.Color('#425a59').lerp(new T.Color('#dde8f5'),n).getStyle();
 return true;}
 apply();return {setNight(value,instant=false){motion.setNight(value,instant);return apply();},update(dt){motion.update(dt);return apply();},getState:motion.getState};
}
