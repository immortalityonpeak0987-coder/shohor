import { CONFIG } from '../config';
import { isMajorRoad, ROAD_WIDTH_MAP } from '../map/roads';
import type { TileRoad } from '../map/types';

export interface RoadNode {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly outEdges: number[];
}

export interface DirectedEdge {
  readonly id: number;
  readonly from: number;
  readonly to: number;
  readonly ax: number; readonly az: number;
  readonly ux: number; readonly uz: number;
  readonly nx: number; readonly nz: number;
  readonly len: number;
  readonly laneOffset: number;
}

export interface RoadGraph {
  readonly nodes: RoadNode[];
  readonly edges: DirectedEdge[];
}

/** Builds a connected directed OSM road graph across the whole Kolkata map tile. */
export function buildRoadGraph(roads: readonly TileRoad[]): RoadGraph {
  const m = CONFIG.map;
  const nodes: RoadNode[] = [];
  const edges: DirectedEdge[] = [];
  const buckets = new Map<string, number[]>();
  const SNAP = 3.0;

  const getOrCreateNode = (x: number, z: number): number => {
    const gx = Math.round(x / SNAP);
    const gz = Math.round(z / SNAP);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        const list = buckets.get(`${gx + dx}_${gz + dz}`);
        if (!list) continue;
        for (const id of list) {
          const n = nodes[id];
          if ((n.x - x) ** 2 + (n.z - z) ** 2 <= SNAP * SNAP) return id;
        }
      }
    }
    const id = nodes.length;
    nodes.push({ id, x, z, outEdges: [] });
    const key = `${gx}_${gz}`;
    const arr = buckets.get(key);
    if (arr) arr.push(id);
    else buckets.set(key, [id]);
    return id;
  };

  for (const r of roads) {
    if (!isMajorRoad(r.type) && r.type !== 'residential') continue;
    const hw = (ROAD_WIDTH_MAP[r.type] ?? m.defaultRoadWidth) * 0.5;
    if (hw < 2.6) continue;
    const laneOffset = hw * 0.5;

    for (let i = 0; i < r.pts.length - 1; i += 1) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 6) continue;
      const aId = getOrCreateNode(ax, az);
      const bId = getOrCreateNode(bx, bz);
      if (aId === bId) continue;

      const ux = (bx - ax) / len; const uz = (bz - az) / len;
      const na = nodes[aId]; const nb = nodes[bId];
      // Two-way directed edges (left-hand traffic offset sits on -normal side!)
      const eFwd = edges.length;
      edges.push({ id: eFwd, from: aId, to: bId, ax: na.x, az: na.z, ux, uz, nx: -uz, nz: ux, len, laneOffset });
      na.outEdges.push(eFwd);

      const eRev = edges.length;
      edges.push({ id: eRev, from: bId, to: aId, ax: nb.x, az: nb.z, ux: -ux, uz: -uz, nx: uz, nz: -ux, len, laneOffset });
      nb.outEdges.push(eRev);
    }
  }
  return { nodes, edges };
}

/** Picks the next connected road edge at an intersection (prefers straight/turns over U-turn). */
export function pickNextEdge(graph: RoadGraph, current: DirectedEdge, rng: number): DirectedEdge {
  const node = graph.nodes[current.to];
  const candidates = node.outEdges;
  if (candidates.length === 0) return current;
  if (candidates.length === 1) return graph.edges[candidates[0]];

  const nonReverse: DirectedEdge[] = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const e = graph.edges[candidates[i]];
    if (e.to !== current.from) nonReverse.push(e);
  }
  const pool = nonReverse.length > 0 ? nonReverse : candidates.map((id) => graph.edges[id]);
  return pool[Math.floor(rng * pool.length) % pool.length];
}
