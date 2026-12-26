import * as THREE from 'three';
import { CITY_BUILDINGS } from '../data/citySimulation';
import { SHOP_THEMES } from '../data/homeInteriors';
import { SHOP_ITEMS } from '../data/inventory';
import { BuildingDef, BuildingId, CityPlaceId, LightingPreset, PlayerShopSettings, ShopDecorId, SlotCode } from '../types/vending';
import {
  FaceMood,
  FaceStyleOptions,
  makeContactShadowTexture,
  makeCounterTopTexture,
  makeFaceTexture,
  makeJukeboxTexture,
  makeKeypadTexture,
  makeSignTexture,
  makeTileTexture,
  makeWallTexture,
  makeWindowSkyTexture,
  makeWoodTexture,
} from './textures';

export type HairStyle = 'short' | 'bob' | 'bun' | 'curly' | 'cap' | 'beanie';

export interface CharacterOptions {
  shirtColor: number;
  pantsColor?: number;
  skinHex: string;
  hairColor?: number;
  hairStyle?: HairStyle;
  irisHex?: string;
  isPlayer?: boolean;
  isVip?: boolean;
  isStaff?: boolean;
  staffKind?: 'clerk' | 'cleaner' | 'runner' | 'host';
  staffBadgeColor?: number;
  hasGlasses?: boolean;
  hasHeadphones?: boolean;
  hasBag?: boolean;
  freckles?: boolean;
  stubble?: boolean;
  scale?: number;
}

export interface CharacterRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  head: THREE.Mesh;
  faceMat: THREE.MeshStandardMaterial;
  moodTextures: Record<FaceMood, THREE.CanvasTexture>;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  carryBox: THREE.Mesh | null;
  broom: THREE.Group | null;
  flyer: THREE.Mesh | null;
  isVip: boolean;
  currentMood: FaceMood;
  blinkTimer: number;
  bobPhase: number;
}

export interface VendingMachineHandle {
  group: THREE.Group;
  position: THREE.Vector3;
  chuteDoor: THREE.Mesh;
  slotMeshes: Record<SlotCode, THREE.Object3D[]>;
  coilMeshes: Record<SlotCode, THREE.Object3D[]>;
  updateStock: (stockByCode: Record<SlotCode, number>) => void;
  setFinish: (colorHex: number, metalness: number, roughness: number) => void;
  setChillerBright: (bright: boolean) => void;
}

export interface StorefrontHandle {
  tipJarPos: THREE.Vector3;
  jukeboxPos: THREE.Vector3;
  doorPos: THREE.Vector3;
  counterPos: THREE.Vector3;
  binPos: THREE.Vector3;
  setVipSign: (vip: boolean) => void;
  setWindowSky: (mode: LightingPreset) => void;
  setJukeboxPlaying: (playing: boolean) => void;
  setTipJarFill: (cents: number) => void;
  setShopOpenState: (isOpen: boolean) => void;
  applyShopSettings: (settings: PlayerShopSettings) => void;
}

export interface CityWorldHandle {
  cars: { group: THREE.Group; speed: number; dir: 1 | -1 }[];
  fountainPos: THREE.Vector3;
  marketPos: THREE.Vector3;
  arcadePos: THREE.Vector3;
  cafePos: THREE.Vector3;
  setOwnedKiosks: (ids: CityPlaceId[]) => void;
  setStreetLampGlow: (mode: LightingPreset) => void;
  setBuildingOpenState: (id: BuildingId, isOpen: boolean) => void;
  updateCityVisuals: (nowSec: number, alienActive: boolean) => void;
}

export function buildStorefront(
  scene: THREE.Scene,
  anisotropy: number,
  shadowTex: THREE.CanvasTexture
): StorefrontHandle {
  // Interior shop floor (spans x: -10.8..10.8, z: -3.5..8.2)
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.4, 12.1),
    new THREE.MeshStandardMaterial({
      map: makeTileTexture(anisotropy),
      roughness: 0.34,
      metalness: 0.1,
    })
  );
  floor.position.set(0, -0.2, 2.35);
  floor.receiveShadow = true;
  scene.add(floor);

  // Welcome mat at the open glass entrance
  const welcomeMat = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.03, 1.35),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92 })
  );
  welcomeMat.position.set(0.2, 0.015, 7.25);
  scene.add(welcomeMat);

  // Rubber anti-fatigue mat in front of vending machine
  const mat = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.03, 1.55),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9, metalness: 0.05 })
  );
  mat.position.set(-4.4, 0.015, -0.1);
  mat.receiveShadow = true;
  scene.add(mat);

  const wallMat = new THREE.MeshStandardMaterial({
    map: makeWallTexture(anisotropy),
    roughness: 0.86,
    metalness: 0.05,
  });

  // Back wall
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(22, 6.8, 0.36), wallMat);
  backWall.position.set(0, 3.3, -3.55);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Left wall
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.36, 6.8, 12.1), wallMat);
  leftWall.position.set(-10.8, 3.3, 2.35);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  // Right wall with side pass-through glass window overlooking City Plaza!
  const rightWallLower = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.5, 12.1), wallMat);
  rightWallLower.position.set(10.8, 0.75, 2.35);
  scene.add(rightWallLower);
  const rightWallTop = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.6, 12.1), wallMat);
  rightWallTop.position.set(10.8, 5.9, 2.35);
  scene.add(rightWallTop);
  const rightGlassBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.6, 3.4), wallMat);
  rightGlassBack.position.set(10.8, 3.3, -2.0);
  scene.add(rightGlassBack);
  const rightGlassFront = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.6, 2.6), wallMat);
  rightGlassFront.position.set(10.8, 3.3, 7.1);
  scene.add(rightGlassFront);

  // Open side glass doorway frame to Plaza (x=10.8, z=1.5..4.8) — wide glass frame, easy visibility
  const plazaGlassPane = new THREE.Mesh(
    new THREE.PlaneGeometry(6.0, 3.5),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.12, side: THREE.DoubleSide })
  );
  plazaGlassPane.rotation.y = Math.PI / 2;
  plazaGlassPane.position.set(10.8, 3.25, 2.75);
  scene.add(plazaGlassPane);

  // Front storefront glass wall (z = 8.2) with WIDE OPEN DOUBLE ENTRANCE (x: -2.5 .. +2.9)
  const frontGlassMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
  });
  const frontLeftWall = new THREE.Mesh(new THREE.BoxGeometry(8.3, 6.8, 0.28), wallMat);
  frontLeftWall.position.set(-6.75, 3.3, 8.2);
  scene.add(frontLeftWall);
  const frontRightWall = new THREE.Mesh(new THREE.BoxGeometry(8.1, 6.8, 0.28), wallMat);
  frontRightWall.position.set(6.95, 3.3, 8.2);
  scene.add(frontRightWall);

  // Header beam above wide glass doorway
  const doorHeader = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.2, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.45 })
  );
  doorHeader.position.set(0.2, 5.55, 8.2);
  scene.add(doorHeader);

  // Glowing EXIT / CITY sign above entrance inside the shop
  const exitSignInside = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.72),
    new THREE.MeshBasicMaterial({
      map: makeSignTexture('CITY EXIT ->', '#06101c', '#4ade80', anisotropy),
    })
  );
  exitSignInside.rotation.y = Math.PI;
  exitSignInside.position.set(0.2, 4.95, 8.01);
  scene.add(exitSignInside);

  // Glowing SHOP sign facing the city outside!
  const shopSignOutMat = new THREE.MeshBasicMaterial({
    map: makeSignTexture('COINDROP OPEN', '#060c18', '#4ade80', anisotropy),
  });
  const shopSignOutside = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 0.96),
    shopSignOutMat
  );
  shopSignOutside.position.set(0.2, 5.2, 8.39);
  scene.add(shopSignOutside);

  // Small hanging open/closed badge in entrance window
  const doorBadgeMat = new THREE.MeshBasicMaterial({
    map: makeSignTexture('OPEN', '#052e16', '#4ade80', anisotropy),
  });
  const doorBadge = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.44), doorBadgeMat);
  doorBadge.position.set(0.2, 3.65, 8.41);
  scene.add(doorBadge);

  // Striped outdoor shop awning over entrance
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(6.2, 0.22, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.48, metalness: 0.15 })
  );
  awning.position.set(0.2, 4.25, 9.15);
  awning.rotation.x = 0.24;
  scene.add(awning);

  // Sliding glass door frames flanking open walkthrough center
  const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.22 });
  [-2.5, 2.9].forEach((dx) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.45, 0.34), doorFrameMat);
    post.position.set(dx, 2.22, 8.2);
    scene.add(post);
  });

  // Animated sliding glass door panels (slide open when OPEN, meet in center when CLOSED!)
  const slidingDoorLeft = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.9), frontGlassMat);
  slidingDoorLeft.position.set(-2.0, 1.95, 8.2);
  const slidingDoorRight = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.9), frontGlassMat);
  slidingDoorRight.position.set(2.4, 1.95, 8.2);
  scene.add(slidingDoorLeft, slidingDoorRight);

  // Subtle translucent closed shutter tint behind glass when closed
  const shutterMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.45,
    roughness: 0.65,
    transparent: true,
    opacity: 0,
  });
  const closedShutter = new THREE.Mesh(new THREE.BoxGeometry(5.1, 4.1, 0.08), shutterMat);
  closedShutter.position.set(0.2, 2.05, 8.22);
  closedShutter.visible = false;
  scene.add(closedShutter);
  let shopIsOpen = true;

  // Invisible click zone inside doorway to step outside fast
  const doorPos = new THREE.Vector3(0.2, 0, 8.2);
  const doorClickTrigger = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 3.2, 0.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  doorClickTrigger.position.set(0.2, 1.6, 8.25);
  doorClickTrigger.userData.interactive = 'door';
  scene.add(doorClickTrigger);

  // Ceiling slab
  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.32, 12.1),
    new THREE.MeshStandardMaterial({ color: 0x0b101c, roughness: 0.92, metalness: 0.05 })
  );
  ceiling.position.set(0, 6.45, 2.35);
  scene.add(ceiling);

  // Baseboard molding strip
  const baseboardMat = new THREE.MeshStandardMaterial({ color: 0x0b1120, roughness: 0.72, metalness: 0.18 });
  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(22, 0.24, 0.14), baseboardMat);
  baseboard.position.set(0, 0.12, -3.32);
  scene.add(baseboard);

  // Overhead structural soffit beams
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.3 });
  [-1.25, 3.2].forEach((bz) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(22, 0.38, 0.58), beamMat);
    beam.position.set(0, 5.95, bz);
    scene.add(beam);
  });

  // Back Panorama Skyline Window
  const windowFrame = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 2.7, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.55 })
  );
  windowFrame.position.set(3.2, 3.55, -3.34);
  scene.add(windowFrame);

  let currentSky: LightingPreset = 'night';
  const windowMat = new THREE.MeshBasicMaterial({
    map: makeWindowSkyTexture(anisotropy, 'night'),
  });
  const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(5.26, 2.38), windowMat);
  windowPane.position.set(3.2, 3.55, -3.23);
  scene.add(windowPane);

  const windowSill = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 0.14, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.45 })
  );
  windowSill.position.set(3.2, 2.18, -3.25);
  scene.add(windowSill);

  // Hanging Pendant Lamps
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.4 });
  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.78,
    roughness: 0.28,
    side: THREE.DoubleSide,
  });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.2 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  [-4.4, 0.6, 5.2].forEach((lx) => {
    const lamp = new THREE.Group();
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.5, 8), cordMat);
    cord.position.y = 5.05;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.36, 20, 1, true), shadeMat);
    shade.position.y = 4.24;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.022, 8, 24), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 4.07;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 12), bulbMat);
    bulb.position.y = 4.12;
    lamp.add(cord, shade, rim, bulb);
    lamp.position.set(lx, 0, -1.25);
    scene.add(lamp);
  });

  // Neon sign above vending machine
  const neonBack = new THREE.Mesh(
    new THREE.BoxGeometry(4.55, 1.18, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.4, metalness: 0.6 })
  );
  neonBack.position.set(-4.4, 4.92, -3.32);
  scene.add(neonBack);

  const neonMat = new THREE.MeshBasicMaterial({
    map: makeSignTexture('VEND 24/7', '#060a14', '#38bdf8', anisotropy),
  });
  const neonSign = new THREE.Mesh(new THREE.PlaneGeometry(4.36, 1.02), neonMat);
  neonSign.position.set(-4.4, 4.92, -3.23);
  scene.add(neonSign);
  let isVip = false;

  // Framed menu poster
  const posterFrame = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 1.48, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 })
  );
  posterFrame.position.set(-0.95, 3.5, -3.34);
  scene.add(posterFrame);

  const poster = new THREE.Mesh(
    new THREE.PlaneGeometry(2.16, 1.28),
    new THREE.MeshStandardMaterial({
      map: makeSignTexture('FRESH MENU', '#131d2e', '#fbbf24', anisotropy, 'A1 · B2 · C3 · D4'),
      roughness: 0.48,
      metalness: 0.05,
    })
  );
  poster.position.set(-0.95, 3.5, -3.28);
  scene.add(poster);

  // Interactive Wall Jukebox / Lo-Fi Stereo
  const jukeboxPos = new THREE.Vector3(-7.6, 0, -2.55);
  const jukeboxGroup = new THREE.Group();
  const jukeBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 1.38, 0.62),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.52, roughness: 0.36 })
  );
  jukeBody.position.y = 1.88;
  jukeBody.castShadow = true;
  const jukeStand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.32, 1.2, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.6, roughness: 0.4 })
  );
  jukeStand.position.y = 0.6;
  let jukeboxPlaying = false;
  const jukeScreenMat = new THREE.MeshBasicMaterial({
    map: makeJukeboxTexture(anisotropy, false),
  });
  const jukeScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98), jukeScreenMat);
  jukeScreen.position.set(0, 1.92, 0.32);
  jukeboxGroup.add(jukeStand, jukeBody, jukeScreen);
  jukeboxGroup.position.copy(jukeboxPos);
  jukeboxGroup.traverse((child) => {
    child.userData.interactive = 'jukebox';
  });
  scene.add(jukeboxGroup);

  // Checkout Counter + Tip Jar
  const counterPos = new THREE.Vector3(2.25, 0, -2.25);
  const counterGroup = new THREE.Group();
  const counterBase = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.12, 1.05),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.25 })
  );
  counterBase.position.y = 0.56;
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(3.62, 0.12, 1.24),
    new THREE.MeshStandardMaterial({
      map: makeCounterTopTexture(anisotropy),
      roughness: 0.32,
      metalness: 0.35,
    })
  );
  counterTop.position.y = 1.18;
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  const counterAccent = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.08, 0.05),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  counterAccent.position.set(0, 0.96, 0.53);
  const posBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.32, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.5 })
  );
  posBase.position.set(0.75, 1.4, 0);
  const posScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.26),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  posScreen.position.set(0.75, 1.44, 0.215);
  const counterShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.4, 2.0),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  counterShadow.rotation.x = -Math.PI / 2;
  counterShadow.position.y = 0.015;
  counterGroup.add(counterBase, counterTop, counterAccent, posBase, posScreen, counterShadow);
  counterGroup.position.copy(counterPos);
  scene.add(counterGroup);

  // Interactive Glass Tip Jar
  const tipJarPos = new THREE.Vector3(1.5, 0, -2.05);
  const tipJarGroup = new THREE.Group();
  const jarGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.22, 0.46, 16),
    new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.38,
      roughness: 0.08,
      metalness: 0.1,
    })
  );
  jarGlass.position.y = 1.47;
  const jarLid = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.032, 8, 18),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.2 })
  );
  jarLid.rotation.x = Math.PI / 2;
  jarLid.position.y = 1.7;
  const jarCoins = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19, 0.19, 0.34, 14),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.88, roughness: 0.22, emissive: 0x78350f, emissiveIntensity: 0.3 })
  );
  jarCoins.position.y = 1.3;
  jarCoins.scale.y = 0.05;
  jarCoins.visible = false;
  tipJarGroup.add(jarGlass, jarLid, jarCoins);
  tipJarGroup.position.copy(tipJarPos);
  tipJarGroup.traverse((child) => {
    child.userData.interactive = 'tipjar';
  });
  scene.add(tipJarGroup);

  // Recycling bin
  const binPos = new THREE.Vector3(-2.45, 0, -2.15);
  const binGroup = new THREE.Group();
  const binBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.28, 0.86, 16),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 })
  );
  binBody.position.y = 0.43;
  binBody.castShadow = true;
  binBody.receiveShadow = true;
  const binLid = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.045, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 })
  );
  binLid.rotation.x = Math.PI / 2;
  binLid.position.y = 0.86;
  const binShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  binShadow.rotation.x = -Math.PI / 2;
  binShadow.position.y = 0.015;
  binGroup.add(binBody, binLid, binShadow);
  binGroup.position.copy(binPos);
  scene.add(binGroup);

  // Cozy waiting bench
  const benchGroup = new THREE.Group();
  const benchSeat = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.14, 0.65),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72, metalness: 0.08 })
  );
  benchSeat.position.y = 0.68;
  benchSeat.castShadow = true;
  const legMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.75 });
  [-0.82, 0.82].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.66, 0.52), legMat);
    leg.position.set(lx, 0.33, 0);
    benchGroup.add(leg);
  });
  benchGroup.add(benchSeat);
  benchGroup.position.set(8.6, 0, -0.4);
  benchGroup.rotation.y = -Math.PI / 2;
  scene.add(benchGroup);

  // Potted Plant
  const potGroup = new THREE.Group();
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.31, 0.72, 18),
    new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.82, metalness: 0.02 })
  );
  pot.position.y = 0.36;
  const potRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.055, 10, 20),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 })
  );
  potRim.rotation.x = Math.PI / 2;
  potRim.position.y = 0.7;
  const soil = new THREE.Mesh(
    new THREE.CircleGeometry(0.41, 16),
    new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.95 })
  );
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.71;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.08, 0.55, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 })
  );
  trunk.position.y = 0.92;
  const leafMatA = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.68 });
  const leafMatB = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.74 });
  const clusterA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1), leafMatA);
  clusterA.position.set(0, 1.38, 0);
  const clusterB = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 1), leafMatB);
  clusterB.position.set(-0.34, 1.22, 0.16);
  const clusterC = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), leafMatA);
  clusterC.position.set(0.32, 1.26, -0.14);
  const potShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.6, 1.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.55 })
  );
  potShadow.rotation.x = -Math.PI / 2;
  potShadow.position.y = 0.015;
  potGroup.add(pot, potRim, soil, trunk, clusterA, clusterB, clusterC, potShadow);
  potGroup.position.set(7.8, 0, -2.25);
  scene.add(potGroup);

  // =====================================================
  // Customizable Shop Decor & Furniture (controlled from My Shop tab)
  // =====================================================
  const makeDecorGroup = (x: number, y: number, z: number): { group: THREE.Group; baseX: number } => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    scene.add(group);
    return { group, baseX: x };
  };

  // 1. Extra glowing neon wall banner
  const decNeon = makeDecorGroup(-4.4, 4.15, -3.32);
  const decNeonPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 0.72),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('OPEN • FRESH SNACKS', '#060c18', '#38bdf8', anisotropy) })
  );
  decNeon.group.add(decNeonPanel);

  // 2. Corner tall palms (re-uses potGroup style near entrance!)
  const decPlants = makeDecorGroup(-8.6, 0, 6.2);
  const dpPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.25, 0.65, 10),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 })
  );
  dpPot.position.y = 0.32;
  const dpLeaf = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.68, 1),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.68 })
  );
  dpLeaf.position.y = 1.25;
  decPlants.group.add(dpPot, dpLeaf);

  // 3. Lounge woven carpet
  const decRug = makeDecorGroup(0.2, 0.025, 2.5);
  const rugMesh = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.03, 3.2),
    new THREE.MeshStandardMaterial({ color: 0x831843, roughness: 0.96 })
  );
  const rugBorder = new THREE.Mesh(
    new THREE.BoxGeometry(5.8, 0.02, 3.4),
    new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.94 })
  );
  decRug.group.add(rugBorder, rugMesh);

  // 4. Stocked impulse-buy snack shelf rack
  const decRack = makeDecorGroup(5.8, 0, 6.2);
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.45, roughness: 0.45 });
  const rackFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.9, 0.65), rackMat);
  rackFrame.position.y = 0.95;
  decRack.group.add(rackFrame);
  [0xef4444, 0xf59e0b, 0x38bdf8, 0x4ade80].forEach((sc, si) => {
    const row = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.28, 0.34),
      new THREE.MeshStandardMaterial({ color: sc, roughness: 0.5 })
    );
    row.position.set(0, 0.45 + si * 0.42, -0.22);
    decRack.group.add(row);
  });

  // 5. Promo display table
  const decTable = makeDecorGroup(-6.4, 0, 3.6);
  const dtTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.14, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.6 })
  );
  dtTop.position.y = 0.85;
  const dtLeg = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.82, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 })
  );
  dtLeg.position.y = 0.41;
  const dtBoxA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.42), new THREE.MeshStandardMaterial({ color: 0xf97316 }));
  dtBoxA.position.set(-0.55, 1.1, 0);
  const dtBoxB = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.36), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
  dtBoxB.position.set(0.42, 1.16, 0);
  decTable.group.add(dtLeg, dtTop, dtBoxA, dtBoxB);

  // 6. Espresso bar cart
  const decCoffee = makeDecorGroup(7.2, 0, 1.4);
  const ccBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.98, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.58 })
  );
  ccBody.position.y = 0.49;
  const ccMach = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.56, 0.52),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.28 })
  );
  ccMach.position.set(-0.35, 1.26, 0);
  const ccCup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.09, 0.2, 10),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc })
  );
  ccCup.position.set(0.42, 1.08, 0);
  decCoffee.group.add(ccBody, ccMach, ccCup);

  // 7. Retro mini arcade cabinet
  const decArcade = makeDecorGroup(-9.6, 0, 1.2);
  const arcCab = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 2.05, 0.88),
    new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.45 })
  );
  arcCab.position.y = 1.02;
  const arcScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.72, 0.56),
    new THREE.MeshBasicMaterial({ color: 0xc084fc })
  );
  arcScreen.rotation.y = Math.PI / 2;
  arcScreen.position.set(0.49, 1.38, 0);
  decArcade.group.add(arcCab, arcScreen);

  // 8. Framed wall art pair
  const decArt = makeDecorGroup(-10.58, 2.45, -0.4);
  const artFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.4, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
  );
  const artCanvas = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 1.15, 1.9),
    new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.65 })
  );
  const artSun = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.48, 0.52),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5 })
  );
  artSun.position.set(0, 0.14, 0.28);
  decArt.group.add(artFrame, artCanvas, artSun);

  // 9. Warm hanging pendant lamps
  const decPendants = makeDecorGroup(0.2, 5.15, 2.4);
  [-2.6, 0, 2.6].forEach((px) => {
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1.65, 6),
      new THREE.MeshStandardMaterial({ color: 0x0f172a })
    );
    cord.position.set(px, 0.85, 0);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.44, 0.36, 14),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.35 })
    );
    shade.position.set(px, 0.02, 0);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xfde68a })
    );
    bulb.position.set(px, -0.1, 0);
    decPendants.group.add(cord, shade, bulb);
  });

  const customDecorGroups: Record<ShopDecorId, { group: THREE.Group; baseX: number }> = {
    neon_sign: decNeon,
    tall_plants: decPlants,
    velvet_rug: decRug,
    snack_rack: decRack,
    display_table: decTable,
    coffee_cart: decCoffee,
    mini_arcade: decArcade,
    gallery_art: decArt,
    pendant_lights: decPendants,
  };

  return {
    tipJarPos,
    jukeboxPos,
    doorPos,
    counterPos,
    binPos,
    setVipSign: (vip: boolean) => {
      if (isVip === vip) return;
      isVip = vip;
      neonMat.map?.dispose();
      neonMat.map = vip
        ? makeSignTexture('VIP LOUNGE', '#110b02', '#fbbf24', anisotropy)
        : makeSignTexture('VEND 24/7', '#060a14', '#38bdf8', anisotropy);
      neonMat.needsUpdate = true;
    },
    setWindowSky: (mode: LightingPreset) => {
      if (currentSky === mode) return;
      currentSky = mode;
      windowMat.map?.dispose();
      windowMat.map = makeWindowSkyTexture(anisotropy, mode);
      windowMat.needsUpdate = true;
    },
    setJukeboxPlaying: (playing: boolean) => {
      if (jukeboxPlaying === playing) return;
      jukeboxPlaying = playing;
      jukeScreenMat.map?.dispose();
      jukeScreenMat.map = makeJukeboxTexture(anisotropy, playing);
      jukeScreenMat.needsUpdate = true;
    },
    setTipJarFill: (cents: number) => {
      if (cents <= 0) {
        jarCoins.visible = false;
        return;
      }
      jarCoins.visible = true;
      const ratio = Math.min(1, Math.max(0.14, cents / 500));
      jarCoins.scale.y = ratio;
      jarCoins.position.y = 1.24 + (0.34 * ratio) / 2;
    },
    setShopOpenState: (isOpen: boolean) => {
      if (shopIsOpen === isOpen) return;
      shopIsOpen = isOpen;
      slidingDoorLeft.position.x = isOpen ? -2.0 : -0.92;
      slidingDoorRight.position.x = isOpen ? 2.4 : 1.32;
      closedShutter.visible = !isOpen;
      shutterMat.opacity = isOpen ? 0 : 0.62;
      shopSignOutMat.map?.dispose();
      shopSignOutMat.map = isOpen
        ? makeSignTexture('COINDROP OPEN', '#060c18', '#4ade80', anisotropy)
        : makeSignTexture('COINDROP CLOSED', '#1a060a', '#fb7185', anisotropy);
      shopSignOutMat.needsUpdate = true;
      doorBadgeMat.map?.dispose();
      doorBadgeMat.map = isOpen
        ? makeSignTexture('OPEN', '#052e16', '#4ade80', anisotropy)
        : makeSignTexture('CLOSED', '#450a0a', '#fb7185', anisotropy);
      doorBadgeMat.needsUpdate = true;
    },
    applyShopSettings: (settings: PlayerShopSettings) => {
      const theme = SHOP_THEMES.find((t) => t.id === settings.themeId) ?? SHOP_THEMES[0];
      (floor.material as THREE.MeshStandardMaterial).color.setHex(theme.floorTint);
      wallMat.color.setHex(theme.wallTint);
      (awning.material as THREE.MeshStandardMaterial).color.setHex(theme.awningColor);
      (welcomeMat.material as THREE.MeshStandardMaterial).color.setHex(theme.matColor);
      (doorHeader.material as THREE.MeshStandardMaterial).color.setHex(theme.headerColor);

      (Object.keys(customDecorGroups) as ShopDecorId[]).forEach((id) => {
        const entry = customDecorGroups[id];
        const cfg = settings.decorLayout[id];
        if (!entry || !cfg) return;
        entry.group.visible = cfg.enabled;
        entry.group.position.x = entry.baseX + cfg.offsetX;
        entry.group.rotation.y = cfg.rotY;
      });
    },
  };
}

function makeMiniTree(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.28, 1.8, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92 })
  );
  trunk.position.y = 0.9;
  const crownA = new THREE.Mesh(
    new THREE.DodecahedronGeometry(1.15, 1),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 })
  );
  crownA.position.y = 2.4;
  const crownB = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.82, 1),
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.72 })
  );
  crownB.position.set(0.55, 2.0, 0.28);
  g.add(trunk, crownA, crownB);
  g.position.set(x, 0, z);
  return g;
}

function makeMiniKiosk(colorHex: number, signText: string, anisotropy: number): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.4, 1.0),
    new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.65, roughness: 0.26 })
  );
  body.position.y = 1.2;
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 1.2),
    new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.6 })
  );
  glass.position.set(0, 1.38, 0.51);
  const topSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 0.34),
    new THREE.MeshBasicMaterial({ map: makeSignTexture(signText, '#020617', '#fbbf24', anisotropy) })
  );
  topSign.position.set(0, 2.22, 0.52);
  g.add(body, glass, topSign);
  g.traverse((c) => {
    c.userData.interactive = 'kiosk';
  });
  return g;
}

export function buildCityWorld(scene: THREE.Scene, anisotropy: number): CityWorldHandle {
  // Expansive outdoor sidewalk concrete slab spanning entire neighborhood (shops + civic + homes!)
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86, metalness: 0.04 });
  const plazaGround = new THREE.Mesh(new THREE.BoxGeometry(102, 0.3, 62), sidewalkMat);
  plazaGround.position.set(1.5, -0.26, 20.5);
  plazaGround.receiveShadow = true;
  scene.add(plazaGround);

  // Subtle green park grass band along the residential lane & outer edges
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x1e3a28, roughness: 0.94 });
  const grassStrip = new THREE.Mesh(new THREE.BoxGeometry(102, 0.06, 12.5), grassMat);
  grassStrip.position.set(1.5, -0.1, 35.5);
  scene.add(grassStrip);

  // Residential concrete walkway running in front of all 6 homes
  const homeWalk = new THREE.Mesh(
    new THREE.BoxGeometry(82, 0.08, 2.8),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 })
  );
  homeWalk.position.set(4, -0.07, 30.2);
  scene.add(homeWalk);

  // Main Asphalt avenue running horizontally between north & south districts
  const road = new THREE.Mesh(
    new THREE.BoxGeometry(104, 0.08, 6.2),
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92 })
  );
  road.position.set(1.5, -0.09, 15.8);
  scene.add(road);

  // Dashed lane divider stripes
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
  for (let rx = -46; rx <= 48; rx += 3.8) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.16), stripeMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(rx, -0.04, 15.8);
    scene.add(dash);
  }

  // White crosswalk stripes aligned with citizen sidewalk connectors!
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  [-19.2, 0.2, 19.6, 30.8].forEach((crossX) => {
    for (let dx = -1.1; dx <= 1.1; dx += 0.72) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 5.4), crossMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(crossX + dx, -0.035, 15.8);
      scene.add(bar);
    }
  });

  // Sidewalk curb lines along north & south avenue
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
  [12.6, 19.0].forEach((cz) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(104, 0.14, 0.28), curbMat);
    curb.position.set(1.5, -0.02, cz);
    scene.add(curb);
  });

  // Glowing Street Lamps along the avenue
  const lampBulbMats: THREE.MeshBasicMaterial[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });
  [-32, -22, -12, -4, 6, 14, 22, 32, 40].forEach((lx) => {
    [11.8, 19.8].forEach((lz) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.4, 8), poleMat);
      pole.position.set(lx, 2.2, lz);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.9), poleMat);
      arm.position.set(lx, 4.35, lz < 16 ? lz + 0.35 : lz - 0.35);
      const bMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      lampBulbMats.push(bMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), bMat);
      bulb.position.set(lx, 4.18, lz < 16 ? lz + 0.65 : lz - 0.65);
      scene.add(pole, arm, bulb);
    });
  });

  // City Plaza Fountain (east side of storefront, x = 15.6, z = 6.2)
  const fountainPos = new THREE.Vector3(15.6, 0, 6.2);
  const fGroup = new THREE.Group();
  const fBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.4, 0.65, 20),
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.68, metalness: 0.1 })
  );
  fBase.position.y = 0.32;
  const fWater = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 1.9, 0.56, 20),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.15, metalness: 0.4, emissive: 0x0369a1, emissiveIntensity: 0.35 })
  );
  fWater.position.y = 0.38;
  const fPillar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.42, 1.85, 12),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55 })
  );
  fPillar.position.y = 1.1;
  const fTopBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.36, 0.32, 16),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
  );
  fTopBowl.position.y = 2.02;
  const fSpout = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
  );
  fSpout.position.y = 2.38;
  fGroup.add(fBase, fWater, fPillar, fTopBowl, fSpout);
  fGroup.position.copy(fountainPos);
  fGroup.traverse((c) => {
    c.userData.interactive = 'fountain';
  });
  scene.add(fGroup);

  // Alien UFO Portal Disc & Tractor Beam in the Plaza (only active during Alien arrivals!)
  const alienPortal = new THREE.Group();
  const portalRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.45, 0.12, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0x7ed957 })
  );
  portalRing.rotation.x = Math.PI / 2;
  portalRing.position.y = 0.08;
  const portalBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 1.45, 8.5, 20, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x84cc16, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
  );
  portalBeam.position.y = 4.3;
  const ufoHull = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 2.2, 0.55, 18),
    new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.2 })
  );
  ufoHull.position.y = 8.6;
  const ufoDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.9, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x7ed957, transparent: true, opacity: 0.85 })
  );
  ufoDome.position.y = 8.9;
  alienPortal.add(portalRing, portalBeam, ufoHull, ufoDome);
  alienPortal.position.set(15.6, 0, 9.8);
  alienPortal.visible = false;
  scene.add(alienPortal);

  // Track dynamic OPEN/CLOSED visual controls for every building
  interface BuildingVisualControl {
    statusMat: THREE.MeshBasicMaterial | null;
    shutter: THREE.Mesh | null;
    doorMat: THREE.MeshBasicMaterial | null;
    winMats: THREE.MeshBasicMaterial[];
    isOpen: boolean;
  }
  const buildingControls: Partial<Record<BuildingId, BuildingVisualControl>> = {};
  const policeLightMats: THREE.MeshBasicMaterial[] = [];

  const addDetailedBuilding = (def: BuildingDef) => {
    const [w, h, d] = def.size;
    const bg = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: def.bodyColor, roughness: def.id === 'office' ? 0.35 : 0.72, metalness: def.id === 'office' ? 0.65 : 0.12 })
    );
    hull.position.y = h / 2;
    bg.add(hull);

    // Front face local Z direction: facingYaw = 0 faces +Z, facingYaw = Math.PI faces -Z
    const frontSignZ = def.facingYaw === 0 ? 1 : -1;
    const faceRotY = def.facingYaw === 0 ? 0 : Math.PI;

    // Pitched roof trim on residential homes & school
    if (def.kind === 'home' || def.id === 'school') {
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.68, def.kind === 'home' ? 2.1 : 2.5, 4),
        new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.68 })
      );
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
      roof.position.y = h + (def.kind === 'home' ? 1.0 : 1.2);
      bg.add(roof);
    } else if (def.id !== 'site') {
      // Modern rooftop cornice cap
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.3, 0.28, d + 0.3),
        new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.48, metalness: 0.28 })
      );
      cap.position.y = h + 0.12;
      bg.add(cap);
    }

    // Specialized architectural landmarks!
    if (def.id === 'hospital') {
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 0.12), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.12), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      crossV.position.set(0, h - 2.2, frontSignZ * (d / 2 + 0.08));
      crossH.position.set(0, h - 2.2, frontSignZ * (d / 2 + 0.08));
      bg.add(crossV, crossH);
    } else if (def.id === 'police') {
      const blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, 0.35), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
      const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, 0.35), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      blueBar.position.set(-0.45, h + 0.42, 0);
      redBar.position.set(0.45, h + 0.42, 0);
      policeLightMats.push(blueBar.material as THREE.MeshBasicMaterial, redBar.material as THREE.MeshBasicMaterial);
      bg.add(blueBar, redBar);
    } else if (def.id === 'site') {
      // Yellow construction crane arm & scaffolding poles
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.6, 13.5, 0.6), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.5 }));
      mast.position.set(w * 0.35, 6.75, 0);
      const jib = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.45, 0.45), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.5 }));
      jib.position.set(0.5, 13.2, 0);
      bg.add(mast, jib);
    }

    // Awning & main building sign
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.78, 0.22, 1.3),
      new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.5 })
    );
    awning.position.set(0, 3.05, frontSignZ * (d / 2 + 0.55));
    awning.rotation.x = frontSignZ * 0.2;
    bg.add(awning);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(w - 0.8, 5.8), 1.0),
      new THREE.MeshBasicMaterial({
        map: makeSignTexture(def.signText, '#090d16', def.signFg, anisotropy),
      })
    );
    sign.rotation.y = faceRotY;
    sign.position.set(0, 4.35, frontSignZ * (d / 2 + 0.08));
    bg.add(sign);

    // Doorway glow & animated CLOSED shutter for non-home buildings
    const doorMat = new THREE.MeshBasicMaterial({
      color: def.kind === 'home' ? 0xfbbf24 : 0xfde68a,
      transparent: true,
      opacity: 0.34,
    });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.7), doorMat);
    door.rotation.y = faceRotY;
    door.position.set(0, 1.35, frontSignZ * (d / 2 + 0.06));
    bg.add(door);

    let statusMat: THREE.MeshBasicMaterial | null = null;
    let shutter: THREE.Mesh | null = null;
    if (def.kind !== 'home') {
      statusMat = new THREE.MeshBasicMaterial({
        map: makeSignTexture(def.is24h ? '24/7 OPEN' : 'OPEN', '#052e16', '#4ade80', anisotropy),
      });
      const statusSign = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.42), statusMat);
      statusSign.rotation.y = faceRotY;
      statusSign.position.set(0, 3.52, frontSignZ * (d / 2 + 0.09));
      bg.add(statusSign);

      shutter = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 2.7, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6, metalness: 0.45 })
      );
      shutter.position.set(0, 1.35, frontSignZ * (d / 2 + 0.07));
      shutter.visible = false;
      bg.add(shutter);
    }

    // Lit front windows for visual life (dim when closed!)
    const winMats: THREE.MeshBasicMaterial[] = [];
    const winCount = def.id === 'office' ? 6 : 2;
    for (let wi = 0; wi < winCount; wi++) {
      const wm = new THREE.MeshBasicMaterial({ color: def.kind === 'home' ? 0xfde68a : 0xbae6fd, transparent: true, opacity: 0.55 });
      winMats.push(wm);
      const row = Math.floor(wi / 2);
      const col = wi % 2 === 0 ? -1 : 1;
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.05), wm);
      win.rotation.y = faceRotY;
      win.position.set(col * (w * 0.28), def.id === 'office' ? 5.6 + row * 2.3 : 1.9, frontSignZ * (d / 2 + 0.07));
      bg.add(win);
    }

    bg.position.set(def.bodyPos[0], 0, def.bodyPos[1]);
    if (def.id === 'market' || def.id === 'arcade' || def.id === 'cafe') {
      bg.traverse((c) => {
        c.userData.interactive = def.id;
      });
    } else if (def.kind === 'home') {
      const enterHint = new THREE.Mesh(
        new THREE.PlaneGeometry(1.75, 0.36),
        new THREE.MeshBasicMaterial({
          map: makeSignTexture('ENTER HOME', '#052e16', '#fde68a', anisotropy),
        })
      );
      enterHint.rotation.y = faceRotY;
      enterHint.position.set(0, 3.05, frontSignZ * (d / 2 + 0.09));
      bg.add(enterHint);
      bg.traverse((c) => {
        c.userData.interactive = 'home';
        c.userData.homeId = def.id;
      });
    }
    scene.add(bg);

    buildingControls[def.id] = { statusMat, shutter, doorMat, winMats, isOpen: true };
  };

  // Build Bus Stop / Transit Hub separately as an open glass shelter
  const buildTransitHub = (def: BuildingDef) => {
    const g = new THREE.Group();
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.2, 2.2), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 }));
    roof.position.y = 3.0;
    const back = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 0.14), new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.24 }));
    back.position.set(0, 1.45, -0.95);
    const poleL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.0, 0.14), poleMat);
    poleL.position.set(-2.5, 1.5, -0.95);
    const poleR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.0, 0.14), poleMat);
    poleR.position.set(2.5, 1.5, -0.95);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 0.72),
      new THREE.MeshBasicMaterial({ map: makeSignTexture('TRANSIT HUB', '#052e16', '#4ade80', anisotropy) })
    );
    board.position.set(0, 3.45, 0);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4, 0.6), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 }));
    bench.position.set(0, 0.45, -0.4);
    g.add(roof, back, poleL, poleR, board, bench);
    g.position.set(def.bodyPos[0], 0, def.bodyPos[1]);
    scene.add(g);
  };

  // Instantiate EVERY building from CITY_BUILDINGS except 'shop' (handled by detailed buildStorefront)
  CITY_BUILDINGS.forEach((def) => {
    if (def.id === 'shop') return;
    if (def.id === 'busstop') buildTransitHub(def);
    else addDetailedBuilding(def);
  });

  const marketPos = new THREE.Vector3(-12.5, 0, 23.8);
  const arcadePos = new THREE.Vector3(0.8, 0, 24.0);
  const cafePos = new THREE.Vector3(13.5, 0, 23.8);

  // Distant skyscraper backdrop silhouettes so skyline feels real from any angle
  [
    [-42, 42, 12, 22, 10, 0x0f172a],
    [-18, 46, 13, 28, 10, 0x111827],
    [10, 46, 14, 30, 10, 0x0f172a],
    [36, 44, 12, 24, 10, 0x111827],
    [-46, 2, 10, 19, 12, 0x1e293b],
    [48, 4, 10, 21, 12, 0x0f172a],
  ].forEach(([bx, bz, bw, bh, bd, col]) => {
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(bw, bh, bd),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 })
    );
    tower.position.set(bx, bh / 2 - 0.1, bz);
    scene.add(tower);
  });

  // Street Trees framing Plaza, Homes & Avenue
  [
    [-9.5, 10.6],
    [9.8, 10.8],
    [19.8, 10.4],
    [19.8, 2.0],
    [-31.5, 29.8],
    [-19.8, 29.8],
    [-8.0, 29.8],
    [4.0, 29.8],
    [16.0, 29.8],
    [28.0, 29.8],
  ].forEach(([tx, tz]) => scene.add(makeMiniTree(tx, tz)));

  // Expandable Outdoor City Kiosks (unlocked when player buys them!)
  const kioskMeshes: Partial<Record<CityPlaceId, THREE.Group>> = {
    plaza: makeMiniKiosk(0x059669, 'PLAZA VEND', anisotropy),
    market: makeMiniKiosk(0xd97706, 'MARKET VEND', anisotropy),
    arcade: makeMiniKiosk(0x7c3aed, 'ARCADE VEND', anisotropy),
    cafe: makeMiniKiosk(0xe11d48, 'CAFE VEND', anisotropy),
  };
  kioskMeshes.plaza!.position.set(12.2, 0, 5.2);
  kioskMeshes.market!.position.set(-7.2, 0, 20.1);
  kioskMeshes.market!.rotation.y = Math.PI;
  kioskMeshes.arcade!.position.set(5.4, 0, 20.1);
  kioskMeshes.arcade!.rotation.y = Math.PI;
  kioskMeshes.cafe!.position.set(18.0, 0, 20.1);
  kioskMeshes.cafe!.rotation.y = Math.PI;
  Object.values(kioskMeshes).forEach((m) => {
    if (!m) return;
    m.visible = false;
    scene.add(m);
  });

  // Diverse animated 3D vehicles: Taxi, City Bus, Delivery Van, Sedan!
  const vehicleSpecs = [
    { kind: 'taxi', col: 0xfacc15, cabCol: 0xfef08a, len: 3.2, h: 0.72, dir: 1 as const, speed: 6.2, x: -24 },
    { kind: 'bus', col: 0x0284c7, cabCol: 0xe2e8f0, len: 5.8, h: 1.85, dir: -1 as const, speed: 4.5, x: 16 },
    { kind: 'van', col: 0xef4444, cabCol: 0xf8fafc, len: 3.9, h: 1.35, dir: 1 as const, speed: 5.4, x: 4 },
    { kind: 'car', col: 0x10b981, cabCol: 0xe2e8f0, len: 3.0, h: 0.68, dir: -1 as const, speed: 6.8, x: -8 },
  ];
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 10);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.9 });
  const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

  const cars: { group: THREE.Group; speed: number; dir: 1 | -1 }[] = vehicleSpecs.map((spec) => {
    const cg = new THREE.Group();
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(spec.len, spec.h, spec.kind === 'bus' ? 1.85 : 1.55),
      new THREE.MeshStandardMaterial({ color: spec.col, metalness: 0.45, roughness: 0.34 })
    );
    chassis.position.y = 0.28 + spec.h / 2;
    cg.add(chassis);

    if (spec.kind === 'car' || spec.kind === 'taxi') {
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.6, 1.38),
        new THREE.MeshStandardMaterial({ color: spec.cabCol, metalness: 0.3, roughness: 0.25 })
      );
      cabin.position.set(-0.2, 1.12, 0);
      cg.add(cabin);
    } else if (spec.kind === 'bus') {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(spec.len - 0.3, 0.55, 1.9),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72 })
      );
      strip.position.set(0, 1.58, 0);
      cg.add(strip);
    } else {
      const cab = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.95, 1.48),
        new THREE.MeshStandardMaterial({ color: spec.cabCol, roughness: 0.35 })
      );
      cab.position.set(1.2, 1.05, 0);
      cg.add(cab);
    }

    const wxOff = spec.len * 0.32;
    const wzOff = spec.kind === 'bus' ? 0.9 : 0.78;
    [
      [-wxOff, wzOff],
      [wxOff, wzOff],
      [-wxOff, -wzOff],
      [wxOff, -wzOff],
    ].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, 0.28, wz);
      cg.add(w);
    });
    [-0.5, 0.5].forEach((hz) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.3), headLightMat);
      hl.position.set(spec.len / 2 + 0.02, 0.58, hz);
      cg.add(hl);
    });

    cg.position.set(spec.x, 0, spec.dir === 1 ? 14.5 : 17.2);
    if (spec.dir === -1) cg.rotation.y = Math.PI;
    scene.add(cg);
    return { group: cg, speed: spec.speed, dir: spec.dir };
  });

  return {
    cars,
    fountainPos,
    marketPos,
    arcadePos,
    cafePos,
    setOwnedKiosks: (ids: CityPlaceId[]) => {
      (['plaza', 'market', 'arcade', 'cafe'] as CityPlaceId[]).forEach((id) => {
        const mesh = kioskMeshes[id];
        if (mesh) mesh.visible = ids.includes(id);
      });
    },
    setStreetLampGlow: (mode: LightingPreset) => {
      const col = mode === 'day' ? 0xe2e8f0 : mode === 'sunset' ? 0xfdba74 : 0xfef08a;
      lampBulbMats.forEach((m) => m.color.setHex(col));
    },
    setBuildingOpenState: (id: BuildingId, isOpen: boolean) => {
      const ctrl = buildingControls[id];
      if (!ctrl || ctrl.isOpen === isOpen) return;
      ctrl.isOpen = isOpen;
      if (ctrl.shutter) ctrl.shutter.visible = !isOpen;
      if (ctrl.doorMat) ctrl.doorMat.opacity = isOpen ? 0.34 : 0.06;
      ctrl.winMats.forEach((m) => {
        m.opacity = isOpen ? 0.55 : 0.12;
      });
      if (ctrl.statusMat) {
        ctrl.statusMat.map?.dispose();
        ctrl.statusMat.map = isOpen
          ? makeSignTexture('OPEN', '#052e16', '#4ade80', anisotropy)
          : makeSignTexture('CLOSED', '#450a0a', '#fb7185', anisotropy);
        ctrl.statusMat.needsUpdate = true;
      }
    },
    updateCityVisuals: (nowSec: number, alienActive: boolean) => {
      alienPortal.visible = alienActive;
      if (alienActive) {
        ufoHull.rotation.y = nowSec * 1.4;
        portalBeam.rotation.y = -nowSec * 0.8;
        ufoHull.position.y = 8.6 + Math.sin(nowSec * 2.6) * 0.25;
        ufoDome.position.y = ufoHull.position.y + 0.3;
      }
      // Subtle alternating police station lightbar
      if (policeLightMats.length === 2) {
        const flip = Math.floor(nowSec * 3.5) % 2 === 0;
        policeLightMats[0].color.setHex(flip ? 0x3b82f6 : 0x1e293b);
        policeLightMats[1].color.setHex(flip ? 0x1e293b : 0xef4444);
      }
    },
  };
}

export function buildVendingMachine(
  anisotropy: number,
  isSoftwareGl: boolean,
  shadowTex: THREE.CanvasTexture
): VendingMachineHandle {
  const position = new THREE.Vector3(-4.4, 0, -1.7);
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.62, roughness: 0.28 });
  const trimDarkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.45, roughness: 0.52 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.16 });
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.3 });

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 2.4),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.68 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  group.add(shadowPlane);

  const footGeo = new THREE.CylinderGeometry(0.09, 0.11, 0.12, 10);
  const footMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.92 });
  [
    [-1.02, -0.58],
    [1.02, -0.58],
    [-1.02, 0.58],
    [1.02, 0.58],
  ].forEach(([fx, fz]) => {
    const foot = new THREE.Mesh(footGeo, footMat);
    foot.position.set(fx, 0.06, fz);
    group.add(foot);
  });

  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.48, 4.12, 1.52), bodyMat);
  cab.position.y = 2.18;
  cab.castShadow = true;
  cab.receiveShadow = true;
  group.add(cab);

  for (let i = 0; i < 4; i++) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.72), trimDarkMat);
    vent.position.set(-1.25, 0.65 + i * 0.16, 0);
    group.add(vent);
  }

  const topCap = new THREE.Mesh(new THREE.BoxGeometry(2.56, 0.14, 1.6), trimDarkMat);
  topCap.position.y = 4.24;
  group.add(topCap);

  const headerSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.14, 0.44),
    new THREE.MeshBasicMaterial({ map: makeSignTexture('COLD DRINKS', '#020617', '#4ade80', anisotropy) })
  );
  headerSign.position.set(0, 3.88, 0.775);
  group.add(headerSign);

  const bayX = -0.26;
  const bayY = 2.48;
  const bayW = 1.58;
  const bayH = 2.02;
  const barT = 0.08;
  const bezelDepth = 0.28;
  const bezelZ = 0.89;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(bayW + barT, barT, bezelDepth), chromeMat);
  topBar.position.set(bayX, bayY + bayH / 2, bezelZ);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(bayW + barT, barT, bezelDepth), chromeMat);
  botBar.position.set(bayX, bayY - bayH / 2, bezelZ);
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(barT, bayH, bezelDepth), chromeMat);
  leftBar.position.set(bayX - bayW / 2, bayY, bezelZ);
  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(barT, bayH, bezelDepth), chromeMat);
  rightBar.position.set(bayX + bayW / 2, bayY, bezelZ);
  group.add(topBar, botBar, leftBar, rightBar);

  const recess = new THREE.Mesh(
    new THREE.PlaneGeometry(bayW - 0.06, bayH - 0.06),
    new THREE.MeshStandardMaterial({
      color: 0x0b1220,
      roughness: 0.72,
      metalness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  recess.position.set(bayX, bayY, 0.768);
  group.add(recess);

  const ledMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.16, 0.045, 0.06), ledMat);
  ledStrip.position.set(bayX, bayY + bayH / 2 - 0.09, 0.82);
  group.add(ledStrip);

  const rowYs = [2.62, 1.82];
  rowYs.forEach((sy) => {
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(bayW - 0.1, 0.045, 0.23), shelfMat);
    shelf.position.set(bayX, sy, 0.885);
    group.add(shelf);
  });

  const slotMeshes: Record<SlotCode, THREE.Object3D[]> = { A1: [], B2: [], C3: [], D4: [] };
  const coilMeshes: Record<SlotCode, THREE.Object3D[]> = { A1: [], B2: [], C3: [], D4: [] };

  SHOP_ITEMS.forEach((item, colIdx) => {
    const sx = bayX - 0.52 + colIdx * 0.345;
    const itemMat = new THREE.MeshStandardMaterial({
      color: item.colorHex,
      metalness: item.kind === 'can' ? 0.68 : 0.22,
      roughness: item.kind === 'bag' ? 0.48 : 0.22,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 });

    rowYs.forEach((sy) => {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.014, 6, 16), chromeMat);
      coil.position.set(sx, sy + 0.14, 0.8);
      group.add(coil);
      coilMeshes[item.code].push(coil);
    });

    for (let i = 0; i < item.maxStock; i++) {
      const unitGroup = new THREE.Group();
      if (item.kind === 'can') {
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.32, 14), itemMat);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.095, 0.03, 14), capMat);
        top.position.y = 0.175;
        unitGroup.add(body, top);
      } else if (item.kind === 'bag') {
        const bag = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.34, 0.08), itemMat);
        unitGroup.add(bag);
      } else if (item.kind === 'bar') {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.06), itemMat);
        const foil = new THREE.Mesh(
          new THREE.BoxGeometry(0.19, 0.09, 0.07),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 })
        );
        foil.position.y = 0.12;
        unitGroup.add(bar, foil);
      } else {
        const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.34, 14), itemMat);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.06, 10), capMat);
        cap.position.y = 0.2;
        unitGroup.add(bottle, cap);
      }

      const shelfRow = i < 2 ? 0 : 1;
      const depthOffset = i % 2 === 0 ? 0.9 : 0.855;
      const xOffset = i % 2 === 0 ? 0 : 0.03;
      unitGroup.position.set(sx + xOffset, rowYs[shelfRow] + 0.195, depthOffset);
      group.add(unitGroup);
      slotMeshes[item.code].push(unitGroup);
    }
  });

  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(bayW - 0.08, bayH - 0.08),
    new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      transmission: isSoftwareGl ? 0 : 0.55,
      transparent: true,
      opacity: isSoftwareGl ? 0.15 : 0.2,
      roughness: 0.06,
      ior: 1.5,
      depthWrite: false,
      clearcoat: 1.0,
    })
  );
  glass.position.set(bayX, bayY, 1.022);
  glass.renderOrder = 5;
  group.add(glass);

  const keypadPanel = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.52, 0.1), trimDarkMat);
  keypadPanel.position.set(0.86, 2.52, 0.81);
  group.add(keypadPanel);

  const keypadFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.92),
    new THREE.MeshStandardMaterial({ map: makeKeypadTexture(anisotropy), roughness: 0.38, metalness: 0.4 })
  );
  keypadFace.position.set(0.86, 2.34, 0.864);
  group.add(keypadFace);

  const lcdGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.22),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  lcdGlow.position.set(0.86, 3.06, 0.865);
  group.add(lcdGlow);

  const chuteFrame = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.56, 0.2), chromeMat);
  chuteFrame.position.set(bayX, 0.84, 0.84);
  group.add(chuteFrame);

  const chuteInterior = new THREE.Mesh(
    new THREE.BoxGeometry(1.52, 0.38, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.85 })
  );
  chuteInterior.position.set(bayX, 0.84, 0.855);
  group.add(chuteInterior);

  const chuteDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.36, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.36 })
  );
  chuteDoor.position.set(bayX, 0.84, 0.945);
  group.add(chuteDoor);

  group.position.copy(position);
  group.traverse((child) => {
    child.userData.interactive = 'machine';
  });

  const updateStock = (stockByCode: Record<SlotCode, number>) => {
    (Object.keys(slotMeshes) as SlotCode[]).forEach((code) => {
      const count = stockByCode[code] ?? 0;
      slotMeshes[code].forEach((mesh, idx) => {
        mesh.visible = idx < count;
      });
    });
  };

  const setFinish = (colorHex: number, metalness: number, roughness: number) => {
    bodyMat.color.setHex(colorHex);
    bodyMat.metalness = metalness;
    bodyMat.roughness = roughness;
    bodyMat.needsUpdate = true;
  };

  const setChillerBright = (bright: boolean) => {
    ledMat.color.setHex(bright ? 0x67e8f9 : 0xbae6fd);
  };

  return { group, position, chuteDoor, slotMeshes, coilMeshes, updateStock, setFinish, setChillerBright };
}

export function buildRestockCrate(
  anisotropy: number,
  shadowTex: THREE.CanvasTexture
): { group: THREE.Group; position: THREE.Vector3 } {
  const position = new THREE.Vector3(5.6, 0, -1.6);
  const group = new THREE.Group();

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 2.2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.6 })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  group.add(shadowPlane);

  const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x45220a, roughness: 0.88 });
  [-0.56, 0, 0.56].forEach((sx) => {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 1.52), woodDarkMat);
    skid.position.set(sx, 0.07, 0);
    group.add(skid);
  });

  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 1.24, 1.48),
    new THREE.MeshStandardMaterial({ map: makeWoodTexture(anisotropy), roughness: 0.82, metalness: 0.04 })
  );
  crate.position.y = 0.76;
  crate.castShadow = true;
  crate.receiveShadow = true;
  group.add(crate);

  const braceMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.82, roughness: 0.3 });
  [
    [-0.73, -0.73],
    [0.73, -0.73],
    [-0.73, 0.73],
    [0.73, 0.73],
  ].forEach(([bx, bz]) => {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.26, 0.08), braceMat);
    brace.position.set(bx, 0.76, bz);
    group.add(brace);
  });

  const colors = [0xdc2626, 0xd97706, 0x0284c7];
  colors.forEach((col, i) => {
    const can = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.34, 14),
      new THREE.MeshStandardMaterial({ color: col, metalness: 0.65, roughness: 0.25 })
    );
    can.position.set(-0.28 + i * 0.28, 1.55, i === 1 ? -0.18 : 0.16);
    group.add(can);
  });

  group.position.copy(position);
  group.traverse((child) => {
    child.userData.interactive = 'crate';
  });
  return { group, position };
}

export function buildLitterCup(id: string): THREE.Group {
  const g = new THREE.Group();
  const colors = [0xf8fafc, 0xef4444, 0x38bdf8, 0xfbbf24];
  const cupColor = colors[Math.floor(Math.random() * colors.length)];
  const cup = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.085, 0.26, 10),
    new THREE.MeshStandardMaterial({ color: cupColor, roughness: 0.55 })
  );
  cup.rotation.z = Math.PI / 2 - 0.15;
  cup.position.y = 0.095;
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.118, 0.118, 0.03, 10),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
  );
  lid.rotation.z = Math.PI / 2 - 0.15;
  lid.position.set(-0.12, 0.115, 0);
  const straw = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e })
  );
  straw.rotation.z = Math.PI / 2 + 0.1;
  straw.position.set(-0.18, 0.13, 0);
  g.add(cup, lid, straw);
  g.traverse((c) => {
    c.userData.interactive = 'litter';
    c.userData.litterId = id;
  });
  return g;
}

export function buildCharacterRig(
  opts: CharacterOptions,
  anisotropy: number,
  shadowTex: THREE.CanvasTexture
): CharacterRig {
  const root = new THREE.Group();
  const isVip = Boolean(opts.isVip);
  const hairStyle: HairStyle = opts.hairStyle ?? 'short';
  const hairColor = opts.hairColor ?? 0x1e293b;
  const pantsColor = opts.pantsColor ?? (isVip ? 0x111827 : 0x1e293b);

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.28, 1.28),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.52 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  const legMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.72 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: opts.isPlayer ? 0xf8fafc : isVip ? 0xd97706 : 0x334155,
    roughness: isVip ? 0.3 : 0.62,
    metalness: isVip ? 0.65 : 0.08,
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85 });

  const makeLeg = (x: number) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.76, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.118, 0.41, 8, 12), legMat);
    leg.position.y = -0.31;
    leg.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.122, 0.075, 12), cuffMat);
    cuff.position.y = -0.56;
    const shoeUpper = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.125, 0.34), shoeMat);
    shoeUpper.position.set(0, -0.66, 0.055);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.36), soleMat);
    sole.position.set(0, -0.725, 0.055);
    hip.add(leg, cuff, shoeUpper, sole);
    return hip;
  };
  const legL = makeLeg(-0.165);
  const legR = makeLeg(0.165);
  root.add(legL, legR);

  const torsoGroup = new THREE.Group();
  root.add(torsoGroup);

  // FIXED: Smooth rounded waist/pelvis that hugs seamlessly inside the torso (no boxy overhang!)
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.27, 0.22, 16), legMat);
  pelvis.scale.set(1.06, 1.0, 0.72);
  pelvis.position.y = 0.88;
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.305, 0.305, 0.055, 16),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.2 })
  );
  belt.scale.set(1.06, 1.0, 0.73);
  belt.position.y = 0.96;
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.065, 0.045),
    new THREE.MeshStandardMaterial({ color: isVip ? 0xfbbf24 : 0xcbd5e1, metalness: 0.9, roughness: 0.18 })
  );
  buckle.position.set(0, 0.96, 0.225);
  torsoGroup.add(pelvis, belt, buckle);

  // Sculpted rounded jacket/hoodie torso
  const shirtMat = new THREE.MeshStandardMaterial({
    color: isVip ? 0x111827 : opts.shirtColor,
    roughness: isVip ? 0.35 : 0.6,
    metalness: isVip ? 0.35 : 0.04,
  });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.46, 8, 16), shirtMat);
  torso.scale.set(1.08, 1.0, 0.72);
  torso.position.y = 1.38;
  torso.castShadow = true;
  torsoGroup.add(torso);

  const innerTee = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.56, 0.03),
    new THREE.MeshStandardMaterial({
      color: isVip ? 0xfbbf24 : opts.isStaff ? 0xf8fafc : 0xf1f5f9,
      roughness: isVip ? 0.25 : 0.75,
      metalness: isVip ? 0.75 : 0.0,
    })
  );
  innerTee.position.set(0, 1.44, 0.225);
  torsoGroup.add(innerTee);

  if (opts.isStaff) {
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.325, 0.315, 0.56, 16, 1, false, -0.95, 1.9),
      new THREE.MeshStandardMaterial({ color: opts.staffBadgeColor ?? 0x0ea5e9, roughness: 0.58 })
    );
    apron.scale.set(1.06, 1.0, 0.74);
    apron.position.set(0, 1.18, 0.01);
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.08, 0.025),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    badge.position.set(0.16, 1.56, 0.245);
    torsoGroup.add(apron, badge);
  } else if (isVip) {
    const chain = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.022, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.94, roughness: 0.14 })
    );
    chain.rotation.x = Math.PI * 0.44;
    chain.position.set(0, 1.68, 0.17);
    torsoGroup.add(chain);
  }

  const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinHex, roughness: 0.58 });
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.2, 12), skinMat);
  neck.position.y = 1.84;
  torsoGroup.add(neck);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.155, 0.036, 8, 18),
    new THREE.MeshStandardMaterial({ color: isVip ? 0xfbbf24 : 0xe2e8f0, roughness: 0.55 })
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.77;
  torsoGroup.add(collar);

  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.42, 1.65, 0);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.118, 10, 10), shirtMat);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.36, 8, 12), shirtMat);
    sleeve.position.y = -0.24;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.084, 0.055, 10), cuffMat);
    cuff.position.y = -0.45;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), skinMat);
    hand.position.y = -0.52;
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
    thumb.position.set(-side * 0.055, -0.5, 0.055);
    shoulder.add(pad, sleeve, cuff, hand, thumb);
    return shoulder;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torsoGroup.add(armL, armR);

  // Worker Props (carry box for Leo, broom for Maya, promo flyer for Zoe)
  let carryBox: THREE.Mesh | null = null;
  let broom: THREE.Group | null = null;
  let flyer: THREE.Mesh | null = null;
  if (opts.staffKind === 'runner') {
    carryBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.34, 0.38),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })
    );
    carryBox.position.set(0, 1.32, 0.48);
    carryBox.visible = false;
    torsoGroup.add(carryBox);
  } else if (opts.staffKind === 'cleaner') {
    broom = new THREE.Group();
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 1.35, 8),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.78 })
    );
    handle.position.y = -0.25;
    const bristle = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.92 })
    );
    bristle.position.y = -0.92;
    broom.add(handle, bristle);
    broom.position.set(0.04, -0.42, 0.12);
    broom.rotation.x = 0.25;
    armR.add(broom);
  } else if (opts.staffKind === 'host') {
    flyer = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.02, 0.28),
      new THREE.MeshBasicMaterial({ color: 0xf472b6 })
    );
    flyer.position.set(0, -0.52, 0.14);
    armR.add(flyer);
  }

  // Sleek rounded backpack
  if (opts.isPlayer || opts.hasBag) {
    const pack = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.18, 0.22, 6, 12),
      new THREE.MeshStandardMaterial({
        color: opts.isPlayer ? 0xf59e0b : 0x475569,
        roughness: 0.52,
      })
    );
    pack.scale.set(1.22, 1.0, 0.65);
    pack.position.set(0, 1.36, -0.28);
    torsoGroup.add(pack);
  }

  // Head group
  const headGroup = new THREE.Group();
  headGroup.position.y = 2.2;
  torsoGroup.add(headGroup);

  const faceStyle: FaceStyleOptions = {
    skinHex: opts.skinHex,
    irisHex: opts.irisHex ?? '#3b2416',
    browHex: `#${hairColor.toString(16).padStart(6, '0')}`,
    freckles: opts.freckles,
    stubble: opts.stubble,
  };

  const moodTextures: Record<FaceMood, THREE.CanvasTexture> = {
    neutral: makeFaceTexture(faceStyle, 'neutral', anisotropy),
    happy: makeFaceTexture(faceStyle, 'happy', anisotropy),
    angry: makeFaceTexture(faceStyle, 'angry', anisotropy),
    blink: makeFaceTexture(faceStyle, 'blink', anisotropy),
    vip: makeFaceTexture(faceStyle, 'vip', anisotropy),
  };

  const initialMood: FaceMood = isVip ? 'vip' : 'neutral';
  const faceMat = new THREE.MeshStandardMaterial({
    map: moodTextures[initialMood],
    roughness: 0.54,
  });

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 26, 24), faceMat);
  head.rotation.y = -Math.PI / 2;
  head.castShadow = true;
  headGroup.add(head);

  // Cute ears + button nose
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), skinMat);
  earL.scale.set(0.55, 1.0, 0.8);
  earL.position.set(-0.35, -0.02, -0.01);
  const earR = earL.clone();
  earR.position.x = 0.35;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), skinMat);
  nose.scale.set(0.95, 0.78, 1.1);
  nose.position.set(0, -0.04, 0.358);
  headGroup.add(earL, earR, nose);

  // FIXED Hair caps sit slightly higher so forehead, eyebrows & bright eyes show cleanly!
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.78 });
  if (opts.isPlayer || hairStyle === 'cap') {
    const capColor = opts.isPlayer ? 0x0ea5e9 : opts.shirtColor;
    const brimColor = opts.isPlayer ? 0x0284c7 : 0x0f172a;
    const capCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.345, 0.37, 0.21, 18),
      new THREE.MeshStandardMaterial({ color: capColor, metalness: 0.2, roughness: 0.42 })
    );
    capCrown.position.set(0, 0.28, -0.01);
    const brim = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.05, 0.32),
      new THREE.MeshStandardMaterial({ color: brimColor, roughness: 0.4 })
    );
    brim.position.set(0, 0.205, 0.31);
    headGroup.add(capCrown, brim);
  } else if (hairStyle === 'beanie') {
    const beanieMat = new THREE.MeshStandardMaterial({ color: opts.shirtColor, roughness: 0.88 });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.375, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      beanieMat
    );
    dome.position.set(0, 0.1, -0.02);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.064, 10, 22), beanieMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.22, -0.01);
    const pom = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 })
    );
    pom.position.set(0, 0.48, -0.06);
    headGroup.add(dome, cuff, pom);
  } else if (hairStyle === 'bun') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.382, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hairMat
    );
    cap.position.set(0, 0.1, -0.04);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), hairMat);
    bun.position.set(0, 0.41, -0.18);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.355, 0.024, 8, 22),
      new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.45 })
    );
    band.rotation.x = Math.PI / 2 - 0.15;
    band.position.set(0, 0.22, -0.01);
    headGroup.add(cap, bun, band);
  } else if (hairStyle === 'bob') {
    const top = new THREE.Mesh(
      new THREE.SphereGeometry(0.385, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
      hairMat
    );
    top.position.set(0, 0.09, -0.03);
    const sideL = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.26, 6, 10), hairMat);
    sideL.position.set(-0.33, -0.06, -0.07);
    const sideR = sideL.clone();
    sideR.position.x = 0.33;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.4, 0.2), hairMat);
    back.position.set(0, -0.05, -0.28);
    headGroup.add(top, sideL, sideR, back);
  } else if (hairStyle === 'curly') {
    const offsets = [
      [0, 0.34, -0.05, 0.2],
      [-0.22, 0.29, -0.02, 0.16],
      [0.22, 0.29, -0.02, 0.16],
      [-0.26, 0.14, -0.18, 0.18],
      [0.26, 0.14, -0.18, 0.18],
      [0, 0.24, -0.26, 0.19],
      [-0.14, 0.35, -0.18, 0.15],
      [0.14, 0.35, -0.18, 0.15],
    ];
    offsets.forEach(([ox, oy, oz, r]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10), hairMat);
      puff.position.set(ox, oy, oz);
      headGroup.add(puff);
    });
  } else {
    const top = new THREE.Mesh(
      new THREE.SphereGeometry(0.382, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
      hairMat
    );
    top.position.set(0, 0.1, -0.03);
    const quiff = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.22), hairMat);
    quiff.position.set(0.02, 0.34, 0.12);
    quiff.rotation.x = -0.26;
    headGroup.add(top, quiff);
  }

  // FIXED Glasses: thin crisp silver rims nicely aligned around eyes (never dark goggle blobs!)
  if (isVip) {
    const shadeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.9, roughness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.94, roughness: 0.16 });
    const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.095, 0.035), shadeMat);
    lensL.position.set(-0.115, 0.035, 0.352);
    const lensR = lensL.clone();
    lensR.position.x = 0.115;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.025), goldMat);
    bridge.position.set(0, 0.055, 0.358);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.17, 0.14, 6), goldMat);
    crown.position.set(0, 0.46, 0);
    headGroup.add(lensL, lensR, bridge, crown);
  } else if (opts.hasGlasses) {
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.2 });
    const ringL = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.009, 8, 18), rimMat);
    ringL.position.set(-0.118, 0.022, 0.358);
    const ringR = ringL.clone();
    ringR.position.x = 0.118;
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.014, 0.016), rimMat);
    bridge.position.set(0, 0.028, 0.362);
    headGroup.add(ringL, ringR, bridge);
  }

  if (opts.hasHeadphones) {
    const hpMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.55, roughness: 0.3 });
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.378, 0.028, 8, 22, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
    );
    band.position.set(0, 0.08, 0);
    const cupL = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.075, 12), hpMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.388, 0.02, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.388;
    headGroup.add(band, cupL, cupR);
  }

  const s = opts.scale ?? 1;
  root.scale.setScalar(s);

  return {
    root,
    torsoGroup,
    headGroup,
    head,
    faceMat,
    moodTextures,
    legL,
    legR,
    armL,
    armR,
    carryBox,
    broom,
    flyer,
    isVip,
    currentMood: initialMood,
    blinkTimer: 1.5 + Math.random() * 3.5,
    bobPhase: Math.random() * Math.PI * 2,
  };
}

export function setCharacterMood(rig: CharacterRig, mood: FaceMood): void {
  if (rig.currentMood === mood) return;
  rig.currentMood = mood;
  rig.faceMat.map = rig.moodTextures[mood];
  rig.faceMat.needsUpdate = true;
}

export function disposeCharacterRig(rig: CharacterRig): void {
  (Object.keys(rig.moodTextures) as FaceMood[]).forEach((k) => {
    rig.moodTextures[k].dispose();
  });
  rig.faceMat.dispose();
}

export { makeContactShadowTexture };
