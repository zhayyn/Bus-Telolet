import {
  CENTRAL_JAVA_CITIES,
  ROAD_WIDTH,
  TELOLET_SPOTS,
  WORLD_RADIUS,
  findClosestRoadPoint,
  getCityById,
  getDistanceToCity,
  getNearestCity,
  getNextCityId,
  groundHeightAt,
} from './worldData';
import type { AssistMode, MissionState, PlayerMode } from './types';

export interface VehicleInput {
  throttle: number; // 0 to 1
  brake: number; // 0 to 1 (also acts as reverse when stopped)
  steer: number; // -1 (left) to +1 (right)
  walkForward: number; // -1 (back) to +1 (forward) relative to camera
  walkStrafe: number; // -1 (left) to +1 (right) relative to camera
  walkCameraYaw: number; // camera forward azimuth in XZ plane (0 = +Z, +PI/2 = +X)
  sprint: boolean;
  jumpJustPressed: boolean;
}

export interface SimState {
  mode: PlayerMode;
  busX: number;
  busY: number;
  busZ: number;
  busYaw: number;
  speed: number; // m/s (forward positive, reverse negative)
  steeringAngle: number; // -1 to 1 smoothed
  wheelSpin: number;
  pitchTilt: number;
  rollTilt: number;
  isBraking: boolean;

  // GTA-style 360 free-roam walking character state
  charX: number;
  charY: number;
  charZ: number;
  charVy: number;
  charYaw: number;
  charWalkCycle: number;
  charGrounded: boolean;
  charWaveTimer: number;
  charSprinting: boolean;
  charSpeed: number;

  // Bus toggles
  lightsOn: boolean;
  stroboOn: boolean;
  doorOpen: boolean;
  wipersOn: boolean;
  hazardOn: boolean;
  turnSignal: -1 | 0 | 1;

  // Gameplay progression
  targetCityId: string;
  coins: number;
  teloletCheers: number;
  mission: MissionState;
  hunterCooldowns: Record<string, number>;
  greetCooldowns: Record<string, number>;
  lastNotification: string | null;
  notificationTimer: number;
}

export function createInitialSimState(): SimState {
  const banyumas = CENTRAL_JAVA_CITIES[0];
  const y = groundHeightAt(banyumas.x, banyumas.z);
  return {
    mode: 'driving',
    busX: banyumas.x,
    busY: y,
    busZ: banyumas.z,
    busYaw: banyumas.spawnYaw,
    speed: 0,
    steeringAngle: 0,
    wheelSpin: 0,
    pitchTilt: 0,
    rollTilt: 0,
    isBraking: false,

    charX: banyumas.x + 3.2,
    charY: y,
    charZ: banyumas.z,
    charVy: 0,
    charYaw: banyumas.spawnYaw,
    charWalkCycle: 0,
    charGrounded: true,
    charWaveTimer: 0,
    charSprinting: false,
    charSpeed: 0,

    lightsOn: true,
    stroboOn: true,
    doorOpen: false,
    wipersOn: false,
    hazardOn: false,
    turnSignal: 0,

    targetCityId: 'purwokerto',
    coins: 150,
    teloletCheers: 0,
    mission: {
      active: true,
      fromCityId: 'banyumas',
      toCityId: 'purwokerto',
      passengers: 12,
      rewardCoins: 120,
      completedTrips: 0,
    },
    hunterCooldowns: {},
    greetCooldowns: {},
    lastNotification: null,
    notificationTimer: 0,
  };
}

function normalizeAngleDiff(diff: number): number {
  let d = diff;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function stepSimulation(
  state: SimState,
  input: VehicleInput,
  assistMode: AssistMode,
  rawDt: number,
): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  if (state.notificationTimer > 0) {
    state.notificationTimer = Math.max(0, state.notificationTimer - dt);
    if (state.notificationTimer === 0) {
      state.lastNotification = null;
    }
  }

  for (const key of Object.keys(state.hunterCooldowns)) {
    state.hunterCooldowns[key] = Math.max(0, state.hunterCooldowns[key] - dt);
    if (state.hunterCooldowns[key] <= 0) delete state.hunterCooldowns[key];
  }
  for (const key of Object.keys(state.greetCooldowns)) {
    state.greetCooldowns[key] = Math.max(0, state.greetCooldowns[key] - dt);
    if (state.greetCooldowns[key] <= 0) delete state.greetCooldowns[key];
  }

  if (state.mode === 'driving') {
    stepBusDriving(state, input, assistMode, dt);
    state.charX = state.busX;
    state.charY = state.busY;
    state.charZ = state.busZ;
    state.charYaw = state.busYaw;
    state.charSprinting = false;
    state.charSpeed = 0;
  } else {
    // Bus smoothly brakes to a halt when parked without driver
    state.isBraking = Math.abs(state.speed) > 0.1;
    state.speed *= Math.exp(-5.0 * dt);
    if (Math.abs(state.speed) < 0.05) state.speed = 0;
    state.busX += Math.sin(state.busYaw) * state.speed * dt;
    state.busZ += Math.cos(state.busYaw) * state.speed * dt;
    state.busY = groundHeightAt(state.busX, state.busZ);
    state.pitchTilt *= Math.exp(-7 * dt);
    state.rollTilt *= Math.exp(-7 * dt);
    stepCharacterWalking(state, input, dt);
  }

  checkTerminalMission(state);
}

/**
 * Responsive Ackermann-inspired bus driving physics tuned for smooth, realistic
 * web handling and kid-friendly stability.
 */
function stepBusDriving(
  state: SimState,
  input: VehicleInput,
  assistMode: AssistMode,
  dt: number,
): void {
  const maxSpeed = assistMode === 'kid' ? 22 : 32; // ~79 km/h kid, ~115 km/h pro
  const maxReverse = -9.5;
  const accelRate = assistMode === 'kid' ? 12.2 : 16.0;
  const brakeRate = 25;
  const wheelbase = 4.35; // meters between front & rear axles

  // Speed-sensitive steering smoothing & spring-return to center
  const steerInput = Math.max(-1, Math.min(1, input.steer));
  const steerLerp = Math.abs(steerInput) < 0.04 ? 10.5 : assistMode === 'kid' ? 8.2 : 12.0;
  state.steeringAngle += (steerInput - state.steeringAngle) * (1 - Math.exp(-steerLerp * dt));
  if (Math.abs(steerInput) < 0.02 && Math.abs(state.steeringAngle) < 0.008) {
    state.steeringAngle = 0;
  }

  const prevSpeed = state.speed;
  state.isBraking = false;

  if (input.throttle > 0.02) {
    // Progressive torque curve: strong launch, smooth approach to top speed
    const speedRatio = Math.max(0, state.speed / maxSpeed);
    const torqueCurve = 1.05 - 0.35 * speedRatio;
    state.speed += input.throttle * accelRate * torqueCurve * dt;
  } else if (input.brake > 0.02) {
    if (state.speed > 0.35) {
      state.isBraking = true;
      state.speed = Math.max(0, state.speed - input.brake * brakeRate * dt);
    } else {
      state.speed -= input.brake * 8.8 * dt;
    }
  } else {
    // Natural rolling & aerodynamic drag
    const drag = 0.95 + Math.abs(state.speed) * 0.022;
    state.speed *= Math.exp(-drag * dt);
    if (Math.abs(state.speed) < 0.08) state.speed = 0;
  }

  // Gentle off-road grass resistance
  const roadInfo = findClosestRoadPoint(state.busX, state.busZ);
  const offRoad = roadInfo.distance > ROAD_WIDTH * 0.65;
  if (offRoad && Math.abs(state.speed) > 13) {
    state.speed *= Math.exp(-1.1 * dt);
  }

  state.speed = Math.max(maxReverse, Math.min(maxSpeed, state.speed));

  // Bicycle / Ackermann steering geometry: yawRate = (v / L) * tan(delta)
  // Max front-wheel angle tightens gracefully at highway speed so kids never spin out!
  const speedNorm = Math.min(1, Math.abs(state.speed) / 28);
  const maxWheelAngleRad = assistMode === 'kid' ? 0.56 - 0.24 * speedNorm : 0.62 - 0.22 * speedNorm;
  const wheelDelta = state.steeringAngle * maxWheelAngleRad;
  const yawRate = (state.speed / wheelbase) * Math.tan(wheelDelta);

  // Right steer (+1) turns clockwise in XZ (decreases yaw where +Z is 0 and +X is +PI/2)
  state.busYaw -= yawRate * dt;

  // Kid-friendly gentle lane-keep assist when steering input is released on-road
  if (
    assistMode === 'kid' &&
    Math.abs(steerInput) < 0.05 &&
    state.speed > 2.5 &&
    roadInfo.distance < ROAD_WIDTH * 0.95
  ) {
    const yawDiff = normalizeAngleDiff(roadInfo.sample.yaw - state.busYaw);
    if (Math.abs(yawDiff) < 0.68) {
      state.busYaw += yawDiff * 1.55 * dt;
    }
  }

  state.busX += Math.sin(state.busYaw) * state.speed * dt;
  state.busZ += Math.cos(state.busYaw) * state.speed * dt;

  // Keep bus inside playable Central Java scenic boundary
  const distFromCenter = Math.hypot(state.busX, state.busZ);
  if (distFromCenter > WORLD_RADIUS) {
    const scale = WORLD_RADIUS / distFromCenter;
    state.busX *= scale;
    state.busZ *= scale;
    state.speed *= 0.6;
  }

  state.busY = groundHeightAt(state.busX, state.busZ);
  state.wheelSpin += (state.speed / 0.52) * dt;

  // Realistic chassis suspension pitch (accel squat / brake nose-dive) & lateral body roll
  const accel = (state.speed - prevSpeed) / Math.max(dt, 0.001);
  const targetPitch = Math.max(-0.055, Math.min(0.055, -accel * 0.0026));
  const lateralG = state.speed * yawRate;
  const targetRoll = Math.max(-0.085, Math.min(0.085, lateralG * 0.0068));
  const tiltDamp = 1 - Math.exp(-9 * dt);
  state.pitchTilt += (targetPitch - state.pitchTilt) * tiltDamp;
  state.rollTilt += (targetRoll - state.rollTilt) * tiltDamp;
}

/**
 * GTA-style 360-degree camera-relative free-roam walking & sprinting controller.
 * Moving W/A/S/D or dragging the 360° analog thumbstick smoothly rotates the cute
 * driver toward their travel vector relative to the 3rd-person orbit camera.
 */
function stepCharacterWalking(state: SimState, input: VehicleInput, dt: number): void {
  const inFwd = Math.max(-1, Math.min(1, input.walkForward));
  const inRight = Math.max(-1, Math.min(1, input.walkStrafe));
  const mag = Math.min(1, Math.hypot(inFwd, inRight));

  state.charSprinting = Boolean(input.sprint && mag > 0.15);
  const maxWalkSpeed = state.charSprinting ? 10.2 : 5.8;

  if (mag > 0.05) {
    // Camera forward vector in XZ: (sin(camYaw), cos(camYaw))
    // Camera right vector in XZ: (-cos(camYaw), sin(camYaw))
    const sinC = Math.sin(input.walkCameraYaw);
    const cosC = Math.cos(input.walkCameraYaw);
    const worldDx = sinC * inFwd - cosC * inRight;
    const worldDz = cosC * inFwd + sinC * inRight;
    const len = Math.hypot(worldDx, worldDz) || 1;
    const dirX = worldDx / len;
    const dirZ = worldDz / len;

    // Smoothly turn character body to face movement direction (GTA style!)
    const targetYaw = Math.atan2(dirX, dirZ);
    const yawDiff = normalizeAngleDiff(targetYaw - state.charYaw);
    state.charYaw += yawDiff * (1 - Math.exp(-13 * dt));

    const moveSpeed = maxWalkSpeed * mag;
    state.charSpeed = moveSpeed;
    const nextX = state.charX + dirX * moveSpeed * dt;
    const nextZ = state.charZ + dirZ * moveSpeed * dt;

    // Smooth sliding collision against parked bus hull so character walks cleanly around the bus
    const dx = nextX - state.busX;
    const dz = nextZ - state.busZ;
    const cosY = Math.cos(-state.busYaw);
    const sinY = Math.sin(-state.busYaw);
    const localX = dx * cosY - dz * sinY;
    const localZ = dx * sinY + dz * cosY;
    const insideBus = Math.abs(localX) < 1.65 && Math.abs(localZ) < 4.15;
    if (!insideBus) {
      state.charX = nextX;
      state.charZ = nextZ;
    }

    // Gait cycle synced accurately to actual distance traveled
    state.charWalkCycle += moveSpeed * dt * (state.charSprinting ? 2.5 : 3.0);
  } else {
    state.charSpeed *= Math.exp(-12 * dt);
    if (state.charSpeed < 0.05) state.charSpeed = 0;
  }

  // Clamp character inside playable Central Java world
  const distFromCenter = Math.hypot(state.charX, state.charZ);
  if (distFromCenter > WORLD_RADIUS) {
    const scale = WORLD_RADIUS / distFromCenter;
    state.charX *= scale;
    state.charZ *= scale;
  }

  // Hop / Jump with crisp gravity
  const groundY = groundHeightAt(state.charX, state.charZ);
  if (input.jumpJustPressed && state.charGrounded) {
    state.charVy = 6.6;
    state.charGrounded = false;
  }

  state.charVy -= 18.5 * dt;
  state.charY += state.charVy * dt;
  if (state.charY <= groundY) {
    state.charY = groundY;
    state.charVy = 0;
    state.charGrounded = true;
  }

  if (state.charWaveTimer > 0) {
    state.charWaveTimer = Math.max(0, state.charWaveTimer - dt);
  }
}

export function getDistanceToBusDoor(state: SimState): number {
  const doorX = state.busX + Math.cos(state.busYaw) * 1.5 + Math.sin(state.busYaw) * 1.8;
  const doorZ = state.busZ - Math.sin(state.busYaw) * 1.5 + Math.cos(state.busYaw) * 1.8;
  return Math.hypot(state.charX - doorX, state.charZ - doorZ);
}

export function getNearbyGreetTarget(state: SimState): { id: string; label: string } | null {
  if (state.mode !== 'walking') return null;
  for (const spot of TELOLET_SPOTS) {
    if (Math.hypot(state.charX - spot.x, state.charZ - spot.z) < 9.5) {
      return { id: spot.id, label: spot.label };
    }
  }
  const { city, distance } = getNearestCity(state.charX, state.charZ);
  if (distance < 15) {
    return { id: `city-${city.id}`, label: `Warga ${city.name}` };
  }
  return null;
}

export function greetNearbyNpc(state: SimState): { greeted: boolean; bonusCoins: number; label: string | null } {
  state.charWaveTimer = 1.6;
  const target = getNearbyGreetTarget(state);
  if (!target) {
    return { greeted: false, bonusCoins: 0, label: null };
  }
  if (state.greetCooldowns[target.id]) {
    state.lastNotification = `Kamu melambaikan tangan ke ${target.label}!`;
    state.notificationTimer = 2.0;
    return { greeted: true, bonusCoins: 0, label: target.label };
  }
  state.greetCooldowns[target.id] = 20;
  const bonusCoins = 15;
  state.coins += bonusCoins;
  state.lastNotification = `Halo ${target.label}! +${bonusCoins} Koin persahabatan!`;
  state.notificationTimer = 2.6;
  return { greeted: true, bonusCoins, label: target.label };
}

export function togglePlayerMode(state: SimState): { changed: boolean; reason?: string } {
  if (state.mode === 'driving') {
    if (Math.abs(state.speed) > 4.5) {
      state.lastNotification = 'Pelankan bus dulu untuk turun jalan-jalan!';
      state.notificationTimer = 2.4;
      return { changed: false, reason: 'too-fast' };
    }
    state.mode = 'walking';
    state.doorOpen = true;
    // Place character beside the bus passenger door with clear sightline
    const sideX = Math.cos(state.busYaw) * 3.8 + Math.sin(state.busYaw) * 1.4;
    const sideZ = -Math.sin(state.busYaw) * 3.8 + Math.cos(state.busYaw) * 1.4;
    state.charX = state.busX + sideX;
    state.charZ = state.busZ + sideZ;
    state.charY = groundHeightAt(state.charX, state.charZ);
    state.charVy = 0;
    state.charGrounded = true;
    state.charYaw = state.busYaw;
    state.lastNotification = 'Mode Bebas Jalan-Jalan! Geser layar untuk putar kamera 360°, Shift untuk lari.';
    state.notificationTimer = 3.2;
    return { changed: true };
  }

  // Walking -> Driving (kid-friendly boarding from anywhere, highlights proximity near door)
  const distToBus = getDistanceToBusDoor(state);
  if (distToBus > 12) {
    state.lastNotification = 'Kembali masuk ke kursi sopir bus!';
    state.notificationTimer = 2.0;
  }
  state.mode = 'driving';
  state.doorOpen = false;
  return { changed: true };
}

export function teleportToCity(state: SimState, cityId: string): void {
  const city = getCityById(cityId);
  const y = groundHeightAt(city.x, city.z);
  state.busX = city.x;
  state.busY = y;
  state.busZ = city.z;
  state.busYaw = city.spawnYaw;
  state.speed = 0;
  state.steeringAngle = 0;
  state.mode = 'driving';
  state.charX = city.x;
  state.charY = y;
  state.charZ = city.z;
  state.targetCityId = getNextCityId(city.id);
  state.lastNotification = `Tiba di Terminal ${city.name}!`;
  state.notificationTimer = 2.8;
}

export function triggerTeloletCheck(state: SimState): { cheeredCount: number; bonusCoins: number } {
  let cheeredCount = 0;
  for (const spot of TELOLET_SPOTS) {
    if (state.hunterCooldowns[spot.id]) continue;
    const d = Math.hypot(state.busX - spot.x, state.busZ - spot.z);
    if (d <= 26) {
      state.hunterCooldowns[spot.id] = 15;
      cheeredCount += 1;
    }
  }

  if (cheeredCount > 0) {
    const bonusCoins = cheeredCount * 25;
    state.coins += bonusCoins;
    state.teloletCheers += cheeredCount;
    state.lastNotification = `OM TELOLET OM! +${bonusCoins} Koin dari warga pinggir jalan!`;
    state.notificationTimer = 2.6;
    return { cheeredCount, bonusCoins };
  }

  return { cheeredCount: 0, bonusCoins: 0 };
}

function checkTerminalMission(state: SimState): void {
  if (!state.mission.active) return;
  const distToDest = getDistanceToCity(state.busX, state.busZ, state.mission.toCityId);
  if (distToDest < 15 && Math.abs(state.speed) < 9) {
    const destCity = getCityById(state.mission.toCityId);
    const nextDestId = getNextCityId(destCity.id);
    const nextDestCity = getCityById(nextDestId);

    state.coins += state.mission.rewardCoins;
    state.mission.completedTrips += 1;
    state.mission.fromCityId = destCity.id;
    state.mission.toCityId = nextDestId;
    state.mission.passengers = 10 + ((state.mission.completedTrips * 3) % 14);
    state.mission.rewardCoins = 120 + (state.mission.completedTrips % 4) * 20;
    state.targetCityId = nextDestId;
    state.lastNotification = `Sampai di ${destCity.name}! +${state.mission.rewardCoins} Koin · Tujuan berikutnya: ${nextDestCity.name}`;
    state.notificationTimer = 3.8;
  }
}

export function getNearTerminalCityId(state: SimState): string | null {
  const { city, distance } = getNearestCity(state.busX, state.busZ);
  return distance < 18 ? city.id : null;
}
