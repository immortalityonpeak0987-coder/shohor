import * as THREE from 'three';

/**
 * Merges multiple BufferGeometries (positions + normals + optional UVs/uv1) into one
 * non-indexed BufferGeometry and disposes the inputs.
 */
export function mergeBufferGeometries(inputs: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (inputs.length === 0) return null;

  const nonIndexed: THREE.BufferGeometry[] = [];
  let totalVerts = 0;
  let hasUv = false;

  for (const raw of inputs) {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.attributes.position) {
      g.dispose();
      if (g !== raw) raw.dispose();
      continue;
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (g.attributes.uv) hasUv = true;
    totalVerts += g.attributes.position.count;
    nonIndexed.push(g);
    if (g !== raw) raw.dispose();
  }

  if (totalVerts === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
  let pOff = 0;
  let uvOff = 0;

  for (const g of nonIndexed) {
    const posArr = g.attributes.position.array as Float32Array;
    const normArr = g.attributes.normal.array as Float32Array;
    positions.set(posArr, pOff);
    normals.set(normArr, pOff);
    pOff += posArr.length;

    if (uvs) {
      const uvAttr = g.attributes.uv;
      if (uvAttr) uvs.set(uvAttr.array as Float32Array, uvOff);
      uvOff += g.attributes.position.count * 2;
    }
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) {
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    // Mirror uv to uv1 for Three.js aoMap sampling without allocating a second buffer
    merged.setAttribute('uv1', new THREE.BufferAttribute(uvs, 2));
  }
  return merged;
}
