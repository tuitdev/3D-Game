import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { CITY_OCCUPATIONS, CITY_BUILDINGS, CITY_ROAD_RECTS, DISTRICT_MAP, getBuildingDef, validateCityWorld } from '../data/citySimulation';
import { MIN_SPEND_BALANCE_CENTS, formatWholeDollars } from '../data/economyConfig';
import { getCityPlace, getItemByCode, SLOT_CODES } from '../data/inventory';
import { worldAssetRegistry } from '../data/worldAssetLibrary';
import { CitySimulation } from '../simulation/citySim';
import {
  BuildingDef,
  BuildingId,
  BuildingOverridePatch,
  CameraMode,
  CharacterArchetype,
  CitizenRecord,
  CityPlaceId,
  CityVehicleSpec,
  DistrictId,
  InteractiveTarget,
  LightingPreset,
  PersistedCitySim,
  PlacedWorldObject,
  PlayerAvatarConfig,
  PlayerShopSettings,
  ProximityZone,
  ShopScheduleMode,
  ShopSnapshot,
  SimSpeed,
  SlotCode,
  StaffId,
  WorldEditorSelectionItem,
  WorldEditorTool,
  WorldEditorUiSnapshot,
  WorldPerfMetrics,
  WorldValidationReport,
} from '../types/vending';
import { playDoorSound, playFootstepSound, updateSpatialAmbience } from '../utils/audio';
import { LoadedInteriorSession, UniversalInteriorManager } from './buildingInteriors';
import { buildChibiCharacter, ChibiRig, disposeChibiRig } from './characters';
import { DEFAULT_MY_CHARACTER } from './customAvatar';
import { buildHomeInteriors, HomeInteriorsHandle } from './homeInteriors';
import {
  buildLitterCup,
  buildRestockCrate,
  buildStorefront,
  buildVendingMachine,
  makeContactShadowTexture,
  StorefrontHandle,
  VendingMachineHandle,
} from './models';
import { drawBubbleCanvas } from './textures';
import { VOXEL_ARCHETYPES, VoxelArchetype } from './voxelCharacters';
import {
  CollidableAgent,
  CollisionStepMetrics,
  getSharedPhysicsEngine,
  stepCityPhysics,
} from './collisionPhysics';
import { buildMasterCityWorld, MasterCityWorldHandle } from './worldCityBuilder';
import { WorldCollisionIndex } from './worldCollision';
import type { ProjectedBalanceLabel } from '../components/CitizenBalanceOverlay';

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
  buildingId?: BuildingId;
  doorId?: string;
  citizenId?: string;
}

interface SceneCallbacks {
  onSnapshot: (snapshot: ShopSnapshot) => void;
  onCustomerLeft: () => void;
  onInteract3D?: (target: InteractiveTarget, meta?: InteractMeta) => void;
  onSelectCitizen?: (citizenId: string | null) => void;
  onPlacementComplete?: (result: { ok: boolean; message: string }) => void;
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
    fogDensity: 0.0042,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x64748b,
    hemiInt: 1.5,
    keyColor: 0xffffff,
    keyInt: 2.85,
    neonInt: 3.4,
    warmInt: 2.8,
  },
  sunset: {
    bg: 0x4c1d45,
    fogDensity: 0.0054,
    hemiSky: 0xfdba74,
    hemiGround: 0x2e1f2d,
    hemiInt: 1.1,
    keyColor: 0xffd7aa,
    keyInt: 2.55,
    neonInt: 6.8,
    warmInt: 6.4,
  },
  night: {
    bg: 0x090d16,
    fogDensity: 0.0062,
    hemiSky: 0x93c5fd,
    hemiGround: 0x1e293b,
    hemiInt: 0.9,
    keyColor: 0xfff7ed,
    keyInt: 2.3,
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
  private city: MasterCityWorldHandle;
  private collision: WorldCollisionIndex;
  private lastCollisionMetrics: CollisionStepMetrics = {
    charChecks: 0,
    vehChecks: 0,
    charSeparations: 0,
    vehCollisions: 0,
    pedContacts: 0,
    staticClamps: 0,
    tunnelPreventions: 0,
    stuckEscapes: 0,
    lastStepMs: 0,
    substepsExecuted: 0,
  };
  private interiorManager: UniversalInteriorManager;
  private activeInterior: LoadedInteriorSession | null = null;
  private homeInteriors: HomeInteriorsHandle;
  private currentHomeId: BuildingId | null = null;
  private currentBuildingId: BuildingId | null = null;
  private lastAimHomeId: BuildingId | null = null;
  private lastAimBuildingId: BuildingId | null = null;
  private playerFloorY = 0;
  private flyMode = false;
  private flyHeight = 0;
  private flyTargetLift = 0;
  private flyLanding = false;
  private flyRing: THREE.Group;
  private lastFlyMode = false;
  private lastFlyAlt = -1;
  private soundEnabled = true;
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
  private inactiveRigPool: ChibiRig[] = [];
  private rankedBuffer: { c: CitizenRecord; dSq: number; inHome: boolean }[] = [];
  private cachedActiveSlice: { c: CitizenRecord; inHome: boolean }[] = [];
  private lastRankedSortFrame = 0;
  private currentFrameCount = 0;
  private collidablesBuffer: CollidableAgent[] = [];
  private projectedLabelsBuffer: ProjectedBalanceLabel[] = [];
  private placedLabelCoords: { x: number; y: number }[] = [];
  private filteredLabelsBuffer: ProjectedBalanceLabel[] = [];
  private citizenPushVel = new Map<string, { vx: number; vz: number }>();
  private citizenVisualPos = new Map<string, { x: number; z: number }>();
  private playerPushVx = 0;
  private playerPushVz = 0;
  private selectedCitizenId: string | null = null;
  private followCitizenId: string | null = null;
  private controlledCitizenId: string | null = null;
  private placementBlueprintId: string | null = null;
  private placementDistrictId: DistrictId = 'commercial';
  private lastFollowCitizenId: string | null = null;
  private lastControlledCitizenId: string | null = null;
  private lastPlacementBlueprintId: string | null = null;
  private lastAimCitizenId: string | null = null;
  private balanceLabelsCb: ((labels: ProjectedBalanceLabel[]) => void) | null = null;
  private showBalanceLabels = true;
  private analogMoveX = 0;
  private analogMoveY = 0;
  private analogLookX = 0;
  private analogLookY = 0;
  private mouseSensitivity = 1.0;
  private touchSensitivity = 1.0;
  private invertY = false;
  private followZoomDist = 6.5;
  private fpFovZoom = 60;
  private tmpProjVec = new THREE.Vector3();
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
    flyUp: false,
    flyDown: false,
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
  private fpsAvg = 60;
  private lastFrameMs = 16.6;

  // --- World Editor & 3D Transform Gizmos ---
  private transformControls: TransformControls;
  private editorGridHelper: THREE.GridHelper;
  private editorGhostMesh: THREE.Mesh;
  private editorSelectionBoxes: THREE.Box3Helper[] = [];
  private editorActive = false;
  private editorTool: WorldEditorTool = 'select';
  private editorSelection: WorldEditorSelectionItem[] = [];
  private armedAssetId: string | null = null;
  private editorSelectionWarnings: string[] = [];
  private editorCameraTarget = new THREE.Vector3(0, 0, 12);
  private editorCameraYaw = 0.25;
  private editorCameraPitch = 0.72;
  private editorCameraDist = 44;
  private editorTransformActive = false;
  private editorUndoPushedForDrag = false;
  private editorLastLiveSyncMs = 0;
  private lastCamModeBeforeEditor: CameraMode = 'first';
  private lastEditorActiveState = false;
  private lastEditorToolState: WorldEditorTool = 'select';
  private lastEditorSelectionKey = '';
  private lastArmedAssetIdState: string | null = null;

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

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 520);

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
    dom.addEventListener('wheel', this.handleWheel, { passive: false });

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

    // Build interior storefront + connected 275-building 3D City & Vatican World!
    this.collision = new WorldCollisionIndex();
    this.interiorManager = new UniversalInteriorManager(this.scene, this.anisotropy);
    this.storefront = buildStorefront(this.scene, this.anisotropy, this.shadowTex);
    this.city = buildMasterCityWorld(this.scene, this.anisotropy, this.collision);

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
    this.flyRing = this.buildFlyRing();
    this.flyRing.visible = false;
    this.player.root.add(this.flyRing);
    this.scene.add(this.player.root);

    // Golden Mystery Crate drop in Plaza (glowing box + sky beam)
    const crateBuild = this.buildMysteryCrate();
    this.mysteryCrateGroup = crateBuild.group;
    this.mysteryCrateBox = crateBuild.box;
    this.mysteryCrateBeam = crateBuild.beam;
    this.mysteryCrateGroup.position.copy(this.mysteryCratePos);
    this.mysteryCrateGroup.visible = false;
    this.scene.add(this.mysteryCrateGroup);

    // Persistent City Simulation Engine (166 citizens, 75 homes, 32 occupations, 275 buildings!)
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
    this.wireHybridCitySync();

    // Build 3D World Editor helpers (TransformControls gizmo, alignment grid, placement ghost)
    this.editorGridHelper = new THREE.GridHelper(360, 180, 0x38bdf8, 0x334155);
    this.editorGridHelper.position.set(0, 0.03, 115);
    this.editorGridHelper.visible = false;
    (this.editorGridHelper.material as THREE.Material).transparent = true;
    (this.editorGridHelper.material as THREE.Material).opacity = 0.28;
    this.scene.add(this.editorGridHelper);

    this.editorGhostMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      })
    );
    this.editorGhostMesh.visible = false;
    this.scene.add(this.editorGhostMesh);

    this.transformControls = new TransformControls(this.camera, this.renderer.domElement);
    this.transformControls.setSpace('world');
    this.transformControls.enabled = false;
    const gizmoHelper = this.transformControls.getHelper();
    gizmoHelper.visible = false;
    this.scene.add(gizmoHelper);
    this.setupTransformControlsEvents();
    this.wireWorldEditorSync();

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

    this.rebuildStaticInteractiveRoots();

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
    this.installQaBridge();
    this.prevTime = performance.now();
    this.scheduleNextFrame();
  }

  private installQaBridge(): void {
    const qa = {
      getState: () => {
        const p = this.player.root.position;
        const dist = this.activeInterior
          ? this.activeInterior.building.districtId
          : this.getCurrentDistrictId();
        return {
          x: p.x,
          y: p.y,
          z: p.z,
          floorY: this.playerFloorY,
          yaw: this.yaw,
          pitch: this.pitch,
          camMode: this.camMode,
          lightingPreset: this.lightingPreset,
          currentPlace: this.getCurrentPlace(),
          currentDistrictId: dist,
          currentHomeId: this.currentHomeId,
          currentBuildingId: this.currentBuildingId,
          flyMode: this.flyMode,
          flyHeight: this.flyHeight,
          activeInterior: this.activeInterior
            ? {
                id: this.activeInterior.building.id,
                category: this.activeInterior.building.interiorCategory,
                bounds: this.activeInterior.bounds,
                colliders: this.activeInterior.colliders.length,
                stairRamp: this.activeInterior.stairRamp,
                entryPos: this.activeInterior.entryPos,
                exitDoorPos: this.activeInterior.exitDoorPos,
              }
            : null,
          aimTarget: this.lastAimTarget,
          aimBuildingId: this.lastAimBuildingId,
          aimHomeId: this.lastAimHomeId,
          proximity: this.getProximity(),
          perf: this.getPerfMetrics(),
          colliderCount: this.collision.getColliderCount(),
          validation: this.runWorldValidation(),
          simTime: this.citySim.getSnapshot().timeLabel,
          minuteOfDay: this.citySim.minuteOfDay,
          shopOpen: this.citySim.isBuildingOpen('shop'),
          queueCount: this.customers.filter((c) => c.stage === 'entering' || c.stage === 'queue').length,
          workerStatus: { ...this.workerStatus },
        };
      },
      getInteriorFloorY: (x: number, z: number) => this.collision.getInteriorFloorY(x, z),
      resolveMove: (x: number, z: number, inside: boolean, bounds?: { xMin: number; xMax: number; zMin: number; zMax: number }, playerY = 0) =>
        this.collision.resolveCircleMove(x, z, 0.48, inside, bounds, playerY),
      teleportBuilding: (id: string) => this.teleportToBuilding(id),
      teleportDistrict: (id: DistrictId) => this.teleportToDistrict(id),
      teleportPlace: (id: CityPlaceId) => this.teleportToPlace(id),
      enterBuilding: (id: string) => this.enterBuilding(id),
      exitBuilding: () => this.exitBuilding(),
      enterHome: (id: string) => this.enterHome(id),
      exitHome: () => this.exitHome(),
      setFlyMode: (enabled: boolean) => this.setFlyMode(enabled),
      toggleFlyMode: () => this.toggleFlyMode(),
      toggleInteriorDoor: (doorId: string) => this.toggleInteriorDoor(doorId),
      interactAim: () => {
        const aim = this.raycastAt(_centerNdc);
        if (aim) this.callbacks.onInteract3D?.(aim.target, aim.meta);
        return aim;
      },
      setPose: (x: number, z: number, yaw?: number, pitch?: number) => {
        this.player.root.position.set(x, this.playerFloorY + this.flyHeight, z);
        if (typeof yaw === 'number') {
          this.yaw = yaw;
          this.player.root.rotation.y = yaw;
        }
        if (typeof pitch === 'number') this.pitch = pitch;
      },
      getBuildings: () =>
        CITY_BUILDINGS.map((b) => ({
          id: b.id,
          name: b.name,
          districtId: b.districtId,
          kind: b.kind,
          enterable: b.enterable,
          interiorCategory: b.interiorCategory,
          is24h: Boolean(b.is24h),
          openHour: b.openHour,
          closeHour: b.closeHour,
          doorPos: b.doorPos,
          bodyPos: b.bodyPos,
          size: b.size,
          facingYaw: b.facingYaw,
        })),
      getDistricts: () =>
        Object.values(DISTRICT_MAP).map((d) => ({
          id: d.id,
          shortName: d.shortName,
          teleportPos: d.teleportPos,
          teleportYaw: d.teleportYaw,
        })),
      getHomeThemes: () => Object.keys(this.homeInteriors.anchorsByHome),
      getSimStats: () => {
        const s = this.citySim.getSnapshot();
        return {
          minuteOfDay: s.minuteOfDay,
          timeLabel: s.timeLabel,
          playerShopOpen: s.playerShopOpen,
          population: s.population,
          openBuildings: s.buildings.filter((b) => b.isOpen).length,
          closedBuildings: s.buildings.filter((b) => !b.isOpen).length,
        };
      },
      setMinuteAndStep: (min: number) => {
        this.citySim.minuteOfDay = min;
        this.citySim.tick(0.05);
      },
    };
    (window as unknown as Record<string, unknown>).__VENDING_QA__ = qa;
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
    if (this.activeInterior) {
      return this.activeInterior.interactiveRoots;
    }
    const roots: THREE.Object3D[] = [...this.staticInteractiveRoots];
    if (this.mysteryCrateActive) roots.push(this.mysteryCrateGroup);
    this.litters.forEach((l) => roots.push(l.mesh));
    this.customers.forEach((c) => {
      if (c.stage === 'queue' || c.stage === 'entering') roots.push(c.rig.root);
    });
    this.citizenRigs.forEach((rig) => {
      if (rig.root.visible) roots.push(rig.root);
    });
    return roots;
  }

  private raycastAt(ndc: THREE.Vector2): { target: InteractiveTarget; meta?: InteractMeta } | null {
    _raycaster.setFromCamera(ndc, this.camera);
    _raycaster.far = 22;
    const hits = _raycaster.intersectObjects(this.getInteractiveRoots(), true);
    if (hits.length === 0) {
      this.lastAimHomeId = null;
      this.lastAimBuildingId = null;
      return null;
    }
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
          tag === 'building_door' ||
          tag === 'interior_door' ||
          tag === 'mystery_crate'
        ) {
          this.lastAimHomeId =
            tag === 'home' ? (cur.userData.homeId ?? cur.userData.homeExitId ?? null) : null;
          this.lastAimBuildingId =
            tag === 'building_door' ? (cur.userData.buildingId ?? null) : null;
          this.lastAimCitizenId =
            tag === 'customer' ? (cur.userData.citizenId ?? null) : null;
          return {
            target: tag,
            meta:
              tag === 'litter'
                ? { litterId: cur.userData.litterId }
                : tag === 'home'
                ? { homeId: cur.userData.homeId, homeExitId: cur.userData.homeExitId }
                : tag === 'building_door'
                ? { buildingId: cur.userData.buildingId, homeId: cur.userData.homeId }
                : tag === 'interior_door'
                ? { doorId: cur.userData.doorId }
                : tag === 'customer' && cur.userData.citizenId
                ? { citizenId: cur.userData.citizenId }
                : undefined,
          };
        }
        cur = cur.parent;
      }
    }
    this.lastAimHomeId = null;
    this.lastAimBuildingId = null;
    this.lastAimCitizenId = null;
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
    if (this.editorActive && this.transformControls.enabled && this.transformControls.axis !== null) {
      this.dragActive = false;
      return;
    }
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

  private handleWheel = (event: WheelEvent) => {
    if (this.disposed) return;
    event.preventDefault();
    const delta = Math.sign(event.deltaY);
    if (this.camMode === 'editor') {
      this.editorCameraDist = THREE.MathUtils.clamp(this.editorCameraDist + delta * 3.8, 10, 145);
    } else if (this.camMode === 'follow') {
      this.followZoomDist = THREE.MathUtils.clamp(this.followZoomDist + delta * 0.7, 3.6, 13.5);
    } else if (this.camMode === 'first') {
      this.fpFovZoom = THREE.MathUtils.clamp(this.fpFovZoom + delta * 2.5, 42, 74);
      this.camera.fov = this.fpFovZoom;
      this.camera.updateProjectionMatrix();
    }
  };

  private handlePointerMove = (event: PointerEvent) => {
    if (this.editorTransformActive || this.transformControls.dragging) return;

    if (this.dragActive && this.camMode === 'editor') {
      const dx = event.clientX - this.lastDragX;
      const dy = event.clientY - this.lastDragY;
      this.lastDragX = event.clientX;
      this.lastDragY = event.clientY;
      this.dragMoved += Math.hypot(dx, dy);

      if (event.buttons === 2 || event.buttons === 4 || event.shiftKey || event.altKey) {
        // Right/Middle drag orbits editor camera
        this.editorCameraYaw -= dx * 0.0055;
        this.editorCameraPitch = THREE.MathUtils.clamp(this.editorCameraPitch + dy * 0.0045, 0.25, 1.38);
      } else {
        // Left drag pans across terrain proportional to zoom distance
        const panScale = this.editorCameraDist * 0.0018;
        const cosY = Math.cos(this.editorCameraYaw);
        const sinY = Math.sin(this.editorCameraYaw);
        this.editorCameraTarget.x = THREE.MathUtils.clamp(
          this.editorCameraTarget.x - (cosY * dx + sinY * dy) * panScale,
          -185,
          185
        );
        this.editorCameraTarget.z = THREE.MathUtils.clamp(
          this.editorCameraTarget.z - (-sinY * dx + cosY * dy) * panScale,
          -10,
          260
        );
      }
      return;
    }

    if (this.dragActive && this.camMode === 'first') {
      const dx = event.clientX - this.lastDragX;
      const dy = event.clientY - this.lastDragY;
      this.lastDragX = event.clientX;
      this.lastDragY = event.clientY;
      this.dragMoved += Math.hypot(dx, dy);

      const sens = event.pointerType === 'touch' ? this.touchSensitivity : this.mouseSensitivity;
      const inv = this.invertY ? -1 : 1;
      this.yaw -= dx * 0.0055 * sens;
      const minPitch = this.flyMode ? -1.25 : -0.52;
      const maxPitch = this.flyMode ? 1.05 : 0.52;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0045 * sens * inv, minPitch, maxPitch);
      this.player.root.rotation.y = this.yaw;
      return;
    }

    // Update live 3D placement ghost preview when placing an asset from Library
    if (this.editorActive && this.armedAssetId) {
      this.updateEditorPlacementGhost(event);
      this.renderer.domElement.style.cursor = 'crosshair';
      return;
    } else if (this.editorGhostMesh.visible) {
      this.editorGhostMesh.visible = false;
    }

    const now = performance.now();
    if (now - this.lastHoverCheck < 100) return;
    this.lastHoverCheck = now;
    if (this.editorActive) {
      this.renderer.domElement.style.cursor = this.transformControls.axis ? 'move' : 'pointer';
      return;
    }
    const hit = this.raycastInteractive(event);
    this.renderer.domElement.style.cursor = hit
      ? 'pointer'
      : this.camMode === 'first'
        ? 'grab'
        : 'default';
  };

  private handlePointerUp = (event: PointerEvent) => {
    if (this.editorTransformActive || this.transformControls.dragging) {
      this.dragActive = false;
      return;
    }
    if (!this.dragActive) return;
    const wasClick = this.dragMoved < 8;
    this.dragActive = false;
    try {
      this.renderer.domElement.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore
    }

    if (wasClick) {
      if (this.editorActive && this.armedAssetId) {
        this.handlePlaceArmedAssetAtPointer(event);
        return;
      }
      if (this.editorActive) {
        this.handleEditorSelectAtPointer(event);
        return;
      }
      if (this.placementBlueprintId) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          _pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
          _pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
          _raycaster.setFromCamera(_pointer, this.camera);
          _raycaster.far = 360;
          const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
          const hitPt = new THREE.Vector3();
          if (_raycaster.ray.intersectPlane(groundPlane, hitPt)) {
            const px = THREE.MathUtils.clamp(hitPt.x, -160, 160);
            const pz = THREE.MathUtils.clamp(hitPt.z, 6, 236);
            const distId = this.inferDistrictAt(px, pz) ?? this.placementDistrictId;
            const res = this.citySim.startConstruction(this.placementBlueprintId, distId, px, pz);
            this.placementBlueprintId = null;
            this.spawnFloatingText(res.ok ? 'CONSTRUCTION STARTED!' : 'PLOT BLOCKED', 'center', res.ok ? '#38bdf8' : '#fb7185');
            this.callbacks.onPlacementComplete?.({ ok: res.ok, message: res.message });
            this.emitSnapshot(true);
            return;
          }
        }
      }
      const hit = this.raycastInteractive(event);
      if (hit) {
        if (hit.meta?.citizenId) {
          this.selectCitizen(hit.meta.citizenId);
        }
        this.callbacks.onInteract3D?.(hit.target, hit.meta);
      }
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

  private buildFlyRing(): THREE.Group {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.045, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(0.52, 24),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.05;
    g.add(ring, disc);
    return g;
  }

  private getMaxFlyHeight(): number {
    if (this.currentHomeId) return 1.85;
    if (this.activeInterior) {
      const cat = this.activeInterior.building.interiorCategory;
      if (cat === 'vatican_basilica') return 9.5;
      if (cat === 'vatican_chapel' || cat === 'museum' || cat === 'office' || cat === 'hotel') return 6.2;
      return 2.4;
    }
    return 80;
  }

  private resetFlyState(): void {
    this.flyMode = false;
    this.flyHeight = 0;
    this.flyTargetLift = 0;
    this.flyLanding = false;
    this.input.flyUp = false;
    this.input.flyDown = false;
    this.player.root.rotation.x = 0;
    this.flyRing.visible = false;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -0.52, 0.52);
  }

  public setFlyMode(enabled: boolean): boolean {
    if (this.flyMode === enabled) return this.flyMode;
    this.flyMode = enabled;
    if (enabled) {
      this.flyLanding = false;
      const lift = this.currentHomeId ? 0.95 : this.activeInterior ? 1.5 : 2.6;
      this.flyTargetLift = this.flyHeight < 0.2 ? Math.min(lift, this.getMaxFlyHeight()) : 0;
      this.flyRing.visible = true;
      this.spawnFloatingText('FLY MODE ON', 'center', '#38bdf8');
    } else {
      this.flyTargetLift = 0;
      this.input.flyUp = false;
      this.input.flyDown = false;
      this.pitch = THREE.MathUtils.clamp(this.pitch, -0.52, 0.52);
      if (this.flyHeight > 0.05 || this.playerFloorY > 0.05) {
        this.flyLanding = true;
      } else {
        this.flyHeight = 0;
        this.flyLanding = false;
        this.player.root.rotation.x = 0;
        this.flyRing.visible = false;
      }
      this.spawnFloatingText('LANDING', 'center', '#94a3b8');
    }
    this.emitSnapshot(true);
    return this.flyMode;
  }

  public toggleFlyMode(): boolean {
    return this.setFlyMode(!this.flyMode);
  }

  public isFlyMode(): boolean {
    return this.flyMode;
  }

  private rebuildPlayerRig(): void {
    const pos = this.player.root.position.clone();
    const rotY = this.player.root.rotation.y;
    const rotX = this.player.root.rotation.x;
    const wasVisible = this.player.root.visible;
    if (this.flyRing.parent) this.flyRing.parent.remove(this.flyRing);
    this.scene.remove(this.player.root);
    disposeChibiRig(this.player);

    this.player = buildChibiCharacter(this.playerArchetype, this.shadowTex, {
      scale: 1.24,
      customAvatar: this.customAvatar,
    });
    this.player.root.position.copy(pos);
    this.player.root.rotation.y = rotY;
    this.player.root.rotation.x = rotX;
    this.player.root.visible = wasVisible;
    this.player.root.add(this.flyRing);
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
    this.exitBuilding();
    this.currentHomeId = null;
    this.setWorldEditorActive(false);
    this.clearEditorSelection();
    this.city.clearPlacedObjects();
    CITY_BUILDINGS.forEach((b) => this.city.restoreBaseBuilding(b));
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
    this.followCitizenId = null;
    this.controlledCitizenId = null;
    this.placementBlueprintId = null;
    this.wireHybridCitySync();
    this.wireWorldEditorSync();
    this.storefront.setShopOpenState(this.citySim.isBuildingOpen('shop'));
    CITY_BUILDINGS.forEach((b) => {
      if (b.id !== 'shop') {
        this.city.setBuildingOpenState(b.id, this.citySim.isBuildingOpen(b.id));
      }
    });
    this.citySim.inviteShoppersToVending(2);
    this.rebuildStaticInteractiveRoots();
    this.teleportToPlace('shop');
    this.emitSnapshot(true);
  }

  private rebuildStaticInteractiveRoots(): void {
    this.staticInteractiveRoots = [
      this.machine.group,
      this.crateGroup,
      ...this.city.doorInteractRoots,
    ];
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
  }

  private wireHybridCitySync(): void {
    const hybrid = this.citySim.hybrid;
    hybrid.onCustomBuildingSynced = (rec) => {
      const def = getBuildingDef(rec.id);
      if (this.citySim.worldEditor.buildingOverrides[rec.id]) {
        this.city.syncEditedBuilding(def, this.citySim.worldEditor.buildingOverrides[rec.id]);
      } else {
        this.city.syncCustomBuilding(rec);
      }
      this.rebuildStaticInteractiveRoots();
      this.emitSnapshot(true);
    };
    hybrid.onCustomBuildingRemoved = (id) => {
      this.city.removeCustomBuilding(id);
      this.rebuildStaticInteractiveRoots();
      this.emitSnapshot(true);
    };
    hybrid.onCustomRoadAdded = (road) => {
      this.city.syncCustomRoad(road);
      this.emitSnapshot(true);
    };
    hybrid.onCustomRoadRemoved = (id) => {
      this.city.removeCustomRoad(id);
      this.emitSnapshot(true);
    };
    hybrid.customBuildings.forEach((cb) => this.city.syncCustomBuilding(cb));
    hybrid.customRoads.forEach((cr) => this.city.syncCustomRoad(cr));
    this.rebuildStaticInteractiveRoots();
  }

  // ============================================================================
  // WORLD EDITOR 3D ENGINE, GIZMOS, SELECTION & ASSET PLACEMENT
  // ============================================================================

  private wireWorldEditorSync(): void {
    const ed = this.citySim.worldEditor;
    ed.onPlacedObjectSynced = (obj) => {
      this.city.syncPlacedObject(obj);
      this.refreshSelectionVisuals();
      this.emitSnapshot(true);
    };
    ed.onPlacedObjectRemoved = (id) => {
      this.city.removePlacedObject(id);
      this.editorSelection = this.editorSelection.filter((s) => !(s.kind === 'object' && s.id === id));
      this.refreshSelectionVisuals();
      this.emitSnapshot(true);
    };
    ed.onBuildingSynced = (def, patch) => {
      this.city.syncEditedBuilding(def, patch);
      this.rebuildStaticInteractiveRoots();
      this.refreshSelectionVisuals();
      this.emitSnapshot(true);
    };
    ed.onBuildingRemoved = (id) => {
      this.city.removeEditableBuilding(id);
      this.editorSelection = this.editorSelection.filter((s) => !(s.kind === 'building' && s.id === id));
      this.rebuildStaticInteractiveRoots();
      this.refreshSelectionVisuals();
      this.emitSnapshot(true);
    };
    ed.onBuildingRestored = (def) => {
      this.city.restoreBaseBuilding(def);
      this.rebuildStaticInteractiveRoots();
      this.refreshSelectionVisuals();
      this.emitSnapshot(true);
    };
    ed.onVehicleSynced = (spec) => {
      this.city.syncVehicleFromSpec(spec);
      this.citySim.setActiveVehicleCount(this.city.cars.filter((c) => !c.isParked).length);
      this.refreshSelectionVisuals();
      this.emitSnapshot(true);
    };
    ed.onVehicleRemoved = (id) => {
      this.city.removeVehicleById(id);
      this.editorSelection = this.editorSelection.filter((s) => !(s.kind === 'vehicle' && s.id === id));
      this.citySim.setActiveVehicleCount(this.city.cars.filter((c) => !c.isParked).length);
      this.refreshSelectionVisuals();
      this.emitSnapshot(true);
    };
    ed.onFullResyncNeeded = () => {
      this.transformControls.detach();
      this.city.clearPlacedObjects();
      CITY_BUILDINGS.forEach((b) => this.city.restoreBaseBuilding(b));
      this.citySim.hybrid.customBuildings.forEach((cb) => this.city.syncCustomBuilding(cb));
      this.replayWorldEditorState();
      this.rebuildStaticInteractiveRoots();
      this.refreshSelectionVisuals();
      this.emitSnapshot(true);
    };

    this.replayWorldEditorState();
  }

  private replayWorldEditorState(): void {
    const ed = this.citySim.worldEditor;
    for (let i = 0; i < ed.placedObjects.length; i++) {
      this.city.syncPlacedObject(ed.placedObjects[i]);
    }
    for (const [id, patch] of Object.entries(ed.buildingOverrides)) {
      if (patch.deleted) {
        this.city.removeEditableBuilding(id);
      } else {
        const def = CITY_BUILDINGS.find((b) => b.id === id);
        if (def) this.city.syncEditedBuilding(def, patch);
      }
    }
    const baseSpecs = this.city.getVehicleSpecs();
    for (const [vid, vPatch] of Object.entries(ed.vehicleOverrides)) {
      const base = baseSpecs.find((v) => v.id === vid);
      if (base) {
        this.city.syncVehicleFromSpec({ ...base, ...vPatch, id: vid });
      }
    }
    for (let i = 0; i < ed.customVehicles.length; i++) {
      this.city.syncVehicleFromSpec(ed.customVehicles[i]);
    }
    this.citySim.setActiveVehicleCount(this.city.cars.filter((c) => !c.isParked).length);
  }

  private setupTransformControlsEvents(): void {
    this.transformControls.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean((ev as unknown as { value?: boolean }).value);
      this.editorTransformActive = dragging;
      if (dragging) {
        this.editorUndoPushedForDrag = false;
      } else if (this.editorUndoPushedForDrag) {
        this.commitAttachedTransform(true);
        this.editorUndoPushedForDrag = false;
      }
    });

    this.transformControls.addEventListener('objectChange', () => {
      const primary = this.editorSelection[0];
      const obj = this.transformControls.object;
      if (!primary || !obj) return;

      if (!this.editorUndoPushedForDrag) {
        this.citySim.worldEditor.pushUndoCheckpoint(
          `Transform ${primary.id}`,
          this.citySim.hybrid
        );
        this.editorUndoPushedForDrag = true;
      }

      // Lock objects to ground plane Y >= 0 for buildings/vehicles
      if (primary.kind === 'building' || primary.kind === 'vehicle') {
        obj.position.y = 0;
      } else {
        obj.position.y = Math.max(0, obj.position.y);
      }

      const now = performance.now();
      if (now - this.editorLastLiveSyncMs > 60) {
        this.editorLastLiveSyncMs = now;
        this.commitAttachedTransform(false);
      }
    });
  }

  private commitAttachedTransform(finalCommit: boolean): void {
    const primary = this.editorSelection[0];
    const obj3d = this.transformControls.object;
    if (!primary || !obj3d) return;
    const ed = this.citySim.worldEditor;
    const sx = Number(obj3d.position.x.toFixed(2));
    const sy = Number(Math.max(0, obj3d.position.y).toFixed(2));
    const sz = Number(obj3d.position.z.toFixed(2));
    const rotY = Number(obj3d.rotation.y.toFixed(3));

    if (primary.kind === 'object') {
      const current = ed.placedObjects.find((o) => o.id === primary.id);
      if (current) {
        const nextScale: [number, number, number] = [
          Number(Math.max(0.25, Math.min(6, obj3d.scale.x)).toFixed(2)),
          Number(Math.max(0.25, Math.min(6, obj3d.scale.y)).toFixed(2)),
          Number(Math.max(0.25, Math.min(6, obj3d.scale.z)).toFixed(2)),
        ];
        if (finalCommit) {
          ed.updateObject(primary.id, { x: sx, y: sy, z: sz, rotY, scale: nextScale }, false, this.citySim.hybrid);
        } else {
          current.x = sx;
          current.y = sy;
          current.z = sz;
          current.rotY = rotY;
          current.scale = nextScale;
          this.collision.registerPlacedObject(current);
        }
      }
    } else if (primary.kind === 'building') {
      const b = getBuildingDef(primary.id);
      const scaleW = Math.max(0.3, obj3d.scale.x);
      const scaleH = Math.max(0.3, obj3d.scale.y);
      const scaleD = Math.max(0.3, obj3d.scale.z);
      const newSize: [number, number, number] = [
        Number((b.size[0] * scaleW).toFixed(2)),
        Number((b.size[1] * scaleH).toFixed(2)),
        Number((b.size[2] * scaleD).toFixed(2)),
      ];
      if (finalCommit) {
        ed.updateBuildingConfig(
          primary.id,
          { x: sx, z: sz, rotY, size: newSize },
          this.citySim.hybrid,
          this.citySim.getBusinessFinances(),
          this.citySim.society,
          false
        );
      }
    } else if (primary.kind === 'vehicle') {
      const car = this.city.cars.find((c) => c.id === primary.id);
      if (car) {
        car.laneCoord = car.axis === 'x' ? sz : sx;
        car.rotY = rotY;
        car.yaw = rotY;
        if (finalCommit) {
          ed.updateVehicle(primary.id, { x: sx, z: sz, rotY }, false, this.citySim.hybrid);
        }
      }
    }
    this.recomputeSelectionWarnings();
    this.updateSelectionBoxes();
    if (finalCommit) this.emitSnapshot(true);
  }

  private getGroundRayPoint(event: PointerEvent): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointer, this.camera);
    _raycaster.far = 420;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const out = new THREE.Vector3();
    return _raycaster.ray.intersectPlane(plane, out);
  }

  private updateEditorPlacementGhost(event: PointerEvent): void {
    const asset = this.armedAssetId ? worldAssetRegistry.getById(this.armedAssetId) : undefined;
    if (!asset) {
      this.editorGhostMesh.visible = false;
      return;
    }
    const hitPt = this.getGroundRayPoint(event);
    if (!hitPt) {
      this.editorGhostMesh.visible = false;
      return;
    }
    const sx = this.citySim.worldEditor.snapCoord(THREE.MathUtils.clamp(hitPt.x, -170, 170));
    const sz = this.citySim.worldEditor.snapCoord(THREE.MathUtils.clamp(hitPt.z, 2, 245));
    const [w, h, d] = asset.defaultSize;
    this.editorGhostMesh.scale.set(w, Math.max(0.25, h), d);
    this.editorGhostMesh.position.set(sx, Math.max(0.125, h * 0.5), sz);
    const allowRoad = asset.category === 'infrastructure' || asset.category === 'vehicles' || asset.colliderKind === 'none';
    const check = this.citySim.worldEditor.validatePlacement(sx, sz, w, d, 0, undefined, allowRoad);
    (this.editorGhostMesh.material as THREE.MeshBasicMaterial).color.setHex(
      check.valid ? 0x4ade80 : 0xfb7185
    );
    this.editorGhostMesh.visible = true;
  }

  private handlePlaceArmedAssetAtPointer(event: PointerEvent): void {
    const assetId = this.armedAssetId;
    if (!assetId) return;
    const hitPt = this.getGroundRayPoint(event);
    if (!hitPt) return;
    const px = THREE.MathUtils.clamp(hitPt.x, -170, 170);
    const pz = THREE.MathUtils.clamp(hitPt.z, 2, 245);
    this.placeAssetAt(assetId, px, pz);
    if (!event.shiftKey && this.editorTool === 'place') {
      // Keep armed so user can place multiple in a row easily or switch to Select anytime
    }
  }

  private handleEditorSelectAtPointer(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    _pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointer, this.camera);
    _raycaster.far = 420;

    const hits = _raycaster.intersectObjects(this.city.getEditorPickableObjects(), true);
    let picked: WorldEditorSelectionItem | null = null;

    for (const hit of hits) {
      if (hit.instanceId !== undefined && Array.isArray(hit.object.userData?.instanceBuildingIds)) {
        const bid = hit.object.userData.instanceBuildingIds[hit.instanceId] as string | undefined;
        if (bid) {
          picked = { kind: 'building', id: bid };
          break;
        }
      }
      let cur: THREE.Object3D | null = hit.object;
      while (cur) {
        if (cur.userData?.editorKind && cur.userData?.editorId) {
          picked = {
            kind: cur.userData.editorKind as WorldEditorSelectionItem['kind'],
            id: cur.userData.editorId as string,
          };
          break;
        }
        cur = cur.parent;
      }
      if (picked) break;
    }

    // Also allow clicking the flagship Vending Shop storefront
    if (!picked) {
      const shopBox = new THREE.Box3(new THREE.Vector3(-11, 0, -4), new THREE.Vector3(11, 6.8, 8.5));
      const hitPt = new THREE.Vector3();
      if (_raycaster.ray.intersectBox(shopBox, hitPt)) {
        picked = { kind: 'building', id: 'shop' };
      }
    }

    if (!picked) {
      if (!event.shiftKey) this.clearEditorSelection();
      return;
    }

    if (event.shiftKey) {
      const idx = this.editorSelection.findIndex((s) => s.kind === picked!.kind && s.id === picked!.id);
      if (idx >= 0) this.editorSelection.splice(idx, 1);
      else this.editorSelection.unshift(picked);
    } else {
      this.editorSelection = [picked];
    }
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  private getSelectionLabel(item: WorldEditorSelectionItem): string {
    if (item.kind === 'building') {
      return getBuildingDef(item.id).name;
    }
    if (item.kind === 'object') {
      return this.citySim.worldEditor.placedObjects.find((o) => o.id === item.id)?.name ?? item.id;
    }
    const car = this.city.cars.find((c) => c.id === item.id);
    return car ? `${car.kind.toUpperCase()} (${car.id})` : item.id;
  }

  private recomputeSelectionWarnings(): void {
    const primary = this.editorSelection[0];
    if (!primary) {
      this.editorSelectionWarnings = [];
      return;
    }
    const ed = this.citySim.worldEditor;
    if (primary.kind === 'object') {
      const obj = ed.placedObjects.find((o) => o.id === primary.id);
      if (!obj || obj.colliderKind === 'none') {
        this.editorSelectionWarnings = [];
        return;
      }
      const allowRoad = obj.category === 'infrastructure' || obj.category === 'vehicles';
      this.editorSelectionWarnings = ed.validatePlacement(
        obj.x,
        obj.z,
        obj.size[0] * obj.scale[0],
        obj.size[2] * obj.scale[2],
        obj.rotY,
        obj.id,
        allowRoad
      ).warnings;
    } else if (primary.kind === 'building') {
      const b = getBuildingDef(primary.id);
      this.editorSelectionWarnings = ed.validatePlacement(
        b.bodyPos[0],
        b.bodyPos[1],
        b.size[0],
        b.size[2],
        b.facingYaw,
        b.id,
        false
      ).warnings;
    } else {
      this.editorSelectionWarnings = [];
    }
  }

  private updateSelectionBoxes(): void {
    for (const helper of this.editorSelectionBoxes) {
      this.scene.remove(helper);
      helper.dispose();
    }
    this.editorSelectionBoxes = [];
    if (!this.editorActive || this.editorSelection.length === 0) return;

    this.editorSelection.forEach((item, idx) => {
      const box = new THREE.Box3();
      const obj3d = this.city.getEditorObject3D(item.kind, item.id);
      if (obj3d) {
        box.setFromObject(obj3d);
      } else if (item.kind === 'building') {
        const b = getBuildingDef(item.id);
        const cosY = Math.abs(Math.cos(b.facingYaw));
        const sinY = Math.abs(Math.sin(b.facingYaw));
        const hw = (b.size[0] * cosY + b.size[2] * sinY) * 0.5;
        const hd = (b.size[0] * sinY + b.size[2] * cosY) * 0.5;
        box.min.set(b.bodyPos[0] - hw, 0, b.bodyPos[1] - hd);
        box.max.set(b.bodyPos[0] + hw, b.size[1] + 0.6, b.bodyPos[1] + hd);
      }
      if (!box.isEmpty()) {
        const locked =
          item.kind === 'object'
            ? this.citySim.worldEditor.isObjectLocked(item.id)
            : item.kind === 'building'
              ? this.citySim.worldEditor.isBuildingLocked(item.id)
              : Boolean(this.city.cars.find((c) => c.id === item.id)?.locked);
        const color =
          idx === 0 && this.editorSelectionWarnings.length > 0
            ? 0xfb7185
            : locked
              ? 0xfbbf24
              : idx === 0
                ? 0x38bdf8
                : 0x7dd3fc;
        const helper = new THREE.Box3Helper(box, color);
        this.scene.add(helper);
        this.editorSelectionBoxes.push(helper);
      }
    });
  }

  private refreshSelectionVisuals(): void {
    this.recomputeSelectionWarnings();

    const primary = this.editorSelection[0];
    const isGizmoTool =
      this.editorActive &&
      (this.editorTool === 'move' || this.editorTool === 'rotate' || this.editorTool === 'scale');

    if (isGizmoTool && primary) {
      let locked = false;
      if (primary.kind === 'object') locked = this.citySim.worldEditor.isObjectLocked(primary.id);
      else if (primary.kind === 'building') {
        locked = this.citySim.worldEditor.isBuildingLocked(primary.id) || primary.id === 'shop';
      } else {
        locked = Boolean(this.city.cars.find((c) => c.id === primary.id)?.locked);
      }

      if (!locked) {
        let targetObj = this.city.getEditorObject3D(primary.kind, primary.id);
        // Materialize base instanced building into standalone editable group if needed for 3D gizmo
        if (!targetObj && primary.kind === 'building') {
          const def = getBuildingDef(primary.id);
          targetObj = this.city.syncEditedBuilding(def, this.citySim.worldEditor.buildingOverrides[def.id]);
        }
        if (targetObj) {
          this.transformControls.setMode(
            this.editorTool === 'rotate' ? 'rotate' : this.editorTool === 'scale' ? 'scale' : 'translate'
          );
          const ed = this.citySim.worldEditor;
          this.transformControls.setTranslationSnap(ed.snapEnabled ? ed.gridSize : null);
          this.transformControls.setRotationSnap(ed.snapEnabled ? (ed.angleSnapDeg * Math.PI) / 180 : null);
          this.transformControls.setScaleSnap(ed.snapEnabled ? 0.1 : null);
          this.transformControls.attach(targetObj);
          this.transformControls.enabled = true;
          this.transformControls.getHelper().visible = true;
          this.updateSelectionBoxes();
          return;
        }
      }
    }

    this.transformControls.detach();
    this.transformControls.enabled = false;
    this.transformControls.getHelper().visible = false;
    this.updateSelectionBoxes();
  }

  public setWorldEditorActive(active: boolean): void {
    if (this.editorActive === active) return;
    this.editorActive = active;
    if (active) {
      if (this.activeInterior) this.exitBuilding();
      if (this.currentHomeId) this.exitHome();
      if (this.camMode !== 'editor') {
        this.lastCamModeBeforeEditor = this.camMode;
      }
      this.editorCameraTarget.set(this.player.root.position.x, 0, Math.max(4, this.player.root.position.z));
      this.setCameraMode('editor');
      this.editorGridHelper.visible = this.citySim.worldEditor.gridEnabled;
    } else {
      this.armedAssetId = null;
      this.editorGhostMesh.visible = false;
      this.editorGridHelper.visible = false;
      this.transformControls.detach();
      this.transformControls.enabled = false;
      this.transformControls.getHelper().visible = false;
      this.setCameraMode(this.lastCamModeBeforeEditor === 'editor' ? 'first' : this.lastCamModeBeforeEditor);
    }
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public setWorldEditorTool(tool: WorldEditorTool): void {
    this.editorTool = tool;
    if (tool !== 'place') {
      this.armedAssetId = null;
      this.editorGhostMesh.visible = false;
    }
    if (!this.editorActive) this.setWorldEditorActive(true);
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public armAssetPlacement(assetId: string | null): void {
    this.armedAssetId = assetId;
    if (assetId) {
      this.editorTool = 'place';
      if (!this.editorActive) this.setWorldEditorActive(true);
    } else {
      this.editorGhostMesh.visible = false;
      if (this.editorTool === 'place') this.editorTool = 'select';
    }
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public placeAssetAt(
    assetId: string,
    x: number,
    z: number
  ): { ok: boolean; message: string; id?: string; kind?: WorldEditorSelectionItem['kind'] } {
    const asset = worldAssetRegistry.getById(assetId);
    if (!asset) return { ok: false, message: 'Asset not found.' };
    const ed = this.citySim.worldEditor;
    if (asset.category === 'buildings') {
      const res = ed.createBuildingFromAsset(
        assetId,
        x,
        z,
        this.citySim.day,
        this.citySim.hybrid,
        this.citySim.getBusinessFinances(),
        this.citySim.society
      );
      if (res.ok && res.building) {
        this.editorSelection = [{ kind: 'building', id: res.building.id }];
        this.refreshSelectionVisuals();
        this.spawnFloatingText(`PLACED ${res.building.shortLabel.toUpperCase()}`, 'center', '#38bdf8');
        this.callbacks.onPlacementComplete?.({ ok: true, message: res.message });
        this.emitSnapshot(true);
        return { ok: true, message: res.message, id: res.building.id, kind: 'building' };
      }
      return { ok: false, message: res.message };
    }
    if (asset.category === 'vehicles') {
      const spec = ed.createCustomVehicle(
        {
          kind: asset.vehicleKind ?? 'car',
          colorHex: asset.defaultColor,
          cabColorHex: asset.accentColor,
          x,
          z,
          isParked: true,
        },
        this.citySim.hybrid
      );
      this.editorSelection = [{ kind: 'vehicle', id: spec.id }];
      this.refreshSelectionVisuals();
      this.emitSnapshot(true);
      return { ok: true, message: `Spawned ${asset.name}.`, id: spec.id, kind: 'vehicle' };
    }
    const res = ed.placeObjectFromAsset(assetId, x, z, this.citySim.day, this.citySim.hybrid);
    if (res.ok && res.object) {
      this.editorSelection = [{ kind: 'object', id: res.object.id }];
      this.refreshSelectionVisuals();
      const warn = res.warnings.length > 0 ? ` (${res.warnings[0]})` : '';
      return { ok: true, message: `Placed ${res.object.name}${warn}`, id: res.object.id, kind: 'object' };
    }
    return { ok: false, message: 'Failed to place asset.' };
  }

  public spawnAssetNearCamera(assetId: string): { ok: boolean; message: string } {
    const tx = this.editorActive ? this.editorCameraTarget.x : this.player.root.position.x + Math.sin(this.yaw) * -6;
    const tz = this.editorActive ? this.editorCameraTarget.z : this.player.root.position.z + Math.cos(this.yaw) * -6;
    return this.placeAssetAt(assetId, tx, tz);
  }

  public selectEditorItem(item: WorldEditorSelectionItem | null, append = false, focusCamera = false): void {
    if (!item) {
      this.clearEditorSelection();
      return;
    }
    if (append) {
      if (!this.editorSelection.some((s) => s.kind === item.kind && s.id === item.id)) {
        this.editorSelection = [item, ...this.editorSelection];
      }
    } else {
      this.editorSelection = [item];
    }
    if (focusCamera) this.focusCameraOnSelection();
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public clearEditorSelection(): void {
    this.editorSelection = [];
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public focusCameraOnSelection(): void {
    const item = this.editorSelection[0];
    if (!item) return;
    if (item.kind === 'building') {
      const b = getBuildingDef(item.id);
      this.editorCameraTarget.set(b.bodyPos[0], 0, b.bodyPos[1]);
      this.editorCameraDist = Math.max(24, Math.max(b.size[0], b.size[2]) * 2.2);
    } else if (item.kind === 'object') {
      const obj = this.citySim.worldEditor.placedObjects.find((o) => o.id === item.id);
      if (obj) {
        this.editorCameraTarget.set(obj.x, 0, obj.z);
        this.editorCameraDist = 20;
      }
    } else if (item.kind === 'vehicle') {
      const car = this.city.cars.find((c) => c.id === item.id);
      if (car) {
        this.editorCameraTarget.set(car.group.position.x, 0, car.group.position.z);
        this.editorCameraDist = 18;
      }
    }
  }

  public updateSelectedObjectProps(id: string, patch: Partial<PlacedWorldObject>): void {
    this.citySim.worldEditor.updateObject(id, patch, true, this.citySim.hybrid);
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public configureBuildingFromEditor(id: BuildingId, patch: Omit<BuildingOverridePatch, 'id'>): { ok: boolean; message: string } {
    const res = this.citySim.worldEditor.updateBuildingConfig(
      id,
      patch,
      this.citySim.hybrid,
      this.citySim.getBusinessFinances(),
      this.citySim.society,
      true
    );
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
    return { ok: res.ok, message: res.message };
  }

  public duplicateBuildingFromEditor(id: BuildingId): { ok: boolean; message: string; newId?: string } {
    const res = this.citySim.worldEditor.duplicateBuilding(
      id,
      this.citySim.hybrid,
      this.citySim.getBusinessFinances(),
      this.citySim.society,
      this.citySim.day
    );
    if (res.ok && res.building) {
      this.editorSelection = [{ kind: 'building', id: res.building.id }];
      this.refreshSelectionVisuals();
    }
    this.emitSnapshot(true);
    return { ok: res.ok, message: res.message, newId: res.building?.id };
  }

  public deleteBuildingFromEditor(id: BuildingId): { ok: boolean; message: string } {
    const res = this.citySim.worldEditor.deleteBuilding(
      id,
      this.citySim.hybrid,
      this.citySim.citizens,
      this.citySim.getBusinessFinances(),
      this.citySim.society
    );
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
    return res;
  }

  public restoreBuildingFromEditor(id: BuildingId): { ok: boolean; message: string } {
    const res = this.citySim.worldEditor.restoreBaseBuilding(id, this.citySim.hybrid, this.citySim.society);
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
    return { ok: res.ok, message: res.message };
  }

  public createVehicleFromEditor(spec: Partial<CityVehicleSpec> & { kind: CityVehicleSpec['kind'] }): CityVehicleSpec {
    const created = this.citySim.worldEditor.createCustomVehicle(spec, this.citySim.hybrid);
    this.editorSelection = [{ kind: 'vehicle', id: created.id }];
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
    return created;
  }

  public updateVehicleFromEditor(id: string, patch: Partial<CityVehicleSpec>): void {
    const current = this.city.cars.find((c) => c.id === id);
    if (current) {
      this.citySim.worldEditor.updateVehicle(
        id,
        {
          kind: current.kind,
          colorHex: current.colorHex ?? 0x3b82f6,
          cabColorHex: current.cabColorHex ?? 0xe2e8f0,
          speed: current.baseSpeed,
          isParked: Boolean(current.isParked),
          x: current.group.position.x,
          z: current.group.position.z,
          axis: current.axis,
          dir: current.dir,
          rotY: current.group.rotation.y,
          conditionPct: current.conditionPct ?? 100,
          ownerName: current.ownerName,
          locked: current.locked,
          ...patch,
        },
        true,
        this.citySim.hybrid
      );
    } else {
      this.citySim.worldEditor.updateVehicle(id, patch, true, this.citySim.hybrid);
    }
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public deleteVehicleFromEditor(id: string): boolean {
    const ok = this.citySim.worldEditor.deleteVehicle(id, this.citySim.hybrid);
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
    return ok;
  }

  public getVehicleSpecs(): CityVehicleSpec[] {
    return this.city.getVehicleSpecs();
  }

  public copyEditorSelection(): number {
    const count = this.citySim.worldEditor.copySelection(this.editorSelection, this.city.getVehicleSpecs());
    this.emitSnapshot(true);
    return count;
  }

  public pasteEditorSelection(): void {
    const tx = this.editorActive ? this.editorCameraTarget.x : this.player.root.position.x;
    const tz = this.editorActive ? this.editorCameraTarget.z : this.player.root.position.z;
    const created = this.citySim.worldEditor.pasteClipboard(
      tx,
      tz,
      this.citySim.day,
      this.citySim.hybrid,
      this.citySim.getBusinessFinances(),
      this.citySim.society
    );
    if (created.length > 0) {
      this.editorSelection = created.map((c) => ({ kind: c.kind, id: c.id }));
      this.refreshSelectionVisuals();
    }
    this.emitSnapshot(true);
  }

  public duplicateEditorSelection(): void {
    if (this.editorSelection.length === 0) return;
    const ed = this.citySim.worldEditor;
    const objIds = this.editorSelection.filter((s) => s.kind === 'object').map((s) => s.id);
    const nextSel: WorldEditorSelectionItem[] = [];
    if (objIds.length > 0) {
      const copies = ed.duplicateObjects(objIds, this.citySim.day, this.citySim.hybrid);
      copies.forEach((c) => nextSel.push({ kind: 'object', id: c.id }));
    }
    for (const s of this.editorSelection) {
      if (s.kind === 'building') {
        const res = ed.duplicateBuilding(
          s.id,
          this.citySim.hybrid,
          this.citySim.getBusinessFinances(),
          this.citySim.society,
          this.citySim.day
        );
        if (res.ok && res.building) nextSel.push({ kind: 'building', id: res.building.id });
      }
    }
    if (nextSel.length > 0) {
      this.editorSelection = nextSel;
      this.refreshSelectionVisuals();
    }
    this.emitSnapshot(true);
  }

  public deleteEditorSelection(): void {
    if (this.editorSelection.length === 0) return;
    const ed = this.citySim.worldEditor;
    const objIds = this.editorSelection.filter((s) => s.kind === 'object').map((s) => s.id);
    if (objIds.length > 0) ed.deleteObjects(objIds, this.citySim.hybrid);
    for (const s of [...this.editorSelection]) {
      if (s.kind === 'building') {
        ed.deleteBuilding(
          s.id,
          this.citySim.hybrid,
          this.citySim.citizens,
          this.citySim.getBusinessFinances(),
          this.citySim.society
        );
      } else if (s.kind === 'vehicle') {
        ed.deleteVehicle(s.id, this.citySim.hybrid);
      }
    }
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public toggleLockEditorSelection(): void {
    const ed = this.citySim.worldEditor;
    for (const s of this.editorSelection) {
      if (s.kind === 'object') {
        ed.updateObject(s.id, { locked: !ed.isObjectLocked(s.id) }, false, this.citySim.hybrid);
      } else if (s.kind === 'building') {
        ed.updateBuildingConfig(
          s.id,
          { locked: !ed.isBuildingLocked(s.id) },
          this.citySim.hybrid,
          this.citySim.getBusinessFinances(),
          this.citySim.society,
          false
        );
      } else if (s.kind === 'vehicle') {
        const car = this.city.cars.find((c) => c.id === s.id);
        if (car) this.updateVehicleFromEditor(s.id, { locked: !car.locked });
      }
    }
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public undoWorldEdit(): string | null {
    const label = this.citySim.worldEditor.undo(
      this.citySim.hybrid,
      this.citySim.getBusinessFinances(),
      this.citySim.day
    );
    this.emitSnapshot(true);
    return label;
  }

  public redoWorldEdit(): string | null {
    const label = this.citySim.worldEditor.redo(
      this.citySim.hybrid,
      this.citySim.getBusinessFinances(),
      this.citySim.day
    );
    this.emitSnapshot(true);
    return label;
  }

  public updateGridSnapSettings(patch: {
    gridEnabled?: boolean;
    snapEnabled?: boolean;
    gridSize?: number;
    angleSnapDeg?: number;
  }): void {
    const ed = this.citySim.worldEditor;
    if (patch.gridEnabled !== undefined) {
      ed.gridEnabled = patch.gridEnabled;
      this.editorGridHelper.visible = this.editorActive && ed.gridEnabled;
    }
    if (patch.snapEnabled !== undefined) ed.snapEnabled = patch.snapEnabled;
    if (patch.gridSize !== undefined) ed.gridSize = Math.max(0.25, Math.min(8, patch.gridSize));
    if (patch.angleSnapDeg !== undefined) ed.angleSnapDeg = Math.max(1, Math.min(90, patch.angleSnapDeg));
    this.refreshSelectionVisuals();
    this.emitSnapshot(true);
  }

  public saveWorldLayout(name: string) {
    const snap = this.citySim.worldEditor.saveLayout(name, this.citySim.day, this.citySim.hybrid);
    this.emitSnapshot(true);
    return snap;
  }

  public loadWorldLayout(layoutId: string): boolean {
    const res = this.citySim.worldEditor.loadLayout(
      layoutId,
      this.citySim.hybrid,
      this.citySim.getBusinessFinances(),
      this.citySim.day
    );
    this.emitSnapshot(true);
    return Boolean(res);
  }

  public deleteWorldLayout(layoutId: string): boolean {
    const ok = this.citySim.worldEditor.deleteLayout(layoutId);
    this.emitSnapshot(true);
    return ok;
  }

  public buildWorldEditorSnapshot(): WorldEditorUiSnapshot {
    const ed = this.citySim.worldEditor;
    const primary = this.editorSelection[0] ?? null;
    return {
      editorActive: this.editorActive,
      activeTool: this.editorTool,
      armedAssetId: this.armedAssetId,
      gridEnabled: ed.gridEnabled,
      snapEnabled: ed.snapEnabled,
      gridSize: ed.gridSize,
      angleSnapDeg: ed.angleSnapDeg,
      selection: this.editorSelection.map((s) => ({ ...s })),
      primaryLabel: primary ? this.getSelectionLabel(primary) : null,
      primaryWarnings: [...this.editorSelectionWarnings],
      canUndo: ed.canUndo(),
      canRedo: ed.canRedo(),
      clipboardCount: ed.getClipboardCount(),
      placedObjectCount: ed.placedObjects.length,
      editedBuildingCount: Object.keys(ed.buildingOverrides).length,
      customVehicleCount: ed.customVehicles.length,
      savedLayouts: ed.savedLayouts.map((l) => ({
        id: l.id,
        name: l.name,
        savedAt: l.savedAt,
        day: l.day,
      })),
    };
  }

  private wireHybridCitySyncLegacyAnchor(): void {
    // Anchor retained cleanly
  }

  private inferDistrictAt(x: number, z: number): DistrictId {
    if (Math.abs(x) < 82 && z >= 170) return 'vatican';
    if (x >= -126 && x <= -88 && z >= 50 && z <= 205) return 'historic';
    if (x >= 90) return z >= 125 ? 'recreation' : 'industrial';
    if (x <= -132) return 'residential';
    if (z <= 20 && Math.abs(x) < 42) return 'commercial';
    if (z >= 28 && z <= 44 && Math.abs(x) < 42) return 'residential';
    return 'business';
  }

  public setPlacementMode(blueprintId: string | null, districtId?: DistrictId): void {
    this.placementBlueprintId = blueprintId;
    if (districtId) this.placementDistrictId = districtId;
    this.emitSnapshot(true);
  }

  public setFollowCitizen(citizenId: string | null): void {
    if (citizenId) {
      this.controlledCitizenId = null;
      this.followCitizenId = citizenId;
      this.selectedCitizenId = citizenId;
      if (this.camMode === 'first') this.setCameraMode('follow');
    } else {
      this.followCitizenId = null;
    }
    this.emitSnapshot(true);
  }

  public setControlledCitizen(citizenId: string | null): void {
    if (citizenId) {
      const c = this.citySim.getCitizenById(citizenId);
      if (c) {
        c.insideBuilding = false;
        c.routeWaypoints = [];
        c.activityLabel = 'Player Controlled';
      }
      this.followCitizenId = null;
      this.controlledCitizenId = citizenId;
      this.selectedCitizenId = citizenId;
      if (this.camMode === 'first') this.setCameraMode('follow');
    } else {
      this.controlledCitizenId = null;
    }
    this.emitSnapshot(true);
  }

  public getPlayerWorldCoords(): { x: number; z: number; districtId: DistrictId } {
    return {
      x: Number(this.player.root.position.x.toFixed(1)),
      z: Number(this.player.root.position.z.toFixed(1)),
      districtId: this.getCurrentDistrictId(),
    };
  }

  public summonAlienVisitor(): void {
    this.citySim.spawnAlienArrival();
    this.alienPortalTimer = 9.0;
    this.emitSnapshot(true);
  }

  public setSimSpeed(speed: SimSpeed): void {
    this.citySim.setSpeed(speed);
    this.citySim.setActiveVehicleCount(this.city.cars.filter((c) => !c.isParked).length);
    this.emitSnapshot(true);
  }

  public getCitySim(): CitySimulation {
    return this.citySim;
  }

  public setCityTimeOfDay(hour: number, minute = 0): void {
    this.citySim.setTimeOfDay(hour, minute);
    this.emitSnapshot(true);
  }

  public setPopulationTarget(target: number): number {
    const actual = this.citySim.scalePopulation(target);
    this.emitSnapshot(true);
    return actual;
  }

  public getVehiclesSnapshot(): Array<{
    index: number;
    id: string;
    kind: string;
    x: number;
    z: number;
    speed: number;
    isParked: boolean;
    braking: boolean;
  }> {
    return this.city.cars.map((car, index) => ({
      index,
      id: car.id ?? `veh_${index}`,
      kind: car.kind,
      x: Number(car.group.position.x.toFixed(1)),
      z: Number(car.group.position.z.toFixed(1)),
      speed: Number(car.currentSpeed.toFixed(2)),
      isParked: Boolean(car.isParked),
      braking: Boolean(car.braking),
    }));
  }

  public toggleVehicleParked(index: number): boolean {
    const car = this.city.cars[index];
    if (!car) return false;
    car.isParked = !car.isParked;
    if (car.isParked) {
      car.currentSpeed = 0;
      car.vx = 0;
      car.vz = 0;
      car.braking = true;
    } else {
      car.braking = false;
    }
    this.citySim.setActiveVehicleCount(this.city.cars.filter((c) => !c.isParked).length);
    this.citySim.society.logAudit(
      'admin',
      'transportation',
      car.isParked ? 'Park Vehicle' : 'Resume Vehicle',
      `${car.id ?? `veh_${index}`} (${car.kind})`
    );
    this.emitSnapshot(true);
    return car.isParked;
  }

  public emitCityRefresh(): void {
    this.citySim.setActiveVehicleCount(this.city.cars.filter((c) => !c.isParked).length);
    this.emitSnapshot(true);
  }

  public setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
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

  public inviteVoxelCharacter(archetype: VoxelArchetype | CharacterArchetype): void {
    this.citySim.spawnVoxelVisitor(archetype);
    this.emitSnapshot(true);
  }

  public setBalanceLabelsCallback(cb: ((labels: ProjectedBalanceLabel[]) => void) | null): void {
    this.balanceLabelsCb = cb;
  }

  public setShowBalanceLabels(show: boolean): void {
    this.showBalanceLabels = show;
    if (!show) this.balanceLabelsCb?.([]);
  }

  public selectCitizen(id: string | null): void {
    this.selectedCitizenId = id;
    this.callbacks.onSelectCitizen?.(id);
    this.emitSnapshot(true);
  }

  public getCitizenById(id: string): CitizenRecord | null {
    return this.citySim.getCitizenById(id);
  }

  public setAnalogMove(x: number, y: number): void {
    this.analogMoveX = Math.max(-1, Math.min(1, x));
    this.analogMoveY = Math.max(-1, Math.min(1, y));
  }

  public setAnalogLook(x: number, y: number): void {
    this.analogLookX = Math.max(-1.5, Math.min(1.5, x));
    this.analogLookY = Math.max(-1.5, Math.min(1.5, y));
  }

  public setControlPreferences(prefs: {
    mouseSensitivity?: number;
    touchSensitivity?: number;
    invertY?: boolean;
    showBalanceLabels?: boolean;
  }): void {
    if (prefs.mouseSensitivity !== undefined) this.mouseSensitivity = prefs.mouseSensitivity;
    if (prefs.touchSensitivity !== undefined) this.touchSensitivity = prefs.touchSensitivity;
    if (prefs.invertY !== undefined) this.invertY = prefs.invertY;
    if (prefs.showBalanceLabels !== undefined) this.setShowBalanceLabels(prefs.showBalanceLabels);
  }

  public enterHome(homeId: BuildingId): void {
    const anchor = this.homeInteriors.anchorsByHome[homeId];
    if (!anchor) {
      this.enterBuilding(homeId);
      return;
    }
    this.exitBuilding();
    this.resetFlyState();
    this.currentHomeId = homeId;
    this.playerFloorY = 0;
    this.player.root.position.set(anchor.entryPos[0], 0, anchor.entryPos[1]);
    this.yaw = 0;
    this.pitch = -0.06;
    this.player.root.rotation.y = this.yaw;
    playDoorSound(this.soundEnabled, true, false);
    this.emitSnapshot(true);
  }

  public exitHome(): void {
    const homeId = this.currentHomeId;
    this.currentHomeId = null;
    this.resetFlyState();
    this.playerFloorY = 0;
    playDoorSound(this.soundEnabled, false, false);
    if (homeId) {
      const def = CITY_BUILDINGS.find((b) => b.id === homeId);
      if (def) {
        this.player.root.position.set(def.doorPos[0], 0, def.doorPos[1] - 1.2);
        this.yaw = Math.PI;
        this.pitch = -0.04;
        this.player.root.rotation.y = this.yaw;
        this.emitSnapshot(true);
        return;
      }
    }
    this.teleportToPlace('shop');
  }

  public enterBuilding(buildingId: BuildingId): { entered: boolean; reason?: string } {
    const def = getBuildingDef(buildingId);
    if (def.id === 'shop') {
      this.exitHome();
      this.exitBuilding();
      this.teleportToPlace('shop');
      return { entered: true };
    }
    if (this.homeInteriors.anchorsByHome[def.id]) {
      this.enterHome(def.id);
      return { entered: true };
    }
    if (!def.enterable || def.interiorCategory === 'none') {
      return { entered: false, reason: `${def.shortLabel} is an exterior monument.` };
    }
    if (def.kind !== 'home' && !def.is24h && !this.citySim.isBuildingOpen(def.id)) {
      playDoorSound(this.soundEnabled, false, true);
      return { entered: false, reason: `${def.name} is currently CLOSED.` };
    }

    if (this.currentHomeId) this.currentHomeId = null;
    this.resetFlyState();
    this.city.setBuildingDoorOpen(def.id, true);
    const session = this.interiorManager.loadInterior(def, this.citySim.minuteOfDay);
    this.activeInterior = session;
    this.currentBuildingId = def.id;
    this.collision.setInteriorColliders(session.colliders, session.stairRamp);
    this.playerFloorY = 0;
    this.player.root.position.set(session.entryPos[0], 0, session.entryPos[1]);
    this.yaw = 0;
    this.pitch = -0.05;
    this.player.root.rotation.y = this.yaw;
    playDoorSound(this.soundEnabled, true, false);
    this.emitSnapshot(true);
    return { entered: true };
  }

  public exitBuilding(): void {
    if (!this.activeInterior) {
      this.currentBuildingId = null;
      return;
    }
    const prevDef = this.activeInterior.building;
    this.interiorManager.unloadActiveInterior();
    this.activeInterior = null;
    this.currentBuildingId = null;
    this.resetFlyState();
    this.collision.setInteriorColliders([], null);
    this.playerFloorY = 0;
    this.city.setBuildingDoorOpen(prevDef.id, false);
    playDoorSound(this.soundEnabled, false, false);
    this.player.root.position.set(prevDef.doorPos[0], 0, prevDef.doorPos[1]);
    this.yaw = prevDef.facingYaw;
    this.pitch = -0.04;
    this.player.root.rotation.y = this.yaw;
    this.emitSnapshot(true);
  }

  public toggleInteriorDoor(doorId: string): boolean {
    if (!this.activeInterior) return false;
    if (doorId === 'exit') {
      this.exitBuilding();
      return true;
    }
    const open = this.interiorManager.toggleInnerDoor(doorId);
    playDoorSound(this.soundEnabled, open, false);
    return open;
  }

  public getSerializedCitySim(): PersistedCitySim {
    return this.citySim.serialize();
  }

  public teleportToPlace(placeId: CityPlaceId): void {
    this.currentHomeId = null;
    if (this.activeInterior) this.exitBuilding();
    this.resetFlyState();
    const place = getCityPlace(placeId);
    this.playerFloorY = 0;
    this.player.root.position.set(place.position[0], 0, place.position[2]);
    this.yaw = place.lookYaw;
    this.pitch = -0.04;
    this.player.root.rotation.y = this.yaw;
    this.emitSnapshot(true);
  }

  public teleportToDistrict(districtId: DistrictId): void {
    this.currentHomeId = null;
    if (this.activeInterior) this.exitBuilding();
    this.resetFlyState();
    const dist = DISTRICT_MAP[districtId];
    this.playerFloorY = 0;
    this.player.root.position.set(dist.teleportPos[0], 0, dist.teleportPos[2]);
    this.yaw = dist.teleportYaw;
    this.pitch = -0.04;
    this.player.root.rotation.y = this.yaw;
    this.emitSnapshot(true);
  }

  public teleportToBuilding(buildingId: BuildingId): void {
    this.currentHomeId = null;
    if (this.activeInterior) this.exitBuilding();
    this.resetFlyState();
    const def = getBuildingDef(buildingId);
    this.playerFloorY = 0;
    const frontSignZ = Math.cos(def.facingYaw) >= 0 ? 1 : -1;
    const standOffsetZ = Math.abs(Math.sin(def.facingYaw)) > 0.7 ? 0 : frontSignZ * 1.4;
    const standOffsetX = Math.abs(Math.sin(def.facingYaw)) > 0.7 ? (Math.sin(def.facingYaw) > 0 ? 1.4 : -1.4) : 0;
    this.player.root.position.set(def.doorPos[0] + standOffsetX, 0, def.doorPos[1] + standOffsetZ);
    this.yaw = (def.facingYaw + Math.PI) % (Math.PI * 2);
    this.pitch = -0.03;
    this.player.root.rotation.y = this.yaw;
    this.emitSnapshot(true);
  }

  public runWorldValidation(): WorldValidationReport {
    return validateCityWorld(CITY_BUILDINGS, CITY_ROAD_RECTS, (id) => this.collision.hasBuildingCollider(id));
  }

  public getPerfMetrics(): WorldPerfMetrics {
    const info = this.renderer.info;
    const cm = this.lastCollisionMetrics;
    return {
      fps: Math.round(this.fpsAvg),
      frameMs: Math.round(this.lastFrameMs * 10) / 10,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      totalBuildings: CITY_BUILDINGS.length,
      visibleBuildings: CITY_BUILDINGS.length,
      totalCitizens: this.citySim.getSnapshot().citizens.length,
      activeRigs: this.citizenRigs.size,
      loadedInteriors: this.interiorManager.getLoadedInteriorCount(),
      collision: {
        charChecks: cm.charChecks,
        vehChecks: cm.vehChecks,
        charSeparations: cm.charSeparations,
        vehCollisions: cm.vehCollisions,
        pedContacts: cm.pedContacts,
        staticClamps: cm.staticClamps,
        tunnelPreventions: cm.tunnelPreventions,
        stuckEscapes: cm.stuckEscapes,
        lastStepMs: Math.round(cm.lastStepMs * 100) / 100,
        avgStepMs: getSharedPhysicsEngine().getAverageStepMs(),
        substepsExecuted: cm.substepsExecuted,
        colliderCount: this.collision.getColliderCount(),
      },
    };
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
    key: 'left' | 'right' | 'up' | 'down' | 'turnLeft' | 'turnRight' | 'sprint' | 'flyUp' | 'flyDown',
    active: boolean
  ): void {
    this.input[key] = active;
  }

  public updateStock(stockByCode: Record<SlotCode, number>): void {
    this.machine.updateStock(stockByCode);
  }

  public getCurrentDistrictId(): DistrictId {
    if (this.activeInterior) return this.activeInterior.building.districtId;
    const p = this.player.root.position;
    if (Math.abs(p.x) < 82 && p.z >= 170) return 'vatican';
    if (p.x >= -126 && p.x <= -88 && p.z >= 50 && p.z <= 205) return 'historic';
    if (p.x >= 90) return p.z >= 125 ? 'recreation' : 'industrial';
    if (p.x <= -132) return 'residential';
    if (p.z <= 20 && Math.abs(p.x) < 42) return 'commercial';
    if (p.z >= 28 && p.z <= 44 && Math.abs(p.x) < 42) return 'residential';
    return 'business';
  }

  public getCurrentPlace(): CityPlaceId {
    const p = this.player.root.position;
    if (p.z < 8.4 && p.x > -10.8 && p.x < 10.8 && p.z > -5) return 'shop';
    if (p.z > 17.5 && p.z < 28 && p.x < -5.5 && p.x > -22) return 'market';
    if (p.z > 17.5 && p.z < 28 && p.x >= -5.5 && p.x < 7.5) return 'arcade';
    if (p.z > 17.5 && p.z < 28 && p.x >= 7.5 && p.x < 22) return 'cafe';
    if (p.x > 10.5 && p.z <= 12.5) return 'plaza';
    return 'plaza';
  }

  private nearestDoorBuilding: { id: BuildingId; label: string } | null = null;

  public getProximity(): ProximityZone {
    const p = this.player.root.position;
    this.nearestDoorBuilding = null;
    if (this.activeInterior) {
      const ed = this.activeInterior.exitDoorPos;
      if (Math.hypot(p.x - ed[0], p.z - ed[1]) < 3.0) return 'interior_exit';
      return 'building_door';
    }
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

    // Check closest enterable building doorway across all 275 buildings!
    let bestD = 3.6;
    for (let i = 0; i < CITY_BUILDINGS.length; i++) {
      const b = CITY_BUILDINGS[i];
      if (!b.enterable || b.id === 'shop') continue;
      const dist = Math.hypot(p.x - b.doorPos[0], p.z - b.doorPos[1]);
      if (dist < bestD) {
        bestD = dist;
        this.nearestDoorBuilding = {
          id: b.id,
          label: `${this.citySim.isBuildingOpen(b.id) ? 'Enter' : 'Closed:'} ${b.shortLabel}`,
        };
      }
    }
    if (this.nearestDoorBuilding) return 'building_door';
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

    const itemCfg = getItemByCode(code);
    if (front.citizenId && !front.isAlien) {
      const charged = this.citySim.chargeCitizenForVending(front.citizenId, itemCfg.priceCents);
      if (!charged) {
        front.stage = 'leaving_to_door';
        front.rig.currentMood = 'angry';
        drawBubbleCanvas(front.bubbleCanvas, 'LOW CASH', '#fb7185', 100, false, false);
        front.bubbleTex.needsUpdate = true;
        this.emitSnapshot(true);
        return {
          servedCustomer: false,
          tipCents: 0,
          wantCode: null,
          isVip: false,
          isAlien: false,
          archetype: front.archetype,
        };
      }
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
      child.userData.citizenId = citizen.id;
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

    const flyAltRounded = Math.round(this.flyHeight);
    const editorSelKey = this.editorSelection.map((s) => `${s.kind}:${s.id}`).join(',');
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
      this.flyMode !== this.lastFlyMode ||
      flyAltRounded !== this.lastFlyAlt ||
      this.followCitizenId !== this.lastFollowCitizenId ||
      this.controlledCitizenId !== this.lastControlledCitizenId ||
      this.placementBlueprintId !== this.lastPlacementBlueprintId ||
      this.editorActive !== this.lastEditorActiveState ||
      this.editorTool !== this.lastEditorToolState ||
      editorSelKey !== this.lastEditorSelectionKey ||
      this.armedAssetId !== this.lastArmedAssetIdState ||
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
    this.lastFlyMode = this.flyMode;
    this.lastFlyAlt = flyAltRounded;
    this.lastFollowCitizenId = this.followCitizenId;
    this.lastControlledCitizenId = this.controlledCitizenId;
    this.lastPlacementBlueprintId = this.placementBlueprintId;
    this.lastEditorActiveState = this.editorActive;
    this.lastEditorToolState = this.editorTool;
    this.lastEditorSelectionKey = editorSelKey;
    this.lastArmedAssetIdState = this.armedAssetId;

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
      aimBuildingId: this.lastAimBuildingId ?? this.nearestDoorBuilding?.id ?? null,
      aimDoorLabel: this.nearestDoorBuilding?.label ?? (this.activeInterior ? `Exit ${this.activeInterior.building.shortLabel}` : null),
      aimCitizenId: this.lastAimCitizenId,
      selectedCitizenId: this.selectedCitizenId,
      followCitizenId: this.followCitizenId,
      controlledCitizenId: this.controlledCitizenId,
      placementModeBlueprintId: this.placementBlueprintId,
      currentHomeId: this.currentHomeId,
      currentBuildingId: this.currentBuildingId,
      flyMode: this.flyMode,
      flyAltitude: flyAltRounded,
      mysteryCrateActive: this.mysteryCrateActive,
      litterCount,
      currentPlace,
      currentDistrictId: this.getCurrentDistrictId(),
      workerStatus: { ...this.workerStatus },
      citySim: this.citySim.getSnapshot(),
      perf: this.getPerfMetrics(),
      worldEditor: this.buildWorldEditorSnapshot(),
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
    const realMs = Math.max(1, now - this.prevTime);
    const dt = Math.min(0.05, Math.max(0.001, realMs / 1000));
    this.prevTime = now;
    this.lastFrameMs = this.lastFrameMs * 0.88 + realMs * 0.12;
    this.fpsAvg = this.fpsAvg * 0.9 + (1000 / Math.max(1, this.lastFrameMs)) * 0.1;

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

    // Player movement, universal world collision, flight physics & interior stair elevation
    if (this.input.turnLeft) this.yaw += 1.9 * dt;
    if (this.input.turnRight) this.yaw -= 1.9 * dt;

    // Vertical flight elevation (takeoff lift, ascend/descend, roof landing, ceiling clamp)
    const maxFlyH = this.getMaxFlyHeight();
    const pxNow = this.player.root.position.x;
    const pzNow = this.player.root.position.z;
    const isOutdoor = !this.activeInterior && !this.currentHomeId;
    const outdoorSupportY = isOutdoor
      ? this.collision.getSupportHeightAt(pxNow, pzNow, this.playerFloorY + this.flyHeight, 0.34)
      : 0;
    const outdoorCeilY = isOutdoor
      ? this.collision.getCeilingHeightAt(pxNow, pzNow, this.playerFloorY + this.flyHeight, 0.32)
      : Infinity;
    const effectiveMaxTotalY = Number.isFinite(outdoorCeilY)
      ? Math.max(0, Math.min(maxFlyH, outdoorCeilY - 1.68))
      : maxFlyH;

    if (this.flyMode) {
      const vDir = (this.input.flyUp ? 1 : 0) - (this.input.flyDown ? 1 : 0);
      if (vDir !== 0) {
        this.flyTargetLift = 0;
        const vSpeed = this.input.sprint ? 19 : 11;
        const nextTotal = THREE.MathUtils.clamp(
          this.playerFloorY + this.flyHeight + vDir * vSpeed * dt,
          outdoorSupportY,
          effectiveMaxTotalY
        );
        this.flyHeight = Math.max(0, nextTotal - this.playerFloorY);
      } else if (this.flyTargetLift > 0) {
        const targetAbs = Math.min(this.playerFloorY + this.flyTargetLift, effectiveMaxTotalY);
        const curAbs = this.playerFloorY + this.flyHeight;
        const dampedAbs = THREE.MathUtils.damp(curAbs, targetAbs, 6, dt);
        this.flyHeight = Math.max(0, dampedAbs - this.playerFloorY);
        if (Math.abs(targetAbs - dampedAbs) < 0.04) {
          this.flyHeight = Math.max(0, targetAbs - this.playerFloorY);
          this.flyTargetLift = 0;
        }
      }
      // Keep feet above roof surface and head below overhead roof slab when flying over/under roofs
      const clampedAbs = THREE.MathUtils.clamp(this.playerFloorY + this.flyHeight, outdoorSupportY, effectiveMaxTotalY);
      this.flyHeight = Math.max(0, clampedAbs - this.playerFloorY);
    } else if (this.flyLanding) {
      const landTargetY = isOutdoor ? outdoorSupportY : 0;
      const curAbs = this.playerFloorY + this.flyHeight;
      const nextAbs = THREE.MathUtils.damp(curAbs, landTargetY, 5.5, dt);
      if (Math.abs(nextAbs - landTargetY) <= 0.05 || nextAbs <= landTargetY) {
        this.playerFloorY = landTargetY;
        this.flyHeight = 0;
        this.flyLanding = false;
        this.player.root.rotation.x = 0;
        this.flyRing.visible = false;
      } else {
        this.playerFloorY = Math.min(this.playerFloorY, landTargetY);
        this.flyHeight = Math.max(0, nextAbs - this.playerFloorY);
      }
    } else if (isOutdoor) {
      // Standing/walking outdoors: smoothly stay on top of roof surface OR descend when stepping off edge
      if (Math.abs(this.playerFloorY - outdoorSupportY) > 0.02) {
        const dropRate = outdoorSupportY < this.playerFloorY ? 7.5 : 18.0;
        this.playerFloorY = THREE.MathUtils.damp(this.playerFloorY, outdoorSupportY, dropRate, dt);
        if (Math.abs(this.playerFloorY - outdoorSupportY) < 0.03) {
          this.playerFloorY = outdoorSupportY;
        }
      }
    }

    const airborne = this.flyMode || this.flyHeight > 0.12;
    this.flyRing.visible = airborne;
    if (airborne) {
      this.flyRing.rotation.y += 2.2 * dt;
      const ringPulse = 1 + Math.sin(nowSec * 5.0) * 0.06;
      this.flyRing.scale.set(ringPulse, 1, ringPulse);
    }

    // Analog right-stick look support (gamepad / virtual camera)
    if (Math.abs(this.analogLookX) > 0.001 || Math.abs(this.analogLookY) > 0.001) {
      this.yaw -= this.analogLookX * 2.2 * dt;
      const minPitch = this.flyMode ? -1.25 : -0.52;
      const maxPitch = this.flyMode ? 1.05 : 0.52;
      this.pitch = THREE.MathUtils.clamp(this.pitch - this.analogLookY * 1.6 * dt, minPitch, maxPitch);
      this.player.root.rotation.y = this.yaw;
    }

    const rawR = ((this.input.right ? 1 : 0) - (this.input.left ? 1 : 0)) + this.analogMoveX;
    const rawF = ((this.input.up ? 1 : 0) - (this.input.down ? 1 : 0)) + this.analogMoveY;
    let moving = false;

    const controlledCit = this.controlledCitizenId
      ? this.citySim.citizens.find((c) => c.id === this.controlledCitizenId) ?? null
      : null;

    const pushMag = Math.hypot(this.playerPushVx, this.playerPushVz);
    if (this.camMode === 'editor' && (rawR !== 0 || rawF !== 0)) {
      const panSpeed = Math.max(14, this.editorCameraDist * 0.85) * (this.input.sprint ? 1.9 : 1.0);
      const sinY = Math.sin(this.editorCameraYaw);
      const cosY = Math.cos(this.editorCameraYaw);
      const vx = -sinY * rawF + cosY * rawR;
      const vz = -cosY * rawF - sinY * rawR;
      this.editorCameraTarget.x = THREE.MathUtils.clamp(this.editorCameraTarget.x + vx * panSpeed * dt, -185, 185);
      this.editorCameraTarget.z = THREE.MathUtils.clamp(this.editorCameraTarget.z + vz * panSpeed * dt, -10, 260);
    } else if (controlledCit && (rawR !== 0 || rawF !== 0)) {
      moving = Math.hypot(rawR, rawF) > 0.08;
      const len = Math.max(1, Math.hypot(rawR, rawF));
      const nr = rawR / len;
      const nf = rawF / len;
      const speed = this.input.sprint ? 9.5 : 5.4;
      const res = this.collision.resolveCircleMove(
        controlledCit.x + nr * speed * dt,
        controlledCit.z - nf * speed * dt,
        0.46,
        false,
        { xMin: -182, xMax: 182, zMin: -6, zMax: 256 },
        0
      );
      controlledCit.x = res.x;
      controlledCit.z = res.z;
      controlledCit.insideBuilding = false;
      controlledCit.routeWaypoints = [];
      controlledCit.activityLabel = 'Player Controlled';
      this.citizenVisualPos.set(controlledCit.id, { x: res.x, z: res.z });
    } else if (rawR !== 0 || rawF !== 0 || pushMag > 0.04) {
      moving = Math.hypot(rawR, rawF) > 0.08;
      const rawMag = Math.hypot(rawR, rawF);
      const len = Math.max(1, rawMag);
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
      const moveSpeed = airborne
        ? this.input.sprint
          ? 26.0
          : 13.5
        : this.input.sprint
          ? 11.2
          : 6.4;
      const rawNextX = prevX + (vx * moveSpeed + this.playerPushVx) * dt;
      const rawNextZ = prevZ + (vz * moveSpeed + this.playerPushVz) * dt;
      this.playerPushVx = THREE.MathUtils.damp(this.playerPushVx, 0, 9, dt);
      this.playerPushVz = THREE.MathUtils.damp(this.playerPushVz, 0, 9, dt);

      let nextX = rawNextX;
      let nextZ = rawNextZ;
      const currentTotalY = this.playerFloorY + this.flyHeight;

      if (this.activeInterior) {
        const resolved = this.collision.resolveCircleMove(
          rawNextX,
          rawNextZ,
          0.46,
          true,
          this.activeInterior.bounds,
          currentTotalY
        );
        nextX = resolved.x;
        nextZ = resolved.z;
        this.playerFloorY = THREE.MathUtils.damp(
          this.playerFloorY,
          this.collision.getInteriorFloorY(nextX, nextZ),
          14,
          dt
        );
      } else if (this.currentHomeId) {
        const anchor = this.homeInteriors.anchorsByHome[this.currentHomeId];
        if (anchor) {
          const hw = anchor.theme.roomW / 2 - 0.7;
          const hd = anchor.theme.roomD / 2 - 0.7;
          nextX = THREE.MathUtils.clamp(rawNextX, anchor.theme.originX - hw, anchor.theme.originX + hw);
          nextZ = THREE.MathUtils.clamp(rawNextZ, anchor.theme.originZ - hd, anchor.theme.originZ + hd);
        }
        this.playerFloorY = 0;
      } else {
        const resolved = this.collision.resolveCircleMove(
          rawNextX,
          rawNextZ,
          0.48,
          false,
          {
            xMin: -182,
            xMax: 182,
            zMin: -6,
            zMax: 256,
          },
          currentTotalY
        );
        nextX = resolved.x;
        nextZ = resolved.z;
        const nextSupport = this.collision.getSupportHeightAt(nextX, nextZ, currentTotalY, 0.34);
        if (this.flyMode || this.flyLanding) {
          // Keep current totalY continuous when crossing over/off a building roof edge
          const keepTotal = Math.max(nextSupport, currentTotalY);
          this.playerFloorY = nextSupport;
          this.flyHeight = Math.max(0, keepTotal - this.playerFloorY);
        } else {
          // Walking on top of a roof follows sloped peaks; stepping off edge drops smoothly next frames
          this.playerFloorY = nextSupport >= this.playerFloorY - 0.05
            ? THREE.MathUtils.damp(this.playerFloorY, nextSupport, 18, dt)
            : THREE.MathUtils.damp(this.playerFloorY, nextSupport, 7.5, dt);
        }
      }

      this.player.root.position.x = nextX;
      this.player.root.position.z = nextZ;
      if (this.camMode !== 'first') this.player.root.rotation.y = Math.atan2(vx, vz);

      if (airborne) {
        // Superhero gliding pose when moving in flight
        this.player.legL.rotation.x = THREE.MathUtils.damp(this.player.legL.rotation.x, 0.42, 8, dt);
        this.player.legR.rotation.x = THREE.MathUtils.damp(this.player.legR.rotation.x, 0.34, 8, dt);
        this.player.armL.rotation.x = THREE.MathUtils.damp(this.player.armL.rotation.x, 0.55, 8, dt);
        this.player.armR.rotation.x = THREE.MathUtils.damp(this.player.armR.rotation.x, 0.55, 8, dt);
        if (this.camMode !== 'first') {
          this.player.root.rotation.x = THREE.MathUtils.damp(this.player.root.rotation.x, 0.28, 7, dt);
        }
      } else {
        this.player.root.rotation.x = THREE.MathUtils.damp(this.player.root.rotation.x, 0, 10, dt);
        // Surface footsteps
        const surface =
          this.activeInterior && (this.activeInterior.building.interiorCategory === 'vatican_basilica' || this.activeInterior.building.interiorCategory === 'vatican_chapel' || this.activeInterior.building.interiorCategory === 'museum')
            ? 'marble'
            : this.currentHomeId
            ? 'wood'
            : Math.abs(nextX) < 82 && nextZ >= 170
            ? 'marble'
            : 'stone';
        playFootstepSound(this.soundEnabled, surface, this.input.sprint);

        const strideFreq = this.input.sprint ? 0.019 : 0.013;
        const stride = Math.sin(now * strideFreq) * (this.input.sprint ? 0.72 : 0.56);
        this.player.legL.rotation.x = stride;
        this.player.legR.rotation.x = -stride;
        this.player.armL.rotation.x = -stride * 0.7;
        this.player.armR.rotation.x = stride * 0.7;
      }
    } else if (airborne) {
      // Relaxed hovering pose when stationary in midair
      this.player.root.rotation.x = THREE.MathUtils.damp(this.player.root.rotation.x, 0, 8, dt);
      this.player.legL.rotation.x = THREE.MathUtils.damp(this.player.legL.rotation.x, 0.16, 8, dt);
      this.player.legR.rotation.x = THREE.MathUtils.damp(this.player.legR.rotation.x, -0.08, 8, dt);
      this.player.armL.rotation.x = THREE.MathUtils.damp(this.player.armL.rotation.x, 0.24, 8, dt);
      this.player.armR.rotation.x = THREE.MathUtils.damp(this.player.armR.rotation.x, 0.24, 8, dt);
    } else {
      this.player.root.rotation.x = THREE.MathUtils.damp(this.player.root.rotation.x, 0, 10, dt);
      this.player.legL.rotation.x = THREE.MathUtils.damp(this.player.legL.rotation.x, 0, 12, dt);
      this.player.legR.rotation.x = THREE.MathUtils.damp(this.player.legR.rotation.x, 0, 12, dt);
      this.player.armL.rotation.x = THREE.MathUtils.damp(this.player.armL.rotation.x, 0, 12, dt);
      this.player.armR.rotation.x = THREE.MathUtils.damp(this.player.armR.rotation.x, 0, 12, dt);
    }

    // Spatial distance ambient chime (Vatican bells / Fountain water / Main avenue)
    if (!this.activeInterior && !this.currentHomeId) {
      const px = this.player.root.position.x;
      const pz = this.player.root.position.z;
      const fDist = Math.hypot(px - this.city.fountainPos.x, pz - this.city.fountainPos.z);
      if (Math.abs(px) < 48 && pz >= 172) {
        updateSpatialAmbience(this.soundEnabled, 'vatican', 0.8);
      } else if (fDist < 12) {
        updateSpatialAmbience(this.soundEnabled, 'fountain', 1 - fDist / 12);
      } else if (Math.abs(pz - 15.8) < 9) {
        updateSpatialAmbience(this.soundEnabled, 'avenue', 0.55);
      }
    } else if (
      this.activeInterior &&
      (this.activeInterior.building.interiorCategory === 'vatican_basilica' ||
        this.activeInterior.building.interiorCategory === 'vatican_chapel')
    ) {
      updateSpatialAmbience(this.soundEnabled, 'vatican', 0.9);
    }

    // Wave/Dance emote animation + hover bob on player avatar
    const hoverBob = airborne ? Math.sin(nowSec * 3.6) * 0.11 : 0;
    const baseY = this.playerFloorY + this.flyHeight + hoverBob;
    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      const t = (1.4 - this.emoteTimer) * 9.5;
      this.player.root.position.y = baseY + Math.abs(Math.sin(t)) * 0.34;
      this.player.armR.rotation.x = -2.6 + Math.sin(t * 2) * 0.45;
      this.player.armL.rotation.x = -1.6 + Math.cos(t * 2) * 0.35;
    } else {
      this.player.root.position.y = baseY;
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

    // Advance interconnected City Simulation (166 citizens, 275 buildings!)
    this.citySim.tick(dt);
    const shopIsOpen = this.citySim.isBuildingOpen('shop');
    this.storefront.setShopOpenState(shopIsOpen);
    for (let i = 0; i < CITY_BUILDINGS.length; i++) {
      const b = CITY_BUILDINGS[i];
      if (b.id !== 'shop') this.city.setBuildingOpenState(b.id, this.citySim.isBuildingOpen(b.id));
    }

    if (this.alienPortalTimer > 0) this.alienPortalTimer -= dt;
    const simSnap = this.citySim.getSnapshot();
    const alienActive = this.alienPortalTimer > 0 || simSnap.population.aliensActive > 0;
    this.interiorManager.animateActiveInterior(dt);

    // Distance-Culled Proximity Rig Pool with 4-Tier Simulation Detail (<= 56 active rigs)
    const MAX_ACTIVE_RIGS = 56;
    const px = this.player.root.position.x;
    const pz = this.player.root.position.z;

    this.currentFrameCount++;
    const shouldResort = (this.currentFrameCount - this.lastRankedSortFrame) >= 6 || this.cachedActiveSlice.length === 0;
    if (shouldResort) {
      this.lastRankedSortFrame = this.currentFrameCount;
      this.rankedBuffer.length = 0;
      for (let i = 0; i < simSnap.citizens.length; i++) {
        const c = simSnap.citizens[i];
        const inCoreHome =
          (c.state === 'at_home' || c.state === 'sleeping') &&
          !!c.homeId &&
          !!this.homeInteriors.anchorsByHome[c.homeId];
        if (!inCoreHome && c.insideBuilding) continue;
        if (inCoreHome) {
          this.rankedBuffer.push({ c, dSq: 0, inHome: true });
        } else {
          const dx = c.x - px;
          const dz = c.z - pz;
          const dSq = dx * dx + dz * dz;
          if (dSq < 120 * 120 || this.camMode !== 'first') {
            this.rankedBuffer.push({ c, dSq, inHome: false });
          }
        }
      }
      this.rankedBuffer.sort((a, b) => a.dSq - b.dSq);
      this.cachedActiveSlice = this.rankedBuffer.slice(0, MAX_ACTIVE_RIGS);
    }
    const activeSlice = this.cachedActiveSlice;

    const seenIds = new Set<string>();
    const homeSlotCounters: Record<string, number> = {};
    let builtThisFrame = 0;

    // Unified Collision Physics: build active agent list (NPCs + Grounded Player)
    this.collidablesBuffer.length = 0;
    const collidables = this.collidablesBuffer;
    const agentCitizenMap = new Map<string, { c: CitizenRecord; inHome: boolean }>();
    const playerGrounded = !this.activeInterior && !this.currentHomeId && this.flyHeight < 1.8;
    const playerAgent: CollidableAgent | null = playerGrounded
      ? {
          id: '__player__',
          x: this.player.root.position.x,
          z: this.player.root.position.z,
          radius: 0.48,
          vx: 0,
          vz: 0,
          isPlayer: true,
          pushVx: this.playerPushVx,
          pushVz: this.playerPushVz,
        }
      : null;
    if (playerAgent) collidables.push(playerAgent);

    for (let i = 0; i < activeSlice.length; i++) {
      const { c, inHome } = activeSlice[i];
      seenIds.add(c.id);
      if (!inHome && !c.insideBuilding) {
        let vis = this.citizenVisualPos.get(c.id);
        if (!vis) {
          vis = { x: c.x, z: c.z };
          this.citizenVisualPos.set(c.id, vis);
        } else {
          // Gently blend simulation coordinate toward physical collision offset
          vis.x = THREE.MathUtils.damp(vis.x, c.x, 7.5, dt);
          vis.z = THREE.MathUtils.damp(vis.z, c.z, 7.5, dt);
        }
        let push = this.citizenPushVel.get(c.id);
        if (!push) {
          push = { vx: 0, vz: 0 };
          this.citizenPushVel.set(c.id, push);
        }
        vis.x += push.vx * dt;
        vis.z += push.vz * dt;
        push.vx = THREE.MathUtils.damp(push.vx, 0, 8, dt);
        push.vz = THREE.MathUtils.damp(push.vz, 0, 8, dt);

        const ag: CollidableAgent = {
          id: c.id,
          x: vis.x,
          z: vis.z,
          radius: 0.44,
          vx: 0,
          vz: 0,
          pushVx: push.vx,
          pushVz: push.vz,
        };
        collidables.push(ag);
        agentCitizenMap.set(c.id, { c, inHome });
      }
    }

    // Unified fixed-timestep PBD crowd separation, SAT vehicle OBB physics, lane-dodge & CCD
    const ewGreen = Math.floor(nowSec / 12) % 2 === 0;
    const { overrides: vehicleStates, metrics: physMetrics } = stepCityPhysics(
      dt,
      this.city.cars,
      collidables,
      this.collision,
      ewGreen,
      { xMin: -182, xMax: 182, zMin: -6, zMax: 256 }
    );
    this.lastCollisionMetrics = physMetrics;
    this.city.updateCityVisuals(nowSec, dt, alienActive, simSnap.minuteOfDay, vehicleStates);

    // Write back physics-corrected positions & knockback impulses
    for (let i = 0; i < collidables.length; i++) {
      const ag = collidables[i];
      if (ag.isPlayer) {
        const res = this.collision.resolveCircleMove(ag.x, ag.z, 0.48, false, {
          xMin: -182,
          xMax: 182,
          zMin: -6,
          zMax: 256,
        }, this.playerFloorY + this.flyHeight);
        this.player.root.position.x = res.x;
        this.player.root.position.z = res.z;
        this.playerPushVx = ag.pushVx ?? 0;
        this.playerPushVz = ag.pushVz ?? 0;
      } else {
        this.citizenVisualPos.set(ag.id, { x: ag.x, z: ag.z });
        this.citizenPushVel.set(ag.id, { vx: ag.pushVx ?? 0, vz: ag.pushVz ?? 0 });
      }
    }

    this.projectedLabelsBuffer.length = 0;
    const projectedLabels = this.projectedLabelsBuffer;
    const viewW = this.container.clientWidth || 1;
    const viewH = this.container.clientHeight || 1;

    for (let i = 0; i < activeSlice.length; i++) {
      const { c, inHome } = activeSlice[i];
      let rig = this.citizenRigs.get(c.id);
      if (!rig) {
        if (builtThisFrame >= 4 && !inHome) continue;
        builtThisFrame += 1;
        // Rig Pooling: reuse inactive rig if available to avoid constructing new geometry
        if (this.inactiveRigPool.length > 0) {
          rig = this.inactiveRigPool.pop()!;
          rig.root.position.set(c.x, 0, c.z);
          rig.root.visible = true;
          rig.root.traverse((child) => {
            child.userData.interactive = 'customer';
            child.userData.citizenId = c.id;
          });
          this.scene.add(rig.root);
          this.citizenRigs.set(c.id, rig);
        } else {
          rig = buildChibiCharacter(c.archetype, this.shadowTex, { scale: c.isAlien ? 1.24 : 1.18 });
          rig.root.position.set(c.x, 0, c.z);
          rig.root.traverse((child) => {
            child.userData.interactive = 'customer';
            child.userData.citizenId = c.id;
          });
          this.scene.add(rig.root);
          this.citizenRigs.set(c.id, rig);
        }
      }

      if (inHome && c.homeId) {
        const anchor = this.homeInteriors.anchorsByHome[c.homeId];
        if (anchor) {
          const slotIdx = homeSlotCounters[c.homeId] ?? 0;
          homeSlotCounters[c.homeId] = slotIdx + 1;
          rig.root.visible = true;
          if (c.state === 'sleeping') {
            const bed = anchor.bedSlots[slotIdx % anchor.bedSlots.length];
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

      rig.root.visible = !c.insideBuilding;
      rig.root.rotation.x = 0;
      rig.root.rotation.z = 0;
      if (rig.root.visible) {
        const vis = this.citizenVisualPos.get(c.id);
        const targetX = vis ? vis.x : c.x;
        const targetZ = vis ? vis.z : c.z;
        const dist = Math.hypot(targetX - this.camera.position.x, targetZ - this.camera.position.z);
        const isSelected = c.id === this.selectedCitizenId;

        // 4-Tier Simulation Detail (LOD)
        // Level 4: Off-screen / distant (> 110m)
        if (dist > 110 && !isSelected) {
          rig.root.visible = false;
          continue;
        }

        if (rig.root.position.z < -15) rig.root.position.set(targetX, 0, targetZ);
        const dx = targetX - rig.root.position.x;
        const dz = targetZ - rig.root.position.z;
        const moved = Math.hypot(dx, dz);
        rig.root.position.set(targetX, 0, targetZ);

        if (moved > 0.008) {
          rig.root.rotation.y = Math.atan2(dx, dz);
          // Level 1 & 2: Dynamic stride; Level 3: Low-rate stride
          if (dist < 48 || (this.currentFrameCount % 3 === 0)) {
            const stride = Math.sin(now * 0.012 + rig.bobPhase) * 0.5;
            rig.legL.rotation.x = stride;
            rig.legR.rotation.x = -stride;
            rig.armL.rotation.x = -stride * 0.65;
            rig.armR.rotation.x = stride * 0.65;
          }
        } else {
          rig.legL.rotation.x = THREE.MathUtils.damp(rig.legL.rotation.x, 0, 10, dt);
          rig.legR.rotation.x = THREE.MathUtils.damp(rig.legR.rotation.x, 0, 10, dt);
          if (c.occupation === 'construction_worker' && dist < 32) {
            rig.armR.rotation.x = -1.4 + Math.sin(nowSec * 6) * 0.35;
          }
        }

        // Level 1 (< 18m) only: Full micro-breathing, head bobbing, and mood updates
        if (dist < 18 || isSelected) {
          this.updateBlinkAndBreath(rig, nowSec, dt, c.isAlien ? 'vip' : 'neutral');
        }

        // Project floating personal balance label above visible nearby citizens (Level 1 & 2)
        if (this.showBalanceLabels && this.balanceLabelsCb) {
          if (dist < 40 || isSelected) {
            this.tmpProjVec.set(targetX, 2.52, targetZ).project(this.camera);
            if (this.tmpProjVec.z >= -1 && this.tmpProjVec.z <= 1) {
              const sx = (this.tmpProjVec.x * 0.5 + 0.5) * viewW;
              const sy = (-this.tmpProjVec.y * 0.5 + 0.5) * viewH;
              if (sx > 24 && sx < viewW - 24 && sy > 32 && sy < viewH - 20) {
                const alpha = isSelected ? 1 : dist < 22 ? 0.94 : Math.max(0.18, 1 - (dist - 22) / 18);
                const prof = this.citySim.social.getProfile(c.id);
                projectedLabels.push({
                  id: c.id,
                  name: c.name,
                  balanceText: c.isAlien ? '∞ Cosmic' : formatWholeDollars(c.balanceCents ?? 0),
                  roleShort: c.isAlien ? 'Alien' : CITY_OCCUPATIONS[c.occupation].shortTitle,
                  x: sx,
                  y: sy,
                  alpha,
                  selected: isSelected,
                  isLow: !c.isAlien && (c.balanceCents ?? 0) < MIN_SPEND_BALANCE_CENTS,
                  isAlien: c.isAlien,
                  emoteIcon: prof?.activeEmote?.icon,
                  emoteLabel: prof?.activeEmote?.label,
                  emotion: prof?.emotion,
                });
              }
            }
          }
        }
      }
    }

    // Simple vertical overlap avoidance on floating balance labels using reusable buffers
    if (this.showBalanceLabels && this.balanceLabelsCb) {
      projectedLabels.sort((a, b) => (a.selected === b.selected ? b.alpha - a.alpha : a.selected ? -1 : 1));
      this.placedLabelCoords.length = 0;
      this.filteredLabelsBuffer.length = 0;
      for (let i = 0; i < projectedLabels.length && this.filteredLabelsBuffer.length < 32; i++) {
        const l = projectedLabels[i];
        let y = l.y;
        let overlaps = 0;
        for (let j = 0; j < this.placedLabelCoords.length; j++) {
          if (Math.abs(l.x - this.placedLabelCoords[j].x) < 76 && Math.abs(y - this.placedLabelCoords[j].y) < 22) {
            y = this.placedLabelCoords[j].y - 22;
            overlaps += 1;
          }
        }
        if (overlaps <= 2 || l.selected) {
          l.y = y;
          this.placedLabelCoords.push({ x: l.x, y });
          this.filteredLabelsBuffer.push(l);
        }
      }
      this.balanceLabelsCb(this.filteredLabelsBuffer);
    }

    // Rig Pooling: Move culled rigs to inactive pool rather than destroying GPU geometry
    for (const [id, rig] of this.citizenRigs.entries()) {
      if (!seenIds.has(id)) {
        this.scene.remove(rig.root);
        if (this.inactiveRigPool.length < 32) {
          rig.root.visible = false;
          this.inactiveRigPool.push(rig);
        } else {
          disposeChibiRig(rig);
        }
        this.citizenRigs.delete(id);
        this.citizenVisualPos.delete(id);
        this.citizenPushVel.delete(id);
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
    if (this.camMode === 'editor') {
      if (this.lastAimTarget !== null) this.lastAimTarget = null;
      const cosP = Math.cos(this.editorCameraPitch);
      const sinP = Math.sin(this.editorCameraPitch);
      const horiz = this.editorCameraDist * cosP;
      _targetCamPos.set(
        this.editorCameraTarget.x + Math.sin(this.editorCameraYaw) * horiz,
        Math.max(4, this.editorCameraDist * sinP),
        this.editorCameraTarget.z + Math.cos(this.editorCameraYaw) * horiz
      );
      _targetLookAt.copy(this.editorCameraTarget);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 9, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 9, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 9, dt);
      _currentLookAt.x = THREE.MathUtils.damp(_currentLookAt.x, _targetLookAt.x, 9, dt);
      _currentLookAt.y = THREE.MathUtils.damp(_currentLookAt.y, _targetLookAt.y, 9, dt);
      _currentLookAt.z = THREE.MathUtils.damp(_currentLookAt.z, _targetLookAt.z, 9, dt);
      this.camera.lookAt(_currentLookAt);
    } else if (this.camMode === 'first') {
      const bobY = this.flyMode || this.flyHeight > 0.12
        ? Math.sin(nowSec * 3.6) * 0.08
        : moving
          ? Math.sin(nowSec * 11) * 0.065
          : Math.sin(nowSec * 1.8) * 0.012;
      this.camera.position.set(
        this.player.root.position.x,
        2.08 + this.playerFloorY + this.flyHeight + bobY,
        this.player.root.position.z
      );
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
      if (this.activeInterior) {
        const ox = 0;
        const oz = -78;
        if (this.camMode === 'follow') {
          _targetCamPos.set(
            THREE.MathUtils.clamp(this.player.root.position.x, ox - 8, ox + 8),
            3.6 + this.playerFloorY + this.flyHeight,
            THREE.MathUtils.clamp(this.player.root.position.z + 5.4, oz - 10, oz + 14)
          );
          _targetLookAt.set(
            this.player.root.position.x,
            1.4 + this.playerFloorY + this.flyHeight,
            this.player.root.position.z - 2.4
          );
        } else {
          _targetCamPos.set(ox, 6.2, oz + 8.5);
          _targetLookAt.set(ox, 1.4, oz - 2.0);
        }
      } else if (this.currentHomeId) {
        const anchor = this.homeInteriors.anchorsByHome[this.currentHomeId];
        if (anchor) {
          const ox = anchor.theme.originX;
          const oz = anchor.theme.originZ;
          if (this.camMode === 'follow') {
            _targetCamPos.set(
              THREE.MathUtils.clamp(this.player.root.position.x, ox - 4.2, ox + 4.2),
              3.2 + this.flyHeight * 0.45,
              THREE.MathUtils.clamp(this.player.root.position.z + 4.4, oz - 3.6, oz + 4.8)
            );
            _targetLookAt.set(this.player.root.position.x, 1.35 + this.flyHeight, this.player.root.position.z - 1.6);
          } else {
            _targetCamPos.set(ox, 4.3, oz + 4.9);
            _targetLookAt.set(ox, 1.2, oz - 0.8);
          }
        }
      } else if (this.camMode === 'follow') {
        const trackedId = this.controlledCitizenId ?? this.followCitizenId;
        const trackedCit = trackedId ? this.citySim.citizens.find((c) => c.id === trackedId) : null;
        if (trackedCit) {
          const vis = this.citizenVisualPos.get(trackedCit.id);
          const tx = vis ? vis.x : trackedCit.x;
          const tz = vis ? vis.z : trackedCit.z;
          const zoomDist = this.followZoomDist;
          _targetCamPos.set(tx, 2.2 + zoomDist * 0.34, tz + zoomDist);
          _targetLookAt.set(tx, 1.4, tz - 1.2);
        } else {
          const pullBack = Math.min(5.0, this.flyHeight * 0.14);
          const zoomDist = this.followZoomDist + pullBack;
          _targetCamPos.set(
            this.player.root.position.x,
            2.2 + zoomDist * 0.34 + this.flyHeight,
            this.player.root.position.z + zoomDist
          );
          _targetLookAt.set(
            this.player.root.position.x,
            1.5 + this.flyHeight,
            this.player.root.position.z - 2.2
          );
        }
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
    delete (window as unknown as Record<string, unknown>).__VENDING_QA__;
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
    dom.removeEventListener('wheel', this.handleWheel);

    this.transformControls.dispose();
    this.editorSelectionBoxes.forEach((h) => h.dispose());
    this.editorGridHelper.geometry.dispose();
    (this.editorGridHelper.material as THREE.Material).dispose();
    this.editorGhostMesh.geometry.dispose();
    (this.editorGhostMesh.material as THREE.Material).dispose();
    this.interiorManager.dispose();
    this.city.dispose();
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
    this.inactiveRigPool.forEach((rig) => disposeChibiRig(rig));
    this.inactiveRigPool = [];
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
