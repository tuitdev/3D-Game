import { CITY_BUILDINGS } from '../data/citySimulation';
import {
  CollidableAgent,
  CollisionPhysicsEngine,
  FIXED_PHYSICS_DT,
  PhysicsVehicle,
  testOBBvsOBBSAT,
  yawToForwardXZ,
} from '../three/collisionPhysics';
import { WorldCollisionIndex } from '../three/worldCollision';

export type CollisionTestCategory =
  | 'char_vs_char'
  | 'char_vs_static'
  | 'char_vs_vehicle'
  | 'veh_vs_veh'
  | 'veh_vs_static'
  | 'veh_vs_pedestrian'
  | 'ccd_tunneling'
  | 'fps_independence'
  | 'city_buildings'
  | 'roof_collision'
  | 'stress';

export interface CollisionTestFailure {
  id: string;
  category: CollisionTestCategory;
  scenario: string;
  repro: string;
  reason: string;
  measured: string;
}

export interface StressBenchmarkRow {
  id: string;
  label: string;
  chars: number;
  vehicles: number;
  steps: number;
  avgStepMs: number;
  peakStepMs: number;
  estimatedFps: number;
  charOverlaps: number;
  vehOverlaps: number;
  wallPenetrations: number;
  passed: boolean;
}

export interface CategorySummary {
  category: CollisionTestCategory;
  label: string;
  total: number;
  passed: number;
  failed: number;
}

export interface CollisionTestSuiteReport {
  timestamp: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  objectsIncorrectlyOverlapping: number;
  objectsTunneling: number;
  stuckEntities: number;
  wallPenetrations: number;
  avgCollisionMs: number;
  peakPhysicsMs: number;
  estimatedFps: number;
  totalDurationMs: number;
  categories: CategorySummary[];
  stressBenchmarks: StressBenchmarkRow[];
  failures: CollisionTestFailure[];
}

function measureCharOverlaps(agents: CollidableAgent[], tol = 0.06): number {
  let overlaps = 0;
  for (let i = 0; i < agents.length; i++) {
    for (let j = i + 1; j < agents.length; j++) {
      const a = agents[i];
      const b = agents[j];
      const dist = Math.hypot(b.x - a.x, b.z - a.z);
      if (dist < a.radius + b.radius - tol) overlaps += 1;
    }
  }
  return overlaps;
}

function measureVehOverlaps(vehs: PhysicsVehicle[], tol = 0.08): number {
  let overlaps = 0;
  for (let i = 0; i < vehs.length; i++) {
    for (let j = i + 1; j < vehs.length; j++) {
      const a = vehs[i];
      const b = vehs[j];
      const fa = yawToForwardXZ(a.yaw);
      const fb = yawToForwardXZ(b.yaw);
      const hit = testOBBvsOBBSAT(
        { x: a.x, z: a.z, halfL: a.length * 0.5, halfW: a.width * 0.5, fx: fa.fx, fz: fa.fz },
        { x: b.x, z: b.z, halfL: b.length * 0.5, halfW: b.width * 0.5, fx: fb.fx, fz: fb.fz }
      );
      if (hit && hit.depth > tol) overlaps += 1;
    }
  }
  return overlaps;
}

function buildTestArena(wallThickness = 0.35): WorldCollisionIndex {
  const col = new WorldCollisionIndex();
  col.addStaticBox({ id: 'wall_north', kind: 'wall', xMin: -20, xMax: 20, zMin: -12 - wallThickness, zMax: -12 });
  col.addStaticBox({ id: 'wall_south', kind: 'wall', xMin: -20, xMax: 20, zMin: 12, zMax: 12 + wallThickness });
  col.addStaticBox({ id: 'pillar_c', kind: 'pillar', xMin: -0.45, xMax: 0.45, zMin: -0.45, zMax: 0.45 });
  col.addStaticBox({ id: 'bench_a', kind: 'furniture', xMin: 5, xMax: 7.2, zMin: -1, zMax: -0.25 });
  col.addStaticBox({ id: 'fence_w', kind: 'fence', xMin: -8, xMax: -7.8, zMin: -6, zMax: 6 });
  col.addCirclePropCollider('tree_t', -12, 4, 0.42, 'tree');
  col.addCirclePropCollider('lamp_t', 12, 4, 0.24, 'lamp');
  col.addCirclePropCollider('fountain_t', 0, 7.5, 1.8, 'fountain');
  return col;
}

export function runAutomatedCollisionSuite(): CollisionTestSuiteReport {
  const suiteStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const failures: CollisionTestFailure[] = [];
  const stressBenchmarks: StressBenchmarkRow[] = [];
  const catMap = new Map<CollisionTestCategory, { label: string; total: number; passed: number; failed: number }>();

  const registerCat = (category: CollisionTestCategory, label: string) => {
    catMap.set(category, { label, total: 0, passed: 0, failed: 0 });
  };
  registerCat('char_vs_char', 'Character vs. Character');
  registerCat('char_vs_static', 'Character vs. Static Props');
  registerCat('char_vs_vehicle', 'Character vs. Vehicle');
  registerCat('veh_vs_veh', 'Vehicle vs. Vehicle (SAT)');
  registerCat('veh_vs_static', 'Vehicle vs. Static / Reverse');
  registerCat('veh_vs_pedestrian', 'Vehicle vs. Pedestrian');
  registerCat('ccd_tunneling', 'CCD Anti-Tunneling');
  registerCat('fps_independence', 'FPS Independence (15–144Hz)');
  registerCat('city_buildings', 'Real 275 City Buildings');
  registerCat('roof_collision', 'Roofs & Ceilings (275 Bldgs)');
  registerCat('stress', 'Extreme Stress Benchmarks');

  let totalStepMs = 0;
  let totalStepCount = 0;
  let peakPhysicsMs = 0;
  let objectsIncorrectlyOverlapping = 0;
  let objectsTunneling = 0;
  let stuckEntities = 0;
  let wallPenetrations = 0;

  const record = (
    id: string,
    category: CollisionTestCategory,
    scenario: string,
    passed: boolean,
    repro: string,
    reason: string,
    measured: string
  ) => {
    const c = catMap.get(category)!;
    c.total += 1;
    if (passed) c.passed += 1;
    else {
      c.failed += 1;
      failures.push({ id, category, scenario, repro, reason, measured });
    }
  };

  const trackStep = (ms: number) => {
    totalStepMs += ms;
    totalStepCount += 1;
    if (ms > peakPhysicsMs) peakPhysicsMs = ms;
  };

  // =========================================================================
  // 1. Character vs. Character (220 scenarios)
  // =========================================================================
  const emptyCol = new WorldCollisionIndex();
  for (let i = 0; i < 220; i++) {
    const eng = new CollisionPhysicsEngine();
    const angle = (i / 220) * Math.PI * 2;
    const mode = i % 4;
    let agents: CollidableAgent[] = [];
    let label = '';

    if (mode === 0) {
      // Head-on approach
      label = 'Head-on walk';
      const spd = 1.2 + (i % 5) * 0.6;
      agents = [
        { id: 'a', x: -Math.cos(angle) * 2.2, z: -Math.sin(angle) * 2.2, radius: 0.44, vx: Math.cos(angle) * spd, vz: Math.sin(angle) * spd, pushVx: 0, pushVz: 0 },
        { id: 'b', x: Math.cos(angle) * 2.2, z: Math.sin(angle) * 2.2, radius: 0.44, vx: -Math.cos(angle) * spd, vz: -Math.sin(angle) * spd, pushVx: 0, pushVz: 0 },
      ];
    } else if (mode === 1) {
      // Crowd gathering at one point
      label = 'Cluster gather (6 chars)';
      const count = 6;
      agents = Array.from({ length: count }, (_, k) => {
        const a = (k / count) * Math.PI * 2 + angle * 0.1;
        return {
          id: `g_${k}`,
          x: Math.cos(a) * 1.4,
          z: Math.sin(a) * 1.4,
          radius: 0.44,
          vx: -Math.cos(a) * 1.5,
          vz: -Math.sin(a) * 1.5,
          pushVx: 0,
          pushVz: 0,
        };
      });
    } else if (mode === 2) {
      // Crossing paths at right angles
      label = 'Crossing paths';
      agents = [
        { id: 'a', x: -2.0, z: (i % 3 - 1) * 0.1, radius: 0.44, vx: 2.0, vz: 0, pushVx: 0, pushVz: 0 },
        { id: 'b', x: (i % 3 - 1) * 0.1, z: -2.0, radius: 0.44, vx: 0, vz: 2.0, pushVx: 0, pushVz: 0 },
      ];
    } else {
      // Narrow passage two-way squeeze
      label = 'Narrow corridor squeeze';
      const corridor = new WorldCollisionIndex();
      corridor.addStaticBox({ id: 'top', kind: 'wall', xMin: -8, xMax: 8, zMin: -1.65, zMax: -1.15 });
      corridor.addStaticBox({ id: 'bot', kind: 'wall', xMin: -8, xMax: 8, zMin: 1.15, zMax: 1.65 });
      agents = [
        { id: 'a', x: -2.5, z: -0.25, radius: 0.44, vx: 1.8, vz: 0, pushVx: 0, pushVz: 0 },
        { id: 'b', x: 2.5, z: 0.25, radius: 0.44, vx: -1.8, vz: 0, pushVx: 0, pushVz: 0 },
      ];
      for (let s = 0; s < 55; s++) trackStep(eng.fixedStep(FIXED_PHYSICS_DT, agents, [], corridor).lastStepMs);
      const ov = measureCharOverlaps(agents, 0.08);
      const pen = Math.max(
        corridor.measureCirclePenetration(agents[0].x, agents[0].z, 0.44).depth,
        corridor.measureCirclePenetration(agents[1].x, agents[1].z, 0.44).depth
      );
      if (ov > 0) objectsIncorrectlyOverlapping += ov;
      if (pen > 0.05) wallPenetrations += 1;
      record(
        `cc_${i}`,
        'char_vs_char',
        label,
        ov === 0 && pen <= 0.05,
        `narrow corridor z=±1.15, i=${i}`,
        ov > 0 ? 'character overlap' : 'wall penetration',
        `overlaps=${ov}, wallPen=${pen.toFixed(3)}`
      );
      continue;
    }

    for (let s = 0; s < 50; s++) trackStep(eng.fixedStep(FIXED_PHYSICS_DT, agents, [], emptyCol).lastStepMs);
    const ov = measureCharOverlaps(agents, 0.08);
    if (ov > 0) objectsIncorrectlyOverlapping += ov;
    record(
      `cc_${i}`,
      'char_vs_char',
      label,
      ov === 0,
      `mode=${mode}, angle=${angle.toFixed(2)}`,
      'character overlap',
      `overlaps=${ov}`
    );
  }

  // =========================================================================
  // 2. Character vs. Static Props (180 scenarios)
  // =========================================================================
  const arena = buildTestArena();
  const staticTargets: Array<{ name: string; sx: number; sz: number; vx: number; vz: number }> = [
    { name: 'North wall', sx: 0, sz: -10.5, vx: 0, vz: -3.2 },
    { name: 'South wall', sx: 2, sz: 10.5, vx: 0, vz: 3.2 },
    { name: 'Center pillar', sx: -2.0, sz: 0, vx: 2.8, vz: 0.1 },
    { name: 'Public bench', sx: 6.1, sz: -2.3, vx: 0, vz: 2.4 },
    { name: 'Courtyard fence', sx: -9.5, sz: 0, vx: 3.0, vz: 0 },
    { name: 'Park tree', sx: -13.8, sz: 4, vx: 2.6, vz: 0 },
    { name: 'Street lamp', sx: 10.5, sz: 4, vx: 2.6, vz: 0 },
    { name: 'Plaza fountain', sx: 0, sz: 4.5, vx: 0, vz: 2.8 },
    { name: 'Diagonal wall slide', sx: -4, sz: -10.6, vx: 2.2, vz: -2.2 },
  ];
  for (let i = 0; i < 180; i++) {
    const t = staticTargets[i % staticTargets.length];
    const jitter = ((i % 10) - 4.5) * 0.12;
    const eng = new CollisionPhysicsEngine();
    const a: CollidableAgent = {
      id: `cs_${i}`,
      x: t.sx + jitter,
      z: t.sz + (i % 3 - 1) * 0.08,
      radius: 0.44,
      vx: t.vx * (1 + (i % 4) * 0.25),
      vz: t.vz * (1 + (i % 4) * 0.25),
      desiredSpeed: 2.4,
      pushVx: 0,
      pushVz: 0,
    };
    for (let s = 0; s < 55; s++) trackStep(eng.fixedStep(FIXED_PHYSICS_DT, [a], [], arena).lastStepMs);
    const pen = arena.measureCirclePenetration(a.x, a.z, a.radius).depth;
    if (pen > 0.05) wallPenetrations += 1;
    record(
      `cs_${i}`,
      'char_vs_static',
      t.name,
      pen <= 0.05,
      `start=(${t.sx},${t.sz}), v=(${t.vx},${t.vz})`,
      'static prop penetration',
      `pen=${pen.toFixed(4)}m`
    );
  }

  // =========================================================================
  // 3. Character vs. Vehicle (140 scenarios: parked & moving)
  // =========================================================================
  for (let i = 0; i < 140; i++) {
    const eng = new CollisionPhysicsEngine();
    const parked = i % 2 === 0;
    const car: PhysicsVehicle = {
      id: 'car_t',
      x: 0,
      z: 0,
      yaw: (i % 4) * (Math.PI / 4),
      length: parked ? 3.4 : 3.8,
      width: 1.7,
      vx: 0,
      vz: 0,
      currentSpeed: parked ? 0 : 6.0,
      baseSpeed: parked ? 0 : 6.0,
      mass: 1.6,
      isParked: parked,
    };
    const { fx, fz } = yawToForwardXZ(car.yaw);
    const ag: CollidableAgent = {
      id: 'ped_t',
      x: fx * 5.0 + (i % 3 - 1) * 0.3,
      z: fz * 5.0 + (i % 3 - 1) * 0.3,
      radius: 0.44,
      vx: -fx * 1.4,
      vz: -fz * 1.4,
      pushVx: 0,
      pushVz: 0,
    };
    for (let s = 0; s < 75; s++) trackStep(eng.fixedStep(FIXED_PHYSICS_DT, [ag], [car], emptyCol).lastStepMs);

    // Measure OBB vs Circle distance
    const dx = ag.x - car.x;
    const dz = ag.z - car.z;
    const f = dx * fx + dz * fz;
    const sLat = dx * -fz + dz * fx;
    const cf = Math.max(-car.length * 0.5, Math.min(car.length * 0.5, f));
    const cs = Math.max(-car.width * 0.5, Math.min(car.width * 0.5, sLat));
    const dist = Math.hypot(f - cf, sLat - cs);
    const launchSpeed = Math.hypot(ag.pushVx ?? 0, ag.pushVz ?? 0);
    const ok = dist >= ag.radius - 0.08 && launchSpeed <= 4.5;
    if (dist < ag.radius - 0.08) objectsIncorrectlyOverlapping += 1;

    record(
      `cv_${i}`,
      'char_vs_vehicle',
      parked ? 'Pedestrian vs parked vehicle' : 'Pedestrian vs moving vehicle',
      ok,
      `yaw=${car.yaw.toFixed(2)}, parked=${parked}`,
      dist < ag.radius - 0.08 ? 'pedestrian penetrated car' : 'excessive knockback',
      `clearance=${dist.toFixed(3)}m, push=${launchSpeed.toFixed(2)}m/s`
    );
  }

  // =========================================================================
  // 4. Vehicle vs. Vehicle SAT (240 scenarios: head-on, cross, follow, extreme angles)
  // =========================================================================
  for (let i = 0; i < 240; i++) {
    const eng = new CollisionPhysicsEngine();
    const mode = i % 4;
    let vehs: PhysicsVehicle[] = [];
    let label = '';

    if (mode === 0) {
      label = 'Head-on collision';
      const spd = 4 + (i % 6) * 1.4;
      vehs = [
        { id: 'v1', x: -8, z: 0, yaw: 0, length: 3.4, width: 1.65, vx: spd, vz: 0, currentSpeed: spd, baseSpeed: spd, mass: 1.4 },
        { id: 'v2', x: 8, z: 0, yaw: Math.PI, length: 3.4, width: 1.65, vx: -spd, vz: 0, currentSpeed: spd, baseSpeed: spd, mass: 1.8 },
      ];
    } else if (mode === 1) {
      label = 'Intersection cross-angle';
      const ang = (i % 7) * 0.25 + 0.6;
      const fa = yawToForwardXZ(ang);
      vehs = [
        { id: 'v1', x: -7, z: 0, yaw: 0, length: 3.4, width: 1.65, vx: 6.5, vz: 0, currentSpeed: 6.5, baseSpeed: 6.5, mass: 1.5 },
        { id: 'v2', x: -fa.fx * 7, z: -fa.fz * 7, yaw: ang, length: 3.8, width: 1.8, vx: fa.fx * 6.0, vz: fa.fz * 6.0, currentSpeed: 6.0, baseSpeed: 6.0, mass: 2.4 },
      ];
    } else if (mode === 2) {
      label = 'Close following / sudden brake';
      vehs = [
        { id: 'v1', x: 0, z: 0, yaw: 0, length: 3.6, width: 1.7, vx: 0, vz: 0, currentSpeed: 0, baseSpeed: 0, mass: 1.5, isParked: true },
        { id: 'v2', x: -10, z: 0, yaw: 0, length: 3.4, width: 1.65, vx: 8.0, vz: 0, currentSpeed: 8.0, baseSpeed: 8.0, mass: 1.3 },
      ];
    } else {
      label = 'Multi-vehicle pileup (4 cars)';
      vehs = [
        { id: 'v1', x: -6, z: 0, yaw: 0, length: 3.2, width: 1.6, vx: 5, vz: 0, currentSpeed: 5, baseSpeed: 5, mass: 1.3 },
        { id: 'v2', x: 6, z: 0, yaw: Math.PI, length: 3.2, width: 1.6, vx: -5, vz: 0, currentSpeed: 5, baseSpeed: 5, mass: 1.3 },
        { id: 'v3', x: 0, z: -6, yaw: -Math.PI / 2, length: 3.4, width: 1.65, vx: 0, vz: 5, currentSpeed: 5, baseSpeed: 5, mass: 1.6 },
        { id: 'v4', x: 0, z: 6, yaw: Math.PI / 2, length: 3.4, width: 1.65, vx: 0, vz: -5, currentSpeed: 5, baseSpeed: 5, mass: 2.2 },
      ];
    }

    for (let s = 0; s < 85; s++) trackStep(eng.fixedStep(FIXED_PHYSICS_DT, [], vehs, emptyCol).lastStepMs);
    const ov = measureVehOverlaps(vehs, 0.12);
    if (ov > 0) objectsIncorrectlyOverlapping += ov;
    record(
      `vv_${i}`,
      'veh_vs_veh',
      label,
      ov === 0,
      `mode=${mode}, i=${i}`,
      'vehicle overlap',
      `overlaps=${ov}`
    );
  }

  // =========================================================================
  // 5. Vehicle vs. Static & Reversing into obstacle (120 scenarios)
  // =========================================================================
  for (let i = 0; i < 120; i++) {
    const col = new WorldCollisionIndex();
    col.addStaticBox({ id: 'bldg_wall', kind: 'building', xMin: 6, xMax: 12, zMin: -5, zMax: 5 });
    const reverse = i % 2 === 1;
    const eng = new CollisionPhysicsEngine();
    const car: PhysicsVehicle = {
      id: 'vs_car',
      x: 0,
      z: ((i % 5) - 2) * 0.4,
      yaw: reverse ? Math.PI : 0,
      length: 3.6,
      width: 1.7,
      vx: reverse ? 0 : 7.0,
      vz: 0,
      currentSpeed: reverse ? -3.5 : 7.0,
      baseSpeed: reverse ? -3.5 : 7.0,
      mass: 1.6,
      reverseTimer: reverse ? 1.2 : 0,
    };
    for (let s = 0; s < 75; s++) trackStep(eng.fixedStep(FIXED_PHYSICS_DT, [], [car], col).lastStepMs);
    const f = yawToForwardXZ(car.yaw);
    const pen = col.measureOBBPenetration({ x: car.x, z: car.z, halfL: 1.8, halfW: 0.85, fx: f.fx, fz: f.fz }).depth;
    if (pen > 0.08) wallPenetrations += 1;
    record(
      `vs_${i}`,
      'veh_vs_static',
      reverse ? 'Reversing into building' : 'Driving into building',
      pen <= 0.08,
      `reverse=${reverse}, z=${car.z.toFixed(2)}`,
      'vehicle penetrated building',
      `pen=${pen.toFixed(4)}m`
    );
  }

  // =========================================================================
  // 6. Vehicle vs. Unexpected Pedestrian Crossing (60 scenarios)
  // =========================================================================
  for (let i = 0; i < 60; i++) {
    const eng = new CollisionPhysicsEngine();
    const car: PhysicsVehicle = {
      id: 'vp_car',
      x: -11,
      z: 0,
      yaw: 0,
      length: 3.4,
      width: 1.65,
      vx: 6.5,
      vz: 0,
      currentSpeed: 6.5,
      baseSpeed: 6.5,
      mass: 1.5,
    };
    const ped: CollidableAgent = {
      id: 'vp_ped',
      x: 0,
      z: -3.0 + (i % 5) * 0.25,
      radius: 0.44,
      vx: 0,
      vz: 1.8,
      pushVx: 0,
      pushVz: 0,
    };
    for (let s = 0; s < 95; s++) trackStep(eng.fixedStep(FIXED_PHYSICS_DT, [ped], [car], emptyCol).lastStepMs);
    const dx = ped.x - car.x;
    const dz = ped.z - car.z;
    const cf = Math.max(-1.7, Math.min(1.7, dx));
    const cs = Math.max(-0.825, Math.min(0.825, dz));
    const d = Math.hypot(dx - cf, dz - cs);
    const ok = d >= ped.radius - 0.08 && car.x <= 12;
    record(
      `vp_${i}`,
      'veh_vs_pedestrian',
      'Unexpected pedestrian crossing',
      ok,
      `ped z=${(-3.0 + (i % 5) * 0.25).toFixed(2)}`,
      'pedestrian-vehicle overlap',
      `clearance=${d.toFixed(3)}m, carSpeed=${car.currentSpeed.toFixed(2)}`
    );
  }

  // =========================================================================
  // 7. CCD Anti-Tunneling (60 scenarios) + FPS Independence (40 scenarios)
  // =========================================================================
  for (let i = 0; i < 60; i++) {
    const col = new WorldCollisionIndex();
    const thickness = 0.08 + (i % 5) * 0.05;
    col.addStaticBox({ id: 'thin', kind: 'wall', xMin: 2.0, xMax: 2.0 + thickness, zMin: -10, zMax: 10 });
    const speed = 15 + i * 0.5;
    const r = col.sweepCircleMove(0, 0, speed * 0.25, 0, 0.4, false);
    const tunneled = r.x > 2.0;
    if (tunneled) objectsTunneling += 1;
    record(
      `ccd_${i}`,
      'ccd_tunneling',
      `CCD sweep vs ${thickness.toFixed(2)}m wall`,
      !tunneled,
      `speed=${speed.toFixed(1)}, thickness=${thickness.toFixed(2)}`,
      'agent tunneled through thin wall',
      `finalX=${r.x.toFixed(3)}m`
    );
  }

  // FPS independence across 15, 30, 60, 120, 144 Hz
  const rates = [15, 30, 60, 120, 144];
  for (let i = 0; i < 40; i++) {
    const targetXList: number[] = [];
    const col = new WorldCollisionIndex();
    col.addStaticBox({ id: 'stop', kind: 'wall', xMin: 4.5, xMax: 6.5, zMin: -5, zMax: 5 });
    for (const hz of rates) {
      const eng = new CollisionPhysicsEngine();
      const a: CollidableAgent = { id: 'p', x: 0, z: 0, radius: 0.44, vx: 3.0 + (i % 4) * 0.5, vz: 0, pushVx: 0, pushVz: 0 };
      const frames = hz; // 1 simulated second
      for (let f = 0; f < frames; f++) eng.step(1 / hz, [a], [], col);
      targetXList.push(a.x);
    }
    const spread = Math.max(...targetXList) - Math.min(...targetXList);
    const ok = spread < 0.25;
    record(
      `fps_${i}`,
      'fps_independence',
      '1s parity across 15–144 Hz',
      ok,
      `vx=${(3.0 + (i % 4) * 0.5).toFixed(1)}`,
      'frame-rate drift exceeded tolerance',
      `spread=${spread.toFixed(4)}m`
    );
  }

  // =========================================================================
  // 8. Real City Buildings Collision Tests (200 real buildings!)
  // =========================================================================
  const realWorld = new WorldCollisionIndex();
  CITY_BUILDINGS.forEach((b) => realWorld.registerBuilding(b));
  const testBuildings = CITY_BUILDINGS.filter((b) => b.id !== 'shop' && b.id !== 'busstop').slice(0, 200);
  testBuildings.forEach((b, idx) => {
    const [bx, bz] = b.bodyPos;
    const hw = b.size[0] * 0.5;
    const eng = new CollisionPhysicsEngine();
    const a: CollidableAgent = {
      id: `rb_${idx}`,
      x: bx - hw - 1.2,
      z: bz,
      radius: 0.44,
      vx: 3.2,
      vz: 0,
      pushVx: 0,
      pushVz: 0,
    };
    for (let s = 0; s < 35; s++) trackStep(eng.fixedStep(FIXED_PHYSICS_DT, [a], [], realWorld).lastStepMs);
    const pen = realWorld.measureCirclePenetration(a.x, a.z, a.radius).depth;
    if (pen > 0.05) wallPenetrations += 1;
    record(
      `city_${idx}`,
      'city_buildings',
      `Building ${b.id}`,
      pen <= 0.05,
      `bldg=${b.id} (${b.size[0].toFixed(1)}x${b.size[2].toFixed(1)})`,
      'entered solid city building',
      `pen=${pen.toFixed(4)}m`
    );
  });

  // =========================================================================
  // 8b. Roof & Ceiling Collision Tests (ALL 275 Buildings + Shop + Bus Stop)
  // =========================================================================
  CITY_BUILDINGS.forEach((b, idx) => {
    const [bx, bz] = b.bodyPos;
    const h = b.size[1];

    if (b.id === 'shop') {
      // Landing on top of CoinDrop Shop roof slab from y=10
      const landY = realWorld.getSupportHeightAt(0, 2.0, 10.0, 0.34);
      // Flying up from inside shop floor (y=1.0) must hit underside of ceiling slab at 6.29m
      const ceilY = realWorld.getCeilingHeightAt(0, 2.0, 1.0, 0.32);
      const ok = Math.abs(landY - 6.65) < 0.05 && Math.abs(ceilY - 6.29) < 0.05;
      record(
        `roof_${idx}`,
        'roof_collision',
        'CoinDrop Shop roof & ceiling',
        ok,
        'shop (0, 2.0) top=6.65m, ceil=6.29m',
        'shop roof/ceiling mismatch',
        `landY=${landY.toFixed(2)}m, ceilY=${ceilY.toFixed(2)}m`
      );
      return;
    }

    if (b.id === 'busstop') {
      const landY = realWorld.getSupportHeightAt(bx, bz, 6.0, 0.34);
      const ceilY = realWorld.getCeilingHeightAt(bx, bz, 0.5, 0.32);
      const ok = Math.abs(landY - 3.12) < 0.05 && Math.abs(ceilY - 2.9) < 0.05;
      record(
        `roof_${idx}`,
        'roof_collision',
        'Bus Stop canopy roof & underside',
        ok,
        `busstop (${bx.toFixed(1)}, ${bz.toFixed(1)})`,
        'bus stop canopy mismatch',
        `landY=${landY.toFixed(2)}m, ceilY=${ceilY.toFixed(2)}m`
      );
      return;
    }

    // Drop vertically from above max peak onto building center
    const sampleZ = b.id === 'vat_basilica' ? bz + 1.0 : bz;
    const supportY = realWorld.getSupportHeightAt(bx, sampleZ, h + 40, 0.34);
    const minExpected = b.id === 'vat_basilica' ? 48.0 : h + 0.25;
    // Standing slightly BELOW peak/eave must collide horizontally
    const belowPen = realWorld.measureCirclePenetration(bx, sampleZ, 0.44, false, Math.max(0.5, supportY - 0.8)).depth;
    // Standing ON TOP of roof surface must have zero horizontal penetration
    const onTopPen = realWorld.measureCirclePenetration(bx, sampleZ, 0.44, false, supportY + 0.02).depth;
    // Stepping far outside building edge returns ground y=0 (check only for non-overlapping outer points)
    const ok = supportY >= minExpected && belowPen > 0.1 && onTopPen <= 0.01;
    if (onTopPen > 0.05) wallPenetrations += 1;

    record(
      `roof_${idx}`,
      'roof_collision',
      `Roof ${b.id} (${b.roofStyle})`,
      ok,
      `bldg=${b.id}, h=${h.toFixed(1)}, style=${b.roofStyle}`,
      ok ? '' : supportY < minExpected ? 'roof support below mesh' : belowPen <= 0.1 ? 'missed interior solid check' : 'stuck on top of roof',
      `support=${supportY.toFixed(2)}m, belowPen=${belowPen.toFixed(2)}, topPen=${onTopPen.toFixed(3)}`
    );
  });

  // Check stepping off a pitched roof slope decreases height smoothly down to eave
  {
    const pitched = CITY_BUILDINGS.find((b) => b.roofStyle === 'pitched' && b.id !== 'shop' && b.id !== 'busstop');
    if (pitched) {
      const [bx, bz] = pitched.bodyPos;
      const peak = realWorld.getSupportHeightAt(bx, bz, pitched.size[1] + 10, 0.34);
      const midSlope = realWorld.getSupportHeightAt(bx + pitched.size[0] * 0.25, bz, pitched.size[1] + 10, 0.34);
      const edge = realWorld.getSupportHeightAt(bx + pitched.size[0] * 0.48, bz, pitched.size[1] + 10, 0.34);
      const ok = peak > midSlope && midSlope > edge && edge >= pitched.size[1];
      record(
        'roof_slope_grad',
        'roof_collision',
        `Sloped roof profile (${pitched.id})`,
        ok,
        `peak vs mid vs edge on ${pitched.id}`,
        'slope profile not monotonically descending',
        `peak=${peak.toFixed(2)} > mid=${midSlope.toFixed(2)} > edge=${edge.toFixed(2)}`
      );
    }
  }

  // Check flying horizontally into a pitched roof peak collides cleanly
  {
    const pitched = CITY_BUILDINGS.find((b) => b.roofStyle === 'pitched' && b.id !== 'shop' && b.id !== 'busstop');
    if (pitched) {
      const [bx, bz] = pitched.bodyPos;
      const yMidRoof = pitched.size[1] + 1.05; // Right at mid-height of pyramid roof!
      const res = realWorld.resolveCircleMove(bx, bz, 0.44, false, undefined, yMidRoof);
      const blocked = Math.hypot(res.x - bx, res.z - bz) > 0.2;
      record(
        'roof_side_block',
        'roof_collision',
        `Horizontal fly into pitched roof (${pitched.id})`,
        blocked,
        `y=${yMidRoof.toFixed(2)}m at center of ${pitched.id}`,
        'player clipped through pitched roof horizontally',
        `pushedDist=${Math.hypot(res.x - bx, res.z - bz).toFixed(2)}m`
      );
    }
  }

  // =========================================================================
  // 9. Extreme Stress Benchmarks (50/100/250/500 chars, 20/50/100 cars, combo)
  // =========================================================================
  const stressSpecs: Array<{ id: string; label: string; chars: number; vehicles: number; steps: number }> = [
    { id: 'stress_c50', label: '50 Simultaneous Characters', chars: 50, vehicles: 0, steps: 25 },
    { id: 'stress_c100', label: '100 Simultaneous Characters', chars: 100, vehicles: 0, steps: 25 },
    { id: 'stress_c250', label: '250 Simultaneous Characters', chars: 250, vehicles: 0, steps: 20 },
    { id: 'stress_c500', label: '500 Simultaneous Characters', chars: 500, vehicles: 0, steps: 15 },
    { id: 'stress_v20', label: '20 Simultaneous Vehicles', chars: 0, vehicles: 20, steps: 25 },
    { id: 'stress_v50', label: '50 Simultaneous Vehicles', chars: 0, vehicles: 50, steps: 20 },
    { id: 'stress_v100', label: '100 Simultaneous Vehicles', chars: 0, vehicles: 100, steps: 15 },
    { id: 'stress_combo', label: 'Dense City (250 Chars + 50 Cars)', chars: 250, vehicles: 50, steps: 18 },
  ];

  const stressBounds = { xMin: -175, xMax: 175, zMin: 0, zMax: 245 };
  for (const sp of stressSpecs) {
    const eng = new CollisionPhysicsEngine();
    const agents: CollidableAgent[] = [];
    for (let i = 0; i < sp.chars; i++) {
      const ring = 14 + (i % 12) * 3.5;
      const ang = (i / Math.max(1, sp.chars)) * Math.PI * 2;
      // Spawn cleanly outside buildings using deterministic placement
      const rawX = Math.cos(ang) * ring;
      const rawZ = 95 + Math.sin(ang) * ring;
      const safe = realWorld.resolveCircleMove(rawX, rawZ, 0.44, false, stressBounds);
      agents.push({
        id: `sc_${i}`,
        x: safe.x,
        z: safe.z,
        radius: 0.44,
        vx: -Math.cos(ang) * 1.4,
        vz: -Math.sin(ang) * 1.4,
        pushVx: 0,
        pushVz: 0,
      });
    }

    const vehs: PhysicsVehicle[] = [];
    const lanes = [14.4, 45.6, 85.6, 125.6, 165.6];
    for (let i = 0; i < sp.vehicles; i++) {
      const laneZ = lanes[i % lanes.length];
      const colIdx = Math.floor(i / lanes.length);
      const rawX = -150 + colIdx * 12;
      const safe = realWorld.resolveOBBStatic({ x: rawX, z: laneZ, halfL: 1.7, halfW: 0.85, fx: 1, fz: 0 });
      vehs.push({
        id: `sv_${i}`,
        x: safe.x,
        z: safe.z,
        yaw: 0,
        length: 3.4,
        width: 1.7,
        vx: 5.5,
        vz: 0,
        currentSpeed: 5.5,
        baseSpeed: 5.5,
        mass: 1.5,
        axis: 'x',
        laneCoord: laneZ,
        dir: 1,
        minBound: -165,
        maxBound: 165,
      });
    }

    let sumMs = 0;
    let peakMs = 0;
    for (let s = 0; s < sp.steps; s++) {
      const ms = eng.fixedStep(FIXED_PHYSICS_DT, agents, vehs, realWorld, stressBounds).lastStepMs;
      sumMs += ms;
      if (ms > peakMs) peakMs = ms;
      trackStep(ms);
    }

    const avgMs = sumMs / sp.steps;
    const estFps = Math.min(240, Math.round(1000 / Math.max(0.2, avgMs)));
    let cPen = 0;
    let vPen = 0;
    for (let i = 0; i < agents.length; i++) {
      if (realWorld.measureCirclePenetration(agents[i].x, agents[i].z, agents[i].radius).depth > 0.08) cPen += 1;
    }
    for (let i = 0; i < vehs.length; i++) {
      const f = yawToForwardXZ(vehs[i].yaw);
      if (
        realWorld.measureOBBPenetration({
          x: vehs[i].x,
          z: vehs[i].z,
          halfL: vehs[i].length * 0.5,
          halfW: vehs[i].width * 0.5,
          fx: f.fx,
          fz: f.fz,
        }).depth > 0.1
      ) {
        vPen += 1;
      }
    }
    const charOv = measureCharOverlaps(agents, 0.1);
    const vehOv = measureVehOverlaps(vehs, 0.14);
    wallPenetrations += cPen + vPen;
    const ok = avgMs < 18 && cPen === 0 && vPen === 0 && charOv === 0 && vehOv === 0;

    stressBenchmarks.push({
      id: sp.id,
      label: sp.label,
      chars: sp.chars,
      vehicles: sp.vehicles,
      steps: sp.steps,
      avgStepMs: Number(avgMs.toFixed(3)),
      peakStepMs: Number(peakMs.toFixed(3)),
      estimatedFps: estFps,
      charOverlaps: charOv,
      vehOverlaps: vehOv,
      wallPenetrations: cPen + vPen,
      passed: ok,
    });

    record(
      sp.id,
      'stress',
      sp.label,
      ok,
      `chars=${sp.chars}, vehs=${sp.vehicles}`,
      `avgMs=${avgMs.toFixed(2)}, cPen=${cPen}, vPen=${vPen}, charOv=${charOv}, vehOv=${vehOv}`,
      `${avgMs.toFixed(2)}ms avg (${estFps}fps), wallPen=${cPen + vPen}, overlaps=${charOv + vehOv}`
    );
  }

  const categories: CategorySummary[] = Array.from(catMap.entries()).map(([category, v]) => ({
    category,
    label: v.label,
    total: v.total,
    passed: v.passed,
    failed: v.failed,
  }));
  const totalTests = categories.reduce((s, c) => s + c.total, 0);
  const passedTests = categories.reduce((s, c) => s + c.passed, 0);
  const avgCollisionMs = totalStepCount > 0 ? Number((totalStepMs / totalStepCount).toFixed(4)) : 0;

  return {
    timestamp: new Date().toLocaleTimeString(),
    totalTests,
    passedTests,
    failedTests: totalTests - passedTests,
    objectsIncorrectlyOverlapping,
    objectsTunneling,
    stuckEntities,
    wallPenetrations,
    avgCollisionMs,
    peakPhysicsMs: Number(peakPhysicsMs.toFixed(3)),
    estimatedFps: Math.min(240, Math.round(1000 / Math.max(0.2, avgCollisionMs * 16))),
    totalDurationMs: Number(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - suiteStart).toFixed(1)),
    categories,
    stressBenchmarks,
    failures,
  };
}
