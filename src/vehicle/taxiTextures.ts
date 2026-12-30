import * as THREE from 'three';

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export interface TaxiTextureSet {
  readonly paintMap: THREE.CanvasTexture;
  readonly paintRough: THREE.CanvasTexture;
  readonly tireNormal: THREE.CanvasTexture;
  readonly roofSign: THREE.CanvasTexture;
  readonly plate: THREE.CanvasTexture;
  readonly dashGauges: THREE.CanvasTexture;
  readonly dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

export function createTaxiTextures(baseColorHex: number): TaxiTextureSet {
  // Weathered Kolkata yellow paint with subtle lower-body road dust & micro-imperfections
  const [pc, pctx] = makeCanvas(256, 256);
  // Direct sRGB byte extraction (avoids THREE.Color linear->sRGB double-gamma that turned yellow peach!)
  const r0 = (baseColorHex >> 16) & 255;
  const g0 = (baseColorHex >> 8) & 255;
  const b0 = baseColorHex & 255;
  const pGrad = pctx.createLinearGradient(0, 0, 0, 256);
  pGrad.addColorStop(0.0, `rgb(${Math.min(255, r0 + 10)},${Math.min(255, g0 + 8)},${b0})`);
  pGrad.addColorStop(0.75, `rgb(${r0},${g0},${b0})`);
  pGrad.addColorStop(1.0, `rgb(${Math.round(r0 * 0.84)},${Math.round(g0 * 0.8)},${Math.round(b0 * 0.7 + 16)})`);
  pctx.fillStyle = pGrad;
  pctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i += 1) {
    const x = hash(i * 3.1) * 256;
    const y = hash(i * 7.3) * 256;
    pctx.fillStyle = hash(i * 11.7) > 0.5 ? 'rgba(255,255,245,0.05)' : 'rgba(80,62,38,0.06)';
    pctx.fillRect(x, y, 2 + hash(i * 1.9) * 3, 1 + hash(i * 2.7) * 2);
  }
  const paintMap = new THREE.CanvasTexture(pc);
  paintMap.colorSpace = THREE.SRGBColorSpace;
  paintMap.wrapS = paintMap.wrapT = THREE.RepeatWrapping;

  const [rc, rctx] = makeCanvas(128, 128);
  const rGrad = rctx.createLinearGradient(0, 0, 0, 128);
  rGrad.addColorStop(0, '#363636');
  rGrad.addColorStop(0.72, '#4a4a4a');
  rGrad.addColorStop(1, '#9c9c9c');
  rctx.fillStyle = rGrad;
  rctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 600; i += 1) {
    const v = 52 + Math.floor(hash(i * 5.1) * 38);
    rctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    rctx.fillRect(hash(i * 2.3) * 128, hash(i * 4.7) * 128, 2, 2);
  }
  const paintRough = new THREE.CanvasTexture(rc);
  paintRough.colorSpace = THREE.NoColorSpace;
  paintRough.wrapS = paintRough.wrapT = THREE.RepeatWrapping;

  // Tire tread normal map
  const [tc, tctx] = makeCanvas(128, 128);
  tctx.fillStyle = 'rgb(128,128,255)';
  tctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) {
    tctx.fillStyle = 'rgb(128,70,220)';
    tctx.fillRect(0, y, 128, 4);
    tctx.fillStyle = 'rgb(128,185,220)';
    tctx.fillRect(0, y + 8, 128, 3);
  }
  tctx.fillStyle = 'rgb(70,128,220)';
  tctx.fillRect(40, 0, 4, 128);
  tctx.fillRect(84, 0, 4, 128);
  const tireNormal = new THREE.CanvasTexture(tc);
  tireNormal.colorSpace = THREE.NoColorSpace;
  tireNormal.wrapS = tireNormal.wrapT = THREE.RepeatWrapping;
  tireNormal.repeat.set(3, 1);

  // Classic unbranded roof TAXI dome sign
  const [sc, sctx] = makeCanvas(128, 48);
  sctx.fillStyle = '#fff5cf';
  sctx.fillRect(0, 0, 128, 48);
  sctx.strokeStyle = '#1e1e1e';
  sctx.lineWidth = 4;
  sctx.strokeRect(2, 2, 124, 44);
  sctx.fillStyle = '#181818';
  sctx.font = 'bold 28px sans-serif';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillText('TAXI', 64, 25);
  const roofSign = new THREE.CanvasTexture(sc);
  roofSign.colorSpace = THREE.SRGBColorSpace;

  // Generic yellow commercial plate (no real reg number/brand)
  const [plc, plctx] = makeCanvas(128, 36);
  plctx.fillStyle = '#f2bf26';
  plctx.fillRect(0, 0, 128, 36);
  plctx.strokeStyle = '#111';
  plctx.lineWidth = 3;
  plctx.strokeRect(2, 2, 124, 32);
  plctx.fillStyle = '#111';
  plctx.font = 'bold 17px monospace';
  plctx.textAlign = 'center';
  plctx.textBaseline = 'middle';
  plctx.fillText('WB 04 0000', 64, 19);
  const plate = new THREE.CanvasTexture(plc);
  plate.colorSpace = THREE.SRGBColorSpace;

  // Dashboard instrument gauges
  const [dc, dctx] = makeCanvas(128, 48);
  dctx.fillStyle = '#16181c';
  dctx.fillRect(0, 0, 128, 48);
  for (const gx of [34, 64, 94]) {
    dctx.strokeStyle = '#cbd5e1';
    dctx.lineWidth = 2;
    dctx.beginPath(); dctx.arc(gx, 24, 13, 0, Math.PI * 2); dctx.stroke();
    dctx.strokeStyle = '#f43f5e';
    dctx.beginPath(); dctx.moveTo(gx, 24); dctx.lineTo(gx + 7, 17); dctx.stroke();
  }
  const dashGauges = new THREE.CanvasTexture(dc);
  dashGauges.colorSpace = THREE.SRGBColorSpace;

  return {
    paintMap, paintRough, tireNormal, roofSign, plate, dashGauges,
    dispose: () => {
      paintMap.dispose(); paintRough.dispose(); tireNormal.dispose();
      roofSign.dispose(); plate.dispose(); dashGauges.dispose();
    },
  };
}
