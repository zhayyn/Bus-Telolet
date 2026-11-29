import * as THREE from 'three';
import {
  CENTRAL_JAVA_CITIES,
  ROAD_WIDTH,
  TELOLET_SPOTS,
  findClosestRoadPoint,
  getCachedRoadSamples,
  groundHeightAt,
  sampleRoadAt,
} from './worldData';
import { createCuteCharacterMesh, type CharacterVisualHandle } from './busMesh';

export interface HunterNpcInstance {
  id: string;
  x: number;
  z: number;
  kids: CharacterVisualHandle[];
  cheerTimer: number;
}

export interface ParticlePoolHandle {
  emitBurst: (x: number, y: number, z: number, count: number, colorHex: number) => void;
  update: (dt: number) => void;
}

export interface CentralJavaWorldHandle {
  hunters: HunterNpcInstance[];
  beaconPivot: THREE.Object3D;
  beaconBeam: THREE.Object3D;
  gpsBeaconGroup: THREE.Group;
  cloudsGroup: THREE.Group;
  particles: ParticlePoolHandle;
  updateWorld: (dt: number, elapsed: number, targetCityId: string) => void;
  triggerHunterCheers: (busX: number, busZ: number) => void;
}

function createRoadTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm Javanese asphalt with subtle grain
  ctx.fillStyle = '#333b44';
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 1600; i++) {
    const px = (i * 73) % 256;
    const py = (i * 197) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(px, py, 2, 2);
  }

  // Side white shoulder markings
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(14, 0, 8, 512);
  ctx.fillRect(234, 0, 8, 512);

  // Dashed yellow Indonesian highway center line
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(123, 28, 10, 180);
  ctx.fillRect(123, 284, 10, 180);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSignCanvasTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  borderColor: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 500, 132);

  ctx.fillStyle = '#fef08a';
  ctx.font = '800 42px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 54);

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 256, 104);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function buildTerrainMesh(scene: THREE.Scene): void {
  const size = 560;
  const segs = 110;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    // Rich biome coloring across Central Java
    if (y > 32) {
      // Mount Slamet misty slate peak
      c.set('#556b5e').lerp(new THREE.Color('#cbd5e1'), Math.min(1, (y - 52) / 28));
    } else if (x < -104 && z > 10) {
      // Cilacap warm sandy beach coastline
      c.set('#e7c78a');
    } else if (x < -20 && z < -20 && x > -115) {
      // Kebumen golden-emerald rice paddies (Sawah)
      const paddyWave = (Math.sin(x * 0.22) * Math.cos(z * 0.22) + 1) * 0.5;
      c.set('#6fb844').lerp(new THREE.Color('#a4c93d'), paddyWave);
    } else if (y > 2.2) {
      // Baturraden deep pine mountain green
      c.set('#2d7a4f');
    } else {
      // Lush Banyumas & Purwokerto tropical green
      const checker = (Math.sin(x * 0.08) + Math.cos(z * 0.08)) * 0.5;
      c.set('#4ea847').lerp(new THREE.Color('#3c8c40'), (checker + 1) * 0.5);
    }

    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });

  const terrain = new THREE.Mesh(geo, mat);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Cilacap Teluk Penyu Ocean Water Plane
  const oceanGeo = new THREE.PlaneGeometry(240, 260);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5c6,
    roughness: 0.22,
    metalness: 0.18,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.set(-225, -0.35, 115);
  scene.add(ocean);
}

function buildRoadRibbon(scene: THREE.Scene, maxAniso: number): void {
  const samples = getCachedRoadSamples();
  const n = samples.length;
  const halfW = ROAD_WIDTH * 0.5;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let accLen = 0;
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    if (i > 0) {
      const prev = samples[(i - 1) % n];
      accLen += Math.hypot(s.x - prev.x, s.z - prev.z);
    }

    const lx = s.x - s.nx * halfW;
    const lz = s.z - s.nz * halfW;
    const rx = s.x + s.nx * halfW;
    const rz = s.z + s.nz * halfW;

    // Slight elevation offset above terrain to completely prevent Z-fighting
    const ly = Math.max(s.y, groundHeightAt(lx, lz)) + 0.08;
    const ry = Math.max(s.y, groundHeightAt(rx, rz)) + 0.08;

    positions.push(lx, ly, lz, rx, ry, rz);
    const vCoord = accLen / 12;
    uvs.push(0, vCoord, 1, vCoord);

    if (i < n) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2);
      indices.push(base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createRoadTexture(maxAniso),
    roughness: 0.82,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const roadMesh = new THREE.Mesh(geo, roadMat);
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);
}

function buildCityGapura(
  scene: THREE.Scene,
  roadT: number,
  title: string,
  subtitle: string,
  accentHex: string,
  maxAniso: number,
): void {
  const s = sampleRoadAt(roadT);
  const archGroup = new THREE.Group();
  archGroup.position.set(s.x, s.y, s.z);
  archGroup.rotation.y = s.yaw;

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xf1e6d2, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(accentHex), roughness: 0.5 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5b82e, roughness: 0.3, metalness: 0.6 });

  const span = ROAD_WIDTH + 2.4;
  [-span * 0.5, span * 0.5].forEach((px) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.4), stoneMat);
    base.position.set(px, 0.6, 0);
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.0, 6.2, 1.0), stoneMat);
    col.position.set(px, 3.8, 0);
    col.castShadow = true;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.2, 4), roofMat);
    cap.rotation.y = Math.PI / 4;
    cap.position.set(px, 7.5, 0);
    archGroup.add(base, col, cap);
  });

  const beam = new THREE.Mesh(new THREE.BoxGeometry(span + 1.2, 1.45, 0.9), stoneMat);
  beam.position.set(0, 6.5, 0);
  beam.castShadow = true;

  const crown = new THREE.Mesh(new THREE.BoxGeometry(span + 1.8, 0.32, 1.2), roofMat);
  crown.position.set(0, 7.35, 0);

  const ornament = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.1, 4), goldMat);
  ornament.rotation.y = Math.PI / 4;
  ornament.position.set(0, 8.0, 0);

  const signTex = createSignCanvasTexture(title, subtitle, '#132a36', accentHex, maxAniso);
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 });
  const signFront = new THREE.Mesh(new THREE.PlaneGeometry(span - 1.6, 1.2), signMat);
  signFront.position.set(0, 6.5, 0.48);
  const signBack = signFront.clone();
  signBack.rotation.y = Math.PI;
  signBack.position.z = -0.48;

  archGroup.add(beam, crown, ornament, signFront, signBack);
  scene.add(archGroup);
}

function buildJogloHouse(x: number, z: number, yaw: number, roofColor: number): THREE.Group {
  const g = new THREE.Group();
  const y = groundHeightAt(x, z);
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 0.5, 5.4),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 }),
  );
  plinth.position.y = 0.25;

  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.5, 4.4),
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.78 }),
  );
  walls.position.y = 1.75;
  walls.castShadow = true;

  const roofMat = new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.62 });
  const lowerRoof = new THREE.Mesh(new THREE.ConeGeometry(4.8, 1.5, 4), roofMat);
  lowerRoof.rotation.y = Math.PI / 4;
  lowerRoof.position.y = 3.65;
  lowerRoof.castShadow = true;

  const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.8, 4), roofMat);
  upperRoof.rotation.y = Math.PI / 4;
  upperRoof.position.y = 4.95;

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.8, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }),
  );
  door.position.set(0, 1.4, 2.22);

  g.add(plinth, walls, lowerRoof, upperRoof, door);
  return g;
}

function buildTerminalBay(scene: THREE.Scene, cityId: string, roadT: number, colorHex: string): void {
  const s = sampleRoadAt(roadT);
  const sideOffset = -(ROAD_WIDTH * 0.5 + 4.4);
  const bx = s.x + s.nx * sideOffset;
  const bz = s.z + s.nz * sideOffset;
  const by = groundHeightAt(bx, bz);

  const shelter = new THREE.Group();
  shelter.position.set(bx, by, bz);
  shelter.rotation.y = s.yaw;

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.2, 10.5),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }),
  );
  pad.position.y = 0.1;

  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.26, 9.8),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(colorHex), roughness: 0.45 }),
  );
  canopy.position.y = 3.5;
  canopy.castShadow = true;

  const postGeo = new THREE.CylinderGeometry(0.12, 0.12, 3.4, 8);
  const postMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.6 });
  [-4.2, 0, 4.2].forEach((pz) => {
    const p = new THREE.Mesh(postGeo, postMat);
    p.position.set(-1.6, 1.75, pz);
    shelter.add(p);
  });

  // Glowing ground ring marker on the road shoulder for passenger boarding
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.4, 28),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex),
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(4.4, 0.16, 0);

  // Waiting cute passengers at terminal
  const p1 = createCuteCharacterMesh({ shirtColor: '#f59e0b', hatColor: '#ef4444', scale: 0.92 });
  p1.root.position.set(0.4, 0.2, -1.5);
  p1.root.rotation.y = Math.PI / 2;
  const p2 = createCuteCharacterMesh({ shirtColor: '#38bdf8', hatColor: '#10b981', scale: 0.85 });
  p2.root.position.set(0.5, 0.2, 1.4);
  p2.root.rotation.y = Math.PI / 2;

  shelter.add(pad, canopy, ring, p1.root, p2.root);
  shelter.name = `terminal-${cityId}`;
  scene.add(shelter);
}

function buildCityLandmarks(scene: THREE.Scene, maxAniso: number): {
  beaconPivot: THREE.Object3D;
  beaconBeam: THREE.Object3D;
} {
  // City Archways & Terminals
  buildCityGapura(scene, 0.025, 'BANYUMAS', 'ALUN-ALUN & PENDOPO', '#ef4444', maxAniso);
  buildCityGapura(scene, 0.19, 'PURWOKERTO', 'MENARA TERATAI', '#f59e0b', maxAniso);
  buildCityGapura(scene, 0.39, 'BATURRADEN', 'LERENG GUNUNG SLAMET', '#10b981', maxAniso);
  buildCityGapura(scene, 0.59, 'KEBUMEN', 'TUGU LAWET & SAWAH', '#3b82f6', maxAniso);
  buildCityGapura(scene, 0.79, 'CILACAP', 'PANTAI TELUK PENYU', '#06b6d4', maxAniso);

  CENTRAL_JAVA_CITIES.forEach((city) => {
    buildTerminalBay(scene, city.id, city.roadT, city.color);
  });

  // 1. BANYUMAS: Iconic Pendopo Si Panji + Javanese Village Houses
  const pendopo = new THREE.Group();
  const px = -2;
  const pz = 70;
  pendopo.position.set(px, groundHeightAt(px, pz), pz);
  const pBase = new THREE.Mesh(
    new THREE.BoxGeometry(14, 0.8, 12),
    new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.82 }),
  );
  pBase.position.y = 0.4;
  const pRoof1 = new THREE.Mesh(
    new THREE.ConeGeometry(10.5, 2.8, 4),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.6 }),
  );
  pRoof1.rotation.y = Math.PI / 4;
  pRoof1.position.y = 5.1;
  pRoof1.castShadow = true;
  const pRoof2 = new THREE.Mesh(
    new THREE.ConeGeometry(5.2, 3.2, 4),
    new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.55 }),
  );
  pRoof2.rotation.y = Math.PI / 4;
  pRoof2.position.y = 7.6;
  const sokoMat = new THREE.MeshStandardMaterial({ color: 0x5c3012, roughness: 0.65 });
  const sokoGeo = new THREE.CylinderGeometry(0.24, 0.28, 3.8, 10);
  [
    [-4.8, -3.8],
    [4.8, -3.8],
    [-4.8, 3.8],
    [4.8, 3.8],
    [-1.8, -1.6],
    [1.8, -1.6],
    [-1.8, 1.6],
    [1.8, 1.6],
  ].forEach(([sx, sz]) => {
    const col = new THREE.Mesh(sokoGeo, sokoMat);
    col.position.set(sx, 2.4, sz);
    pendopo.add(col);
  });
  pendopo.add(pBase, pRoof1, pRoof2);
  scene.add(pendopo);

  // 2. PURWOKERTO: Tall Menara Teratai Purwokerto (Lotus Tower Landmark visible from afar!)
  const teratai = new THREE.Group();
  const tx = 76;
  const tz = 18;
  teratai.position.set(tx, groundHeightAt(tx, tz), tz);
  const tWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.25 });
  const tGold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.22, metalness: 0.78 });
  const tGlass = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.4,
  });

  const tBase = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 7.2, 3.2, 12), tWhite);
  tBase.position.y = 1.6;
  const tShaft = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 3.2, 26, 12), tWhite);
  tShaft.position.y = 15;
  tShaft.castShadow = true;
  const tDeck = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 3.4, 3.2, 12), tGlass);
  tDeck.position.y = 28.5;
  const tCrown = new THREE.Mesh(new THREE.ConeGeometry(4.8, 6.2, 8), tGold);
  tCrown.position.y = 33.2;
  const tSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.5, 7, 8), tGold);
  tSpire.position.y = 38.5;

  // Lotus petals around crown
  const petalGeo = new THREE.ConeGeometry(1.5, 4.6, 4);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, tGold);
    petal.position.set(Math.cos(ang) * 4.4, 30.8, Math.sin(ang) * 4.4);
    petal.rotation.z = -Math.cos(ang) * 0.45;
    petal.rotation.x = Math.sin(ang) * 0.45;
    teratai.add(petal);
  }
  teratai.add(tBase, tShaft, tDeck, tCrown, tSpire);
  scene.add(teratai);

  // 3. BATURRADEN: Waterfall Cliff & Mountain Park Pavilion
  const baturGroup = new THREE.Group();
  const bx = 38;
  const bz = -126;
  baturGroup.position.set(bx, groundHeightAt(bx, bz), bz);
  const cliff = new THREE.Mesh(
    new THREE.DodecahedronGeometry(11, 1),
    new THREE.MeshStandardMaterial({ color: 0x57636c, roughness: 0.92 }),
  );
  cliff.scale.set(1.4, 1.3, 0.9);
  cliff.position.y = 6;
  const waterfall = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 12),
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.3,
      roughness: 0.15,
    }),
  );
  waterfall.position.set(0, 6.2, 8.8);
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(7.2, 20),
    new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.2 }),
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(0, 0.25, 11.5);
  baturGroup.add(cliff, waterfall, pond);
  scene.add(baturGroup);

  // 4. KEBUMEN: Tugu Lawet Monument + SPBU Rest Area
  const tugu = new THREE.Group();
  const kx = -64;
  const kz = -46;
  tugu.position.set(kx, groundHeightAt(kx, kz), kz);
  const tuguPed = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8, 4.6, 2.2, 12),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 }),
  );
  tuguPed.position.y = 1.1;
  const tuguPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.6, 9.5, 10),
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 }),
  );
  tuguPillar.position.y = 6.8;
  tuguPillar.castShadow = true;
  const tuguOrb = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.8, 0),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.25, metalness: 0.75 }),
  );
  tuguOrb.position.y = 12.6;
  tugu.add(tuguPed, tuguPillar, tuguOrb);
  scene.add(tugu);

  // 5. CILACAP: Tall Coastal Lighthouse (Mercusuar Teluk Penyu) with rotating beacon!
  const lighthouse = new THREE.Group();
  const cx = -114;
  const cz = 54;
  lighthouse.position.set(cx, groundHeightAt(cx, cz), cz);

  const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(2.8 - i * 0.24, 3.04 - i * 0.24, 3.2, 14),
      i % 2 === 0 ? whiteMat : redMat,
    );
    seg.position.y = 1.6 + i * 3.2;
    seg.castShadow = true;
    lighthouse.add(seg);
  }
  const lanternRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(1.45, 1.45, 2.2, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    }),
  );
  lanternRoom.position.y = 20.6;
  const lhCap = new THREE.Mesh(new THREE.ConeGeometry(1.9, 2.4, 12), redMat);
  lhCap.position.y = 22.8;

  const beaconPivot = new THREE.Group();
  beaconPivot.position.y = 20.6;
  const beaconBeam = new THREE.Mesh(
    new THREE.ConeGeometry(2.6, 18, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beaconBeam.rotation.z = -Math.PI / 2;
  beaconBeam.position.x = 9.5;
  beaconPivot.add(beaconBeam);

  lighthouse.add(lanternRoom, lhCap, beaconPivot);
  scene.add(lighthouse);

  // Village Joglo houses scattered along the towns
  const houseCoords: Array<[number, number, number, number]> = [
    [-22, 80, 0.4, 0xb45309],
    [22, 76, -0.3, 0x991b1b],
    [40, 62, 0.8, 0xb45309],
    [84, 52, -0.6, 0x9a3412],
    [72, -16, 1.2, 0xb45309],
    [-42, -76, 0.2, 0x92400e],
    [-72, -24, 1.6, 0xb45309],
    [-66, 68, -0.9, 0x0f766e],
    [-30, 74, 0.15, 0x991b1b],
  ];
  houseCoords.forEach(([hx, hz, hyaw, hcol]) => {
    scene.add(buildJogloHouse(hx, hz, hyaw, hcol));
  });

  return { beaconPivot, beaconBeam };
}

function buildInstancedTrees(scene: THREE.Scene): void {
  // Deterministic PRNG for scenic tree placement away from road & buildings
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const treeSpots: Array<{ x: number; y: number; z: number; scale: number; isPine: boolean; tint: number }> = [];
  for (let attempt = 0; attempt < 540 && treeSpots.length < 185; attempt++) {
    const angle = rand() * Math.PI * 2;
    const dist = 16 + rand() * 145;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;

    // Skip ocean area
    if (x < -118 && z > 15) continue;

    // Keep clear of the highway road & terminal pads
    const roadInfo = findClosestRoadPoint(x, z);
    if (roadInfo.distance < ROAD_WIDTH * 0.5 + 7.2) continue;

    // Keep clear of central landmarks
    if (Math.hypot(x - -2, z - 70) < 16) continue;
    if (Math.hypot(x - 76, z - 18) < 16) continue;
    if (Math.hypot(x - -64, z - -46) < 14) continue;

    const y = groundHeightAt(x, z);
    const isPine = z < -40 || y > 2.2;
    treeSpots.push({
      x,
      y,
      z,
      scale: 0.85 + rand() * 0.42,
      isPine,
      tint: rand(),
    });
  }

  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.24, 0.36, 3.2, 7),
    new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }),
    treeSpots.length,
  );
  const foliageRound = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(2.15, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }),
    treeSpots.length,
  );
  const foliageCone = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.1, 4.8, 7),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }),
    treeSpots.length,
  );

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  treeSpots.forEach((spot, i) => {
    // Trunk grounded at spot.y
    dummy.position.set(spot.x, spot.y + 1.55 * spot.scale, spot.z);
    dummy.rotation.set(0, spot.tint * Math.PI * 2, 0);
    dummy.scale.setScalar(spot.scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    if (spot.isPine) {
      dummy.position.set(spot.x, spot.y + 4.4 * spot.scale, spot.z);
      dummy.scale.set(spot.scale, spot.scale * 1.15, spot.scale);
      dummy.updateMatrix();
      foliageCone.setMatrixAt(i, dummy.matrix);
      color.set('#1f6e43').lerp(new THREE.Color('#2f8f54'), spot.tint);
      foliageCone.setColorAt(i, color);

      // Hide round canopy for this instance
      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      foliageRound.setMatrixAt(i, dummy.matrix);
      foliageRound.setColorAt(i, color);
    } else {
      dummy.position.set(spot.x, spot.y + 3.9 * spot.scale, spot.z);
      dummy.scale.set(spot.scale * 1.1, spot.scale * 0.92, spot.scale * 1.1);
      dummy.updateMatrix();
      foliageRound.setMatrixAt(i, dummy.matrix);
      color.set('#379634').lerp(new THREE.Color('#65b832'), spot.tint);
      foliageRound.setColorAt(i, color);

      dummy.scale.setScalar(0.0001);
      dummy.updateMatrix();
      foliageCone.setMatrixAt(i, dummy.matrix);
      foliageCone.setColorAt(i, color);
    }
  });

  trunks.instanceMatrix.needsUpdate = true;
  foliageRound.instanceMatrix.needsUpdate = true;
  foliageCone.instanceMatrix.needsUpdate = true;
  if (foliageRound.instanceColor) foliageRound.instanceColor.needsUpdate = true;
  if (foliageCone.instanceColor) foliageCone.instanceColor.needsUpdate = true;

  trunks.computeBoundingSphere();
  foliageRound.computeBoundingSphere();
  foliageCone.computeBoundingSphere();

  scene.add(trunks, foliageRound, foliageCone);
}

function buildFloatingClouds(scene: THREE.Scene): THREE.Group {
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
    metalness: 0,
  });

  const puffGeo = new THREE.SphereGeometry(4.5, 10, 8);
  for (let i = 0; i < 14; i++) {
    const cluster = new THREE.Group();
    const ang = (i / 14) * Math.PI * 2;
    const rad = 75 + (i % 3) * 42;
    cluster.position.set(Math.cos(ang) * rad, 42 + (i % 4) * 7, Math.sin(ang) * rad);

    for (let j = 0; j < 3; j++) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set((j - 1) * 4.2, j === 1 ? 1.4 : 0, (j % 2) * 1.6);
      puff.scale.set(1.2, 0.68, 0.9);
      cluster.add(puff);
    }
    cloudsGroup.add(cluster);
  }
  scene.add(cloudsGroup);
  return cloudsGroup;
}

function createParticlePool(scene: THREE.Scene): ParticlePoolHandle {
  const MAX_PARTICLES = 90;
  const mesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.28, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    MAX_PARTICLES,
  );
  mesh.frustumCulled = false;

  const px = new Float32Array(MAX_PARTICLES);
  const py = new Float32Array(MAX_PARTICLES);
  const pz = new Float32Array(MAX_PARTICLES);
  const vx = new Float32Array(MAX_PARTICLES);
  const vy = new Float32Array(MAX_PARTICLES);
  const vz = new Float32Array(MAX_PARTICLES);
  const life = new Float32Array(MAX_PARTICLES);
  const maxLife = new Float32Array(MAX_PARTICLES);

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  let cursor = 0;

  for (let i = 0; i < MAX_PARTICLES; i++) {
    dummy.scale.setScalar(0.0001);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, col.setHex(0xfde047));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  scene.add(mesh);

  return {
    emitBurst(x, y, z, count, colorHex) {
      const palette = [colorHex, 0xfde047, 0x38bdf8, 0xf472b6, 0x4ade80];
      for (let i = 0; i < count; i++) {
        const idx = cursor;
        cursor = (cursor + 1) % MAX_PARTICLES;
        px[idx] = x + (Math.random() - 0.5) * 1.4;
        py[idx] = y + Math.random() * 0.5;
        pz[idx] = z + (Math.random() - 0.5) * 1.4;
        const a = Math.random() * Math.PI * 2;
        const spd = 2.2 + Math.random() * 3.8;
        vx[idx] = Math.cos(a) * spd;
        vy[idx] = 3.8 + Math.random() * 3.2;
        vz[idx] = Math.sin(a) * spd;
        maxLife[idx] = 0.85 + Math.random() * 0.55;
        life[idx] = maxLife[idx];
        mesh.setColorAt(idx, col.setHex(palette[i % palette.length]));
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    update(dt) {
      let anyUpdated = false;
      for (let i = 0; i < MAX_PARTICLES; i++) {
        if (life[i] > 0) {
          anyUpdated = true;
          life[i] -= dt;
          if (life[i] <= 0) {
            dummy.scale.setScalar(0.0001);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
          } else {
            vy[i] -= 4.2 * dt;
            px[i] += vx[i] * dt;
            py[i] += vy[i] * dt;
            pz[i] += vz[i] * dt;
            const s = (life[i] / maxLife[i]) * 1.25;
            dummy.position.set(px[i], py[i], pz[i]);
            dummy.rotation.set(life[i] * 5, life[i] * 4, 0);
            dummy.scale.setScalar(Math.max(0.01, s));
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
          }
        }
      }
      if (anyUpdated) {
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

export function buildCentralJavaWorld(scene: THREE.Scene, maxAniso: number): CentralJavaWorldHandle {
  buildTerrainMesh(scene);
  buildRoadRibbon(scene, maxAniso);
  const { beaconPivot, beaconBeam } = buildCityLandmarks(scene, maxAniso);
  buildInstancedTrees(scene);
  const cloudsGroup = buildFloatingClouds(scene);
  const particles = createParticlePool(scene);

  // Roadside Telolet Hunter Kids
  const shirtPalette = ['#ef4444', '#3b82f6', '#f59e0b', '#ec4899', '#10b981', '#8b5cf6'];
  const hunters: HunterNpcInstance[] = TELOLET_SPOTS.map((spot, idx) => {
    const kids: CharacterVisualHandle[] = [];
    for (let k = 0; k < 2; k++) {
      const kid = createCuteCharacterMesh({
        shirtColor: shirtPalette[(idx * 2 + k) % shirtPalette.length],
        hatColor: shirtPalette[(idx * 2 + k + 2) % shirtPalette.length],
        scale: 0.72 + k * 0.08,
        withTeloletSign: k === 0,
      });
      const sideShift = (k - 0.5) * 1.4;
      const kx = spot.x + Math.cos(spot.facingYaw) * sideShift;
      const kz = spot.z - Math.sin(spot.facingYaw) * sideShift;
      kid.root.position.set(kx, groundHeightAt(kx, kz), kz);
      kid.root.rotation.y = spot.facingYaw;
      scene.add(kid.root);
      kids.push(kid);
    }
    return {
      id: spot.id,
      x: spot.x,
      z: spot.z,
      kids,
      cheerTimer: 0,
    };
  });

  // Glowing floating GPS Destination Beacon Pillar above active target city
  const gpsBeaconGroup = new THREE.Group();
  const beaconCone = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 4.5, 6),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.3,
      roughness: 0.25,
    }),
  );
  beaconCone.rotation.x = Math.PI;
  beaconCone.position.y = 14;
  const beaconShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.45, 16, 10),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  );
  beaconShaft.position.y = 8;
  gpsBeaconGroup.add(beaconCone, beaconShaft);
  scene.add(gpsBeaconGroup);

  return {
    hunters,
    beaconPivot,
    beaconBeam,
    gpsBeaconGroup,
    cloudsGroup,
    particles,
    updateWorld(dt: number, elapsed: number, targetCityId: string) {
      beaconPivot.rotation.y += dt * 0.9;
      cloudsGroup.rotation.y += dt * 0.008;

      const targetCity =
        CENTRAL_JAVA_CITIES.find((c) => c.id === targetCityId) ?? CENTRAL_JAVA_CITIES[0];
      gpsBeaconGroup.position.set(
        targetCity.x,
        groundHeightAt(targetCity.x, targetCity.z) + Math.sin(elapsed * 3.2) * 0.85,
        targetCity.z,
      );
      gpsBeaconGroup.rotation.y = elapsed * 1.4;

      for (const h of hunters) {
        if (h.cheerTimer > 0) {
          h.cheerTimer = Math.max(0, h.cheerTimer - dt);
        }
        const waveAmt = h.cheerTimer > 0 ? Math.min(1, h.cheerTimer) : 0;
        for (const kid of h.kids) {
          kid.updateAnimation(0, false, waveAmt, elapsed);
        }
      }

      particles.update(dt);
    },
    triggerHunterCheers(busX: number, busZ: number) {
      for (const h of hunters) {
        const d = Math.hypot(busX - h.x, busZ - h.z);
        if (d <= 28) {
          h.cheerTimer = 4.2;
          particles.emitBurst(h.x, groundHeightAt(h.x, h.z) + 1.8, h.z, 10, 0xfde047);
        }
      }
    },
  };
}
