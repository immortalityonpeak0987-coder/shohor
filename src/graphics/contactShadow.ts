import * as THREE from 'three';

export class ContactShadow {
  public readonly mesh: THREE.Mesh;
  private readonly texture: THREE.CanvasTexture;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly geometry: THREE.PlaneGeometry;

  constructor(scene: THREE.Scene, width = 2.6, length = 4.9) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.12, size * 0.5, size * 0.5, size * 0.49);
      grad.addColorStop(0, 'rgba(8,10,14,0.68)');
      grad.addColorStop(0.55, 'rgba(10,12,16,0.34)');
      grad.addColorStop(1, 'rgba(10,12,16,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    this.texture = new THREE.CanvasTexture(canvas);
    this.geometry = new THREE.PlaneGeometry(width, length);
    this.geometry.rotateX(-Math.PI / 2);
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.position.y = 0.046;
    scene.add(this.mesh);
  }

  public sync(x: number, y: number, z: number, yaw: number): void {
    // Fade softly as vehicle lifts off ground (e.g. jumps/bumps)
    const heightAbove = Math.max(0, y - 0.52);
    this.mesh.position.set(x, 0.046, z);
    this.mesh.rotation.set(0, yaw, 0);
    this.material.opacity = Math.max(0, 1 - heightAbove * 0.55);
  }

  public dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
