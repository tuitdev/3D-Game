import * as THREE from 'three';
import { createWorldMaterialLibrary, WorldMaterialLibrary } from '../data/worldMaterials';
import { BuildingDef, BuildingId, InteriorStateRecord } from '../types/vending';
import { makeSignTexture } from './textures';
import { SolidCollider } from './worldCollision';

export const INTERIOR_ORIGIN_X = 0;
export const INTERIOR_ORIGIN_Z = -78;

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export interface LoadedInteriorSession {
  building: BuildingDef;
  group: THREE.Group;
  bounds: { xMin: number; xMax: number; zMin: number; zMax: number };
  colliders: SolidCollider[];
  stairRamp: { xMin: number; xMax: number; zStart: number; zEnd: number; yStart: number; yEnd: number } | null;
  entryPos: [number, number];
  exitDoorPos: [number, number];
  interactiveRoots: THREE.Object3D[];
  innerDoorPivots: Map<string, THREE.Object3D>;
}

export class UniversalInteriorManager {
  private scene: THREE.Scene;
  private anisotropy: number;
  private mats: WorldMaterialLibrary;
  private states = new Map<BuildingId, InteriorStateRecord>();
  private activeSession: LoadedInteriorSession | null = null;
  private loadedInteriorIds = new Set<string>();

  constructor(scene: THREE.Scene, anisotropy: number) {
    this.scene = scene;
    this.anisotropy = anisotropy;
    this.mats = createWorldMaterialLibrary(anisotropy);
  }

  public getOrCreateState(b: BuildingDef, minuteOfDay = 450): InteriorStateRecord {
    let rec = this.states.get(b.id);
    if (!rec) {
      rec = {
        buildingId: b.id,
        frontDoorOpen: false,
        frontDoorLocked: false,
        innerDoorsOpen: { inner_1: false },
        visitCount: 0,
        lightsOn: true,
        lastVisitedMinute: minuteOfDay,
      };
      this.states.set(b.id, rec);
    }
    return rec;
  }

  public getLoadedInteriorCount(): number {
    return this.loadedInteriorIds.size + (this.activeSession ? 1 : 0);
  }

  public getActiveSession(): LoadedInteriorSession | null {
    return this.activeSession;
  }

  public toggleInnerDoor(doorId: string): boolean {
    if (!this.activeSession) return false;
    const rec = this.getOrCreateState(this.activeSession.building);
    const next = !rec.innerDoorsOpen[doorId];
    rec.innerDoorsOpen[doorId] = next;
    for (const c of this.activeSession.colliders) {
      if (c.id === doorId) c.doorOpen = next;
    }
    const pivot = this.activeSession.innerDoorPivots.get(doorId);
    if (pivot) {
      pivot.userData.targetRotY = next ? -Math.PI * 0.48 : 0;
    }
    return next;
  }

  public animateActiveInterior(dt: number): void {
    if (!this.activeSession) return;
    this.activeSession.innerDoorPivots.forEach((pivot) => {
      const target = (pivot.userData.targetRotY as number) ?? 0;
      if (Math.abs(pivot.rotation.y - target) > 0.004) {
        pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, target, 10, dt);
      }
    });
  }

  public unloadActiveInterior(): void {
    if (!this.activeSession) return;
    this.scene.remove(this.activeSession.group);
    this.activeSession.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const m = mesh.material;
        if (m && m !== this.mats.brick && m !== this.mats.limestone && m !== this.mats.marble && m !== this.mats.concrete && m !== this.mats.stucco && m !== this.mats.wood && m !== this.mats.metal && m !== this.mats.terracottaRoof && m !== this.mats.slateRoof && m !== this.mats.glass && m !== this.mats.decorativeStone) {
          if (Array.isArray(m)) m.forEach((sub) => sub.dispose());
          else m.dispose();
        }
      }
    });
    this.activeSession = null;
  }

  public loadInterior(building: BuildingDef, minuteOfDay: number): LoadedInteriorSession {
    this.unloadActiveInterior();
    this.loadedInteriorIds.add(building.id);
    const state = this.getOrCreateState(building, minuteOfDay);
    state.visitCount += 1;
    state.lastVisitedMinute = minuteOfDay;
    state.frontDoorOpen = true;

    const ox = INTERIOR_ORIGIN_X;
    const oz = INTERIOR_ORIGIN_Z;
    const seed = hashStr(building.id);
    const cat = building.interiorCategory;

    const isBasilica = cat === 'vatican_basilica';
    const isChapel = cat === 'vatican_chapel';
    const isLarge = isBasilica || isChapel || cat === 'museum' || cat === 'industrial' || cat === 'office' || cat === 'hotel';

    const roomW = isBasilica ? 26 : isChapel ? 18 : isLarge ? 18 : building.homeTier === 'luxury' ? 16 : 13.5;
    const roomD = isBasilica ? 34 : isChapel ? 24 : isLarge ? 18 : building.homeTier === 'luxury' ? 14.5 : 12.0;
    const roomH = isBasilica ? 13.5 : isChapel ? 10.5 : building.homeTier === 'luxury' || cat === 'office' || cat === 'hotel' ? 7.2 : 4.6;

    const group = new THREE.Group();
    group.name = `Interior_${building.id}`;
    const interactiveRoots: THREE.Object3D[] = [];
    const innerDoorPivots = new Map<string, THREE.Object3D>();
    const colliders: SolidCollider[] = [];
    let stairRamp: LoadedInteriorSession['stairRamp'] = null;

    const palettes = [
      { wall: 0x1e293b, floor: 0x334155, rug: 0x0284c7, wood: 0x7c4a26 },
      { wall: 0x2b2520, floor: 0x453528, rug: 0xd97706, wood: 0x5c3a21 },
      { wall: 0x1f2d28, floor: 0x364942, rug: 0x059669, wood: 0x6d4c33 },
      { wall: 0x2d2438, floor: 0x3b3048, rug: 0x7c3aed, wood: 0x4a3425 },
      { wall: 0xf1ebe0, floor: 0xd6cbb8, rug: 0x9f1239, wood: 0x78350f },
    ];
    const pal = palettes[seed % palettes.length];

    // Floor Slab
    const floorMat =
      isBasilica || isChapel || cat === 'museum' || cat === 'public'
        ? this.mats.marble
        : cat === 'industrial'
        ? this.mats.concrete
        : new THREE.MeshStandardMaterial({ color: pal.floor, roughness: 0.72 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(roomW + 0.6, 0.3, roomD + 0.6), floorMat);
    floor.position.set(ox, -0.15, oz);
    floor.receiveShadow = true;
    group.add(floor);

    // Walls
    const wallMat =
      isBasilica || cat === 'museum'
        ? this.mats.travertine
        : isChapel
        ? this.mats.stucco
        : new THREE.MeshStandardMaterial({ color: pal.wall, roughness: 0.85 });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(roomW, roomH, 0.32), wallMat);
    backWall.position.set(ox, roomH / 2, oz - roomD / 2);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, roomH, roomD), wallMat);
    leftWall.position.set(ox - roomW / 2, roomH / 2, oz);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, roomH, roomD), wallMat);
    rightWall.position.set(ox + roomW / 2, roomH / 2, oz);
    const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(roomW / 2 - 1.3, roomH, 0.32), wallMat);
    frontLeft.position.set(ox - (roomW / 4 + 0.65), roomH / 2, oz + roomD / 2);
    const frontRight = new THREE.Mesh(new THREE.BoxGeometry(roomW / 2 - 1.3, roomH, 0.32), wallMat);
    frontRight.position.set(ox + (roomW / 4 + 0.65), roomH / 2, oz + roomD / 2);
    const frontHeader = new THREE.Mesh(new THREE.BoxGeometry(2.8, Math.max(0.8, roomH - 2.9), 0.32), wallMat);
    frontHeader.position.set(ox, 2.9 + Math.max(0.8, roomH - 2.9) / 2, oz + roomD / 2);
    group.add(backWall, leftWall, rightWall, frontLeft, frontRight, frontHeader);

    // Overhead Lighting & Ceiling (Sistine Chapel Vault Fresco or Recessed Planks)
    if (isChapel) {
      const frescoMat = new THREE.MeshStandardMaterial({
        map: this.mats.sistineFrescoTex,
        roughness: 0.55,
        emissive: 0x3b2f1e,
        emissiveIntensity: 0.25,
      });
      const vault = new THREE.Mesh(
        new THREE.CylinderGeometry(roomW * 0.52, roomW * 0.52, roomD, 20, 1, true, 0, Math.PI),
        frescoMat
      );
      vault.rotation.z = Math.PI / 2;
      vault.rotation.y = Math.PI / 2;
      vault.position.set(ox, roomH - 2.2, oz);
      group.add(vault);
    } else {
      const ceil = new THREE.Mesh(
        new THREE.BoxGeometry(roomW, 0.26, roomD),
        new THREE.MeshStandardMaterial({ color: isBasilica ? 0xf3ead8 : 0x0b101c, roughness: 0.9 })
      );
      ceil.position.set(ox, roomH, oz);
      group.add(ceil);
    }

    // Room Lighting
    const ambientRoomLight = new THREE.PointLight(isBasilica || isChapel ? 0xfff3d6 : 0xfef08a, 4.5, 38, 1.3);
    ambientRoomLight.position.set(ox, Math.min(roomH - 0.8, 6.2), oz);
    group.add(ambientRoomLight);

    // Exit Door Portal at South Wall (+Z)
    const exitDoorX = ox;
    const exitDoorZ = oz + roomD / 2 - 0.25;
    const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.0, 0.35), this.mats.wood);
    exitFrame.position.set(exitDoorX, 1.5, exitDoorZ + 0.15);
    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.55),
      new THREE.MeshBasicMaterial({ map: makeSignTexture('EXIT TO CITY', '#052e16', '#4ade80', this.anisotropy) })
    );
    exitSign.rotation.y = Math.PI;
    exitSign.position.set(exitDoorX, 3.15, exitDoorZ - 0.05);
    const exitHit = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.0, 1.1), new THREE.MeshBasicMaterial({ visible: false }));
    exitHit.position.set(exitDoorX, 1.5, exitDoorZ - 0.2);
    exitHit.userData.interactive = 'interior_door';
    exitHit.userData.doorId = 'exit';
    interactiveRoots.push(exitHit);
    group.add(exitFrame, exitSign, exitHit);

    // Header Title Plaque on interior wall
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 0.82),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(building.name.toUpperCase(), '#090d16', building.signFg, this.anisotropy) })
    );
    plaque.position.set(ox, Math.min(roomH - 1.0, 3.8), oz - roomD / 2 + 0.22);
    group.add(plaque);

    // Helper for furniture & interior doors
    const addBox = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      col: number,
      solid = true,
      matOverride?: THREE.Material
    ) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        matOverride ?? new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 })
      );
      mesh.position.set(ox + x, y, oz + z);
      group.add(mesh);
      if (solid) {
        colliders.push({
          id: `furn_${colliders.length}`,
          xMin: ox + x - w / 2,
          xMax: ox + x + w / 2,
          zMin: oz + z - d / 2,
          zMax: oz + z + d / 2,
        });
      }
      return mesh;
    };

    const addPartitionWithDoor = (partZ: number, doorOffsetX = 0, doorId = 'inner_1') => {
      const leftSpan = roomW / 2 + doorOffsetX - 0.9;
      const rightSpan = roomW / 2 - doorOffsetX - 0.9;
      if (leftSpan > 0.2) addBox(-roomW / 2 + leftSpan / 2, 1.8, partZ, leftSpan, 3.6, 0.22, pal.wall, true);
      if (rightSpan > 0.2) addBox(roomW / 2 - rightSpan / 2, 1.8, partZ, rightSpan, 3.6, 0.22, pal.wall, true);
      addBox(doorOffsetX, 3.1, partZ, 1.9, 1.0, 0.22, pal.wall, false);

      const isOpen = state.innerDoorsOpen[doorId] ?? false;
      const pivot = new THREE.Group();
      pivot.position.set(ox + doorOffsetX - 0.85, 0, oz + partZ);
      pivot.rotation.y = isOpen ? -Math.PI * 0.48 : 0;
      pivot.userData.targetRotY = pivot.rotation.y;

      const leaf = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 2.55, 0.12),
        new THREE.MeshStandardMaterial({ color: pal.wood, roughness: 0.55 })
      );
      leaf.position.set(0.85, 1.28, 0);
      leaf.userData.interactive = 'interior_door';
      leaf.userData.doorId = doorId;
      const knob = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
      );
      knob.position.set(1.52, 1.2, 0.08);
      pivot.add(leaf, knob);
      group.add(pivot);
      interactiveRoots.push(leaf);
      innerDoorPivots.set(doorId, pivot);

      colliders.push({
        id: doorId,
        xMin: ox + doorOffsetX - 0.9,
        xMax: ox + doorOffsetX + 0.9,
        zMin: oz + partZ - 0.18,
        zMax: oz + partZ + 0.18,
        isDoor: true,
        doorOpen: isOpen,
      });
    };

    const addStaircaseAndMezzanine = () => {
      const mezZ = -roomD / 4;
      const mezFloor = new THREE.Mesh(new THREE.BoxGeometry(roomW - 0.4, 0.25, roomD * 0.42), this.mats.wood);
      mezFloor.position.set(ox, 3.15, oz + mezZ);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(roomW - 5.2, 0.9, 0.12), this.mats.metal);
      rail.position.set(ox - 2.2, 3.65, oz + mezZ + roomD * 0.2);
      group.add(mezFloor, rail);

      // Sloped walkable steps along right wall (x: +roomW/2 - 2.4 .. +roomW/2 - 0.4)
      const stX = roomW / 2 - 1.4;
      const zStart = 1.6;
      const zEnd = mezZ + roomD * 0.2;
      for (let s = 0; s < 10; s++) {
        const t = s / 9;
        const stepZ = zStart + (zEnd - zStart) * t;
        const stepY = 0.32 * s + 0.16;
        addBox(stX, stepY, stepZ, 1.8, 0.32, 0.55, pal.wood, false);
      }
      stairRamp = {
        xMin: ox + stX - 1.0,
        xMax: ox + stX + 1.0,
        zStart: oz + zStart,
        zEnd: oz + zEnd,
        yStart: 0,
        yEnd: 3.3,
      };
    };

    // ============================================================================
    // CATEGORY-SPECIFIC HANDCRAFTED INTERIOR FURNITURE & ARCHITECTURE
    // ============================================================================
    if (isBasilica) {
      // Twin marble colonnade piers
      for (let zOff = -10; zOff <= 10; zOff += 5) {
        [-7.5, 7.5].forEach((cx) => {
          const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, roomH - 1.2, 14), this.mats.marble);
          pier.position.set(ox + cx, (roomH - 1.2) / 2, oz + zOff);
          group.add(pier);
          colliders.push({
            id: `bas_col_${cx}_${zOff}`,
            xMin: ox + cx - 0.75,
            xMax: ox + cx + 0.75,
            zMin: oz + zOff - 0.75,
            zMax: oz + zOff + 0.75,
          });
        });
      }
      // Bernini Bronze Baldachin Altar Canopy at focal north end!
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.88, roughness: 0.22 });
      [-2.1, 2.1].forEach((ax) => {
        [-11.5, -7.5].forEach((az) => {
          const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 6.8, 10), goldMat);
          col.position.set(ox + ax, 3.4, oz + az);
          group.add(col);
        });
      });
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.55, 5.0), goldMat);
      canopy.position.set(ox, 7.0, oz - 9.5);
      group.add(canopy);
      addBox(0, 0.65, -9.5, 2.8, 1.3, 1.5, 0xf8fafc, true, this.mats.marble);
      // Marble inlaid nave medallions & rows of timber pews
      for (let pz = -2; pz <= 10; pz += 2.6) {
        addBox(-3.6, 0.45, pz, 3.6, 0.9, 0.65, 0x5c3a21, true);
        addBox(3.6, 0.45, pz, 3.6, 0.9, 0.65, 0x5c3a21, true);
      }
    } else if (isChapel) {
      // Choir screen (cancello) & altar rail + wooden pews
      addBox(-4.2, 1.0, -3.5, 5.0, 2.0, 0.35, 0xe2d5be, true, this.mats.marble);
      addBox(4.2, 1.0, -3.5, 5.0, 2.0, 0.35, 0xe2d5be, true, this.mats.marble);
      addBox(0, 0.65, -9.0, 3.4, 1.3, 1.4, 0xf8fafc, true, this.mats.marble);
      // Altar Last Judgment tapestry wall glow
      const altarArt = new THREE.Mesh(
        new THREE.PlaneGeometry(roomW - 2.4, roomH - 2.8),
        new THREE.MeshStandardMaterial({ map: this.mats.sistineFrescoTex, roughness: 0.6 })
      );
      altarArt.position.set(ox, roomH / 2, oz - roomD / 2 + 0.25);
      group.add(altarArt);
      for (let pz = 0; pz <= 7; pz += 2.4) {
        addBox(-3.4, 0.42, pz, 3.2, 0.85, 0.55, 0x6d4c33, true);
        addBox(3.4, 0.42, pz, 3.2, 0.85, 0.55, 0x6d4c33, true);
      }
    } else if (cat === 'home') {
      // Real Home Interior with separate bedroom behind an interactive door!
      addPartitionWithDoor(-1.2, 0.8, 'inner_1');
      // Living room rug + sofa + TV + coffee table
      addBox(-2.2, 0.03, 2.4, 4.4, 0.05, 3.0, pal.rug, false);
      addBox(-4.2, 0.42, 2.4, 1.1, 0.85, 2.6, pal.rug, true);
      addBox(-2.4, 0.28, 2.4, 1.2, 0.55, 1.0, pal.wood, true);
      addBox(-0.6, 0.75, 2.4, 0.2, 1.1, 1.8, 0x0f172a, true);
      // Kitchen counter + fridge
      addBox(4.2, 0.5, 0.6, 2.6, 1.0, 0.9, 0xe2e8f0, true);
      addBox(5.6, 1.05, 0.6, 0.9, 2.1, 0.9, 0x94a3b8, true);
      // Bedroom furniture behind inner partition!
      addBox(-3.4, 0.35, -roomD / 2 + 1.5, 2.1, 0.7, 2.4, 0xf8fafc, true);
      addBox(-3.4, 0.72, -roomD / 2 + 0.55, 1.8, 0.22, 0.6, pal.rug, false);
      addBox(3.6, 1.05, -roomD / 2 + 0.9, 1.6, 2.1, 0.85, pal.wood, true);
      addBox(-0.6, 0.45, -roomD / 2 + 1.0, 1.3, 0.9, 0.7, pal.wood, true); // Study desk
      if (building.homeTier === 'luxury') {
        addStaircaseAndMezzanine();
      }
    } else if (cat === 'retail') {
      addPartitionWithDoor(-roomD / 4, -2.5, 'inner_1');
      addBox(4.2, 0.55, 1.5, 2.8, 1.1, 1.0, 0x1e293b, true); // Checkout counter
      addBox(-4.2, 1.0, 0.5, 1.1, 2.0, 4.4, 0x334155, true); // Display shelves
      addBox(-1.2, 1.0, 0.5, 1.0, 2.0, 4.4, 0x0284c7, true); // Beverage chiller
      addBox(1.5, 0.45, 2.4, 2.2, 0.9, 1.4, pal.wood, true); // Promo table
      addBox(2.5, 0.9, -roomD / 2 + 1.4, 2.4, 1.8, 1.2, 0x92400e, true); // Backstock pallets
    } else if (cat === 'restaurant') {
      addPartitionWithDoor(-roomD / 4, 2.5, 'inner_1');
      addBox(-4.0, 0.55, 2.0, 3.2, 1.1, 1.0, 0x78350f, true); // Espresso & service bar
      [[-2.5, 0.5], [2.5, 0.5], [-2.5, 4.2], [2.5, 4.2]].forEach(([tx, tz]) => {
        addBox(tx, 0.42, tz, 1.4, 0.84, 1.4, pal.wood, true);
      });
      // Kitchen stainless island behind partition door
      addBox(-1.5, 0.55, -roomD / 2 + 1.8, 4.5, 1.1, 1.1, 0x94a3b8, true);
    } else if (cat === 'office' || cat === 'hotel') {
      addStaircaseAndMezzanine();
      addBox(0, 0.55, 2.8, 4.2, 1.1, 1.1, 0x1e293b, true); // Reception desk
      if (cat === 'office') {
        addBox(-4.2, 0.45, -0.5, 2.6, 0.9, 1.3, pal.wood, true); // Executive desk
        addBox(-4.2, 0.45, -roomD / 2 + 2.2, 4.2, 0.9, 1.8, 0x334155, true); // Conference table
      } else {
        // Hotel lobby lounge + upstairs bed suite
        addBox(-4.8, 0.45, 2.5, 1.2, 0.9, 2.6, pal.rug, true);
        addBox(0, 3.65, -roomD / 2 + 2.2, 2.4, 0.75, 2.5, 0xf8fafc, false);
      }
    } else if (cat === 'industrial') {
      addBox(-5.2, 1.2, 0, 1.8, 2.4, 8.0, 0xfacc15, true); // Industrial shelving
      addBox(0.5, 0.65, -1.5, 4.6, 1.3, 1.8, 0x475569, true); // Assembly conveyor
      addBox(4.5, 0.75, 1.5, 1.8, 1.5, 1.8, 0xb45309, true); // Freight pallet stack
    } else if (cat === 'museum') {
      addStaircaseAndMezzanine();
      // Gallery display pedestals & art frames
      [[-3.8, 0], [3.8, 0], [0, -2.5]].forEach(([px, pz]) => {
        addBox(px, 0.75, pz, 1.4, 1.5, 1.4, 0xe2e8f0, true, this.mats.marble);
        addBox(px, 1.9, pz, 0.65, 0.85, 0.65, 0xd4af37, false);
      });
    } else {
      // public civic hall / hospital / police / school
      addPartitionWithDoor(-roomD / 4, 0, 'inner_1');
      addBox(0, 0.55, 0.2, 5.2, 1.1, 1.1, 0x1e3a8a, true); // Service counter
      addBox(-4.0, 0.4, 3.5, 2.8, 0.8, 0.8, pal.wood, true); // Waiting bench L
      addBox(4.0, 0.4, 3.5, 2.8, 0.8, 0.8, pal.wood, true); // Waiting bench R
    }

    this.scene.add(group);
    const session: LoadedInteriorSession = {
      building,
      group,
      bounds: {
        xMin: ox - roomW / 2 + 0.35,
        xMax: ox + roomW / 2 - 0.35,
        zMin: oz - roomD / 2 + 0.35,
        zMax: oz + roomD / 2 - 0.35,
      },
      colliders,
      stairRamp,
      entryPos: [ox, oz + roomD / 2 - 1.5],
      exitDoorPos: [exitDoorX, exitDoorZ],
      interactiveRoots,
      innerDoorPivots,
    };
    this.activeSession = session;
    return session;
  }

  public dispose(): void {
    this.unloadActiveInterior();
    this.mats.dispose();
  }
}
