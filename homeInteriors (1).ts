import * as THREE from 'three';
import { HOME_INTERIOR_LIST, HomeInteriorTheme } from '../data/homeInteriors';
import { BuildingId } from '../types/vending';
import { makeSignTexture } from './textures';

export interface HomeAnchorSet {
  theme: HomeInteriorTheme;
  entryPos: [number, number]; // inside doorway where player spawns
  exitDoorPos: [number, number]; // doorway hitbox back to city street
  bedSlots: Array<{ x: number; z: number; rotY: number }>;
  daySlots: Array<{ x: number; z: number; rotY: number }>;
}

export interface HomeInteriorsHandle {
  anchorsByHome: Record<string, HomeAnchorSet>;
  exitDoors: THREE.Object3D[];
}

function addBox(
  g: THREE.Group,
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  opts?: { roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number }
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      color,
      roughness: opts?.roughness ?? 0.65,
      metalness: opts?.metalness ?? 0.06,
      emissive: opts?.emissive ?? 0x000000,
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
    })
  );
  m.position.set(x, y, z);
  m.castShadow = false;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

function addPlant(g: THREE.Group, x: number, z: number, scale = 1): void {
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22 * scale, 0.16 * scale, 0.34 * scale, 10),
    new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.8 })
  );
  pot.position.set(x, 0.17 * scale, z);
  const foliage = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.32 * scale, 0),
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.72 })
  );
  foliage.position.set(x, 0.54 * scale, z);
  g.add(pot, foliage);
}

function addPainting(g: THREE.Group, x: number, y: number, z: number, rotY: number, frameCol: number, artCol1: number, artCol2: number): void {
  const frame = new THREE.Group();
  addBox(frame, 1.45, 0.95, 0.06, frameCol, 0, 0, 0, { roughness: 0.4 });
  addBox(frame, 1.25, 0.75, 0.07, artCol1, 0, 0, 0.01, { roughness: 0.7 });
  addBox(frame, 0.7, 0.36, 0.08, artCol2, -0.15, -0.12, 0.02, { roughness: 0.6 });
  frame.position.set(x, y, z);
  frame.rotation.y = rotY;
  g.add(frame);
}

function addBed(g: THREE.Group, x: number, z: number, t: HomeInteriorTheme, canopy = false, small = false): void {
  const bw = small ? 1.5 : 2.3;
  const bd = small ? 2.4 : 2.7;
  // Wood frame
  addBox(g, bw, 0.28, bd, t.woodColor, x, 0.18, z);
  // Headboard
  addBox(g, bw + 0.1, 1.05, 0.16, t.woodColor, x, 0.58, z - bd / 2 + 0.06);
  // Mattress
  addBox(g, bw - 0.1, 0.26, bd - 0.14, 0xf8fafc, x, 0.45, z + 0.02, { roughness: 0.85 });
  // Blanket
  addBox(g, bw - 0.08, 0.28, bd * 0.62, t.bedColor, x, 0.48, z + bd * 0.16, { roughness: 0.9 });
  // Pillows
  if (small) {
    addBox(g, 0.78, 0.18, 0.46, 0xf1f5f9, x, 0.66, z - bd / 2 + 0.46, { roughness: 0.9 });
  } else {
    addBox(g, 0.78, 0.18, 0.46, 0xf1f5f9, x - 0.5, 0.66, z - bd / 2 + 0.46, { roughness: 0.9 });
    addBox(g, 0.78, 0.18, 0.46, 0xf1f5f9, x + 0.5, 0.66, z - bd / 2 + 0.46, { roughness: 0.9 });
  }
  if (canopy) {
    const pxOff = bw / 2;
    const pzOff = bd / 2;
    [
      [-pxOff, -pzOff],
      [pxOff, -pzOff],
      [-pxOff, pzOff],
      [pxOff, pzOff],
    ].forEach(([dx, dz]) => {
      addBox(g, 0.1, 2.35, 0.1, 0xd4a017, x + dx, 1.2, z + dz, { metalness: 0.7, roughness: 0.25 });
    });
    addBox(g, bw + 0.15, 0.12, bd + 0.15, 0xfef3c7, x, 2.42, z, { roughness: 0.85 });
  }
}

export function buildHomeInteriors(scene: THREE.Scene, anisotropy: number): HomeInteriorsHandle {
  const anchorsByHome: Record<string, HomeAnchorSet> = {};
  const exitDoors: THREE.Object3D[] = [];

  HOME_INTERIOR_LIST.forEach((t) => {
    const g = new THREE.Group();
    const hw = t.roomW / 2;
    const hd = t.roomD / 2;
    const wallH = 3.9;

    // 1. Floor with subtle plank/tile accent border
    addBox(g, t.roomW, 0.24, t.roomD, t.floorColor, 0, -0.12, 0, { roughness: 0.52 });
    addBox(g, t.roomW - 1.2, 0.02, 0.12, t.floorTileAccent, 0, 0.008, -hd + 0.6);
    addBox(g, t.roomW - 1.2, 0.02, 0.12, t.floorTileAccent, 0, 0.008, hd - 0.6);

    // Bathroom tiled corner floor (back-right corner)
    addBox(g, 3.6, 0.03, 3.5, t.bathColor, hw - 1.9, 0.015, -hd + 1.85, { roughness: 0.28, metalness: 0.08 });

    // Living area rug
    addBox(g, 4.4, 0.04, 3.1, t.rugColor, -0.8, 0.02, 1.5, { roughness: 0.95 });

    // 2. Walls (back, left, right, front with wide exit doorway)
    addBox(g, t.roomW, wallH, 0.26, t.accentWallColor, 0, wallH / 2, -hd);
    addBox(g, 0.26, wallH, t.roomD, t.wallColor, -hw, wallH / 2, 0);
    addBox(g, 0.26, wallH, t.roomD, t.wallColor, hw, wallH / 2, 0);
    // Front walls flanking center exit doorway (x = -1.2..+1.2)
    const sideFrontW = (t.roomW - 2.6) / 2;
    addBox(g, sideFrontW, wallH, 0.26, t.wallColor, -(1.3 + sideFrontW / 2), wallH / 2, hd);
    addBox(g, sideFrontW, wallH, 0.26, t.wallColor, 1.3 + sideFrontW / 2, wallH / 2, hd);
    addBox(g, 2.8, 1.15, 0.3, 0x0f172a, 0, wallH - 0.57, hd);

    // Exit door slab & sign back to city street
    const exitDoor = addBox(g, 2.4, 2.75, 0.14, t.woodColor, 0, 1.38, hd - 0.06, { roughness: 0.45 });
    exitDoor.userData.interactive = 'home';
    exitDoor.userData.homeExitId = t.id as BuildingId;
    exitDoors.push(exitDoor);

    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 0.52),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(`${t.name.toUpperCase()} · EXIT`, '#06101c', '#4ade80', anisotropy) })
    );
    exitSign.rotation.y = Math.PI;
    exitSign.position.set(0, 3.3, hd - 0.18);
    g.add(exitSign);

    // Back window with curtains & soft daylight glow
    addBox(g, 2.8, 1.5, 0.08, 0xbae6fd, 0.0, 2.1, -hd + 0.17, {
      emissive: 0xe0f2fe,
      emissiveIntensity: 0.45,
      roughness: 0.15,
    });
    // Window curtains
    addBox(g, 0.42, 2.05, 0.12, t.rugColor, -1.48, 2.0, -hd + 0.22, { roughness: 0.9 });
    addBox(g, 0.42, 2.05, 0.12, t.rugColor, 1.48, 2.0, -hd + 0.22, { roughness: 0.9 });

    // Subtle bathroom partial divider wall
    addBox(g, 0.18, 2.8, 3.4, t.wallColor, hw - 3.7, 1.4, -hd + 1.8);

    // 3. Bedroom Zone (Back-Left)
    addBed(g, -hw + 2.4, -hd + 2.0, t, t.hasCanopyBed, false);
    // Nightstand + warm glowing lamp
    addBox(g, 0.72, 0.58, 0.62, t.woodColor, -hw + 4.05, 0.29, -hd + 0.72);
    addBox(g, 0.14, 0.34, 0.14, 0x334155, -hw + 4.05, 0.72, -hd + 0.72);
    addBox(g, 0.44, 0.32, 0.44, t.lampColor, -hw + 4.05, 0.96, -hd + 0.72, {
      emissive: t.lampColor,
      emissiveIntensity: 0.85,
      roughness: 0.4,
    });
    // Wardrobe
    addBox(g, 0.85, 2.35, 1.9, t.woodColor, -hw + 0.58, 1.18, -hd + 4.8);
    addBox(g, 0.04, 0.36, 0.08, 0xd4a017, -hw + 1.02, 1.25, -hd + 4.65, { metalness: 0.75 });
    addBox(g, 0.04, 0.36, 0.08, 0xd4a017, -hw + 1.02, 1.25, -hd + 4.95, { metalness: 0.75 });

    // Optional second twin bed for Family Duplex
    if (t.hasExtraBed) {
      addBed(g, -hw + 1.9, 1.6, t, false, true);
    }

    // 4. Living Room Zone (Center-Front)
    // Sofa + cushions
    addBox(g, 3.2, 0.46, 1.0, t.sofaColor, -0.8, 0.28, 0.35, { roughness: 0.85 });
    addBox(g, 3.2, 0.88, 0.26, t.sofaColor, -0.8, 0.62, -0.05, { roughness: 0.85 });
    addBox(g, 0.24, 0.68, 1.0, t.sofaColor, -2.35, 0.48, 0.35, { roughness: 0.85 });
    addBox(g, 0.24, 0.68, 1.0, t.sofaColor, 0.75, 0.48, 0.35, { roughness: 0.85 });
    // Coffee table + mug/books
    addBox(g, 1.75, 0.38, 0.9, t.woodColor, -0.8, 0.21, 1.7);
    addBox(g, 0.36, 0.08, 0.26, 0x3b82f6, -1.15, 0.44, 1.65);
    addBox(g, 0.12, 0.15, 0.12, 0xf8fafc, -0.45, 0.47, 1.72);
    // TV stand + glowing flat-screen TV
    addBox(g, 2.5, 0.54, 0.55, t.woodColor, -0.8, 0.27, 3.15);
    addBox(g, 2.0, 1.15, 0.1, 0x0b0f19, -0.8, 1.2, 3.18, { roughness: 0.2, metalness: 0.3 });
    addBox(g, 1.84, 0.98, 0.11, 0x0ea5e9, -0.8, 1.2, 3.16, { emissive: 0x38bdf8, emissiveIntensity: 0.32 });

    // Optional fireplace for luxury villa
    if (t.hasFireplace) {
      addBox(g, 1.9, 1.45, 0.48, 0x334155, -0.8, 0.72, -hd + 0.36);
      addBox(g, 1.05, 0.72, 0.52, 0x090d16, -0.8, 0.44, -hd + 0.38);
      addBox(g, 0.65, 0.36, 0.2, 0xf97316, -0.8, 0.36, -hd + 0.5, { emissive: 0xf97316, emissiveIntensity: 1.2 });
    }

    // 5. Kitchen & Dining Zone (Right-Front)
    // Kitchen counter + sink + stove
    addBox(g, 0.95, 0.9, 3.1, t.kitchenColor, hw - 0.65, 0.45, 1.95);
    addBox(g, 0.65, 0.06, 0.65, 0x0f172a, hw - 0.62, 0.92, 1.25); // stove burners
    addBox(g, 0.55, 0.06, 0.55, 0x94a3b8, hw - 0.62, 0.92, 2.25, { metalness: 0.75 }); // sink
    // Refrigerator
    addBox(g, 0.98, 2.05, 0.98, 0xcbd5e1, hw - 0.68, 1.02, 3.98, { metalness: 0.55, roughness: 0.32 });
    // Dining table + chairs
    addBox(g, 1.8, 0.74, 1.25, t.woodColor, hw - 2.6, 0.37, 1.85);
    addBox(g, 0.46, 0.46, 0.46, t.sofaColor, hw - 2.95, 0.23, 0.95);
    addBox(g, 0.46, 0.46, 0.46, t.sofaColor, hw - 2.25, 0.23, 0.95);
    addBox(g, 0.46, 0.46, 0.46, t.sofaColor, hw - 2.95, 0.23, 2.75);
    addBox(g, 0.46, 0.46, 0.46, t.sofaColor, hw - 2.25, 0.23, 2.75);

    if (t.hasKitchenIsland) {
      addBox(g, 1.1, 0.92, 2.1, 0xf8fafc, hw - 2.6, 0.46, 3.95, { roughness: 0.25, metalness: 0.1 });
    }

    // 6. Bathroom Zone (Back-Right)
    // Bathtub
    addBox(g, 1.8, 0.62, 0.95, 0xf8fafc, hw - 1.1, 0.31, -hd + 0.78, { roughness: 0.22 });
    addBox(g, 1.5, 0.1, 0.7, 0x7dd3fc, hw - 1.1, 0.59, -hd + 0.78, { roughness: 0.1 });
    // Vanity sink + mirror
    addBox(g, 0.95, 0.85, 0.58, t.woodColor, hw - 2.85, 0.42, -hd + 0.52);
    addBox(g, 0.88, 0.82, 0.06, 0xe0f2fe, hw - 2.85, 1.58, -hd + 0.2, { metalness: 0.85, roughness: 0.1 });
    // Toilet
    addBox(g, 0.48, 0.44, 0.6, 0xf8fafc, hw - 0.65, 0.22, -hd + 2.35, { roughness: 0.2 });
    addBox(g, 0.46, 0.78, 0.22, 0xf8fafc, hw - 0.38, 0.55, -hd + 2.35, { roughness: 0.2 });

    // 7. Personality / Occupation Props & Decorations
    addPlant(g, -hw + 0.75, hd - 0.85, 1.15);
    addPlant(g, hw - 0.75, hd - 0.85, 0.95);
    addPainting(g, -hw + 0.18, 2.1, -0.5, Math.PI / 2, t.woodColor, 0xf59e0b, 0x1e293b);
    addPainting(g, hw - 0.18, 2.2, 1.8, -Math.PI / 2, t.woodColor, t.accentWallColor, 0xfef3c7);

    // Bookshelf with colorful books
    addBox(g, 1.4, 2.0, 0.42, t.woodColor, -hw + 1.8, 1.0, hd - 0.42);
    [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0x8b5cf6].forEach((bc, bi) => {
      addBox(g, 0.18, 0.28, 0.28, bc, -hw + 1.35 + bi * 0.22, 1.32, hd - 0.38);
      addBox(g, 0.18, 0.28, 0.28, bc, -hw + 1.35 + bi * 0.22, 0.82, hd - 0.38);
    });

    if (t.hasDeskPc) {
      addBox(g, 1.5, 0.74, 0.72, t.woodColor, 1.8, 0.37, -hd + 0.65);
      addBox(g, 0.66, 0.42, 0.06, 0x0f172a, 1.8, 1.02, -hd + 0.52);
      addBox(g, 0.58, 0.34, 0.07, 0x38bdf8, 1.8, 1.02, -hd + 0.54, { emissive: 0x38bdf8, emissiveIntensity: 0.45 });
    }
    if (t.hasChessTable) {
      addBox(g, 0.85, 0.62, 0.85, t.woodColor, -3.2, 0.31, 3.2);
      addBox(g, 0.62, 0.04, 0.62, 0x111827, -3.2, 0.64, 3.2);
      addBox(g, 0.26, 0.05, 0.26, 0xf8fafc, -3.32, 0.65, 3.08);
      addBox(g, 0.26, 0.05, 0.26, 0xf8fafc, -3.08, 0.65, 3.32);
    }
    if (t.hasGuitarStand) {
      addBox(g, 0.42, 0.65, 0.14, 0xd7262b, -hw + 0.75, 0.52, 2.2);
      addBox(g, 0.1, 0.65, 0.08, 0x6b4a2b, -hw + 0.75, 1.15, 2.2);
    }
    if (t.hasEasel) {
      addBox(g, 0.9, 1.1, 0.08, 0x92400e, -3.2, 1.25, 3.05);
      addBox(g, 0.78, 0.95, 0.1, 0xfef08a, -3.2, 1.25, 3.07);
      addBox(g, 0.4, 0.45, 0.11, 0xec4899, -3.28, 1.32, 3.09);
    }
    if (t.hasPiano) {
      addBox(g, 1.9, 0.98, 1.25, 0x090d16, -3.5, 0.49, 2.9, { roughness: 0.18, metalness: 0.25 });
      addBox(g, 1.5, 0.08, 0.26, 0xf8fafc, -3.5, 0.76, 2.25);
    }
    if (t.hasArcadeMini) {
      addBox(g, 0.82, 1.85, 0.78, 0x1e1b4b, -3.4, 0.92, 3.1);
      addBox(g, 0.66, 0.54, 0.08, 0xa855f7, -3.4, 1.25, 2.7, { emissive: 0xa855f7, emissiveIntensity: 0.75 });
    }
    if (t.hasTrophyCase) {
      addBox(g, 1.2, 1.85, 0.42, t.woodColor, 2.1, 0.92, hd - 0.45);
      addBox(g, 0.24, 0.34, 0.24, 0xf5b700, 1.8, 1.32, hd - 0.42, { metalness: 0.85, roughness: 0.2 });
      addBox(g, 0.24, 0.34, 0.24, 0xf5b700, 2.4, 1.32, hd - 0.42, { metalness: 0.85, roughness: 0.2 });
    }

    // Soft warm interior overhead light so every home looks inviting and readable at night
    const roomLight = new THREE.PointLight(t.lampColor, 2.2, 22, 1.3);
    roomLight.position.set(0, 3.2, 0.2);
    g.add(roomLight);

    // Overhead ceiling fixture
    addBox(g, 0.95, 0.08, 0.95, t.lampColor, 0, 3.85, 0.2, {
      emissive: t.lampColor,
      emissiveIntensity: 0.9,
    });

    g.position.set(t.originX, 0, t.originZ);
    scene.add(g);

    anchorsByHome[t.id] = {
      theme: t,
      entryPos: [t.originX, t.originZ + hd - 1.5],
      exitDoorPos: [t.originX, t.originZ + hd - 0.2],
      bedSlots: [
        { x: t.originX - hw + 2.4, z: t.originZ - hd + 2.0, rotY: 0 },
        { x: t.originX - hw + (t.hasExtraBed ? 1.9 : 2.9), z: t.originZ + (t.hasExtraBed ? 1.6 : -hd + 2.0), rotY: 0 },
      ],
      daySlots: [
        { x: t.originX - 0.8, z: t.originZ + 0.9, rotY: Math.PI },
        { x: t.originX + hw - 2.6, z: t.originZ + 1.2, rotY: -Math.PI / 2 },
        { x: t.originX + 1.8, z: t.originZ - hd + 1.6, rotY: Math.PI },
        { x: t.originX - 2.6, z: t.originZ + 2.2, rotY: Math.PI / 2 },
      ],
    };
  });

  return { anchorsByHome, exitDoors };
}
