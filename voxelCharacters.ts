import * as THREE from 'three';
import { CharacterArchetype } from '../types/vending';
import type { ChibiRig } from './characters';

export type VoxelArchetype =
  | 'pop_idol'
  | 'action_hero'
  | 'rapper'
  | 'sports_star'
  | 'fashion_designer'
  | 'standup_comic'
  | 'film_director'
  | 'influencer'
  | 'rock_guitarist'
  | 'chess_champion'
  | 'astronaut'
  | 'tv_chef'
  | 'race_driver'
  | 'magician';

export const VOXEL_ARCHETYPES: VoxelArchetype[] = [
  'pop_idol',
  'action_hero',
  'rapper',
  'sports_star',
  'fashion_designer',
  'standup_comic',
  'film_director',
  'influencer',
  'rock_guitarist',
  'chess_champion',
  'astronaut',
  'tv_chef',
  'race_driver',
  'magician',
];

const VOXEL_SET = new Set<string>(VOXEL_ARCHETYPES);

export function isVoxelArchetype(id: CharacterArchetype): id is VoxelArchetype {
  return VOXEL_SET.has(id);
}

// =====================================================
// Palette (ported verbatim from voxel_turnaround_hd_029a8b06.html)
// =====================================================
const COL = {
  skin: 0xf2b48b,
  mouth: 0x9c3b3b,
  blush: 0xf08c8c,
  pupil: 0x1d1b2e,
  white: 0xffffff,
  black: 0x17181e,
  navy: 0x1d2b4f,
  navy2: 0x1f2a48,
  red: 0xd7262b,
  gold: 0xf5b700,
  plat: 0xe6e6ee,
  silver: 0xb9c2cc,
  boot: 0x3d2a1e,
  pink: 0xf06fa0,
  blue: 0x2d6fd6,
  slate: 0x4a4a55,
  khaki: 0x9c8660,
  olive: 0x5b6b3a,
  pad: 0xffe9a8,
  lens: 0x0b0d12,
  frame: 0x2a2a30,
  neon: 0x33e6ff,
  violet: 0x6a2c91,
  visor: 0x3f8cc7,
  visorDark: 0x1a1c24,
  suit: 0xeef0f3,
  suitBoot: 0x6a7480,
  suitGrey: 0x9aa3ad,
  leather: 0x14141a,
  jeans: 0x23252d,
  hoodie: 0x171717,
  coat: 0x15151b,
  cap: 0x15161a,
  hatBlack: 0x15151b,
  hair: 0x2a1a12,
  brown: 0x6b4a2b,
  wood: 0xb07a48,
  chest: 0x7a3e22,
  orange: 0xff7a1a,
  teal: 0x1a8a88,
  yellow: 0xf5c400,
  beige: 0xd9c3a0,
  burgundy: 0x6b1f2e,
  charcoal: 0x2e3238,
  lavender: 0xb9a3e3,
  green: 0x1e4d3a,
  cream: 0xf1e6c8,
};

class Vox {
  public m = new Map<string, number>();
  put(x: number, y: number, z: number, c: number): void {
    this.m.set(`${x},${y},${z}`, c);
  }
  fill(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number): void {
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          this.put(x, y, z, c);
        }
      }
    }
  }
  has(x: number, y: number, z: number): boolean {
    return this.m.has(`${x},${y},${z}`);
  }
}

type HairStyle = 'buzz' | 'slick' | 'spiky' | 'long' | 'bun' | 'short';

function hairStyle(v: Vox, style: HairStyle, c: number): void {
  switch (style) {
    case 'buzz':
      v.fill(-4, 3, 21, 21, -3, 2, c);
      v.fill(-4, 3, 20, 20, -3, -3, c);
      break;
    case 'slick':
      v.fill(-4, 3, 21, 21, -3, 2, c);
      v.fill(-4, 3, 19, 20, -3, -2, c);
      break;
    case 'spiky':
      v.fill(-4, 3, 21, 21, -3, 2, c);
      (
        [
          [-4, 22, -2],
          [-2, 22, -1],
          [0, 23, -1],
          [2, 22, 0],
          [-3, 23, 0],
          [1, 22, -2],
          [3, 22, -1],
          [-1, 24, 0],
        ] as [number, number, number][]
      ).forEach(([x, y, z]) => v.put(x, y, z, c));
      break;
    case 'long':
      v.fill(-4, 3, 21, 21, -3, 2, c);
      v.fill(-4, 3, 20, 20, -3, 1, c);
      v.fill(-4, 3, 8, 19, -3, -3, c);
      v.fill(-4, -4, 12, 19, -2, 1, c);
      v.fill(3, 3, 12, 19, -2, 1, c);
      break;
    case 'bun':
      v.fill(-4, 3, 21, 21, -3, 2, c);
      v.fill(-4, 3, 20, 20, -3, 1, c);
      v.fill(0, 1, 22, 23, -2, -1, c);
      break;
    default:
      v.fill(-4, 3, 21, 21, -3, 2, c);
      v.fill(-4, 3, 20, 20, -3, 1, c);
      v.fill(-4, 3, 14, 19, -3, -3, c);
      v.fill(-4, -4, 17, 19, -2, 1, c);
      v.fill(3, 3, 17, 19, -2, 1, c);
      v.fill(-4, 3, 20, 20, 2, 2, c);
  }
}

interface FaceOpts {
  eyes?: 'normal' | 'sun' | 'none';
  blush?: boolean;
  glasses?: boolean;
  glassesColor?: number;
}

function face(v: Vox, f: FaceOpts, brow: number): void {
  if (f.eyes === 'sun') {
    v.fill(-3, -2, 16, 17, 3, 3, COL.lens);
    v.fill(1, 2, 16, 17, 3, 3, COL.lens);
    v.put(-1, 17, 3, COL.frame);
    v.put(0, 17, 3, COL.frame);
  } else if (f.eyes !== 'none') {
    v.fill(-3, -2, 16, 17, 3, 3, COL.white);
    v.fill(1, 2, 16, 17, 3, 3, COL.white);
    v.put(-2, 16, 4, COL.pupil);
    v.put(1, 16, 4, COL.pupil);
    v.put(-3, 17, 4, COL.white);
    v.put(2, 17, 4, COL.white);
  }
  if (f.eyes !== 'none') {
    v.fill(-3, -2, 18, 18, 3, 3, brow);
    v.fill(1, 2, 18, 18, 3, 3, brow);
  }
  v.put(0, 16, 3, COL.skin);
  v.fill(-1, 0, 14, 14, 3, 3, COL.mouth);
  if (f.blush) {
    v.fill(-3, -3, 15, 15, 2, 2, COL.blush);
    v.fill(2, 2, 15, 15, 2, 2, COL.blush);
  }
  if (f.glasses) {
    const gc = f.glassesColor ?? COL.frame;
    for (let x = -4; x <= -1; x++) {
      for (let y = 15; y <= 18; y++) {
        if (!(x >= -3 && x <= -2 && y >= 16 && y <= 17)) v.put(x, y, 4, gc);
      }
    }
    for (let x = 0; x <= 3; x++) {
      for (let y = 15; y <= 18; y++) {
        if (!(x >= 1 && x <= 2 && y >= 16 && y <= 17)) v.put(x, y, 4, gc);
      }
    }
  }
}

interface BaseBodyOpts {
  shirt: number;
  sleeve?: number;
  pants: number;
  shoes: number;
  gloves?: number;
  hair?: number;
  hairStyle?: HairStyle;
  brow?: number;
  face?: FaceOpts;
}

function baseBody(v: Vox, o: BaseBodyOpts): void {
  const skin = COL.skin;
  const sleeve = o.sleeve ?? o.shirt;
  const gloves = o.gloves ?? skin;
  v.fill(-3, -1, 2, 5, -1, 1, o.pants);
  v.fill(0, 2, 2, 5, -1, 1, o.pants);
  v.fill(-3, -1, 0, 1, -1, 2, o.shoes);
  v.fill(0, 2, 0, 1, -1, 2, o.shoes);
  v.fill(-3, 2, 6, 6, -1, 1, o.pants);
  v.fill(-3, 2, 7, 12, -1, 1, o.shirt);
  v.fill(-5, -4, 9, 12, -1, 1, sleeve);
  v.fill(3, 4, 9, 12, -1, 1, sleeve);
  v.fill(-5, -4, 5, 8, -1, 1, skin);
  v.fill(3, 4, 5, 8, -1, 1, skin);
  v.fill(-5, -4, 3, 4, -1, 1, gloves);
  v.fill(3, 4, 3, 4, -1, 1, gloves);
  v.fill(-1, 0, 13, 13, -1, 1, skin);
  v.fill(-4, 3, 14, 21, -3, 2, skin);
  v.fill(-5, -5, 16, 17, -1, 0, skin);
  v.fill(4, 4, 16, 17, -1, 0, skin);
  if (o.hair) hairStyle(v, o.hairStyle ?? 'short', o.hair);
  face(v, o.face ?? {}, o.brow ?? o.hair ?? COL.hair);
}

function helmetShell(v: Vox, c: number): void {
  for (let x = -5; x <= 4; x++) {
    for (let y = 14; y <= 22; y++) {
      for (let z = -4; z <= 3; z++) {
        const insideHead = x >= -4 && x <= 3 && y >= 14 && y <= 21 && z >= -3 && z <= 2;
        if (!insideHead) v.put(x, y, z, c);
      }
    }
  }
}

const VOXEL_BUILDERS: Record<VoxelArchetype, (v: Vox) => void> = {
  pop_idol(v) {
    baseBody(v, {
      shirt: COL.gold,
      sleeve: COL.gold,
      pants: COL.black,
      shoes: COL.pink,
      hair: COL.plat,
      hairStyle: 'spiky',
      face: { eyes: 'normal' },
    });
    v.fill(0, 0, 7, 12, 2, 2, COL.violet);
    v.fill(-5, -4, 10, 10, -1, 1, COL.pink);
    v.fill(3, 4, 10, 10, -1, 1, COL.pink);
    v.fill(4, 4, 5, 6, 2, 2, COL.violet);
    v.fill(4, 5, 7, 8, 2, 2, COL.silver);
  },
  action_hero(v) {
    baseBody(v, {
      shirt: COL.black,
      pants: 0x2a2d36,
      shoes: COL.black,
      gloves: COL.black,
      hair: 0x3a2418,
      hairStyle: 'buzz',
      face: { eyes: 'sun' },
    });
    v.fill(-2, 2, 7, 12, 2, 2, COL.olive);
    v.put(-2, 9, 3, COL.orange);
    v.put(1, 9, 3, COL.orange);
    v.fill(-3, 2, 7, 7, -1, 2, COL.charcoal);
    v.put(-1, 6, 2, COL.orange);
  },
  rapper(v) {
    baseBody(v, {
      shirt: COL.hoodie,
      pants: COL.jeans,
      shoes: COL.red,
      hair: 0x1a1a1a,
      hairStyle: 'short',
      face: { eyes: 'normal' },
    });
    v.fill(-2, 1, 7, 8, 2, 2, 0x242424);
    v.fill(-4, 3, 13, 14, -3, -3, COL.hoodie);
    v.fill(-2, 1, 12, 12, 2, 2, COL.gold);
    v.put(-1, 11, 3, COL.gold);
    v.fill(-4, 3, 22, 23, -3, 2, COL.red);
    v.fill(-4, 3, 22, 22, 3, 4, COL.red);
    v.put(0, 23, 3, COL.white);
  },
  sports_star(v) {
    baseBody(v, {
      shirt: COL.blue,
      sleeve: COL.blue,
      pants: COL.white,
      shoes: COL.white,
      hair: 0x5a3322,
      hairStyle: 'short',
      face: { eyes: 'normal', blush: true },
    });
    v.fill(-4, 3, 20, 20, -3, 2, COL.white);
    v.fill(-1, 0, 12, 12, 2, 2, COL.white);
    v.fill(-3, 2, 7, 7, -1, 2, COL.red);
    v.fill(-5, -4, 11, 11, -1, 1, COL.red);
    v.fill(3, 4, 11, 11, -1, 1, COL.red);
    v.fill(-5, -4, 5, 5, -1, 1, COL.white);
    v.fill(3, 4, 5, 5, -1, 1, COL.white);
    v.fill(3, 4, 5, 5, 2, 2, COL.gold);
    v.fill(3, 4, 6, 7, 2, 2, COL.gold);
    v.put(2, 6, 2, COL.gold);
    v.put(5, 6, 2, COL.gold);
  },
  fashion_designer(v) {
    baseBody(v, {
      shirt: COL.beige,
      pants: COL.slate,
      shoes: COL.black,
      hair: 0x2b2b30,
      hairStyle: 'slick',
      face: { eyes: 'normal', glasses: true, glassesColor: COL.frame, blush: true },
    });
    v.fill(-1, 0, 11, 11, 2, 2, COL.black);
    v.fill(-1, 0, 12, 12, 2, 2, COL.burgundy);
    v.fill(-2, -2, 9, 11, 2, 2, COL.black);
    v.fill(1, 1, 9, 11, 2, 2, COL.black);
    v.fill(-2, 1, 8, 8, 2, 2, COL.white);
    v.fill(-6, -5, 4, 8, 2, 2, COL.burgundy);
    v.fill(-6, -5, 6, 6, 3, 3, COL.pad);
  },
  standup_comic(v) {
    baseBody(v, {
      shirt: COL.navy,
      pants: COL.teal,
      shoes: COL.black,
      hair: COL.violet,
      hairStyle: 'spiky',
      face: { eyes: 'normal' },
    });
    v.fill(-1, 0, 11, 12, 2, 2, COL.yellow);
    v.fill(0, 0, 9, 11, 3, 3, COL.violet);
    v.fill(-2, -2, 9, 11, 2, 2, COL.yellow);
    v.fill(4, 4, 5, 6, 2, 2, COL.teal);
    v.fill(4, 4, 7, 7, 2, 2, COL.silver);
  },
  film_director(v) {
    baseBody(v, {
      shirt: COL.charcoal,
      pants: COL.black,
      shoes: COL.black,
      hair: 0x4a3426,
      hairStyle: 'short',
      face: { eyes: 'normal' },
    });
    v.fill(-1, 0, 12, 12, 2, 2, COL.red);
    v.fill(-4, 3, 22, 23, -3, 2, COL.charcoal);
    v.fill(-4, 3, 22, 22, 3, 4, COL.black);
    v.fill(-5, -5, 14, 17, -1, 0, COL.black);
    v.fill(4, 4, 14, 17, -1, 0, COL.black);
    v.fill(-7, -6, 4, 8, 2, 2, COL.black);
    v.fill(-7, -6, 6, 6, 2, 2, COL.white);
    v.fill(4, 5, 4, 5, 2, 2, COL.charcoal);
    v.put(5, 4, 3, COL.visor);
  },
  influencer(v) {
    baseBody(v, {
      shirt: COL.pink,
      sleeve: COL.lavender,
      pants: COL.blue,
      shoes: COL.white,
      hair: COL.chest,
      hairStyle: 'bun',
      face: { eyes: 'normal', blush: true },
    });
    v.fill(-2, 1, 7, 8, 2, 2, COL.lavender);
    v.put(-1, 10, 2, COL.white);
    v.put(0, 10, 2, COL.white);
    v.fill(-5, -5, 15, 17, -1, 0, COL.white);
    v.fill(4, 4, 15, 17, -1, 0, COL.white);
    v.fill(4, 4, 4, 5, 2, 2, COL.black);
    v.fill(4, 4, 4, 5, 3, 3, COL.neon);
  },
  rock_guitarist(v) {
    baseBody(v, {
      shirt: COL.leather,
      pants: COL.jeans,
      shoes: COL.black,
      hair: 0x1d1412,
      hairStyle: 'long',
      face: { eyes: 'sun' },
    });
    v.fill(0, 0, 7, 12, 2, 2, COL.silver);
    v.put(-2, 11, 3, COL.silver);
    v.put(1, 11, 3, COL.silver);
    v.fill(4, 5, 3, 6, 2, 2, COL.red);
    v.fill(5, 5, 7, 10, 2, 2, COL.brown);
    v.fill(5, 5, 11, 11, 2, 2, COL.silver);
  },
  chess_champion(v) {
    baseBody(v, {
      shirt: COL.cream,
      sleeve: COL.cream,
      pants: COL.navy2,
      shoes: COL.black,
      hair: 0x6f6f78,
      hairStyle: 'slick',
      face: { eyes: 'normal', glasses: true },
    });
    v.fill(-2, 1, 7, 12, 2, 2, COL.green);
    v.fill(-5, -4, 5, 5, 2, 2, COL.gold);
    v.fill(-5, -4, 6, 7, 2, 2, COL.gold);
    v.fill(-5, -4, 8, 8, 2, 2, COL.gold);
    v.put(-5, 9, 2, COL.gold);
    v.put(-5, 10, 2, COL.gold);
    v.put(-6, 10, 2, COL.gold);
    v.put(-4, 10, 2, COL.gold);
  },
  astronaut(v) {
    baseBody(v, {
      shirt: COL.suit,
      pants: COL.suit,
      shoes: COL.suitBoot,
      face: { eyes: 'none' },
    });
    v.fill(-5, -4, 9, 12, -1, 1, COL.navy);
    v.fill(3, 4, 9, 12, -1, 1, COL.navy);
    v.fill(-2, 1, 8, 10, 2, 2, COL.orange);
    v.put(-2, 11, 2, COL.navy);
    v.fill(-3, 2, 7, 11, -3, -2, COL.suitGrey);
    v.fill(-3, 2, 9, 9, -3, -3, COL.orange);
    v.fill(-1, -1, 12, 13, -3, -3, COL.suitGrey);
    helmetShell(v, COL.suit);
    v.fill(-3, 2, 15, 20, 3, 3, COL.visor);
  },
  tv_chef(v) {
    baseBody(v, {
      shirt: COL.white,
      pants: COL.black,
      shoes: COL.black,
      face: { eyes: 'normal' },
      brow: COL.hair,
    });
    v.put(-2, 11, 3, COL.black);
    v.put(-2, 9, 3, COL.black);
    v.put(1, 11, 3, COL.black);
    v.put(1, 9, 3, COL.black);
    v.fill(-1, 0, 12, 12, 2, 2, COL.red);
    v.fill(-2, 1, 6, 8, 2, 2, COL.black);
    v.fill(-4, 3, 21, 21, -3, 2, COL.white);
    v.fill(-5, 4, 22, 23, -3, 2, COL.white);
    v.fill(-4, 3, 24, 24, -2, 1, COL.white);
    v.fill(4, 4, 5, 6, 2, 2, COL.wood);
    v.fill(4, 5, 7, 8, 2, 2, COL.silver);
  },
  race_driver(v) {
    baseBody(v, {
      shirt: COL.red,
      pants: COL.red,
      shoes: COL.black,
      gloves: COL.black,
      face: { eyes: 'none' },
    });
    v.fill(-5, -4, 11, 11, -1, 1, COL.white);
    v.fill(3, 4, 11, 11, -1, 1, COL.white);
    v.fill(-2, -2, 9, 10, 2, 2, COL.white);
    v.fill(1, 1, 9, 10, 2, 2, COL.black);
    helmetShell(v, COL.red);
    for (let z = -4; z <= 3; z++) v.put(0, 22, z, COL.white);
    v.fill(-3, 2, 15, 20, 3, 3, COL.visorDark);
    v.fill(-3, -1, 0, 0, -1, 2, COL.white);
    v.fill(0, 2, 0, 0, -1, 2, COL.white);
  },
  magician(v) {
    baseBody(v, {
      shirt: COL.coat,
      pants: COL.coat,
      shoes: COL.black,
      hair: 0xd8d8e0,
      hairStyle: 'slick',
      face: { eyes: 'normal' },
    });
    v.fill(-1, 0, 7, 12, 2, 2, COL.white);
    v.fill(-3, 2, 2, 6, 2, 2, COL.coat);
    v.fill(-3, -3, 2, 6, 2, 2, COL.violet);
    v.fill(2, 2, 2, 6, 2, 2, COL.violet);
    v.put(-2, 9, 3, COL.gold);
    v.put(1, 9, 3, COL.gold);
    v.put(-1, 11, 3, COL.violet);
    v.put(0, 11, 3, COL.violet);
    v.fill(-3, 2, 4, 6, -2, -2, COL.coat);
    v.fill(-5, 4, 22, 22, -3, 2, COL.hatBlack);
    v.fill(-4, 3, 23, 26, -3, 2, COL.hatBlack);
    v.fill(-4, 3, 23, 23, -3, 2, COL.gold);
    v.fill(4, 4, 5, 7, 2, 2, COL.white);
    v.put(4, 8, 2, COL.neon);
  },
};

// =====================================================
// Face-culled vertex-colored merged BufferGeometry builder with baked AO
// Cached per (archetype, part) so 20+ HD Voxel NPCs render in minimal draw calls!
// =====================================================
type PartName = 'legL' | 'legR' | 'torso' | 'armL' | 'armR' | 'head';

const V_SCALE = 0.088; // Matches ChibiRig scale so feet=0, head top ~= 1.94
const CX = -0.5; // baseBody x spans -3..2 -> centered at -0.5

const PIVOTS: Record<PartName, [number, number, number]> = {
  legL: [-2.0, 5.5, 0],
  legR: [1.0, 5.5, 0],
  torso: [-0.5, 0, 0],
  armL: [-4.0, 12.0, 0],
  armR: [3.0, 12.0, 0],
  head: [-0.5, 13.0, 0],
};

// Slight directional shading + baked neighbor AO (matching HD turnaround feel)
const FACES: Array<{
  dir: [number, number, number];
  shade: number;
  corners: [number, number, number][];
}> = [
  {
    dir: [1, 0, 0],
    shade: 0.92,
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
  },
  {
    dir: [-1, 0, 0],
    shade: 0.88,
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
  },
  {
    dir: [0, 1, 0],
    shade: 1.0,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
  },
  {
    dir: [0, -1, 0],
    shade: 0.72,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
  },
  {
    dir: [0, 0, 1],
    shade: 0.97,
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
  },
  {
    dir: [0, 0, -1],
    shade: 0.82,
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
  },
];

const NEIGH6: [number, number, number][] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

function classifyVoxel(arch: VoxelArchetype, x: number, y: number, z: number): PartName {
  if (y >= 13) return 'head';
  // Back hair & oxygen tank stay attached to torso behind the back
  if (y < 13 && z <= -2) return 'torso';
  // Sports star trophy handle stays with right arm
  if (arch === 'sports_star' && x === 2 && y === 6 && z === 2) return 'armR';
  // Magician coat tails stay with torso
  if (arch === 'magician' && y <= 6 && z === 2) return 'torso';
  if (x <= -4 && y <= 12) return 'armL';
  if (x >= 3 && y <= 12) return 'armR';
  if (y <= 5) {
    return x <= -1 ? 'legL' : 'legR';
  }
  return 'torso';
}

const geoCache = new Map<VoxelArchetype, Record<PartName, THREE.BufferGeometry>>();
const sharedVoxelMat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.46,
  metalness: 0.06,
});

function buildPartGeometry(
  v: Vox,
  coords: Array<{ x: number; y: number; z: number; c: number }>,
  pivot: [number, number, number]
): THREE.BufferGeometry {
  const pos: number[] = [];
  const norm: number[] = [];
  const cols: number[] = [];
  const idx: number[] = [];
  const colorObj = new THREE.Color();
  const [px, py, pz] = pivot;

  let vertCount = 0;
  for (const { x, y, z, c } of coords) {
    // Baked neighbor ambient occlusion matching turnaround aesthetics
    let occ = 0;
    for (const [dx, dy, dz] of NEIGH6) {
      if (v.has(x + dx, y + dy, z + dz)) occ++;
    }
    const ao = Math.max(0.72, 1 - 0.032 * occ);
    colorObj.setHex(c);

    for (const f of FACES) {
      const [nx, ny, nz] = f.dir;
      if (v.has(x + nx, y + ny, z + nz)) continue; // Cull hidden interior faces

      const shade = f.shade * ao;
      // Subtle glow lift on bright neon/visor/gold details
      const lift = c === COL.neon ? 1.18 : 1.0;
      const r = Math.min(1, colorObj.r * shade * lift);
      const g = Math.min(1, colorObj.g * shade * lift);
      const b = Math.min(1, colorObj.b * shade * lift);

      for (const [ox, oy, oz] of f.corners) {
        pos.push(
          (x + ox - 0.5 - px) * V_SCALE,
          (y + oy - py) * V_SCALE,
          (z + oz - 0.5 - pz) * V_SCALE
        );
        norm.push(nx, ny, nz);
        cols.push(r, g, b);
      }
      idx.push(vertCount, vertCount + 1, vertCount + 2, vertCount, vertCount + 2, vertCount + 3);
      vertCount += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  geo.userData.sharedVoxelGeo = true;
  return geo;
}

function getCachedVoxelGeos(arch: VoxelArchetype): Record<PartName, THREE.BufferGeometry> {
  const cached = geoCache.get(arch);
  if (cached) return cached;

  const v = new Vox();
  VOXEL_BUILDERS[arch](v);

  const buckets: Record<PartName, Array<{ x: number; y: number; z: number; c: number }>> = {
    legL: [],
    legR: [],
    torso: [],
    armL: [],
    armR: [],
    head: [],
  };

  for (const [k, c] of v.m) {
    const [x, y, z] = k.split(',').map(Number);
    const part = classifyVoxel(arch, x, y, z);
    buckets[part].push({ x, y, z, c });
  }

  const built: Record<PartName, THREE.BufferGeometry> = {
    legL: buildPartGeometry(v, buckets.legL, PIVOTS.legL),
    legR: buildPartGeometry(v, buckets.legR, PIVOTS.legR),
    torso: buildPartGeometry(v, buckets.torso, PIVOTS.torso),
    armL: buildPartGeometry(v, buckets.armL, PIVOTS.armL),
    armR: buildPartGeometry(v, buckets.armR, PIVOTS.armR),
    head: buildPartGeometry(v, buckets.head, PIVOTS.head),
  };

  geoCache.set(arch, built);
  return built;
}

function makePartMesh(geo: THREE.BufferGeometry): THREE.Mesh {
  const m = new THREE.Mesh(geo, sharedVoxelMat);
  m.castShadow = true;
  m.receiveShadow = true;
  m.userData.sharedVoxelGeo = true;
  m.userData.sharedVoxelMat = true;
  return m;
}

export function buildVoxelCharacterRig(
  archetype: VoxelArchetype,
  shadowTex: THREE.CanvasTexture,
  options?: { scale?: number; showFlyer?: boolean }
): ChibiRig {
  const geos = getCachedVoxelGeos(archetype);
  const root = new THREE.Group();

  // Contact shadow disc
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.52 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.016;
  root.add(contactShadow);

  const legL = new THREE.Group();
  legL.position.set((PIVOTS.legL[0] - CX) * V_SCALE, PIVOTS.legL[1] * V_SCALE, PIVOTS.legL[2] * V_SCALE);
  legL.add(makePartMesh(geos.legL));

  const legR = new THREE.Group();
  legR.position.set((PIVOTS.legR[0] - CX) * V_SCALE, PIVOTS.legR[1] * V_SCALE, PIVOTS.legR[2] * V_SCALE);
  legR.add(makePartMesh(geos.legR));
  root.add(legL, legR);

  const torsoGroup = new THREE.Group();
  torsoGroup.add(makePartMesh(geos.torso));
  root.add(torsoGroup);

  const armL = new THREE.Group();
  armL.position.set((PIVOTS.armL[0] - CX) * V_SCALE, PIVOTS.armL[1] * V_SCALE, PIVOTS.armL[2] * V_SCALE);
  armL.add(makePartMesh(geos.armL));

  const armR = new THREE.Group();
  armR.position.set((PIVOTS.armR[0] - CX) * V_SCALE, PIVOTS.armR[1] * V_SCALE, PIVOTS.armR[2] * V_SCALE);
  armR.add(makePartMesh(geos.armR));
  torsoGroup.add(armL, armR);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, PIVOTS.head[1] * V_SCALE, 0);
  headGroup.add(makePartMesh(geos.head));
  torsoGroup.add(headGroup);

  let flyer: THREE.Mesh | null = null;
  if (options?.showFlyer) {
    flyer = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.02, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xf472b6, emissiveIntensity: 0.65 })
    );
    flyer.position.set(0, -0.52, 0.16);
    armR.add(flyer);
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
    carryBox: null,
    broom: null,
    flyer,
    archetype,
    isVip: archetype === 'pop_idol' || archetype === 'astronaut' || archetype === 'magician',
    isAlien: false,
    currentMood: 'neutral',
    blinkTimer: 1.5 + Math.random() * 3,
    bobPhase: Math.random() * Math.PI * 2,
  };
}
