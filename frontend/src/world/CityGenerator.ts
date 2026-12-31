import {
  findNearestDistrict,
  isPointInNaturalWater,
  MUMBAI_DISTRICTS,
  MumbaiDistrict,
} from '../data/districts';

export const CHUNK_SIZE = 160;
export const WORLD_HALF_SIZE = 4000;
export const MIN_CHUNK = -25;
export const MAX_CHUNK = 24; // 50 x 50 = 2,500 chunks

export type BuildingArchetype =
  | 'small_house'
  | 'slum_chawl'
  | 'apartment'
  | 'high_rise'
  | 'residential_tower'
  | 'commercial_office'
  | 'shopping_mall'
  | 'shop_restaurant'
  | 'hospital'
  | 'fire_station'
  | 'police_station'
  | 'railway_station'
  | 'airport_terminal'
  | 'bus_station'
  | 'school_university'
  | 'factory'
  | 'park';

export interface InteriorInteractiveProp {
  id: string;
  kind: 'gas_valve' | 'breaker_panel' | 'medkit_cabinet' | 'fire_extinguisher' | 'shop_counter';
  label: string;
  x: number;
  z: number;
  activated: boolean;
}

export interface BuildingRecord {
  id: string;
  chunkX: number;
  chunkZ: number;
  districtId: string;
  archetype: BuildingArchetype;
  label: string;
  address: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  floors: number;
  residentialHomes: number;
  wallColor: string;
  roofColor: string;
  trimColor: string;
  enterable: boolean;
  // Door faces south (+Z) or north (-Z) or east/west — we standardize south/north toward nearest street
  doorSide: 'south' | 'north' | 'east' | 'west';
  doorX: number;
  doorZ: number;
  doorWidth: number;
  interiorProps: InteriorInteractiveProp[];
}

export interface ChunkData {
  key: string;
  cx: number;
  cz: number;
  originX: number; // minX of chunk
  originZ: number; // minZ of chunk
  district: MumbaiDistrict;
  isWaterChunk: boolean;
  isBridgeChunk: boolean;
  hasRailCorridor: boolean;
  railX: number | null;
  residentialHomesTotal: number;
  buildings: BuildingRecord[];
  trees: Array<{ x: number; z: number; scale: number }>;
  streetLights: Array<{ x: number; z: number }>;
}

export function hashCoords(a: number, b: number, salt = 0): number {
  const ua = (a + 10000) >>> 0;
  const ub = (b + 10000) >>> 0;
  let h = ((ua * 73856093) ^ (ub * 19349663) ^ ((salt + 1) * 83492791) ^ 0x9e3779b9) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx}:${cz}`;
}

export function worldToChunk(x: number, z: number): { cx: number; cz: number } {
  const cx = Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, Math.floor(x / CHUNK_SIZE)));
  const cz = Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, Math.floor(z / CHUNK_SIZE)));
  return { cx, cz };
}

// Exact deterministic residential home formula matching C++17 CityGraph::chunkResidentialUnits
export function computeChunkNominalHomes(cx: number, cz: number): number {
  const ux = (cx + 100) >>> 0;
  const uz = (cz + 100) >>> 0;
  let h = (Math.imul(ux, 73856093) ^ Math.imul(uz, 19349663) ^ 0x9e3779b9) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;

  if (cx < -20 && cz > -10 && cz < 18) return 0;
  if (cx === 12 && cz > -6 && cz < 16) return 0;
  if (cx >= 5 && cx <= 8 && cz >= -16 && cz <= -13) return 24;
  return 155 + (h % 175);
}

export function computeTotalCityHomes(): {
  totalHomes: number;
  totalChunks: number;
  populatedChunks: number;
} {
  let totalHomes = 0;
  let populatedChunks = 0;
  for (let cx = MIN_CHUNK; cx <= MAX_CHUNK; cx++) {
    for (let cz = MIN_CHUNK; cz <= MAX_CHUNK; cz++) {
      const u = computeChunkNominalHomes(cx, cz);
      totalHomes += u;
      if (u > 0) populatedChunks++;
    }
  }
  return {
    totalHomes,
    totalChunks: (MAX_CHUNK - MIN_CHUNK + 1) ** 2,
    populatedChunks,
  };
}

const ARCHETYPE_PALETTES: Record<
  BuildingArchetype,
  { walls: string[]; roof: string; trim: string; labelPrefix: string }
> = {
  small_house: {
    walls: ['#fde68a', '#fed7aa', '#fecdd3', '#bae6fd', '#bbf7d0'],
    roof: '#b45309',
    trim: '#78350f',
    labelPrefix: 'Bungalow Residence',
  },
  slum_chawl: {
    walls: ['#d6d3d1', '#fcd34d', '#93c5fd', '#fdba74'],
    roof: '#3b82f6',
    trim: '#475569',
    labelPrefix: 'Chawl Tenement Block',
  },
  apartment: {
    walls: ['#e2e8f0', '#fef3c7', '#dbeafe', '#f1f5f9'],
    roof: '#475569',
    trim: '#0ea5e9',
    labelPrefix: 'Co-op Apartments',
  },
  high_rise: {
    walls: ['#cbd5e1', '#94a3b8', '#bae6fd'],
    roof: '#334155',
    trim: '#38bdf8',
    labelPrefix: 'Skyline High-Rise',
  },
  residential_tower: {
    walls: ['#e0f2fe', '#cbd5e1', '#f8fafc'],
    roof: '#1e293b',
    trim: '#06b6d4',
    labelPrefix: 'Imperial Crest Tower',
  },
  commercial_office: {
    walls: ['#1e3a8a', '#0f172a', '#1e293b'],
    roof: '#0f172a',
    trim: '#38bdf8',
    labelPrefix: 'Corporate Business Tower',
  },
  shopping_mall: {
    walls: ['#f8fafc', '#fae8ff', '#e0e7ff'],
    roof: '#6d28d9',
    trim: '#ec4899',
    labelPrefix: 'Metro Shopping Mall',
  },
  shop_restaurant: {
    walls: ['#fef08a', '#fed7aa', '#bbf7d0', '#fbcfe8'],
    roof: '#dc2626',
    trim: '#f59e0b',
    labelPrefix: 'Bazaar Shop & Cafe',
  },
  hospital: {
    walls: ['#ffffff'],
    roof: '#dc2626',
    trim: '#ef4444',
    labelPrefix: 'Emergency Trauma Hospital',
  },
  fire_station: {
    walls: ['#b91c1c'],
    roof: '#7f1d1d',
    trim: '#facc15',
    labelPrefix: 'Mumbai Fire Brigade Station',
  },
  police_station: {
    walls: ['#1e3a8a'],
    roof: '#172554',
    trim: '#eab308',
    labelPrefix: 'Mumbai Police Precinct',
  },
  railway_station: {
    walls: ['#fef3c7'],
    roof: '#991b1b',
    trim: '#ef4444',
    labelPrefix: 'Suburban Railway Station',
  },
  airport_terminal: {
    walls: ['#e0f2fe'],
    roof: '#0284c7',
    trim: '#a855f7',
    labelPrefix: 'International Airport Terminal',
  },
  bus_station: {
    walls: ['#ffedd5'],
    roof: '#c2410c',
    trim: '#ef4444',
    labelPrefix: 'BEST Metro Bus Depot',
  },
  school_university: {
    walls: ['#fef9c3', '#dcfce7'],
    roof: '#15803d',
    trim: '#22c55e',
    labelPrefix: 'Mumbai College & School',
  },
  factory: {
    walls: ['#94a3b8', '#78716c'],
    roof: '#44403c',
    trim: '#f97316',
    labelPrefix: 'Industrial Plant & Refinery',
  },
  park: {
    walls: ['#22c55e'],
    roof: '#16a34a',
    trim: '#15803d',
    labelPrefix: 'Municipal Botanical Park',
  },
};

function chooseArchetype(
  district: MumbaiDistrict,
  quadrant: number,
  h: number,
  hasRail: boolean
): BuildingArchetype {
  if (hasRail && quadrant === 0 && h % 3 === 0) return 'railway_station';

  const r = h % 20;
  switch (district.zoneType) {
    case 'high_density_slum':
      if (r < 11) return 'slum_chawl';
      if (r < 15) return 'small_house';
      if (r < 18) return 'shop_restaurant';
      if (r === 18) return 'school_university';
      return 'factory';
    case 'commercial_highrise':
    case 'business_hq':
      if (r < 7) return 'commercial_office';
      if (r < 12) return 'residential_tower';
      if (r < 15) return 'high_rise';
      if (r < 18) return 'shopping_mall';
      return 'shop_restaurant';
    case 'coastal_malls':
      if (r < 5) return 'shopping_mall';
      if (r < 10) return 'apartment';
      if (r < 14) return 'small_house';
      if (r < 18) return 'shop_restaurant';
      return 'park';
    case 'airport_highway':
      if (r < 3) return 'airport_terminal';
      if (r < 6) return 'bus_station';
      if (r < 12) return 'commercial_office';
      if (r < 16) return 'apartment';
      return 'shop_restaurant';
    case 'lake_university':
      if (r < 6) return 'school_university';
      if (r < 11) return 'apartment';
      if (r < 15) return 'small_house';
      if (r < 18) return 'park';
      return 'shop_restaurant';
    case 'industrial_factories':
      if (r < 10) return 'factory';
      if (r < 14) return 'slum_chawl';
      if (r < 17) return 'apartment';
      if (r === 17) return 'bus_station';
      return 'shop_restaurant';
    case 'rail_market_hub':
      if (r < 4) return 'railway_station';
      if (r < 8) return 'bus_station';
      if (r < 13) return 'shop_restaurant';
      if (r < 17) return 'apartment';
      return 'high_rise';
    case 'planned_township':
    case 'bridge_towers':
    case 'coastal_residential':
    case 'river_floodplain':
    default:
      if (r < 4) return 'residential_tower';
      if (r < 8) return 'high_rise';
      if (r < 12) return 'apartment';
      if (r < 15) return 'small_house';
      if (r === 15) return 'shopping_mall';
      if (r === 16) return 'school_university';
      if (r === 17) return 'park';
      return 'shop_restaurant';
  }
}

function createInteriorProps(bldgId: string, archetype: BuildingArchetype, bx: number, bz: number, w: number, d: number): InteriorInteractiveProp[] {
  const hw = w * 0.3;
  const hd = d * 0.28;
  const props: InteriorInteractiveProp[] = [
    {
      id: `${bldgId}_breaker`,
      kind: 'breaker_panel',
      label: 'Electrical Breaker Switch',
      x: bx - hw,
      z: bz - hd,
      activated: false,
    },
    {
      id: `${bldgId}_ext`,
      kind: 'fire_extinguisher',
      label: 'Wall Fire Suppression Reel',
      x: bx + hw,
      z: bz - hd,
      activated: false,
    },
  ];
  if (archetype === 'factory' || archetype === 'small_house' || archetype === 'slum_chawl' || archetype === 'shop_restaurant') {
    props.push({
      id: `${bldgId}_gas`,
      kind: 'gas_valve',
      label: 'Main Gas Shutoff Valve',
      x: bx + hw,
      z: bz + hd * 0.4,
      activated: false,
    });
  } else {
    props.push({
      id: `${bldgId}_med`,
      kind: 'medkit_cabinet',
      label: 'Emergency Trauma First-Aid Cabinet',
      x: bx - hw,
      z: bz + hd * 0.4,
      activated: false,
    });
  }
  return props;
}

export class CityWorldCache {
  private cache = new Map<string, ChunkData>();

  public getChunk(cx: number, cz: number): ChunkData {
    const clampedX = Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, cx));
    const clampedZ = Math.max(MIN_CHUNK, Math.min(MAX_CHUNK, cz));
    const key = chunkKey(clampedX, clampedZ);
    const existing = this.cache.get(key);
    if (existing) return existing;

    const generated = this.generateChunk(clampedX, clampedZ);
    // Bounded LRU-like eviction above 64 chunks so memory stays tiny
    if (this.cache.size > 64) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    this.cache.set(key, generated);
    return generated;
  }

  public getChunkAtWorld(x: number, z: number): ChunkData {
    const { cx, cz } = worldToChunk(x, z);
    return this.getChunk(cx, cz);
  }

  private generateChunk(cx: number, cz: number): ChunkData {
    const originX = cx * CHUNK_SIZE;
    const originZ = cz * CHUNK_SIZE;
    const centerX = originX + CHUNK_SIZE * 0.5;
    const centerZ = originZ + CHUNK_SIZE * 0.5;

    const district = findNearestDistrict(centerX, centerZ);
    const waterTest = isPointInNaturalWater(centerX, centerZ);
    const nominalHomes = computeChunkNominalHomes(cx, cz);

    // Two continuous north-south suburban rail corridors across Mumbai
    const railWestern = Math.abs(centerX - -760) < 85;
    const railCentral = Math.abs(centerX - 1060) < 85;
    const hasRailCorridor = !waterTest.inWater && (railWestern || railCentral);
    const railX = railWestern ? originX + 80 : railCentral ? originX + 80 : null;

    const buildings: BuildingRecord[] = [];
    const trees: Array<{ x: number; z: number; scale: number }> = [];
    const streetLights: Array<{ x: number; z: number }> = [];

    if (waterTest.inWater) {
      return {
        key: chunkKey(cx, cz),
        cx,
        cz,
        originX,
        originZ,
        district,
        isWaterChunk: true,
        isBridgeChunk: false,
        hasRailCorridor: false,
        railX: null,
        residentialHomesTotal: 0,
        buildings,
        trees,
        streetLights,
      };
    }

    if (waterTest.onBridge) {
      for (let i = 16; i <= 144; i += 32) {
        streetLights.push({ x: originX + i, z: originZ + 66 });
        streetLights.push({ x: originX + i, z: originZ + 94 });
      }
      return {
        key: chunkKey(cx, cz),
        cx,
        cz,
        originX,
        originZ,
        district,
        isWaterChunk: false,
        isBridgeChunk: true,
        hasRailCorridor: false,
        railX: null,
        residentialHomesTotal: 0,
        buildings,
        trees,
        streetLights,
      };
    }

    // Streetlights along main avenues & cross streets
    for (const offset of [22, 68, 92, 138]) {
      streetLights.push({ x: originX + offset, z: originZ + 10 });
      streetLights.push({ x: originX + 10, z: originZ + offset });
    }

    // Check if any district anchor Hospital / Fire Station / Police Station falls in this chunk
    let forcedQuadrantArchetype: Partial<Record<number, { archetype: BuildingArchetype; customName: string }>> = {};
    for (const d of MUMBAI_DISTRICTS) {
      if (Math.floor(d.hospital.x / CHUNK_SIZE) === cx && Math.floor(d.hospital.z / CHUNK_SIZE) === cz) {
        forcedQuadrantArchetype[0] = { archetype: 'hospital', customName: d.hospital.name };
      }
      if (Math.floor(d.fireStation.x / CHUNK_SIZE) === cx && Math.floor(d.fireStation.z / CHUNK_SIZE) === cz) {
        forcedQuadrantArchetype[1] = { archetype: 'fire_station', customName: d.fireStation.name };
      }
      if (Math.floor(d.policeStation.x / CHUNK_SIZE) === cx && Math.floor(d.policeStation.z / CHUNK_SIZE) === cz) {
        forcedQuadrantArchetype[2] = { archetype: 'police_station', customName: d.policeStation.name };
      }
    }

    // 4 Quadrants inside each 160x160 chunk:
    // Roads occupy: [0..14] & [146..160] (perimeter 14m each = 28m shared avenue) and [73..87] (14m center cross street)
    // Safe lot centers: Q0=(43,43), Q1=(117,43), Q2=(43,117), Q3=(117,117)
    const quadrants = [
      { q: 0, lx: 43, lz: 43, doorSide: 'south' as const },
      { q: 1, lx: 117, lz: 43, doorSide: 'south' as const },
      { q: 2, lx: 43, lz: 117, doorSide: 'north' as const },
      { q: 3, lx: 117, lz: 117, doorSide: 'north' as const },
    ];

    let homesAllocated = 0;

    for (const quad of quadrants) {
      const h = hashCoords(cx, cz, quad.q);
      const forced = forcedQuadrantArchetype[quad.q];
      const archetype = forced ? forced.archetype : chooseArchetype(district, quad.q, h, hasRailCorridor);

      const bx = originX + quad.lx;
      const bz = originZ + quad.lz;

      if (archetype === 'park') {
        for (let t = 0; t < 6; t++) {
          const th = hashCoords(cx * 3 + t, cz * 5 + quad.q, 77);
          trees.push({
            x: bx - 16 + (th % 32),
            z: bz - 16 + ((th >>> 6) % 32),
            scale: 0.85 + ((th % 40) / 100),
          });
        }
        continue;
      }

      let width = 24;
      let depth = 22;
      let height = 10;
      let floors = 2;
      let homes = 0;
      let enterable = true;

      switch (archetype) {
        case 'small_house':
          width = 16 + (h % 6);
          depth = 15 + ((h >>> 3) % 5);
          floors = 1 + (h % 2);
          height = floors * 3.8;
          homes = 1 + (h % 3);
          break;
        case 'slum_chawl':
          width = 26 + (h % 8);
          depth = 20 + ((h >>> 3) % 6);
          floors = 2 + (h % 2);
          height = floors * 3.3;
          homes = 18 + (h % 18);
          break;
        case 'apartment':
          width = 26 + (h % 8);
          depth = 24 + ((h >>> 4) % 6);
          floors = 5 + (h % 5);
          height = floors * 3.5;
          homes = 32 + (h % 28);
          break;
        case 'high_rise':
          width = 28 + (h % 8);
          depth = 26 + ((h >>> 4) % 8);
          floors = 12 + (h % 10);
          height = floors * 3.4;
          homes = 72 + (h % 48);
          break;
        case 'residential_tower':
          width = 30 + (h % 8);
          depth = 28 + ((h >>> 4) % 8);
          floors = 20 + (h % 16);
          height = floors * 3.35;
          homes = 120 + (h % 80);
          break;
        case 'commercial_office':
          width = 30 + (h % 8);
          depth = 28 + ((h >>> 4) % 8);
          floors = 14 + (h % 14);
          height = floors * 3.6;
          homes = 0;
          break;
        case 'shopping_mall':
          width = 38;
          depth = 32;
          floors = 4;
          height = 16;
          homes = 0;
          break;
        case 'shop_restaurant':
          width = 20 + (h % 6);
          depth = 18 + ((h >>> 3) % 5);
          floors = 2;
          height = 7.4;
          homes = 4 + (h % 4);
          break;
        case 'hospital':
          width = 36;
          depth = 30;
          floors = 6;
          height = 22;
          homes = 0;
          break;
        case 'fire_station':
        case 'police_station':
          width = 32;
          depth = 26;
          floors = 3;
          height = 11.5;
          homes = 0;
          break;
        case 'railway_station':
        case 'airport_terminal':
        case 'bus_station':
          width = 38;
          depth = 26;
          floors = 2;
          height = 10.5;
          homes = 0;
          break;
        case 'school_university':
          width = 34;
          depth = 26;
          floors = 4;
          height = 14;
          homes = 0;
          break;
        case 'factory':
          width = 36;
          depth = 30;
          floors = 2;
          height = 12.5;
          homes = 0;
          break;
      }

      const pal = ARCHETYPE_PALETTES[archetype];
      const wallColor = pal.walls[h % pal.walls.length];
      const doorWidth = 3.4;
      const doorX = bx;
      const doorZ = quad.doorSide === 'south' ? bz + depth * 0.5 : bz - depth * 0.5;
      const id = `bldg_${cx}_${cz}_q${quad.q}`;
      const plotNum = Math.abs(cx * 40 + cz * 4 + quad.q) + 101;
      const label = forced ? forced.customName : `${pal.labelPrefix} #${plotNum}`;
      const address = `Plot ${plotNum}, ${district.shortName} Sector (${cx},${cz})`;

      homesAllocated += homes;

      buildings.push({
        id,
        chunkX: cx,
        chunkZ: cz,
        districtId: district.id,
        archetype,
        label,
        address,
        x: bx,
        z: bz,
        width,
        depth,
        height,
        floors,
        residentialHomes: homes,
        wallColor,
        roofColor: pal.roof,
        trimColor: pal.trim,
        enterable,
        doorSide: quad.doorSide,
        doorX,
        doorZ,
        doorWidth,
        interiorProps: createInteriorProps(id, archetype, bx, bz, width, depth),
      });

      // Sidewalk shade trees around building lot corners
      trees.push({
        x: bx - width * 0.5 - 3.2,
        z: bz - depth * 0.5 - 2.5,
        scale: 0.8 + ((h % 30) / 100),
      });
    }

    return {
      key: chunkKey(cx, cz),
      cx,
      cz,
      originX,
      originZ,
      district,
      isWaterChunk: false,
      isBridgeChunk: false,
      hasRailCorridor,
      railX,
      residentialHomesTotal: Math.max(nominalHomes, homesAllocated),
      buildings,
      trees,
      streetLights,
    };
  }

  public getBuildingsNear(x: number, z: number, radiusChunks = 1): BuildingRecord[] {
    const { cx, cz } = worldToChunk(x, z);
    const out: BuildingRecord[] = [];
    for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
      for (let dz = -radiusChunks; dz <= radiusChunks; dz++) {
        const chunk = this.getChunk(cx + dx, cz + dz);
        out.push(...chunk.buildings);
      }
    }
    return out;
  }

  public isPointInsideBuilding(x: number, z: number, b: BuildingRecord): boolean {
    return (
      Math.abs(x - b.x) < b.width * 0.5 - 0.6 &&
      Math.abs(z - b.z) < b.depth * 0.5 - 0.6
    );
  }

  // Hollow-wall collision test for walking rescuers (allows walking through open doorway into interior!)
  public checkPedestrianCollision(
    nx: number,
    nz: number,
    radius: number,
    doorsOpen: Record<string, boolean>
  ): { blocked: boolean; insideBuilding: BuildingRecord | null } {
    const buildings = this.getBuildingsNear(nx, nz, 1);
    const wallThickness = 0.85;
    let insideBuilding: BuildingRecord | null = null;

    for (const b of buildings) {
      const halfW = b.width * 0.5;
      const halfD = b.depth * 0.5;
      const outerHit =
        nx + radius > b.x - halfW &&
        nx - radius < b.x + halfW &&
        nz + radius > b.z - halfD &&
        nz - radius < b.z + halfD;

      if (!outerHit) continue;

      if (!b.enterable) {
        return { blocked: true, insideBuilding: null };
      }

      const isOpen = Boolean(doorsOpen[b.id]);
      const inDoorApertureX = Math.abs(nx - b.doorX) < b.doorWidth * 0.5 - radius * 0.4;

      const innerSafeX = Math.abs(nx - b.x) < halfW - wallThickness - radius;
      const innerSafeZ = Math.abs(nz - b.z) < halfD - wallThickness - radius;

      if (innerSafeX && innerSafeZ) {
        insideBuilding = b;
        continue;
      }

      // Check if passing through the south or north open doorway
      if (isOpen && inDoorApertureX) {
        if (b.doorSide === 'south' && nz > b.z && Math.abs(nz - (b.z + halfD)) < wallThickness + radius + 1.4) {
          if (nz < b.z + halfD) insideBuilding = b;
          continue;
        }
        if (b.doorSide === 'north' && nz < b.z && Math.abs(nz - (b.z - halfD)) < wallThickness + radius + 1.4) {
          if (nz > b.z - halfD) insideBuilding = b;
          continue;
        }
      }

      return { blocked: true, insideBuilding: null };
    }

    return { blocked: false, insideBuilding };
  }

  // Solid collision test for emergency vehicles against buildings
  public checkVehicleBuildingCollision(nx: number, nz: number, vehicleRadius: number): BuildingRecord | null {
    const buildings = this.getBuildingsNear(nx, nz, 1);
    for (const b of buildings) {
      const halfW = b.width * 0.5 + vehicleRadius;
      const halfD = b.depth * 0.5 + vehicleRadius;
      if (Math.abs(nx - b.x) < halfW && Math.abs(nz - b.z) < halfD) {
        return b;
      }
    }
    return null;
  }
}
