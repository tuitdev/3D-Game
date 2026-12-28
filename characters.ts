import * as THREE from 'three';
import { CharacterArchetype, PlayerAvatarConfig } from '../types/vending';
import { buildCustomAvatarRig, DEFAULT_MY_CHARACTER } from './customAvatar';
import { FaceMood } from './textures';
import { buildSmoothCharacterRig, isSmoothArchetype } from './smoothCharacters';
import { buildVoxelCharacterRig, isVoxelArchetype, VoxelArchetype } from './voxelCharacters';
import type { SmoothArchetype } from '../types/vending';

export interface ChibiRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  carryBox: THREE.Mesh | null;
  broom: THREE.Group | null;
  flyer: THREE.Mesh | null;
  archetype: CharacterArchetype;
  isVip: boolean;
  isAlien: boolean;
  currentMood: FaceMood;
  blinkTimer: number;
  bobPhase: number;
}

const SKIN_DEFAULT = 0xf4c7a1;

function makeMat(color: number, opts?: { emissive?: number; roughness?: number; metalness?: number }): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts?.roughness ?? 0.55,
    metalness: opts?.metalness ?? 0.05,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissive ? 0.65 : 0,
  });
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  emissive?: number
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    makeMat(color, { emissive, metalness: color === 0xd4a017 ? 0.72 : 0.06, roughness: color === 0xd4a017 ? 0.28 : 0.55 })
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function addSph(
  parent: THREE.Object3D,
  r: number,
  color: number,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  roughness = 0.52
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(r, 20, 14),
    makeMat(color, { roughness })
  );
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  color: number,
  x: number,
  y: number,
  z: number,
  emissive?: number
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(rt, rb, h, 18),
    makeMat(color, { emissive, roughness: emissive ? 0.25 : 0.52 })
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function addTor(
  parent: THREE.Object3D,
  r: number,
  t: number,
  color: number,
  x: number,
  y: number,
  z: number,
  metalness = 0.25
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(r, t, 8, 22),
    makeMat(color, { metalness, roughness: metalness > 0.6 ? 0.22 : 0.5 })
  );
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function addCap(headGroup: THREE.Group, color: number, brimColor?: number): void {
  // Head center is at local y = 0 (world 1.5), so cap sits cleanly at local y = +0.34
  addCyl(headGroup, 0.37, 0.37, 0.16, color, 0, 0.34, 0);
  addBox(headGroup, 0.5, 0.04, 0.34, brimColor ?? color, 0, 0.28, 0.24);
}

function addSunglasses(headGroup: THREE.Group): void {
  addBox(headGroup, 0.5, 0.1, 0.06, 0x0b0b0b, 0, 0.02, 0.34);
}

function addRoundGlasses(headGroup: THREE.Group): void {
  addTor(headGroup, 0.072, 0.012, 0x222222, -0.13, 0.02, 0.35, 0.4);
  addTor(headGroup, 0.072, 0.012, 0x222222, 0.13, 0.02, 0.35, 0.4);
  addBox(headGroup, 0.055, 0.014, 0.02, 0x222222, 0, 0.02, 0.35);
}

interface BaseStyle {
  hair?: number;
  bun?: boolean;
  top: number;
  arm?: number;
  pants: number;
  shoes: number;
  skin?: number;
  noHead?: boolean;
}

const ARCHETYPE_STYLES: Record<Exclude<CharacterArchetype, VoxelArchetype | SmoothArchetype | 'my_character'>, BaseStyle> = {
  shopkeeper: { hair: 0x161616, top: 0x161616, pants: 0x161616, shoes: 0xf5c400 },
  cashier: { hair: 0x161616, bun: true, top: 0xffffff, pants: 0x161616, shoes: 0xffffff },
  security: { hair: 0x161616, top: 0x1f3262, pants: 0x1f3262, shoes: 0x111111 },
  manager: { hair: 0x161616, top: 0x161616, pants: 0x161616, shoes: 0x111111 },
  delivery: { hair: 0x161616, top: 0xd62b2b, pants: 0x202020, shoes: 0xffffff },
  chef: { hair: 0x3a2a1e, top: 0xffffff, pants: 0x161616, shoes: 0xffffff },
  cleaner: { hair: 0x161616, top: 0x2d7be0, pants: 0x161616, shoes: 0xffffff },
  customer: { hair: 0x3b2416, top: 0xf1f1f6, pants: 0x1c1f2e, shoes: 0xffffff },
  vip: { hair: 0xeeeeee, top: 0x141414, pants: 0x141414, shoes: 0xd4a017 },
  student: { hair: 0x3b2416, top: 0x2b59c3, pants: 0x1c1f2e, shoes: 0xffffff },
  worker: { hair: 0x161616, top: 0x2b6fd6, pants: 0x2a2f3a, shoes: 0xc98a3a },
  scientist: { hair: 0x161616, top: 0xffffff, arm: 0xffffff, pants: 0x1e2a4a, shoes: 0x161616 },
  tourist: { hair: 0x161616, top: 0x3aa0e0, pants: 0x2a2a2a, shoes: 0x8b5a2b },
  alien: { noHead: true, top: 0x1a1f2e, arm: 0x1a1f2e, pants: 0x1a1f2e, shoes: 0x3aa0ff, skin: 0x7ed957 },
};

export function buildChibiCharacter(
  archetype: CharacterArchetype,
  shadowTex: THREE.CanvasTexture,
  options?: { scale?: number; showFlyer?: boolean; customAvatar?: PlayerAvatarConfig }
): ChibiRig {
  if (archetype === 'my_character') {
    return buildCustomAvatarRig(options?.customAvatar ?? DEFAULT_MY_CHARACTER, shadowTex, options);
  }
  if (isVoxelArchetype(archetype)) {
    return buildVoxelCharacterRig(archetype, shadowTex, options);
  }
  if (isSmoothArchetype(archetype)) {
    return buildSmoothCharacterRig(archetype, shadowTex, options);
  }
  const style = ARCHETYPE_STYLES[archetype];
  const skin = style.skin ?? SKIN_DEFAULT;
  const armColor = style.arm ?? style.top;
  const root = new THREE.Group();

  // Contact shadow disc so characters are grounded on tile & sidewalk
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.52 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.016;
  root.add(contactShadow);

  // Articulated legs pivoted at hip (y = 0.6)
  const makeLeg = (x: number): THREE.Group => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.6, 0);
    addBox(hip, 0.2, 0.56, 0.22, style.pants, 0, -0.28, 0);
    addBox(hip, 0.23, 0.14, 0.3, style.shoes, 0, -0.53, 0.04);
    return hip;
  };
  const legL = makeLeg(-0.14);
  const legR = makeLeg(0.14);
  root.add(legL, legR);

  // Torso group for gentle breathing bob
  const torsoGroup = new THREE.Group();
  root.add(torsoGroup);

  addBox(torsoGroup, 0.5, 0.56, 0.3, style.top, 0, 0.92, 0);

  // Articulated arms pivoted at shoulders (y = 1.16)
  const makeArm = (side: -1 | 1): THREE.Group => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.36, 1.16, 0);
    addBox(shoulder, 0.16, 0.5, 0.16, armColor, 0, -0.24, 0);
    addSph(shoulder, 0.09, skin, 0, -0.54, 0);
    return shoulder;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torsoGroup.add(armL, armR);

  // Head group pivoted at neck (y = 1.5)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.5, 0);
  torsoGroup.add(headGroup);

  if (!style.noHead) {
    addSph(headGroup, 0.36, skin, 0, 0, 0);
    // Crisp dark chibi eyes positioned cleanly on the front face
    addSph(headGroup, 0.05, 0x111111, -0.13, 0.02, 0.33, 1, 1, 1, 0.25);
    addSph(headGroup, 0.05, 0x111111, 0.13, 0.02, 0.33, 1, 1, 1, 0.25);
    addSph(headGroup, 0.385, style.hair ?? 0x161616, 0, 0.16, -0.04, 1.02, 0.75, 1.02, 0.75);
    if (style.bun) addSph(headGroup, 0.14, style.hair ?? 0x161616, 0, 0.48, -0.05, 1, 1, 1, 0.75);
  }

  let carryBox: THREE.Mesh | null = null;
  let broom: THREE.Group | null = null;
  let flyer: THREE.Mesh | null = null;

  // Signature accessories for each of the 14 characters
  switch (archetype) {
    case 'shopkeeper':
      addBox(torsoGroup, 0.3, 0.4, 0.05, 0xf5c400, 0, 0.95, 0.18);
      addCap(headGroup, 0x161616, 0xf5c400);
      break;

    case 'cashier':
      addBox(torsoGroup, 0.44, 0.44, 0.04, 0x161616, 0, 0.85, 0.17);
      break;

    case 'security':
      addSunglasses(headGroup);
      addBox(torsoGroup, 0.56, 0.06, 0.34, 0x111111, 0, 0.66, 0);
      addCap(headGroup, 0x1f3262, 0x111111);
      break;

    case 'manager':
      addSunglasses(headGroup);
      addBox(torsoGroup, 0.16, 0.3, 0.02, 0xffffff, 0, 0.98, 0.165);
      addBox(torsoGroup, 0.05, 0.22, 0.03, 0xb31b1b, 0, 0.92, 0.18);
      addBox(armR, 0.22, 0.3, 0.04, 0x2a2a2a, 0.13, -0.32, 0.14);
      break;

    case 'delivery':
      addCap(headGroup, 0xd62b2b, 0xd62b2b);
      carryBox = addBox(torsoGroup, 0.5, 0.32, 0.34, 0xc8925a, 0, 0.84, 0.34);
      break;

    case 'chef':
      addCyl(headGroup, 0.33, 0.33, 0.12, 0xffffff, 0, 0.42, 0);
      addCyl(headGroup, 0.3, 0.25, 0.3, 0xffffff, 0, 0.6, 0);
      addBox(headGroup, 0.14, 0.05, 0.06, 0x2a1a10, 0, -0.1, 0.36);
      addBox(torsoGroup, 0.22, 0.1, 0.06, 0xd62b2b, 0, 1.18, 0.17);
      break;

    case 'cleaner': {
      addCap(headGroup, 0x2d7be0, 0x2d7be0);
      broom = new THREE.Group();
      addCyl(broom, 0.025, 0.025, 1.85, 0x9aa0a8, 0, -0.15, 0);
      addBox(broom, 0.28, 0.12, 0.11, 0xfde047, 0, -1.04, 0);
      broom.position.set(0.11, -0.06, 0.12);
      armR.add(broom);
      // Signature blue mop bucket carried on left side
      addCyl(armL, 0.18, 0.15, 0.28, 0x2d7be0, -0.12, -0.78, 0.06);
      break;
    }

    case 'customer':
      addBox(torsoGroup, 0.3, 0.14, 0.06, 0xe6e6ee, 0, 0.7, 0.17);
      addBox(headGroup, 0.08, 0.2, 0.1, 0x222222, -0.4, 0, 0);
      addBox(headGroup, 0.08, 0.2, 0.1, 0x222222, 0.4, 0, 0);
      break;

    case 'vip':
      addSunglasses(headGroup);
      addBox(torsoGroup, 0.58, 0.78, 0.4, 0x141414, 0, 0.78, 0);
      addBox(torsoGroup, 0.06, 0.78, 0.025, 0xd4a017, -0.2, 0.78, 0.21);
      addBox(torsoGroup, 0.06, 0.78, 0.025, 0xd4a017, 0.2, 0.78, 0.21);
      addSph(torsoGroup, 0.3, 0xc9a46a, 0, 1.32, 0.02, 1.3, 0.35, 1.1, 0.78);
      addTor(torsoGroup, 0.12, 0.022, 0xd4a017, 0, 1.16, 0.22, 0.92);
      break;

    case 'student':
      addBox(torsoGroup, 0.3, 0.3, 0.02, 0xffffff, 0, 0.95, 0.165);
      addBox(torsoGroup, 0.42, 0.5, 0.18, 0x2b59c3, 0, 0.9, -0.26);
      addRoundGlasses(headGroup);
      break;

    case 'worker':
      addBox(torsoGroup, 0.56, 0.5, 0.36, 0xff7a1a, 0, 0.9, 0);
      addBox(torsoGroup, 0.58, 0.06, 0.37, 0xe8e8e8, 0, 0.98, 0);
      addSph(headGroup, 0.4, 0xf5c400, 0, 0.34, 0, 1, 0.55, 1, 0.35);
      break;

    case 'scientist':
      addBox(torsoGroup, 0.52, 0.36, 0.34, 0xffffff, 0, 0.52, 0);
      addRoundGlasses(headGroup);
      // Glowing cyan test tube held in right hand!
      addCyl(armR, 0.045, 0.045, 0.34, 0x5ad0ff, 0.06, -0.32, 0.18, 0x5ad0ff);
      break;

    case 'tourist':
      addSunglasses(headGroup);
      addCyl(headGroup, 0.4, 0.42, 0.04, 0xe8c77a, 0, 0.32, 0);
      addCyl(headGroup, 0.21, 0.23, 0.16, 0xe8c77a, 0, 0.44, 0);
      addCyl(headGroup, 0.23, 0.23, 0.04, 0xc2185b, 0, 0.4, 0);
      break;

    case 'alien': {
      // Big green head, glossy black alien oval eyes, glowing cyan suit trims & antennae!
      addSph(headGroup, 0.5, 0x7ed957, 0, 0.05, 0, 1, 1, 1, 0.42);
      addSph(headGroup, 0.2, 0x0b0b0b, -0.2, 0, 0.38, 1, 1.4, 0.6, 0.15);
      addSph(headGroup, 0.2, 0x0b0b0b, 0.2, 0, 0.38, 1, 1.4, 0.6, 0.15);
      addCyl(headGroup, 0.02, 0.02, 0.3, 0x7ed957, -0.15, 0.6, 0);
      addCyl(headGroup, 0.02, 0.02, 0.3, 0x7ed957, 0.15, 0.6, 0);
      addSph(headGroup, 0.055, 0x7ed957, -0.15, 0.78, 0, 1, 1, 1, 0.25);
      addSph(headGroup, 0.055, 0x7ed957, 0.15, 0.78, 0, 1, 1, 1, 0.25);
      addBox(armL, 0.04, 0.45, 0.05, 0x33ccff, 0, -0.24, 0.09, 0x33ccff);
      addBox(armR, 0.04, 0.45, 0.05, 0x33ccff, 0, -0.24, 0.09, 0x33ccff);
      addBox(torsoGroup, 0.04, 0.32, 0.025, 0x33ccff, -0.2, 0.9, 0.17, 0x33ccff);
      addBox(torsoGroup, 0.04, 0.32, 0.025, 0x33ccff, 0.2, 0.9, 0.17, 0x33ccff);
      break;
    }
  }

  if (options?.showFlyer) {
    flyer = addBox(armR, 0.22, 0.02, 0.28, 0xf472b6, 0, -0.52, 0.16, 0xf472b6);
  }

  root.scale.setScalar(options?.scale ?? 1.24);

  return {
    root,
    torsoGroup,
    headGroup,
    legL,
    legR,
    armL,
    armR,
    carryBox,
    broom,
    flyer,
    archetype,
    isVip: archetype === 'vip',
    isAlien: archetype === 'alien',
    currentMood: archetype === 'vip' ? 'vip' : 'neutral',
    blinkTimer: 1.5 + Math.random() * 3,
    bobPhase: Math.random() * Math.PI * 2,
  };
}

export function disposeChibiRig(rig: ChibiRig): void {
  rig.root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      if (
        !m.userData.sharedVoxelGeo &&
        !m.geometry?.userData?.sharedVoxelGeo &&
        !m.userData.sharedSmoothGeo &&
        !m.geometry?.userData?.sharedSmoothGeo
      ) {
        m.geometry?.dispose();
      }
      if (!m.userData.sharedVoxelMat && !m.userData.sharedSmoothMat) {
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => {
            if (!mat.userData?.sharedSmoothMat && !mat.userData?.sharedVoxelMat) mat.dispose();
          });
        } else if (!m.material?.userData?.sharedSmoothMat && !m.material?.userData?.sharedVoxelMat) {
          m.material?.dispose();
        }
      }
    }
  });
}
