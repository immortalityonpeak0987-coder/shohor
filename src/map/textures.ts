import * as THREE from 'three';

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [canvas, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  return tex;
}

export function createAsphaltTexture(baseHex: string, grain = 20): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (hash(i * 0.25) - 0.5) * grain;
    const coarse = (hash(Math.floor(i / 64) * 3.1) - 0.5) * 8;
    const delta = n + coarse;
    d[i] = Math.min(255, Math.max(0, d[i] + delta));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + delta));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + delta));
  }
  ctx.putImageData(img, 0, 0);

  // Subtle tire wear bands
  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  ctx.fillRect(size * 0.2, 0, size * 0.14, size);
  ctx.fillRect(size * 0.66, 0, size * 0.14, size);
  return finalizeTexture(canvas, 1, 1);
}

export function createSidewalkTexture(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#9c907b';
  ctx.fillRect(0, 0, size, size);

  // Warm weathered Kolkata paving slabs (no snowy grey!)
  const cells = 4;
  const step = size / cells;
  for (let r = 0; r < cells; r += 1) {
    for (let c = 0; c < cells; c += 1) {
      const shade = Math.floor((hash(r * 13 + c * 7) - 0.5) * 18);
      ctx.fillStyle = `rgb(${164 + shade},${150 + shade},${128 + shade})`;
      ctx.fillRect(c * step + 1, r * step + 1, step - 2, step - 2);
    }
  }
  ctx.strokeStyle = 'rgba(70,66,60,0.38)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= cells; i += 1) {
    ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(size, i * step); ctx.stroke();
  }
  return finalizeTexture(canvas, 1, 1);
}

export function createGroundTexture(repeatX: number, repeatY: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = '#b49f80';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i += 1) {
    const x = hash(i * 1.7) * size;
    const y = hash(i * 2.9 + 5) * size;
    const r = 1 + hash(i * 4.3) * 4;
    const v = 166 + Math.floor((hash(i * 6.1) - 0.5) * 34);
    ctx.fillStyle = `rgba(${v},${v - 18},${v - 42},0.28)`;
    ctx.fillRect(x, y, r, r);
  }
  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createFacadeTexture(wallHex: string, trimHex: string, shutterHex: string): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle plaster weathering grain
  for (let i = 0; i < 650; i += 1) {
    const x = hash(i * 3.3) * size;
    const y = hash(i * 5.7) * size;
    const w = 2 + hash(i * 7.1) * 6;
    ctx.fillStyle = hash(i * 9.2) > 0.5 ? 'rgba(255,250,240,0.08)' : 'rgba(60,45,30,0.08)';
    ctx.fillRect(x, y, w, 2 + hash(i * 2.1) * 6);
  }

  // 4 floors x 3 bays (matches facadeTileWidth=12m, facadeTileHeight=12.8m => 3.2m/floor)
  const floors = 4;
  const bays = 3;
  const floorH = size / floors;
  const bayW = size / bays;

  for (let f = 0; f < floors; f += 1) {
    const fy = f * floorH;
    // Floor cornice / ledge band
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, fy, size, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(0, fy + 5, size, 3);

    for (let b = 0; b < bays; b += 1) {
      const bx = b * bayW;
      const winW = 28;
      const winH = 38;
      const wx = bx + (bayW - winW) * 0.5;
      const wy = fy + 16;

      // Subtle balcony / sill shadow below upper-floor windows
      if (f < floors - 1) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(wx - 8, wy + winH + 2, winW + 16, 4);
        ctx.fillStyle = trimHex;
        ctx.fillRect(wx - 9, wy + winH - 2, winW + 18, 4);
      }

      // Recessed dark window glass
      ctx.fillStyle = '#222b35';
      ctx.fillRect(wx, wy, winW, winH);
      // Warm glass reflection highlight
      ctx.fillStyle = 'rgba(195,215,235,0.22)';
      ctx.fillRect(wx + 2, wy + 2, winW * 0.45, winH * 0.4);

      // Louvered Kolkata colonial shutters
      ctx.fillStyle = shutterHex;
      ctx.fillRect(wx - 9, wy, 8, winH);
      ctx.fillRect(wx + winW + 1, wy, 8, winH);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      for (let sy = wy + 4; sy < wy + winH - 2; sy += 5) {
        ctx.fillRect(wx - 8, sy, 6, 1.5);
        ctx.fillRect(wx + winW + 2, sy, 6, 1.5);
      }
      // Window frame & mullions
      ctx.strokeStyle = trimHex;
      ctx.lineWidth = 2;
      ctx.strokeRect(wx, wy, winW, winH);
      ctx.beginPath();
      ctx.moveTo(wx + winW * 0.5, wy);
      ctx.lineTo(wx + winW * 0.5, wy + winH);
      ctx.stroke();
    }
  }

  return finalizeTexture(canvas, 1, 1);
}

export function createRoofTexture(baseHex: string): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 400; i += 1) {
    const x = hash(i * 4.1) * size;
    const y = hash(i * 2.3 + 9) * size;
    ctx.fillStyle = hash(i * 8.4) > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.06)';
    ctx.fillRect(x, y, 3 + hash(i * 1.9) * 8, 3 + hash(i * 3.7) * 8);
  }
  return finalizeTexture(canvas, 1, 1);
}
