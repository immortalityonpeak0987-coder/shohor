import * as THREE from 'three';
import type { TileBuilding } from './types';

function createGradientAoTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0.0, 'rgba(10,12,18,0.0)');
    grad.addColorStop(0.55, 'rgba(10,12,18,0.16)');
    grad.addColorStop(1.0, 'rgba(8,10,14,0.48)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Single-draw-call contact AO gradient skirts hugging the base of all OSM buildings. */
export function buildBuildingContactAO(scene: THREE.Scene, buildings: readonly TileBuilding[]): void {
  const pos: number[] = [];
  const uv: number[] = [];
  const skirtH = 1.6;
  const outOff = 0.04;

  for (let i = 0; i < buildings.length; i += 1) {
    const ring = buildings[i].outer;
    if (ring.length < 3) continue;
    for (let k = 0; k < ring.length; k += 1) {
      const [ax, az] = ring[k];
      const [bx, bz] = ring[(k + 1) % ring.length];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.4) continue;
      // Offset slightly outward on both normals (DoubleSide catches either winding cleanly)
      const nx = (dz / len) * outOff;
      const nz = (-dx / len) * outOff;
      const ax0 = ax + nx; const az0 = az + nz;
      const bx0 = bx + nx; const bz0 = bz + nz;
      pos.push(
        ax0, 0.098, az0, bx0, 0.098, bz0, bx0, skirtH, bz0,
        ax0, 0.098, az0, bx0, skirtH, bz0, ax0, skirtH, az0,
      );
      uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
  }

  if (pos.length === 0) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));

  const mat = new THREE.MeshBasicMaterial({
    map: createGradientAoTexture(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  scene.add(new THREE.Mesh(geo, mat));
}
