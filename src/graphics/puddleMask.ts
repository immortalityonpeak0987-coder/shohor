import * as THREE from 'three';
import { heightToNormalTexture } from './pbrTextures';

function hash2(ix: number, iy: number, period: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  const s = Math.sin(x * 127.1 + y * 311.7 + 19.3) * 43758.5453;
  return s - Math.floor(s);
}

function tileableNoise(x: number, y: number, size: number, cells: number): number {
  const scale = cells / size;
  const gx = x * scale; const gy = y * scale;
  const x0 = Math.floor(gx); const y0 = Math.floor(gy);
  const fx = gx - x0; const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(x0, y0, cells) * (1 - sx) + hash2(x0 + 1, y0, cells) * sx;
  const b = hash2(x0, y0 + 1, cells) * (1 - sx) + hash2(x0 + 1, y0 + 1, cells) * sx;
  return a * (1 - sy) + b * sy;
}

function fbmTile(x: number, y: number, size: number): number {
  return tileableNoise(x, y, size, 3) * 0.52
    + tileableNoise(x, y, size, 6) * 0.3
    + tileableNoise(x, y, size, 12) * 0.18;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

function toTex(canvas: HTMLCanvasElement, aniso: number, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

export interface PuddleRoadMaps {
  readonly map: THREE.CanvasTexture;
  readonly normalMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly clearcoatMap: THREE.CanvasTexture;
  readonly aoMap: THREE.CanvasTexture;
}

/** Generates pixel-aligned asphalt albedo, puddle mask, flat-water normals, roughness & clearcoat maps. */
export function createAsphaltPuddleMaps(
  baseHex: number | string, size: number, aniso: number, wetThreshold = 0.54,
): PuddleRoadMaps {
  const num = typeof baseHex === 'string' ? parseInt(baseHex.replace('#', ''), 16) : baseHex;
  const br = (num >> 16) & 255;
  const bg = (num >> 8) & 255;
  const bb = num & 255;

  const [aC, aCtx] = makeCanvas(size); const aImg = aCtx.createImageData(size, size);
  const [rC, rCtx] = makeCanvas(size); const rImg = rCtx.createImageData(size, size);
  const [cC, cCtx] = makeCanvas(size); const cImg = cCtx.createImageData(size, size);
  const [oC, oCtx] = makeCanvas(size); const oImg = oCtx.createImageData(size, size);
  const h = new Float32Array(size * size);

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x; const p = i * 4;
      const fine = hash2(x, y, size);
      const n = fbmTile(x, y, size);
      // Tire-wear tracks run damp slightly sooner than center crown
      const u = x / size;
      const tireWear = (Math.exp(-((u - 0.28) ** 2) / 0.012) + Math.exp(-((u - 0.72) ** 2) / 0.012)) * 0.08;
      const wetVal = n + tireWear;
      const damp = smoothstep(wetThreshold - 0.14, wetThreshold + 0.02, wetVal);
      const puddle = smoothstep(wetThreshold, wetThreshold + 0.1, wetVal);

      // Sleek charcoal-slate sunset asphalt (subtle glistening moisture, zero muddy black blotches)
      const darkMul = 1.0 - damp * 0.18 - puddle * 0.1;
      const speck = (fine - 0.5) * 14 * (1 - puddle * 0.88);
      aImg.data[p] = Math.min(255, Math.max(0, Math.round(br * darkMul + speck)));
      aImg.data[p + 1] = Math.min(255, Math.max(0, Math.round(bg * darkMul + speck + puddle * 6)));
      aImg.data[p + 2] = Math.min(255, Math.max(0, Math.round(bb * darkMul + speck + puddle * 14)));
      aImg.data[p + 3] = 255;

      // Dry aggregate is tactile; puddles are smooth sunset-sky mirrors
      const dryH = fine * 0.45 + tileableNoise(x, y, size, 16) * 0.55;
      h[i] = dryH * (1 - puddle * 0.94) + 0.5 * puddle * 0.94;

      const rough = Math.round((0.78 * (1 - damp) + 0.34 * damp * (1 - puddle) + 0.04 * puddle + (fine - 0.5) * 0.06 * (1 - puddle)) * 255);
      const rv = Math.min(255, Math.max(6, rough));
      rImg.data[p] = rv; rImg.data[p + 1] = rv; rImg.data[p + 2] = rv; rImg.data[p + 3] = 255;

      const coat = Math.min(255, Math.max(0, Math.round((0.12 + damp * 0.32 + puddle * 0.56) * 255)));
      cImg.data[p] = coat; cImg.data[p + 1] = coat; cImg.data[p + 2] = coat; cImg.data[p + 3] = 255;

      const ao = Math.min(255, Math.max(0, Math.round((0.76 + dryH * 0.24 * (1 - puddle) + 0.22 * puddle) * 255)));
      oImg.data[p] = ao; oImg.data[p + 1] = ao; oImg.data[p + 2] = ao; oImg.data[p + 3] = 255;
    }
  }
  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  cCtx.putImageData(cImg, 0, 0);
  oCtx.putImageData(oImg, 0, 0);

  return {
    map: toTex(aC, aniso, true),
    normalMap: heightToNormalTexture(h, size, 2.4, aniso),
    roughnessMap: toTex(rC, aniso, false),
    clearcoatMap: toTex(cC, aniso, false),
    aoMap: toTex(oC, aniso, false),
  };
}

/** Generates a soft organic irregular puddle shoreline mask for planar Reflector patches. */
export function createPuddleShapeMaskTexture(size = 128, seed = 0): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x / size - 0.5) * 2; const dy = (y / size - 0.5) * 2;
      const dist = Math.hypot(dx, dy);
      const warp = (tileableNoise(x + seed * 17, y + seed * 31, size, 4) - 0.5) * 0.42
        + (tileableNoise(x + seed * 9, y + seed * 13, size, 8) - 0.5) * 0.22;
      const alpha = Math.round((1 - smoothstep(0.42, 0.92, dist + warp)) * 255);
      const p = (y * size + x) * 4;
      img.data[p] = alpha; img.data[p + 1] = alpha; img.data[p + 2] = alpha; img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}
