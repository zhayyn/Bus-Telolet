import * as THREE from 'three';
import type { BusConfig } from './types';

export interface BusVisualHandle {
  root: THREE.Group;
  bodyTiltGroup: THREE.Group;
  wheels: THREE.Group[];
  frontWheelPivots: THREE.Group[];
  doorPivot: THREE.Group;
  wiperLeft: THREE.Object3D;
  wiperRight: THREE.Object3D;
  stroboMeshes: THREE.Mesh[];
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  leftSignalMat: THREE.MeshStandardMaterial;
  rightSignalMat: THREE.MeshStandardMaterial;
  underglowMesh: THREE.Mesh;
  underglowMat: THREE.MeshBasicMaterial;
  driverMiniHead: THREE.Group;
  sideBodyMat: THREE.MeshPhysicalMaterial;
  mainBodyMat: THREE.MeshPhysicalMaterial;
  accentMat: THREE.MeshStandardMaterial;
  bannerMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  roofGroups: Record<BusConfig['roofAccessory'], THREE.Group>;
  bumperGroups: Record<BusConfig['bumperStyle'], THREE.Group>;
  liveryTexture: THREE.CanvasTexture | null;
  bannerTexture: THREE.CanvasTexture | null;
  updateConfig: (config: BusConfig) => void;
  dispose: () => void;
}

export interface CharacterVisualHandle {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  signGroup?: THREE.Group;
  updateAnimation: (walkCycle: number, isMoving: boolean, waveAmount: number, time: number) => void;
}

let sharedContactShadowTex: THREE.CanvasTexture | null = null;

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedContactShadowTex) return sharedContactShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 15, 20, 0.65)');
  grad.addColorStop(0.55, 'rgba(6, 15, 20, 0.35)');
  grad.addColorStop(1, 'rgba(6, 15, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedContactShadowTex = tex;
  return tex;
}

function createLiveryTexture(config: BusConfig, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Base body paint
  ctx.fillStyle = config.bodyColor;
  ctx.fillRect(0, 0, 512, 256);

  // Lower skirt tone
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 206, 512, 50);

  // Decorative Indonesian PO bus stripe patterns
  if (config.pattern === 'wave') {
    ctx.fillStyle = config.accentColor;
    ctx.beginPath();
    ctx.moveTo(0, 150);
    ctx.bezierCurveTo(130, 85, 290, 215, 512, 120);
    ctx.lineTo(512, 185);
    ctx.bezierCurveTo(300, 245, 140, 130, 0, 195);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = config.stripeColor;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, 146);
    ctx.bezierCurveTo(130, 81, 290, 211, 512, 116);
    ctx.stroke();
  } else if (config.pattern === 'racing') {
    ctx.fillStyle = config.accentColor;
    ctx.fillRect(0, 132, 512, 42);
    ctx.fillStyle = config.stripeColor;
    ctx.fillRect(0, 120, 512, 10);
    ctx.fillRect(0, 178, 512, 8);
    // Chequered racing accent near rear
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 === 0 ? config.stripeColor : '#111827';
        ctx.fillRect(28 + i * 16, 136 + j * 16, 16, 16);
      }
    }
  } else if (config.pattern === 'lightning') {
    ctx.fillStyle = config.accentColor;
    ctx.beginPath();
    ctx.moveTo(0, 175);
    ctx.lineTo(170, 118);
    ctx.lineTo(155, 152);
    ctx.lineTo(355, 102);
    ctx.lineTo(335, 145);
    ctx.lineTo(512, 115);
    ctx.lineTo(512, 168);
    ctx.lineTo(305, 194);
    ctx.lineTo(320, 158);
    ctx.lineTo(128, 196);
    ctx.lineTo(142, 165);
    ctx.lineTo(0, 204);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = config.stripeColor;
    ctx.lineWidth = 6;
    ctx.stroke();
  } else {
    // Classic clean Javanese band
    ctx.fillStyle = config.accentColor;
    ctx.fillRect(0, 154, 512, 24);
    ctx.fillStyle = config.stripeColor;
    ctx.fillRect(0, 146, 512, 6);
  }

  // Bus PO Name Typography on side panel
  ctx.save();
  ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 7;
  ctx.strokeStyle = 'rgba(10, 18, 28, 0.82)';
  const label = (config.busName || 'ARVIND BANYUMAS').toUpperCase().slice(0, 20);
  ctx.strokeText(label, 276, 158);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 276, 158);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createBannerTexture(busName: string, accentColor: string, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c1524';
  ctx.fillRect(0, 0, 512, 96);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 88);

  ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fde047';
  const label = (busName || 'ARVIND BANYUMAS').toUpperCase().slice(0, 18);
  ctx.fillText(label, 256, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createMiniBusMesh(config: BusConfig, maxAniso = 4): BusVisualHandle {
  const root = new THREE.Group();
  const bodyTiltGroup = new THREE.Group();
  root.add(bodyTiltGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Materials with deliberate roughness/metalness contrast
  const mainBodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.bodyColor),
      roughness: 0.24,
      metalness: 0.18,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    }),
  );

  let liveryTexture: THREE.CanvasTexture | null = createLiveryTexture(config, maxAniso);
  const sideBodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: liveryTexture,
      roughness: 0.24,
      metalness: 0.14,
      clearcoat: 0.8,
      clearcoatRoughness: 0.16,
    }),
  );

  const accentMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(config.accentColor),
      roughness: 0.32,
      metalness: 0.35,
    }),
  );

  const darkTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b222c,
      roughness: 0.72,
      metalness: 0.15,
    }),
  );

  const chromeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      roughness: 0.16,
      metalness: 0.92,
    }),
  );

  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x193142,
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.76,
    }),
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x181a1f,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );

  const rimMat = track(
    new THREE.MeshStandardMaterial({
      color: config.wheelStyle === 'gold' ? 0xf5b82e : config.wheelStyle === 'racing' ? 0xef4444 : 0xdbeafe,
      roughness: 0.22,
      metalness: 0.85,
    }),
  );

  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfff8dc,
      emissive: new THREE.Color(0xffe999),
      emissiveIntensity: 1.4,
      roughness: 0.15,
    }),
  );

  const taillightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 1.1,
      roughness: 0.2,
    }),
  );

  const leftSignalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.1,
      roughness: 0.25,
    }),
  );

  const rightSignalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.1,
      roughness: 0.25,
    }),
  );

  let bannerTexture: THREE.CanvasTexture | null = createBannerTexture(
    config.busName,
    config.accentColor,
    maxAniso,
  );
  const bannerMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bannerTexture,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: bannerTexture,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    }),
  );

  // Soft radial contact shadow grounded at y=0.03
  const shadowGeo = track(new THREE.PlaneGeometry(3.8, 8.8));
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.035;
  root.add(shadowMesh);

  // Underglow neon strip beneath chassis
  const underglowGeo = track(new THREE.PlaneGeometry(2.6, 6.8));
  const underglowMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(config.underglowColor),
      transparent: true,
      opacity: config.underglowEnabled ? 0.34 : 0,
      depthWrite: false,
    }),
  );
  const underglowMesh = new THREE.Mesh(underglowGeo, underglowMat);
  underglowMesh.rotation.x = -Math.PI / 2;
  underglowMesh.position.y = 0.05;
  underglowMesh.visible = config.underglowEnabled;
  root.add(underglowMesh);

  // 1. Primary Chassis Frame (lower dark structural deck)
  const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(2.38, 0.34, 7.1)), darkTrimMat);
  chassis.position.set(0, 0.58, 0);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyTiltGroup.add(chassis);

  // 2. Main Lower Bus Hull with custom painted livery on sides
  const hullMaterials = [
    sideBodyMat, // +X right
    sideBodyMat, // -X left
    mainBodyMat, // +Y top
    darkTrimMat, // -Y bottom
    mainBodyMat, // +Z front
    mainBodyMat, // -Z back
  ];
  const lowerHull = new THREE.Mesh(track(new THREE.BoxGeometry(2.44, 1.18, 7.25)), hullMaterials);
  lowerHull.position.set(0, 1.32, 0);
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  bodyTiltGroup.add(lowerHull);

  // 3. Upper Window Cabin Structure (slightly tapered silhouette)
  const upperCabin = new THREE.Mesh(track(new THREE.BoxGeometry(2.36, 1.02, 6.85)), glassMat);
  upperCabin.position.set(0, 2.38, -0.06);
  bodyTiltGroup.add(upperCabin);

  // Cabin structural pillars (front, middle, rear) for authentic Indonesian Jetbus silhouette
  const pillarGeo = track(new THREE.BoxGeometry(2.42, 1.04, 0.22));
  [-3.38, -1.75, -0.1, 1.55, 3.22].forEach((zPos) => {
    const pillar = new THREE.Mesh(pillarGeo, darkTrimMat);
    pillar.position.set(0, 2.38, zPos);
    bodyTiltGroup.add(pillar);
  });

  // Interior floor & cute rows of bus seats visible through windows
  const seatMat = track(new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.8 }));
  const seatGeo = track(new THREE.BoxGeometry(0.68, 0.65, 0.5));
  for (let row = 0; row < 4; row++) {
    const zRow = -2.2 + row * 1.25;
    const seatL = new THREE.Mesh(seatGeo, seatMat);
    seatL.position.set(-0.68, 1.95, zRow);
    bodyTiltGroup.add(seatL);
    const seatR = new THREE.Mesh(seatGeo, seatMat);
    seatR.position.set(0.68, 1.95, zRow);
    bodyTiltGroup.add(seatR);
  }

  // Cute mini driver silhouette inside cab
  const driverMiniHead = new THREE.Group();
  const dHead = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.24, 14, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0xf7c9a6, roughness: 0.7 })),
  );
  const dCap = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.23, 0.25, 0.14, 12)),
    accentMat,
  );
  dCap.position.y = 0.18;
  driverMiniHead.add(dHead, dCap);
  driverMiniHead.position.set(-0.58, 2.25, 2.48);
  bodyTiltGroup.add(driverMiniHead);

  // 4. Sculpted Curved Roof Cap + Front Visor
  const roofMain = new THREE.Mesh(track(new THREE.BoxGeometry(2.42, 0.26, 7.12)), mainBodyMat);
  roofMain.position.set(0, 3.01, -0.02);
  roofMain.castShadow = true;
  bodyTiltGroup.add(roofMain);

  const roofCrown = new THREE.Mesh(track(new THREE.BoxGeometry(2.14, 0.16, 6.45)), accentMat);
  roofCrown.position.set(0, 3.18, -0.06);
  bodyTiltGroup.add(roofCrown);

  // AC unit box on mid-roof (iconic Indonesian bus silhouette)
  const acUnit = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.55, 0.28, 2.15)),
    track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.1 })),
  );
  acUnit.position.set(0, 3.36, -0.55);
  acUnit.castShadow = true;
  bodyTiltGroup.add(acUnit);

  // 5. Front Face: Windshield Banner, Double-Glass Divider (Jetbus Bando), Headlights & Strobo
  const frontBanner = new THREE.Mesh(track(new THREE.PlaneGeometry(1.92, 0.36)), bannerMat);
  frontBanner.position.set(0, 2.86, 3.43);
  bodyTiltGroup.add(frontBanner);

  // Jetbus "Bando" chrome divider bar across front glass
  const bandoBar = new THREE.Mesh(track(new THREE.BoxGeometry(2.38, 0.12, 0.12)), accentMat);
  bandoBar.position.set(0, 2.42, 3.42);
  bodyTiltGroup.add(bandoBar);

  // Front grille
  const grille = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 0.42, 0.09)), darkTrimMat);
  grille.position.set(0, 1.05, 3.63);
  bodyTiltGroup.add(grille);

  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(track(new THREE.BoxGeometry(1.32, 0.05, 0.11)), chromeMat);
    slat.position.set(0, 1.05 + i * 0.12, 3.64);
    bodyTiltGroup.add(slat);
  }

  // Headlights + Blinkers
  const headlightGeo = track(new THREE.BoxGeometry(0.46, 0.22, 0.12));
  const hlLeft = new THREE.Mesh(headlightGeo, headlightMat);
  hlLeft.position.set(-0.88, 1.05, 3.63);
  const hlRight = new THREE.Mesh(headlightGeo, headlightMat);
  hlRight.position.set(0.88, 1.05, 3.63);
  bodyTiltGroup.add(hlLeft, hlRight);

  const signalGeo = track(new THREE.BoxGeometry(0.22, 0.14, 0.12));
  const sigFL = new THREE.Mesh(signalGeo, leftSignalMat);
  sigFL.position.set(-1.08, 1.24, 3.63);
  const sigFR = new THREE.Mesh(signalGeo, rightSignalMat);
  sigFR.position.set(1.08, 1.24, 3.63);
  const sigRL = new THREE.Mesh(signalGeo, leftSignalMat);
  sigRL.position.set(-1.04, 1.26, -3.63);
  const sigRR = new THREE.Mesh(signalGeo, rightSignalMat);
  sigRR.position.set(1.04, 1.26, -3.63);
  bodyTiltGroup.add(sigFL, sigFR, sigRL, sigRR);

  // Rear taillights + twin chrome exhaust pipes
  const tlLeft = new THREE.Mesh(headlightGeo, taillightMat);
  tlLeft.position.set(-0.88, 1.05, -3.63);
  const tlRight = new THREE.Mesh(headlightGeo, taillightMat);
  tlRight.position.set(0.88, 1.05, -3.63);
  bodyTiltGroup.add(tlLeft, tlRight);

  const exhaustGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 10));
  const exhaust1 = new THREE.Mesh(exhaustGeo, chromeMat);
  exhaust1.rotation.x = Math.PI / 2;
  exhaust1.position.set(-0.62, 0.56, -3.72);
  const exhaust2 = new THREE.Mesh(exhaustGeo, chromeMat);
  exhaust2.rotation.x = Math.PI / 2;
  exhaust2.position.set(-0.42, 0.56, -3.72);
  bodyTiltGroup.add(exhaust1, exhaust2);

  // Side Wing Mirrors ("Spion Tanduk" iconic Indonesian bus mirrors!)
  const mirrorArmGeo = track(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 8));
  const mirrorHeadGeo = track(new THREE.BoxGeometry(0.14, 0.36, 0.12));
  [-1, 1].forEach((side) => {
    const mirrorGroup = new THREE.Group();
    const arm = new THREE.Mesh(mirrorArmGeo, chromeMat);
    arm.rotation.z = side * 0.9;
    arm.position.set(side * 0.16, 0.15, 0.14);
    const head = new THREE.Mesh(mirrorHeadGeo, mainBodyMat);
    head.position.set(side * 0.34, 0.18, 0.24);
    mirrorGroup.add(arm, head);
    mirrorGroup.position.set(side * 1.22, 2.38, 3.25);
    bodyTiltGroup.add(mirrorGroup);
  });

  // 6. Windshield Strobo LED Array (8 individual glowing LED segments)
  const stroboMeshes: THREE.Mesh[] = [];
  const stroboGeo = track(new THREE.BoxGeometry(0.2, 0.08, 0.06));
  for (let i = 0; i < 8; i++) {
    const sMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color(i < 4 ? 0xef4444 : 0x3b82f6),
        emissiveIntensity: 1.8,
        roughness: 0.2,
      }),
    );
    const led = new THREE.Mesh(stroboGeo, sMat);
    led.position.set(-0.88 + i * 0.25, 1.97, 3.44);
    bodyTiltGroup.add(led);
    stroboMeshes.push(led);
  }

  // 7. Animated Windshield Wipers
  const wiperGeo = track(new THREE.BoxGeometry(0.05, 0.68, 0.04));
  const wiperLeft = new THREE.Group();
  wiperLeft.position.set(-0.55, 1.92, 3.45);
  const wBladeL = new THREE.Mesh(wiperGeo, darkTrimMat);
  wBladeL.position.y = 0.32;
  wiperLeft.add(wBladeL);

  const wiperRight = new THREE.Group();
  wiperRight.position.set(0.55, 1.92, 3.45);
  const wBladeR = new THREE.Mesh(wiperGeo, darkTrimMat);
  wBladeR.position.y = 0.32;
  wiperRight.add(wBladeR);
  bodyTiltGroup.add(wiperLeft, wiperRight);

  // 8. Animated Passenger Door on Left (+X in local space? Left of driver facing +Z is +X)
  const doorPivot = new THREE.Group();
  doorPivot.position.set(1.23, 0.72, 2.75);
  const doorPanel = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 1.98, 0.92)), accentMat);
  doorPanel.position.set(0, 0.99, -0.46);
  const doorWindow = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.84, 0.68)), glassMat);
  doorWindow.position.set(0, 1.46, -0.46);
  doorPivot.add(doorPanel, doorWindow);
  bodyTiltGroup.add(doorPivot);

  // 9. Switchable Roof Accessories (horns6, luggage, stroboBar, spoiler)
  const roofGroups: Record<BusConfig['roofAccessory'], THREE.Group> = {
    horns6: new THREE.Group(),
    luggage: new THREE.Group(),
    stroboBar: new THREE.Group(),
    spoiler: new THREE.Group(),
  };

  // 9a: 6-Pipe Chrome Basuri Telolet Horns!
  const hornBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.1, 0.32)), darkTrimMat);
  hornBase.position.set(0, 3.24, 2.35);
  roofGroups.horns6.add(hornBase);
  for (let i = 0; i < 6; i++) {
    const length = 0.55 + Math.abs(i - 2.5) * 0.12;
    const pipe = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.085, 0.04, length, 10)),
      chromeMat,
    );
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(-0.72 + i * 0.288, 3.35, 2.48 + length * 0.28);
    roofGroups.horns6.add(pipe);
  }

  // 9b: Roof Luggage Rack + Colorful Javanese Travel Suitcases
  const rackFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.9, 0.12, 2.8)), chromeMat);
  rackFrame.position.set(0, 3.32, 1.25);
  const bag1 = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.75, 0.42, 0.58)),
    track(new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 })),
  );
  bag1.position.set(-0.42, 3.56, 1.55);
  const bag2 = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.68, 0.36, 0.52)),
    track(new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.65 })),
  );
  bag2.position.set(0.42, 3.53, 1.45);
  const bag3 = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.92, 0.32, 0.62)),
    track(new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.7 })),
  );
  bag3.position.set(0, 3.51, 0.62);
  roofGroups.luggage.add(rackFrame, bag1, bag2, bag3);

  // 9c: Rainbow Strobo Lightbar + Mini Horns
  const barHousing = new THREE.Mesh(track(new THREE.BoxGeometry(1.96, 0.2, 0.38)), darkTrimMat);
  barHousing.position.set(0, 3.34, 2.55);
  roofGroups.stroboBar.add(barHousing);
  const barColors = [0xff0055, 0xffaa00, 0x00ffaa, 0x00bbff, 0xaa44ff];
  barColors.forEach((col, i) => {
    const lens = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.32, 0.14, 0.42)),
      track(
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: new THREE.Color(col),
          emissiveIntensity: 1.5,
          roughness: 0.15,
        }),
      ),
    );
    lens.position.set(-0.72 + i * 0.36, 3.35, 2.56);
    roofGroups.stroboBar.add(lens);
  });

  // 9d: Sporty Rear Spoiler + Aero Fin
  const spoilerWing = new THREE.Mesh(track(new THREE.BoxGeometry(2.36, 0.1, 0.52)), accentMat);
  spoilerWing.position.set(0, 3.45, -3.35);
  spoilerWing.rotation.x = 0.22;
  const strutL = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.4, 0.32)), darkTrimMat);
  strutL.position.set(-0.88, 3.24, -3.28);
  const strutR = strutL.clone();
  strutR.position.x = 0.88;
  roofGroups.spoiler.add(spoilerWing, strutL, strutR);

  Object.values(roofGroups).forEach((g) => bodyTiltGroup.add(g));

  // 10. Switchable Front Bumpers (chrome, offroad, sport)
  const bumperGroups: Record<BusConfig['bumperStyle'], THREE.Group> = {
    chrome: new THREE.Group(),
    offroad: new THREE.Group(),
    sport: new THREE.Group(),
  };

  // Chrome Touring Bumper
  const bChrome = new THREE.Mesh(track(new THREE.BoxGeometry(2.54, 0.34, 0.34)), chromeMat);
  bChrome.position.set(0, 0.62, 3.68);
  bumperGroups.chrome.add(bChrome);

  // Offroad Bullbar Bumper
  const bOffBase = new THREE.Mesh(track(new THREE.BoxGeometry(2.56, 0.36, 0.4)), darkTrimMat);
  bOffBase.position.set(0, 0.62, 3.72);
  const bullBar = new THREE.Mesh(track(new THREE.TorusGeometry(0.55, 0.06, 8, 16, Math.PI)), chromeMat);
  bullBar.position.set(0, 0.78, 3.84);
  const bullMid = new THREE.Mesh(track(new THREE.BoxGeometry(1.5, 0.09, 0.09)), chromeMat);
  bullMid.position.set(0, 1.05, 3.86);
  bumperGroups.offroad.add(bOffBase, bullBar, bullMid);

  // Sport Lip Winglet Bumper
  const bSport = new THREE.Mesh(track(new THREE.BoxGeometry(2.58, 0.32, 0.46)), accentMat);
  bSport.position.set(0, 0.56, 3.72);
  const splitter = new THREE.Mesh(track(new THREE.BoxGeometry(2.64, 0.09, 0.58)), darkTrimMat);
  splitter.position.set(0, 0.41, 3.78);
  bumperGroups.sport.add(bSport, splitter);

  Object.values(bumperGroups).forEach((g) => bodyTiltGroup.add(g));

  // 11. 4 Detailed Multi-Part Wheels (grounded so tire bottom touches y = 0)
  const wheelRadius = 0.52;
  const wheelWidth = 0.34;
  const tireGeo = track(new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 18));
  tireGeo.rotateZ(Math.PI / 2);
  const hubGeo = track(new THREE.CylinderGeometry(0.31, 0.31, wheelWidth + 0.03, 14));
  hubGeo.rotateZ(Math.PI / 2);
  const lugGeo = track(new THREE.CylinderGeometry(0.11, 0.11, wheelWidth + 0.06, 8));
  lugGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Group[] = [];
  const frontWheelPivots: THREE.Group[] = [];

  const wheelPositions: Array<[number, number, boolean]> = [
    [-1.18, 2.25, true],
    [1.18, 2.25, true],
    [-1.18, -2.1, false],
    [1.18, -2.1, false],
  ];

  for (const [wx, wz, isFront] of wheelPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, wheelRadius, wz);
    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const hub = new THREE.Mesh(hubGeo, rimMat);
    const lug = new THREE.Mesh(lugGeo, darkTrimMat);
    tire.castShadow = true;
    spinGroup.add(tire, hub, lug);
    pivot.add(spinGroup);
    root.add(pivot);
    wheels.push(spinGroup);
    if (isFront) frontWheelPivots.push(pivot);
  }

  function updateConfig(next: BusConfig) {
    mainBodyMat.color.set(next.bodyColor);
    accentMat.color.set(next.accentColor);

    if (liveryTexture) liveryTexture.dispose();
    liveryTexture = createLiveryTexture(next, maxAniso);
    sideBodyMat.map = liveryTexture;
    sideBodyMat.needsUpdate = true;

    if (bannerTexture) bannerTexture.dispose();
    bannerTexture = createBannerTexture(next.busName, next.accentColor, maxAniso);
    bannerMat.map = bannerTexture;
    bannerMat.emissiveMap = bannerTexture;
    bannerMat.needsUpdate = true;

    rimMat.color.set(
      next.wheelStyle === 'gold' ? 0xf5b82e : next.wheelStyle === 'racing' ? 0xef4444 : 0xdbeafe,
    );

    underglowMesh.visible = next.underglowEnabled;
    underglowMat.color.set(next.underglowColor);
    underglowMat.opacity = next.underglowEnabled ? 0.34 : 0;

    (Object.keys(roofGroups) as Array<BusConfig['roofAccessory']>).forEach((key) => {
      roofGroups[key].visible = key === next.roofAccessory;
    });
    (Object.keys(bumperGroups) as Array<BusConfig['bumperStyle']>).forEach((key) => {
      bumperGroups[key].visible = key === next.bumperStyle;
    });
  }

  updateConfig(config);

  return {
    root,
    bodyTiltGroup,
    wheels,
    frontWheelPivots,
    doorPivot,
    wiperLeft,
    wiperRight,
    stroboMeshes,
    headlightMat,
    taillightMat,
    leftSignalMat,
    rightSignalMat,
    underglowMesh,
    underglowMat,
    driverMiniHead,
    sideBodyMat,
    mainBodyMat,
    accentMat,
    bannerMat,
    rimMat,
    roofGroups,
    bumperGroups,
    liveryTexture,
    bannerTexture,
    updateConfig,
    dispose: () => {
      liveryTexture?.dispose();
      bannerTexture?.dispose();
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Adorable stylized 3D Indonesian character (used for player walking mode,
 * multiplayer walking friends, and roadside Telolet Hunter kids).
 */
export function createCuteCharacterMesh(options: {
  shirtColor: string;
  pantsColor?: string;
  hatColor: string;
  scale?: number;
  withTeloletSign?: boolean;
}): CharacterVisualHandle {
  const root = new THREE.Group();
  const scale = options.scale ?? 1.0;
  root.scale.setScalar(scale);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7c9a6, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(options.shirtColor), roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(options.pantsColor ?? '#1e3a5f'),
    roughness: 0.78,
  });
  const hatMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(options.hatColor), roughness: 0.45 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.85 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.2 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.7 });

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 16),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  root.add(shadow);

  const body = new THREE.Group();
  root.add(body);

  // Legs (articulated at hip y = 0.52)
  const legGeo = new THREE.CapsuleGeometry(0.11, 0.28, 6, 10);
  const shoeGeo = new THREE.BoxGeometry(0.22, 0.14, 0.32);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.52, 0);
  const llMesh = new THREE.Mesh(legGeo, pantsMat);
  llMesh.position.y = -0.2;
  const lShoe = new THREE.Mesh(shoeGeo, shoeMat);
  lShoe.position.set(0, -0.44, 0.06);
  leftLeg.add(llMesh, lShoe);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.52, 0);
  const rlMesh = new THREE.Mesh(legGeo, pantsMat);
  rlMesh.position.y = -0.2;
  const rShoe = new THREE.Mesh(shoeGeo, shoeMat);
  rShoe.position.set(0, -0.44, 0.06);
  rightLeg.add(rlMesh, rShoe);

  // Torso + cute backpack
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.34, 8, 12), shirtMat);
  torso.position.set(0, 0.88, 0);
  torso.castShadow = true;

  const backpack = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.42, 0.2),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 }),
  );
  backpack.position.set(0, 0.88, -0.28);

  // Arms
  const armGeo = new THREE.CapsuleGeometry(0.09, 0.26, 6, 8);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 1.04, 0);
  const laMesh = new THREE.Mesh(armGeo, shirtMat);
  laMesh.position.y = -0.18;
  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), skinMat);
  lHand.position.y = -0.35;
  leftArm.add(laMesh, lHand);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 1.04, 0);
  const raMesh = new THREE.Mesh(armGeo, shirtMat);
  raMesh.position.y = -0.18;
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), skinMat);
  rHand.position.y = -0.35;
  rightArm.add(raMesh, rHand);

  // Big cute expressive head + Driver Cap
  const head = new THREE.Group();
  head.position.set(0, 1.46, 0);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.33, 16, 14), skinMat);
  cranium.castShadow = true;

  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyeMat);
  eyeL.position.set(-0.12, 0.04, 0.29);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.12;

  const cheekL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), cheekMat);
  cheekL.scale.set(1.2, 0.65, 0.5);
  cheekL.position.set(-0.2, -0.05, 0.26);
  const cheekR = cheekL.clone();
  cheekR.position.x = 0.2;

  // Stylized Cap
  const capCrown = new THREE.Mesh(new THREE.SphereGeometry(0.345, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
  capCrown.position.y = 0.04;
  const capVisor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.28), hatMat);
  capVisor.position.set(0, 0.12, 0.28);
  capVisor.rotation.x = 0.18;

  head.add(cranium, eyeL, eyeR, cheekL, cheekR, capCrown, capVisor);

  body.add(leftLeg, rightLeg, torso, backpack, leftArm, rightArm, head);

  let signGroup: THREE.Group | undefined;
  if (options.withTeloletSign) {
    signGroup = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.72, 6),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }),
    );
    pole.position.y = 0.32;

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256;
    signCanvas.height = 128;
    const sctx = signCanvas.getContext('2d')!;
    sctx.fillStyle = '#fef08a';
    sctx.fillRect(0, 0, 256, 128);
    sctx.strokeStyle = '#dc2626';
    sctx.lineWidth = 10;
    sctx.strokeRect(5, 5, 246, 118);
    sctx.fillStyle = '#111827';
    sctx.font = '800 32px sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('OM TELOLET', 128, 46);
    sctx.fillStyle = '#dc2626';
    sctx.fillText('OM!!', 128, 88);

    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.48, 0.05),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 }),
    );
    board.position.y = 0.74;
    signGroup.add(pole, board);
    signGroup.position.set(0, -0.32, 0.12);
    rightArm.add(signGroup);
  }

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    signGroup,
    updateAnimation: (walkCycle: number, isMoving: boolean, waveAmount: number, time: number) => {
      if (isMoving) {
        const swing = Math.sin(walkCycle) * 0.72;
        leftLeg.rotation.x = swing;
        rightLeg.rotation.x = -swing;
        leftArm.rotation.x = -swing * 0.85;
        rightArm.rotation.x = waveAmount > 0.1 ? -2.4 + Math.sin(time * 14) * 0.45 : swing * 0.85;
        body.position.y = Math.abs(Math.sin(walkCycle)) * 0.08;
      } else {
        leftLeg.rotation.x *= 0.82;
        rightLeg.rotation.x *= 0.82;
        leftArm.rotation.x = Math.sin(time * 2.2) * 0.06;
        if (waveAmount > 0.05) {
          rightArm.rotation.x = -2.55 + Math.sin(time * 15) * 0.42;
          rightArm.rotation.z = -0.25 + Math.sin(time * 12) * 0.2;
          body.position.y = Math.abs(Math.sin(time * 10)) * 0.35 * waveAmount;
        } else {
          rightArm.rotation.x = signGroup ? -1.45 + Math.sin(time * 3.5) * 0.14 : -Math.sin(time * 2.2) * 0.06;
          rightArm.rotation.z = 0;
          body.position.y = Math.sin(time * 2.6) * 0.02;
        }
      }
      head.rotation.y = Math.sin(time * 1.4) * 0.08;
    },
  };
}
