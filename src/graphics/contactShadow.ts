import * as THREE from 'three';

export class ContactShadow {
  public readonly mesh: THREE.Mesh;
  private readonly texture: THREE.CanvasTexture;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly baseY: number;

  constructor(scene: THREE.Scene, width = 2.6, length = 4.9, baseY = 0.067) {
    this.baseY = baseY;
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      // Smooth feathered oval that reaches exact 0 alpha well before edges (no rectangle visible from top view)
      const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.04, size * 0.5, size * 0.5, size * 0.42);
      grad.addColorStop(0.0, 'rgba(8,10,14,0.58)');
      grad.addColorStop(0.45, 'rgba(10,12,16,0.3)');
      grad.addColorStop(0.78, 'rgba(10,12,16,0.08)');
      grad.addColorStop(1.0, 'rgba(10,12,16,0)');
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
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.position.y = baseY;
    scene.add(this.mesh);
  }

  public sync(x: number, y: number, z: number, yaw: number): void {
    const heightAbove = Math.max(0, y - 0.52);
    this.mesh.position.set(x, this.baseY, z);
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
