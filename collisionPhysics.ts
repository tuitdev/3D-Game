import type { CityVehicle } from './worldCityBuilder';
import {
  AabbBounds,
  ColliderKind,
  Obb2D,
  WorldCollisionIndex,
} from './worldCollision';

export interface CollidableAgent {
  id: string;
  x: number;
  z: number;
  radius: number;
  vx: number;
  vz: number;
  isPlayer?: boolean;
  /** Optional knock-back / shoulder-bump velocity */
  pushVx?: number;
  pushVz?: number;
  /** Traffic caution flag set when near an approaching vehicle */
  yieldingToTraffic?: boolean;
  /** Normalized intended movement heading */
  moveDirX?: number;
  moveDirZ?: number;
  /** Optional desired travel speed (m/s) used for CCD and stuck recovery */
  desiredSpeed?: number;
  /** Internal stuck-detection timer (seconds) */
  stuckTimer?: number;
  /** Optional override height above ground for elevated / flying agents */
  y?: number;
  /** Mass weight ratio for PBD separation */
  mass?: number;
  /** Flag set if this agent is inside an interior space */
  insideInterior?: boolean;
}

export interface PhysicsVehicle {
  id: string;
  x: number;
  z: number;
  /** Radians heading where forward = (cos(yaw), -sin(yaw)) matching Three.js group.rotation.y */
  yaw: number;
  length: number;
  width: number;
  vx: number;
  vz: number;
  currentSpeed: number;
  baseSpeed: number;
  mass: number;
  isParked?: boolean;
  /** Optional traffic-light axis preference ('x' | 'z') */
  axis?: 'x' | 'z';
  laneCoord?: number;
  dir?: 1 | -1;
  moveAllowed?: boolean;
  minBound?: number;
  maxBound?: number;
  /** Dynamic steering offset for lane-dodging around obstacles */
  latOffset?: number;
  targetLatOffset?: number;
  braking?: boolean;
  speedFactor?: number;
  stuckTimer?: number;
  reverseTimer?: number;
  kind?: 'taxi' | 'bus' | 'van' | 'car' | 'police';
}

export interface VehicleObstacleState {
  speedFactor: number;
  braking: boolean;
  x?: number;
  z?: number;
  yaw?: number;
  latOffset?: number;
  targetLatOffset?: number;
  reverseActive?: boolean;
  directControlled?: boolean;
}

export interface CollisionStepMetrics {
  charChecks: number;
  vehChecks: number;
  charSeparations: number;
  vehCollisions: number;
  pedContacts: number;
  staticClamps: number;
  tunnelPreventions: number;
  stuckEscapes: number;
  lastStepMs: number;
  substepsExecuted: number;
}

export interface ObbHitResult {
  depth: number;
  normalX: number;
  normalZ: number;
}

export const FIXED_PHYSICS_DT = 1 / 60;
const MAX_SUBSTEPS = 4;
const CHAR_CELL_SIZE = 4.5;
const VEH_CELL_SIZE = 10.0;
const MAX_PUSH_SPEED = 4.2;

/** Kinds vehicles ignore so sidewalk lamps/benches don't block slightly wide turns */
const VEH_IGNORE_KINDS = new Set<ColliderKind>(['tree', 'lamp', 'furniture']);

function cellKey(cx: number, cz: number): number {
  return (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663)) | 0;
}

export class SpatialHashGrid<T extends { x: number; z: number }> {
  private buckets = new Map<number, T[]>();
  private activeKeys: number[] = [];
  private readonly cellSize: number;

  constructor(cellSize = CHAR_CELL_SIZE) {
    this.cellSize = cellSize;
  }

  clear(): void {
    for (let i = 0; i < this.activeKeys.length; i++) {
      const b = this.buckets.get(this.activeKeys[i]);
      if (b) b.length = 0;
    }
    this.activeKeys.length = 0;
  }

  insert(item: T): void {
    const cx = Math.floor(item.x / this.cellSize);
    const cz = Math.floor(item.z / this.cellSize);
    const k = cellKey(cx, cz);
    let arr = this.buckets.get(k);
    if (!arr) {
      arr = [];
      this.buckets.set(k, arr);
    }
    if (arr.length === 0) this.activeKeys.push(k);
    arr.push(item);
  }

  queryRadius(x: number, z: number, radius: number, out: T[]): T[] {
    out.length = 0;
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minZ = Math.floor((z - radius) / this.cellSize);
    const maxZ = Math.floor((z + radius) / this.cellSize);
    for (let cx = minX; cx <= maxX; cx++) {
      for (let cz = minZ; cz <= maxZ; cz++) {
        const arr = this.buckets.get(cellKey(cx, cz));
        if (!arr || arr.length === 0) continue;
        for (let i = 0; i < arr.length; i++) out.push(arr[i]);
      }
    }
    return out;
  }
}

export function yawToForwardXZ(yaw: number): { fx: number; fz: number } {
  return { fx: Math.cos(yaw), fz: -Math.sin(yaw) };
}

export function computeSafeStoppingDistance(speed: number, safetyMargin = 2.4): number {
  const s = Math.max(0, speed);
  const maxBrakeDecel = 7.8; // m/s² realistic urban braking
  return safetyMargin + (s * s) / (2 * maxBrakeDecel);
}

/**
 * Exact 2D Separating Axis Theorem (SAT) test between two oriented bounding boxes.
 * Normal points from A toward B (pushing A by -normal, B by +normal).
 */
export function testOBBvsOBBSAT(a: Obb2D, b: Obb2D): ObbHitResult | null {
  const dx = b.x - a.x;
  const dz = b.z - a.z;

  const ax0 = a.fx, az0 = a.fz;
  const ax1 = -a.fz, az1 = a.fx;
  const bx0 = b.fx, bz0 = b.fz;
  const bx1 = -b.fz, bz1 = b.fx;

  let minOverlap = Infinity;
  let bestNx = 0;
  let bestNz = 0;

  const axesX = [ax0, ax1, bx0, bx1];
  const axesZ = [az0, az1, bz0, bz1];

  for (let i = 0; i < 4; i++) {
    const ux = axesX[i];
    const uz = axesZ[i];
    const rA = a.halfL * Math.abs(ax0 * ux + az0 * uz) + a.halfW * Math.abs(ax1 * ux + az1 * uz);
    const rB = b.halfL * Math.abs(bx0 * ux + bz0 * uz) + b.halfW * Math.abs(bx1 * ux + bz1 * uz);
    const dist = dx * ux + dz * uz;
    const overlap = rA + rB - Math.abs(dist);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      const s = dist >= 0 ? 1 : -1;
      bestNx = ux * s;
      bestNz = uz * s;
    }
  }

  return { depth: minOverlap, normalX: bestNx, normalZ: bestNz };
}

function clampSpeed(vx: number, vz: number, maxMag: number): [number, number] {
  const magSq = vx * vx + vz * vz;
  if (magSq > maxMag * maxMag) {
    const inv = maxMag / Math.sqrt(magSq);
    return [vx * inv, vz * inv];
  }
  return [vx, vz];
}

function toObb(v: PhysicsVehicle): Obb2D {
  const { fx, fz } = yawToForwardXZ(v.yaw);
  return { x: v.x, z: v.z, halfL: v.length * 0.5, halfW: v.width * 0.5, fx, fz };
}

function deterministicHashSign(a: string, b: string): number {
  let h = 0;
  const s = a < b ? a + b : b + a;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return (h & 1) === 0 ? 1 : -1;
}

const ESCAPE_ANGLES = [
  Math.PI * 0.25,
  -Math.PI * 0.25,
  Math.PI * 0.5,
  -Math.PI * 0.5,
  Math.PI * 0.75,
  -Math.PI * 0.75,
];

export class CollisionPhysicsEngine {
  private readonly charGrid = new SpatialHashGrid<CollidableAgent>(CHAR_CELL_SIZE);
  private readonly vehGrid = new SpatialHashGrid<PhysicsVehicle>(VEH_CELL_SIZE);
  private readonly charBuf: CollidableAgent[] = [];
  private readonly vehBuf: PhysicsVehicle[] = [];
  private accumulator = 0;
  private stepSamples: number[] = [];
  private _metrics: CollisionStepMetrics = {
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

  public getMetrics(): CollisionStepMetrics {
    return { ...this._metrics };
  }

  public getAverageStepMs(): number {
    if (this.stepSamples.length === 0) return 0;
    let sum = 0;
    for (let i = 0; i < this.stepSamples.length; i++) sum += this.stepSamples[i];
    return Number((sum / this.stepSamples.length).toFixed(3));
  }

  public resetAccumulator(): void {
    this.accumulator = 0;
  }

  /**
   * Frame-rate independent fixed-timestep physics step.
   */
  public step(
    dt: number,
    agents: CollidableAgent[],
    vehicles: PhysicsVehicle[],
    collision: WorldCollisionIndex,
    worldBounds?: AabbBounds
  ): CollisionStepMetrics {
    const safeDt = Math.max(0, Math.min(0.1, Number.isFinite(dt) ? dt : FIXED_PHYSICS_DT));
    this.accumulator += safeDt;

    const m: CollisionStepMetrics = {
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

    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let substeps = 0;
    while (this.accumulator >= FIXED_PHYSICS_DT && substeps < MAX_SUBSTEPS) {
      this.fixedStepInternal(FIXED_PHYSICS_DT, agents, vehicles, collision, worldBounds, m);
      this.accumulator -= FIXED_PHYSICS_DT;
      substeps += 1;
    }
    if (substeps === 0 && safeDt > 0) {
      // Ensure ultra-high-Hz displays (144Hz+) still resolve instant contacts smoothly
      this.fixedStepInternal(safeDt, agents, vehicles, collision, worldBounds, m);
      this.accumulator = 0;
      substeps = 1;
    } else if (substeps === MAX_SUBSTEPS) {
      // Prevent spiral of death during heavy lag spikes
      this.accumulator = 0;
    }

    const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    m.lastStepMs = elapsed;
    m.substepsExecuted = substeps;
    this._metrics = m;
    this.stepSamples.push(elapsed);
    if (this.stepSamples.length > 60) this.stepSamples.shift();
    return m;
  }

  /** Direct deterministic fixed step for automated tests & regression suites */
  public fixedStep(
    dt: number,
    agents: CollidableAgent[],
    vehicles: PhysicsVehicle[],
    collision: WorldCollisionIndex,
    worldBounds?: AabbBounds
  ): CollisionStepMetrics {
    const m: CollisionStepMetrics = {
      charChecks: 0,
      vehChecks: 0,
      charSeparations: 0,
      vehCollisions: 0,
      pedContacts: 0,
      staticClamps: 0,
      tunnelPreventions: 0,
      stuckEscapes: 0,
      lastStepMs: 0,
      substepsExecuted: 1,
    };
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.fixedStepInternal(dt, agents, vehicles, collision, worldBounds, m);
    m.lastStepMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    this._metrics = m;
    this.stepSamples.push(m.lastStepMs);
    if (this.stepSamples.length > 60) this.stepSamples.shift();
    return m;
  }

  private fixedStepInternal(
    dt: number,
    agents: CollidableAgent[],
    vehicles: PhysicsVehicle[],
    collision: WorldCollisionIndex,
    worldBounds: AabbBounds | undefined,
    m: CollisionStepMetrics
  ): void {
    // 1. Reset traffic yield flags
    for (let i = 0; i < agents.length; i++) {
      agents[i].yieldingToTraffic = false;
    }

    // 2. Integrate vehicles with lookahead braking, lane-dodge steering, reverse recovery & CCD
    this.stepVehicles(dt, agents, vehicles, collision, worldBounds, m);

    // 3. Integrate agent velocities / CCD sweep & stuck-escape path probing
    this.integrateAgents(dt, agents, collision, worldBounds, m);

    // 4. Multi-pass PBD crowd separation interleaved with static wall projection
    this.resolveCrowdPBD(agents, collision, worldBounds, m);

    // 5. Vehicle vs. Pedestrian awareness cones (TTC crossing yield) + solid OBB vs circle pushout
    this.resolveVehiclesVsPedestrians(dt, agents, vehicles, collision, worldBounds, m);

    // 6. Final guaranteed static-world clamp pass so no crowd/vehicle impulse leaves an entity inside a wall
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if ((a.y ?? 0) > 2.2) continue;
      const res = collision.resolveCircleMove(
        a.x,
        a.z,
        a.radius,
        Boolean(a.insideInterior),
        worldBounds,
        a.y ?? 0
      );
      if (res.collided) {
        a.x = res.x;
        a.z = res.z;
        m.staticClamps += 1;
      }
    }

    // Re-run one fast final vehicle-vs-static SAT clamp to guarantee zero residual building overlap
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (v.isParked) continue;
      const obb = toObb(v);
      const res = collision.resolveOBBStatic(obb, VEH_IGNORE_KINDS, worldBounds);
      if (res.collided) {
        v.x = res.x;
        v.z = res.z;
        m.staticClamps += 1;
      }
    }
  }

  private integrateAgents(
    dt: number,
    agents: CollidableAgent[],
    collision: WorldCollisionIndex,
    worldBounds: AabbBounds | undefined,
    m: CollisionStepMetrics
  ): void {
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const pushVx = a.pushVx ?? 0;
      const pushVz = a.pushVz ?? 0;
      const totalVx = a.vx + pushVx;
      const totalVz = a.vz + pushVz;
      const stepDist = Math.hypot(totalVx * dt, totalVz * dt);
      if (stepDist < 0.0001) {
        if (a.pushVx !== undefined) a.pushVx *= 0.85;
        if (a.pushVz !== undefined) a.pushVz *= 0.85;
        continue;
      }

      const startX = a.x;
      const startZ = a.z;
      const targetX = startX + totalVx * dt;
      const targetZ = startZ + totalVz * dt;
      const useCCD = stepDist > a.radius * 0.45;
      const res = useCCD
        ? collision.sweepCircleMove(startX, startZ, targetX, targetZ, a.radius, Boolean(a.insideInterior), worldBounds, a.y ?? 0)
        : collision.resolveCircleMove(targetX, targetZ, a.radius, Boolean(a.insideInterior), worldBounds, a.y ?? 0);

      if (useCCD && res.collided) m.tunnelPreventions += 1;
      if (res.collided) m.staticClamps += 1;

      a.x = res.x;
      a.z = res.z;

      // Tangential slide & stuck escape for autonomous NPCs
      if (!a.isPlayer && res.collided && (a.desiredSpeed ?? Math.hypot(a.vx, a.vz)) > 0.4) {
        const movedDist = Math.hypot(a.x - startX, a.z - startZ);
        if (movedDist < stepDist * 0.25) {
          a.stuckTimer = (a.stuckTimer ?? 0) + dt;
          if (a.stuckTimer > 0.35) {
            const baseAngle = Math.atan2(a.vz || res.normalZ, a.vx || res.normalX);
            const speed = Math.max(0.8, a.desiredSpeed ?? Math.hypot(a.vx, a.vz));
            let escaped = false;
            for (let k = 0; k < ESCAPE_ANGLES.length; k++) {
              const ang = baseAngle + ESCAPE_ANGLES[k];
              const ex = a.x + Math.cos(ang) * (a.radius * 1.6);
              const ez = a.z + Math.sin(ang) * (a.radius * 1.6);
              if (collision.isSegmentClear(a.x, a.z, ex, ez, a.radius * 0.95, Boolean(a.insideInterior))) {
                a.x += Math.cos(ang) * Math.min(speed * dt * 1.15, a.radius * 0.65);
                a.z += Math.sin(ang) * Math.min(speed * dt * 1.15, a.radius * 0.65);
                a.moveDirX = Math.cos(ang);
                a.moveDirZ = Math.sin(ang);
                a.stuckTimer = 0;
                m.stuckEscapes += 1;
                escaped = true;
                break;
              }
            }
            if (!escaped) {
              // Fallback slide strictly along wall tangent
              const tx = -res.normalZ;
              const tz = res.normalX;
              const sign = deterministicHashSign(a.id, res.hitId ?? 'wall');
              const slideRes = collision.resolveCircleMove(
                a.x + tx * sign * speed * dt * 0.9,
                a.z + tz * sign * speed * dt * 0.9,
                a.radius,
                Boolean(a.insideInterior),
                worldBounds,
                a.y ?? 0
              );
              a.x = slideRes.x;
              a.z = slideRes.z;
              a.stuckTimer = 0.15;
            }
          }
        } else {
          a.stuckTimer = Math.max(0, (a.stuckTimer ?? 0) - dt * 2);
        }
      }

      // Exponentially damp knockback/bump impulses so objects settle cleanly
      if (a.pushVx !== undefined && a.pushVz !== undefined) {
        const damp = Math.exp(-8.5 * dt);
        a.pushVx *= damp;
        a.pushVz *= damp;
        if (Math.abs(a.pushVx) < 0.02) a.pushVx = 0;
        if (Math.abs(a.pushVz) < 0.02) a.pushVz = 0;
      }
    }
  }

  private resolveCrowdPBD(
    agents: CollidableAgent[],
    collision: WorldCollisionIndex,
    worldBounds: AabbBounds | undefined,
    m: CollisionStepMetrics
  ): void {
    const n = agents.length;
    if (n < 2) return;

    const passes = n > 250 ? 2 : 3;
    for (let pass = 0; pass < passes; pass++) {
      this.charGrid.clear();
      for (let i = 0; i < n; i++) this.charGrid.insert(agents[i]);

      for (let i = 0; i < n; i++) {
        const a = agents[i];
        const neighbors = this.charGrid.queryRadius(a.x, a.z, a.radius + 1.15, this.charBuf);
        for (let j = 0; j < neighbors.length; j++) {
          const b = neighbors[j];
          if (a === b || a.id >= b.id) continue;
          // Ignore vertical mismatch (e.g. flying player well above pedestrians)
          if (Math.abs((a.y ?? 0) - (b.y ?? 0)) > 1.8) continue;

          m.charChecks += 1;
          let dx = b.x - a.x;
          let dz = b.z - a.z;
          let distSq = dx * dx + dz * dz;
          const minDist = a.radius + b.radius + 0.015;
          if (distSq >= minDist * minDist) continue;

          if (distSq < 0.00001) {
            const ang = (deterministicHashSign(a.id, b.id) > 0 ? 0.35 : 2.75) + (i % 7) * 0.4;
            dx = Math.cos(ang) * 0.01;
            dz = Math.sin(ang) * 0.01;
            distSq = dx * dx + dz * dz;
          }

          const dist = Math.sqrt(distSq);
          const overlap = minDist - dist;
          const nx = dx / dist;
          const nz = dz / dist;

          const mA = a.mass ?? (a.isPlayer ? 1.8 : 1.0);
          const mB = b.mass ?? (b.isPlayer ? 1.8 : 1.0);
          const invSum = 1 / (mA + mB);
          const wA = mB * invSum;
          const wB = mA * invSum;

          a.x -= nx * overlap * wA;
          a.z -= nz * overlap * wA;
          b.x += nx * overlap * wB;
          b.z += nz * overlap * wB;
          m.charSeparations += 1;

          // Subtle tangential pass-around steer when walking toward each other head-on
          if (pass === 0) {
            const dotHeadOn = (a.vx * b.vx + a.vz * b.vz);
            if (dotHeadOn < -0.15) {
              const sideX = -nz;
              const sideZ = nx;
              const s = deterministicHashSign(a.id, b.id) * 0.04;
              if (!a.isPlayer) { a.x += sideX * s; a.z += sideZ * s; }
              if (!b.isPlayer) { b.x -= sideX * s; b.z -= sideZ * s; }
            }
          }

          // Bounded soft shoulder impulse (no jitter)
          if (pass === 0 && overlap > 0.04) {
            const imp = Math.min(0.45, overlap * 1.4);
            if (!a.isPlayer && a.pushVx !== undefined && a.pushVz !== undefined) {
              [a.pushVx, a.pushVz] = clampSpeed(a.pushVx - nx * imp, a.pushVz - nz * imp, MAX_PUSH_SPEED);
            }
            if (!b.isPlayer && b.pushVx !== undefined && b.pushVz !== undefined) {
              [b.pushVx, b.pushVz] = clampSpeed(b.pushVx + nx * imp, b.pushVz + nz * imp, MAX_PUSH_SPEED);
            }
          }
        }
      }

      // Interleaved static wall projection prevents crowd pressure from pushing anyone into buildings
      for (let i = 0; i < n; i++) {
        const a = agents[i];
        if ((a.y ?? 0) > 2.2) continue;
        const clamped = collision.resolveCircleMove(a.x, a.z, a.radius, Boolean(a.insideInterior), worldBounds, a.y ?? 0);
        if (clamped.collided) {
          a.x = clamped.x;
          a.z = clamped.z;
          m.staticClamps += 1;
        }
      }
    }
  }

  private stepVehicles(
    dt: number,
    agents: CollidableAgent[],
    vehicles: PhysicsVehicle[],
    collision: WorldCollisionIndex,
    worldBounds: AabbBounds | undefined,
    m: CollisionStepMetrics
  ): void {
    const n = vehicles.length;
    if (n === 0) return;

    this.vehGrid.clear();
    for (let i = 0; i < n; i++) this.vehGrid.insert(vehicles[i]);

    this.charGrid.clear();
    for (let i = 0; i < agents.length; i++) this.charGrid.insert(agents[i]);

    // 1. AI lookahead braking, stopping distance, lane-dodge steering & stuck reverse recovery
    for (let i = 0; i < n; i++) {
      const a = vehicles[i];
      if (a.isParked) {
        a.currentSpeed = 0;
        a.vx = 0;
        a.vz = 0;
        a.braking = true;
        a.speedFactor = 0;
        continue;
      }

      const { fx, fz } = yawToForwardXZ(a.yaw);
      const lx = -fz;
      const lz = fx;
      const halfL = a.length * 0.5;
      const halfW = a.width * 0.5;
      const safeStop = computeSafeStoppingDistance(Math.max(a.currentSpeed, a.baseSpeed * 0.6), 2.5);
      let speedFactor = a.moveAllowed === false ? 0.35 : 1.0;
      let braking = a.moveAllowed === false;
      let blockedAhead = false;
      let dodgeSign = 0;

      // Check nearby vehicles with spatial hash
      const nearVehs = this.vehGrid.queryRadius(a.x + fx * (halfL + safeStop * 0.6), a.z + fz * (halfL + safeStop * 0.6), safeStop + halfL + 4.5, this.vehBuf);
      for (let j = 0; j < nearVehs.length; j++) {
        const b = nearVehs[j];
        if (b === a) continue;
        m.vehChecks += 1;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const forward = dx * fx + dz * fz;
        const side = dx * lx + dz * lz;
        if (forward <= 0) continue;

        const { fx: bfx, fz: bfz } = yawToForwardXZ(b.yaw);
        const aligned = Math.abs(fx * bfx + fz * bfz);
        const bProjLen = (b.length * 0.5) * aligned + (b.width * 0.5) * (1 - aligned);
        const bProjWid = (b.width * 0.5) * aligned + (b.length * 0.5) * (1 - aligned);
        const latClear = halfW + bProjWid + 0.55;
        const gap = forward - halfL - bProjLen;

        if (Math.abs(side) < latClear && gap < safeStop + 3.5) {
          if (gap < 2.1) {
            speedFactor = 0;
            braking = true;
            blockedAhead = true;
          } else {
            const t = Math.max(0, Math.min(1, (gap - 2.1) / Math.max(1.0, safeStop + 1.4)));
            if (t < speedFactor) speedFactor = t;
            braking = true;
          }

          // Attempt lane dodge around parked/stalled vehicles when clear laterally
          if (b.isParked || b.currentSpeed < 0.6) {
            dodgeSign = side >= 0 ? -1 : 1;
          }
        }
      }

      // Check pedestrians ahead of vehicle
      const nearPeds = this.charGrid.queryRadius(a.x + fx * (halfL + 6.0), a.z + fz * (halfL + 6.0), safeStop + halfL + 2.5, this.charBuf);
      for (let k = 0; k < nearPeds.length; k++) {
        const ag = nearPeds[k];
        if ((ag.y ?? 0) > 2.0) continue;
        const dx = ag.x - a.x;
        const dz = ag.z - a.z;
        const forward = dx * fx + dz * fz;
        const side = Math.abs(dx * lx + dz * lz);
        const gap = forward - halfL - ag.radius;
        if (gap > -0.5 && gap < safeStop + 2.0 && side < halfW + ag.radius + 0.9) {
          ag.yieldingToTraffic = true;
          if (gap < 2.0) {
            speedFactor = 0;
            braking = true;
            blockedAhead = true;
          } else {
            const t = Math.max(0, Math.min(1, (gap - 2.0) / Math.max(1.0, safeStop)));
            if (t < speedFactor) speedFactor = t;
            braking = true;
          }
        }
      }

      // Static building/road-obstacle lookahead
      const lookDist = Math.max(2.2, Math.min(safeStop * 0.6, 7.0));
      const lookObb: Obb2D = {
        x: a.x + fx * lookDist,
        z: a.z + fz * lookDist,
        halfL: halfL * 0.9,
        halfW: halfW * 0.9,
        fx,
        fz,
      };
      const lookPen = collision.measureOBBPenetration(lookObb, VEH_IGNORE_KINDS);
      if (lookPen.depth > 0.1) {
        if (lookDist < 3.2) {
          speedFactor = 0;
          braking = true;
          blockedAhead = true;
        } else {
          speedFactor = Math.min(speedFactor, 0.25);
          braking = true;
        }
        if (dodgeSign === 0) dodgeSign = deterministicHashSign(a.id, lookPen.id ?? 'obs');
      }

      // Lane-dodge steering if obstacle ahead and side corridor is free
      if (dodgeSign !== 0 && blockedAhead && a.axis !== undefined && a.laneCoord !== undefined) {
        const candidateOffset = Math.max(-1.6, Math.min(1.6, (a.latOffset ?? 0) + dodgeSign * 1.35));
        const tx = a.axis === 'x' ? a.x + fx * 1.2 : a.laneCoord + candidateOffset;
        const tz = a.axis === 'z' ? a.z + fz * 1.2 : a.laneCoord + candidateOffset;
        if (collision.measureOBBPenetration({ x: tx, z: tz, halfL, halfW, fx, fz }, VEH_IGNORE_KINDS).depth < 0.05) {
          a.targetLatOffset = candidateOffset;
        }
      } else if (!blockedAhead && a.targetLatOffset) {
        a.targetLatOffset *= Math.exp(-1.5 * dt);
        if (Math.abs(a.targetLatOffset) < 0.04) a.targetLatOffset = 0;
      }

      if (a.axis !== undefined && a.laneCoord !== undefined) {
        const prevOff = a.latOffset ?? 0;
        const targetOff = a.targetLatOffset ?? 0;
        const nextOff = prevOff + (targetOff - prevOff) * Math.min(1, dt * 3.8);
        a.latOffset = nextOff;
        if (a.axis === 'x') a.z = a.laneCoord + nextOff;
        else a.x = a.laneCoord + nextOff;
      }

      // Stuck detection & controlled reverse recovery
      if (a.reverseTimer && a.reverseTimer > 0) {
        a.reverseTimer -= dt;
        a.currentSpeed = -Math.min(2.2, a.baseSpeed * 0.35);
        a.braking = true;
      } else {
        const targetSpeed = a.baseSpeed * speedFactor;
        const rate = braking ? 11.5 : 4.5;
        a.currentSpeed += (targetSpeed - a.currentSpeed) * (1 - Math.exp(-rate * dt));
        if (speedFactor <= 0.01 && Math.abs(a.currentSpeed) < 0.15) a.currentSpeed = 0;
        a.braking = braking;
        a.speedFactor = speedFactor;

        if (blockedAhead && Math.abs(a.currentSpeed) < 0.25 && a.moveAllowed !== false) {
          a.stuckTimer = (a.stuckTimer ?? 0) + dt;
          if (a.stuckTimer > 2.4 && lookPen.depth > 0.1) {
            a.reverseTimer = 0.85;
            a.stuckTimer = 0;
            m.stuckEscapes += 1;
          }
        } else {
          a.stuckTimer = Math.max(0, (a.stuckTimer ?? 0) - dt * 1.5);
        }
      }

      // Advance vehicle using swept OBB CCD against static world obstacles
      const prevX = a.x;
      const prevZ = a.z;
      const stepVx = fx * a.currentSpeed;
      const stepVz = fz * a.currentSpeed;
      const nextX = prevX + stepVx * dt;
      const nextZ = prevZ + stepVz * dt;
      const stepDist = Math.hypot(nextX - prevX, nextZ - prevZ);

      const moveRes =
        stepDist > 0.35
          ? collision.sweepOBBMove(prevX, prevZ, nextX, nextZ, halfL, halfW, fx, fz, VEH_IGNORE_KINDS, worldBounds)
          : collision.resolveOBBStatic({ x: nextX, z: nextZ, halfL, halfW, fx, fz }, VEH_IGNORE_KINDS, worldBounds);

      if (moveRes.collided) {
        if (stepDist > 0.35) m.tunnelPreventions += 1;
        m.staticClamps += 1;
        const intoWall = stepVx * moveRes.normalX + stepVz * moveRes.normalZ;
        if (intoWall < -0.1) {
          // Stop forward speed cleanly on solid wall contact (no unrealistic bounce)
          a.currentSpeed *= 0.1;
          a.braking = true;
          a.speedFactor = 0;
        }
      }

      a.x = moveRes.x;
      a.z = moveRes.z;
      a.vx = (a.x - prevX) / Math.max(0.0001, dt);
      a.vz = (a.z - prevZ) / Math.max(0.0001, dt);

      // Wrap city loop avenues cleanly
      if (a.axis === 'x' && a.minBound !== undefined && a.maxBound !== undefined) {
        if ((a.dir ?? 1) === 1 && a.x > a.maxBound) a.x = a.minBound;
        if ((a.dir ?? 1) === -1 && a.x < a.minBound) a.x = a.maxBound;
      } else if (a.axis === 'z' && a.minBound !== undefined && a.maxBound !== undefined) {
        if ((a.dir ?? 1) === 1 && a.z > a.maxBound) a.z = a.minBound;
        if ((a.dir ?? 1) === -1 && a.z < a.minBound) a.z = a.maxBound;
      }
    }

    // 2. Exact SAT OBB-vs-OBB vehicle collision resolution with angle/speed/mass-dependent inelastic impulse
    for (let pass = 0; pass < 3; pass++) {
      this.vehGrid.clear();
      for (let i = 0; i < n; i++) this.vehGrid.insert(vehicles[i]);

      for (let i = 0; i < n; i++) {
        const a = vehicles[i];
        const obbA = toObb(a);
        const searchR = Math.hypot(obbA.halfL, obbA.halfW) + 6.5;
        const near = this.vehGrid.queryRadius(a.x, a.z, searchR, this.vehBuf);
        for (let j = 0; j < near.length; j++) {
          const b = near[j];
          if (b === a || a.id >= b.id) continue;
          m.vehChecks += 1;
          const hit = testOBBvsOBBSAT(obbA, toObb(b));
          if (!hit) continue;

          m.vehCollisions += 1;
          const invMassA = a.isParked ? 0 : 1 / Math.max(0.5, a.mass || 1.2);
          const invMassB = b.isParked ? 0 : 1 / Math.max(0.5, b.mass || 1.2);
          const invSum = invMassA + invMassB;
          if (invSum <= 0) continue;

          const push = hit.depth + 0.015;
          a.x -= hit.normalX * push * (invMassA / invSum);
          a.z -= hit.normalZ * push * (invMassA / invSum);
          b.x += hit.normalX * push * (invMassB / invSum);
          b.z += hit.normalZ * push * (invMassB / invSum);

          // Inelastic impulse (e = 0.12) dependent on relative speed & impact angle
          const rvx = b.vx - a.vx;
          const rvz = b.vz - a.vz;
          const velAlongNormal = rvx * hit.normalX + rvz * hit.normalZ;
          if (velAlongNormal < 0) {
            const restitution = 0.12;
            const imp = (-(1 + restitution) * velAlongNormal) / invSum;
            if (!a.isParked) {
              a.vx -= imp * invMassA * hit.normalX;
              a.vz -= imp * invMassA * hit.normalZ;
              const { fx, fz } = yawToForwardXZ(a.yaw);
              a.currentSpeed = a.vx * fx + a.vz * fz;
              a.braking = true;
              a.speedFactor = 0;
            }
            if (!b.isParked) {
              b.vx += imp * invMassB * hit.normalX;
              b.vz += imp * invMassB * hit.normalZ;
              const { fx, fz } = yawToForwardXZ(b.yaw);
              b.currentSpeed = b.vx * fx + b.vz * fz;
              b.braking = true;
              b.speedFactor = 0;
            }
          }

          // Re-clamp updated vehicle centers to avoid wall push-in
          if (!a.isParked) {
            const ra = collision.resolveOBBStatic(toObb(a), VEH_IGNORE_KINDS, worldBounds);
            a.x = ra.x;
            a.z = ra.z;
          }
          if (!b.isParked) {
            const rb = collision.resolveOBBStatic(toObb(b), VEH_IGNORE_KINDS, worldBounds);
            b.x = rb.x;
            b.z = rb.z;
          }
        }
      }
    }
  }

  private resolveVehiclesVsPedestrians(
    dt: number,
    agents: CollidableAgent[],
    vehicles: PhysicsVehicle[],
    collision: WorldCollisionIndex,
    worldBounds: AabbBounds | undefined,
    m: CollisionStepMetrics
  ): void {
    if (agents.length === 0 || vehicles.length === 0) return;
    this.charGrid.clear();
    for (let i = 0; i < agents.length; i++) this.charGrid.insert(agents[i]);

    for (let i = 0; i < vehicles.length; i++) {
      const car = vehicles[i];
      const { fx, fz } = yawToForwardXZ(car.yaw);
      const lx = -fz;
      const lz = fx;
      const halfL = car.length * 0.5;
      const halfW = car.width * 0.5;
      const speed = Math.abs(car.currentSpeed);

      const nearby = this.charGrid.queryRadius(car.x + fx * 3.0, car.z + fz * 3.0, halfL + 11.5, this.charBuf);
      for (let k = 0; k < nearby.length; k++) {
        const ag = nearby[k];
        if ((ag.y ?? 0) > 2.0) continue;

        const dx = ag.x - car.x;
        const dz = ag.z - car.z;
        const forward = dx * fx + dz * fz;
        const side = dx * lx + dz * lz;
        const absSide = Math.abs(side);
        const frontGap = forward - halfL - ag.radius;

        // Time-to-collision (TTC) crossing awareness + proactive pedestrian sidestep
        if (!car.isParked && speed > 0.3 && frontGap > -0.5 && frontGap < 12.0 && absSide < halfW + ag.radius + 1.45) {
          const ttc = frontGap / Math.max(0.5, speed);
          if (ttc < 2.2) {
            ag.yieldingToTraffic = true;
            if (!ag.isPlayer && absSide < halfW + 1.9) {
              const evadeSign = side >= 0 ? 1 : -1;
              const step = Math.min(2.6, 1.4 + (1.9 - Math.min(1.9, absSide))) * dt;
              const res = collision.resolveCircleMove(
                ag.x + lx * evadeSign * step,
                ag.z + lz * evadeSign * step,
                ag.radius,
                Boolean(ag.insideInterior),
                worldBounds,
                ag.y ?? 0
              );
              ag.x = res.x;
              ag.z = res.z;
            }
          }
        }

        // Solid OBB vs Circle contact resolution
        const clampedF = Math.max(-halfL, Math.min(halfL, forward));
        const clampedS = Math.max(-halfW, Math.min(halfW, side));
        const diffF = forward - clampedF;
        const diffS = side - clampedS;
        const distSq = diffF * diffF + diffS * diffS;
        if (distSq < ag.radius * ag.radius) {
          m.pedContacts += 1;
          let nf = diffF;
          let ns = diffS;
          let dist = Math.sqrt(distSq);
          if (dist < 0.001) {
            nf = 0;
            ns = side >= 0 ? 1 : -1;
            dist = 1;
          }
          const nx = (fx * nf + lx * ns) / dist;
          const nz = (fz * nf + lz * ns) / dist;
          const pen = ag.radius - (distSq < 0.000001 ? 0 : Math.sqrt(distSq)) + 0.045;

          const res = collision.resolveCircleMove(
            ag.x + nx * pen,
            ag.z + nz * pen,
            ag.radius,
            Boolean(ag.insideInterior),
            worldBounds,
            ag.y ?? 0
          );
          ag.x = res.x;
          ag.z = res.z;

          if (!car.isParked) {
            car.braking = true;
            car.speedFactor = 0;
            car.currentSpeed *= 0.2;
          }

          // Bounded gentle knockback proportional to vehicle speed (never launches!)
          const impact = Math.min(MAX_PUSH_SPEED, Math.max(0.8, speed * 0.55));
          if (ag.pushVx !== undefined && ag.pushVz !== undefined) {
            [ag.pushVx, ag.pushVz] = clampSpeed(
              ag.pushVx + nx * impact,
              ag.pushVz + nz * impact,
              MAX_PUSH_SPEED
            );
          }
        }
      }
    }
  }
}

const sharedEngine = new CollisionPhysicsEngine();

function cityVehicleYaw(car: CityVehicle): number {
  if (car.yaw !== undefined) return car.yaw;
  if (car.axis === 'x') return car.dir === 1 ? 0 : Math.PI;
  return car.dir === 1 ? -Math.PI / 2 : Math.PI / 2;
}

export function syncCityVehiclesToPhysics(cars: CityVehicle[], ewGreen: boolean): PhysicsVehicle[] {
  const out: PhysicsVehicle[] = new Array(cars.length);
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const yaw = cityVehicleYaw(c);
    const { fx, fz } = yawToForwardXZ(yaw);
    const mass = c.kind === 'bus' ? 5.2 : c.kind === 'van' ? 2.4 : c.kind === 'police' ? 1.8 : 1.3;
    out[i] = {
      id: c.id ?? `veh_${i}`,
      x: c.group.position.x,
      z: c.group.position.z,
      yaw,
      length: c.length,
      width: c.width,
      vx: c.vx ?? fx * c.currentSpeed,
      vz: c.vz ?? fz * c.currentSpeed,
      currentSpeed: c.currentSpeed,
      baseSpeed: c.baseSpeed,
      mass: c.mass ?? mass,
      isParked: Boolean(c.isParked),
      axis: c.axis,
      laneCoord: c.laneCoord,
      dir: c.dir,
      moveAllowed: c.axis === 'x' ? ewGreen : !ewGreen,
      minBound: c.minBound,
      maxBound: c.maxBound,
      latOffset: c.latOffset ?? 0,
      targetLatOffset: c.targetLatOffset ?? 0,
      stuckTimer: c.stuckTimer ?? 0,
      reverseTimer: c.reverseTimer ?? 0,
      kind: c.kind,
    };
  }
  return out;
}

export function applyPhysicsToCityVehicles(cars: CityVehicle[], phys: PhysicsVehicle[]): VehicleObstacleState[] {
  const overrides: VehicleObstacleState[] = new Array(cars.length);
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i];
    const p = phys[i];
    c.yaw = p.yaw;
    c.vx = p.vx;
    c.vz = p.vz;
    c.currentSpeed = p.currentSpeed;
    c.braking = Boolean(p.braking);
    c.latOffset = p.latOffset ?? 0;
    c.targetLatOffset = p.targetLatOffset ?? 0;
    c.stuckTimer = p.stuckTimer ?? 0;
    c.reverseTimer = p.reverseTimer ?? 0;
    c.group.position.x = p.x;
    c.group.position.z = p.z;

    overrides[i] = {
      speedFactor: p.speedFactor ?? 1,
      braking: Boolean(p.braking),
      x: p.x,
      z: p.z,
      yaw: p.yaw,
      latOffset: p.latOffset,
      targetLatOffset: p.targetLatOffset,
      reverseActive: (p.reverseTimer ?? 0) > 0,
      directControlled: true,
    };
  }
  return overrides;
}

/**
 * Full unified fixed-timestep city physics step for VendingShopScene.
 */
export function stepCityPhysics(
  dt: number,
  cars: CityVehicle[],
  agents: CollidableAgent[],
  collision: WorldCollisionIndex,
  ewGreen: boolean,
  worldBounds?: AabbBounds
): { overrides: VehicleObstacleState[]; metrics: CollisionStepMetrics } {
  const physCars = syncCityVehiclesToPhysics(cars, ewGreen);
  const metrics = sharedEngine.step(dt, agents, physCars, collision, worldBounds);
  const overrides = applyPhysicsToCityVehicles(cars, physCars);
  return { overrides, metrics };
}

export function getSharedPhysicsEngine(): CollisionPhysicsEngine {
  return sharedEngine;
}

/** Backward-compatible crowd resolver delegating to v2 PBD engine */
export function resolveCharacterCrowdCollisions(
  agents: CollidableAgent[],
  collision: WorldCollisionIndex
): void {
  if (agents.length < 2) return;
  const eng = new CollisionPhysicsEngine();
  eng.fixedStep(FIXED_PHYSICS_DT, agents, [], collision);
}

/** Backward-compatible traffic resolver delegating to v2 SAT & lane-dodge engine */
export function resolveTrafficAndPedestrians(
  cars: CityVehicle[],
  agents: CollidableAgent[],
  collision: WorldCollisionIndex,
  dt: number
): VehicleObstacleState[] {
  return stepCityPhysics(dt, cars, agents, collision, true).overrides;
}
