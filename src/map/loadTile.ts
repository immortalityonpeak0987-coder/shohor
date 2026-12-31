import * as THREE from 'three';
import { CONFIG } from '../config';
import type { MaterialLibrary } from '../graphics/materials';
import type { PhysicsWorld } from '../world/physics';
import { buildBuildingContactAO } from './buildingAO';
import { buildBuildings } from './buildings';
import { buildKitbashDetails } from './kitbash';
import { buildStreetProps } from './props';
import { buildFlatPolygons, buildRoads } from './roads';
import type { TileData } from './types';

export async function loadMapTile(
  url: string,
  scene: THREE.Scene,
  physics: PhysicsWorld,
  mats: MaterialLibrary,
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

  // Subdivided visual ground supports visible displacementMap strictly below road height
  const groundGeo = new THREE.PlaneGeometry(w, d, 96, 96);
  groundGeo.setAttribute('uv1', groundGeo.attributes.uv);
  const ground = new THREE.Mesh(groundGeo, mats.createGroundMaterial(w / tileM, d / tileM));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Thick flat static slab whose top lies exactly at y = 0
  physics.createStaticBox(0, -0.5, 0, w * 0.5, 0.5, d * 0.5);

  buildFlatPolygons(scene, tile.parks, CONFIG.map.parkColor, CONFIG.map.parkY);
  buildFlatPolygons(scene, tile.water, CONFIG.map.waterColor, CONFIG.map.waterY);
  buildRoads(scene, tile.roads, mats);
  buildBuildings(scene, physics, tile.buildings, mats);
  buildBuildingContactAO(scene, tile.buildings);
  buildKitbashDetails(scene, physics, tile.buildings);
  buildStreetProps(scene, physics, tile);

  return tile;
}
