export const TIP_BAND = 1.1;
export const MAX_TIP = 35;

export function makeTipEditor(mesh) {
  const geometry = mesh.geometry;
  const position = geometry.attributes.position;
  const original = position.array.slice();
  const normals = geometry.attributes.normal.array.slice();
  const bottom = mesh.userData.rock.bottom;
  const cutoff = bottom + TIP_BAND;
  let xMin = Infinity, xMax = -Infinity, zMin = Infinity, zMax = -Infinity;
  for (let i = 0; i < original.length; i += 3) {
    if (Math.abs(original[i + 1] - bottom) >= .001) continue;
    xMin = Math.min(xMin, original[i]); xMax = Math.max(xMax, original[i]);
    zMin = Math.min(zMin, original[i + 2]); zMax = Math.max(zMax, original[i + 2]);
  }
  if (!Number.isFinite(xMin) || !Number.isFinite(zMin)) throw Error('岩尖底环不存在');
  const cx = (xMin + xMax) / 2, cz = (zMin + zMax) / 2;
  return ({length, width}) => {
    if (![length, width].every(v => Number.isFinite(v) && v >= 0 && v <= MAX_TIP)) throw Error('幅度超出范围');
    position.array.set(original);
    let changed = 0;
    for (let i = 0; i < original.length; i += 3) {
      if (original[i + 1] >= cutoff) continue;
      const weight = Math.min(1, (cutoff - original[i + 1]) / TIP_BAND) ** 1.5;
      if (length) position.array[i + 1] -= TIP_BAND * length / 100 * weight;
      if (width) {
        const scale = 1 - width / 100 * weight;
        position.array[i] = cx + (original[i] - cx) * scale;
        position.array[i + 2] = cz + (original[i + 2] - cz) * scale;
      }
      if (position.array[i] !== original[i] || position.array[i + 1] !== original[i + 1] || position.array[i + 2] !== original[i + 2]) changed++;
    }
    position.needsUpdate = true;
    if (length || width) geometry.computeVertexNormals();
    else {
      geometry.attributes.normal.array.set(normals);
      geometry.attributes.normal.needsUpdate = true;
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return changed;
  };
}
