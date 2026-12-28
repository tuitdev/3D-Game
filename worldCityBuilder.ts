import * as THREE from 'three';
import {
  CITY_BUILDINGS,
  CITY_ROAD_RECTS,
  EW_AVENUES_Z,
  NS_AVENUES_FULL_X,
} from '../data/citySimulation';
import { createWorldMaterialLibrary, WorldMaterialLibrary } from '../data/worldMaterials';
import {
  BuildingDef,
  BuildingId,
  BuildingOverridePatch,
  CityPlaceId,
  CityVehicleSpec,
  CustomBuildingRecord,
  CustomRoadRecord,
  LightingPreset,
  PlacedWorldObject,
} from '../types/vending';
import { makeSignTexture } from './textures';
import { WorldCollisionIndex } from './worldCollision';
import {
  buildPlacedObjectGroup,
  buildStandaloneBuildingGroup,
  buildVehicleVisualMesh,
  tagEditorTarget,
} from './worldObjectFactory';

export interface CityVehicle {
  id: string;
  custom?: boolean;
  colorHex?: number;
  cabColorHex?: number;
  conditionPct?: number;
  ownerName?: string;
  locked?: boolean;
  rotY?: number;
  group: THREE.Group;
  axis: 'x' | 'z';
  laneCoord: number;
  dir: 1 | -1;
  speed: number;
  baseSpeed: number;
  currentSpeed: number;
  width: number;
  length: number;
  kind: 'taxi' | 'bus' | 'van' | 'car' | 'police';
  braking: boolean;
  brakeLightMat: THREE.MeshBasicMaterial;
  minBound: number;
  maxBound: number;
  yaw?: number;
  vx?: number;
  vz?: number;
  latOffset?: number;
  targetLatOffset?: number;
  stuckTimer?: number;
  reverseTimer?: number;
  isParked?: boolean;
  mass?: number;
}

export interface BuildingDoorControl {
  id: BuildingId;
  doorLeaf: THREE.Object3D;
  doorHitbox: THREE.Object3D;
  shutter: THREE.Mesh | null;
  targetAngle: number;
  currentAngle: number;
  isOpenSchedule: boolean;
  isDoorOpen: boolean;
}

export interface MasterCityWorldHandle {
  cars: CityVehicle[];
  fountainPos: THREE.Vector3;
  marketPos: THREE.Vector3;
  arcadePos: THREE.Vector3;
  cafePos: THREE.Vector3;
  doorInteractRoots: THREE.Object3D[];
  doorControls: Map<BuildingId, BuildingDoorControl>;
  setOwnedKiosks: (ids: CityPlaceId[]) => void;
  setStreetLampGlow: (mode: LightingPreset, nightFactor?: number) => void;
  setBuildingOpenState: (id: BuildingId, isOpen: boolean) => void;
  setBuildingDoorOpen: (id: BuildingId, open: boolean) => void;
  syncCustomBuilding: (rec: CustomBuildingRecord) => void;
  removeCustomBuilding: (id: BuildingId) => void;
  syncCustomRoad: (road: CustomRoadRecord) => void;
  removeCustomRoad: (id: string) => void;
  syncEditedBuilding: (def: BuildingDef, patch?: BuildingOverridePatch) => THREE.Group | null;
  removeEditableBuilding: (id: BuildingId) => void;
  restoreBaseBuilding: (def: BuildingDef) => void;
  syncPlacedObject: (obj: PlacedWorldObject) => THREE.Group;
  removePlacedObject: (id: string) => void;
  clearPlacedObjects: () => void;
  syncVehicleFromSpec: (spec: CityVehicleSpec) => CityVehicle | null;
  removeVehicleById: (id: string) => boolean;
  getVehicleSpecs: () => CityVehicleSpec[];
  getEditorObject3D: (kind: 'building' | 'object' | 'vehicle', id: string) => THREE.Object3D | null;
  getEditorPickableObjects: () => THREE.Object3D[];
  updateCityVisuals: (
    nowSec: number,
    dt: number,
    alienActive: boolean,
    minuteOfDay: number,
    vehicleOverrides?: Array<{
      speedFactor: number;
      braking: boolean;
      latOffset?: number;
      targetLatOffset?: number;
      yaw?: number;
      directControlled?: boolean;
    }>
  ) => void;
  dispose: () => void;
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

interface InstanceEntry {
  matrix: THREE.Matrix4;
  color: number;
  buildingId?: BuildingId;
}

function createBatchedInstancedMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  items: InstanceEntry[],
  receiveShadow = true
): THREE.InstancedMesh | null {
  if (items.length === 0) return null;
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const col = new THREE.Color();
  const buildingIds: Array<BuildingId | undefined> = [];
  for (let i = 0; i < items.length; i++) {
    mesh.setMatrixAt(i, items[i].matrix);
    col.setHex(items[i].color);
    mesh.setColorAt(i, col);
    buildingIds.push(items[i].buildingId);
  }
  mesh.userData.instanceBuildingIds = buildingIds;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.receiveShadow = receiveShadow;
  mesh.castShadow = false;
  mesh.computeBoundingSphere();
  return mesh;
}

export function buildMasterCityWorld(
  scene: THREE.Scene,
  anisotropy: number,
  collision: WorldCollisionIndex
): MasterCityWorldHandle {
  const mats: WorldMaterialLibrary = createWorldMaterialLibrary(anisotropy);
  const worldGroup = new THREE.Group();
  worldGroup.name = 'MasterCityWorld';
  scene.add(worldGroup);

  // ============================================================================
  // 1. EXPANSIVE TERRAIN & DISTRICT GROUND ZONES (420m x 330m)
  // ============================================================================
  const baseTerrain = new THREE.Mesh(new THREE.BoxGeometry(430, 0.4, 340), mats.sidewalk);
  baseTerrain.position.set(0, -0.32, 115);
  baseTerrain.receiveShadow = true;
  worldGroup.add(baseTerrain);

  // Green Parklands & Residential Gardens
  const grassZones: [number, number, number, number][] = [
    [0, 35.5, 92, 12.2],         // Core residential lane lawns
    [-151, 115, 36, 250],        // West gardens
    [151, 212, 36, 62],          // East gardens
    [107, 130, 36, 136],         // East recreation lawns
    [-65, 224, 34, 42],          // Vatican Gardens lawn
    [-107, 224, 36, 38],         // Southwest parkland
  ];
  grassZones.forEach(([x, z, w, d]) => {
    const lawn = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), mats.grass);
    lawn.position.set(x, -0.11, z);
    lawn.receiveShadow = true;
    worldGroup.add(lawn);
  });

  // Historic Old Town Cobblestone Ground Zone
  const historicCobble = new THREE.Mesh(new THREE.BoxGeometry(40, 0.09, 178), mats.cobblestone);
  historicCobble.position.set(-107, -0.1, 110);
  historicCobble.receiveShadow = true;
  worldGroup.add(historicCobble);

  // Vatican City Monumental Travertine Sacred Precinct & Elliptical Piazza
  const vaticanFloor = new THREE.Mesh(new THREE.BoxGeometry(88, 0.14, 74), mats.travertine);
  vaticanFloor.position.set(0, -0.07, 206.5);
  vaticanFloor.receiveShadow = true;
  worldGroup.add(vaticanFloor);

  // St. Peter's Square radial stone inlay rings
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xe2d5be, roughness: 0.72 });
  const outerPiazzaRing = new THREE.Mesh(new THREE.RingGeometry(18.5, 20.5, 48), ringMat);
  outerPiazzaRing.rotation.x = -Math.PI / 2;
  outerPiazzaRing.position.set(0, 0.015, 195);
  const innerPiazzaRing = new THREE.Mesh(new THREE.RingGeometry(7.2, 8.6, 36), ringMat);
  innerPiazzaRing.rotation.x = -Math.PI / 2;
  innerPiazzaRing.position.set(0, 0.015, 195);
  worldGroup.add(outerPiazzaRing, innerPiazzaRing);

  // Core residential concrete walkway (kept cleanly aligned for Core 6 homes)
  const homeWalk = new THREE.Mesh(new THREE.BoxGeometry(82, 0.08, 2.8), mats.concrete);
  homeWalk.position.set(4, -0.07, 30.2);
  worldGroup.add(homeWalk);

  // ============================================================================
  // 2. CONNECTED ROADWAYS, CURBS, LANE MARKINGS, CROSSWALKS & STREETLAMPS
  // ============================================================================
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
  const crossMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 });

  const dashMatrices: InstanceEntry[] = [];
  const crossMatrices: InstanceEntry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const qRotY90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
  const pVec = new THREE.Vector3();
  const sVec = new THREE.Vector3();

  CITY_ROAD_RECTS.forEach((road) => {
    if (road.kind !== 'avenue' && road.kind !== 'street') return;
    const w = road.xMax - road.xMin;
    const d = road.zMax - road.zMin;
    const cx = (road.xMin + road.xMax) / 2;
    const cz = (road.zMin + road.zMax) / 2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), mats.asphalt);
    mesh.position.set(cx, -0.085, cz);
    mesh.receiveShadow = true;
    worldGroup.add(mesh);

    const horizontal = w > d;
    if (horizontal) {
      for (let rx = road.xMin + 4; rx <= road.xMax - 4; rx += 5.2) {
        m.compose(
          pVec.set(rx, -0.032, cz),
          q.identity(),
          sVec.set(2.2, 1, 0.16)
        );
        dashMatrices.push({ matrix: m.clone(), color: 0xfde68a });
      }
    } else {
      for (let rz = road.zMin + 4; rz <= road.zMax - 4; rz += 5.2) {
        m.compose(
          pVec.set(cx, -0.032, rz),
          qRotY90,
          sVec.set(2.2, 1, 0.16)
        );
        dashMatrices.push({ matrix: m.clone(), color: 0xfde68a });
      }
    }
  });

  // Main avenue classic white curbs (Core District)
  [12.6, 19.0].forEach((cz) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(356, 0.14, 0.28), curbMat);
    curb.position.set(0, -0.02, cz);
    worldGroup.add(curb);
  });

  // Intersection Crosswalks across Core & Major District Avenues
  [-85, -45, -19.2, 0.2, 19.6, 45, 85, 129].forEach((cx) => {
    EW_AVENUES_Z.forEach((az) => {
      if (az > 200 && Math.abs(cx) < 48) return;
      for (let dx = -1.0; dx <= 1.0; dx += 0.68) {
        m.compose(
          pVec.set(cx + dx, -0.03, az),
          q.identity(),
          sVec.set(0.36, 1, 5.2)
        );
        crossMatrices.push({ matrix: m.clone(), color: 0xe2e8f0 });
      }
    });
  });

  const dashGeo = new THREE.PlaneGeometry(1, 1);
  dashGeo.rotateX(-Math.PI / 2);
  const dashInst = createBatchedInstancedMesh(dashGeo, stripeMat, dashMatrices, false);
  if (dashInst) worldGroup.add(dashInst);
  const crossInst = createBatchedInstancedMesh(dashGeo, crossMat, crossMatrices, false);
  if (crossInst) worldGroup.add(crossInst);

  // Instanced Street Lamps along all Avenues
  const poleMatrices: InstanceEntry[] = [];
  const bulbMatrices: InstanceEntry[] = [];
  const lampXs = [-165, -135, -110, -89, -65, -36, -18, 0, 18, 36, 65, 89, 110, 135, 165];
  let lampIdx = 0;
  EW_AVENUES_Z.forEach((az) => {
    lampXs.forEach((lx) => {
      if (az > 200 && Math.abs(lx) < 46) return;
      const lz = az - 3.6;
      m.compose(pVec.set(lx, 2.2, lz), q.identity(), sVec.set(1, 1, 1));
      poleMatrices.push({ matrix: m.clone(), color: 0x334155 });
      m.compose(pVec.set(lx, 4.35, lz + 0.3), q.identity(), sVec.set(1, 1, 1));
      bulbMatrices.push({ matrix: m.clone(), color: 0xfef08a });
      collision.addCirclePropCollider(`lamp_${lampIdx++}`, lx, lz, 0.24, 'lamp', 4.4);
    });
  });
  const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.4, 7);
  const bulbGeo = new THREE.SphereGeometry(0.24, 8, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const poleInst = createBatchedInstancedMesh(poleGeo, poleMat, poleMatrices, false);
  const bulbInst = createBatchedInstancedMesh(bulbGeo, bulbMat, bulbMatrices, false);
  if (poleInst) worldGroup.add(poleInst);
  if (bulbInst) worldGroup.add(bulbInst);

  // Intersection Traffic Lights at core & district hubs
  const tlGreenMats: THREE.MeshBasicMaterial[] = [];
  const tlRedMats: THREE.MeshBasicMaterial[] = [];
  const trafficJunctions: [number, number][] = [
    [-45, 15.8],
    [45, 15.8],
    [0.2, 47.0],
    [-45, 87.0],
    [45, 87.0],
    [-85, 167.0],
    [85, 167.0],
  ];
  trafficJunctions.forEach(([jx, jz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.8, 7), poleMat);
    post.position.set(jx + 4.0, 2.4, jz - 4.0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.35, 0.45), poleMat);
    box.position.set(jx + 4.0, 4.75, jz - 4.0);
    const rMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const gMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    tlRedMats.push(rMat);
    tlGreenMats.push(gMat);
    const redOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), rMat);
    redOrb.position.set(jx + 4.0, 5.1, jz - 3.74);
    const greenOrb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), gMat);
    greenOrb.position.set(jx + 4.0, 4.45, jz - 3.74);
    worldGroup.add(post, box, redOrb, greenOrb);
  });

  // ============================================================================
  // 3. FOUNTAIN, ALIEN UFO PORTAL & PLAZA KIOSKS (Preserved Core Hooks!)
  // ============================================================================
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
  worldGroup.add(fGroup);
  collision.addCirclePropCollider('core_fountain', fountainPos.x, fountainPos.z, 2.2, 'fountain', 2.4);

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
  worldGroup.add(alienPortal);

  // ============================================================================
  // 4. INSTANCED 275-BUILDING ARCHITECTURAL PIPELINE + HERO LANDMARKS
  // ============================================================================
  const stoneBodies: InstanceEntry[] = [];
  const brickBodies: InstanceEntry[] = [];
  const marbleBodies: InstanceEntry[] = [];
  const modernBodies: InstanceEntry[] = [];
  const stuccoBodies: InstanceEntry[] = [];

  const plinthMatrices: InstanceEntry[] = [];
  const corniceMatrices: InstanceEntry[] = [];
  const terracottaRoofs: InstanceEntry[] = [];
  const slateRoofs: InstanceEntry[] = [];
  const balconyMatrices: InstanceEntry[] = [];
  const chimneyMatrices: InstanceEntry[] = [];
  const fenceMatrices: InstanceEntry[] = [];
  const colMatrices: InstanceEntry[] = [];
  const winFrameMatrices: InstanceEntry[] = [];
  const winGlassMatrices: InstanceEntry[] = [];
  const winLitBuildings: { index: number; isHome: boolean; id: BuildingId }[] = [];

  const doorControls = new Map<BuildingId, BuildingDoorControl>();
  const doorInteractRoots: THREE.Object3D[] = [];
  const policeLightMats: THREE.MeshBasicMaterial[] = [];

  const doorLeafGeo = new THREE.BoxGeometry(1.4, 2.6, 0.14);
  const doorFrameGeo = new THREE.BoxGeometry(1.9, 2.85, 0.26);
  const doorHitGeo = new THREE.BoxGeometry(2.4, 3.0, 1.4);
  const shutterGeo = new THREE.BoxGeometry(2.0, 2.65, 0.1);
  const hitMatInvisible = new THREE.MeshBasicMaterial({ visible: false });
  const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.4 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.65, metalness: 0.45 });

  const baseBuildingExtras = new Map<BuildingId, THREE.Object3D[]>();
  const recordBaseExtra = (id: BuildingId, obj: THREE.Object3D) => {
    tagEditorTarget(obj, 'building', id);
    let arr = baseBuildingExtras.get(id);
    if (!arr) {
      arr = [];
      baseBuildingExtras.set(id, arr);
    }
    arr.push(obj);
  };

  let activePushBuildingId: BuildingId | undefined;

  // Helper to push an axis-aligned box into an instance list
  const pushBox = (
    list: InstanceEntry[],
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    rotY = 0
  ) => {
    if (rotY !== 0) q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    else q.identity();
    m.compose(pVec.set(x, y, z), q, sVec.set(w, h, d));
    list.push({ matrix: m.clone(), color, buildingId: activePushBuildingId });
  };

  CITY_BUILDINGS.forEach((def: BuildingDef) => {
    collision.registerBuilding(def);
    if (def.id === 'shop') return; // Handled by rich buildStorefront()
    activePushBuildingId = def.id;

    const [bx, bz] = def.bodyPos;
    const [w, h, d] = def.size;

    if (def.id === 'busstop') {
      // Transit Hub shelter
      const g = new THREE.Group();
      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.2, 2.2), mats.metal);
      roof.position.y = 3.0;
      const back = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, 0.14), mats.glass);
      back.position.set(0, 1.45, -0.95);
      const poleL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.0, 0.14), poleMat);
      poleL.position.set(-2.5, 1.5, -0.95);
      const poleR = poleL.clone();
      poleR.position.x = 2.5;
      const board = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, 0.72),
        new THREE.MeshBasicMaterial({ map: makeSignTexture('TRANSIT HUB', '#052e16', '#4ade80', anisotropy) })
      );
      board.position.set(0, 3.45, 0);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4, 0.6), mats.wood);
      bench.position.set(0, 0.45, -0.4);
      g.add(roof, back, poleL, poleR, board, bench);
      g.position.set(bx, 0, bz);
      recordBaseExtra(def.id, g);
      worldGroup.add(g);
      return;
    }

    // 1. Stone foundation plinth
    pushBox(plinthMatrices, bx, 0.24, bz, w + 0.35, 0.48, d + 0.35, 0x94a3b8);

    // 2. Main structural hull routed to PBR architectural material
    const hullTarget =
      def.style === 'vatican_monumental' || def.style === 'luxury_residential'
        ? marbleBodies
        : def.style === 'historic_european' || def.style === 'industrial'
        ? brickBodies
        : def.style === 'renaissance' || def.style === 'baroque'
        ? stoneBodies
        : def.style === 'mediterranean'
        ? stuccoBodies
        : modernBodies;

    pushBox(hullTarget, bx, 0.42 + (h - 0.42) / 2, bz, w, h - 0.42, d, def.bodyColor);

    // 3. Multi-floor decorative string courses + top cornice
    pushBox(corniceMatrices, bx, h + 0.16, bz, w + 0.45, 0.34, d + 0.45, def.accentColor);
    for (let fl = 1; fl < def.floors; fl++) {
      const fy = (h / def.floors) * fl;
      pushBox(corniceMatrices, bx, fy, bz, w + 0.18, 0.14, d + 0.18, 0xcbd5e1);
    }

    // 4. Roof geometry (pitched terracotta/slate, terrace parapet, or sawtooth)
    if (def.roofStyle === 'pitched' || def.roofStyle === 'mansard') {
      const targetRoof = def.roofStyle === 'mansard' ? slateRoofs : terracottaRoofs;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4);
      m.compose(
        pVec.set(bx, h + 1.05, bz),
        q,
        sVec.set(w * 0.75, 2.0, d * 0.75)
      );
      targetRoof.push({
        matrix: m.clone(),
        color: def.roofStyle === 'mansard' ? 0x334155 : def.accentColor,
        buildingId: def.id,
      });
    } else if (def.roofStyle === 'sawtooth') {
      for (let rx = -w * 0.3; rx <= w * 0.32; rx += w * 0.3) {
        pushBox(slateRoofs, bx + rx, h + 0.65, bz, w * 0.25, 1.1, d * 0.9, 0x475569);
      }
    }

    // 5. Recessed Front & Back Architectural Windows across all floors
    const frontSignZ = Math.cos(def.facingYaw) >= 0 ? 1 : -1;
    const isEastWest = Math.abs(Math.sin(def.facingYaw)) > 0.7;
    const winCols = Math.max(2, Math.min(5, Math.floor(w / 2.6)));
    const winSpacing = w / (winCols + 0.6);

    for (let fl = 0; fl < Math.min(def.floors, 5); fl++) {
      const wy = 2.0 + fl * ((h - 1.2) / Math.max(1, Math.min(def.floors, 5)));
      for (let ci = 0; ci < winCols; ci++) {
        // Leave center clear on ground floor for doorway
        const wxOff = (ci - (winCols - 1) / 2) * winSpacing;
        if (fl === 0 && !isEastWest && Math.abs(wxOff) < 1.35) continue;

        if (!isEastWest) {
          const wz = bz + frontSignZ * (d / 2 + 0.04);
          pushBox(winFrameMatrices, bx + wxOff, wy, wz, 1.18, 1.42, 0.12, 0x1e293b);
          const idx = winGlassMatrices.length;
          pushBox(winGlassMatrices, bx + wxOff, wy, wz + frontSignZ * 0.03, 0.94, 1.18, 0.08, 0xbae6fd);
          winLitBuildings.push({ index: idx, isHome: def.kind === 'home', id: def.id });

          // Optional wrought/stone balconies on upper floors
          if (def.hasBalconies && fl > 0 && ci % 2 === 0) {
            pushBox(balconyMatrices, bx + wxOff, wy - 0.75, wz + frontSignZ * 0.42, 1.5, 0.28, 0.8, 0x334155);
          }
        }
      }
    }

    // 6. Optional Columns, Chimneys & Fences (with physical colliders)
    if (def.hasColumns && !isEastWest && def.id !== 'vat_basilica') {
      [-w * 0.32, w * 0.32].forEach((cx, ci) => {
        const cz = bz + frontSignZ * (d / 2 + 0.55);
        pushBox(colMatrices, bx + cx, h * 0.42, cz, 0.45, h * 0.84, 0.45, 0xede3cf);
        collision.addCirclePropCollider(`col_${def.id}_${ci}`, bx + cx, cz, 0.28, 'pillar', h * 0.85);
      });
    }
    if (def.hasChimney) {
      pushBox(chimneyMatrices, bx + w * 0.28, h + 1.3, bz - d * 0.22, 0.6, 1.8, 0.6, 0x7c2d12);
    }
    if (def.hasFence) {
      pushBox(fenceMatrices, bx - w / 2 - 0.3, 0.45, bz, 0.12, 0.9, d + 0.6, 0x475569);
      pushBox(fenceMatrices, bx + w / 2 + 0.3, 0.45, bz, 0.12, 0.9, d + 0.6, 0x475569);
      collision.addBoxPropCollider(`fence_${def.id}_l`, bx - w / 2 - 0.3, bz, 0.22, d + 0.6, 'fence', 1.1);
      collision.addBoxPropCollider(`fence_${def.id}_r`, bx + w / 2 + 0.3, bz, 0.22, d + 0.6, 'fence', 1.1);
    }

    // 7. HERO ARCHITECTURAL LANDMARKS (Handcrafted!)
    if (def.id === 'vat_basilica') {
      const basilica = new THREE.Group();
      // Grand travertine entrance staircase
      for (let step = 0; step < 5; step++) {
        const sMesh = new THREE.Mesh(
          new THREE.BoxGeometry(28 + step * 1.4, 0.32, 1.3),
          mats.travertine
        );
        sMesh.position.set(0, 0.16 + (4 - step) * 0.28, -11.5 - step * 1.1);
        basilica.add(sMesh);
      }
      // 8 Corinthian Facade Columns
      for (let ci = -3.5; ci <= 3.5; ci += 1) {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 17, 14), mats.marble);
        col.position.set(ci * 3.8, 9.2, -11.5);
        basilica.add(col);
      }
      // Triangular Classical Pediment + Attic Statues
      const ped = new THREE.Mesh(new THREE.ConeGeometry(11.5, 4.2, 4), mats.travertine);
      ped.rotation.y = Math.PI / 4;
      ped.scale.set(1.5, 1.0, 0.32);
      ped.position.set(0, 21.2, -11.2);
      basilica.add(ped);
      // Giant Michelangelo Ribbed Cupola Dome + Drum + Lantern + Cross
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.2, 7.5, 24), mats.travertine);
      drum.position.set(0, 31.5, 1.0);
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(8.6, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.35 })
      );
      dome.position.set(0, 35.0, 1.0);
      const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, 5.2, 12), mats.marble);
      lantern.position.set(0, 44.5, 1.0);
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.18 });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 12), goldMat);
      orb.position.set(0, 47.6, 1.0);
      basilica.add(drum, dome, lantern, orb);
      basilica.position.set(bx, 0, bz);
      recordBaseExtra(def.id, basilica);
      worldGroup.add(basilica);
    } else if (def.id === 'vat_obelisk') {
      const ob = new THREE.Group();
      const ped = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.2, 3.4), mats.travertine);
      ped.position.y = 1.6;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 1.05, 13.0, 4), mats.decorativeStone);
      shaft.rotation.y = Math.PI / 4;
      shaft.position.y = 9.7;
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.92, roughness: 0.16 })
      );
      tip.position.y = 16.6;
      ob.add(ped, shaft, tip);
      ob.position.set(bx, 0, bz);
      recordBaseExtra(def.id, ob);
      worldGroup.add(ob);
    } else if (def.roofStyle === 'dome' && def.id !== 'vat_basilica') {
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(w, d) * 0.34, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        new THREE.MeshStandardMaterial({ color: def.accentColor, roughness: 0.38, metalness: 0.35 })
      );
      dome.position.set(bx, h + 0.1, bz);
      recordBaseExtra(def.id, dome);
      worldGroup.add(dome);
    } else if (def.id === 'hospital') {
      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.5, 0.14), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      const crossH = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.14), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      crossV.position.set(bx, h - 2.2, bz + frontSignZ * (d / 2 + 0.12));
      crossH.position.set(bx, h - 2.2, bz + frontSignZ * (d / 2 + 0.12));
      recordBaseExtra(def.id, crossV);
      recordBaseExtra(def.id, crossH);
      worldGroup.add(crossV, crossH);
    } else if (def.id === 'police') {
      const blueBar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, 0.35), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
      const redBar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.24, 0.35), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
      blueBar.position.set(bx - 0.45, h + 0.42, bz);
      redBar.position.set(bx + 0.45, h + 0.42, bz);
      policeLightMats.push(blueBar.material as THREE.MeshBasicMaterial, redBar.material as THREE.MeshBasicMaterial);
      recordBaseExtra(def.id, blueBar);
      recordBaseExtra(def.id, redBar);
      worldGroup.add(blueBar, redBar);
    } else if (def.id === 'site' || def.id === 'indu_001' || def.id === 'indu_004') {
      const craneMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.5 });
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.55, 14.0, 0.55), craneMat);
      mast.position.set(bx + w * 0.34, 7.0, bz);
      const jib = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.42, 0.42), craneMat);
      jib.position.set(bx, 13.7, bz);
      recordBaseExtra(def.id, mast);
      recordBaseExtra(def.id, jib);
      worldGroup.add(mast, jib);
    }

    // 8. Building Signage & Interactive Door Assembly (for ALL Enterable Buildings!)
    const signZ = isEastWest ? bz : bz + frontSignZ * (d / 2 + 0.14);
    const signX = isEastWest ? bx + (Math.sin(def.facingYaw) > 0 ? 1 : -1) * (w / 2 + 0.14) : bx;

    if (def.isLandmark || def.districtId === 'commercial' || def.districtId === 'government' || def.districtId === 'vatican' || def.id.startsWith('home_')) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(w - 0.8, 5.4), 0.92),
        new THREE.MeshBasicMaterial({
          map: makeSignTexture(def.signText, '#090d16', def.signFg, anisotropy),
        })
      );
      sign.rotation.y = def.facingYaw;
      sign.position.set(signX, Math.min(h - 0.65, 4.25), signZ);
      recordBaseExtra(def.id, sign);
      worldGroup.add(sign);
    }

    // Door Portal Placed Cleanly at Building Exterior Threshold Facing `doorPos`
    if (def.enterable) {
      const dx = def.doorPos[0];
      const dz = def.doorPos[1];
      // Nudge portal flush against building perimeter
      const wallX = isEastWest ? bx + (Math.sin(def.facingYaw) > 0 ? 1 : -1) * (w / 2 + 0.08) : dx;
      const wallZ = isEastWest ? dz : bz + frontSignZ * (d / 2 + 0.08);

      const portalGroup = new THREE.Group();
      portalGroup.position.set(wallX, 0, wallZ);
      portalGroup.rotation.y = def.facingYaw;

      const frame = new THREE.Mesh(doorFrameGeo, doorFrameMat);
      frame.position.set(0, 1.45, 0);
      portalGroup.add(frame);

      const pivot = new THREE.Group();
      pivot.position.set(-0.7, 0, 0.04);
      const leaf = new THREE.Mesh(
        doorLeafGeo,
        new THREE.MeshStandardMaterial({
          color: def.districtId === 'vatican' ? 0x78350f : def.kind === 'home' ? 0x92400e : def.accentColor,
          roughness: 0.45,
          metalness: 0.25,
        })
      );
      leaf.position.set(0.7, 1.32, 0);
      // Gold/brass doorknob
      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 })
      );
      knob.position.set(1.24, 1.25, 0.1);
      pivot.add(leaf, knob);
      portalGroup.add(pivot);

      let shutter: THREE.Mesh | null = null;
      if (def.kind !== 'home' && !def.is24h) {
        shutter = new THREE.Mesh(shutterGeo, shutterMat);
        shutter.position.set(0, 1.35, 0.12);
        shutter.visible = false;
        portalGroup.add(shutter);
      }

      const hitbox = new THREE.Mesh(doorHitGeo, hitMatInvisible);
      hitbox.position.set(0, 1.5, 0.45);
      hitbox.userData.interactive = 'building_door';
      hitbox.userData.buildingId = def.id;
      if (def.kind === 'home') hitbox.userData.homeId = def.id;
      portalGroup.add(hitbox);

      recordBaseExtra(def.id, portalGroup);
      worldGroup.add(portalGroup);
      doorInteractRoots.push(hitbox);
      doorControls.set(def.id, {
        id: def.id,
        doorLeaf: pivot,
        doorHitbox: hitbox,
        shutter,
        targetAngle: 0,
        currentAngle: 0,
        isOpenSchedule: true,
        isDoorOpen: false,
      });
    }
  });
  activePushBuildingId = undefined;

  // Add St. Peter's Square Twin Classical Fountains
  [-12.5, 12.5].forEach((fx, fi) => {
    const vf = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.0, 0.65, 18), mats.travertine);
    b1.position.y = 0.32;
    const w1 = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 2.5, 0.56, 18),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.12, metalness: 0.45 })
    );
    w1.position.y = 0.38;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.52, 2.2, 12), mats.marble);
    stem.position.y = 1.4;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 0.5, 0.4, 14), mats.marble);
    cap.position.y = 2.5;
    vf.add(b1, w1, stem, cap);
    vf.position.set(fx, 0, 195);
    vf.traverse((c) => {
      c.userData.interactive = 'fountain';
    });
    worldGroup.add(vf);
    collision.addCirclePropCollider(`vat_fountain_${fi}`, fx, 195, 2.9, 'fountain', 2.8);
  });

  // Flush Batched Architectural Instanced Meshes into Scene (~14 draw calls for 275 buildings!)
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const pyramidRoofGeo = new THREE.ConeGeometry(1, 1, 4);

  const batches: [THREE.BufferGeometry, THREE.Material, InstanceEntry[]][] = [
    [unitBox, mats.decorativeStone, plinthMatrices],
    [unitBox, mats.limestone, stoneBodies],
    [unitBox, mats.brick, brickBodies],
    [unitBox, mats.marble, marbleBodies],
    [unitBox, mats.concrete, modernBodies],
    [unitBox, mats.stucco, stuccoBodies],
    [unitBox, mats.decorativeStone, corniceMatrices],
    [pyramidRoofGeo, mats.terracottaRoof, terracottaRoofs],
    [pyramidRoofGeo, mats.slateRoof, slateRoofs],
    [unitBox, mats.metal, balconyMatrices],
    [unitBox, mats.brick, chimneyMatrices],
    [unitBox, mats.metal, fenceMatrices],
    [unitBox, mats.marble, colMatrices],
    [unitBox, mats.metal, winFrameMatrices],
  ];
  const baseBuildingInstances = new Map<
    BuildingId,
    Array<{ mesh: THREE.InstancedMesh; index: number; origMatrix: THREE.Matrix4 }>
  >();
  const buildingPickableInstMeshes: THREE.InstancedMesh[] = [];
  const registerInstancedBuildingRef = (im: THREE.InstancedMesh | null, list: InstanceEntry[]) => {
    if (!im) return;
    buildingPickableInstMeshes.push(im);
    for (let i = 0; i < list.length; i++) {
      const bid = list[i].buildingId;
      if (!bid) continue;
      let arr = baseBuildingInstances.get(bid);
      if (!arr) {
        arr = [];
        baseBuildingInstances.set(bid, arr);
      }
      arr.push({ mesh: im, index: i, origMatrix: list[i].matrix.clone() });
    }
  };

  batches.forEach(([geo, mat, list]) => {
    const im = createBatchedInstancedMesh(geo, mat, list, true);
    if (im) {
      worldGroup.add(im);
      registerInstancedBuildingRef(im, list);
    }
  });

  const winGlassInst = createBatchedInstancedMesh(unitBox, mats.glass, winGlassMatrices, false);
  if (winGlassInst) {
    worldGroup.add(winGlassInst);
    registerInstancedBuildingRef(winGlassInst, winGlassMatrices);
  }

  // ============================================================================
  // 5. INSTANCED CITY TREES & STREET FURNITURE (220+ Trees across Districts!)
  // ============================================================================
  const trunkMatrices: InstanceEntry[] = [];
  const crownMatrices: InstanceEntry[] = [];
  const benchMatrices: InstanceEntry[] = [];

  const treeCoords: [number, number][] = [
    [-9.5, 10.6], [9.8, 10.8], [19.8, 10.4], [19.8, 2.0],
    [-31.5, 29.8], [-19.8, 29.8], [-8.0, 29.8], [4.0, 29.8], [16.0, 29.8], [28.0, 29.8],
  ];
  // Boulevard & Parkland trees spaced along sidewalks & lawns
  for (let tx = -164; tx <= 164; tx += 22) {
    [10.8, 20.2, 42.4, 51.6, 82.4, 91.6, 122.4, 131.6, 162.4, 171.6].forEach((tz) => {
      if (Math.abs(tx) < 48 && tz < 52) return;
      if (Math.abs(Math.abs(tx) - 85) < 5 || Math.abs(Math.abs(tx) - 129) < 5 || Math.abs(tx) < 5) return;
      if (tz > 168 && Math.abs(tx) < 44) return;
      treeCoords.push([tx, tz]);
    });
  }
  // Vatican Gardens cypress & umbrella pines
  for (let gz = 216; gz <= 238; gz += 7) {
    treeCoords.push([-52, gz], [-76, gz]);
  }

  treeCoords.forEach(([tx, tz], idx) => {
    m.compose(pVec.set(tx, 0.9, tz), q.identity(), sVec.set(1, 1, 1));
    trunkMatrices.push({ matrix: m.clone(), color: 0x5c3a21 });
    m.compose(pVec.set(tx, 2.4, tz), q.identity(), sVec.set(1, idx % 3 === 0 ? 1.35 : 1.0, 1));
    crownMatrices.push({ matrix: m.clone(), color: idx % 2 === 0 ? 0x15803d : 0x166534 });
    collision.addCirclePropCollider(`tree_${idx}`, tx, tz, 0.42, 'tree', 4.0);
  });

  // Public Benches around Core, Plazas & Vatican Square
  [[-16, 11.4], [12, 11.4], [-22, 185], [22, 185], [-22, 204], [22, 204], [-60, 126], [60, 126]].forEach(([bx, bz], bi) => {
    pushBox(benchMatrices, bx, 0.35, bz, 2.2, 0.48, 0.65, 0x7c4a26);
    collision.addBoxPropCollider(`bench_${bi}`, bx, bz, 2.25, 0.72, 'furniture', 0.9);
  });

  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.26, 1.8, 7);
  const crownGeo = new THREE.DodecahedronGeometry(1.1, 0);
  const trunkInst = createBatchedInstancedMesh(trunkGeo, mats.wood, trunkMatrices, false);
  const crownInst = createBatchedInstancedMesh(crownGeo, mats.grass, crownMatrices, false);
  const benchInst = createBatchedInstancedMesh(unitBox, mats.wood, benchMatrices, false);
  if (trunkInst) worldGroup.add(trunkInst);
  if (crownInst) worldGroup.add(crownInst);
  if (benchInst) worldGroup.add(benchInst);

  // ============================================================================
  // 6. EXPANDABLE KIOSKS & MULTI-AVENUE TRAFFIC (16 Vehicles)
  // ============================================================================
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
  Object.values(kioskMeshes).forEach((km) => {
    if (!km) return;
    km.visible = false;
    worldGroup.add(km);
  });

  const vehicleSpecs: {
    kind: 'taxi' | 'bus' | 'van' | 'car' | 'police';
    col: number;
    cabCol: number;
    len: number;
    h: number;
    axis: 'x' | 'z';
    laneCoord: number;
    dir: 1 | -1;
    speed: number;
    pos: number;
  }[] = [
    // East-West Avenues
    { kind: 'taxi', col: 0xfacc15, cabCol: 0xfef08a, len: 3.2, h: 0.72, axis: 'x', laneCoord: 14.4, dir: 1, speed: 6.4, pos: -24 },
    { kind: 'bus', col: 0x0284c7, cabCol: 0xe2e8f0, len: 5.8, h: 1.85, axis: 'x', laneCoord: 17.2, dir: -1, speed: 4.8, pos: 16 },
    { kind: 'van', col: 0xef4444, cabCol: 0xf8fafc, len: 3.9, h: 1.35, axis: 'x', laneCoord: 14.4, dir: 1, speed: 5.6, pos: -90 },
    { kind: 'car', col: 0x10b981, cabCol: 0xe2e8f0, len: 3.0, h: 0.68, axis: 'x', laneCoord: 17.2, dir: -1, speed: 7.0, pos: 80 },
    { kind: 'taxi', col: 0xfacc15, cabCol: 0xfef08a, len: 3.2, h: 0.72, axis: 'x', laneCoord: 45.6, dir: 1, speed: 6.2, pos: -120 },
    { kind: 'car', col: 0x6366f1, cabCol: 0xe2e8f0, len: 3.0, h: 0.68, axis: 'x', laneCoord: 48.4, dir: -1, speed: 6.6, pos: 95 },
    { kind: 'bus', col: 0x059669, cabCol: 0xf8fafc, len: 5.8, h: 1.85, axis: 'x', laneCoord: 85.6, dir: 1, speed: 4.9, pos: -60 },
    { kind: 'police', col: 0x1e3a8a, cabCol: 0xffffff, len: 3.4, h: 0.74, axis: 'x', laneCoord: 88.4, dir: -1, speed: 7.6, pos: 40 },
    { kind: 'van', col: 0xf97316, cabCol: 0xf8fafc, len: 3.9, h: 1.35, axis: 'x', laneCoord: 125.6, dir: 1, speed: 5.5, pos: 10 },
    { kind: 'taxi', col: 0xfacc15, cabCol: 0xfef08a, len: 3.2, h: 0.72, axis: 'x', laneCoord: 165.6, dir: 1, speed: 6.5, pos: -100 },
    // North-South Avenues
    { kind: 'car', col: 0xe11d48, cabCol: 0xf8fafc, len: 3.0, h: 0.68, axis: 'z', laneCoord: -86.4, dir: 1, speed: 6.6, pos: 30 },
    { kind: 'bus', col: 0x0284c7, cabCol: 0xe2e8f0, len: 5.6, h: 1.8, axis: 'z', laneCoord: -83.6, dir: -1, speed: 4.7, pos: 150 },
    { kind: 'taxi', col: 0xfacc15, cabCol: 0xfef08a, len: 3.2, h: 0.72, axis: 'z', laneCoord: -46.4, dir: 1, speed: 6.2, pos: 60 },
    { kind: 'van', col: 0x16a34a, cabCol: 0xf8fafc, len: 3.8, h: 1.3, axis: 'z', laneCoord: 46.4, dir: -1, speed: 5.4, pos: 110 },
    { kind: 'car', col: 0x8b5cf6, cabCol: 0xe2e8f0, len: 3.0, h: 0.68, axis: 'z', laneCoord: 83.6, dir: 1, speed: 6.9, pos: 45 },
    { kind: 'police', col: 0x1e3a8a, cabCol: 0xffffff, len: 3.4, h: 0.74, axis: 'z', laneCoord: 86.4, dir: -1, speed: 7.4, pos: 180 },
  ];

  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 9);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.9 });
  const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });

  const cars: CityVehicle[] = vehicleSpecs.map((spec, idx) => {
    const cg = new THREE.Group();
    const chassis = new THREE.Mesh(
      new THREE.BoxGeometry(spec.len, spec.h, spec.kind === 'bus' ? 1.85 : 1.55),
      new THREE.MeshStandardMaterial({ color: spec.col, metalness: 0.45, roughness: 0.34 })
    );
    chassis.position.y = 0.28 + spec.h / 2;
    cg.add(chassis);

    if (spec.kind === 'bus') {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(spec.len - 0.3, 0.55, 1.9),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72 })
      );
      strip.position.set(0, 1.58, 0);
      cg.add(strip);
    } else {
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(spec.kind === 'van' ? 1.2 : 1.65, spec.kind === 'van' ? 0.9 : 0.6, 1.38),
        new THREE.MeshStandardMaterial({ color: spec.cabCol, metalness: 0.3, roughness: 0.25 })
      );
      cabin.position.set(spec.kind === 'van' ? 1.0 : -0.15, 1.1, 0);
      cg.add(cabin);
    }

    const wxOff = spec.len * 0.32;
    const wzOff = spec.kind === 'bus' ? 0.9 : 0.78;
    [[-wxOff, wzOff], [wxOff, wzOff], [-wxOff, -wzOff], [wxOff, -wzOff]].forEach(([wx, wz]) => {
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
    const brakeLightMat = new THREE.MeshBasicMaterial({ color: 0x5c1111 });
    [-0.5, 0.5].forEach((bz) => {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.28), brakeLightMat);
      bl.position.set(-spec.len / 2 - 0.02, 0.58, bz);
      cg.add(bl);
    });

    const initialYaw = spec.axis === 'x' ? (spec.dir === 1 ? 0 : Math.PI) : spec.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
    if (spec.axis === 'x') {
      cg.position.set(spec.pos, 0, spec.laneCoord);
      cg.rotation.y = initialYaw;
    } else {
      cg.position.set(spec.laneCoord, 0, spec.pos);
      cg.rotation.y = initialYaw;
    }
    const vehId = `city_${spec.kind}_${idx}`;
    tagEditorTarget(cg, 'vehicle', vehId);
    worldGroup.add(cg);

    return {
      id: vehId,
      custom: false,
      colorHex: spec.col,
      cabColorHex: spec.cabCol,
      conditionPct: 96,
      ownerName: spec.kind === 'police' ? 'City Police' : spec.kind === 'bus' ? 'Metro Transit' : 'Civilian Fleet',
      locked: false,
      rotY: initialYaw,
      group: cg,
      axis: spec.axis,
      laneCoord: spec.laneCoord,
      dir: spec.dir,
      speed: spec.speed,
      baseSpeed: spec.speed,
      currentSpeed: spec.speed * 0.5,
      width: spec.kind === 'bus' ? 1.9 : 1.6,
      length: spec.len,
      kind: spec.kind,
      braking: false,
      brakeLightMat,
      minBound: spec.axis === 'x' ? -172 : 2,
      maxBound: spec.axis === 'x' ? 172 : spec.laneCoord > -50 && spec.laneCoord < 50 ? 160 : 242,
      yaw: initialYaw,
      vx: Math.cos(initialYaw) * spec.speed * 0.5,
      vz: -Math.sin(initialYaw) * spec.speed * 0.5,
      latOffset: 0,
      targetLatOffset: 0,
      stuckTimer: 0,
      reverseTimer: 0,
      isParked: false,
      mass: spec.kind === 'bus' ? 5.2 : spec.kind === 'van' ? 2.4 : spec.kind === 'police' ? 1.8 : 1.3,
    };
  });

  const marketPos = new THREE.Vector3(-12.5, 0, 23.8);
  const arcadePos = new THREE.Vector3(0.8, 0, 24.0);
  const cafePos = new THREE.Vector3(13.5, 0, 23.8);

  const tmpWinColor = new THREE.Color();
  const winGlowState: Record<string, boolean> = {};
  let lastWindowNight = false;

  const refreshWindowColors = (isNight: boolean) => {
    if (!winGlassInst || !winGlassInst.instanceColor) return;
    for (let i = 0; i < winLitBuildings.length; i++) {
      const entry = winLitBuildings[i];
      const open = winGlowState[entry.id] ?? true;
      if (isNight) {
        tmpWinColor.setHex(entry.isHome ? 0xfbbf24 : open ? 0xfef08a : 0x1e293b);
      } else {
        tmpWinColor.setHex(open ? 0xbae6fd : 0x475569);
      }
      winGlassInst.setColorAt(entry.index, tmpWinColor);
    }
    winGlassInst.instanceColor.needsUpdate = true;
  };

  const dynamicBuildingGroups = new Map<BuildingId, THREE.Group>();
  const dynamicRoadGroups = new Map<string, THREE.Group>();
  const placedObjectGroups = new Map<string, THREE.Group>();
  const dynamicGroupRoot = new THREE.Group();
  dynamicGroupRoot.name = 'DynamicCustomCityLayer';
  worldGroup.add(dynamicGroupRoot);

  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const setBaseBuildingHidden = (id: BuildingId, hidden: boolean) => {
    const instList = baseBuildingInstances.get(id);
    if (instList) {
      for (let i = 0; i < instList.length; i++) {
        const entry = instList[i];
        entry.mesh.setMatrixAt(entry.index, hidden ? zeroMatrix : entry.origMatrix);
        entry.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    const extras = baseBuildingExtras.get(id);
    if (extras) {
      for (let i = 0; i < extras.length; i++) {
        extras[i].visible = !hidden;
      }
    }
  };

  const sharedDynamicGeos = new Set<THREE.BufferGeometry>([
    doorLeafGeo,
    doorFrameGeo,
    doorHitGeo,
    shutterGeo,
  ]);
  const sharedDynamicMats = new Set<THREE.Material>([
    hitMatInvisible,
    doorFrameMat,
    shutterMat,
    mats.cobblestone,
    mats.asphalt,
    mats.decorativeStone,
    mats.brick,
    mats.limestone,
    mats.marble,
    mats.concrete,
    mats.stucco,
    mats.wood,
    mats.metal,
    mats.glass,
    curbMat,
    stripeMat,
  ]);

  const disposeObjectTree = (root: THREE.Object3D) => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !sharedDynamicGeos.has(mesh.geometry)) {
          mesh.geometry.dispose();
        }
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((mItem) => {
            if (!sharedDynamicMats.has(mItem)) {
              if (mItem instanceof THREE.MeshBasicMaterial && mItem.map) mItem.map.dispose();
              mItem.dispose();
            }
          });
        } else if (mat && !sharedDynamicMats.has(mat)) {
          if (mat instanceof THREE.MeshBasicMaterial && mat.map) mat.map.dispose();
          mat.dispose();
        }
      }
    });
  };

  const removeCustomBuilding = (id: BuildingId) => {
    const existing = dynamicBuildingGroups.get(id);
    if (existing) {
      dynamicGroupRoot.remove(existing);
      disposeObjectTree(existing);
      dynamicBuildingGroups.delete(id);
    }
    const oldCtrl = doorControls.get(id);
    if (oldCtrl) {
      const idx = doorInteractRoots.indexOf(oldCtrl.doorHitbox);
      if (idx >= 0) doorInteractRoots.splice(idx, 1);
      doorControls.delete(id);
    }
    collision.unregisterBuilding(id);
  };

  const syncEditedBuilding = (def: BuildingDef, patch?: BuildingOverridePatch): THREE.Group | null => {
    setBaseBuildingHidden(def.id, true);
    if (def.id === 'shop') {
      collision.unregisterBuilding('shop');
      collision.registerBuilding(def);
      return null;
    }
    removeCustomBuilding(def.id);
    collision.registerBuilding(def);
    const { group, doorHook } = buildStandaloneBuildingGroup(def, patch, mats, anisotropy, {
      doorLeafGeo,
      doorFrameGeo,
      doorHitGeo,
      shutterGeo,
      hitMatInvisible,
      doorFrameMat,
      shutterMat,
    });
    dynamicGroupRoot.add(group);
    dynamicBuildingGroups.set(def.id, group);
    if (doorHook) {
      doorInteractRoots.push(doorHook.doorHitbox);
      doorControls.set(def.id, {
        id: def.id,
        doorLeaf: doorHook.doorLeaf,
        doorHitbox: doorHook.doorHitbox,
        shutter: doorHook.shutter,
        targetAngle: 0,
        currentAngle: 0,
        isOpenSchedule: true,
        isDoorOpen: false,
      });
    }
    return group;
  };

  const removeEditableBuilding = (id: BuildingId) => {
    setBaseBuildingHidden(id, true);
    removeCustomBuilding(id);
  };

  const restoreBaseBuilding = (def: BuildingDef) => {
    const existing = dynamicBuildingGroups.get(def.id);
    if (existing) {
      dynamicGroupRoot.remove(existing);
      disposeObjectTree(existing);
      dynamicBuildingGroups.delete(def.id);
    }
    setBaseBuildingHidden(def.id, false);
    collision.unregisterBuilding(def.id);
    collision.registerBuilding(def);
  };

  const removePlacedObject = (id: string) => {
    const existing = placedObjectGroups.get(id);
    if (existing) {
      dynamicGroupRoot.remove(existing);
      disposeObjectTree(existing);
      placedObjectGroups.delete(id);
    }
    collision.unregisterPlacedObject(id);
  };

  const syncPlacedObject = (obj: PlacedWorldObject): THREE.Group => {
    removePlacedObject(obj.id);
    const grp = buildPlacedObjectGroup(obj, mats, anisotropy);
    dynamicGroupRoot.add(grp);
    placedObjectGroups.set(obj.id, grp);
    collision.registerPlacedObject(obj);
    return grp;
  };

  const clearPlacedObjects = () => {
    for (const id of Array.from(placedObjectGroups.keys())) {
      removePlacedObject(id);
    }
  };

  const syncVehicleFromSpec = (spec: CityVehicleSpec): CityVehicle | null => {
    const existingIdx = cars.findIndex((c) => c.id === spec.id);
    if (spec.deleted) {
      if (existingIdx >= 0) {
        const rem = cars[existingIdx];
        worldGroup.remove(rem.group);
        disposeObjectTree(rem.group);
        cars.splice(existingIdx, 1);
      }
      return null;
    }

    const brakeMat = new THREE.MeshBasicMaterial({ color: 0x5c1111 });
    const meshGroup = buildVehicleVisualMesh(
      spec.kind,
      spec.colorHex,
      spec.cabColorHex,
      brakeMat,
      spec.id
    );
    const axis = spec.axis;
    const dir = spec.dir;
    const rotY =
      spec.rotY ?? (axis === 'x' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? -Math.PI / 2 : Math.PI / 2);
    meshGroup.position.set(spec.x, 0, spec.z);
    meshGroup.rotation.y = rotY;

    const len =
      spec.kind === 'bus' ? 5.8 : spec.kind === 'van' ? 3.9 : spec.kind === 'police' ? 3.4 : spec.kind === 'taxi' ? 3.2 : 3.0;

    if (existingIdx >= 0) {
      const target = cars[existingIdx];
      worldGroup.remove(target.group);
      disposeObjectTree(target.group);
      worldGroup.add(meshGroup);
      target.group = meshGroup;
      target.brakeLightMat = brakeMat;
      target.kind = spec.kind;
      target.colorHex = spec.colorHex;
      target.cabColorHex = spec.cabColorHex;
      target.speed = spec.speed;
      target.baseSpeed = spec.speed;
      target.isParked = spec.isParked;
      target.axis = axis;
      target.dir = dir;
      target.laneCoord = axis === 'x' ? spec.z : spec.x;
      target.rotY = rotY;
      target.yaw = rotY;
      target.conditionPct = spec.conditionPct;
      target.ownerName = spec.ownerName;
      target.locked = spec.locked;
      target.length = len;
      target.width = spec.kind === 'bus' ? 1.9 : 1.6;
      return target;
    }

    worldGroup.add(meshGroup);
    const newCar: CityVehicle = {
      id: spec.id,
      custom: true,
      colorHex: spec.colorHex,
      cabColorHex: spec.cabColorHex,
      conditionPct: spec.conditionPct,
      ownerName: spec.ownerName,
      locked: spec.locked,
      rotY,
      group: meshGroup,
      axis,
      laneCoord: axis === 'x' ? spec.z : spec.x,
      dir,
      speed: spec.speed,
      baseSpeed: spec.speed,
      currentSpeed: spec.isParked ? 0 : spec.speed * 0.5,
      width: spec.kind === 'bus' ? 1.9 : 1.6,
      length: len,
      kind: spec.kind,
      braking: spec.isParked,
      brakeLightMat: brakeMat,
      minBound: axis === 'x' ? -172 : 2,
      maxBound: axis === 'x' ? 172 : 242,
      yaw: rotY,
      vx: 0,
      vz: 0,
      latOffset: 0,
      targetLatOffset: 0,
      stuckTimer: 0,
      reverseTimer: 0,
      isParked: spec.isParked,
      mass: spec.kind === 'bus' ? 5.2 : spec.kind === 'van' ? 2.4 : spec.kind === 'police' ? 1.8 : 1.3,
    };
    cars.push(newCar);
    return newCar;
  };

  const removeVehicleById = (id: string): boolean => {
    const idx = cars.findIndex((c) => c.id === id);
    if (idx < 0) return false;
    const rem = cars[idx];
    worldGroup.remove(rem.group);
    disposeObjectTree(rem.group);
    cars.splice(idx, 1);
    return true;
  };

  const getVehicleSpecs = (): CityVehicleSpec[] =>
    cars.map((c) => ({
      id: c.id,
      kind: c.kind,
      colorHex: c.colorHex ?? 0x3b82f6,
      cabColorHex: c.cabColorHex ?? 0xe2e8f0,
      speed: c.baseSpeed,
      isParked: Boolean(c.isParked),
      x: Number(c.group.position.x.toFixed(2)),
      z: Number(c.group.position.z.toFixed(2)),
      axis: c.axis,
      dir: c.dir,
      rotY: Number(c.group.rotation.y.toFixed(3)),
      conditionPct: c.conditionPct ?? 100,
      ownerName: c.ownerName,
      locked: c.locked,
      custom: c.custom,
    }));

  const syncCustomBuilding = (rec: CustomBuildingRecord) => {
    removeCustomBuilding(rec.id);

    const [w, h, d] = rec.size;
    const def: BuildingDef = {
      id: rec.id,
      name: rec.name,
      shortLabel: rec.name.length > 18 ? `${rec.name.slice(0, 16)}…` : rec.name,
      kind: rec.kind,
      districtId: rec.districtId,
      openHour: rec.kind === 'home' ? 0 : 7,
      closeHour: rec.kind === 'home' ? 24 : 23,
      is24h: rec.kind === 'home' || rec.category === 'hospitality' || rec.category === 'service',
      doorPos: [rec.x, rec.z - d / 2 - 1.2],
      bodyPos: [rec.x, rec.z],
      size: [...rec.size] as [number, number, number],
      floors: rec.floors,
      style: rec.style,
      roofStyle: rec.roofStyle,
      interiorCategory: rec.interiorCategory,
      homeTier: rec.kind === 'home' ? (rec.floors >= 4 ? 'premium' : 'standard') : undefined,
      residentialCapacity: rec.residentialCapacity,
      enterable: rec.status === 'active',
      hasBalconies: rec.floors >= 2,
      hasGarden: rec.category === 'residential',
      maintenanceCondition: 98,
      ownerName: rec.owner === 'player' ? 'Player Estate' : 'Municipal Dev',
      bodyColor: rec.bodyColor,
      accentColor: rec.accentColor,
      signFg: '#ffffff',
      signText: rec.name.toUpperCase(),
      desiredStaff: rec.desiredStaff,
      facingYaw: Math.PI,
    };
    collision.registerBuilding(def);

    const grp = new THREE.Group();
    grp.name = `CustomBldg_${rec.id}`;
    grp.position.set(rec.x, 0, rec.z);

    // Concrete foundation slab
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.4, 0.48, d + 0.4),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 })
    );
    plinth.position.y = 0.24;
    plinth.receiveShadow = true;
    grp.add(plinth);

    if (rec.status === 'under_construction') {
      // Scaffolding, safety yellow barrier & rising steel core
      const progressH = Math.max(1.8, h * Math.max(0.2, rec.buildProgress));
      const coreMesh = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.88, progressH, d * 0.88),
        new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.65, metalness: 0.25 })
      );
      coreMesh.position.y = progressH / 2 + 0.35;
      coreMesh.castShadow = true;
      grp.add(coreMesh);

      const scaffoldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.4 });
      [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].forEach(([sx, sz]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, h + 0.8, 0.22), scaffoldMat);
        post.position.set(sx, (h + 0.8) / 2, sz);
        grp.add(post);
      });
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(w - 0.6, 5.2), 0.9),
        new THREE.MeshBasicMaterial({ map: makeSignTexture(`BUILDING: ${rec.name.toUpperCase()}`, '#1e293b', '#facc15', anisotropy) })
      );
      sign.rotation.y = Math.PI;
      sign.position.set(0, 2.5, -d / 2 - 0.24);
      grp.add(sign);
    } else {
      const baseMat =
        rec.style === 'vatican_monumental' || rec.style === 'luxury_residential'
          ? mats.marble
          : rec.style === 'historic_european' || rec.style === 'industrial'
            ? mats.brick
            : mats.concrete;
      const bodyMat = baseMat.clone();
      bodyMat.color.setHex(rec.bodyColor);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.42, d), bodyMat);
      hull.position.y = 0.42 + (h - 0.42) / 2;
      hull.castShadow = true;
      hull.receiveShadow = true;
      grp.add(hull);

      const corniceMat = new THREE.MeshStandardMaterial({ color: rec.accentColor, roughness: 0.52, metalness: 0.18 });
      const topCornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.34, d + 0.45), corniceMat);
      topCornice.position.y = h + 0.16;
      grp.add(topCornice);

      for (let fl = 1; fl < rec.floors; fl++) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.14, d + 0.18), corniceMat);
        band.position.y = (h / rec.floors) * fl;
        grp.add(band);
      }

      if (rec.roofStyle === 'pitched' || rec.roofStyle === 'mansard') {
        const roofMesh = new THREE.Mesh(
          new THREE.ConeGeometry(1, 1, 4),
          new THREE.MeshStandardMaterial({
            color: rec.roofStyle === 'mansard' ? 0x334155 : rec.accentColor,
            roughness: 0.62,
          })
        );
        roofMesh.rotation.y = Math.PI / 4;
        roofMesh.scale.set(w * 0.75, 2.0, d * 0.75);
        roofMesh.position.y = h + 1.05;
        grp.add(roofMesh);
      } else if (rec.roofStyle === 'dome') {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(Math.min(w, d) * 0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
          corniceMat
        );
        dome.position.y = h + 0.1;
        grp.add(dome);
      }

      // Windows on front (-Z) & back (+Z)
      const winFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
      const winGlassMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
      const winCols = Math.max(2, Math.min(5, Math.floor(w / 2.6)));
      const winSpacing = w / (winCols + 0.6);
      for (let fl = 0; fl < Math.min(rec.floors, 5); fl++) {
        const wy = 2.0 + fl * ((h - 1.2) / Math.max(1, Math.min(rec.floors, 5)));
        for (let ci = 0; ci < winCols; ci++) {
          const wxOff = (ci - (winCols - 1) / 2) * winSpacing;
          if (fl === 0 && Math.abs(wxOff) < 1.35) continue;
          const wf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.42, 0.12), winFrameMat);
          wf.position.set(wxOff, wy, -d / 2 - 0.04);
          const wg = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.18, 0.08), winGlassMat);
          wg.position.set(wxOff, wy, -d / 2 - 0.08);
          grp.add(wf, wg);
        }
      }

      // Neon building signboard facing front (-Z)
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(w - 0.8, 5.4), 0.92),
        new THREE.MeshBasicMaterial({ map: makeSignTexture(rec.name.toUpperCase(), '#090d16', '#38bdf8', anisotropy) })
      );
      sign.rotation.y = Math.PI;
      sign.position.set(0, Math.min(h - 0.65, 4.25), -d / 2 - 0.16);
      grp.add(sign);

      // Interactive doorway facing -Z
      const portalGroup = new THREE.Group();
      portalGroup.position.set(0, 0, -d / 2 - 0.08);
      portalGroup.rotation.y = Math.PI;
      const frame = new THREE.Mesh(doorFrameGeo, doorFrameMat);
      frame.position.set(0, 1.45, 0);
      portalGroup.add(frame);

      const pivot = new THREE.Group();
      pivot.position.set(-0.7, 0, 0.04);
      const leaf = new THREE.Mesh(
        doorLeafGeo,
        new THREE.MeshStandardMaterial({ color: rec.accentColor, roughness: 0.45, metalness: 0.25 })
      );
      leaf.position.set(0.7, 1.32, 0);
      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(0.08, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 })
      );
      knob.position.set(1.24, 1.25, 0.1);
      pivot.add(leaf, knob);
      portalGroup.add(pivot);

      let shutter: THREE.Mesh | null = null;
      if (rec.kind !== 'home' && !def.is24h) {
        shutter = new THREE.Mesh(shutterGeo, shutterMat);
        shutter.position.set(0, 1.35, 0.12);
        shutter.visible = false;
        portalGroup.add(shutter);
      }

      const hitbox = new THREE.Mesh(doorHitGeo, hitMatInvisible);
      hitbox.position.set(0, 1.5, 0.45);
      hitbox.userData.interactive = 'building_door';
      hitbox.userData.buildingId = rec.id;
      if (rec.kind === 'home') hitbox.userData.homeId = rec.id;
      portalGroup.add(hitbox);

      grp.add(portalGroup);
      doorInteractRoots.push(hitbox);
      doorControls.set(rec.id, {
        id: rec.id,
        doorLeaf: pivot,
        doorHitbox: hitbox,
        shutter,
        targetAngle: 0,
        currentAngle: 0,
        isOpenSchedule: true,
        isDoorOpen: false,
      });
    }

    tagEditorTarget(grp, 'building', rec.id);
    dynamicGroupRoot.add(grp);
    dynamicBuildingGroups.set(rec.id, grp);
  };

  const removeCustomRoad = (id: string) => {
    const existing = dynamicRoadGroups.get(id);
    if (existing) {
      dynamicGroupRoot.remove(existing);
      disposeObjectTree(existing);
      dynamicRoadGroups.delete(id);
    }
  };

  const syncCustomRoad = (road: CustomRoadRecord) => {
    removeCustomRoad(road.id);
    const dx = road.x2 - road.x1;
    const dz = road.z2 - road.z1;
    const length = Math.max(1, Math.hypot(dx, dz));
    const cx = (road.x1 + road.x2) / 2;
    const cz = (road.z1 + road.z2) / 2;
    const rotY = -Math.atan2(dz, dx);

    const grp = new THREE.Group();
    grp.name = `CustomRoad_${road.id}`;
    grp.position.set(cx, -0.075, cz);
    grp.rotation.y = rotY;

    const surfaceMat = road.kind === 'path' ? mats.cobblestone : mats.asphalt;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(length, 0.09, road.width), surfaceMat);
    slab.receiveShadow = true;
    grp.add(slab);

    // Sidewalk curbs
    const curbA = new THREE.Mesh(new THREE.BoxGeometry(length, 0.13, 0.24), curbMat);
    curbA.position.set(0, 0.03, road.width / 2 + 0.12);
    const curbB = new THREE.Mesh(new THREE.BoxGeometry(length, 0.13, 0.24), curbMat);
    curbB.position.set(0, 0.03, -road.width / 2 - 0.12);
    grp.add(curbA, curbB);

    if (road.kind !== 'path') {
      for (let lx = -length / 2 + 2; lx <= length / 2 - 2; lx += 4.2) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.15), stripeMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(lx, 0.052, 0);
        grp.add(dash);
      }
    }

    dynamicGroupRoot.add(grp);
    dynamicRoadGroups.set(road.id, grp);
  };

  return {
    cars,
    fountainPos,
    marketPos,
    arcadePos,
    cafePos,
    doorInteractRoots,
    doorControls,
    setOwnedKiosks: (ids: CityPlaceId[]) => {
      (['plaza', 'market', 'arcade', 'cafe'] as CityPlaceId[]).forEach((id) => {
        const km = kioskMeshes[id];
        if (km) km.visible = ids.includes(id);
      });
    },
    setStreetLampGlow: (mode: LightingPreset) => {
      const col = mode === 'day' ? 0xe2e8f0 : mode === 'sunset' ? 0xfdba74 : 0xfef08a;
      bulbMat.color.setHex(col);
      const isNight = mode === 'night' || mode === 'sunset';
      if (isNight !== lastWindowNight) {
        lastWindowNight = isNight;
        refreshWindowColors(isNight);
      }
    },
    setBuildingOpenState: (id: BuildingId, isOpen: boolean) => {
      winGlowState[id] = isOpen;
      const ctrl = doorControls.get(id);
      if (ctrl && ctrl.isOpenSchedule !== isOpen) {
        ctrl.isOpenSchedule = isOpen;
        if (ctrl.shutter) ctrl.shutter.visible = !isOpen;
      }
    },
    setBuildingDoorOpen: (id: BuildingId, open: boolean) => {
      const ctrl = doorControls.get(id);
      if (!ctrl) return;
      ctrl.isDoorOpen = open;
      ctrl.targetAngle = open ? -Math.PI * 0.48 : 0;
    },
    syncCustomBuilding,
    removeCustomBuilding,
    syncCustomRoad,
    removeCustomRoad,
    syncEditedBuilding,
    removeEditableBuilding,
    restoreBaseBuilding,
    syncPlacedObject,
    removePlacedObject,
    clearPlacedObjects,
    syncVehicleFromSpec,
    removeVehicleById,
    getVehicleSpecs,
    getEditorObject3D: (kind, id) => {
      if (kind === 'object') return placedObjectGroups.get(id) ?? null;
      if (kind === 'vehicle') return cars.find((c) => c.id === id)?.group ?? null;
      return dynamicBuildingGroups.get(id) ?? null;
    },
    getEditorPickableObjects: () => [
      ...buildingPickableInstMeshes,
      ...Array.from(dynamicBuildingGroups.values()),
      ...Array.from(placedObjectGroups.values()),
      ...cars.map((c) => c.group),
    ],
    updateCityVisuals: (
      nowSec: number,
      dt: number,
      alienActive: boolean,
      _minuteOfDay?: number,
      vehicleOverrides?: Array<{
        speedFactor: number;
        braking: boolean;
        latOffset?: number;
        targetLatOffset?: number;
        yaw?: number;
        directControlled?: boolean;
      }>
    ) => {
      alienPortal.visible = alienActive;
      if (alienActive) {
        ufoHull.rotation.y = nowSec * 1.4;
        portalBeam.rotation.y = -nowSec * 0.8;
        ufoHull.position.y = 8.6 + Math.sin(nowSec * 2.6) * 0.25;
        ufoDome.position.y = ufoHull.position.y + 0.3;
      }

      if (policeLightMats.length === 2) {
        const flip = Math.floor(nowSec * 3.5) % 2 === 0;
        policeLightMats[0].color.setHex(flip ? 0x3b82f6 : 0x1e293b);
        policeLightMats[1].color.setHex(flip ? 0x1e293b : 0xef4444);
      }

      // Intersection Traffic Lights (12s EW green -> 12s NS green)
      const ewGreen = Math.floor(nowSec / 12) % 2 === 0;
      tlGreenMats.forEach((gm) => gm.color.setHex(ewGreen ? 0x22c55e : 0x0f172a));
      tlRedMats.forEach((rm) => rm.color.setHex(ewGreen ? 0x0f172a : 0xef4444));

      // Animate vehicles (parked check + brake lights + lane-dodge lean)
      for (let i = 0; i < cars.length; i++) {
        const car = cars[i];
        if (car.isParked) {
          car.currentSpeed = 0;
          car.braking = true;
          car.brakeLightMat.color.setHex(0xff2b2b);
          continue;
        }
        const override = vehicleOverrides?.[i];
        if (override?.directControlled) {
          const braking = Boolean(override.braking || car.currentSpeed < 0.35);
          car.braking = braking;
          car.brakeLightMat.color.setHex(braking ? 0xff2b2b : 0x5c1111);
          const baseYaw = override.yaw ?? car.yaw ?? (car.axis === 'x' ? (car.dir === 1 ? 0 : Math.PI) : car.dir === 1 ? -Math.PI / 2 : Math.PI / 2);
          const latDelta = (override.targetLatOffset ?? 0) - (override.latOffset ?? 0);
          const latLean = Math.max(-0.22, Math.min(0.22, -latDelta * 0.25));
          car.group.rotation.y = baseYaw + latLean;
          continue;
        }

        const moveAllowed = car.axis === 'x' ? ewGreen : !ewGreen;
        const signalFactor = moveAllowed ? 1.0 : 0.42;
        const physicsFactor = override ? override.speedFactor : 1.0;
        const targetSpeed = car.baseSpeed * Math.min(signalFactor, physicsFactor);
        const braking = Boolean((override && override.braking) || targetSpeed < car.currentSpeed - 0.35);
        car.braking = braking;
        car.currentSpeed = THREE.MathUtils.damp(car.currentSpeed, targetSpeed, braking ? 11.0 : 4.2, dt);
        if (physicsFactor <= 0.01 && car.currentSpeed < 0.25) car.currentSpeed = 0;
        car.brakeLightMat.color.setHex(braking || car.currentSpeed < 0.4 ? 0xff2b2b : 0x5c1111);

        if (car.axis === 'x') {
          car.group.position.x += car.dir * car.currentSpeed * dt;
          if (car.dir === 1 && car.group.position.x > car.maxBound) car.group.position.x = car.minBound;
          if (car.dir === -1 && car.group.position.x < car.minBound) car.group.position.x = car.maxBound;
        } else {
          car.group.position.z += car.dir * car.currentSpeed * dt;
          if (car.dir === 1 && car.group.position.z > car.maxBound) car.group.position.z = car.minBound;
          if (car.dir === -1 && car.group.position.z < car.minBound) car.group.position.z = car.maxBound;
        }
      }

      // Smoothly animate swinging building doors
      doorControls.forEach((ctrl) => {
        if (Math.abs(ctrl.currentAngle - ctrl.targetAngle) > 0.004) {
          ctrl.currentAngle = THREE.MathUtils.damp(ctrl.currentAngle, ctrl.targetAngle, 9, dt);
          ctrl.doorLeaf.rotation.y = ctrl.currentAngle;
        }
      });
    },
    dispose: () => {
      mats.dispose();
    },
  };
}
