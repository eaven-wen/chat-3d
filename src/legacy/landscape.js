import * as T from './vendor/three.module.min.js';
import {createCloudVolume} from './cloud-volume.js';
import {createCloudMotion} from './cloud-motion.js';
import {createDetailedPine} from './pine.js';
import {createRocks} from './rocks.js';
import {createMoss} from './moss.js';
function cloud(parent,name,lobes){
 const bounds=[Array(3).fill(Infinity),Array(3).fill(-Infinity)];
 for(const l of lobes)for(let k=0;k<3;k++){bounds[0][k]=Math.min(bounds[0][k],l[k]-l[k+3]*1.5);bounds[1][k]=Math.max(bounds[1][k],l[k]+l[k+3]*1.5);}
 const center=bounds[0].map((v,i)=>(v+bounds[1][i])/2),local=lobes.map(l=>l.map((v,i)=>i<3?v-center[i]:v));
 const o=createCloudVolume(local,bounds.map(b=>b.map((v,i)=>v-center[i])),{resolution:parent.name==='mountain-wrap-clouds'?80:72,clean:true});
 o.position.set(...center);o.name=name;
 const offsets={
  'west-crest':[-.25,.10,.10],'west-foot':[-.30,-.12,.22],
  'front-crest':[-.12,.10,.17],'front-fold':[.12,-.12,.29],
  'east-front':[.25,-.02,.20],'east-crest':[.32,.10,.06],
  'left-middle':[-.28,.07,-.12],'rear-left':[-.18,.08,-.27],
  'rear-middle':[.06,-.09,-.30],'rear-right':[.23,.08,-.23],
  'right-upper':[.26,.11,-.10],'peak-upper':[-.08,.12,-.16],
  'peak-lower':[.08,-.06,.17],
  'airborne-plump':[-.28,.16,-.12],'airborne-long':[.24,.06,-.08],
  'airborne-small':[.24,-.10,.12],'airborne-left-low':[-.20,.08,.14],
  'airborne-distant':[.12,.14,-.16]
 };
 o.userData.cloudMotion={spreadOffset:offsets[name],drift:name.startsWith('airborne')?.14:.018};
 o.userData.cloudDesign={lobes:local,reference:'clouds-20261029/soft-large-cloud-approved.png'};
 parent.add(o);return o;
}
export function createLandscape(){const group=new T.Group();group.name='huangshan-island';const rocks=createRocks();group.add(rocks);
 createDetailedPine(group).position.y=.80;
 const moss=createMoss(rocks);group.add(moss);
 const belt=new T.Group();belt.name='mountain-wrap-clouds';group.add(belt);
 // Dense cloud banks: broad silhouettes overlap at different heights/depths.
 // Keep each cloud as its own volume so the scalloped foreground edge survives.
 cloud(belt,'west-crest',[
  [-2.66,1.73,1.58,.73,.62,.72],[-2.12,2.14,1.78,.86,.92,.77],
  [-1.57,2.40,1.90,.63,.70,.64],[-1.22,1.99,2.04,.49,.54,.58],
  [-2.44,2.56,1.68,.47,.50,.48]
 ]);
 cloud(belt,'west-foot',[
  [-2.56,.98,2.16,.66,.57,.60],[-1.88,1.14,2.52,.81,.72,.71],
  [-1.20,.91,2.62,.64,.52,.59],[-1.56,1.62,2.60,.46,.48,.47]
 ]);
 cloud(belt,'front-crest',[
  [-1.02,1.65,2.04,.65,.62,.65],[-.58,2.02,2.22,.67,.78,.65],
  [.02,1.69,2.30,.63,.56,.62],[-.28,2.46,2.16,.43,.44,.44]
 ]);
 cloud(belt,'front-fold',[
  [-.64,.69,2.90,.59,.46,.54],[.02,.91,3.04,.76,.62,.67],
  [.65,.82,2.99,.61,.47,.55],[1.12,.64,2.83,.48,.38,.47],
  [.39,1.28,3.06,.44,.44,.43]
 ]);
 cloud(belt,'east-front',[
  [.82,1.30,2.29,.57,.52,.59],[1.46,1.35,2.55,.78,.75,.73],
  [1.97,1.88,2.30,.66,.76,.62],[2.48,1.44,2.10,.56,.54,.58],
  [1.31,1.91,2.60,.43,.48,.44]
 ]);
 cloud(belt,'east-crest',[
  [2.52,1.86,1.43,.70,.71,.70],[2.65,2.29,.91,.63,.77,.67],
  [2.34,2.04,.40,.55,.51,.60],[2.92,1.47,1.67,.45,.48,.49]
 ]);
 cloud(belt,'left-middle',[
  [-2.83,1.63,.73,.73,.66,.69],[-2.88,2.07,.14,.74,.80,.77],
  [-2.59,1.76,-.56,.67,.60,.73],[-3.17,2.36,.32,.45,.47,.48]
 ]);
 cloud(belt,'rear-left',[
  [-2.26,1.75,-1.10,.64,.56,.66],[-1.68,1.99,-1.67,.80,.73,.70],
  [-1.11,2.30,-1.83,.55,.64,.58],[-.79,1.86,-1.87,.55,.48,.57]
 ]);
 cloud(belt,'rear-middle',[
  [-.73,1.54,-2.10,.62,.53,.58],[.02,1.78,-2.15,.79,.68,.65],
  [.66,1.55,-1.99,.61,.48,.55],[.27,2.25,-2.18,.46,.52,.48]
 ]);
 cloud(belt,'rear-right',[
  [.86,1.99,-1.63,.60,.59,.60],[1.51,2.22,-1.41,.76,.79,.70],
  [2.07,1.93,-.96,.61,.58,.64],[1.29,2.76,-1.32,.44,.48,.45]
 ]);
 cloud(belt,'right-upper',[
  [2.44,2.62,.16,.64,.65,.65],[2.32,3.20,-.39,.73,.83,.71],
  [1.94,3.35,-.84,.53,.57,.55],[2.60,3.66,-.35,.43,.49,.45]
 ]);
 cloud(belt,'peak-upper',[
  [-.98,3.43,.57,.55,.63,.55],[-.60,3.85,.65,.61,.69,.57],
  [-.13,3.47,.80,.55,.51,.51],[-.68,4.32,.61,.39,.43,.40]
 ]);
 cloud(belt,'peak-lower',[
  [-.24,2.82,1.04,.61,.53,.58],[.34,2.95,1.16,.65,.67,.59],
  [.89,2.48,1.40,.59,.47,.54],[.17,3.41,1.25,.39,.44,.41]
 ]);
 const floating=new T.Group();floating.name='independent-airborne-clouds';group.add(floating);
 cloud(floating,'airborne-plump',[[-4.6,5.95,-.2,.48,.30,.33],[-4.25,6.14,-.2,.53,.43,.40],[-3.95,5.98,-.2,.43,.29,.34],[-4.28,6.40,-.2,.30,.31,.29]]);
 cloud(floating,'airborne-long',[[3.65,4.45,-.5,.56,.29,.33],[4.12,4.6,-.5,.50,.41,.38],[4.56,4.42,-.5,.47,.32,.34],[4.88,4.36,-.5,.27,.20,.22]]);
 cloud(floating,'airborne-small',[[4.04,.05,.5,.42,.24,.28],[4.3,.22,.5,.34,.32,.29],[4.56,.04,.5,.35,.21,.25]]);
 cloud(floating,'airborne-left-low',[[-4.30,2.48,1.14,.32,.22,.28],[-3.99,2.65,1.12,.41,.37,.35],[-3.64,2.47,1.15,.37,.23,.28]]);
 cloud(floating,'airborne-distant',[[3.25,7.20,-1.45,.30,.21,.25],[3.53,7.31,-1.43,.34,.29,.29],[3.84,7.16,-1.45,.33,.18,.24],[4.06,7.14,-1.45,.21,.13,.16]]);
 const cloudMotion=createCloudMotion([...belt.children,...floating.children]);
 return {group,rocks,moss,belt,floating,cloudMotion,characterPosition:[1.35,6.70,.17],characterScale:.28};
}
