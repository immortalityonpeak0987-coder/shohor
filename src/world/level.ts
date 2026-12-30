import * as THREE from 'three';
import { CONFIG } from '../config';
import type { EnvPresetParams } from '../graphics/environment';
import type { GraphicsSettings } from '../graphics/settings';

export interface LightingRig {
  readonly sun: THREE.DirectionalLight;
  readonly hemi: THREE.HemisphereLight;
  readonly updateShadowCenter: (x: number, z: number) => void;
  readonly applyEnvironment: (params: EnvPresetParams, sunDir: Readonly<THREE.Vector3>) => void;
  readonly applyGraphicsSettings: (settings: GraphicsSettings) => void;
}

export function addLighting(scene: THREE.Scene): LightingRig {
  const l = CONFIG.lighting;
  const hemi = new THREE.HemisphereLight(l.hemiSkyColor, l.hemiGroundColor, l.hemiIntensity);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(l.sunColor, l.sunIntensity);
  sun.position.set(l.sunPosition.x, l.sunPosition.y, l.sunPosition.z);
  sun.castShadow = true;
  sun.shadow.mapSize.set(l.shadowMapSize, l.shadowMapSize);
  sun.shadow.camera.left = -l.shadowExtent;
  sun.shadow.camera.right = l.shadowExtent;
  sun.shadow.camera.top = l.shadowExtent;
  sun.shadow.camera.bottom = -l.shadowExtent;
  sun.shadow.camera.near = l.shadowNear;
  sun.shadow.camera.far = l.shadowFar;
  sun.shadow.bias = l.shadowBias;
  sun.shadow.normalBias = l.shadowNormalBias;
  scene.add(sun);
  scene.add(sun.target);

  let sunOffsetX: number = l.sunPosition.x;
  let sunOffsetY: number = l.sunPosition.y;
  let sunOffsetZ: number = l.sunPosition.z;
  let extent: number = l.shadowExtent;
  let mapSize: number = l.shadowMapSize;
  let texelWorld: number = (extent * 2) / mapSize;

  return {
    sun,
    hemi,
    updateShadowCenter: (x: number, z: number) => {
      // Snap shadow frustum center to texel grid to prevent shadow swimming
      const sx = Math.round(x / texelWorld) * texelWorld;
      const sz = Math.round(z / texelWorld) * texelWorld;
      sun.target.position.set(sx, 0, sz);
      sun.position.set(sx + sunOffsetX, sunOffsetY, sz + sunOffsetZ);
    },
    applyEnvironment: (params, sunDir) => {
      const dist = 95;
      sunOffsetX = sunDir.x * dist;
      sunOffsetY = Math.max(22, sunDir.y * dist);
      sunOffsetZ = sunDir.z * dist;
      sun.color.setHex(params.sunColor);
      sun.intensity = params.sunIntensity;
      hemi.color.setHex(params.hemiSky);
      hemi.groundColor.setHex(params.hemiGround);
      hemi.intensity = params.hemiIntensity;
    },
    applyGraphicsSettings: (settings) => {
      extent = settings.shadowExtent;
      mapSize = settings.shadowMapSize;
      texelWorld = (extent * 2) / mapSize;
      sun.castShadow = settings.shadowsEnabled;
      sun.shadow.camera.left = -extent;
      sun.shadow.camera.right = extent;
      sun.shadow.camera.top = extent;
      sun.shadow.camera.bottom = -extent;
      sun.shadow.camera.updateProjectionMatrix();
      if (sun.shadow.mapSize.x !== mapSize) {
        sun.shadow.mapSize.set(mapSize, mapSize);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
      }
    },
  };
}
