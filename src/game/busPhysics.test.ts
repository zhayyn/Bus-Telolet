import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSimState,
  greetNearbyNpc,
  stepSimulation,
  teleportToCity,
  togglePlayerMode,
  triggerTeloletCheck,
  type VehicleInput,
} from './busPhysics';
import { TELOLET_SPOTS, getCityById } from './worldData';

const IDLE_INPUT: VehicleInput = {
  throttle: 0,
  brake: 0,
  steer: 0,
  walkForward: 0,
  walkStrafe: 0,
  walkCameraYaw: 0,
  sprint: false,
  jumpJustPressed: false,
};

test('Mini bus spawns cleanly in Banyumas and accelerates forward with realistic Ackermann steering', () => {
  const state = createInitialSimState();
  const startX = state.busX;
  const startZ = state.busZ;
  const startYaw = state.busYaw;

  for (let i = 0; i < 40; i++) {
    stepSimulation(state, { ...IDLE_INPUT, throttle: 1, steer: 0.6 }, 'kid', 0.05);
  }

  assert.ok(state.speed > 10, 'bus should accelerate smoothly');
  assert.ok(Math.hypot(state.busX - startX, state.busZ - startZ) > 12, 'bus should travel forward');
  assert.ok(Math.abs(state.busYaw - startYaw) > 0.25, 'Ackermann steering should turn the bus');
  assert.ok(Math.abs(state.rollTilt) > 0.005, 'bus chassis should exhibit cornering roll');
});

test('Kid mode caps max speed lower than Pro mode for safe young-child handling', () => {
  const kidState = createInitialSimState();
  const proState = createInitialSimState();

  for (let i = 0; i < 50; i++) {
    stepSimulation(kidState, { ...IDLE_INPUT, throttle: 1 }, 'kid', 0.05);
    stepSimulation(proState, { ...IDLE_INPUT, throttle: 1 }, 'pro', 0.05);
  }

  assert.ok(
    proState.speed > kidState.speed + 4,
    `Pro (${proState.speed.toFixed(1)}) should exceed Kid (${kidState.speed.toFixed(1)})`,
  );
});

test('GTA-style 360 camera-relative walking, sprinting, jumping, greeting, and re-entering bus', () => {
  const state = createInitialSimState();
  state.speed = 12;
  assert.equal(togglePlayerMode(state).changed, false, 'cannot exit bus while driving fast');

  state.speed = 0;
  assert.equal(togglePlayerMode(state).changed, true);
  assert.equal(state.mode, 'walking');
  assert.equal(state.doorOpen, true);

  // Walk relative to camera facing +X (walkCameraYaw = Math.PI / 2)
  const startX = state.charX;
  stepSimulation(
    state,
    { ...IDLE_INPUT, walkForward: 1, walkCameraYaw: Math.PI / 2, sprint: true, jumpJustPressed: true },
    'kid',
    0.05,
  );
  assert.equal(state.charGrounded, false, 'character should jump');
  assert.equal(state.charSprinting, true, 'character should sprint');

  for (let i = 0; i < 20; i++) {
    stepSimulation(
      state,
      { ...IDLE_INPUT, walkForward: 1, walkCameraYaw: Math.PI / 2, sprint: true },
      'kid',
      0.05,
    );
  }
  assert.ok(state.charX - startX > 7, 'sprinting along camera +X should move character rapidly along +X');

  // Greet nearby Banyumas citizens on foot
  const coinsBefore = state.coins;
  const greet = greetNearbyNpc(state);
  assert.equal(greet.greeted, true);
  assert.equal(state.coins, coinsBefore + greet.bonusCoins);

  // Re-enter bus
  assert.equal(togglePlayerMode(state).changed, true);
  assert.equal(state.mode, 'driving');
  assert.equal(state.doorOpen, false);
});

test('Honking Telolet near roadside kids awards coins and enforces spot cooldown', () => {
  const state = createInitialSimState();
  const spot = TELOLET_SPOTS[0];
  state.busX = spot.x;
  state.busZ = spot.z;
  const initialCoins = state.coins;

  const first = triggerTeloletCheck(state);
  assert.ok(first.cheeredCount >= 1);
  assert.equal(state.coins, initialCoins + first.bonusCoins);

  const second = triggerTeloletCheck(state);
  assert.equal(second.cheeredCount, 0);
});

test('Teleporting to a city moves bus to that terminal and updates GPS destination', () => {
  const state = createInitialSimState();
  teleportToCity(state, 'baturraden');
  const baturraden = getCityById('baturraden');
  assert.ok(Math.hypot(state.busX - baturraden.x, state.busZ - baturraden.z) < 0.1);
  assert.equal(state.targetCityId, 'kebumen');
});
