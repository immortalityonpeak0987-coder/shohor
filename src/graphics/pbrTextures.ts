import * as THREE from 'three';

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

function toLinearTex(canvas: HTMLCanvasElement, aniso: number, rx = 1, ry = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = aniso;
  return tex;
}

/** Converts a normalized [0..1] scalar heightfield into a tangent-space normal map. */
export function heightToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  aniso: number,
  rx = 1,
  ry = 1,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x: number, y: number): number =>
    height[((y + size) % size) * size + ((x + size) % size)];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      d[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toLinearTex(canvas, aniso, rx, ry);
}

function fieldToGrayTexture(
  field: Float32Array,
  size: number,
  aniso: number,
  rx = 1,
  ry = 1,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i += 1) {
    const v = Math.min(255, Math.max(0, Math.round(field[i] * 255)));
    const p = i * 4;
    d[p] = v; d[p + 1] = v; d[p + 2] = v; d[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return toLinearTex(canvas, aniso, rx, ry);
}

export interface PbrMapSet {
  readonly normalMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly aoMap: THREE.CanvasTexture;
  readonly displacementMap?: THREE.CanvasTexture;
}

function smoothPatch(x: number, y: number, size: number, cell: number): number {
  const gx = (x / cell); const gy = (y / cell);
  const x0 = Math.floor(gx); const y0 = Math.floor(gy);
  const fx = gx - x0; const fy = gy - y0;
  const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
  const period = Math.max(1, Math.floor(size / cell));
  const v = (ix: number, iy: number): number => hash(((iy % period + period) % period) * 37.3 + ((ix % period + period) % period) * 19.1);
  const a = v(x0, y0) * (1 - sx) + v(x0 + 1, y0) * sx;
  const b = v(x0, y0 + 1) * (1 - sx) + v(x0 + 1, y0 + 1) * sx;
  return a * (1 - sy) + b * sy;
}

export function createAsphaltPbrMaps(size: number, aniso: number, wetBias = 0): PbrMapSet {
  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);
  const ao = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const u = x / size;
      const fine = hash(i * 0.37);
      const patch = smoothPatch(x, y, size, 16) * 0.7 + smoothPatch(x, y, size, 8) * 0.3;
      h[i] = fine * 0.45 + patch * 0.55;
      const track = Math.abs(u - 0.27) < 0.08 || Math.abs(u - 0.73) < 0.08 ? -0.18 : 0;
      const puddle = Math.max(0, (patch - 0.52) * 2.4);
      r[i] = Math.min(0.98, Math.max(0.08, 0.88 + (fine - 0.5) * 0.16 + track - puddle * 0.65 * wetBias));
      ao[i] = Math.min(1, 0.78 + h[i] * 0.22);
    }
  }
  return {
    normalMap: heightToNormalTexture(h, size, 2.2, aniso),
    roughnessMap: fieldToGrayTexture(r, size, aniso),
    aoMap: fieldToGrayTexture(ao, size, aniso),
  };
}

export function createSidewalkPbrMaps(size: number, aniso: number): PbrMapSet {
  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);
  const ao = new Float32Array(size * size);
  const step = size / 4;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const gx = x % step; const gy = y % step;
      const seam = gx < 2 || gy < 2 || gx > step - 2 || gy > step - 2;
      const n = hash(i * 0.51);
      h[i] = seam ? 0.12 : 0.72 + n * 0.28;
      r[i] = seam ? 0.96 : 0.82 + (n - 0.5) * 0.16;
      ao[i] = seam ? 0.52 : 0.92 + n * 0.08;
    }
  }
  return {
    normalMap: heightToNormalTexture(h, size, 2.6, aniso),
    roughnessMap: fieldToGrayTexture(r, size, aniso),
    aoMap: fieldToGrayTexture(ao, size, aniso),
  };
}

export function createFacadePbrMaps(size: number, aniso: number): PbrMapSet {
  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);
  const ao = new Float32Array(size * size);
  const floors = 4; const bays = 3;
  const fH = size / floors; const bW = size / bays;
  for (let y = 0; y < size; y += 1) {
    const fy = y % fH;
    const isCornice = fy < 6;
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const bx = x % bW;
      const winW = bW * 0.33; const wx0 = (bW - winW) * 0.5;
      const isWin = bx >= wx0 && bx <= wx0 + winW && fy >= fH * 0.25 && fy <= fH * 0.84;
      const isSill = bx >= wx0 - 9 && bx <= wx0 + winW + 9 && fy > fH * 0.82 && fy < fH * 0.9;
      const n = hash(i * 0.29);
      h[i] = isCornice ? 0.96 : isSill ? 0.92 : isWin ? 0.18 : 0.62 + n * 0.14;
      r[i] = isWin ? 0.12 : isCornice ? 0.78 : 0.88 + (n - 0.5) * 0.1;
      ao[i] = isWin ? 0.62 : fy >= 6 && fy < 11 ? 0.68 : 0.94 + n * 0.06;
    }
  }
  return {
    normalMap: heightToNormalTexture(h, size, 2.4, aniso),
    roughnessMap: fieldToGrayTexture(r, size, aniso),
    aoMap: fieldToGrayTexture(ao, size, aniso),
  };
}

export function createGroundPbrMaps(size: number, aniso: number, rx: number, ry: number): PbrMapSet {
  const h = new Float32Array(size * size);
  const r = new Float32Array(size * size);
  const ao = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      const coarse = hash(Math.floor(x / 12) * 13.7 + Math.floor(y / 12) * 29.3);
      const fine = hash(i * 0.43);
      h[i] = coarse * 0.65 + fine * 0.35;
      r[i] = 0.88 + (fine - 0.5) * 0.14;
      ao[i] = 0.84 + h[i] * 0.16;
    }
  }
  return {
    normalMap: heightToNormalTexture(h, size, 1.8, aniso, rx, ry),
    roughnessMap: fieldToGrayTexture(r, size, aniso, rx, ry),
    aoMap: fieldToGrayTexture(ao, size, aniso, rx, ry),
    displacementMap: fieldToGrayTexture(h, size, aniso, rx, ry),
  };
}
