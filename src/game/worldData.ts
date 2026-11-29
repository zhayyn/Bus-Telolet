import type { CityInfo } from './types';

export interface Vec2 {
  x: number;
  z: number;
}

export interface RoadSample {
  t: number;
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent x
  tz: number; // unit tangent z
  nx: number; // right-hand normal x
  nz: number; // right-hand normal z
  yaw: number;
}

export interface TeloletSpot {
  id: string;
  x: number;
  y: number;
  z: number;
  facingYaw: number;
  cityId: string;
  label: string;
}

export const WORLD_RADIUS = 165;
export const ROAD_WIDTH = 11.5;

// Control points for the scenic Central Java closed highway loop:
// Banyumas -> Purwokerto -> Baturraden (mountain pass) -> Kebumen -> Cilacap (coast) -> Banyumas
export const ROAD_CONTROL_POINTS: Vec2[] = [
  { x: 0, z: 96 },      // 0: Banyumas Alun-Alun (Spawn)
  { x: 58, z: 86 },     // 1: Jalan Raya Sokaraja
  { x: 102, z: 36 },    // 2: Purwokerto (Menara Teratai)
  { x: 96, z: -36 },    // 3: Tanjakan Baturraden
  { x: 42, z: -96 },    // 4: Baturraden (Lereng Gunung Slamet)
  { x: -26, z: -102 },  // 5: Kebun Teh & Sawah Utara
  { x: -86, z: -64 },   // 6: Kebumen (Tugu Lawet & Rest Area)
  { x: -108, z: -4 },   // 7: Jalur Selatan Pantai
  { x: -94, z: 58 },    // 8: Cilacap (Pantai Teluk Penyu)
  { x: -50, z: 92 },    // 9: Jembatan Serayu menuju Banyumas
];

/**
 * Deterministic ground elevation for Central Java terrain.
 * Smooth Baturraden mountain highland in the north-east, flat valleys for cities,
 * and coastal lowland towards Cilacap in the southwest.
 */
export function groundHeightAt(x: number, z: number): number {
  // Baturraden highland hill centered around (38, -96)
  const dxB = x - 38;
  const dzB = z - -96;
  const baturradenHill = 4.6 * Math.exp(-(dxB * dxB + dzB * dzB) / (58 * 58));

  // Secondary gentle Kebumen ridge
  const dxK = x - -52;
  const dzK = z - -105;
  const kebumenRidge = 2.4 * Math.exp(-(dxK * dxK + dzK * dzK) / (44 * 44));

  // Distant Mount Slamet slope outside playable road in far north (x=36, z=-215)
  const dxS = x - 36;
  const dzS = z - -215;
  const slametDistSq = dxS * dxS + dzS * dzS;
  const slamet = slametDistSq < 110 * 110 ? 78 * Math.exp(-slametDistSq / (52 * 52)) : 0;

  // Gentle outer ring foothills beyond radius 145m (except ocean in southwest x < -118 && z > 20)
  const r = Math.hypot(x, z);
  const isCoast = x < -105 && z > 8;
  let outerHills = 0;
  if (r > 136 && !isCoast) {
    const t = Math.min(1, (r - 136) / 65);
    outerHills = t * t * (12 + 5 * Math.sin(x * 0.045) * Math.cos(z * 0.045));
  }

  return baturradenHill + kebumenRidge + slamet + outerHills;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

function catmullRomDeriv(p0: number, p1: number, p2: number, p3: number, u: number): number {
  const u2 = u * u;
  return (
    0.5 *
    ((-p0 + p2) +
      2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * u +
      3 * (-p0 + 3 * p1 - 3 * p2 + p3) * u2)
  );
}

/**
 * Sample a point along the closed Central Java highway loop at parameter t in [0, 1).
 */
export function sampleRoadAt(t: number): RoadSample {
  const wrapped = ((t % 1) + 1) % 1;
  const n = ROAD_CONTROL_POINTS.length;
  const scaled = wrapped * n;
  const idx = Math.floor(scaled) % n;
  const u = scaled - Math.floor(scaled);

  const p0 = ROAD_CONTROL_POINTS[(idx - 1 + n) % n];
  const p1 = ROAD_CONTROL_POINTS[idx];
  const p2 = ROAD_CONTROL_POINTS[(idx + 1) % n];
  const p3 = ROAD_CONTROL_POINTS[(idx + 2) % n];

  const x = catmullRom(p0.x, p1.x, p2.x, p3.x, u);
  const z = catmullRom(p0.z, p1.z, p2.z, p3.z, u);
  const dx = catmullRomDeriv(p0.x, p1.x, p2.x, p3.x, u);
  const dz = catmullRomDeriv(p0.z, p1.z, p2.z, p3.z, u);
  const len = Math.hypot(dx, dz) || 1;
  const tx = dx / len;
  const tz = dz / len;
  // Right-hand perpendicular vector in XZ plane
  const nx = -tz;
  const nz = tx;
  // Forward yaw where local +Z is forward: sin(yaw) = tx, cos(yaw) = tz
  const yaw = Math.atan2(tx, tz);
  const y = groundHeightAt(x, z);

  return { t: wrapped, x, y, z, tx, tz, nx, nz, yaw };
}

export function getRoadSamples(count = 160): RoadSample[] {
  const samples: RoadSample[] = [];
  for (let i = 0; i < count; i++) {
    samples.push(sampleRoadAt(i / count));
  }
  return samples;
}

const CACHED_ROAD_SAMPLES = getRoadSamples(200);

export function getCachedRoadSamples(): RoadSample[] {
  return CACHED_ROAD_SAMPLES;
}

export interface ClosestRoadResult {
  sample: RoadSample;
  distance: number;
  signedOffset: number; // positive = right of center, negative = left of center
}

export function findClosestRoadPoint(x: number, z: number): ClosestRoadResult {
  let best = CACHED_ROAD_SAMPLES[0];
  let bestDistSq = Infinity;

  for (let i = 0; i < CACHED_ROAD_SAMPLES.length; i++) {
    const s = CACHED_ROAD_SAMPLES[i];
    const dx = x - s.x;
    const dz = z - s.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      best = s;
    }
  }

  const dx = x - best.x;
  const dz = z - best.z;
  const signedOffset = dx * best.nx + dz * best.nz;
  return {
    sample: best,
    distance: Math.sqrt(bestDistSq),
    signedOffset,
  };
}

function makeCity(
  id: string,
  name: string,
  subtitle: string,
  landmarkName: string,
  roadT: number,
  color: string,
  description: string,
): CityInfo {
  const s = sampleRoadAt(roadT);
  return {
    id,
    name,
    subtitle,
    landmarkName,
    x: s.x,
    z: s.z,
    spawnYaw: s.yaw,
    color,
    roadT,
    description,
  };
}

export const CENTRAL_JAVA_CITIES: CityInfo[] = [
  makeCity(
    'banyumas',
    'Banyumas',
    'Alun-Alun & Pendopo',
    'Pendopo Si Panji',
    0.0,
    '#ef4444',
    'Kota start bersejarah dengan Pendopo Jawa, gapura megah, dan pohon beringin rindang.',
  ),
  makeCity(
    'purwokerto',
    'Purwokerto',
    'Terminal Bulupitu',
    'Menara Teratai',
    0.2,
    '#f59e0b',
    'Ikon Menara Teratai menjulang tinggi dengan terminal bus ramai dan jalur kota lebar.',
  ),
  makeCity(
    'baturraden',
    'Baturraden',
    'Lereng Gunung Slamet',
    'Lokawisata & Hutan Pinus',
    0.4,
    '#10b981',
    'Wisata pegunungan sejuk penuh pohon pinus dengan panorama langsung Gunung Slamet.',
  ),
  makeCity(
    'kebumen',
    'Kebumen',
    'Rest Area & Sawah',
    'Tugu Lawet',
    0.6,
    '#3b82f6',
    'Jalur lintas selatan diapit hamparan sawah hijau subur dan rest area konvoi bus.',
  ),
  makeCity(
    'cilacap',
    'Cilacap',
    'Pantai Teluk Penyu',
    'Mercusuar Pantai',
    0.8,
    '#06b6d4',
    'Jalur pesisir berangin sepoi-sepoi lengkap dengan mercusuar pantai dan pohon kelapa.',
  ),
];

export function getCityById(id: string): CityInfo {
  return CENTRAL_JAVA_CITIES.find((c) => c.id === id) ?? CENTRAL_JAVA_CITIES[0];
}

export function getNearestCity(x: number, z: number): { city: CityInfo; distance: number } {
  let nearest = CENTRAL_JAVA_CITIES[0];
  let bestDist = Infinity;
  for (const city of CENTRAL_JAVA_CITIES) {
    const d = Math.hypot(x - city.x, z - city.z);
    if (d < bestDist) {
      bestDist = d;
      nearest = city;
    }
  }
  return { city: nearest, distance: bestDist };
}

export function getDistanceToCity(x: number, z: number, cityId: string): number {
  const city = getCityById(cityId);
  return Math.hypot(x - city.x, z - city.z);
}

export function getNextCityId(currentId: string): string {
  const idx = CENTRAL_JAVA_CITIES.findIndex((c) => c.id === currentId);
  return CENTRAL_JAVA_CITIES[(idx + 1) % CENTRAL_JAVA_CITIES.length].id;
}

// 10 roadside Telolet Hunter kid spots distributed around the scenic circuit
export const TELOLET_SPOTS: TeloletSpot[] = [
  { t: 0.05, side: 1, cityId: 'banyumas', label: 'Anak Sokaraja' },
  { t: 0.14, side: -1, cityId: 'purwokerto', label: 'Geng Telolet PWT' },
  { t: 0.25, side: 1, cityId: 'purwokerto', label: 'Bocil Menara Teratai' },
  { t: 0.35, side: -1, cityId: 'baturraden', label: 'Tanjakan Pinus' },
  { t: 0.46, side: 1, cityId: 'baturraden', label: 'Bocil Baturraden' },
  { t: 0.56, side: -1, cityId: 'kebumen', label: 'Pemburu Basuri Sawah' },
  { t: 0.66, side: 1, cityId: 'kebumen', label: 'Rest Area Kebumen' },
  { t: 0.76, side: -1, cityId: 'cilacap', label: 'Anak Pantai Cilacap' },
  { t: 0.86, side: 1, cityId: 'cilacap', label: 'Mercusuar Telolet' },
  { t: 0.94, side: -1, cityId: 'banyumas', label: 'Jembatan Serayu' },
].map((spec, idx) => {
  const s = sampleRoadAt(spec.t);
  const offset = spec.side * (ROAD_WIDTH * 0.5 + 2.6);
  const x = s.x + s.nx * offset;
  const z = s.z + s.nz * offset;
  const y = groundHeightAt(x, z);
  // Face inward toward the road center
  const facingYaw = Math.atan2(s.x - x, s.z - z);
  return {
    id: `hunter-${idx}`,
    x,
    y,
    z,
    facingYaw,
    cityId: spec.cityId,
    label: spec.label,
  };
});
