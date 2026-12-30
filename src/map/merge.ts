import * as THREE from 'three';

/**
 * Merges multiple BufferGeometries (positions + normals only) into one
 * non-indexed BufferGeometry and disposes the inputs.
 */
export function mergeBufferGeometries(inputs: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (inputs.length === 0) return null;

  const nonIndexed: THREE.BufferGeometry[] = [];
  let totalVerts = 0;

  for (const raw of inputs) {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.attributes.position) {
      g.dispose();
      if (g !== raw) raw.dispose();
      continue;
    }
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    totalVerts += g.attributes.position.count;
    nonIndexed.push(g);
    if (g !== raw) raw.dispose();
  }

  if (totalVerts === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const g of nonIndexed) {
    const posArr = g.attributes.position.array as Float32Array;
    const normArr = g.attributes.normal.array as Float32Array;
    positions.set(posArr, offset);
    normals.set(normArr, offset);
    offset += posArr.length;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}
