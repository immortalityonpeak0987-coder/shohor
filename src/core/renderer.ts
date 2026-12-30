import * as THREE from 'three';
import { CONFIG } from '../config';
import type { GraphicsSettings } from '../graphics/settings';

export interface RendererContext {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly render: () => void;
  readonly applySettings: (settings: GraphicsSettings) => void;
  readonly dispose: () => void;
}

export function createRenderer(): RendererContext {
  let maxPixelRatio = 2;

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = CONFIG.lighting.exposure;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(CONFIG.world.skyColor);
  scene.fog = new THREE.Fog(
    CONFIG.world.skyColor,
    CONFIG.world.fogNear,
    CONFIG.world.fogFar,
  );

  const camera = new THREE.PerspectiveCamera(
    CONFIG.camera.fov,
    window.innerWidth / window.innerHeight,
    CONFIG.camera.near,
    CONFIG.camera.far,
  );

  const onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio));
    renderer.setSize(w, h);
  };

  window.addEventListener('resize', onResize);

  return {
    renderer,
    scene,
    camera,
    render: () => {
      renderer.render(scene, camera);
    },
    applySettings: (settings: GraphicsSettings) => {
      maxPixelRatio = settings.maxPixelRatio;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio));
      renderer.shadowMap.enabled = settings.shadowsEnabled;
      renderer.toneMappingExposure = settings.exposure;
    },
    dispose: () => {
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
