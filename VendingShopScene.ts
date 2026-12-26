import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CITY_BUILDINGS } from '../data/citySimulation';
import { getCityPlace, getItemByCode, SLOT_CODES } from '../data/inventory';
import { CitySimulation } from '../simulation/citySim';
import {
  BuildingId,
  CameraMode,
  CharacterArchetype,
  CitizenRecord,
  CityPlaceId,
  InteractiveTarget,
  LightingPreset,
  PersistedCitySim,
  PlayerAvatarConfig,
  PlayerShopSettings,
  ProximityZone,
  ShopScheduleMode,
  ShopSnapshot,
  SimSpeed,
  SlotCode,
  StaffId,
} from '../types/vending';
import { buildChibiCharacter, ChibiRig, disposeChibiRig } from './characters';
import { DEFAULT_MY_CHARACTER } from './customAvatar';
import { buildHomeInteriors, HomeInteriorsHandle } from './homeInteriors';
import {
  buildCityWorld,
  buildLitterCup,
  buildRestockCrate,
  buildStorefront,
  buildVendingMachine,
  CityWorldHandle,
  makeContactShadowTexture,
  StorefrontHandle,
  VendingMachineHandle,
} from './models';
import { drawBubbleCanvas } from './textures';
import { VOXEL_ARCHETYPES, VoxelArchetype } from './voxelCharacters';

interface CustomerEntity {
  citizenId: string | null;
  rig: ChibiRig;
  bubbleSprite: THREE.Sprite;
  bubbleCanvas: HTMLCanvasElement;
  bubbleTex: THREE.CanvasTexture;
  wantCode: SlotCode;
  isVip: boolean;
  isAlien: boolean;
  archetype: CharacterArchetype;
  patience: number;
  lastBubbleStep: number;
  stage: 'entering' | 'queue' | 'happy_hop' | 'leaving_to_door' | 'leaving_street';
  happy: boolean;
  happyTimer: number;
}

interface LitterEntity {
  id: string;
  mesh: THREE.Group;
}

interface FloatingPopup {
  sprite: THREE.Sprite;
  tex: THREE.CanvasTexture;
  life: number;
  maxLife: number;
}

export interface InteractMeta {
  litterId?: string;
  homeId?: BuildingId;
  homeExitId?: BuildingId;
}

interface SceneCallbacks {
  onSnapshot: (snapshot: ShopSnapshot) => void;
  onCustomerLeft: () => void;
  onInteract3D?: (target: InteractiveTarget, meta?: InteractMeta) => void;
  onWorkerServe?: (code: SlotCode) => boolean;
  onWorkerClean?: (litterId: string) => void;
  onWorkerRestock?: () => SlotCode | null;
  onWorkerPromo?: () => void;
  onContextLost?: (lost: boolean) => void;
}

export interface ServeResult {
  servedCustomer: boolean;
  tipCents: number;
  wantCode: SlotCode | null;
  isVip: boolean;
  isAlien: boolean;
  archetype: CharacterArchetype | null;
}

export interface SceneUpgradeFlags {
  chiller: boolean;
  patienceBox: boolean;
  vipSign: boolean;
  tipBoost: boolean;
  espressoBar: boolean;
}

interface LightingValues {
  bg: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiInt: number;
  keyColor: number;
  keyInt: number;
  neonInt: number;
  warmInt: number;
}

const LIGHTING_PRESETS: Record<LightingPreset, LightingValues> = {
  day: {
    bg: 0x3b82f6,
    fogDensity: 0.008,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x64748b,
    hemiInt: 1.45,
    keyColor: 0xffffff,
    keyInt: 2.8,
    neonInt: 3.4,
    warmInt: 2.8,
  },
  sunset: {
    bg: 0x4c1d45,
    fogDensity: 0.012,
    hemiSky: 0xfdba74,
    hemiGround: 0x2e1f2d,
    hemiInt: 1.05,
    keyColor: 0xffd7aa,
    keyInt: 2.55,
    neonInt: 6.8,
    warmInt: 6.4,
  },
  night: {
    bg: 0x090d16,
    fogDensity: 0.014,
    hemiSky: 0x93c5fd,
    hemiGround: 0x1e293b,
    hemiInt: 0.85,
    keyColor: 0xfff7ed,
    keyInt: 2.25,
    neonInt: 9.0,
    warmInt: 5.8,
  },
};

const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3(-1.8, 1.9, -1.2);
const _pointer = new THREE.Vector2();
const _centerNdc = new THREE.Vector2(0, 0);
const _raycaster = new THREE.Raycaster();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _targetBg = new THREE.Color(LIGHTING_PRESETS.night.bg);
const _targetHemiSky = new THREE.Color(LIGHTING_PRESETS.night.hemiSky);
const _targetHemiGround = new THREE.Color(LIGHTING_PRESETS.night.hemiGround);
const _targetKeyColor = new THREE.Color(LIGHTING_PRESETS.night.keyColor);

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function moveRigToward(
  rig: ChibiRig,
  tx: number,
  tz: number,
  speed: number,
  dt: number,
  nowMs: number
): boolean {
  const dx = tx - rig.root.position.x;
  const dz = tz - rig.root.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.14) {
    rig.legL.rotation.x = THREE.MathUtils.damp(rig.legL.rotation.x, 0, 12, dt);
    rig.legR.rotation.x = THREE.MathUtils.damp(rig.legR.rotation.x, 0, 12, dt);
    rig.armL.rotation.x = THREE.MathUtils.damp(rig.armL.rotation.x, 0, 10, dt);
    rig.armR.rotation.x = THREE.MathUtils.damp(rig.armR.rotation.x, 0, 10, dt);
    return true;
  }
  const step = Math.min(dist, speed * dt);
  rig.root.position.x += (dx / dist) * step;
  rig.root.position.z += (dz / dist) * step;
  const targetAngle = Math.atan2(dx, dz);
  rig.root.rotation.y = targetAngle;

  const stride = Math.sin(nowMs * 0.012) * 0.52;
  rig.legL.rotation.x = stride;
  rig.legR.rotation.x = -stride;
  rig.armL.rotation.x = -stride * 0.65;
  rig.armR.rotation.x = stride * 0.65;
  return false;
}

export class VendingShopScene {
  private container: HTMLElement;
  private callbacks: SceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremGenerator: THREE.PMREMGenerator;
  private envTex: THREE.Texture;
  private shadowTex: THREE.CanvasTexture;
  private anisotropy: number;

  private hemiFill: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private neonFill: THREE.PointLight;
  private warmPool: THREE.PointLight;

  private storefront: StorefrontHandle;
  private city: CityWorldHandle;
  private homeInteriors: HomeInteriorsHandle;
  private currentHomeId: BuildingId | null = null;
  private lastAimHomeId: BuildingId | null = null;
  private machine: VendingMachineHandle;
  private crateGroup: THREE.Group;
  private cratePos: THREE.Vector3;
  private player: ChibiRig;
  private playerArchetype: CharacterArchetype = 'shopkeeper';
  private customAvatar: PlayerAvatarConfig = DEFAULT_MY_CHARACTER;
  private emoteTimer = 0;
  private mysteryCrateGroup: THREE.Group;
  private mysteryCrateBox: THREE.Group;
  private mysteryCrateBeam: THREE.Mesh;
  private mysteryCratePos = new THREE.Vector3(14.2, 0, 6.4);
  private mysteryCrateActive = false;
  private mysteryCrateTimer = 26;

  // Working animated crew NPCs!
  private clerkNpc: ChibiRig | null = null;
  private clerkPhase: 'idle' | 'to_machine' | 'operating' | 'to_counter' = 'idle';
  private clerkTimer = 2.0;

  private cleanerNpc: ChibiRig | null = null;
  private cleanerPhase: 'patrol' | 'to_litter' | 'sweeping' | 'to_bin' = 'patrol';
  private cleanerTargetId: string | null = null;
  private cleanerTimer = 0;
  private cleanerPatrolIdx = 0;

  private runnerNpc: ChibiRig | null = null;
  private runnerPhase: 'idle_crate' | 'to_machine' | 'loading' | 'to_crate' = 'idle_crate';
  private runnerTimer = 3.0;

  private hostNpc: ChibiRig | null = null;
  private hostPhase: 'to_door' | 'waving' | 'to_sidewalk' = 'to_door';
  private hostTimer = 2.5;

  private citySim: CitySimulation;
  private citizenRigs = new Map<string, ChibiRig>();
  private alienPortalTimer = 0;

  private workerStatus: Record<StaffId, string> = {
    clerk: 'Idle',
    cleaner: 'Idle',
    runner: 'Idle',
    host: 'Idle',
  };

  private customers: CustomerEntity[] = [];
  private litters: LitterEntity[] = [];
  private popups: FloatingPopup[] = [];
  private staticInteractiveRoots: THREE.Object3D[] = [];

  private dropMesh: THREE.Mesh | null = null;
  private dropVy = 0;
  private flapAngle = 0;
  private spinningCoilCode: SlotCode | null = null;
  private coilSpinTimer = 0;

  private camMode: CameraMode = 'first';
  private yaw = 0.25;
  private pitch = -0.04;
  private dragActive = false;
  private dragMoved = 0;
  private lastDragX = 0;
  private lastDragY = 0;

  private lightingPreset: LightingPreset = 'night';
  private upgrades: SceneUpgradeFlags = {
    chiller: false,
    patienceBox: false,
    vipSign: false,
    tipBoost: false,
    espressoBar: false,
  };
  private staffLevels: Record<StaffId, number> = { clerk: 0, cleaner: 0, runner: 0, host: 0 };
  private staffEnabled: Record<StaffId, boolean> = {
    clerk: true,
    cleaner: true,
    runner: true,
    host: true,
  };
  private cleanliness = 100;
  private input = {
    left: false,
    right: false,
    up: false,
    down: false,
    turnLeft: false,
    turnRight: false,
    sprint: false,
  };
  private litterTimer = 15;
  private lastSnapshotTime = 0;
  private lastFrontCode: SlotCode | null = null;
  private lastFrontVip = false;
  private lastFrontAlien = false;
  private lastFrontArchetype: CharacterArchetype | null = null;
  private lastProximity: ProximityZone = null;
  private lastAimTarget: InteractiveTarget | null = null;
  private lastPlace: CityPlaceId = 'shop';
  private lastQueueCount = -1;
  private lastLitterCount = -1;
  private lastHoverCheck = 0;
  private lastAimCheck = 0;

  private frameId = 0;
  private disposed = false;
  private prevTime = 0;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    callbacks: SceneCallbacks,
    initialStock: Record<SlotCode, number>,
    initialCitySim?: PersistedCitySim
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(LIGHTING_PRESETS.night.bg);
    this.scene.fog = new THREE.FogExp2(LIGHTING_PRESETS.night.bg, LIGHTING_PRESETS.night.fogDensity);

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 110);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('webglcontextlost', this.handleContextLost, false);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    dom.addEventListener('pointerdown', this.handlePointerDown, false);
    dom.addEventListener('pointermove', this.handlePointerMove, false);
    dom.addEventListener('pointerup', this.handlePointerUp, false);
    dom.addEventListener('pointercancel', this.handlePointerUp, false);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envTex = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.shadowTex = makeContactShadowTexture();

    this.hemiFill = new THREE.HemisphereLight(
      LIGHTING_PRESETS.night.hemiSky,
      LIGHTING_PRESETS.night.hemiGround,
      LIGHTING_PRESETS.night.hemiInt
    );
    this.scene.add(this.hemiFill);

    this.keyLight = new THREE.DirectionalLight(
      LIGHTING_PRESETS.night.keyColor,
      LIGHTING_PRESETS.night.keyInt
    );
    this.keyLight.position.set(8, 16, 12);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 1;
      this.keyLight.shadow.camera.far = 48;
      this.keyLight.shadow.camera.left = -18;
      this.keyLight.shadow.camera.right = 18;
      this.keyLight.shadow.camera.top = 18;
      this.keyLight.shadow.camera.bottom = -12;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.72);
    rimLight.position.set(-6, 6, -5);
    this.scene.add(rimLight);

    this.neonFill = new THREE.PointLight(0x38bdf8, LIGHTING_PRESETS.night.neonInt, 14, 1.5);
    this.neonFill.position.set(-4.4, 3.25, 1.9);
    this.scene.add(this.neonFill);

    this.warmPool = new THREE.PointLight(0xfef08a, LIGHTING_PRESETS.night.warmInt, 14, 1.55);
    this.warmPool.position.set(1.2, 3.8, -0.4);
    this.scene.add(this.warmPool);

    // Build interior storefront + connected outdoor 3D city block!
    this.storefront = buildStorefront(this.scene, this.anisotropy, this.shadowTex);
    this.city = buildCityWorld(this.scene, this.anisotropy);

    this.machine = buildVendingMachine(this.anisotropy, this.isSoftwareGl, this.shadowTex);
    this.machine.updateStock(initialStock);
    this.scene.add(this.machine.group);

    const crate = buildRestockCrate(this.anisotropy, this.shadowTex);
    this.crateGroup = crate.group;
    this.cratePos = crate.position;
    this.scene.add(crate.group);

    this.player = buildChibiCharacter(this.playerArchetype, this.shadowTex, {
      scale: 1.24,
      customAvatar: this.customAvatar,
    });
    this.player.root.position.set(0.2, 0, 4.1);
    this.player.root.rotation.y = this.yaw;
    this.player.root.visible = false;
    this.scene.add(this.player.root);

    // Golden Mystery Crate drop in Plaza (glowing box + sky beam)
    const crateBuild = this.buildMysteryCrate();
    this.mysteryCrateGroup = crateBuild.group;
    this.mysteryCrateBox = crateBuild.box;
    this.mysteryCrateBeam = crateBuild.beam;
    this.mysteryCrateGroup.position.copy(this.mysteryCratePos);
    this.mysteryCrateGroup.visible = false;
    this.scene.add(this.mysteryCrateGroup);

    // Persistent City Simulation Engine (homes, 17 occupations, schedules, transit arrivals/departures!)
    this.citySim = new CitySimulation(initialCitySim, {
      onCitizenEnterVendingShop: (citizen) => {
        if (!this.citySim.isBuildingOpen('shop')) {
          this.citySim.finishVendingVisit(citizen.id);
          return;
        }
        this.spawnCustomerFromCitizen(citizen);
      },
      onAlienArrived: () => {
        this.alienPortalTimer = 9.0;
        this.spawnFloatingText('UFO PORTAL!', 'fountain', '#7ed957');
      },
    });

    // Build 6 real, accessible, uniquely furnished 3D residential home interiors!
    this.homeInteriors = buildHomeInteriors(this.scene, this.anisotropy);

    // Sync initial open/closed visual state for storefront + every city building
    this.storefront.setShopOpenState(this.citySim.isBuildingOpen('shop'));
    CITY_BUILDINGS.forEach((b) => {
      if (b.id !== 'shop') {
        this.city.setBuildingOpenState(b.id, this.citySim.isBuildingOpen(b.id));
      }
    });

    this.camera.position.set(this.player.root.position.x, 2.08, this.player.root.position.z);
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);

    // Invite 2 real persistent citizens right away so the shop feels welcoming at 07:30!
    this.citySim.inviteShoppersToVending(2);

    // Cache static interactive roots once for fast raycasting (no per-frame scene.traverse!)
    this.staticInteractiveRoots = [this.machine.group, this.crateGroup];
    this.scene.traverse((obj) => {
      const t = obj.userData?.interactive;
      if (
        t === 'tipjar' ||
        t === 'jukebox' ||
        t === 'door' ||
        t === 'fountain' ||
        t === 'market' ||
        t === 'arcade' ||
        t === 'cafe' ||
        t === 'home'
      ) {
        this.staticInteractiveRoots.push(obj);
      }
    });

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // Ignore shader compile errors
      }
    }

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(this.container);

    this.emitSnapshot(true);
    this.prevTime = performance.now();
    this.scheduleNextFrame();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost?.(false);
  };

  private buildMysteryCrate(): { group: THREE.Group; box: THREE.Group; beam: THREE.Mesh } {
    const group = new THREE.Group();
    group.userData.interactive = 'mystery_crate';

    const box = new THREE.Group();
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.28,
      metalness: 0.72,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.4,
      metalness: 0.35,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.95), goldMat);
    body.position.y = 0.52;
    body.castShadow = true;
    box.add(body);

    const bandA = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.16, 1.0), ribbonMat);
    bandA.position.y = 0.52;
    box.add(bandA);
    const bandB = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.9, 1.0), ribbonMat);
    bandB.position.y = 0.52;
    box.add(bandB);
    const bandC = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 0.18), ribbonMat);
    bandC.position.y = 0.52;
    box.add(bandC);

    const gemTop = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.15,
        roughness: 0.12,
        metalness: 0.2,
      })
    );
    gemTop.position.y = 1.24;
    box.add(gemTop);
    group.add(box);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.78, 14, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 7.0;
    group.add(beam);

    return { group, box, beam };
  }

  private getInteractiveRoots(): THREE.Object3D[] {
    const roots: THREE.Object3D[] = [...this.staticInteractiveRoots];
    if (this.mysteryCrateActive) roots.push(this.mysteryCrateGroup);
    this.litters.forEach((l) => roots.push(l.mesh));
    this.customers.forEach((c) => {
      if (c.stage === 'queue' || c.stage === 'entering') roots.push(c.rig.root);
    });
    return roots;
  }

  private raycastAt(ndc: THREE.Vector2): { target: InteractiveTarget; meta?: InteractMeta } | null {
    _raycaster.setFromCamera(ndc, this.camera);
    const hits = _raycaster.intersectObjects(this.getInteractiveRoots(), true);
    if (hits.length === 0) return null;
    for (const hit of hits) {
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        const tag = cur.userData?.interactive;
        if (
          tag === 'machine' ||
          tag === 'crate' ||
          tag === 'tipjar' ||
          tag === 'jukebox' ||
          tag === 'litter' ||
          tag === 'customer' ||
          tag === 'door' ||
          tag === 'fountain' ||
          tag === 'market' ||
          tag === 'arcade' ||
          tag === 'cafe' ||
          tag === 'home' ||
          tag === 'mystery_crate'
        ) {
          this.lastAimHomeId = tag === 'home' ? (cur.userData.homeId ?? cur.userData.homeExitId ?? null) : null;
          return {
            target: tag,
            meta:
              tag === 'litter'
                ? { litterId: cur.userData.litterId }
                : tag === 'home'
                ? { homeId: cur.userData.homeId, homeExitId: cur.userData.homeExitId }
                : undefined,
          };
        }
        cur = cur.parent;
      }
    }
    this.lastAimHomeId = null;
    return null;
  }

  private raycastInteractive(event: PointerEvent): { target: InteractiveTarget; meta?: InteractMeta } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    return this.raycastAt(_pointer);
  }

  private handlePointerDown = (event: PointerEvent) => {
    this.dragActive = true;
    this.dragMoved = 0;
    this.lastDragX = event.clientX;
    this.lastDragY = event.clientY;
    try {
      this.renderer.domElement.setPointerCapture(event.pointerId);
    } catch {
      // Ignore
    }
  };

  private handlePointerMove = (event: PointerEvent) => {
    if (this.dragActive && this.camMode === 'first') {
      const dx = event.clientX - this.lastDragX;
      const dy = event.clientY - this.lastDragY;
      this.lastDragX = event.clientX;
      this.lastDragY = event.clientY;
      this.dragMoved += Math.hypot(dx, dy);

      this.yaw -= dx * 0.0055;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0045, -0.52, 0.52);
      this.player.root.rotation.y = this.yaw;
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverCheck < 100) return;
    this.lastHoverCheck = now;
    const hit = this.raycastInteractive(event);
    this.renderer.domElement.style.cursor = hit
      ? 'pointer'
      : this.camMode === 'first'
        ? 'grab'
        : 'default';
  };

  private handlePointerUp = (event: PointerEvent) => {
    if (!this.dragActive) return;
    const wasClick = this.dragMoved < 8;
    this.dragActive = false;
    try {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore
    }

    if (wasClick) {
      const hit = this.raycastInteractive(event);
      if (hit) this.callbacks.onInteract3D?.(hit.target, hit.meta);
    }
  };

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  public setCameraMode(mode: CameraMode): void {
    this.camMode = mode;
    this.player.root.visible = mode !== 'first';
    this.camera.fov = mode === 'first' ? 60 : 46;
    this.camera.updateProjectionMatrix();
  }

  private rebuildPlayerRig(): void {
    const pos = this.player.root.position.clone();
    const rotY = this.player.root.rotation.y;
    const wasVisible = this.player.root.visible;
    this.scene.remove(this.player.root);
    disposeChibiRig(this.player);

    this.player = buildChibiCharacter(this.playerArchetype, this.shadowTex, {
      scale: 1.24,
      customAvatar: this.customAvatar,
    });
    this.player.root.position.copy(pos);
    this.player.root.rotation.y = rotY;
    this.player.root.visible = wasVisible;
    this.scene.add(this.player.root);
  }

  public setPlayerArchetype(archetype: CharacterArchetype): void {
    if (this.playerArchetype === archetype) return;
    this.playerArchetype = archetype;
    this.rebuildPlayerRig();
  }

  public setCustomAvatar(config: PlayerAvatarConfig): void {
    this.customAvatar = { ...config };
    if (this.playerArchetype === 'my_character') {
      this.rebuildPlayerRig();
    }
  }

  public triggerEmote(): number {
    this.emoteTimer = 1.4;
    let boosted = 0;
    this.customers.forEach((c) => {
      if (c.stage === 'queue' || c.stage === 'entering') {
        c.patience = Math.min(100, c.patience + 15);
        c.lastBubbleStep = -1;
        boosted += 1;
      }
    });
    this.spawnFloatingText(boosted > 0 ? 'HEY! +15% PATIENCE' : 'WOOT!', 'center', '#38bdf8');
    return boosted;
  }

  public spawnMysteryCrate(): boolean {
    if (this.mysteryCrateActive) return false;
    this.mysteryCrateActive = true;
    // Alternate between Plaza center and storefront side so drops stay exciting
    const spot = Math.random() < 0.55 ? [14.2, 6.4] : [-5.2, 10.6];
    this.mysteryCratePos.set(spot[0], 0, spot[1]);
    this.mysteryCrateGroup.position.copy(this.mysteryCratePos);
    this.mysteryCrateGroup.visible = true;
    this.spawnFloatingText('MYSTERY DROP!', 'mystery_crate', '#fbbf24');
    this.emitSnapshot(true);
    return true;
  }

  public claimMysteryCrate(): { cashCents: number; gems: number; boostSec: number } | null {
    if (!this.mysteryCrateActive) return null;
    this.mysteryCrateActive = false;
    this.mysteryCrateGroup.visible = false;
    this.mysteryCrateTimer = 50 + Math.random() * 25;
    const roll = Math.random();
    if (roll < 0.55) {
      const cashCents = 300 + Math.floor(Math.random() * 701); // $3.00 - $10.00
      this.spawnFloatingText(`+$${(cashCents / 100).toFixed(2)}!`, 'mystery_crate', '#4ade80');
      this.emitSnapshot(true);
      return { cashCents, gems: 0, boostSec: 0 };
    }
    if (roll < 0.82) {
      const gems = Math.random() < 0.5 ? 1 : 2;
      this.spawnFloatingText(`+${gems}◆ GEMS!`, 'mystery_crate', '#38bdf8');
      this.emitSnapshot(true);
      return { cashCents: 0, gems, boostSec: 0 };
    }
    this.spawnFloatingText('2× RUSH 30s!', 'mystery_crate', '#f59e0b');
    this.emitSnapshot(true);
    return { cashCents: 200, gems: 0, boostSec: 30 };
  }

  public triggerVipTourBus(): number {
    const shuffled = [...VOXEL_ARCHETYPES].sort(() => Math.random() - 0.5);
    this.citySim.spawnVoxelVisitor(shuffled[0]);
    this.citySim.spawnVoxelVisitor(shuffled[1]);
    this.spawnFloatingText('VIP TOUR BUS!', 'fountain', '#c084fc');
    this.emitSnapshot(true);
    return 2;
  }

  public resetCitySim(): void {
    this.currentHomeId = null;
    this.mysteryCrateActive = false;
    this.mysteryCrateGroup.visible = false;
    this.mysteryCrateTimer = 26;
    this.alienPortalTimer = 0;
    this.citizenRigs.forEach((rig) => {
      this.scene.remove(rig.root);
      disposeChibiRig(rig);
    });
    this.citizenRigs.clear();
    this.customers.forEach((c) => {
      this.scene.remove(c.rig.root);
      c.bubbleTex.dispose();
      (c.bubbleSprite.material as THREE.Material).dispose();
      disposeChibiRig(c.rig);
    });
    this.customers = [];
    this.citySim = new CitySimulation(undefined, {
      onCitizenEnterVendingShop: (citizen) => {
        if (!this.citySim.isBuildingOpen('shop')) {
          this.citySim.finishVendingVisit(citizen.id);
          return;
        }
        this.spawnCustomerFromCitizen(citizen);
      },
      onAlienArrived: () => {
        this.alienPortalTimer = 9.0;
        this.spawnFloatingText('UFO PORTAL!', 'fountain', '#7ed957');
      },
    });
    this.storefront.setShopOpenState(this.citySim.isBuildingOpen('shop'));
    CITY_BUILDINGS.forEach((b) => {
      if (b.id !== 'shop') {
        this.city.setBuildingOpenState(b.id, this.citySim.isBuildingOpen(b.id));
      }
    });
    this.citySim.inviteShoppersToVending(2);
    this.teleportToPlace('shop');
    this.emitSnapshot(true);
  }

  public summonAlienVisitor(): void {
    this.citySim.spawnAlienArrival();
    this.alienPortalTimer = 9.0;
    this.emitSnapshot(true);
  }

  public setSimSpeed(speed: SimSpeed): void {
    this.citySim.setSpeed(speed);
    this.emitSnapshot(true);
  }

  public setPlayerShopAlwaysOpen(alwaysOpen: boolean): void {
    this.citySim.setPlayerShopAlwaysOpen(alwaysOpen);
    this.storefront.setShopOpenState(this.citySim.isBuildingOpen('shop'));
    this.emitSnapshot(true);
  }

  public setPlayerShopSchedule(mode: ShopScheduleMode, openHour: number, closeHour: number): void {
    this.citySim.setPlayerShopSchedule(mode, openHour, closeHour);
    this.storefront.setShopOpenState(this.citySim.isBuildingOpen('shop'));
    this.emitSnapshot(true);
  }

  public applyShopSettings(settings: PlayerShopSettings): void {
    this.storefront.applyShopSettings(settings);
    this.citySim.setPlayerShopSchedule(settings.scheduleMode, settings.openHour, settings.closeHour);
    this.storefront.setShopOpenState(this.citySim.isBuildingOpen('shop'));
    this.emitSnapshot(true);
  }

  public inviteVoxelCharacter(archetype: VoxelArchetype): void {
    this.citySim.spawnVoxelVisitor(archetype);
    this.emitSnapshot(true);
  }

  public enterHome(homeId: BuildingId): void {
    const anchor = this.homeInteriors.anchorsByHome[homeId];
    if (!anchor) return;
    this.currentHomeId = homeId;
    this.player.root.position.set(anchor.entryPos[0], 0, anchor.entryPos[1]);
    this.yaw = 0; // Face into the furnished room (-Z)
    this.pitch = -0.06;
    this.player.root.rotation.y = this.yaw;
    this.emitSnapshot(true);
  }

  public exitHome(): void {
    const homeId = this.currentHomeId;
    this.currentHomeId = null;
    if (homeId) {
      const def = CITY_BUILDINGS.find((b) => b.id === homeId);
      if (def) {
        this.player.root.position.set(def.doorPos[0], 0, def.doorPos[1] - 1.2);
        this.yaw = Math.PI; // Look back toward city avenue
        this.pitch = -0.04;
        this.player.root.rotation.y = this.yaw;
        this.emitSnapshot(true);
        return;
      }
    }
    this.teleportToPlace('shop');
  }

  public getSerializedCitySim(): PersistedCitySim {
    return this.citySim.serialize();
  }

  public teleportToPlace(placeId: CityPlaceId): void {
    this.currentHomeId = null;
    const place = getCityPlace(placeId);
    this.player.root.position.set(place.position[0], 0, place.position[2]);
    this.yaw = place.lookYaw;
    this.pitch = -0.04;
    this.player.root.rotation.y = this.yaw;
    this.emitSnapshot(true);
  }

  public setLightingPreset(preset: LightingPreset): void {
    this.lightingPreset = preset;
    const cfg = LIGHTING_PRESETS[preset];
    _targetBg.setHex(cfg.bg);
    _targetHemiSky.setHex(cfg.hemiSky);
    _targetHemiGround.setHex(cfg.hemiGround);
    _targetKeyColor.setHex(cfg.keyColor);
    this.storefront.setWindowSky(preset);
    this.city.setStreetLampGlow(preset);
  }

  public setCabinetFinish(colorHex: number, metalness: number, roughness: number): void {
    this.machine.setFinish(colorHex, metalness, roughness);
  }

  public setOwnedKiosks(ids: CityPlaceId[]): void {
    this.city.setOwnedKiosks(ids);
  }

  public setUpgrades(flags: SceneUpgradeFlags): void {
    this.upgrades = flags;
    this.machine.setChillerBright(flags.chiller);
    this.storefront.setVipSign(flags.vipSign);
    this.neonFill.color.setHex(flags.vipSign ? 0xfbbf24 : 0x38bdf8);
  }

  public setJukeboxPlaying(playing: boolean): void {
    this.storefront.setJukeboxPlaying(playing);
  }

  public setTipJarCents(cents: number): void {
    this.storefront.setTipJarFill(cents);
  }

  public setCleanliness(value: number): void {
    this.cleanliness = value;
  }

  public setStaffState(levels: Record<StaffId, number>, enabled: Record<StaffId, boolean>): void {
    this.staffLevels = { ...levels };
    this.staffEnabled = { ...enabled };

    // Sam (Sales Clerk — Cashier chibi!)
    if (levels.clerk > 0 && !this.clerkNpc) {
      this.clerkNpc = buildChibiCharacter('cashier', this.shadowTex, { scale: 1.24 });
      this.clerkNpc.root.position.set(1.6, 0, -1.2);
      this.scene.add(this.clerkNpc.root);
    } else if (levels.clerk === 0 && this.clerkNpc) {
      this.scene.remove(this.clerkNpc.root);
      disposeChibiRig(this.clerkNpc);
      this.clerkNpc = null;
      this.workerStatus.clerk = 'Not hired';
    }

    // Maya (Custodian — Cleaner chibi with mop & blue bucket!)
    if (levels.cleaner > 0 && !this.cleanerNpc) {
      this.cleanerNpc = buildChibiCharacter('cleaner', this.shadowTex, { scale: 1.24 });
      this.cleanerNpc.root.position.set(-0.6, 0, 2.2);
      this.scene.add(this.cleanerNpc.root);
    } else if (levels.cleaner === 0 && this.cleanerNpc) {
      this.scene.remove(this.cleanerNpc.root);
      disposeChibiRig(this.cleanerNpc);
      this.cleanerNpc = null;
      this.workerStatus.cleaner = 'Not hired';
    }

    // Leo (Stock Runner — Delivery Guy chibi with cardboard box!)
    if (levels.runner > 0 && !this.runnerNpc) {
      this.runnerNpc = buildChibiCharacter('delivery', this.shadowTex, { scale: 1.24 });
      if (this.runnerNpc.carryBox) this.runnerNpc.carryBox.visible = false;
      this.runnerNpc.root.position.set(4.6, 0, -0.5);
      this.scene.add(this.runnerNpc.root);
    } else if (levels.runner === 0 && this.runnerNpc) {
      this.scene.remove(this.runnerNpc.root);
      disposeChibiRig(this.runnerNpc);
      this.runnerNpc = null;
      this.workerStatus.runner = 'Not hired';
    }

    // Zoe (Street Promoter — Manager chibi with suit, red tie & promo flyers!)
    if (levels.host > 0 && !this.hostNpc) {
      this.hostNpc = buildChibiCharacter('manager', this.shadowTex, { scale: 1.24, showFlyer: true });
      this.hostNpc.root.position.set(0.2, 0, 6.2);
      this.scene.add(this.hostNpc.root);
    } else if (levels.host === 0 && this.hostNpc) {
      this.scene.remove(this.hostNpc.root);
      disposeChibiRig(this.hostNpc);
      this.hostNpc = null;
      this.workerStatus.host = 'Not hired';
    }
  }

  public setInput(
    key: 'left' | 'right' | 'up' | 'down' | 'turnLeft' | 'turnRight' | 'sprint',
    active: boolean
  ): void {
    this.input[key] = active;
  }

  public updateStock(stockByCode: Record<SlotCode, number>): void {
    this.machine.updateStock(stockByCode);
  }

  public getCurrentPlace(): CityPlaceId {
    const p = this.player.root.position;
    if (p.z < 8.4 && p.x > -10.8 && p.x < 10.8) return 'shop';
    if (p.z > 17.5 && p.x < -5.5) return 'market';
    if (p.z > 17.5 && p.x >= -5.5 && p.x < 7.5) return 'arcade';
    if (p.z > 17.5 && p.x >= 7.5) return 'cafe';
    if (p.x > 10.5 && p.z <= 12.5) return 'plaza';
    return 'plaza';
  }

  public getProximity(): ProximityZone {
    const p = this.player.root.position;
    if (this.currentHomeId) {
      const anchor = this.homeInteriors.anchorsByHome[this.currentHomeId];
      if (anchor && Math.hypot(p.x - anchor.exitDoorPos[0], p.z - anchor.exitDoorPos[1]) < 2.6) {
        return 'home_exit';
      }
      return 'home';
    }
    if (this.mysteryCrateActive && p.distanceTo(this.mysteryCratePos) < 3.6) return 'mystery_crate';
    if (p.distanceTo(this.cratePos) < 3.4) return 'crate';
    if (p.distanceTo(this.machine.position) < 4.7) return 'machine';
    if (p.distanceTo(this.storefront.tipJarPos) < 2.9) return 'tipjar';
    if (p.distanceTo(this.storefront.jukeboxPos) < 3.0) return 'jukebox';
    if (p.distanceTo(this.city.fountainPos) < 4.5) return 'fountain';
    if (p.distanceTo(this.city.marketPos) < 6.5) return 'market';
    if (p.distanceTo(this.city.arcadePos) < 6.5) return 'arcade';
    if (p.distanceTo(this.city.cafePos) < 6.5) return 'cafe';
    if (p.distanceTo(this.storefront.doorPos) < 2.8) return 'door';
    return null;
  }

  public getFrontCustomerWant(): SlotCode | null {
    const front = this.customers.find((c) => c.stage === 'queue' || c.stage === 'entering');
    return front ? front.wantCode : null;
  }

  public getAimTarget(): InteractiveTarget | null {
    return this.lastAimTarget;
  }

  public triggerRushWave(): number {
    const invited = this.citySim.inviteShoppersToVending(3);
    this.emitSnapshot(true);
    return invited;
  }

  public spawnLitter(): string | null {
    if (this.litters.length >= 4) return null;
    const id = `lit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const mesh = buildLitterCup(id);
    const x = -2.8 + Math.random() * 6.4;
    const z = 1.4 + Math.random() * 4.4;
    mesh.position.set(x, 0, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(mesh);
    this.litters.push({ id, mesh });
    this.emitSnapshot(true);
    return id;
  }

  public removeLitter(id?: string): boolean {
    if (this.litters.length === 0) return false;
    const idx = id ? this.litters.findIndex((l) => l.id === id) : 0;
    if (idx < 0) return false;
    const [removed] = this.litters.splice(idx, 1);
    this.scene.remove(removed.mesh);
    removed.mesh.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material)?.dispose();
      }
    });
    this.emitSnapshot(true);
    return true;
  }

  public spawnFloatingText(
    text: string,
    target:
      | 'machine'
      | 'crate'
      | 'tipjar'
      | 'jukebox'
      | 'center'
      | 'door'
      | 'fountain'
      | 'market'
      | 'arcade'
      | 'cafe'
      | 'mystery_crate',
    colorHex = '#4ade80'
  ): void {
    const canvas = document.createElement('canvas');
    canvas.width = 300;
    canvas.height = 84;
    const g = canvas.getContext('2d')!;
    g.font = '800 38px "JetBrains Mono", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(2, 6, 23, 0.8)';
    g.beginPath();
    g.roundRect(12, 12, 276, 60, 16);
    g.fill();
    g.fillStyle = colorHex;
    g.fillText(text, 150, 43);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.15, 0.6, 1);

    if (target === 'crate') sprite.position.set(this.cratePos.x, 2.5, this.cratePos.z + 0.9);
    else if (target === 'tipjar') sprite.position.set(this.storefront.tipJarPos.x, 2.3, this.storefront.tipJarPos.z + 0.5);
    else if (target === 'jukebox') sprite.position.set(this.storefront.jukeboxPos.x, 3.0, this.storefront.jukeboxPos.z + 0.5);
    else if (target === 'door') sprite.position.set(this.storefront.doorPos.x, 2.8, this.storefront.doorPos.z - 0.5);
    else if (target === 'fountain') sprite.position.set(this.city.fountainPos.x, 3.2, this.city.fountainPos.z);
    else if (target === 'market') sprite.position.set(this.city.marketPos.x, 3.8, this.city.marketPos.z - 4.0);
    else if (target === 'arcade') sprite.position.set(this.city.arcadePos.x, 3.8, this.city.arcadePos.z - 4.0);
    else if (target === 'cafe') sprite.position.set(this.city.cafePos.x, 3.8, this.city.cafePos.z - 4.0);
    else if (target === 'mystery_crate') sprite.position.set(this.mysteryCratePos.x, 2.7, this.mysteryCratePos.z);
    else if (target === 'center') sprite.position.set(-1.1, 3.1, 0.5);
    else sprite.position.set(this.machine.position.x, 4.4, this.machine.position.z + 1.0);

    sprite.renderOrder = 20;
    this.scene.add(sprite);
    this.popups.push({ sprite, tex, life: 0, maxLife: 1.35 });
  }

  public spawnDrop(colorHex: number, code?: SlotCode): void {
    if (this.dropMesh) {
      this.scene.remove(this.dropMesh);
      this.dropMesh.geometry.dispose();
      (this.dropMesh.material as THREE.Material).dispose();
    }
    this.dropMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.48, 16),
      new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.72, roughness: 0.22 })
    );
    this.dropMesh.position.set(this.machine.position.x - 0.26, 1.32, this.machine.position.z + 1.12);
    this.dropMesh.castShadow = true;
    this.dropVy = 0.55;
    this.flapAngle = 0.95;
    if (code) {
      this.spinningCoilCode = code;
      this.coilSpinTimer = 0.65;
    }
    this.scene.add(this.dropMesh);
  }

  public tryServeFrontCustomer(code: SlotCode): ServeResult {
    const front = this.customers.find((c) => c.stage === 'queue' || c.stage === 'entering');
    if (!front || front.wantCode !== code) {
      return {
        servedCustomer: false,
        tipCents: 0,
        wantCode: front?.wantCode ?? null,
        isVip: false,
        isAlien: false,
        archetype: null,
      };
    }

    const baseTipDollars = 0.5 + (front.patience / 100) * 0.75;
    const chillerMult = this.upgrades.chiller ? 1.25 : 1.0;
    const cleanMult = this.cleanliness >= 80 ? 1.15 : this.cleanliness >= 45 ? 1.0 : 0.75;
    const vipBonusCents = this.upgrades.vipSign ? 40 : 0;
    const rawTip = Math.round(baseTipDollars * 100 * chillerMult * cleanMult) + vipBonusCents;
    const tipCents = front.isAlien ? rawTip * 3 : front.isVip ? rawTip * 2 : rawTip;

    front.stage = 'happy_hop';
    front.happy = true;
    front.happyTimer = 0.85;
    front.rig.currentMood = 'happy';
    drawBubbleCanvas(
      front.bubbleCanvas,
      front.isAlien ? 'ZORP! THANKS!' : 'THANKS!',
      front.isAlien ? '#7ed957' : '#4ade80',
      100,
      true,
      front.isVip || front.isAlien
    );
    front.bubbleTex.needsUpdate = true;
    this.emitSnapshot(true);

    return {
      servedCustomer: true,
      tipCents,
      wantCode: code,
      isVip: front.isVip,
      isAlien: front.isAlien,
      archetype: front.archetype,
    };
  }

  private spawnCustomerFromCitizen(citizen: CitizenRecord): void {
    const existing = this.customers.find((c) => c.citizenId === citizen.id);
    if (existing) return;
    const activeCount = this.customers.filter((c) => c.stage === 'entering' || c.stage === 'queue').length;
    if (activeCount >= 5 && !citizen.isAlien) {
      this.citySim.finishVendingVisit(citizen.id);
      return;
    }
    const wantCode = citizen.wantShopCode ?? SLOT_CODES[Math.floor(Math.random() * SLOT_CODES.length)];
    const item = getItemByCode(wantCode);
    const isVip = citizen.isVip;
    const isAlien = citizen.isAlien;

    const rig = buildChibiCharacter(citizen.archetype, this.shadowTex, {
      scale: isAlien ? 1.28 : isVip ? 1.28 : 1.2,
    });
    // Walk through the open storefront glass doorway!
    rig.root.position.set(0.2 + (Math.random() - 0.5) * 0.6, 0, 8.6);
    rig.root.traverse((child) => {
      child.userData.interactive = 'customer';
    });
    this.scene.add(rig.root);

    const bubbleCanvas = document.createElement('canvas');
    bubbleCanvas.width = 256;
    bubbleCanvas.height = 128;
    drawBubbleCanvas(
      bubbleCanvas,
      isAlien ? `UFO · ${item.name}` : item.name,
      isAlien ? '#7ed957' : item.accentHex,
      100,
      false,
      isVip || isAlien
    );
    const bubbleTex = new THREE.CanvasTexture(bubbleCanvas);
    bubbleTex.colorSpace = THREE.SRGBColorSpace;
    const bubbleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbleTex, transparent: true }));
    bubbleSprite.scale.set(1.78, 0.89, 1);
    bubbleSprite.position.set(0, isAlien ? 2.85 : 2.65, 0);
    rig.root.add(bubbleSprite);

    this.customers.push({
      citizenId: citizen.id,
      rig,
      bubbleSprite,
      bubbleCanvas,
      bubbleTex,
      wantCode,
      isVip,
      isAlien,
      archetype: citizen.archetype,
      patience: 100,
      lastBubbleStep: 20,
      stage: 'entering',
      happy: false,
      happyTimer: 0,
    });
  }

  private emitSnapshot(force = false): void {
    const now = performance.now();
    const active = this.customers.filter((c) => c.stage === 'entering' || c.stage === 'queue');
    const front = active[0] ?? null;
    const proximity = this.getProximity();
    const frontCode = front?.wantCode ?? null;
    const frontIsVip = front?.isVip ?? false;
    const frontIsAlien = front?.isAlien ?? false;
    const frontArchetype = front?.archetype ?? null;
    const queueCount = active.length;
    const litterCount = this.litters.length;
    const currentPlace = this.getCurrentPlace();

    const changed =
      force ||
      proximity !== this.lastProximity ||
      frontCode !== this.lastFrontCode ||
      frontIsVip !== this.lastFrontVip ||
      frontIsAlien !== this.lastFrontAlien ||
      frontArchetype !== this.lastFrontArchetype ||
      queueCount !== this.lastQueueCount ||
      litterCount !== this.lastLitterCount ||
      currentPlace !== this.lastPlace ||
      now - this.lastSnapshotTime > 320;

    if (!changed) return;

    this.lastSnapshotTime = now;
    this.lastProximity = proximity;
    this.lastFrontCode = frontCode;
    this.lastFrontVip = frontIsVip;
    this.lastFrontAlien = frontIsAlien;
    this.lastFrontArchetype = frontArchetype;
    this.lastQueueCount = queueCount;
    this.lastLitterCount = litterCount;
    this.lastPlace = currentPlace;

    this.callbacks.onSnapshot({
      queueCount,
      frontWantCode: frontCode,
      frontIsVip,
      frontIsAlien,
      frontArchetype,
      frontPatience: front ? Math.round(front.patience) : 0,
      proximity,
      aimTarget: this.lastAimTarget,
      aimPlaceId: currentPlace,
      aimHomeId: this.lastAimHomeId,
      currentHomeId: this.currentHomeId,
      mysteryCrateActive: this.mysteryCrateActive,
      litterCount,
      currentPlace,
      workerStatus: { ...this.workerStatus },
      citySim: this.citySim.getSnapshot(),
    });
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
          else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback
    }
    this.frameId = window.setTimeout(cb, 80);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = window.requestAnimationFrame(this.tick);
  }

  private updateBlinkAndBreath(rig: ChibiRig, nowSec: number, _dt: number, baseMood: string): void {
    rig.torsoGroup.position.y = Math.sin(nowSec * 2.4 + rig.bobPhase) * 0.022;
    if (baseMood === 'angry') {
      rig.headGroup.rotation.z = Math.sin(nowSec * 10) * 0.06;
    } else if (rig.isAlien) {
      rig.headGroup.rotation.z = Math.sin(nowSec * 2.2) * 0.08;
    } else {
      rig.headGroup.rotation.z = 0;
    }
  }

  private updateWorkers(nowMs: number, nowSec: number, dt: number): void {
    // 1. SAM (Sales Clerk) — actively walks from counter to machine keypad to serve customers!
    if (this.clerkNpc) {
      const active = this.staffLevels.clerk > 0 && this.staffEnabled.clerk;
      const interval = this.staffLevels.clerk === 1 ? 6.5 : this.staffLevels.clerk === 2 ? 4.4 : 2.8;
      this.updateBlinkAndBreath(this.clerkNpc, nowSec, dt, active ? 'happy' : 'neutral');

      if (!active) {
        this.workerStatus.clerk = 'Paused';
        moveRigToward(this.clerkNpc, 1.6, -1.1, 2.2, dt, nowMs);
      } else if (this.clerkPhase === 'idle') {
        this.clerkTimer -= dt;
        const front = this.customers.find((c) => c.stage === 'queue');
        if (front && this.clerkTimer <= 0) {
          this.clerkPhase = 'to_machine';
          this.workerStatus.clerk = `Walking to serve ${front.wantCode}`;
        } else {
          this.workerStatus.clerk = front ? 'Preparing order' : 'At register';
          moveRigToward(this.clerkNpc, 1.6 + Math.sin(nowSec * 0.7) * 0.5, -1.05, 1.8, dt, nowMs);
        }
      } else if (this.clerkPhase === 'to_machine') {
        const arrived = moveRigToward(this.clerkNpc, -3.1, -0.35, 3.8, dt, nowMs);
        if (arrived) {
          this.clerkPhase = 'operating';
          this.clerkTimer = 0.9;
          this.clerkNpc.root.rotation.y = -Math.PI * 0.8;
        }
      } else if (this.clerkPhase === 'operating') {
        this.clerkTimer -= dt;
        this.clerkNpc.armR.rotation.x = -1.6 + Math.sin(nowSec * 14) * 0.25;
        if (this.clerkTimer <= 0) {
          const want = this.getFrontCustomerWant();
          const served = want ? this.callbacks.onWorkerServe?.(want) ?? false : false;
          this.workerStatus.clerk = served ? `Served ${want}!` : 'Checking stock';
          this.clerkPhase = 'to_counter';
          this.clerkTimer = interval;
        }
      } else if (this.clerkPhase === 'to_counter') {
        const arrived = moveRigToward(this.clerkNpc, 1.6, -1.05, 3.6, dt, nowMs);
        if (arrived) {
          this.clerkPhase = 'idle';
        }
      }
    }

    // 2. MAYA (Custodian) — patrols floor with broom, sweeps up litter & tosses into bin!
    if (this.cleanerNpc) {
      const active = this.staffLevels.cleaner > 0 && this.staffEnabled.cleaner;
      this.updateBlinkAndBreath(this.cleanerNpc, nowSec, dt, active ? 'happy' : 'neutral');

      if (!active) {
        this.workerStatus.cleaner = 'Paused';
      } else if (this.cleanerPhase === 'patrol') {
        if (this.litters.length > 0) {
          const target = this.litters[0];
          this.cleanerTargetId = target.id;
          this.cleanerPhase = 'to_litter';
          this.workerStatus.cleaner = 'Walking to cup';
        } else {
          this.workerStatus.cleaner = 'Patrolling floor';
          const waypoints: [number, number][] = [
            [-2.2, 2.2],
            [3.2, 2.8],
            [1.6, 5.2],
            [-3.5, 4.6],
          ];
          const [wx, wz] = waypoints[this.cleanerPatrolIdx % waypoints.length];
          if (moveRigToward(this.cleanerNpc, wx, wz, 2.4, dt, nowMs)) {
            this.cleanerPatrolIdx += 1;
          }
          // Gentle sweeping sway while patrolling
          this.cleanerNpc.armR.rotation.x = -0.3 + Math.sin(nowSec * 6) * 0.25;
        }
      } else if (this.cleanerPhase === 'to_litter') {
        const litter = this.litters.find((l) => l.id === this.cleanerTargetId);
        if (!litter) {
          this.cleanerPhase = 'patrol';
        } else if (moveRigToward(this.cleanerNpc, litter.mesh.position.x, litter.mesh.position.z + 0.4, 3.8, dt, nowMs)) {
          this.cleanerPhase = 'sweeping';
          this.cleanerTimer = 1.05;
          this.workerStatus.cleaner = 'Sweeping up cup';
        }
      } else if (this.cleanerPhase === 'sweeping') {
        this.cleanerTimer -= dt;
        this.cleanerNpc.armR.rotation.z = Math.sin(nowSec * 16) * 0.45;
        this.cleanerNpc.armR.rotation.x = -0.65;
        if (this.cleanerTimer <= 0) {
          this.cleanerNpc.armR.rotation.z = 0;
          if (this.cleanerTargetId) {
            this.callbacks.onWorkerClean?.(this.cleanerTargetId);
          }
          this.cleanerTargetId = null;
          this.cleanerPhase = 'to_bin';
          this.workerStatus.cleaner = 'Tossing in bin';
        }
      } else if (this.cleanerPhase === 'to_bin') {
        if (moveRigToward(this.cleanerNpc, this.storefront.binPos.x + 0.45, this.storefront.binPos.z + 0.75, 3.6, dt, nowMs)) {
          this.cleanerPhase = 'patrol';
        }
      }
    }

    // 3. LEO (Stock Runner) — picks up wooden box at crate, carries to machine, loads shelves!
    if (this.runnerNpc) {
      const active = this.staffLevels.runner > 0 && this.staffEnabled.runner;
      const interval = this.staffLevels.runner === 1 ? 8.0 : this.staffLevels.runner === 2 ? 5.6 : 3.6;
      this.updateBlinkAndBreath(this.runnerNpc, nowSec, dt, active ? 'neutral' : 'neutral');

      if (!active) {
        this.workerStatus.runner = 'Paused';
        if (this.runnerNpc.carryBox) this.runnerNpc.carryBox.visible = false;
      } else if (this.runnerPhase === 'idle_crate') {
        this.runnerTimer -= dt;
        if (this.runnerNpc.carryBox) this.runnerNpc.carryBox.visible = false;
        moveRigToward(this.runnerNpc, 4.9, -0.3, 2.2, dt, nowMs);
        this.workerStatus.runner = 'Checking crate';
        if (this.runnerTimer <= 0) {
          this.runnerPhase = 'to_machine';
          if (this.runnerNpc.carryBox) this.runnerNpc.carryBox.visible = true;
          this.workerStatus.runner = 'Carrying stock box';
        }
      } else if (this.runnerPhase === 'to_machine') {
        this.runnerNpc.armL.rotation.x = -0.95;
        this.runnerNpc.armR.rotation.x = -0.95;
        if (moveRigToward(this.runnerNpc, -2.9, 0.25, 3.0, dt, nowMs)) {
          this.runnerPhase = 'loading';
          this.runnerTimer = 1.05;
          this.runnerNpc.root.rotation.y = -Math.PI * 0.72;
          this.workerStatus.runner = 'Loading vending shelf';
        }
      } else if (this.runnerPhase === 'loading') {
        this.runnerTimer -= dt;
        this.runnerNpc.armL.rotation.x = -1.3 + Math.sin(nowSec * 12) * 0.2;
        this.runnerNpc.armR.rotation.x = -1.3 - Math.sin(nowSec * 12) * 0.2;
        if (this.runnerTimer <= 0) {
          if (this.runnerNpc.carryBox) this.runnerNpc.carryBox.visible = false;
          const restocked = this.callbacks.onWorkerRestock?.();
          this.workerStatus.runner = restocked ? `Loaded ${restocked}!` : 'Returned wholesale bonus';
          this.runnerPhase = 'to_crate';
          this.runnerTimer = interval;
        }
      } else if (this.runnerPhase === 'to_crate') {
        if (moveRigToward(this.runnerNpc, 4.9, -0.3, 3.4, dt, nowMs)) {
          this.runnerPhase = 'idle_crate';
        }
      }
    }

    // 4. ZOE (Street Promoter) — walks out glass doorway onto city sidewalk waving flyers & inviting VIPs!
    if (this.hostNpc) {
      const active = this.staffLevels.host > 0 && this.staffEnabled.host;
      const interval = this.staffLevels.host === 1 ? 11.0 : this.staffLevels.host === 2 ? 7.8 : 5.2;
      this.updateBlinkAndBreath(this.hostNpc, nowSec, dt, active ? 'happy' : 'neutral');

      if (!active) {
        this.workerStatus.host = 'Paused';
      } else if (this.hostPhase === 'to_door') {
        this.workerStatus.host = 'Heading to entrance';
        if (moveRigToward(this.hostNpc, 0.9, 9.6, 2.8, dt, nowMs)) {
          this.hostPhase = 'waving';
          this.hostTimer = 2.6;
          this.hostNpc.root.rotation.y = 0;
        }
      } else if (this.hostPhase === 'waving') {
        this.hostTimer -= dt;
        this.hostNpc.armR.rotation.x = -2.2 + Math.sin(nowSec * 10) * 0.35;
        this.workerStatus.host = 'Promoting on street';
        if (this.hostTimer <= 0) {
          this.callbacks.onWorkerPromo?.();
          this.hostPhase = 'to_sidewalk';
          this.hostTimer = interval;
        }
      } else if (this.hostPhase === 'to_sidewalk') {
        this.workerStatus.host = 'Greeting passersby';
        const returned = moveRigToward(this.hostNpc, 0.2, 6.2, 2.5, dt, nowMs);
        if (returned) {
          this.hostNpc.root.rotation.y = Math.sin(nowSec * 1.6) * 0.4;
          this.hostTimer -= dt;
          if (this.hostTimer <= 0) this.hostPhase = 'to_door';
        }
      }
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const nowSec = now * 0.001;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.prevTime) / 1000));
    this.prevTime = now;

    // Smooth lighting transitions
    const lcfg = LIGHTING_PRESETS[this.lightingPreset];
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(_targetBg, 1 - Math.exp(-4 * dt));
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(this.scene.background);
        this.scene.fog.density = THREE.MathUtils.damp(this.scene.fog.density, lcfg.fogDensity, 4, dt);
      }
    }
    this.hemiFill.color.lerp(_targetHemiSky, 1 - Math.exp(-4 * dt));
    this.hemiFill.groundColor.lerp(_targetHemiGround, 1 - Math.exp(-4 * dt));
    this.hemiFill.intensity = THREE.MathUtils.damp(this.hemiFill.intensity, lcfg.hemiInt, 4, dt);
    this.keyLight.color.lerp(_targetKeyColor, 1 - Math.exp(-4 * dt));
    this.keyLight.intensity = THREE.MathUtils.damp(this.keyLight.intensity, lcfg.keyInt, 4, dt);
    this.neonFill.intensity = THREE.MathUtils.damp(
      this.neonFill.intensity,
      lcfg.neonInt * (this.upgrades.chiller ? 1.2 : 1.0),
      4,
      dt
    );
    this.warmPool.intensity = THREE.MathUtils.damp(this.warmPool.intensity, lcfg.warmInt, 4, dt);

    // Move outdoor city vehicles continuously across the expanded avenue!
    this.city.cars.forEach((car) => {
      car.group.position.x += car.dir * car.speed * dt;
      if (car.dir === 1 && car.group.position.x > 49) car.group.position.x = -46;
      if (car.dir === -1 && car.group.position.x < -46) car.group.position.x = 49;
    });

    // Player movement & keyboard turn
    if (this.input.turnLeft) this.yaw += 1.9 * dt;
    if (this.input.turnRight) this.yaw -= 1.9 * dt;

    const rawR = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    const rawF = (this.input.up ? 1 : 0) - (this.input.down ? 1 : 0);
    let moving = false;

    if (rawR !== 0 || rawF !== 0) {
      moving = true;
      const len = Math.hypot(rawR, rawF);
      const nr = rawR / len;
      const nf = rawF / len;

      let vx = nr;
      let vz = -nf;
      if (this.camMode === 'first') {
        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        vx = -sinY * nf + cosY * nr;
        vz = -cosY * nf - sinY * nr;
      }

      const prevX = this.player.root.position.x;
      const prevZ = this.player.root.position.z;
      const walkSpeed = this.input.sprint ? 9.6 : 6.2;
      let nextX = prevX + vx * walkSpeed * dt;
      let nextZ = prevZ + vz * walkSpeed * dt;

      if (this.currentHomeId) {
        const anchor = this.homeInteriors.anchorsByHome[this.currentHomeId];
        if (anchor) {
          const hw = anchor.theme.roomW / 2 - 0.7;
          const hd = anchor.theme.roomD / 2 - 0.7;
          nextX = THREE.MathUtils.clamp(nextX, anchor.theme.originX - hw, anchor.theme.originX + hw);
          nextZ = THREE.MathUtils.clamp(nextZ, anchor.theme.originZ - hd, anchor.theme.originZ + hd);
        }
      } else {
        nextX = THREE.MathUtils.clamp(nextX, -41, 41);
        nextZ = THREE.MathUtils.clamp(nextZ, -0.4, 32.5);

        // Solid storefront wall collision around front glass wall (open entrance: x = -2.1..2.5)
        const inWallSpanX = nextX > -10.8 && nextX < 10.8;
        const inDoorGap = nextX >= -2.1 && nextX <= 2.5;
        if (inWallSpanX && !inDoorGap) {
          const wasInside = prevZ <= 7.85;
          const wasOutside = prevZ >= 8.55;
          if (wasInside && nextZ > 7.85) nextZ = 7.85;
          else if (wasOutside && nextZ < 8.55) nextZ = 8.55;
          else if (!wasInside && !wasOutside) nextZ = prevZ < 8.2 ? 7.85 : 8.55;
        }

        // Prevent clipping straight through left/right shop side walls
        const insideShopZ = nextZ > -3.6 && nextZ < 8.3;
        if (insideShopZ) {
          if (prevX <= 10.3 && nextX > 10.3) nextX = 10.3;
          else if (prevX >= 11.3 && nextX < 11.3) nextX = 11.3;
          if (prevX >= -10.3 && nextX < -10.3) nextX = -10.3;
          else if (prevX <= -11.3 && nextX > -11.3) nextX = -11.3;
        }
      }

      this.player.root.position.x = nextX;
      this.player.root.position.z = nextZ;
      if (this.camMode !== 'first') this.player.root.rotation.y = Math.atan2(vx, vz);

      const strideFreq = this.input.sprint ? 0.019 : 0.013;
      const stride = Math.sin(now * strideFreq) * (this.input.sprint ? 0.72 : 0.56);
      this.player.legL.rotation.x = stride;
      this.player.legR.rotation.x = -stride;
      this.player.armL.rotation.x = -stride * 0.7;
      this.player.armR.rotation.x = stride * 0.7;
    } else {
      this.player.legL.rotation.x = THREE.MathUtils.damp(this.player.legL.rotation.x, 0, 12, dt);
      this.player.legR.rotation.x = THREE.MathUtils.damp(this.player.legR.rotation.x, 0, 12, dt);
      this.player.armL.rotation.x = THREE.MathUtils.damp(this.player.armL.rotation.x, 0, 12, dt);
      this.player.armR.rotation.x = THREE.MathUtils.damp(this.player.armR.rotation.x, 0, 12, dt);
    }

    // Wave/Dance emote animation on player avatar
    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      const t = (1.4 - this.emoteTimer) * 9.5;
      this.player.root.position.y = Math.abs(Math.sin(t)) * 0.34;
      this.player.armR.rotation.x = -2.6 + Math.sin(t * 2) * 0.45;
      this.player.armL.rotation.x = -1.6 + Math.cos(t * 2) * 0.35;
    } else if (this.player.root.position.y !== 0) {
      this.player.root.position.y = 0;
    }

    // Mystery Crate drop timer & spin glow animation
    if (!this.mysteryCrateActive) {
      this.mysteryCrateTimer -= dt;
      if (this.mysteryCrateTimer <= 0) {
        this.spawnMysteryCrate();
      }
    } else {
      this.mysteryCrateBox.rotation.y += 1.45 * dt;
      this.mysteryCrateBox.position.y = Math.sin(nowSec * 3.2) * 0.14;
      const beamMat = this.mysteryCrateBeam.material as THREE.MeshBasicMaterial;
      beamMat.opacity = 0.14 + Math.sin(nowSec * 4.0) * 0.06;
    }

    // Advance interconnected City Simulation (schedules, homes, occupations, transit arrivals/departures!)
    this.citySim.tick(dt);
    const shopIsOpen = this.citySim.isBuildingOpen('shop');
    this.storefront.setShopOpenState(shopIsOpen);
    CITY_BUILDINGS.forEach((b) => {
      if (b.id !== 'shop') this.city.setBuildingOpenState(b.id, this.citySim.isBuildingOpen(b.id));
    });

    if (this.alienPortalTimer > 0) this.alienPortalTimer -= dt;
    const simSnap = this.citySim.getSnapshot();
    const alienActive = this.alienPortalTimer > 0 || simSnap.population.aliensActive > 0;
    this.city.updateCityVisuals(nowSec, alienActive);

    // Sync persistent 3D Chibi & HD Voxel rigs with live CitySimulation citizen records (including HOME INTERIORS!)
    const seenIds = new Set<string>();
    const homeSlotCounters: Record<string, number> = {};
    for (const c of simSnap.citizens) {
      seenIds.add(c.id);
      let rig = this.citizenRigs.get(c.id);
      if (!rig) {
        rig = buildChibiCharacter(c.archetype, this.shadowTex, { scale: c.isAlien ? 1.24 : 1.18 });
        rig.root.position.set(c.x, 0, c.z);
        this.scene.add(rig.root);
        this.citizenRigs.set(c.id, rig);
      }

      const isHomeResident = (c.state === 'at_home' || c.state === 'sleeping') && !!c.homeId;
      if (isHomeResident && c.homeId) {
        const anchor = this.homeInteriors.anchorsByHome[c.homeId];
        if (anchor) {
          const slotIdx = homeSlotCounters[c.homeId] ?? 0;
          homeSlotCounters[c.homeId] = slotIdx + 1;
          rig.root.visible = true;
          if (c.state === 'sleeping') {
            const bed = anchor.bedSlots[slotIdx % anchor.bedSlots.length];
            // Offset toward +Z foot of bed so rotating -PI/2 around feet lays head cleanly on pillows
            rig.root.position.set(bed.x, 0.85, bed.z + 0.9);
            rig.root.rotation.set(-Math.PI / 2, 0, 0);
            rig.legL.rotation.x = 0;
            rig.legR.rotation.x = 0;
            rig.armL.rotation.x = 0;
            rig.armR.rotation.x = 0;
          } else {
            const spot = anchor.daySlots[slotIdx % anchor.daySlots.length];
            rig.root.position.set(spot.x, 0, spot.z);
            rig.root.rotation.set(0, spot.rotY + Math.sin(nowSec * 0.4 + rig.bobPhase) * 0.15, 0);
            rig.legL.rotation.x = 0;
            rig.legR.rotation.x = 0;
            this.updateBlinkAndBreath(rig, nowSec, dt, 'neutral');
          }
          continue;
        }
      }

      const shouldShow = !c.insideBuilding;
      rig.root.visible = shouldShow;
      rig.root.rotation.x = 0;
      rig.root.rotation.z = 0;
      if (shouldShow) {
        // Snap cleanly if transitioning out of a far-away home interior so stride angle doesn't glitch
        if (rig.root.position.z < -15) {
          rig.root.position.set(c.x, 0, c.z);
        }
        const dx = c.x - rig.root.position.x;
        const dz = c.z - rig.root.position.z;
        const moved = Math.hypot(dx, dz);
        rig.root.position.set(c.x, 0, c.z);
        if (moved > 0.008) {
          rig.root.rotation.y = Math.atan2(dx, dz);
          const stride = Math.sin(now * 0.012 + rig.bobPhase) * 0.5;
          rig.legL.rotation.x = stride;
          rig.legR.rotation.x = -stride;
          rig.armL.rotation.x = -stride * 0.65;
          rig.armR.rotation.x = stride * 0.65;
        } else {
          rig.legL.rotation.x = THREE.MathUtils.damp(rig.legL.rotation.x, 0, 10, dt);
          rig.legR.rotation.x = THREE.MathUtils.damp(rig.legR.rotation.x, 0, 10, dt);
          if (c.occupation === 'construction_worker') {
            rig.armR.rotation.x = -1.4 + Math.sin(nowSec * 6) * 0.35;
          }
        }
        this.updateBlinkAndBreath(rig, nowSec, dt, c.isAlien ? 'vip' : 'neutral');
      }
    }
    // Remove rigs for citizens who permanently departed via Transit Hub or Aliens beamed back up
    for (const [id, rig] of this.citizenRigs.entries()) {
      if (!seenIds.has(id)) {
        this.scene.remove(rig.root);
        disposeChibiRig(rig);
        this.citizenRigs.delete(id);
      }
    }

    // REAL WORKING CREW AI (pause service gracefully when CoinDrop Vending Shop is CLOSED!)
    if (shopIsOpen) {
      this.updateWorkers(now, nowSec, dt);
    } else {
      if (this.clerkNpc) {
        this.workerStatus.clerk = 'Shift ended (Closed)';
        moveRigToward(this.clerkNpc, 0.4, 7.6, 2.2, dt, now);
      }
      if (this.cleanerNpc) {
        this.workerStatus.cleaner = 'Shift ended (Closed)';
        moveRigToward(this.cleanerNpc, -1.6, 7.6, 2.2, dt, now);
      }
      if (this.runnerNpc) {
        this.workerStatus.runner = 'Shift ended (Closed)';
        if (this.runnerNpc.carryBox) this.runnerNpc.carryBox.visible = false;
        moveRigToward(this.runnerNpc, 1.8, 7.6, 2.2, dt, now);
      }
      if (this.hostNpc) {
        this.workerStatus.host = 'Shift ended (Closed)';
        moveRigToward(this.hostNpc, 0.2, 6.2, 2.2, dt, now);
      }
      // Customers still inside finish up and exit through doorway when closed
      this.customers.forEach((c) => {
        if (c.stage === 'entering' || c.stage === 'queue') {
          c.stage = 'leaving_to_door';
          c.rig.currentMood = 'neutral';
        }
      });
    }

    // Litter spawner (only during open shop hours!)
    if (shopIsOpen) {
      this.litterTimer -= dt;
      if (this.litterTimer <= 0) {
        this.litterTimer = 20 + Math.random() * 14;
        this.spawnLitter();
      }
    }

    const baseDrain = this.upgrades.patienceBox ? 2.4 : 3.7;
    const hostFactor = 1 - Math.min(0.45, this.staffLevels.host * 0.14);
    const drainRate = baseDrain * hostFactor;

    let queueIdx = 0;
    for (let i = 0; i < this.customers.length; i++) {
      const c = this.customers[i];

      if (c.stage === 'entering') {
        const throughDoor = moveRigToward(c.rig, 0.2, 5.2, 3.1, dt, now);
        if (throughDoor) c.stage = 'queue';
        this.updateBlinkAndBreath(c.rig, nowSec, dt, c.isVip ? 'vip' : 'neutral');
        continue;
      }

      if (c.stage === 'happy_hop') {
        c.happyTimer -= dt;
        c.rig.root.position.y = Math.abs(Math.sin(c.happyTimer * 10)) * 0.28;
        c.rig.armR.rotation.x = -2.4 + Math.sin(c.happyTimer * 18) * 0.35;
        c.rig.armL.rotation.x = -0.3;
        this.updateBlinkAndBreath(c.rig, nowSec, dt, 'happy');
        if (c.happyTimer <= 0) {
          c.rig.root.position.y = 0;
          c.stage = 'leaving_to_door';
        }
        continue;
      }

      if (c.stage === 'leaving_to_door') {
        if (moveRigToward(c.rig, 0.2, 8.2, 3.2, dt, now)) {
          c.stage = 'leaving_street';
        }
        this.updateBlinkAndBreath(c.rig, nowSec, dt, c.happy ? 'happy' : 'angry');
        continue;
      }

      if (c.stage === 'leaving_street') {
        moveRigToward(c.rig, -6.5, 11.4, 3.4, dt, now);
        this.updateBlinkAndBreath(c.rig, nowSec, dt, c.happy ? 'happy' : 'angry');
        continue;
      }

      // Queue stage (lined up inside storefront facing player/machine!)
      const targetX = -1.2 + queueIdx * 1.9;
      const targetZ = 0.35;
      queueIdx += 1;

      const arrived = moveRigToward(c.rig, targetX, targetZ, 2.7, dt, now);
      if (arrived) {
        const angleToPlayer = Math.atan2(
          this.player.root.position.x - c.rig.root.position.x,
          this.player.root.position.z - c.rig.root.position.z
        );
        c.rig.root.rotation.y = THREE.MathUtils.damp(
          c.rig.root.rotation.y,
          THREE.MathUtils.clamp(angleToPlayer * 0.55, -0.85, 0.85),
          6,
          dt
        );
        c.rig.headGroup.rotation.y = THREE.MathUtils.damp(
          c.rig.headGroup.rotation.y,
          THREE.MathUtils.clamp(angleToPlayer * 0.32, -0.45, 0.45),
          6,
          dt
        );
        if (c.patience < 40) {
          c.rig.armR.rotation.x = Math.sin(nowSec * 9) * 0.25 - 0.3;
          c.rig.legR.rotation.x = Math.abs(Math.sin(nowSec * 12)) * 0.22;
        }
      }

      if (queueIdx === 1) {
        c.patience = Math.max(0, c.patience - dt * drainRate);
        const mood = c.patience < 35 ? 'angry' : c.isVip || c.isAlien ? 'vip' : 'neutral';
        this.updateBlinkAndBreath(c.rig, nowSec, dt, mood);
        const step = Math.floor(c.patience / 5);
        if (step !== c.lastBubbleStep) {
          c.lastBubbleStep = step;
          const item = getItemByCode(c.wantCode);
          drawBubbleCanvas(
            c.bubbleCanvas,
            c.isAlien ? `UFO · ${item.name}` : item.name,
            c.isAlien ? '#7ed957' : item.accentHex,
            c.patience,
            false,
            c.isVip || c.isAlien
          );
          c.bubbleTex.needsUpdate = true;
        }
        if (c.patience <= 0) {
          c.stage = 'leaving_to_door';
          c.rig.currentMood = 'angry';
          this.callbacks.onCustomerLeft();
        }
      } else {
        this.updateBlinkAndBreath(c.rig, nowSec, dt, c.isVip || c.isAlien ? 'vip' : 'neutral');
      }
    }

    // Hand customers who walk out the doorway back to their persistent CitySimulation entity!
    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      if (c.stage === 'leaving_street' && c.rig.root.position.x < -1.0) {
        if (c.citizenId) this.citySim.finishVendingVisit(c.citizenId);
        this.scene.remove(c.rig.root);
        c.bubbleTex.dispose();
        (c.bubbleSprite.material as THREE.Material).dispose();
        disposeChibiRig(c.rig);
        this.customers.splice(i, 1);
      }
    }

    // Coil spin
    if (this.spinningCoilCode && this.coilSpinTimer > 0) {
      this.coilSpinTimer -= dt;
      this.machine.coilMeshes[this.spinningCoilCode].forEach((coil) => {
        coil.rotation.z += 12 * dt;
      });
      if (this.coilSpinTimer <= 0) this.spinningCoilCode = null;
    }

    // Floating popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life += dt;
      p.sprite.position.y += 1.05 * dt;
      const mat = p.sprite.material as THREE.SpriteMaterial;
      mat.opacity = Math.max(0, 1 - p.life / p.maxLife);
      if (p.life >= p.maxLife) {
        this.scene.remove(p.sprite);
        p.tex.dispose();
        mat.dispose();
        this.popups.splice(i, 1);
      }
    }

    // Physics drop & chute flap
    if (this.flapAngle > 0.005) {
      this.flapAngle = THREE.MathUtils.damp(this.flapAngle, 0, 8, dt);
      this.machine.chuteDoor.rotation.x = -this.flapAngle;
    } else if (this.machine.chuteDoor.rotation.x !== 0) {
      this.machine.chuteDoor.rotation.x = 0;
    }

    if (this.dropMesh) {
      this.dropMesh.position.y -= this.dropVy * dt;
      this.dropVy += 9.8 * dt;
      this.dropMesh.rotation.z += 5.2 * dt;
      if (this.dropMesh.position.y <= 0.35) {
        this.scene.remove(this.dropMesh);
        this.dropMesh.geometry.dispose();
        (this.dropMesh.material as THREE.Material).dispose();
        this.dropMesh = null;
      }
    }

    // Camera modes
    if (this.camMode === 'first') {
      const bobY = moving ? Math.sin(nowSec * 11) * 0.065 : Math.sin(nowSec * 1.8) * 0.012;
      this.camera.position.set(this.player.root.position.x, 2.08 + bobY, this.player.root.position.z);
      _euler.set(this.pitch, this.yaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(_euler);

      if (now - this.lastAimCheck > 115) {
        this.lastAimCheck = now;
        const aim = this.raycastAt(_centerNdc);
        const nextAim = aim?.target ?? null;
        if (nextAim !== this.lastAimTarget) {
          this.lastAimTarget = nextAim;
          this.emitSnapshot(true);
        }
      }
    } else {
      if (this.lastAimTarget !== null) this.lastAimTarget = null;
      if (this.currentHomeId) {
        const anchor = this.homeInteriors.anchorsByHome[this.currentHomeId];
        if (anchor) {
          const ox = anchor.theme.originX;
          const oz = anchor.theme.originZ;
          if (this.camMode === 'follow') {
            _targetCamPos.set(
              THREE.MathUtils.clamp(this.player.root.position.x, ox - 4.2, ox + 4.2),
              3.2,
              THREE.MathUtils.clamp(this.player.root.position.z + 4.4, oz - 3.6, oz + 4.8)
            );
            _targetLookAt.set(this.player.root.position.x, 1.35, this.player.root.position.z - 1.6);
          } else {
            _targetCamPos.set(ox, 4.3, oz + 4.9);
            _targetLookAt.set(ox, 1.2, oz - 0.8);
          }
        }
      } else if (this.camMode === 'follow') {
        _targetCamPos.set(this.player.root.position.x, 4.2, this.player.root.position.z + 6.5);
        _targetLookAt.set(this.player.root.position.x, 1.5, this.player.root.position.z - 2.2);
      } else {
        _targetCamPos.set(0, 5.2, 12.6);
        _targetLookAt.set(0, 1.6, -0.6);
      }
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 5, dt);
      _currentLookAt.x = THREE.MathUtils.damp(_currentLookAt.x, _targetLookAt.x, 5, dt);
      _currentLookAt.y = THREE.MathUtils.damp(_currentLookAt.y, _targetLookAt.y, 5, dt);
      _currentLookAt.z = THREE.MathUtils.damp(_currentLookAt.z, _targetLookAt.z, 5, dt);
      this.camera.lookAt(_currentLookAt);
    }

    this.renderer.render(this.scene, this.camera);
    this.emitSnapshot(false);
    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointercancel', this.handlePointerUp);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material?.dispose();
      }
    });
    this.customers.forEach((c) => {
      c.bubbleTex.dispose();
      (c.bubbleSprite.material as THREE.Material).dispose();
      disposeChibiRig(c.rig);
    });
    this.citizenRigs.forEach((rig) => disposeChibiRig(rig));
    this.citizenRigs.clear();
    if (this.clerkNpc) disposeChibiRig(this.clerkNpc);
    if (this.cleanerNpc) disposeChibiRig(this.cleanerNpc);
    if (this.runnerNpc) disposeChibiRig(this.runnerNpc);
    if (this.hostNpc) disposeChibiRig(this.hostNpc);
    disposeChibiRig(this.player);
    this.popups.forEach((p) => {
      p.tex.dispose();
      (p.sprite.material as THREE.Material).dispose();
    });
    this.shadowTex.dispose();
    this.envTex.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) this.container.removeChild(dom);
  }
}
