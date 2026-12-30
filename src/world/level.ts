import * as THREE from 'three';
import { CONFIG } from '../config';

export interface LightingRig {
  readonly sun: THREE.DirectionalLight;
  readonly updateShadowCenter: (x: number, z: number) => void;
}

export function addLighting(scene: THREE.Scene): LightingRig {
  const l = CONFIG.lighting;
  const hemi = new THREE.HemisphereLight(
    l.hemiSkyColor,
    l.hemiGroundColor,
    l.hemiIntensity,
  );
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

  return {
    sun,
    updateShadowCenter: (x: number, z: number) => {
      sun.target.position.set(x, 0, z);
      sun.position.set(x + l.sunPosition.x, l.sunPosition.y, z + l.sunPosition.z);
    },
  };
}
