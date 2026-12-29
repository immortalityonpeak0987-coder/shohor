import * as THREE from 'three';
import { CONFIG } from '../config';
import type { PhysicsWorld } from './physics';

export function buildLevel(scene: THREE.Scene, physics: PhysicsWorld): void {
  addLighting(scene);
  addGround(scene, physics);
  addObstacles(scene, physics);
  addRamp(scene, physics);
  addStaircase(scene, physics);
}

function addLighting(scene: THREE.Scene): void {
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
}

function addGround(scene: THREE.Scene, physics: PhysicsWorld): void {
  const w = CONFIG.world;
  const groundGeo = new THREE.PlaneGeometry(w.size, w.size);
  const groundMat = new THREE.MeshStandardMaterial({
    color: w.groundColor,
    roughness: 0.92,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const grid = new THREE.GridHelper(
    w.size,
    w.gridDivisions,
    w.gridCenterColor,
    w.gridLineColor,
  );
  grid.position.y = 0.005;
  scene.add(grid);

  // Thick static slab whose top surface lies exactly at y = 0
  physics.createStaticBox(0, -0.5, 0, w.halfSize, 0.5, w.halfSize);
}

function addObstacles(scene: THREE.Scene, physics: PhysicsWorld): void {
  for (const box of CONFIG.obstacles) {
    const geo = new THREE.BoxGeometry(box.w, box.h, box.d);
    const mat = new THREE.MeshStandardMaterial({
      color: box.color,
      roughness: 0.78,
      metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(box.x, box.h * 0.5, box.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    physics.createStaticBox(
      box.x,
      box.h * 0.5,
      box.z,
      box.w * 0.5,
      box.h * 0.5,
      box.d * 0.5,
    );
  }
}

function addRamp(scene: THREE.Scene, physics: PhysicsWorld): void {
  const r = CONFIG.ramp;
  const hw = r.width * 0.5;
  const len = r.length;
  const h = r.height;

  // Local origin at (r.x, 0, r.zStart); ramp rises toward -Z
  const hullVerts = new Float32Array([
    -hw, 0, 0,
    hw, 0, 0,
    -hw, 0, -len,
    hw, 0, -len,
    -hw, h, -len,
    hw, h, -len,
  ]);

  // Triangle list with outward CCW winding for flat-shaded normals
  const positions = new Float32Array([
    // Sloped top face
    -hw, 0, 0, hw, 0, 0, hw, h, -len,
    -hw, 0, 0, hw, h, -len, -hw, h, -len,
    // Back vertical face (-Z)
    hw, 0, -len, -hw, 0, -len, -hw, h, -len,
    hw, 0, -len, -hw, h, -len, hw, h, -len,
    // Bottom face
    -hw, 0, -len, hw, 0, -len, hw, 0, 0,
    -hw, 0, -len, hw, 0, 0, -hw, 0, 0,
    // Left side (-X)
    -hw, 0, -len, -hw, 0, 0, -hw, h, -len,
    // Right side (+X)
    hw, 0, 0, hw, 0, -len, hw, h, -len,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: r.color,
    roughness: 0.75,
    metalness: 0.05,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(r.x, 0, r.zStart);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  physics.createStaticConvexHull(hullVerts, r.x, 0, r.zStart);
}

function addStaircase(scene: THREE.Scene, physics: PhysicsWorld): void {
  const s = CONFIG.stairs;
  const mat = new THREE.MeshStandardMaterial({
    color: s.color,
    roughness: 0.8,
    metalness: 0.05,
  });

  for (let i = 0; i < s.stepCount; i += 1) {
    const stepTop = (i + 1) * s.stepHeight;
    const zCenter = s.zStart - (i + 0.5) * s.stepDepth;
    const yCenter = stepTop * 0.5;

    const geo = new THREE.BoxGeometry(s.width, stepTop, s.stepDepth);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(s.x, yCenter, zCenter);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    physics.createStaticBox(
      s.x,
      yCenter,
      zCenter,
      s.width * 0.5,
      stepTop * 0.5,
      s.stepDepth * 0.5,
    );
  }
}
