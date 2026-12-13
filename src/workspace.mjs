import {BASE, candidate, openSession, transition} from './engine.mjs';

export const storageKey = 'cloud-rock.workbench.11';
const validShape = s => Number.isFinite(s?.width)&&Math.abs(s.width)<=35&&Number.isFinite(s?.length)&&s.length>=0&&s.length<=35;
const sameShape = (a,b) => a.length === b.length && a.width === b.width;
const descriptor = p => p && ({id:p.id,axis:p.axis, shape:p.shape, base:p.base, origin:p.origin ?? p.base, lbl:p.lbl,reduction:p.reduction,increase:p.increase,
  processing:p.processing,dify:p.dify,selectedBy:p.selectedBy});

export function restorePreview(p, data) {
  if (!p || !['length','width'].includes(p.axis) || ![p.shape,p.base,p.origin].every(validShape)) return null;
  const result = candidate(data.positions, data.area, p.shape, p.base, p.axis);
  return result.errors.length ? null : {...p,...result};
}

export function snapshot(state, high) {
  return {high, current:state.current, active:descriptor(state.active), pending:!!state.trial,pendingPreviews:state.trial?.map(descriptor),
    versions:state.versions, revision:state.revision};
}

export function restoreSession(saved, data) {
  const fresh = openSession();
  if (!saved) return fresh;
  const versions = Array.isArray(saved.versions) ? saved.versions.filter(v =>
    Number.isSafeInteger(v?.id) && v.id>0 && Number.isFinite(v.high) && validShape(v.shape)) : [];
  const adopted = versions.find(v => v.id === saved.revision);
  const current = validShape(saved.current) ? saved.current : adopted?.shape ?? BASE;
  const restored = {...fresh, versions, revision:adopted?.id ?? 0, adopted:adopted?.shape ?? BASE, current};
  if (saved.active?.shape && validShape(saved.active.shape) && sameShape(current,saved.active.shape)) {
    restored.active = restorePreview(saved.active,data);
  }
  if (!restored.active && !versions.some(v => v.high === data.area.high && sameShape(current,v.shape))) {
    restored.current = {...BASE};
  }
  if(saved.pending&&saved.pendingPreviews?.length===2){
    const trial=saved.pendingPreviews.map(p=>restorePreview(p,data));
    if(trial.every(Boolean)&&trial[0].axis==='length'&&trial[1].axis==='width')return {...restored,trial};
  }
  return saved.pending ? transition(restored,{op:'compare'},data).next : restored;
}
