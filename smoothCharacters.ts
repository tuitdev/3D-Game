import * as THREE from 'three';
import { CharacterArchetype, SmoothArchetype } from '../types/vending';
import type { ChibiRig } from './characters';

// =====================================================
// Shared geometry & material caches (disposal-safe)
// =====================================================
const SKIN = 0xe7b08c;
const SEG = 20;

interface SmoothMatOpts {
  roughness?: number;
  metalness?: number;
}

const geoCache: {
  sph?: THREE.SphereGeometry;
  cyl?: THREE.CylinderGeometry;
  box?: THREE.BoxGeometry;
  cone?: THREE.ConeGeometry;
  torus?: THREE.TorusGeometry;
  shadowPlane?: THREE.PlaneGeometry;
  caps: Map<string, THREE.SphereGeometry>;
  lathes: Map<string, THREE.LatheGeometry>;
  tubes: Map<string, THREE.CylinderGeometry>;
} = {
  caps: new Map(),
  lathes: new Map(),
  tubes: new Map(),
};

function tagSharedGeo<T extends THREE.BufferGeometry>(g: T): T {
  g.userData.sharedSmoothGeo = true;
  return g;
}

function getGeo() {
  if (!geoCache.sph) geoCache.sph = tagSharedGeo(new THREE.SphereGeometry(1, SEG, 14));
  if (!geoCache.cyl) geoCache.cyl = tagSharedGeo(new THREE.CylinderGeometry(1, 1, 1, 20, 1));
  if (!geoCache.box) geoCache.box = tagSharedGeo(new THREE.BoxGeometry(1, 1, 1));
  if (!geoCache.cone) geoCache.cone = tagSharedGeo(new THREE.ConeGeometry(1, 1, 10));
  if (!geoCache.torus) geoCache.torus = tagSharedGeo(new THREE.TorusGeometry(1, 1, 10, 24));
  if (!geoCache.shadowPlane) geoCache.shadowPlane = tagSharedGeo(new THREE.PlaneGeometry(1.18, 1.18));
  return {
    sph: geoCache.sph,
    cyl: geoCache.cyl,
    box: geoCache.box,
    cone: geoCache.cone,
    torus: geoCache.torus,
    shadowPlane: geoCache.shadowPlane,
  };
}

function capGeo(t: number): THREE.SphereGeometry {
  const k = t.toFixed(3);
  let g = geoCache.caps.get(k);
  if (!g) {
    g = tagSharedGeo(new THREE.SphereGeometry(1, SEG, 12, 0, Math.PI * 2, 0, Math.PI * t));
    geoCache.caps.set(k, g);
  }
  return g;
}

function latheGeo(key: string, pts: [number, number][]): THREE.LatheGeometry {
  let g = geoCache.lathes.get(key);
  if (!g) {
    g = tagSharedGeo(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), 20));
    geoCache.lathes.set(key, g);
  }
  return g;
}

function tubeGeo(ra: number, rb: number, len: number): THREE.CylinderGeometry {
  const k = `${ra.toFixed(3)}_${rb.toFixed(3)}_${len.toFixed(3)}`;
  let g = geoCache.tubes.get(k);
  if (!g) {
    g = tagSharedGeo(new THREE.CylinderGeometry(rb, ra, len, 14, 1));
    geoCache.tubes.set(k, g);
  }
  return g;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
function getMat(c: number, o?: SmoothMatOpts): THREE.MeshStandardMaterial {
  const r = o?.roughness ?? 0.5;
  const m = o?.metalness ?? 0.02;
  const key = `${c}_${r.toFixed(2)}_${m.toFixed(2)}`;
  let mat = matCache.get(key);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    mat.userData.sharedSmoothMat = true;
    matCache.set(key, mat);
  }
  return mat;
}

function markSharedMesh(mesh: THREE.Mesh): THREE.Mesh {
  mesh.userData.sharedSmoothGeo = true;
  mesh.userData.sharedSmoothMat = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function P(
  geo: THREE.BufferGeometry,
  c: number,
  p: [number, number, number],
  s?: [number, number, number] | null,
  r?: [number, number, number] | null,
  o?: SmoothMatOpts
): THREE.Mesh {
  const m = new THREE.Mesh(geo, getMat(c, o));
  m.position.set(p[0], p[1], p[2]);
  if (s) m.scale.set(s[0], s[1], s[2]);
  if (r) m.rotation.set(r[0], r[1], r[2]);
  return markSharedMesh(m);
}

const E = (c: number, p: [number, number, number], s: [number, number, number], o?: SmoothMatOpts) =>
  P(getGeo().sph, c, p, s, null, o);

function Tube(
  a: [number, number, number],
  b: [number, number, number],
  ra: number,
  rb: number,
  c: number,
  o?: SmoothMatOpts
): THREE.Mesh {
  const A = new THREE.Vector3(a[0], a[1], a[2]);
  const B = new THREE.Vector3(b[0], b[1], b[2]);
  const d = B.clone().sub(A);
  const len = Math.max(0.001, d.length());
  const m = new THREE.Mesh(tubeGeo(ra, rb, len), getMat(c, o));
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return markSharedMesh(m);
}

function Lathe(
  key: string,
  pts: [number, number][],
  c: number,
  s: [number, number, number],
  o?: SmoothMatOpts,
  pos?: [number, number, number]
): THREE.Mesh {
  const m = new THREE.Mesh(latheGeo(key, pts), getMat(c, o));
  m.scale.set(s[0], s[1], s[2]);
  if (pos) m.position.set(pos[0], pos[1], pos[2]);
  return markSharedMesh(m);
}

function scaledPts(pts: [number, number][], k: number): [number, number][] {
  return pts.map(([r, y]) => [r * k, y]);
}

// Profiles (exact from smooth_characters_54.html)
const MALE_TORSO: [number, number][] = [
  [0, 0.84], [0.14, 0.86], [0.16, 0.93], [0.14, 1.0], [0.13, 1.08], [0.16, 1.2],
  [0.21, 1.31], [0.2, 1.4], [0.13, 1.47], [0.07, 1.5], [0, 1.52],
];
const FEMALE_TORSO: [number, number][] = [
  [0, 0.84], [0.16, 0.86], [0.17, 0.93], [0.11, 1.02], [0.1, 1.08], [0.13, 1.2],
  [0.16, 1.3], [0.15, 1.38], [0.1, 1.45], [0.06, 1.5], [0, 1.52],
];
const PELVIS_M: [number, number][] = [[0, 0.8], [0.15, 0.81], [0.16, 0.88], [0.14, 0.95], [0, 0.96]];
const PELVIS_F: [number, number][] = [[0, 0.8], [0.18, 0.81], [0.2, 0.88], [0.15, 0.95], [0, 0.96]];
const SKIRT: [number, number][] = [[0, 0.5], [0.3, 0.5], [0.27, 0.6], [0.22, 0.75], [0.19, 0.86], [0, 0.9]];
const COAT: [number, number][] = [
  [0, 0.52], [0.3, 0.52], [0.27, 0.72], [0.23, 0.92], [0.24, 1.1], [0.26, 1.25],
  [0.27, 1.35], [0.2, 1.45], [0.08, 1.52], [0, 1.52],
];
const KING: [number, number][] = [
  [0, 0], [0.035, 0], [0.035, 0.02], [0.02, 0.03], [0.02, 0.06], [0.03, 0.08],
  [0.03, 0.1], [0.012, 0.13], [0, 0.14],
];
const COFFEE_PROFILE: [number, number][] = [[0, 0], [0.03, 0], [0.035, 0.06], [0.032, 0.07]];
const FLASK_PROFILE: [number, number][] = [[0, 0], [0.04, 0], [0.04, 0.05], [0.012, 0.09], [0.012, 0.12], [0, 0.12]];

type HairStyle = 'none' | 'crop' | 'buzz' | 'slick' | 'spiky' | 'bob' | 'long' | 'bun' | 'ponytail' | 'curly';
type HatStyle = 'cap' | 'beret' | 'band' | 'tophat' | 'chef' | 'beanie' | 'fedora' | 'helmet';
type PropStyle =
  | 'mic' | 'guitar' | 'trophy' | 'clapper' | 'wand' | 'whisk' | 'sketchpad'
  | 'phone' | 'coffee' | 'book' | 'brush' | 'flask' | 'camera' | 'box' | 'telescope' | 'king';

export interface SmoothCharDef {
  id: SmoothArchetype;
  name: string;
  sex: 'f' | 'm';
  role: string;
  homeLabel: string;
  hair: { style: HairStyle; color?: number };
  under: number;
  jacket?: number;
  oversize?: boolean;
  coat?: boolean;
  sleeve?: number;
  shortSleeve?: boolean;
  bottom: number;
  bottomStyle?: 'trousers' | 'shorts' | 'skirt';
  legs?: number;
  shoes?: number;
  belt?: number;
  apron?: number;
  lining?: number;
  collar?: number;
  scarf?: number;
  gloves?: number;
  cuffs?: number;
  wrist?: number;
  eye?: number;
  sunglasses?: boolean;
  glasses?: boolean;
  headset?: boolean;
  headsetColor?: number;
  chain?: boolean;
  tank?: number;
  hat?: HatStyle;
  hatColor?: number;
  bandColor?: number;
  visor?: number;
  stripe?: number;
  prop?: PropStyle;
  propColor?: number;
}

export const SMOOTH_CHARACTER_DEFS: SmoothCharDef[] = [
  { id: 'smooth_pop_idol', name: 'Pop Idol', sex: 'f', role: 'Live Stage Performer', homeLabel: 'Starlight Loft',
    hair: { style: 'long', color: 0xf2a7e0 }, under: 0xffffff, jacket: 0xf6c33b, bottom: 0xf472b6,
    bottomStyle: 'skirt', legs: 0xfff0f7, shoes: 0xf472b6, hat: 'band', hatColor: 0xffd166, prop: 'mic', propColor: 0xc5ced9 },
  { id: 'smooth_action_hero', name: 'Action Hero', sex: 'm', role: 'Stunt Lead', homeLabel: 'Ridge Apartments',
    hair: { style: 'crop', color: 0x3a2418 }, under: 0x1d1f26, jacket: 0x5b6b3a, bottom: 0x4b5a33,
    belt: 0x2e3238, shoes: 0x1b1a1f, gloves: 0x17181e, sunglasses: true },
  { id: 'smooth_rapper', name: 'Rapper', sex: 'm', role: 'Recording Artist', homeLabel: 'Metro Tower',
    hair: { style: 'crop', color: 0x1a1a1a }, under: 0x171717, jacket: 0x171717, oversize: true,
    bottom: 0x23252d, shoes: 0xd7262b, hat: 'cap', hatColor: 0xd7262b, chain: true },
  { id: 'smooth_sports_star', name: 'Sports Star', sex: 'f', role: 'Pro Athlete', homeLabel: 'Parkview Suites',
    hair: { style: 'ponytail', color: 0x5a3322 }, under: 0x2d6fd6, sleeve: 0x2d6fd6, bottom: 0xffffff,
    bottomStyle: 'shorts', shoes: 0xffffff, hat: 'band', hatColor: 0xffffff, wrist: 0xffffff, prop: 'trophy', propColor: 0xf5b700 },
  { id: 'smooth_fashion_designer', name: 'Fashion Designer', sex: 'f', role: 'Atelier Director', homeLabel: 'Silk Row Studio',
    hair: { style: 'bun', color: 0x2b2b30 }, under: 0x2a2a30, jacket: 0xd9c3a0, bottom: 0x4a4a55,
    shoes: 0x17181e, scarf: 0x6b1f2e, glasses: true, prop: 'sketchpad', propColor: 0x6b1f2e },
  { id: 'smooth_standup_comic', name: 'Stand-up Comic', sex: 'f', role: 'Club Headliner', homeLabel: 'Lantern House',
    hair: { style: 'curly', color: 0x6a2c91 }, under: 0xf5c400, jacket: 0x1d2b4f, bottom: 0x1a8a88,
    shoes: 0x17181e, prop: 'mic', propColor: 0xb9c2cc },
  { id: 'smooth_film_director', name: 'Film Director', sex: 'm', role: 'Cinema Producer', homeLabel: 'Grand Cinema Loft',
    hair: { style: 'crop', color: 0x4a3426 }, under: 0x2e3238, jacket: 0x2e3238, bottom: 0x17181e,
    shoes: 0x17181e, scarf: 0xd7262b, hat: 'cap', hatColor: 0x15161a, headset: true, prop: 'clapper' },
  { id: 'smooth_influencer', name: 'Influencer', sex: 'f', role: 'City Creator', homeLabel: 'Canal Flats',
    hair: { style: 'bob', color: 0x7a3e22 }, under: 0xf06fa0, jacket: 0xf06fa0, oversize: true,
    bottom: 0x2d5fb0, shoes: 0xffffff, headset: true, headsetColor: 0xffffff, prop: 'phone' },
  { id: 'smooth_rock_guitarist', name: 'Rock Guitarist', sex: 'm', role: 'Session Musician', homeLabel: 'Vinyl Alley',
    hair: { style: 'long', color: 0x1d1412 }, under: 0x14141a, jacket: 0x14141a, bottom: 0x23252d,
    shoes: 0x14141a, sunglasses: true, prop: 'guitar', propColor: 0xd7262b },
  { id: 'smooth_chess_champion', name: 'Chess Champion', sex: 'f', role: 'Grandmaster', homeLabel: 'Academy Quarter',
    hair: { style: 'slick', color: 0x6f6f78 }, under: 0xf1e6c8, jacket: 0x1e4d3a, bottom: 0x1f2a48,
    shoes: 0x17181e, glasses: true, prop: 'king', propColor: 0xf5b700 },
  { id: 'smooth_astronaut', name: 'Astronaut', sex: 'm', role: 'Orbital Specialist', homeLabel: 'Observatory Villa',
    hair: { style: 'none' }, under: 0xf3f5f8, bottom: 0xf3f5f8, shoes: 0x6a7480, sleeve: 0xf3f5f8,
    gloves: 0xdfe5ec, hat: 'helmet', hatColor: 0xf3f5f8, visor: 0x3f96dc, tank: 0x9aa3ad, cuffs: 0xff7a1a },
  { id: 'smooth_tv_chef', name: 'TV Chef', sex: 'm', role: 'Celebrity Chef', homeLabel: 'Bistro Terrace',
    hair: { style: 'none' }, under: 0xffffff, jacket: 0xffffff, bottom: 0x1d1d1d, shoes: 0x17181e,
    apron: 0x17181e, scarf: 0xd7262b, hat: 'chef', hatColor: 0xffffff, prop: 'whisk', propColor: 0xc5ced9 },
  { id: 'smooth_race_driver', name: 'Race Driver', sex: 'f', role: 'Track Champion', homeLabel: 'Paddock Residence',
    hair: { style: 'bun', color: 0x5a3322 }, under: 0xd7262b, bottom: 0xd7262b, shoes: 0x17181e,
    gloves: 0x17181e, hat: 'helmet', hatColor: 0xd7262b, visor: 0x1a1c24, stripe: 0xffffff },
  { id: 'smooth_magician', name: 'Magician', sex: 'm', role: 'Stage Illusionist', homeLabel: 'Velvet Court',
    hair: { style: 'slick', color: 0xd8d8e0 }, under: 0xffffff, jacket: 0x15151b, coat: true,
    bottom: 0x15151b, shoes: 0x17181e, hat: 'tophat', hatColor: 0x15151b, bandColor: 0xf5b700,
    prop: 'wand', propColor: 0xffffff, lining: 0x6a2c91 },
  { id: 'smooth_nurse', name: 'Nurse', sex: 'f', role: 'Hospital Nurse', homeLabel: 'Maple Residences',
    hair: { style: 'bun', color: 0x5a3a2a }, under: 0x7fd6e0, bottom: 0x7fd6e0, shoes: 0xffffff,
    hat: 'cap', hatColor: 0xffffff, prop: 'sketchpad', propColor: 0x3a6ea5 },
  { id: 'smooth_pilot_f', name: 'Pilot (F)', sex: 'f', role: 'Commercial Aviator', homeLabel: 'Skyline Flats',
    hair: { style: 'bob', color: 0x2b2b30 }, under: 0xf4f4f0, jacket: 0x1d2b4f, bottom: 0x1d2b4f,
    shoes: 0x17181e, hat: 'cap', hatColor: 0x1d2b4f, belt: 0x2e3238 },
  { id: 'smooth_chemist', name: 'Chemist', sex: 'f', role: 'Research Scientist', homeLabel: 'Lab Quarter',
    hair: { style: 'ponytail', color: 0x7a4b2a }, under: 0xf4f4f0, jacket: 0xf4f4f0, coat: true,
    bottom: 0x2a3a5a, shoes: 0x17181e, glasses: true, prop: 'flask', propColor: 0x7bd389 },
  { id: 'smooth_baker_f', name: 'Baker (F)', sex: 'f', role: 'Artisan Baker', homeLabel: 'Flour Mill Lane',
    hair: { style: 'curly', color: 0xc23b22 }, under: 0xffffff, bottom: 0x3f4f7a, shoes: 0xffffff,
    apron: 0xf2c572, hat: 'beret', hatColor: 0xd7262b, prop: 'whisk', propColor: 0xc5ced9 },
  { id: 'smooth_florist', name: 'Florist', sex: 'f', role: 'Botanical Shop Owner', homeLabel: 'Garden Walk',
    hair: { style: 'long', color: 0xe0b35a }, under: 0xf7c6d9, bottom: 0x6fbf73, bottomStyle: 'skirt',
    legs: 0xf2d9c2, shoes: 0xffffff },
  { id: 'smooth_teacher_f', name: 'Teacher (F)', sex: 'f', role: 'City Educator', homeLabel: 'Oak Townhouse',
    hair: { style: 'bob', color: 0x2b1d14 }, under: 0xfafafa, jacket: 0x4f6d8a, bottom: 0x2e3238,
    bottomStyle: 'skirt', legs: 0x2e3238, shoes: 0x6b4a2b, glasses: true, prop: 'book', propColor: 0x3f96dc },
  { id: 'smooth_photographer', name: 'Photographer', sex: 'f', role: 'Street Photographer', homeLabel: 'Gallery Row',
    hair: { style: 'slick', color: 0x1a1a1a }, under: 0x2e3238, jacket: 0x6b6f7a, bottom: 0x3b3f48,
    shoes: 0x17181e, belt: 0x2e3238, prop: 'camera', propColor: 0x2e3238 },
  { id: 'smooth_architect', name: 'Architect', sex: 'f', role: 'Urban Planner', homeLabel: 'Civic Plaza',
    hair: { style: 'slick', color: 0x6f6f78 }, under: 0xffffff, jacket: 0x7a8291, bottom: 0x2a2d36,
    shoes: 0x17181e, glasses: true, prop: 'sketchpad', propColor: 0x2e3238 },
  { id: 'smooth_barista', name: 'Barista', sex: 'f', role: 'Espresso Maker', homeLabel: 'Roastery Loft',
    hair: { style: 'ponytail', color: 0x3a2418 }, under: 0x1c6b57, bottom: 0x2e3238, shoes: 0x17181e,
    apron: 0x2e3238, prop: 'coffee', propColor: 0xf5f0e6 },
  { id: 'smooth_gardener_f', name: 'Gardener (F)', sex: 'f', role: 'Park Grounds', homeLabel: 'Cedar Cottage',
    hair: { style: 'bob', color: 0x6b3a1e }, under: 0xf2e7c9, bottom: 0x5b6b3a, shoes: 0x6b4a2b,
    apron: 0x5b6b3a, hat: 'beanie', hatColor: 0x4f7a4e, prop: 'brush', propColor: 0x3a8a4a },
  { id: 'smooth_dancer', name: 'Dancer', sex: 'f', role: 'Ballet Ensemble', homeLabel: 'Opera Terrace',
    hair: { style: 'bun', color: 0x1d1412 }, under: 0x111111, bottom: 0xffb3d1, bottomStyle: 'skirt',
    legs: 0xffffff, shoes: 0xffffff, hat: 'band', hatColor: 0xffb3d1 },
  { id: 'smooth_surgeon', name: 'Surgeon', sex: 'f', role: 'Chief Surgeon', homeLabel: 'Medical Park',
    hair: { style: 'ponytail', color: 0x3a2418 }, under: 0x7fd6e0, bottom: 0x7fd6e0, shoes: 0xffffff,
    hat: 'cap', hatColor: 0x7fd6e0, prop: 'sketchpad', propColor: 0xf4f4f0 },
  { id: 'smooth_judge', name: 'Judge', sex: 'f', role: 'City Magistrate', homeLabel: 'Courthouse Row',
    hair: { style: 'slick', color: 0xb8b8c0 }, under: 0xffffff, jacket: 0x1a1c24, coat: true,
    bottom: 0x1a1c24, shoes: 0x17181e, prop: 'book', propColor: 0x6b4a2b },
  { id: 'smooth_farmer_f', name: 'Farmer (F)', sex: 'f', role: 'Market Grower', homeLabel: 'Meadow Edge',
    hair: { style: 'bob', color: 0x8a4b2d }, under: 0xe8ecf5, jacket: 0x9c3b3b, bottom: 0x2b4a7a,
    shoes: 0x6b4a2b, apron: 0x2b4a7a, hat: 'beanie', hatColor: 0x2b4a7a },
  { id: 'smooth_firefighter_f', name: 'Firefighter (F)', sex: 'f', role: 'Fire & Rescue', homeLabel: 'Station North',
    hair: { style: 'bun', color: 0x2b1d14 }, under: 0xf5c400, jacket: 0xf5c400, oversize: true,
    bottom: 0x3c3c3c, shoes: 0x17181e, hat: 'helmet', hatColor: 0xf5c400, visor: 0x1a1c24 },
  { id: 'smooth_journalist_f', name: 'Journalist (F)', sex: 'f', role: 'City Reporter', homeLabel: 'Press Building',
    hair: { style: 'bob', color: 0x5a3322 }, under: 0xffffff, jacket: 0xb9a077, coat: true,
    bottom: 0x2a2d36, shoes: 0x17181e, prop: 'mic', propColor: 0x3f96dc },
  { id: 'smooth_violinist', name: 'Violinist', sex: 'f', role: 'Symphony Soloist', homeLabel: 'Conservatory Walk',
    hair: { style: 'long', color: 0x7a3e22 }, under: 0x1f2430, bottom: 0x1f2430, bottomStyle: 'skirt',
    legs: 0x1f2430, shoes: 0x17181e, prop: 'guitar', propColor: 0x8a4b2d },
  { id: 'smooth_veterinarian', name: 'Veterinarian', sex: 'f', role: 'Animal Clinic', homeLabel: 'Elm Lane',
    hair: { style: 'ponytail', color: 0x2b2b30 }, under: 0xf4f4f0, jacket: 0xf4f4f0, coat: true,
    bottom: 0x2e3238, shoes: 0x17181e, hat: 'cap', hatColor: 0x2e8b57 },
  { id: 'smooth_detective_f', name: 'Detective (F)', sex: 'f', role: 'City Investigator', homeLabel: 'Harbor Precinct',
    hair: { style: 'bob', color: 0x3a2418 }, under: 0xffffff, jacket: 0xb9a077, coat: true,
    bottom: 0x3b3f48, shoes: 0x2e3238, hat: 'fedora', hatColor: 0x6b4a2b, prop: 'sketchpad', propColor: 0x6b4a2b },
  { id: 'smooth_astronomer_f', name: 'Astronomer (F)', sex: 'f', role: 'Sky Observatory', homeLabel: 'Hilltop Dome',
    hair: { style: 'bun', color: 0xd8d8e0 }, under: 0x1d2b4f, jacket: 0x1d2b4f, bottom: 0x2a2d36,
    shoes: 0x17181e, glasses: true, prop: 'telescope', propColor: 0xf5b700 },
  { id: 'smooth_doctor', name: 'Doctor', sex: 'm', role: 'Hospital Physician', homeLabel: 'Birch Residence',
    hair: { style: 'crop', color: 0x3a2418 }, under: 0xffffff, jacket: 0xf4f4f0, coat: true,
    bottom: 0x2a3a5a, shoes: 0x17181e, glasses: true, prop: 'sketchpad', propColor: 0x3a6ea5 },
  { id: 'smooth_pilot_m', name: 'Pilot (M)', sex: 'm', role: 'Flight Captain', homeLabel: 'Skyline Flats',
    hair: { style: 'crop', color: 0x6b4a2b }, under: 0xf4f4f0, jacket: 0x1d2b4f, bottom: 0x1d2b4f,
    shoes: 0x17181e, hat: 'cap', hatColor: 0x1d2b4f, belt: 0x2e3238 },
  { id: 'smooth_firefighter_m', name: 'Firefighter (M)', sex: 'm', role: 'Engine Crew', homeLabel: 'Station South',
    hair: { style: 'buzz', color: 0x2a1a12 }, under: 0xf5c400, jacket: 0xf5c400, oversize: true,
    bottom: 0x3c3c3c, shoes: 0x17181e, hat: 'helmet', hatColor: 0xf5c400, visor: 0x1a1c24, belt: 0x2e3238 },
  { id: 'smooth_farmer_m', name: 'Farmer (M)', sex: 'm', role: 'Produce Supplier', homeLabel: 'Meadow Edge',
    hair: { style: 'crop', color: 0x8a4b2d }, under: 0xe8ecf5, jacket: 0x9c3b3b, bottom: 0x2b4a7a,
    shoes: 0x6b4a2b, apron: 0x2b4a7a, hat: 'beanie', hatColor: 0x2b4a7a },
  { id: 'smooth_mechanic', name: 'Mechanic', sex: 'm', role: 'Auto Garage Lead', homeLabel: 'Iron Works',
    hair: { style: 'buzz', color: 0x2a1a12 }, under: 0x2e6fb8, jacket: 0x2e6fb8, bottom: 0x3a4250,
    shoes: 0x17181e, hat: 'cap', hatColor: 0x2e6fb8, belt: 0x2e3238 },
  { id: 'smooth_sailor', name: 'Sailor', sex: 'm', role: 'River Ferryman', homeLabel: 'Dockside Flats',
    hair: { style: 'crop', color: 0x6b4a2b }, under: 0xffffff, jacket: 0x1d2b4f, bottom: 0x1d2b4f,
    shoes: 0x17181e, hat: 'cap', hatColor: 0xffffff },
  { id: 'smooth_police_officer', name: 'Police Officer', sex: 'm', role: 'Traffic Patrol', homeLabel: 'Central Precinct',
    hair: { style: 'crop', color: 0x3a2418 }, under: 0x1d2b4f, jacket: 0x1d2b4f, bottom: 0x17181e,
    shoes: 0x17181e, hat: 'cap', hatColor: 0x1d2b4f, belt: 0x2e3238 },
  { id: 'smooth_postman', name: 'Postman', sex: 'm', role: 'Parcel Courier', homeLabel: 'Pine Apartments',
    hair: { style: 'crop', color: 0x6b4a2b }, under: 0x2e6fb8, jacket: 0x2e6fb8, bottom: 0x1d2b4f,
    shoes: 0x17181e, hat: 'cap', hatColor: 0x2e6fb8, prop: 'box', propColor: 0xc08a3a },
  { id: 'smooth_barber', name: 'Barber', sex: 'm', role: 'Salon Owner', homeLabel: 'Market Square',
    hair: { style: 'slick', color: 0x2a1a12 }, under: 0xffffff, bottom: 0x2a2d36, shoes: 0x17181e, apron: 0x1d1f26 },
  { id: 'smooth_baker_m', name: 'Baker (M)', sex: 'm', role: 'Pastry Chef', homeLabel: 'Flour Mill Lane',
    hair: { style: 'buzz', color: 0xc8a46a }, under: 0xffffff, bottom: 0x3f4f7a, shoes: 0xffffff,
    apron: 0xf2c572, hat: 'beanie', hatColor: 0xf2c572 },
  { id: 'smooth_lumberjack', name: 'Lumberjack', sex: 'm', role: 'Timber Crew', homeLabel: 'Cedar Ridge',
    hair: { style: 'crop', color: 0x3a2418 }, under: 0x9c3b3b, jacket: 0x9c3b3b, oversize: true,
    bottom: 0x2e3238, shoes: 0x3d2a1e, hat: 'beanie', hatColor: 0x2e3238, belt: 0x2e3238 },
  { id: 'smooth_drummer', name: 'Drummer', sex: 'm', role: 'Band Percussion', homeLabel: 'Vinyl Alley',
    hair: { style: 'spiky', color: 0x1a1a1a }, under: 0x14141a, jacket: 0x14141a, bottom: 0x23252d,
    shoes: 0x17181e, prop: 'mic', propColor: 0xb9c2cc },
  { id: 'smooth_painter', name: 'Painter', sex: 'm', role: 'Fine Artist', homeLabel: 'Atelier Walk',
    hair: { style: 'crop', color: 0x6f6f78 }, under: 0xf4f4f0, bottom: 0x2a2d36, shoes: 0x2e3238,
    apron: 0x3f4a5a, hat: 'beret', hatColor: 0x2f6fd6, prop: 'brush', propColor: 0xf5c400 },
  { id: 'smooth_teacher_m', name: 'Teacher (M)', sex: 'm', role: 'History Professor', homeLabel: 'Oak Townhouse',
    hair: { style: 'crop', color: 0x2b1d14 }, under: 0xffffff, jacket: 0x4f6d8a, bottom: 0x2a2d36,
    shoes: 0x6b4a2b, glasses: true, prop: 'book', propColor: 0x3f96dc },
  { id: 'smooth_journalist_m', name: 'Journalist (M)', sex: 'm', role: 'Broadcast Anchor', homeLabel: 'Press Building',
    hair: { style: 'slick', color: 0x3a2418 }, under: 0xffffff, jacket: 0xb9a077, coat: true,
    bottom: 0x2a2d36, shoes: 0x17181e, prop: 'mic', propColor: 0x3f96dc },
  { id: 'smooth_detective_m', name: 'Detective (M)', sex: 'm', role: 'Senior Detective', homeLabel: 'Old Quarter',
    hair: { style: 'crop', color: 0x6b4a2b }, under: 0xffffff, jacket: 0x8f7a5a, coat: true,
    bottom: 0x3b3f48, shoes: 0x2e3238, hat: 'fedora', hatColor: 0x6b4a2b, prop: 'sketchpad', propColor: 0x6b4a2b },
  { id: 'smooth_waiter', name: 'Waiter', sex: 'm', role: 'Dining Server', homeLabel: 'Bistro Terrace',
    hair: { style: 'slick', color: 0x1d1412 }, under: 0xffffff, jacket: 0x17181e, bottom: 0x17181e,
    shoes: 0x17181e, apron: 0xffffff, prop: 'coffee', propColor: 0xf5f0e6 },
  // Fixed 5-digit hex 0xf9d58 -> 0x0f9d58 (emerald green cycling jersey)
  { id: 'smooth_cyclist', name: 'Cyclist', sex: 'm', role: 'Road Courier', homeLabel: 'Park Loop',
    hair: { style: 'buzz', color: 0x3a2418 }, under: 0x0f9d58, sleeve: 0x0f9d58, bottom: 0x1b1d24,
    bottomStyle: 'shorts', legs: 0xe7b08c, shoes: 0xffffff, hat: 'helmet', hatColor: 0x0f9d58, visor: 0x1a1c24 },
  { id: 'smooth_gardener_m', name: 'Gardener (M)', sex: 'm', role: 'Botanic Keeper', homeLabel: 'Greenhouse Way',
    hair: { style: 'crop', color: 0x6b3a1e }, under: 0xf2e7c9, bottom: 0x5b6b3a, shoes: 0x6b4a2b,
    hat: 'cap', hatColor: 0xf2c572, prop: 'brush', propColor: 0x3a8a4a },
  { id: 'smooth_astronomer_m', name: 'Astronomer (M)', sex: 'm', role: 'Observatory Fellow', homeLabel: 'Hilltop Dome',
    hair: { style: 'slick', color: 0xd8d8e0 }, under: 0x1d2b4f, jacket: 0x1d2b4f, coat: true,
    bottom: 0x2a2d36, shoes: 0x17181e, glasses: true, prop: 'telescope', propColor: 0xf5b700 },
];

export const SMOOTH_ARCHETYPES: SmoothArchetype[] = SMOOTH_CHARACTER_DEFS.map((d) => d.id);
const SMOOTH_MAP = new Map<string, SmoothCharDef>(SMOOTH_CHARACTER_DEFS.map((d) => [d.id, d]));

export function isSmoothArchetype(archetype: CharacterArchetype): archetype is SmoothArchetype {
  return SMOOTH_MAP.has(archetype);
}

function addHair(g: THREE.Group, h: { style: HairStyle; color?: number }): void {
  const geo = getGeo();
  const c = h.color ?? 0x2a1a12;
  const cap = (t: number, s?: [number, number, number], y?: number) =>
    P(capGeo(t), c, [0, y ?? 1.62, -0.005], s ?? [0.1, 0.122, 0.11]);
  switch (h.style) {
    case 'none':
      break;
    case 'crop':
      g.add(cap(0.36), E(c, [0, 1.67, 0.07], [0.08, 0.02, 0.035]));
      break;
    case 'buzz':
      g.add(cap(0.3, [0.099, 0.118, 0.108]));
      break;
    case 'slick':
      g.add(cap(0.42), E(c, [0, 1.645, -0.05], [0.1, 0.09, 0.06]));
      break;
    case 'spiky':
      g.add(cap(0.36));
      for (let i = 0; i < 7; i++) {
        const a = (i * 2 * Math.PI) / 7;
        const m = P(
          geo.cone,
          c,
          [Math.sin(a) * 0.07, 1.74, Math.cos(a) * 0.07 - 0.01],
          [0.022, 0.09, 0.022]
        );
        m.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(Math.sin(a) * 0.6, 1, Math.cos(a) * 0.6).normalize()
        );
        g.add(m);
      }
      break;
    case 'bob':
      g.add(
        cap(0.36),
        E(c, [0, 1.5, -0.05], [0.108, 0.11, 0.085]),
        E(c, [-0.1, 1.53, 0], [0.03, 0.11, 0.07]),
        E(c, [0.1, 1.53, 0], [0.03, 0.11, 0.07])
      );
      break;
    case 'long':
      g.add(
        cap(0.36),
        E(c, [0, 1.38, -0.06], [0.11, 0.25, 0.08]),
        E(c, [-0.1, 1.5, -0.01], [0.03, 0.2, 0.06]),
        E(c, [0.1, 1.5, -0.01], [0.03, 0.2, 0.06])
      );
      break;
    case 'bun':
      g.add(cap(0.36), E(c, [0, 1.72, -0.08], [0.05, 0.05, 0.05]));
      break;
    case 'ponytail':
      g.add(
        cap(0.36),
        Tube([0, 1.7, -0.06], [0, 1.5, -0.16], 0.04, 0.03, c),
        E(c, [0, 1.47, -0.17], [0.035, 0.035, 0.035])
      );
      break;
    case 'curly':
      g.add(cap(0.36));
      for (let i = 0; i < 12; i++) {
        const a = (i * 2 * Math.PI) / 12;
        g.add(E(c, [Math.cos(a) * 0.105, 1.66 + (i % 2) * 0.03, Math.sin(a) * 0.1], [0.03, 0.03, 0.03]));
      }
      break;
  }
}

function addHeadwear(g: THREE.Group, s: SmoothCharDef): void {
  const geo = getGeo();
  const hc = s.hatColor ?? 0x15161a;
  switch (s.hat) {
    case 'cap':
      g.add(
        P(capGeo(0.5), hc, [0, 1.7, -0.005], [0.1, 0.08, 0.11]),
        P(geo.box, hc, [0, 1.72, 0.105], [0.12, 0.014, 0.09], [-0.25, 0, 0])
      );
      break;
    case 'beret':
      g.add(E(hc, [0.01, 1.74, -0.01], [0.105, 0.035, 0.105]));
      break;
    case 'band':
      g.add(P(geo.torus, hc, [0, 1.67, 0], [0.1, 0.1, 0.01], [Math.PI / 2, 0, 0]));
      break;
    case 'tophat':
      g.add(
        P(geo.cyl, hc, [0, 1.8, 0], [0.09, 0.16, 0.09]),
        P(geo.cyl, hc, [0, 1.72, 0], [0.14, 0.012, 0.14]),
        P(geo.cyl, s.bandColor ?? 0xf5b700, [0, 1.74, 0], [0.092, 0.02, 0.092])
      );
      break;
    case 'chef':
      g.add(
        P(geo.cyl, hc, [0, 1.75, 0], [0.095, 0.05, 0.095]),
        E(hc, [0, 1.87, 0], [0.12, 0.09, 0.12])
      );
      break;
    case 'beanie':
      g.add(P(capGeo(0.5), hc, [0, 1.7, -0.005], [0.108, 0.1, 0.116]));
      break;
    case 'fedora':
      g.add(
        P(geo.cyl, hc, [0, 1.73, 0], [0.2, 0.012, 0.2]),
        P(geo.cyl, hc, [0, 1.8, 0], [0.11, 0.13, 0.11]),
        P(geo.cyl, 0x2a1a12, [0, 1.74, 0], [0.112, 0.02, 0.112])
      );
      break;
    case 'helmet':
      g.add(
        E(hc, [0, 1.6, 0], [0.12, 0.14, 0.13]),
        E(s.visor ?? 0x1a1c24, [0, 1.61, 0.115], [0.1, 0.058, 0.04])
      );
      if (s.stripe) g.add(E(s.stripe, [0, 1.72, 0], [0.035, 0.02, 0.13]));
      break;
    default:
      break;
  }
}

export function buildSmoothCharacterRig(
  archetype: SmoothArchetype,
  shadowTex: THREE.CanvasTexture,
  options?: { scale?: number; showFlyer?: boolean }
): ChibiRig {
  const s = SMOOTH_MAP.get(archetype) ?? SMOOTH_CHARACTER_DEFS[0];
  const geo = getGeo();
  const root = new THREE.Group();

  // Ground contact shadow
  const contactShadow = new THREE.Mesh(
    geo.shadowPlane,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.48 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.016;
  contactShadow.userData.sharedSmoothGeo = true;
  root.add(contactShadow);

  const F = s.sex === 'f';
  const shW = F ? 0.18 : 0.22;
  const bottom = s.bottom;
  const bs = s.bottomStyle ?? 'trousers';
  const legC = bs === 'trousers' ? bottom : (s.legs ?? SKIN);
  const shoes = s.shoes ?? 0x222222;
  const sleeve = s.sleeve ?? s.under;
  const glove = s.gloves ?? SKIN;
  const tp = F ? FEMALE_TORSO : MALE_TORSO;
  const tpKey = F ? 'torso_f' : 'torso_m';
  const RH = shW + 0.04;

  // Articulated legs (hip pivot at y = 0.90)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const hipX = side * (F ? 0.1 : 0.09);
    const hip = new THREE.Group();
    hip.position.set(hipX, 0.9, 0);

    const inner = new THREE.Group();
    inner.position.set(-hipX, -0.9, 0);
    hip.add(inner);

    const knee: [number, number, number] = [side * 0.09, 0.48, 0];
    const ankle: [number, number, number] = [side * 0.09, 0.1, 0];
    if (bs === 'shorts') {
      inner.add(Tube([hipX, 0.9, 0], [hipX, 0.72, 0], 0.09, 0.085, bottom));
      inner.add(Tube([hipX, 0.72, 0], knee, 0.085, 0.07, legC));
    } else {
      inner.add(Tube([hipX, 0.9, 0], knee, F ? 0.095 : 0.1, 0.07, legC));
    }
    inner.add(Tube(knee, ankle, 0.07, 0.05, legC), E(legC, knee, [0.07, 0.07, 0.07]));
    inner.add(E(shoes, [side * 0.09, 0.05, 0.04], [0.065, 0.05, 0.13]));
    inner.add(P(geo.box, 0x202125, [side * 0.09, 0.014, 0.05], [0.095, 0.028, 0.27]));
    return hip;
  };
  const legL = buildLeg(-1);
  const legR = buildLeg(1);
  root.add(legL, legR);

  // Torso group
  const torsoGroup = new THREE.Group();
  root.add(torsoGroup);

  torsoGroup.add(Lathe(F ? 'pelvis_f' : 'pelvis_m', F ? PELVIS_F : PELVIS_M, bottom, [1, 1, 0.7]));
  torsoGroup.add(Lathe(tpKey, tp, s.under, [1, 1, 0.62]));
  if (F) {
    for (const side of [-1, 1]) {
      torsoGroup.add(E(s.under, [side * 0.075, 1.25, 0.075], [0.065, 0.058, 0.06]));
    }
  }
  if (s.jacket && !s.coat) {
    const k = s.oversize ? 1.16 : 1.08;
    torsoGroup.add(Lathe(`${tpKey}_${k}`, scaledPts(tp, k), s.jacket, [1, 1, s.oversize ? 0.76 : 0.68]));
  }
  if (s.coat) torsoGroup.add(Lathe('coat', COAT, s.jacket ?? 0x1a1c24, [1, 1, 0.6]));
  if (bs === 'skirt') torsoGroup.add(Lathe('skirt', SKIRT, bottom, [1, 1, 0.9]));
  if (s.belt) torsoGroup.add(P(geo.cyl, s.belt, [0, 0.95, 0], [0.16, 0.03, 0.115]));
  if (s.apron) torsoGroup.add(P(geo.box, s.apron, [0, 1.0, 0.115], [0.2, 0.34, 0.012]));
  if (s.lining) torsoGroup.add(P(geo.box, s.lining, [0, 0.9, 0.12], [0.02, 0.5, 0.01]));

  // Neck, collar, scarf
  torsoGroup.add(Tube([0, 1.45, 0], [0, 1.54, 0], 0.05, 0.055, SKIN));
  if (s.collar) torsoGroup.add(P(geo.cyl, s.collar, [0, 1.47, 0], [0.075, 0.03, 0.07]));
  if (s.scarf) {
    torsoGroup.add(
      P(geo.cyl, s.scarf, [0, 1.44, 0.02], [0.09, 0.035, 0.08]),
      P(geo.box, s.scarf, [0.02, 1.35, 0.11], [0.04, 0.14, 0.02])
    );
  }
  if (s.chain) {
    for (let k = 0; k < 7; k++) {
      const t = ((-70 + k * 23) * Math.PI) / 180;
      torsoGroup.add(E(0xf5b700, [Math.sin(t) * 0.07, 1.42 - Math.cos(t) * 0.04, 0.08], [0.008, 0.008, 0.008]));
    }
  }
  if (s.tank) {
    torsoGroup.add(P(geo.box, s.tank, [0, 1.2, -0.12], [0.2, 0.28, 0.1]));
  }

  // Articulated arms (shoulder pivot at [side * shW, 1.36, 0])
  const buildArm = (side: -1 | 1): { pivot: THREE.Group; inner: THREE.Group } => {
    const sx = side * shW;
    const pivot = new THREE.Group();
    pivot.position.set(sx, 1.36, 0);
    const inner = new THREE.Group();
    inner.position.set(-sx, -1.36, 0);
    pivot.add(inner);

    inner.add(E(sleeve, [sx, 1.36, 0], [0.058, 0.058, 0.058]));
    inner.add(Tube([sx, 1.36, 0], [side * (shW + 0.02), 1.1, 0.01], 0.056, 0.045, sleeve));
    inner.add(
      Tube(
        [side * (shW + 0.02), 1.1, 0.01],
        [side * (shW + 0.035), 0.86, 0.02],
        0.045,
        0.033,
        s.shortSleeve ? SKIN : sleeve
      )
    );
    if (s.cuffs) inner.add(P(geo.cyl, s.cuffs, [side * (shW + 0.035), 0.9, 0.02], [0.05, 0.02, 0.05]));
    if (s.wrist) inner.add(P(geo.cyl, s.wrist, [side * (shW + 0.035), 0.92, 0.02], [0.048, 0.018, 0.048]));
    const hx = side * (shW + 0.04);
    inner.add(E(glove, [hx, 0.8, 0.03], [0.038, 0.055, 0.026]));
    for (const k of [-0.012, 0, 0.012]) {
      inner.add(Tube([hx + k, 0.77, 0.03], [hx + k, 0.72, 0.035], 0.011, 0.01, glove));
    }
    return { pivot, inner };
  };
  const armLA = buildArm(-1);
  const armRA = buildArm(1);
  torsoGroup.add(armLA.pivot, armRA.pivot);

  // Articulated head (neck pivot at y = 1.50)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.5, 0);
  const headInner = new THREE.Group();
  headInner.position.set(0, -1.5, 0);
  headGroup.add(headInner);
  torsoGroup.add(headGroup);

  headInner.add(E(SKIN, [0, 1.6, 0], [0.09, 0.115, 0.1]));
  headInner.add(E(SKIN, [0, 1.53, 0.012], [F ? 0.07 : 0.082, 0.045, 0.08]));
  for (const side of [-1, 1]) {
    headInner.add(E(SKIN, [side * 0.09, 1.6, 0], [0.012, 0.026, 0.018]));
  }
  if (s.sunglasses) {
    for (const side of [-1, 1]) {
      headInner.add(
        E(0x0b0d12, [side * 0.034, 1.61, 0.105], [0.036, 0.024, 0.012], { roughness: 0.1, metalness: 0.3 })
      );
    }
  } else {
    for (const side of [-1, 1]) {
      headInner.add(E(0xffffff, [side * 0.034, 1.61, 0.096], [0.022, 0.012, 0.006]));
      headInner.add(E(s.eye ?? 0x2a1d16, [side * 0.034, 1.61, 0.1], [0.011, 0.011, 0.004]));
      headInner.add(E(0xffffff, [side * 0.038, 1.616, 0.104], [0.003, 0.003, 0.002]));
      headInner.add(
        P(
          geo.box,
          s.hair?.color ?? 0x2a1a12,
          [side * 0.034, 1.65, 0.098],
          [0.034, 0.006, 0.008],
          [0, 0, side * 0.08]
        )
      );
      if (F) headInner.add(P(geo.box, 0x111111, [side * 0.034, 1.628, 0.098], [0.03, 0.003, 0.005]));
    }
  }
  headInner.add(E(SKIN, [0, 1.585, 0.1], [0.012, 0.028, 0.016]));
  headInner.add(E(F ? 0xc9606a : 0xa86a5a, [0, 1.535, 0.09], [0.024, 0.008, 0.012]));

  if (s.hair) addHair(headInner, s.hair);
  addHeadwear(headInner, s);

  if (s.glasses) {
    for (const side of [-1, 1]) {
      headInner.add(P(geo.torus, 0x2a2a30, [side * 0.034, 1.61, 0.107], [0.032, 0.032, 0.005]));
    }
    headInner.add(P(geo.box, 0x2a2a30, [0, 1.61, 0.107], [0.02, 0.004, 0.004]));
  }
  if (s.headset) {
    const hc = s.headsetColor ?? 0x17181e;
    headInner.add(
      E(hc, [-0.1, 1.6, 0], [0.03, 0.045, 0.035]),
      E(hc, [0.1, 1.6, 0], [0.03, 0.045, 0.035]),
      P(geo.torus, hc, [0, 1.67, 0], [0.11, 0.11, 0.008], [Math.PI / 2, 0, 0]),
      Tube([0.1, 1.58, 0.02], [0.08, 1.5, 0.11], 0.006, 0.006, 0x17181e)
    );
  }

  // Props (attached to matching arm or torso so they animate cleanly)
  const p = s.prop;
  const pc = s.propColor ?? 0xf5b700;
  const rhInner = armRA.inner;
  const lhInner = armLA.inner;
  let carryBox: THREE.Mesh | null = null;

  if (p === 'mic') {
    rhInner.add(
      Tube([RH, 0.8, 0.04], [RH + 0.02, 1.02, 0.07], 0.008, 0.008, 0x17181e),
      E(pc, [RH + 0.02, 1.07, 0.075], [0.024, 0.028, 0.024])
    );
  } else if (p === 'guitar') {
    rhInner.add(
      E(pc, [0.38, 0.8, 0.14], [0.11, 0.13, 0.04]),
      Tube([0.38, 0.9, 0.14], [0.38, 1.22, 0.14], 0.012, 0.01, 0x6b4a2b),
      P(geo.box, 0x1a1a1a, [0.38, 1.24, 0.14], [0.03, 0.06, 0.02])
    );
  } else if (p === 'trophy') {
    rhInner.add(
      P(geo.cyl, 0x17181e, [RH, 0.84, 0.06], [0.05, 0.02, 0.05]),
      P(geo.cyl, pc, [RH, 0.96, 0.06], [0.012, 0.1, 0.012]),
      E(pc, [RH, 1.08, 0.06], [0.045, 0.05, 0.045])
    );
  } else if (p === 'clapper') {
    lhInner.add(
      P(geo.box, 0x17181e, [-0.36, 0.9, 0.14], [0.2, 0.14, 0.02]),
      P(geo.box, 0xffffff, [-0.36, 0.93, 0.15], [0.2, 0.03, 0.01])
    );
  } else if (p === 'wand') {
    rhInner.add(
      Tube([RH, 0.8, 0.04], [RH + 0.06, 1.14, 0.08], 0.007, 0.006, pc),
      E(0x33e6ff, [RH + 0.06, 1.16, 0.08], [0.02, 0.02, 0.02])
    );
  } else if (p === 'whisk') {
    rhInner.add(
      Tube([RH, 0.8, 0.04], [RH, 1.06, 0.06], 0.011, 0.01, 0x9b6b43),
      E(pc, [RH, 1.12, 0.06], [0.03, 0.045, 0.03])
    );
  } else if (p === 'sketchpad') {
    lhInner.add(
      P(geo.box, pc, [-0.34, 0.9, 0.135], [0.17, 0.21, 0.01]),
      P(geo.box, 0xffe9a8, [-0.34, 0.9, 0.145], [0.16, 0.2, 0.01])
    );
  } else if (p === 'phone') {
    rhInner.add(
      P(geo.box, 0x17181e, [RH + 0.02, 0.86, 0.09], [0.05, 0.09, 0.01]),
      P(geo.box, 0x33e6ff, [RH + 0.02, 0.86, 0.097], [0.042, 0.08, 0.005])
    );
  } else if (p === 'coffee') {
    // Fixed position vs scale bug from source HTML
    rhInner.add(Lathe('coffee', COFFEE_PROFILE, pc, [1, 1, 1], { roughness: 0.45 }, [RH, 0.8, 0.07]));
  } else if (p === 'book') {
    rhInner.add(
      P(geo.box, pc, [RH, 0.86, 0.09], [0.12, 0.04, 0.09]),
      P(geo.box, 0xffffff, [RH, 0.86, 0.1], [0.11, 0.032, 0.085])
    );
  } else if (p === 'brush') {
    rhInner.add(
      Tube([RH, 0.8, 0.04], [RH + 0.03, 1.04, 0.07], 0.008, 0.008, 0x8b5a2b),
      E(pc, [RH + 0.03, 1.07, 0.075], [0.02, 0.03, 0.02])
    );
  } else if (p === 'flask') {
    // Fixed position vs scale bug from source HTML
    rhInner.add(
      Lathe('flask', FLASK_PROFILE, 0xdff3ff, [1, 1, 1], { roughness: 0.1, metalness: 0 }, [RH, 0.8, 0.07]),
      P(geo.cyl, pc, [RH, 0.84, 0.07], [0.034, 0.028, 0.034])
    );
  } else if (p === 'camera') {
    rhInner.add(
      P(geo.box, 0x2e3238, [RH + 0.02, 0.88, 0.09], [0.1, 0.07, 0.06]),
      E(0x3f96dc, [RH + 0.02, 0.88, 0.125], [0.03, 0.03, 0.02])
    );
  } else if (p === 'box') {
    carryBox = P(geo.box, pc, [-0.34, 0.82, 0.12], [0.22, 0.18, 0.18]);
    lhInner.add(
      carryBox,
      P(geo.box, 0xf5e6c8, [-0.34, 0.82, 0.212], [0.04, 0.18, 0.005])
    );
  } else if (p === 'telescope') {
    rhInner.add(
      Tube([RH, 0.8, 0.04], [RH + 0.1, 1.0, 0.12], 0.02, 0.03, pc),
      Tube([RH + 0.1, 1.0, 0.12], [RH + 0.14, 1.05, 0.14], 0.03, 0.03, 0x17181e)
    );
  } else if (p === 'king') {
    rhInner.add(
      Lathe('king', KING, pc, [1, 1, 1], { roughness: 0.3, metalness: 0.4 }, [RH, 0.84, 0.08]),
      P(geo.box, pc, [RH, 0.99, 0.08], [0.01, 0.05, 0.01]),
      P(geo.box, pc, [RH, 1.0, 0.08], [0.04, 0.01, 0.01])
    );
  }

  let flyer: THREE.Mesh | null = null;
  if (options?.showFlyer) {
    flyer = P(geo.box, 0xf472b6, [RH, 0.82, 0.12], [0.14, 0.014, 0.18]);
    rhInner.add(flyer);
  }

  root.scale.setScalar(options?.scale ?? 1.18);

  return {
    root,
    torsoGroup,
    headGroup,
    legL,
    legR,
    armL: armLA.pivot,
    armR: armRA.pivot,
    carryBox,
    broom: null,
    flyer,
    archetype,
    isVip: archetype === 'smooth_pop_idol' || archetype === 'smooth_astronaut' || archetype === 'smooth_race_driver',
    isAlien: false,
    currentMood: 'neutral',
    blinkTimer: 1.5 + Math.random() * 3,
    bobPhase: Math.random() * Math.PI * 2,
  };
}
