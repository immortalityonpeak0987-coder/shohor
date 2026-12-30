import * as THREE from 'three';
import { CONFIG } from '../config';
import { mergeBufferGeometries } from './merge';
import type { TileRoad } from './types';

const ROAD_WIDTH_MAP: Record<string, number> = {
  motorway: 14,
  trunk: 13,
  primary: 11,
  secondary: 9,
  tertiary: 7.5,
  unclassified: 6,
  residential: 5.5,
  living_street: 4.5,
  service: 4,
  pedestrian: 3.5,
  footway: 2,
  path: 1.8,
  cycleway: 2,
  steps: 2,
};

function isFootway(type: string): boolean {
  return type === 'footway' || type === 'path' || type === 'cycleway' || type === 'steps' || type === 'pedestrian';
}

function buildRibbon(pts: readonly [number, number][], width: number, y: number): THREE.BufferGeometry | null {
  if (pts.length < 2) return null;
  const hw = width * 0.5;
  const segs = pts.length - 1;
  const positions = new Float32Array(segs * 6 * 3);
  const normals = new Float32Array(segs * 6 * 3);
  let pi = 0;

  for (let i = 0; i < segs; i += 1) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;

    // Perpendicular right vector in XZ plane
    const nx = (-dz / len) * hw;
    const nz = (dx / len) * hw;

    const a0x = ax + nx; const a0z = az + nz;
    const a1x = ax - nx; const a1z = az - nz;
    const b0x = bx + nx; const b0z = bz + nz;
    const b1x = bx - nx; const b1z = bz - nz;

    // Two CCW triangles facing +Y
    const tris = [
      a0x, y, a0z, b0x, y, b0z, b1x, y, b1z,
      a0x, y, a0z, b1x, y, b1z, a1x, y, a1z,
    ];
    for (let k = 0; k < tris.length; k += 1) {
      positions[pi + k] = tris[k];
    }
    for (let v = 0; v < 6; v += 1) {
      normals[pi + v * 3] = 0;
      normals[pi + v * 3 + 1] = 1;
      normals[pi + v * 3 + 2] = 0;
    }
    pi += 18;
  }

  if (pi === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, pi), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals.subarray(0, pi), 3));
  return geo;
}

export function buildFlatPolygons(
  scene: THREE.Scene,
  polys: readonly (readonly [number, number][])[],
  color: number,
  y: number,
): void {
  const geoms: THREE.BufferGeometry[] = [];
  for (const ring of polys) {
    if (ring.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(ring[0][0], -ring[0][1]);
    for (let i = 1; i < ring.length; i += 1) {
      shape.lineTo(ring[i][0], -ring[i][1]);
    }
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    geoms.push(g);
  }
  const merged = mergeBufferGeometries(geoms);
  if (!merged) return;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0.0 });
  const mesh = new THREE.Mesh(merged, mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function buildRoads(scene: THREE.Scene, roads: readonly TileRoad[]): void {
  const majorGeoms: THREE.BufferGeometry[] = [];
  const footGeoms: THREE.BufferGeometry[] = [];

  for (const r of roads) {
    const w = ROAD_WIDTH_MAP[r.type] ?? CONFIG.map.defaultRoadWidth;
    const foot = isFootway(r.type);
    const y = foot ? CONFIG.map.footwayY : CONFIG.map.roadY;
    const g = buildRibbon(r.pts, w, y);
    if (!g) continue;
    if (foot) footGeoms.push(g);
    else majorGeoms.push(g);
  }

  const majorMerged = mergeBufferGeometries(majorGeoms);
  if (majorMerged) {
    const mat = new THREE.MeshStandardMaterial({
      color: CONFIG.map.roadColor,
      roughness: 0.9,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const mesh = new THREE.Mesh(majorMerged, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const footMerged = mergeBufferGeometries(footGeoms);
  if (footMerged) {
    const mat = new THREE.MeshStandardMaterial({
      color: CONFIG.map.footwayColor,
      roughness: 0.95,
      metalness: 0.0,
    });
    const mesh = new THREE.Mesh(footMerged, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}
