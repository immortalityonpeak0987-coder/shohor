import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface LoadedGlbCharacter {
  readonly root: THREE.Group;
  readonly mixer: THREE.AnimationMixer;
  readonly actions: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    run?: THREE.AnimationAction;
    jump?: THREE.AnimationAction;
    sit?: THREE.AnimationAction;
  };
  readonly update: (dt: number, speed: number, grounded: boolean, seated: boolean) => void;
}

const loader = new GLTFLoader();

async function assetExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

function findAction(
  mixer: THREE.AnimationMixer,
  clips: THREE.AnimationClip[],
  patterns: RegExp,
): THREE.AnimationAction | undefined {
  const clip = clips.find((c) => patterns.test(c.name));
  return clip ? mixer.clipAction(clip) : undefined;
}

/**
 * Loads an optional rigged humanoid GLB (e.g. Mixamo/MakeHuman/Sketchfab CC-BY)
 * from `public/models/player.glb`, normalizes height to ~1.78 m with feet at y = -0.90,
 * and configures smooth AnimationMixer cross-fading. Returns null if absent.
 */
export async function tryLoadGlbCharacter(
  url = `${import.meta.env.BASE_URL}models/player.glb`,
): Promise<LoadedGlbCharacter | null> {
  if (!(await assetExists(url))) return null;
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const scale = size.y > 0.01 ? 1.78 / size.y : 1;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale - 0.9, -center.z * scale);
  model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const root = new THREE.Group();
  root.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const clips = gltf.animations;
  const actions = {
    idle: findAction(mixer, clips, /idle|stand|breath/i),
    walk: findAction(mixer, clips, /walk/i),
    run: findAction(mixer, clips, /run|jog|sprint/i),
    jump: findAction(mixer, clips, /jump|air/i),
    sit: findAction(mixer, clips, /sit|driv/i),
  };

  let active: THREE.AnimationAction | undefined = actions.idle ?? (clips[0] ? mixer.clipAction(clips[0]) : undefined);
  active?.play();

  const crossFadeTo = (next?: THREE.AnimationAction, dur = 0.18): void => {
    if (!next || next === active) return;
    next.reset().setEffectiveWeight(1).fadeIn(dur).play();
    active?.fadeOut(dur);
    active = next;
  };

  return {
    root,
    mixer,
    actions,
    update: (dt, speed, grounded, seated) => {
      if (seated && actions.sit) crossFadeTo(actions.sit, 0.22);
      else if (!grounded && actions.jump) crossFadeTo(actions.jump, 0.1);
      else if (speed > 3.5 && actions.run) crossFadeTo(actions.run, 0.16);
      else if (speed > 0.3 && actions.walk) crossFadeTo(actions.walk, 0.16);
      else crossFadeTo(actions.idle, 0.2);
      mixer.update(dt);
    },
  };
}

/**
 * Loads an optional exterior vehicle GLB (e.g. Hindustan Ambassador CC-BY) from
 * `public/models/taxi.glb`, normalizes length to ~4.04 m, enables shadows & clearcoat
 * on paint materials, and returns the root group. Returns null if absent.
 */
export async function tryLoadGlbTaxi(
  url = `${import.meta.env.BASE_URL}models/taxi.glb`,
): Promise<THREE.Group | null> {
  if (!(await assetExists(url))) return null;
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;

  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const longest = Math.max(size.x, size.z);
  const scale = longest > 0.01 ? 4.04 / longest : 1;
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -box.min.y * scale - 0.18, -center.z * scale);
  model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  const root = new THREE.Group();
  root.add(model);
  return root;
}
