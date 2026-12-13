const validShape = s => ['length','width'].every(k => Number.isFinite(s?.[k]) && s[k]>=0 && s[k]<=35);

export function readPreview(fragment) {
  if (!fragment.startsWith('#dify=')) return null;
  const route = JSON.parse(decodeURIComponent(fragment.slice(6)));
  if (route?.v!==1 || !validShape(route.current) || !validShape(route.basis) ||
      !['compare','inspect','adopted'].includes(route.mode) ||
      !Number.isSafeInteger(route.revision) || route.revision<0 ||
      (route.mode==='adopted' && !route.revision)) throw Error('这个三维链接缺少可识别的版本，请从 Dify 重新打开。');
  if(route.widthRequest!==undefined){
    const request=route.widthRequest;
    if(route.mode!=='adopted'||!validShape(request?.origin)||
       request.origin.width!==route.basis.width||request.origin.length!==route.basis.length||
       !Number.isFinite(request.requestedReductionPercent)||request.requestedReductionPercent<=0||
       request.requestedReductionPercent>=100)throw Error('收窄记录与采用版起点不一致，请重新打开该版本。');
  }
  return route;
}
