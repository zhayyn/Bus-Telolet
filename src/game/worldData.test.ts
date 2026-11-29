import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CENTRAL_JAVA_CITIES,
  TELOLET_SPOTS,
  findClosestRoadPoint,
  getDistanceToCity,
  getNearestCity,
  getNextCityId,
  getRoadSamples,
  groundHeightAt,
  sampleRoadAt,
} from './worldData';

test('Central Java highway loop samples continuously and wraps cleanly', () => {
  const s0 = sampleRoadAt(0);
  const s1 = sampleRoadAt(1);
  assert.ok(Math.abs(s0.x - s1.x) < 1e-6);
  assert.ok(Math.abs(s0.z - s1.z) < 1e-6);

  const samples = getRoadSamples(100);
  assert.equal(samples.length, 100);
  for (const s of samples) {
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z));
    const tLen = Math.hypot(s.tx, s.tz);
    assert.ok(Math.abs(tLen - 1) < 1e-5, 'tangent vector must be normalized');
  }
});

test('Baturraden highland has higher elevation than Banyumas valley', () => {
  const banyumas = CENTRAL_JAVA_CITIES.find((c) => c.id === 'banyumas')!;
  const baturraden = CENTRAL_JAVA_CITIES.find((c) => c.id === 'baturraden')!;
  assert.ok(banyumas && baturraden);

  const yBanyumas = groundHeightAt(banyumas.x, banyumas.z);
  const yBaturraden = groundHeightAt(baturraden.x, baturraden.z);
  assert.ok(yBaturraden > yBanyumas + 3.0, 'Baturraden should sit on highland slope');
});

test('All 5 Central Java cities sit directly on the road spline and resolve via nearest-city queries', () => {
  assert.equal(CENTRAL_JAVA_CITIES.length, 5);
  for (const city of CENTRAL_JAVA_CITIES) {
    const closest = findClosestRoadPoint(city.x, city.z);
    assert.ok(closest.distance < 2.5, `${city.name} should lie on the main road`);

    const nearest = getNearestCity(city.x + 1, city.z - 1);
    assert.equal(nearest.city.id, city.id);
    assert.ok(getDistanceToCity(city.x, city.z, city.id) < 1e-6);
  }

  assert.equal(getNextCityId('banyumas'), 'purwokerto');
  assert.equal(getNextCityId('cilacap'), 'banyumas');
});

test('Roadside Telolet Hunter spots sit beside the road without blocking pavement', () => {
  assert.ok(TELOLET_SPOTS.length >= 8);
  for (const spot of TELOLET_SPOTS) {
    const closest = findClosestRoadPoint(spot.x, spot.z);
    assert.ok(closest.distance > 5.0 && closest.distance < 12.0, `Spot ${spot.id} should stand safely roadside`);
  }
});
