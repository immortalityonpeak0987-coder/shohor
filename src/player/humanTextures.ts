import * as THREE from 'three';

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  return [c, ctx];
}

export interface HumanMaterials {
  readonly skin: THREE.MeshPhysicalMaterial;
  readonly hair: THREE.MeshStandardMaterial;
  readonly shirt: THREE.MeshStandardMaterial;
  readonly trousers: THREE.MeshStandardMaterial;
  readonly belt: THREE.MeshStandardMaterial;
  readonly shoe: THREE.MeshStandardMaterial;
  readonly sole: THREE.MeshStandardMaterial;
  readonly sclera: THREE.MeshStandardMaterial;
  readonly iris: THREE.MeshStandardMaterial;
  readonly lip: THREE.MeshStandardMaterial;
  readonly list: THREE.Material[];
  readonly dispose: () => void;
}

function createFabricNormal(size: number, weaveScale: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      const wx = Math.sin((x / size) * Math.PI * 2 * weaveScale);
      const wy = Math.sin((y / size) * Math.PI * 2 * weaveScale);
      d[i] = Math.round(128 + wx * 28);
      d[i + 1] = Math.round(128 + wy * 28);
      d[i + 2] = 242;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
}

function createShirtMap(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128);
  ctx.fillStyle = '#3c6382';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 800; i += 1) {
    const shade = hash(i * 3.7) > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    ctx.fillStyle = shade;
    ctx.fillRect(hash(i * 1.9) * 128, hash(i * 5.3) * 128, 3, 2);
  }
  // Subtle stitched shirt placket line
  ctx.fillStyle = 'rgba(20,35,50,0.28)';
  ctx.fillRect(62, 0, 4, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createSkinRoughness(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64);
  ctx.fillStyle = '#9a9a9a';
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 600; i += 1) {
    const v = 132 + Math.floor(hash(i * 7.1) * 44);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(hash(i * 2.1) * 64, hash(i * 4.9) * 64, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export function createHumanMaterials(): HumanMaterials {
  const skinRough = createSkinRoughness();
  const shirtMap = createShirtMap();
  const shirtNorm = createFabricNormal(64, 16);
  const pantsNorm = createFabricNormal(64, 12);

  // Subtle subsurface-like sheen on warm South Asian skin tone
  const skin = new THREE.MeshPhysicalMaterial({
    color: 0xb9825a, roughness: 1.0, roughnessMap: skinRough,
    metalness: 0.0, sheen: 0.25, sheenRoughness: 0.75, sheenColor: new THREE.Color(0xdba07c),
  });
  const hair = new THREE.MeshStandardMaterial({ color: 0x1b1613, roughness: 0.68, metalness: 0.05 });
  const shirt = new THREE.MeshStandardMaterial({ map: shirtMap, normalMap: shirtNorm, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.88, metalness: 0.0 });
  const trousers = new THREE.MeshStandardMaterial({ color: 0x2a3038, normalMap: pantsNorm, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.9, metalness: 0.0 });
  const belt = new THREE.MeshPhysicalMaterial({ color: 0x2a1f18, roughness: 0.38, metalness: 0.12, clearcoat: 0.65, clearcoatRoughness: 0.2 });
  const shoe = new THREE.MeshPhysicalMaterial({ color: 0x2b2928, roughness: 0.4, metalness: 0.08, clearcoat: 0.75, clearcoatRoughness: 0.18 });
  const sole = new THREE.MeshStandardMaterial({ color: 0xd8d5ce, roughness: 0.85, metalness: 0.0 });
  const sclera = new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.18, metalness: 0.0 });
  const iris = new THREE.MeshPhysicalMaterial({ color: 0x1c1410, roughness: 0.06, metalness: 0.1, clearcoat: 1.0, clearcoatRoughness: 0.02 });
  const lip = new THREE.MeshStandardMaterial({ color: 0x8f5646, roughness: 0.58, metalness: 0.0 });

  const list: THREE.Material[] = [skin, hair, shirt, trousers, belt, shoe, sole, sclera, iris, lip];
  return {
    skin, hair, shirt, trousers, belt, shoe, sole, sclera, iris, lip, list,
    dispose: () => {
      skinRough.dispose(); shirtMap.dispose(); shirtNorm.dispose(); pantsNorm.dispose();
      for (const m of list) m.dispose();
    },
  };
}
