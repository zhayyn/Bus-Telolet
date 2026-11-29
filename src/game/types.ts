export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type SteeringMode = 'wheel' | 'arrows';

export type AssistMode = 'kid' | 'pro';

export type CameraMode = 'chase' | 'cockpit' | 'cinematic';

export type PlayerMode = 'driving' | 'walking';

export type LiveryPattern = 'racing' | 'wave' | 'lightning' | 'classic';

export type RoofAccessory = 'horns6' | 'luggage' | 'stroboBar' | 'spoiler';

export type BumperStyle = 'chrome' | 'offroad' | 'sport';

export type WheelStyle = 'gold' | 'chrome' | 'racing';

export interface BusConfig {
  busName: string;
  bodyColor: string;
  accentColor: string;
  stripeColor: string;
  pattern: LiveryPattern;
  roofAccessory: RoofAccessory;
  bumperStyle: BumperStyle;
  wheelStyle: WheelStyle;
  underglowColor: string;
  underglowEnabled: boolean;
}

export interface CityInfo {
  id: string;
  name: string;
  subtitle: string;
  landmarkName: string;
  x: number;
  z: number;
  spawnYaw: number;
  color: string;
  roadT: number; // parametric position [0, 1) along the closed Jateng highway loop
  description: string;
}

export interface MissionState {
  active: boolean;
  fromCityId: string;
  toCityId: string;
  passengers: number;
  rewardCoins: number;
  completedTrips: number;
}

export interface HudSnapshot {
  speedKmh: number;
  gear: 'P' | 'R' | 'D';
  mode: PlayerMode;
  nearestCityId: string;
  nearestCityName: string;
  targetCityId: string;
  targetCityName: string;
  distanceToTargetM: number;
  headingDeg: number;
  busX: number;
  busZ: number;
  busYaw: number;
  charX: number;
  charZ: number;
  lightsOn: boolean;
  stroboOn: boolean;
  doorOpen: boolean;
  wipersOn: boolean;
  hazardOn: boolean;
  turnSignal: -1 | 0 | 1;
  activeHornId: string | null;
  coins: number;
  teloletCheers: number;
  nearTerminalCityId: string | null;
  mission: MissionState;
  steeringAngle: number; // -1 to 1
  nearbyHunterCount: number;
  distToBusM: number;
  canBoardBus: boolean;
  isBraking: boolean;
  isSprinting: boolean;
  nearbyGreetLabel: string | null;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  room: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steeringAngle: number;
  mode: PlayerMode;
  charX: number;
  charZ: number;
  charYaw: number;
  config: BusConfig;
  lightsOn: boolean;
  stroboOn: boolean;
  doorOpen: boolean;
  talking: boolean;
  lastHornId: string | null;
  lastHornTime: number;
}

export interface RadioMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface RoomSummary {
  room: string;
  players: number;
}

export interface BusFleetPreset {
  id: string;
  tagline: string;
  config: BusConfig;
}

export const BUS_FLEET_PRESETS: BusFleetPreset[] = [
  {
    id: 'arvind-banyumas',
    tagline: 'VIP Telolet · Biru Emas',
    config: {
      busName: 'ARVIND BANYUMAS',
      bodyColor: '#1d4ed8',
      accentColor: '#fbbf24',
      stripeColor: '#ffffff',
      pattern: 'lightning',
      roofAccessory: 'horns6',
      bumperStyle: 'sport',
      wheelStyle: 'gold',
      underglowColor: '#38bdf8',
      underglowEnabled: true,
    },
  },
  {
    id: 'satria-banyumas',
    tagline: 'Klasik Merah · Ombak',
    config: {
      busName: 'SATRIA BANYUMAS',
      bodyColor: '#e63946',
      accentColor: '#ffb703',
      stripeColor: '#ffffff',
      pattern: 'wave',
      roofAccessory: 'horns6',
      bumperStyle: 'chrome',
      wheelStyle: 'gold',
      underglowColor: '#00f5d4',
      underglowEnabled: true,
    },
  },
  {
    id: 'baturraden-trans',
    tagline: 'Wisata Gunung · Bagasi',
    config: {
      busName: 'BATURRADEN TRANS',
      bodyColor: '#059669',
      accentColor: '#a3e635',
      stripeColor: '#ffffff',
      pattern: 'classic',
      roofAccessory: 'luggage',
      bumperStyle: 'offroad',
      wheelStyle: 'chrome',
      underglowColor: '#4ade80',
      underglowEnabled: true,
    },
  },
  {
    id: 'cilacap-bahari',
    tagline: 'Strobo Pelangi · Balap',
    config: {
      busName: 'CILACAP BAHARI',
      bodyColor: '#ea580c',
      accentColor: '#facc15',
      stripeColor: '#1e293b',
      pattern: 'racing',
      roofAccessory: 'stroboBar',
      bumperStyle: 'sport',
      wheelStyle: 'racing',
      underglowColor: '#fb923c',
      underglowEnabled: true,
    },
  },
];

export const DEFAULT_BUS_CONFIG: BusConfig = { ...BUS_FLEET_PRESETS[0].config };

export const BUS_PRESET_PALETTES: Array<{
  id: string;
  name: string;
  bodyColor: string;
  accentColor: string;
  stripeColor: string;
  underglowColor: string;
}> = [
  {
    id: 'banyumas',
    name: 'Merah Banyumas',
    bodyColor: '#e63946',
    accentColor: '#ffb703',
    stripeColor: '#ffffff',
    underglowColor: '#00f5d4',
  },
  {
    id: 'satria',
    name: 'Biru Satria',
    bodyColor: '#1d4ed8',
    accentColor: '#38bdf8',
    stripeColor: '#fde047',
    underglowColor: '#38bdf8',
  },
  {
    id: 'basuri',
    name: 'Kuning Basuri',
    bodyColor: '#f59e0b',
    accentColor: '#dc2626',
    stripeColor: '#111827',
    underglowColor: '#fbbf24',
  },
  {
    id: 'slamet',
    name: 'Hijau Slamet',
    bodyColor: '#059669',
    accentColor: '#a3e635',
    stripeColor: '#ffffff',
    underglowColor: '#4ade80',
  },
  {
    id: 'pantura',
    name: 'Oranye Pantura',
    bodyColor: '#ea580c',
    accentColor: '#facc15',
    stripeColor: '#1e293b',
    underglowColor: '#fb923c',
  },
  {
    id: 'strobo',
    name: 'Ungu Strobo',
    bodyColor: '#7c3aed',
    accentColor: '#f472b6',
    stripeColor: '#e0f2fe',
    underglowColor: '#c084fc',
  },
  {
    id: 'ceria',
    name: 'Pink Ceria',
    bodyColor: '#ec4899',
    accentColor: '#fef08a',
    stripeColor: '#ffffff',
    underglowColor: '#f472b6',
  },
  {
    id: 'batik',
    name: 'Putih Batik',
    bodyColor: '#f8fafc',
    accentColor: '#b45309',
    stripeColor: '#0f766e',
    underglowColor: '#2dd4bf',
  },
];
