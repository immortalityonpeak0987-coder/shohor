import * as THREE from 'three';
import { CONFIG } from '../config';
import type { MaterialLibrary } from '../graphics/materials';
import { mergeBufferGeometries } from './merge';
import type { TileRoad } from './types';

export const ROAD_WIDTH_MAP: Record<string, number> = {
  motorway: 14, trunk: 13, primary: 11, primary_link: 8.5,
  secondary: 9, secondary_link: 7, tertiary: 7.5,
  unclassified: 6, residential: 5.5, living_street: 4.5,
  service: 4, pedestrian: 3.5, footway: 2, path: 1.8, cycleway: 2, steps: 2,
};

export function isMajorRoad(type: string): boolean {
  return type === 'motorway' || type === 'trunk' || type === 'primary' || type === 'primary_link'
    || type === 'secondary' || type === 'secondary_link' || type === 'tertiary';
}

export function isFootway(type: string): boolean {
  return type === 'footway' || type === 'path' || type === 'cycleway' || type === 'steps' || type === 'pedestrian';
}

function pushQuad(
  pos: number[], uv: number[],
  a0x: number, a0z: number, a1x: number, a1z: number,
  b0x: number, b0z: number, b1x: number, b1z: number,
  y: number, u0: number, u1: number, v0: number, v1: number,
): void {
  pos.push(
    a0x, y, a0z, b0x, y, b0z, b1x, y, b1z,
    a0x, y, a0z, b1x, y, b1z, a1x, y, a1z,
  );
  uv.push(u0, v0, u0, v1, u1, v1, u0, v0, u1, v1, u1, v0);
}

function toGeometry(pos: number[], uv: number[]): THREE.BufferGeometry | null {
  if (pos.length === 0) return null;
  const count = pos.length / 3;
  const normals = new Float32Array(pos.length);
  for (let i = 0; i < count; i += 1) normals[i * 3 + 1] = 1;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  return geo;
}

function addCapDisc(pos: number[], uv: number[], cx: number, cz: number, r: number, y: number): void {
  const segs = 10;
  for (let i = 0; i < segs; i += 1) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = cx + Math.cos(a0) * r; const z0 = cz + Math.sin(a0) * r;
    const x1 = cx + Math.cos(a1) * r; const z1 = cz + Math.sin(a1) * r;
    pos.push(cx, y, cz, x1, y, z1, x0, y, z0);
    uv.push(0.5, 0.5, 0.5 + Math.cos(a1) * 0.4, 0.5 + Math.sin(a1) * 0.4, 0.5 + Math.cos(a0) * 0.4, 0.5 + Math.sin(a0) * 0.4);
  }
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
    for (let i = 1; i < ring.length; i += 1) shape.lineTo(ring[i][0], -ring[i][1]);
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    g.translate(0, y, 0);
    geoms.push(g);
  }
  const merged = mergeBufferGeometries(geoms);
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0.0 }));
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function addMergedLayer(scene: THREE.Scene, geoms: THREE.BufferGeometry[], mat: THREE.Material, receive = true): void {
  const merged = mergeBufferGeometries(geoms);
  if (!merged) return;
  const mesh = new THREE.Mesh(merged, mat);
  mesh.receiveShadow = receive;
  scene.add(mesh);
}

export function buildRoads(scene: THREE.Scene, roads: readonly TileRoad[], mats: MaterialLibrary): void {
  const m = CONFIG.map;
  const majorP: number[] = []; const majorU: number[] = [];
  const minorP: number[] = []; const minorU: number[] = [];
  const footP: number[] = []; const footU: number[] = [];
  const swP: number[] = []; const swU: number[] = [];
  const curbP: number[] = []; const curbU: number[] = [];
  const dashP: number[] = []; const dashU: number[] = [];
  const yellowP: number[] = []; const yellowU: number[] = [];
  const edgeP: number[] = []; const edgeU: number[] = [];

  for (const r of roads) {
    const w = ROAD_WIDTH_MAP[r.type] ?? m.defaultRoadWidth;
    const hw = w * 0.5;
    const foot = isFootway(r.type);
    const major = isMajorRoad(r.type);
    const targetP = foot ? footP : major ? majorP : minorP;
    const targetU = foot ? footU : major ? majorU : minorU;
    const ry = foot ? m.footwayY : major ? m.roadY : m.minorRoadY;
    let dist = 0;

    for (let i = 0; i < r.pts.length - 1; i += 1) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      const dx = bx - ax; const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const ux = dx / len; const uz = dz / len;
      const nx = -uz; const nz = ux;
      const v0 = dist / 8; const v1 = (dist + len) / 8;

      pushQuad(targetP, targetU, ax + nx * hw, az + nz * hw, ax - nx * hw, az - nz * hw, bx + nx * hw, bz + nz * hw, bx - nx * hw, bz - nz * hw, ry, 0, 1, v0, v1);
      if (!foot) {
        // Drop cap discs slightly below straight ribbons to prevent coplanar z-fighting
        addCapDisc(targetP, targetU, ax, az, hw, ry - 0.004);
        if (i === r.pts.length - 2) addCapDisc(targetP, targetU, bx, bz, hw, ry - 0.004);

        // Curbs & sidewalks on major & residential roads (visual only, non-blocking)
        const swW = major ? m.sidewalkWidth : r.type === 'residential' ? m.minorSidewalkWidth : 0;
        if (swW > 0) {
          for (const side of [-1, 1]) {
            const c0 = side * hw; const c1 = side * (hw + m.curbWidth); const s1 = side * (hw + m.curbWidth + swW);
            const lo = side > 0 ? c0 : c1; const hi = side > 0 ? c1 : c0;
            pushQuad(curbP, curbU, ax + nx * lo, az + nz * lo, ax + nx * hi, az + nz * hi, bx + nx * lo, bz + nz * lo, bx + nx * hi, bz + nz * hi, m.curbHeight, 0, 1, v0, v1);
            const sl = side > 0 ? c1 : s1; const sh = side > 0 ? s1 : c1;
            pushQuad(swP, swU, ax + nx * sl, az + nz * sl, ax + nx * sh, az + nz * sh, bx + nx * sl, bz + nz * sl, bx + nx * sh, bz + nz * sh, m.sidewalkY, 0, swW / 3, dist / 3, (dist + len) / 3);
          }
        }
        // Double golden-yellow centerline + crisp white outer lane dashes (reference look)
        if (major && len >= 2.0) {
          const eOff = hw - 0.35; const ew = m.edgeLineWidth * 0.5;
          for (const side of [-1, 1]) {
            const eo = side * eOff;
            pushQuad(edgeP, edgeU, ax + nx * (eo + ew), az + nz * (eo + ew), ax + nx * (eo - ew), az + nz * (eo - ew), bx + nx * (eo + ew), bz + nz * (eo + ew), bx + nx * (eo - ew), bz + nz * (eo - ew), m.markingY, 0, 1, 0, 1);
          }
          const yOff = 0.14; const yw = 0.065;
          for (const side of [-1, 1]) {
            const yo = side * yOff;
            pushQuad(yellowP, yellowU, ax + nx * (yo + yw), az + nz * (yo + yw), ax + nx * (yo - yw), az + nz * (yo - yw), bx + nx * (yo + yw), bz + nz * (yo + yw), bx + nx * (yo - yw), bz + nz * (yo - yw), m.markingY + 0.001, 0, 1, 0, 1);
          }
          if (w >= 8.5) {
            const period = m.dashLength + m.dashGap; const dw = m.dashWidth * 0.5;
            for (const side of [-1, 1]) {
              const lo = side * (hw * 0.52);
              for (let s = 1.2; s + m.dashLength <= len - 1.2; s += period) {
                const sx0 = ax + ux * s; const sz0 = az + uz * s;
                const sx1 = ax + ux * (s + m.dashLength); const sz1 = az + uz * (s + m.dashLength);
                pushQuad(dashP, dashU, sx0 + nx * (lo + dw), sz0 + nz * (lo + dw), sx0 + nx * (lo - dw), sz0 + nz * (lo - dw), sx1 + nx * (lo + dw), sz1 + nz * (lo + dw), sx1 + nx * (lo - dw), sz1 + nz * (lo - dw), m.markingY, 0, 1, 0, 1);
              }
            }
            // Crisp white zebra crosswalk stripes near major road ends / intersections
            if (len >= 12) {
              const cz = 2.0;
              for (let lat = -hw + 0.9; lat <= hw - 0.9; lat += 1.05) {
                const wx0 = ax + ux * cz; const wz0 = az + uz * cz;
                const wx1 = ax + ux * (cz + 2.4); const wz1 = az + uz * (cz + 2.4);
                pushQuad(dashP, dashU, wx0 + nx * (lat + 0.24), wz0 + nz * (lat + 0.24), wx0 + nx * (lat - 0.24), wz0 + nz * (lat - 0.24), wx1 + nx * (lat + 0.24), wz1 + nz * (lat + 0.24), wx1 + nx * (lat - 0.24), wz1 + nz * (lat - 0.24), m.markingY + 0.002, 0, 1, 0, 1);
              }
            }
          }
        }
      }
      dist += len;
    }
  }

  const pushLayer = (p: number[], u: number[], mat: THREE.Material): void => {
    const g = toGeometry(p, u);
    if (g) addMergedLayer(scene, [g], mat);
  };
  pushLayer(footP, footU, mats.footway);
  pushLayer(minorP, minorU, mats.minorRoad);
  pushLayer(majorP, majorU, mats.majorRoad);
  pushLayer(swP, swU, mats.sidewalk);
  pushLayer(curbP, curbU, mats.curb);
  pushLayer(edgeP, edgeU, mats.edgeMarking);
  pushLayer(yellowP, yellowU, mats.doubleYellow);
  pushLayer(dashP, dashU, mats.dashMarking);
}
