import * as THREE from 'three';

export interface TaxiInteriorRig {
  readonly group: THREE.Group;
  readonly steeringWheel: THREE.Group;
}

/** Builds visible right-hand-drive Ambassador interior seen through transparent glass. */
export function createTaxiInterior(dashGauges: THREE.CanvasTexture): TaxiInteriorRig {
  const group = new THREE.Group();

  const dashMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.72, metalness: 0.1 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x3b312a, roughness: 0.85, metalness: 0.02 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dee6, roughness: 0.2, metalness: 0.9 });
  const gaugeMat = new THREE.MeshStandardMaterial({ map: dashGauges, emissiveMap: dashGauges, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3 });

  // Interior floor pan & door trim panels
  const floor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.06, 2.2), dashMat);
  floor.position.set(0, 0.08, -0.1);
  group.add(floor);

  for (const sx of [-0.67, 0.67]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 1.85), seatMat);
    panel.position.set(sx, 0.34, -0.1);
    group.add(panel);
  }

  // Molded dashboard & gauge cluster (RHD: driver on -X local side)
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.28, 0.38), dashMat);
  dash.position.set(0, 0.56, 0.74);
  group.add(dash);

  const gauges = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.13), gaugeMat);
  gauges.position.set(-0.34, 0.61, 0.545);
  gauges.rotation.y = Math.PI;
  group.add(gauges);

  // Steering column & rotating spoked steering wheel (RHD on -X)
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.34, 8), dashMat);
  col.position.set(-0.34, 0.57, 0.48);
  col.rotation.x = Math.PI * 0.38;
  group.add(col);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.34, 0.63, 0.34);
  steeringWheel.rotation.x = -0.34;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.02, 8, 20), dashMat);
  steeringWheel.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.035, 10), chromeMat);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);
  for (let i = 0; i < 3; i += 1) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.15, 0.018), chromeMat);
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 2;
    spoke.position.set(Math.cos(ang) * 0.075, Math.sin(ang) * 0.075, 0);
    spoke.rotation.z = ang - Math.PI / 2;
    steeringWheel.add(spoke);
  }
  group.add(steeringWheel);

  // Pedals & floor gear selector stick
  for (const px of [-0.46, -0.34, -0.22]) {
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.02), chromeMat);
    pedal.position.set(px, 0.22, 0.72);
    pedal.rotation.x = -0.3;
    group.add(pedal);
  }
  const shifter = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.34, 8), chromeMat);
  shifter.position.set(0.02, 0.28, 0.34);
  shifter.rotation.x = -0.18;
  group.add(shifter);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), dashMat);
  knob.position.set(0.02, 0.45, 0.31);
  group.add(knob);

  // Rear-view mirror hanging inside upper windshield
  const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), dashMat);
  mirrorStem.position.set(0, 0.91, 0.65);
  group.add(mirrorStem);
  const mirrorBody = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.025), dashMat);
  mirrorBody.position.set(0, 0.85, 0.65);
  group.add(mirrorBody);

  // Front seats with headrests
  for (const sx of [-0.34, 0.34]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.48), seatMat);
    cushion.position.set(sx, 0.24, 0.02);
    group.add(cushion);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.12), seatMat);
    back.position.set(sx, 0.48, -0.18);
    back.rotation.x = -0.18;
    group.add(back);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.15, 0.1), seatMat);
    head.position.set(sx, 0.77, -0.23);
    group.add(head);
  }

  // Rear bench seat
  const rCushion = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.13, 0.46), seatMat);
  rCushion.position.set(0, 0.24, -0.82);
  group.add(rCushion);
  const rBack = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.44, 0.12), seatMat);
  rBack.position.set(0, 0.47, -1.04);
  rBack.rotation.x = -0.16;
  group.add(rBack);

  return { group, steeringWheel };
}
