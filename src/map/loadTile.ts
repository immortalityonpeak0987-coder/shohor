import * as THREE from 'three';
import { CONFIG } from '../config';
import type { PhysicsWorld } from '../world/physics';
import { buildBuildings } from './buildings';
import { buildStreetProps } from './props';
import { buildFlatPolygons, buildRoads } from './roads';
import { createGroundTexture } from './textures';
import type { TileData } from './types';

export async function loadMapTile(
  url: string,
  scene: THREE.Scene,
  physics: PhysicsWorld,
): Promise<TileData> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to load map tile ${url}: ${res.status}`);
  }
  const tile = (await res.json()) as TileData;

  const pad = CONFIG.map.groundMargin;
  const w = tile.bounds.width + pad * 2;
  const d = tile.bounds.depth + pad * 2;
  const tileM = CONFIG.map.groundTileMeters;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshStandardMaterial({
      map: createGroundTexture(w / tileM, d / tileM),
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Thick static slab whose top lies exactly at y = 0
  physics.createStaticBox(0, -0.5, 0, w * 0.5, 0.5, d * 0.5);

  buildFlatPolygons(scene, tile.parks, CONFIG.map.parkColor, CONFIG.map.parkY);
  buildFlatPolygons(scene, tile.water, CONFIG.map.waterColor, CONFIG.map.waterY);
  buildRoads(scene, tile.roads);
  buildBuildings(scene, physics, tile.buildings);
  buildStreetProps(scene, tile);

  return tile;
}
