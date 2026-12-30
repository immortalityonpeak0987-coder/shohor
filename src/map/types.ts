export interface TileBounds {
  readonly width: number;
  readonly depth: number;
}

export interface TileSpawn {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface TileRoad {
  readonly type: string;
  readonly name: string;
  readonly pts: readonly [number, number][];
}

export interface TileBuilding {
  readonly outer: readonly [number, number][];
  readonly holes: readonly (readonly [number, number][])[];
  readonly height: number;
  readonly src: 'height' | 'levels' | 'seeded';
}

export interface TileStats {
  readonly buildingCount: number;
  readonly heights: {
    readonly height: number;
    readonly levels: number;
    readonly seeded: number;
  };
}

export interface TileData {
  readonly bounds: TileBounds;
  readonly spawn: TileSpawn;
  readonly roads: readonly TileRoad[];
  readonly buildings: readonly TileBuilding[];
  readonly parks: readonly (readonly [number, number][])[];
  readonly water: readonly (readonly [number, number][])[];
  readonly stats: TileStats;
}
