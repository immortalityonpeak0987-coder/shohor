import * as THREE from 'three';
import { CONFIG } from '../config';
import {
  createFacadeTexture,
  createGroundTexture,
  createRoofTexture,
  createSidewalkTexture,
} from '../map/textures';
import {
  createAsphaltPbrMaps,
  createFacadePbrMaps,
  createGroundPbrMaps,
  createSidewalkPbrMaps,
} from './pbrTextures';
import { createAsphaltPuddleMaps } from './puddleMask';
import type { GraphicsSettings } from './settings';

export class MaterialLibrary {
  private readonly textures: THREE.Texture[] = [];
  private readonly materials: THREE.Material[] = [];

  public readonly taxiPaint: THREE.MeshPhysicalMaterial;
  public readonly taxiGlass: THREE.MeshPhysicalMaterial;
  public readonly taxiTrim: THREE.MeshPhysicalMaterial;
  public readonly taxiTire: THREE.MeshStandardMaterial;
  public readonly taxiHub: THREE.MeshPhysicalMaterial;
  public readonly taxiHeadlight: THREE.MeshStandardMaterial;
  public readonly taxiTaillight: THREE.MeshStandardMaterial;

  public readonly majorRoad: THREE.MeshPhysicalMaterial;
  public readonly minorRoad: THREE.MeshPhysicalMaterial;
  public readonly footway: THREE.MeshStandardMaterial;
  public readonly sidewalk: THREE.MeshPhysicalMaterial;
  public readonly curb: THREE.MeshStandardMaterial;
  public readonly dashMarking: THREE.MeshPhysicalMaterial;
  public readonly doubleYellow: THREE.MeshPhysicalMaterial;
  public readonly edgeMarking: THREE.MeshPhysicalMaterial;
  public readonly roof: THREE.MeshStandardMaterial;
  public readonly cornice: THREE.MeshStandardMaterial;
  public readonly facadeMaterials: THREE.MeshPhysicalMaterial[] = [];

  private readonly settings: GraphicsSettings;

  constructor(settings: GraphicsSettings) {
    this.settings = settings;
    const t = CONFIG.taxi;
    const m = CONFIG.map;
    const sz = Math.min(256, settings.textureSize);
    const aniso = settings.anisotropy;

    const prCanvas = document.createElement('canvas');
    prCanvas.width = 64; prCanvas.height = 64;
    const prCtx = prCanvas.getContext('2d');
    if (prCtx) for (let i = 0; i < 4096; i += 1) {
      const v = 38 + Math.floor((((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1 * 42);
      prCtx.fillStyle = `rgb(${v},${v},${v})`; prCtx.fillRect(i % 64, (i / 64) | 0, 1, 1);
    }
    const paintRough = this.regTex(new THREE.CanvasTexture(prCanvas));
    paintRough.colorSpace = THREE.NoColorSpace; paintRough.wrapS = paintRough.wrapT = THREE.RepeatWrapping; paintRough.repeat.set(4, 4);
    this.taxiPaint = this.regMat(new THREE.MeshPhysicalMaterial({ color: t.bodyColor, roughness: 1.0, roughnessMap: paintRough, metalness: 0.28, clearcoat: 1.0, clearcoatRoughness: 0.08, reflectivity: 1.0, envMapIntensity: 1.6 }));
    this.taxiGlass = this.regMat(new THREE.MeshPhysicalMaterial({ color: t.windowColor, roughness: 0.05, metalness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.03, ior: 1.52, reflectivity: 1.0, envMapIntensity: 1.6 }));
    this.taxiTrim = this.regMat(new THREE.MeshPhysicalMaterial({ color: t.trimColor, roughness: 0.52, metalness: 0.25, clearcoat: 0.55, clearcoatRoughness: 0.28 }));
    this.taxiTire = this.regMat(new THREE.MeshStandardMaterial({ color: t.tireColor, roughness: 0.9, metalness: 0.02 }));
    this.taxiHub = this.regMat(new THREE.MeshPhysicalMaterial({ color: t.hubColor, roughness: 0.22, metalness: 0.86, clearcoat: 1.0, clearcoatRoughness: 0.06 }));
    this.taxiHeadlight = this.regMat(new THREE.MeshStandardMaterial({ color: t.headlightColor, emissive: t.headlightColor, emissiveIntensity: 1.8 }));
    this.taxiTaillight = this.regMat(new THREE.MeshStandardMaterial({ color: t.taillightColor, emissive: 0xff2828, emissiveIntensity: 1.65 }));

    const majorPuddle = createAsphaltPuddleMaps(m.majorRoadColor, sz, aniso, 0.52);
    this.regTex(majorPuddle.map, majorPuddle.normalMap, majorPuddle.roughnessMap, majorPuddle.clearcoatMap, majorPuddle.aoMap);
    this.majorRoad = this.regMat(new THREE.MeshPhysicalMaterial({
      map: majorPuddle.map,
      normalMap: majorPuddle.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: majorPuddle.roughnessMap,
      aoMap: majorPuddle.aoMap,
      aoMapIntensity: 0.72,
      clearcoat: 1.0,
      clearcoatMap: majorPuddle.clearcoatMap,
      clearcoatRoughness: 0.04,
      clearcoatRoughnessMap: majorPuddle.roughnessMap,
      envMapIntensity: 1.55,
      roughness: 1.0,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }));

    const minorPuddle = createAsphaltPuddleMaps(m.minorRoadColor, sz, aniso, 0.59);
    this.regTex(minorPuddle.map, minorPuddle.normalMap, minorPuddle.roughnessMap, minorPuddle.clearcoatMap, minorPuddle.aoMap);
    this.minorRoad = this.regMat(new THREE.MeshPhysicalMaterial({
      map: minorPuddle.map,
      normalMap: minorPuddle.normalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: minorPuddle.roughnessMap,
      aoMap: minorPuddle.aoMap,
      aoMapIntensity: 0.8,
      clearcoat: 0.9,
      clearcoatMap: minorPuddle.clearcoatMap,
      clearcoatRoughness: 0.06,
      clearcoatRoughnessMap: minorPuddle.roughnessMap,
      envMapIntensity: 1.3,
      roughness: 1.0,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }));

    const swMap = this.regTex(createSidewalkTexture());
    const swPbr = createSidewalkPbrMaps(Math.min(128, sz), aniso);
    this.regTex(swPbr.normalMap, swPbr.roughnessMap, swPbr.aoMap);
    this.sidewalk = this.regMat(new THREE.MeshPhysicalMaterial({
      map: swMap,
      normalMap: swPbr.normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughnessMap: swPbr.roughnessMap,
      aoMap: swPbr.aoMap,
      aoMapIntensity: 0.85,
      clearcoat: 0.52,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.25,
      roughness: 0.88,
    }));

    this.footway = this.regMat(new THREE.MeshStandardMaterial({ color: m.footwayColor, roughness: 0.94 }));
    this.curb = this.regMat(new THREE.MeshStandardMaterial({ color: m.curbColor, roughness: 0.85 }));
    this.edgeMarking = this.regMat(new THREE.MeshPhysicalMaterial({ color: m.edgeMarkingColor, roughness: 0.58, clearcoat: 0.55, clearcoatRoughness: 0.24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.dashMarking = this.regMat(new THREE.MeshPhysicalMaterial({ color: m.markingColor, roughness: 0.55, clearcoat: 0.55, clearcoatRoughness: 0.24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.doubleYellow = this.regMat(new THREE.MeshPhysicalMaterial({ color: m.doubleYellowColor, roughness: 0.48, clearcoat: 0.7, clearcoatRoughness: 0.18, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));

    const roofMap = this.regTex(createRoofTexture(m.roofColor));
    const roofPbr = createAsphaltPbrMaps(Math.min(128, sz), aniso, 0.25);
    this.regTex(roofPbr.normalMap, roofPbr.roughnessMap, roofPbr.aoMap);
    this.roof = this.regMat(new THREE.MeshStandardMaterial({ map: roofMap, roughnessMap: roofPbr.roughnessMap, aoMap: roofPbr.aoMap, aoMapIntensity: 0.65, roughness: 1.0 }));
    this.cornice = this.regMat(new THREE.MeshStandardMaterial({ color: m.corniceColor, roughness: 0.88 }));

    const facadePbr = createFacadePbrMaps(sz, aniso);
    this.regTex(facadePbr.normalMap, facadePbr.roughnessMap, facadePbr.aoMap);
    for (const pal of m.buildingPalette) {
      const map = this.regTex(createFacadeTexture(pal.wall, pal.trim, pal.shutter));
      map.anisotropy = aniso;
      this.facadeMaterials.push(this.regMat(new THREE.MeshPhysicalMaterial({
        map,
        normalMap: facadePbr.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: facadePbr.roughnessMap,
        aoMap: facadePbr.aoMap,
        aoMapIntensity: 0.95,
        clearcoat: 0.45,
        clearcoatRoughness: 0.2,
        clearcoatRoughnessMap: facadePbr.roughnessMap,
        roughness: 1.0,
        metalness: 0.04,
      })));
    }
  }

  public createGroundMaterial(rx: number, ry: number): THREE.MeshStandardMaterial {
    const map = this.regTex(createGroundTexture(rx, ry));
    map.anisotropy = this.settings.anisotropy;
    const pbr = createGroundPbrMaps(Math.min(128, this.settings.textureSize), this.settings.anisotropy, rx, ry);
    this.regTex(pbr.normalMap, pbr.roughnessMap, pbr.aoMap);
    if (pbr.displacementMap) this.regTex(pbr.displacementMap);
    return this.regMat(new THREE.MeshStandardMaterial({
      map,
      normalMap: pbr.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: pbr.roughnessMap,
      aoMap: pbr.aoMap,
      aoMapIntensity: 0.75,
      displacementMap: pbr.displacementMap,
      displacementScale: 0.16,
      displacementBias: -0.2,
      roughness: 1.0,
      metalness: 0.0,
    }));
  }

  public dispose(): void {
    for (const t of this.textures) t.dispose();
    for (const m of this.materials) m.dispose();
  }

  private regTex<T extends THREE.Texture>(...items: T[]): T {
    for (const t of items) this.textures.push(t);
    return items[0];
  }

  private regMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }
}
