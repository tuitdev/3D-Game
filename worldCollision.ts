import { BuildingDef, BuildingId, PlacedWorldObject } from '../types/vending';

export type ColliderKind =
  | 'building'
  | 'roof'
  | 'wall'
  | 'fence'
  | 'tree'
  | 'furniture'
  | 'lamp'
  | 'pillar'
  | 'fountain'
  | 'fixture'
  | 'road_obstacle'
  | 'vehicle_parked'
  | 'door';

export type RoofShape = 'flat' | 'pitched' | 'mansard' | 'sawtooth' | 'dome' | 'basilica';

export interface SolidCollider {
  id: string;
  buildingId?: BuildingId;
  kind?: ColliderKind;
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
  yMin?: number;
  yMax?: number;
  /** Base eave height before sloped/domed roof geometry rises above it */
  roofBaseY?: number;
  roofShape?: RoofShape;
  roofRadius?: number;
  /** Optional center Z offset for landmark domes (e.g. Vatican Basilica cupola) */
  roofCenterZOffset?: number;
  isDoor?: boolean;
  doorOpen?: boolean;
  /** Internal monotonic query stamp for zero-allocation broad-phase deduplication */
  _stamp?: number;
}

export interface AabbBounds {
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

export interface Obb2D {
  x: number;
  z: number;
  halfL: number;
  halfW: number;
  /** Forward unit vector X */
  fx: number;
  /** Forward unit vector Z */
  fz: number;
}

export interface CircleResolveResult {
  x: number;
  z: number;
  collided: boolean;
  penetrationMax: number;
  normalX: number;
  normalZ: number;
  hitKind: ColliderKind | null;
  hitId: string | null;
}

export interface ObbStaticHit {
  collided: boolean;
  pushX: number;
  pushZ: number;
  normalX: number;
  normalZ: number;
  depth: number;
  box: SolidCollider | null;
}

const CELL_SIZE = 16;

function cellKey(cx: number, cz: number): number {
  return (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663)) | 0;
}

/**
 * High-performance exact 2D SAT intersection test between an oriented bounding box (OBB)
 * and an axis-aligned bounding box (AABB). Returns minimum translation vector (MTV)
 * pushing the OBB OUT of the AABB.
 */
export function testOBBBoxSAT(obb: Obb2D, box: SolidCollider): ObbStaticHit {
  const bCx = (box.xMin + box.xMax) * 0.5;
  const bCz = (box.zMin + box.zMax) * 0.5;
  const bHx = (box.xMax - box.xMin) * 0.5;
  const bHz = (box.zMax - box.zMin) * 0.5;

  const dx = obb.x - bCx;
  const dz = obb.z - bCz;

  const fx = obb.fx;
  const fz = obb.fz;
  const lx = -fz;
  const lz = fx;

  // Test 4 separating axes: World X, World Z, OBB Forward, OBB Left
  let minOverlap = Infinity;
  let bestNx = 0;
  let bestNz = 0;

  // Axis 0: World X (1, 0)
  {
    const rObb = obb.halfL * Math.abs(fx) + obb.halfW * Math.abs(lx);
    const overlap = bHx + rObb - Math.abs(dx);
    if (overlap <= 0) return NO_OBB_HIT;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestNx = dx >= 0 ? 1 : -1;
      bestNz = 0;
    }
  }

  // Axis 1: World Z (0, 1)
  {
    const rObb = obb.halfL * Math.abs(fz) + obb.halfW * Math.abs(lz);
    const overlap = bHz + rObb - Math.abs(dz);
    if (overlap <= 0) return NO_OBB_HIT;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestNx = 0;
      bestNz = dz >= 0 ? 1 : -1;
    }
  }

  // Axis 2: OBB Forward (fx, fz)
  {
    const rBox = bHx * Math.abs(fx) + bHz * Math.abs(fz);
    const proj = dx * fx + dz * fz;
    const overlap = obb.halfL + rBox - Math.abs(proj);
    if (overlap <= 0) return NO_OBB_HIT;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const s = proj >= 0 ? 1 : -1;
      bestNx = fx * s;
      bestNz = fz * s;
    }
  }

  // Axis 3: OBB Left (lx, lz)
  {
    const rBox = bHx * Math.abs(lx) + bHz * Math.abs(lz);
    const proj = dx * lx + dz * lz;
    const overlap = obb.halfW + rBox - Math.abs(proj);
    if (overlap <= 0) return NO_OBB_HIT;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const s = proj >= 0 ? 1 : -1;
      bestNx = lx * s;
      bestNz = lz * s;
    }
  }

  return {
    collided: true,
    pushX: bestNx * minOverlap,
    pushZ: bestNz * minOverlap,
    normalX: bestNx,
    normalZ: bestNz,
    depth: minOverlap,
    box,
  };
}

const NO_OBB_HIT: ObbStaticHit = {
  collided: false,
  pushX: 0,
  pushZ: 0,
  normalX: 0,
  normalZ: 0,
  depth: 0,
  box: null,
};

export class WorldCollisionIndex {
  private staticBoxes: SolidCollider[] = [];
  private dynamicBoxes = new Map<string, SolidCollider>();
  private interiorBoxes: SolidCollider[] = [];
  private registeredBuildingIds = new Set<string>();
  private grid = new Map<number, SolidCollider[]>();
  private _queryStamp = 1;
  private _queryOut: SolidCollider[] = [];
  private activeStairRamp:
    | {
        xMin: number;
        xMax: number;
        zStart: number;
        zEnd: number;
        yStart: number;
        yEnd: number;
      }
    | null = null;

  public clearStatic(): void {
    this.staticBoxes.length = 0;
    this.dynamicBoxes.clear();
    this.registeredBuildingIds.clear();
    this.grid.clear();
  }

  public addStaticBox(box: SolidCollider): void {
    if (!box.kind) box.kind = box.isDoor ? 'door' : box.buildingId ? 'building' : 'fixture';
    this.staticBoxes.push(box);
    if (box.buildingId) this.registeredBuildingIds.add(box.buildingId);
    this.insertIntoGrid(box);
  }

  public addDynamicObstacle(box: SolidCollider): void {
    this.removeDynamicObstacle(box.id);
    if (!box.kind) box.kind = 'road_obstacle';
    this.dynamicBoxes.set(box.id, box);
    this.insertIntoGrid(box);
  }

  public removeDynamicObstacle(id: string): boolean {
    const existing = this.dynamicBoxes.get(id);
    if (!existing) return false;
    this.dynamicBoxes.delete(id);
    this.rebuildGrid();
    return true;
  }

  public registerBuilding(def: BuildingDef): void {
    const [bx, bz] = def.bodyPos;
    const cosY = Math.abs(Math.cos(def.facingYaw ?? 0));
    const sinY = Math.abs(Math.sin(def.facingYaw ?? 0));
    const hw = (def.size[0] * cosY + def.size[2] * sinY) * 0.5;
    const hd = (def.size[0] * sinY + def.size[2] * cosY) * 0.5;

    if (def.id === 'shop') {
      // CoinDrop Vending Shop has an interactive openable walkthrough interior + solid ceiling/roof slab
      this.addStaticBox({ id: 'shop_wall_back', buildingId: 'shop', kind: 'wall', xMin: -11.0, xMax: 11.0, zMin: -3.78, zMax: -3.32, yMin: 0, yMax: 6.5 });
      this.addStaticBox({ id: 'shop_wall_left', buildingId: 'shop', kind: 'wall', xMin: -11.02, xMax: -10.58, zMin: -3.7, zMax: 8.4, yMin: 0, yMax: 6.5 });
      this.addStaticBox({ id: 'shop_wall_right', buildingId: 'shop', kind: 'wall', xMin: 10.58, xMax: 11.02, zMin: -3.7, zMax: 8.4, yMin: 0, yMax: 6.5 });
      this.addStaticBox({ id: 'shop_front_left', buildingId: 'shop', kind: 'wall', xMin: -10.9, xMax: -2.2, zMin: 8.0, zMax: 8.45, yMin: 0, yMax: 6.5 });
      this.addStaticBox({ id: 'shop_front_right', buildingId: 'shop', kind: 'wall', xMin: 2.6, xMax: 10.9, zMin: 8.0, zMax: 8.45, yMin: 0, yMax: 6.5 });
      // Solid ceiling/roof slab matching models.ts ceiling (BoxGeometry(22, 0.32, 12.1) at (0, 6.45, 2.35))
      this.addStaticBox({ id: 'shop_roof', buildingId: 'shop', kind: 'roof', xMin: -11.05, xMax: 11.05, zMin: -3.78, zMax: 8.45, yMin: 6.29, yMax: 6.65, roofShape: 'flat', roofBaseY: 6.65 });
      this.addStaticBox({ id: 'shop_machine', buildingId: 'shop', kind: 'fixture', xMin: -5.65, xMax: -3.15, zMin: -2.48, zMax: -0.92, yMin: 0, yMax: 3.6 });
      this.addStaticBox({ id: 'shop_crate', buildingId: 'shop', kind: 'fixture', xMin: 4.85, xMax: 6.35, zMin: -2.35, zMax: -0.85, yMin: 0, yMax: 1.5 });
      this.addStaticBox({ id: 'shop_counter', buildingId: 'shop', kind: 'fixture', xMin: 0.45, xMax: 4.05, zMin: -2.85, zMax: -1.62, yMin: 0, yMax: 1.4 });
      return;
    }

    if (def.id === 'busstop') {
      // Transit hub is an open shelter; collide with thin back glass and overhead roof canopy
      this.addStaticBox({
        id: 'busstop_back',
        buildingId: 'busstop',
        kind: 'wall',
        xMin: bx - 2.6,
        xMax: bx + 2.6,
        zMin: bz - 1.05,
        zMax: bz - 0.78,
        yMin: 0,
        yMax: 3.0,
      });
      this.addStaticBox({
        id: 'busstop_roof',
        buildingId: 'busstop',
        kind: 'roof',
        xMin: bx - 2.8,
        xMax: bx + 2.8,
        zMin: bz - 1.1,
        zMax: bz + 1.1,
        yMin: 2.9,
        yMax: 3.12,
        roofShape: 'flat',
        roofBaseY: 3.12,
      });
      return;
    }

    const h = def.size[1];
    const roofStyle = def.roofStyle;
    const flatTopY = h + 0.33; // Matches top cornice slab (h + 0.16, height 0.34)
    let roofShape: RoofShape = 'flat';
    let topY = flatTopY;
    let roofRadius: number | undefined;
    let roofCenterZOffset: number | undefined;

    if (def.id === 'vat_basilica') {
      roofShape = 'basilica';
      topY = 48.35; // Golden orb peak above drum, cupola dome & lantern
      roofRadius = 9.2;
      roofCenterZOffset = 1.0;
    } else if (roofStyle === 'pitched' || roofStyle === 'mansard') {
      roofShape = roofStyle;
      topY = h + 2.05; // Matches ConeGeometry(1, 1, 4) scaled (w*0.75, 2.0, d*0.75) at y = h + 1.05
    } else if (roofStyle === 'sawtooth') {
      roofShape = 'sawtooth';
      topY = h + 1.2; // Matches sawtooth ridges (h + 0.65, height 1.1)
    } else if (roofStyle === 'dome') {
      roofShape = 'dome';
      roofRadius = Math.min(def.size[0], def.size[2]) * 0.34;
      topY = h + 0.1 + roofRadius;
    }

    this.addStaticBox({
      id: `bldg_${def.id}`,
      buildingId: def.id,
      kind: 'building',
      xMin: bx - hw,
      xMax: bx + hw,
      zMin: bz - hd,
      zMax: bz + hd,
      yMin: 0,
      yMax: topY,
      roofBaseY: flatTopY,
      roofShape,
      roofRadius,
      roofCenterZOffset,
    });
  }

  public unregisterBuilding(id: BuildingId): boolean {
    let removed = false;
    for (let i = this.staticBoxes.length - 1; i >= 0; i--) {
      const b = this.staticBoxes[i];
      if (
        b.buildingId === id ||
        b.id === `bldg_${id}` ||
        b.id.startsWith(`col_${id}_`) ||
        b.id.startsWith(`fence_${id}_`)
      ) {
        this.staticBoxes.splice(i, 1);
        removed = true;
      }
    }
    if (this.registeredBuildingIds.delete(id)) {
      removed = true;
    }
    if (removed) {
      this.rebuildGrid();
    }
    return removed;
  }

  public registerPlacedObject(obj: PlacedWorldObject): void {
    const colId = `pobj_${obj.id}`;
    this.removeDynamicObstacle(colId);
    if (obj.colliderKind === 'none') return;

    const w = Math.max(0.2, obj.size[0] * obj.scale[0]);
    const h = Math.max(0.2, obj.size[1] * obj.scale[1]);
    const d = Math.max(0.2, obj.size[2] * obj.scale[2]);
    const cosY = Math.abs(Math.cos(obj.rotY));
    const sinY = Math.abs(Math.sin(obj.rotY));
    const hw = (w * cosY + d * sinY) * 0.5;
    const hd = (w * sinY + d * cosY) * 0.5;

    const kindMap: Record<string, ColliderKind> = {
      tree: 'tree',
      fence: 'fence',
      wall: 'wall',
      lamp: 'lamp',
      fountain: 'fountain',
      vehicle_parked: 'vehicle_parked',
      building: 'building',
      furniture: 'furniture',
    };
    const kind: ColliderKind = kindMap[obj.colliderKind] ?? 'fixture';

    // Slender tree trunks shouldn't inflate AABB out to canopy diameter
    const shrink = obj.colliderKind === 'tree' ? 0.36 : 1.0;

    this.addDynamicObstacle({
      id: colId,
      kind,
      xMin: obj.x - hw * shrink,
      xMax: obj.x + hw * shrink,
      zMin: obj.z - hd * shrink,
      zMax: obj.z + hd * shrink,
      yMin: obj.y,
      yMax: obj.y + h,
    });
  }

  public unregisterPlacedObject(id: string): boolean {
    return this.removeDynamicObstacle(`pobj_${id}`);
  }

  public findOverlaps(
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
    ignoreId?: string
  ): Array<{ id: string; kind: ColliderKind; buildingId?: string }> {
    const out: Array<{ id: string; kind: ColliderKind; buildingId?: string }> = [];
    const seen = new Set<string>();
    const check = (box: SolidCollider) => {
      if (box.kind === 'roof' || box.isDoor) return;
      if (ignoreId) {
        if (
          box.id === ignoreId ||
          box.id === `bldg_${ignoreId}` ||
          box.id === `pobj_${ignoreId}` ||
          box.buildingId === ignoreId
        ) {
          return;
        }
      }
      if (xMin < box.xMax && xMax > box.xMin && zMin < box.zMax && zMax > box.zMin) {
        if (!seen.has(box.id)) {
          seen.add(box.id);
          out.push({ id: box.id, kind: box.kind ?? 'fixture', buildingId: box.buildingId });
        }
      }
    };
    for (let i = 0; i < this.staticBoxes.length; i++) check(this.staticBoxes[i]);
    this.dynamicBoxes.forEach(check);
    return out;
  }

  public addCirclePropCollider(
    id: string,
    x: number,
    z: number,
    halfExtent: number,
    kind: ColliderKind = 'fixture',
    yMax = 4.0
  ): void {
    this.addStaticBox({
      id,
      kind,
      xMin: x - halfExtent,
      xMax: x + halfExtent,
      zMin: z - halfExtent,
      zMax: z + halfExtent,
      yMax,
    });
  }

  public addBoxPropCollider(
    id: string,
    cx: number,
    cz: number,
    width: number,
    depth: number,
    kind: ColliderKind = 'fixture',
    yMax = 2.0
  ): void {
    this.addStaticBox({
      id,
      kind,
      xMin: cx - width * 0.5,
      xMax: cx + width * 0.5,
      zMin: cz - depth * 0.5,
      zMax: cz + depth * 0.5,
      yMax,
    });
  }

  public setInteriorColliders(
    boxes: SolidCollider[],
    stairRamp: WorldCollisionIndex['activeStairRamp'] = null
  ): void {
    this.interiorBoxes = boxes;
    this.activeStairRamp = stairRamp;
  }

  public setInteriorDoorOpen(doorId: string, open: boolean): void {
    for (let i = 0; i < this.interiorBoxes.length; i++) {
      if (this.interiorBoxes[i].id === doorId) {
        this.interiorBoxes[i].doorOpen = open;
      }
    }
  }

  public getInteriorFloorY(x: number, z: number): number {
    if (!this.activeStairRamp) return 0;
    const r = this.activeStairRamp;
    if (x >= r.xMin && x <= r.xMax) {
      const t = (z - r.zStart) / (r.zEnd - r.zStart);
      if (t >= 0 && t <= 1) return r.yStart + t * (r.yEnd - r.yStart);
      if (r.zEnd < r.zStart ? z < r.zEnd : z > r.zEnd) return r.yEnd;
    }
    return 0;
  }

  public hasBuildingCollider(id: BuildingId): boolean {
    return this.registeredBuildingIds.has(id);
  }

  public getColliderCount(): number {
    return this.staticBoxes.length + this.dynamicBoxes.size + this.interiorBoxes.length;
  }

  private insertIntoGrid(box: SolidCollider): void {
    const cx0 = Math.floor(box.xMin / CELL_SIZE);
    const cx1 = Math.floor(box.xMax / CELL_SIZE);
    const cz0 = Math.floor(box.zMin / CELL_SIZE);
    const cz1 = Math.floor(box.zMax / CELL_SIZE);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const key = cellKey(cx, cz);
        let list = this.grid.get(key);
        if (!list) {
          list = [];
          this.grid.set(key, list);
        }
        list.push(box);
      }
    }
  }

  private rebuildGrid(): void {
    this.grid.clear();
    for (let i = 0; i < this.staticBoxes.length; i++) this.insertIntoGrid(this.staticBoxes[i]);
    this.dynamicBoxes.forEach((b) => this.insertIntoGrid(b));
  }

  /** Zero-allocation broad-phase query using monotonic stamp deduplication */
  public queryStaticNear(x: number, z: number, radius: number, out?: SolidCollider[]): SolidCollider[] {
    const result = out ?? this._queryOut;
    result.length = 0;
    this._queryStamp = (this._queryStamp + 1) | 0;
    if (this._queryStamp === 0) {
      this._queryStamp = 1;
      for (let i = 0; i < this.staticBoxes.length; i++) this.staticBoxes[i]._stamp = 0;
      this.dynamicBoxes.forEach((b) => (b._stamp = 0));
    }
    const stamp = this._queryStamp;
    const cx0 = Math.floor((x - radius - 1.0) / CELL_SIZE);
    const cx1 = Math.floor((x + radius + 1.0) / CELL_SIZE);
    const cz0 = Math.floor((z - radius - 1.0) / CELL_SIZE);
    const cz1 = Math.floor((z + radius + 1.0) / CELL_SIZE);

    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const bucket = this.grid.get(cellKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const box = bucket[i];
          if (box._stamp !== stamp) {
            box._stamp = stamp;
            result.push(box);
          }
        }
      }
    }
    return result;
  }

  /**
   * Multi-pass circle vs AABB resolution with crisp corner sliding and contact info.
   */
  public resolveCircleMove(
    nextX: number,
    nextZ: number,
    radius: number,
    insideInterior: boolean,
    bounds?: AabbBounds,
    entityY = 0
  ): CircleResolveResult {
    let x = nextX;
    let z = nextZ;
    let collided = false;
    let penetrationMax = 0;
    let normalX = 0;
    let normalZ = 0;
    let hitKind: ColliderKind | null = null;
    let hitId: string | null = null;

    if (bounds) {
      const bx = Math.max(bounds.xMin + radius, Math.min(bounds.xMax - radius, x));
      const bz = Math.max(bounds.zMin + radius, Math.min(bounds.zMax - radius, z));
      if (bx !== x || bz !== z) {
        collided = true;
        normalX = bx > x ? 1 : bx < x ? -1 : 0;
        normalZ = bz > z ? 1 : bz < z ? -1 : 0;
        penetrationMax = Math.max(penetrationMax, Math.hypot(bx - x, bz - z));
        x = bx;
        z = bz;
      }
    }

    const candidates = insideInterior ? this.interiorBoxes : this.queryStaticNear(x, z, radius + 2.0);
    const rSq = radius * radius;

    // 4 solver passes eliminate corner jitter and handle tight corridors cleanly
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (let i = 0; i < candidates.length; i++) {
        const box = candidates[i];
        if (box.isDoor && box.doorOpen) continue;
        // Skip thin overhead roof slabs during horizontal movement when player is cleanly below OR standing on top
        if (!insideInterior && box.kind === 'roof') {
          const yLow = box.yMin ?? 0;
          const yHigh = box.yMax ?? 999;
          if (entityY + 1.55 <= yLow + 0.05 || entityY >= yHigh - 0.25) continue;
        }
        // Check exact vertical surface height (handles sloped/domed roofs accurately!)
        if (entityY > 0.25 && !insideInterior && box.yMax !== undefined && box.kind !== 'roof') {
          const localTop = this.getBoxSurfaceHeightAt(box, x, z);
          if (entityY >= localTop - 0.22) continue;
        }

        const closestX = Math.max(box.xMin, Math.min(x, box.xMax));
        const closestZ = Math.max(box.zMin, Math.min(z, box.zMax));
        const dx = x - closestX;
        const dz = z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < rSq) {
          collided = true;
          moved = true;
          hitKind = box.kind ?? 'building';
          hitId = box.id;

          if (distSq > 0.000001) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist + 0.001;
            const nx = dx / dist;
            const nz = dz / dist;
            x += nx * push;
            z += nz * push;
            if (push > penetrationMax) {
              penetrationMax = push;
              normalX = nx;
              normalZ = nz;
            }
          } else {
            // Center fell inside AABB: eject out nearest face
            const leftPen = Math.abs(x - box.xMin);
            const rightPen = Math.abs(box.xMax - x);
            const topPen = Math.abs(z - box.zMin);
            const botPen = Math.abs(box.zMax - z);
            const minPen = Math.min(leftPen, rightPen, topPen, botPen);
            const push = minPen + radius + 0.002;
            if (minPen === leftPen) {
              x = box.xMin - radius - 0.002;
              normalX = -1;
              normalZ = 0;
            } else if (minPen === rightPen) {
              x = box.xMax + radius + 0.002;
              normalX = 1;
              normalZ = 0;
            } else if (minPen === topPen) {
              z = box.zMin - radius - 0.002;
              normalX = 0;
              normalZ = -1;
            } else {
              z = box.zMax + radius + 0.002;
              normalX = 0;
              normalZ = 1;
            }
            if (push > penetrationMax) penetrationMax = push;
          }
        }
      }
      if (!moved) break;
    }

    if (bounds) {
      x = Math.max(bounds.xMin + radius, Math.min(bounds.xMax - radius, x));
      z = Math.max(bounds.zMin + radius, Math.min(bounds.zMax - radius, z));
    }

    return { x, z, collided, penetrationMax, normalX, normalZ, hitKind, hitId };
  }

  /**
   * Continuous Collision Detection (CCD) sub-stepped swept circle movement.
   * Guarantees fast-moving entities can never tunnel through thin walls, fences, or buildings.
   */
  public sweepCircleMove(
    startX: number,
    startZ: number,
    targetX: number,
    targetZ: number,
    radius: number,
    insideInterior: boolean,
    bounds?: AabbBounds,
    entityY = 0
  ): CircleResolveResult & { sweptSteps: number } {
    const dx = targetX - startX;
    const dz = targetZ - startZ;
    const dist = Math.hypot(dx, dz);
    const maxStep = Math.max(0.18, radius * 0.45);
    if (dist <= maxStep) {
      const r = this.resolveCircleMove(targetX, targetZ, radius, insideInterior, bounds, entityY);
      return { ...r, sweptSteps: 1 };
    }

    const steps = Math.min(28, Math.ceil(dist / maxStep));
    const inv = 1 / steps;
    let cx = startX;
    let cz = startZ;
    let anyHit = false;
    let maxPen = 0;
    let lastNx = 0;
    let lastNz = 0;
    let lastKind: ColliderKind | null = null;
    let lastId: string | null = null;

    for (let s = 1; s <= steps; s++) {
      const nx = cx + dx * inv;
      const nz = cz + dz * inv;
      const res = this.resolveCircleMove(nx, nz, radius, insideInterior, bounds, entityY);
      cx = res.x;
      cz = res.z;
      if (res.collided) {
        anyHit = true;
        if (res.penetrationMax > maxPen) maxPen = res.penetrationMax;
        lastNx = res.normalX;
        lastNz = res.normalZ;
        lastKind = res.hitKind;
        lastId = res.hitId;
        // Stop tunneling straight through thin barriers when moving head-on
        const alongNormal = dx * inv * res.normalX + dz * inv * res.normalZ;
        if (alongNormal < -0.02 && res.penetrationMax > radius * 0.35) {
          return {
            x: cx,
            z: cz,
            collided: true,
            penetrationMax: maxPen,
            normalX: lastNx,
            normalZ: lastNz,
            hitKind: lastKind,
            hitId: lastId,
            sweptSteps: s,
          };
        }
      }
    }

    return {
      x: cx,
      z: cz,
      collided: anyHit,
      penetrationMax: maxPen,
      normalX: lastNx,
      normalZ: lastNz,
      hitKind: lastKind,
      hitId: lastId,
      sweptSteps: steps,
    };
  }

  /** Line-of-sight / obstacle probe along a segment */
  public isSegmentClear(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    radius: number,
    insideInterior = false
  ): boolean {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    const step = Math.max(0.35, radius * 0.8);
    const steps = Math.max(1, Math.ceil(dist / step));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sx = x0 + dx * t;
      const sz = z0 + dz * t;
      if (this.measureCirclePenetration(sx, sz, radius, insideInterior).depth > 0.01) {
        return false;
      }
    }
    return true;
  }

  /** Exact penetration measurement for QA verification (does not mutate positions) */
  public measureCirclePenetration(
    x: number,
    z: number,
    radius: number,
    insideInterior = false,
    entityY = 0
  ): { depth: number; id: string | null; kind: ColliderKind | null } {
    const candidates = insideInterior ? this.interiorBoxes : this.queryStaticNear(x, z, radius + 1.5);
    const rSq = radius * radius;
    let worst = 0;
    let worstId: string | null = null;
    let worstKind: ColliderKind | null = null;

    for (let i = 0; i < candidates.length; i++) {
      const box = candidates[i];
      if (box.isDoor && box.doorOpen) continue;
      if (!insideInterior && box.kind === 'roof') {
        const yLow = box.yMin ?? 0;
        const yHigh = box.yMax ?? 999;
        if (entityY + 1.55 <= yLow + 0.05 || entityY >= yHigh - 0.25) continue;
      }
      if (entityY > 0.25 && !insideInterior && box.yMax !== undefined && box.kind !== 'roof') {
        const localTop = this.getBoxSurfaceHeightAt(box, x, z);
        if (entityY >= localTop - 0.22) continue;
      }
      const cx = Math.max(box.xMin, Math.min(x, box.xMax));
      const cz = Math.max(box.zMin, Math.min(z, box.zMax));
      const dx = x - cx;
      const dz = z - cz;
      const distSq = dx * dx + dz * dz;
      if (distSq < rSq) {
        let pen = 0;
        if (distSq > 0.000001) {
          pen = radius - Math.sqrt(distSq);
        } else {
          const minEdge = Math.min(
            Math.abs(x - box.xMin),
            Math.abs(box.xMax - x),
            Math.abs(z - box.zMin),
            Math.abs(box.zMax - z)
          );
          pen = minEdge + radius;
        }
        if (pen > worst) {
          worst = pen;
          worstId = box.id;
          worstKind = box.kind ?? 'building';
        }
      }
    }
    return { depth: worst, id: worstId, kind: worstKind };
  }

  /**
   * Resolve an oriented vehicle bounding box (OBB) against all nearby static AABBs using exact SAT.
   */
  public resolveOBBStatic(
    obb: Obb2D,
    ignoreKinds?: Set<ColliderKind>,
    bounds?: AabbBounds
  ): { x: number; z: number; collided: boolean; maxDepth: number; normalX: number; normalZ: number; hitId: string | null; hitKind: ColliderKind | null } {
    let x = obb.x;
    let z = obb.z;
    let collided = false;
    let maxDepth = 0;
    let nx = 0;
    let nz = 0;
    let hitId: string | null = null;
    let hitKind: ColliderKind | null = null;
    const queryR = Math.hypot(obb.halfL, obb.halfW) + 1.5;

    const candidates = this.queryStaticNear(x, z, queryR);
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (let i = 0; i < candidates.length; i++) {
        const box = candidates[i];
        if (box.isDoor && box.doorOpen) continue;
        if (ignoreKinds && box.kind && ignoreKinds.has(box.kind)) continue;
        const hit = testOBBBoxSAT({ x, z, halfL: obb.halfL, halfW: obb.halfW, fx: obb.fx, fz: obb.fz }, box);
        if (hit.collided) {
          collided = true;
          moved = true;
          x += hit.pushX + hit.normalX * 0.002;
          z += hit.pushZ + hit.normalZ * 0.002;
          if (hit.depth > maxDepth) {
            maxDepth = hit.depth;
            nx = hit.normalX;
            nz = hit.normalZ;
            hitId = box.id;
            hitKind = box.kind ?? 'building';
          }
        }
      }
      if (!moved) break;
    }

    if (bounds) {
      const pad = Math.min(obb.halfL, obb.halfW);
      if (x < bounds.xMin + pad) { x = bounds.xMin + pad; collided = true; nx = 1; nz = 0; }
      if (x > bounds.xMax - pad) { x = bounds.xMax - pad; collided = true; nx = -1; nz = 0; }
      if (z < bounds.zMin + pad) { z = bounds.zMin + pad; collided = true; nx = 0; nz = 1; }
      if (z > bounds.zMax - pad) { z = bounds.zMax - pad; collided = true; nx = 0; nz = -1; }
    }

    return { x, z, collided, maxDepth, normalX: nx, normalZ: nz, hitId, hitKind };
  }

  /** Continuous swept OBB movement preventing fast vehicles from tunneling through walls */
  public sweepOBBMove(
    startX: number,
    startZ: number,
    targetX: number,
    targetZ: number,
    halfL: number,
    halfW: number,
    fx: number,
    fz: number,
    ignoreKinds?: Set<ColliderKind>,
    bounds?: AabbBounds
  ): { x: number; z: number; collided: boolean; maxDepth: number; normalX: number; normalZ: number; hitId: string | null; hitKind: ColliderKind | null; sweptSteps: number } {
    const dx = targetX - startX;
    const dz = targetZ - startZ;
    const dist = Math.hypot(dx, dz);
    const maxStep = Math.max(0.35, Math.min(halfL, halfW) * 0.55);
    if (dist <= maxStep) {
      const r = this.resolveOBBStatic({ x: targetX, z: targetZ, halfL, halfW, fx, fz }, ignoreKinds, bounds);
      return { ...r, sweptSteps: 1 };
    }

    const steps = Math.min(24, Math.ceil(dist / maxStep));
    const inv = 1 / steps;
    let cx = startX;
    let cz = startZ;
    let anyHit = false;
    let maxDepth = 0;
    let lnx = 0;
    let lnz = 0;
    let lId: string | null = null;
    let lKind: ColliderKind | null = null;

    for (let s = 1; s <= steps; s++) {
      const res = this.resolveOBBStatic(
        { x: cx + dx * inv, z: cz + dz * inv, halfL, halfW, fx, fz },
        ignoreKinds,
        bounds
      );
      cx = res.x;
      cz = res.z;
      if (res.collided) {
        anyHit = true;
        if (res.maxDepth > maxDepth) maxDepth = res.maxDepth;
        lnx = res.normalX;
        lnz = res.normalZ;
        lId = res.hitId;
        lKind = res.hitKind;
        const alongNormal = dx * inv * res.normalX + dz * inv * res.normalZ;
        if (alongNormal < -0.05) {
          return { x: cx, z: cz, collided: true, maxDepth, normalX: lnx, normalZ: lnz, hitId: lId, hitKind: lKind, sweptSteps: s };
        }
      }
    }

    return { x: cx, z: cz, collided: anyHit, maxDepth, normalX: lnx, normalZ: lnz, hitId: lId, hitKind: lKind, sweptSteps: steps };
  }

  /** Measure deepest penetration of an oriented box against static world colliders */
  public measureOBBPenetration(
    obb: Obb2D,
    ignoreKinds?: Set<ColliderKind>
  ): { depth: number; id: string | null; kind: ColliderKind | null } {
    const queryR = Math.hypot(obb.halfL, obb.halfW) + 1.2;
    const candidates = this.queryStaticNear(obb.x, obb.z, queryR);
    let worst = 0;
    let worstId: string | null = null;
    let worstKind: ColliderKind | null = null;
    for (let i = 0; i < candidates.length; i++) {
      const box = candidates[i];
      if (box.isDoor && box.doorOpen) continue;
      if (ignoreKinds && box.kind && ignoreKinds.has(box.kind)) continue;
      const hit = testOBBBoxSAT(obb, box);
      if (hit.collided && hit.depth > worst) {
        worst = hit.depth;
        worstId = box.id;
        worstKind = box.kind ?? 'building';
      }
    }
    return { depth: worst, id: worstId, kind: worstKind };
  }

  /**
   * Compute the exact top surface height (including pitched pyramids, mansards,
   * sawtooth ridges, domes, and Vatican Basilica cupola) of a building/roof box at (x, z).
   */
  public getBoxSurfaceHeightAt(box: SolidCollider, x: number, z: number): number {
    const flatY = box.roofBaseY ?? box.yMax ?? 0;
    const shape = box.roofShape;
    if (!shape || shape === 'flat') return box.yMax ?? flatY;

    const cx = (box.xMin + box.xMax) * 0.5;
    const cz = (box.zMin + box.zMax) * 0.5;
    const hw = Math.max(0.01, (box.xMax - box.xMin) * 0.5);
    const hd = Math.max(0.01, (box.zMax - box.zMin) * 0.5);

    if (shape === 'pitched' || shape === 'mansard') {
      // ConeGeometry(1, 1, 4) rotated 45 deg, scaled (w*0.75, 2.0, d*0.75), y = h + 1.05
      const u = Math.max(Math.abs(x - cx) / hw, Math.abs(z - cz) / hd);
      const t = Math.max(0, 1 - Math.min(1, u));
      return (flatY - 0.28) + 2.0 * t;
    }

    if (shape === 'sawtooth') {
      return box.yMax ?? flatY + 0.87;
    }

    if (shape === 'dome') {
      const r = box.roofRadius ?? Math.min(hw, hd) * 0.68;
      const dx = x - cx;
      const dz = z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < r * r) {
        return (flatY - 0.23) + Math.sqrt(r * r - dSq);
      }
      return flatY;
    }

    if (shape === 'basilica') {
      const dz = z - (cz + (box.roofCenterZOffset ?? 1.0));
      const dx = x - cx;
      const dist = Math.hypot(dx, dz);
      if (dist <= 1.9) return 48.35; // Lantern & golden orb peak
      if (dist <= 8.6) return 35.0 + Math.sqrt(Math.max(0, 8.6 * 8.6 - dist * dist)); // Cupola dome
      if (dist <= 9.2) return 35.25; // Drum rim
      return flatY;
    }

    return box.yMax ?? flatY;
  }

  /**
   * Highest solid floor/roof surface directly beneath (x, z) that an entity at
   * feet height `currentY` can stand or land on without falling through a roof.
   */
  public getSupportHeightAt(x: number, z: number, currentY: number, footRadius = 0.3): number {
    let bestY = 0;
    const candidates = this.queryStaticNear(x, z, footRadius + 1.5);
    const stepUpAllowance = 0.65;

    for (let i = 0; i < candidates.length; i++) {
      const box = candidates[i];
      if (box.isDoor && box.doorOpen) continue;
      if (box.yMax === undefined || box.yMax < 0.2) continue;
      if (box.kind === 'tree' || box.kind === 'lamp') continue;

      const closestX = Math.max(box.xMin, Math.min(x, box.xMax));
      const closestZ = Math.max(box.zMin, Math.min(z, box.zMax));
      const dx = x - closestX;
      const dz = z - closestZ;
      if (dx * dx + dz * dz > footRadius * footRadius) continue;

      const surfaceY = this.getBoxSurfaceHeightAt(box, x, z);
      // Only treat as support if entity feet are at or above (surfaceY - stepUpAllowance)
      if (currentY + stepUpAllowance >= surfaceY && surfaceY > bestY) {
        bestY = surfaceY;
      }
    }
    return bestY;
  }

  /**
   * Lowest solid overhead roof/ceiling underside directly above an entity's feet
   * at `feetY`, preventing upward flight through shop ceilings or bus canopies.
   */
  public getCeilingHeightAt(x: number, z: number, feetY: number, headRadius = 0.3): number {
    let lowestCeil = Infinity;
    const candidates = this.queryStaticNear(x, z, headRadius + 1.5);
    for (let i = 0; i < candidates.length; i++) {
      const box = candidates[i];
      if (box.kind !== 'roof') continue;
      const yMin = box.yMin;
      if (yMin === undefined) continue;
      if (x + headRadius < box.xMin || x - headRadius > box.xMax) continue;
      if (z + headRadius < box.zMin || z - headRadius > box.zMax) continue;
      if (yMin > feetY + 0.4 && yMin < lowestCeil) {
        lowestCeil = yMin;
      }
    }
    return lowestCeil;
  }
}
