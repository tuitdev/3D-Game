import * as THREE from 'three';
import {
  BuildingId,
  PlayerShopSettings,
  ShopDecorId,
  ShopThemeId,
} from '../types/vending';

export type HomeStyleKind = 'apartment' | 'studio' | 'duplex' | 'loft' | 'townhouse' | 'villa';

export interface HomeInteriorTheme {
  id: BuildingId;
  name: string;
  tierLabel: string;
  qualityStars: 1 | 2 | 3 | 4 | 5;
  styleKind: HomeStyleKind;
  description: string;
  originX: number; // World X center for accessible interior showroom
  originZ: number; // World Z center (behind back shop wall, isolated & spacious)
  roomW: number;
  roomD: number;
  floorColor: number;
  floorTileAccent: number;
  wallColor: number;
  accentWallColor: number;
  rugColor: number;
  bedColor: number;
  sofaColor: number;
  woodColor: number;
  kitchenColor: number;
  bathColor: number;
  lampColor: number;
  accentHex: string;
  decorNote: string;
  hasFireplace?: boolean;
  hasKitchenIsland?: boolean;
  hasCanopyBed?: boolean;
  hasExtraBed?: boolean;
  hasEasel?: boolean;
  hasPiano?: boolean;
  hasArcadeMini?: boolean;
  hasDeskPc?: boolean;
  hasTrophyCase?: boolean;
  hasGuitarStand?: boolean;
  hasChessTable?: boolean;
}

export interface HomeSlotAnchor {
  x: number;
  z: number;
  rotY: number;
}

export interface HomeInteriorAnchor {
  theme: HomeInteriorTheme;
  entryPos: [number, number];
  exitDoorPos: [number, number];
  bedSlots: HomeSlotAnchor[];
  daySlots: HomeSlotAnchor[];
}

export interface HomeInteriorsHandle {
  anchorsByHome: Partial<Record<BuildingId, HomeInteriorAnchor>>;
  dispose: () => void;
}

// Each home has its own real 3D furnished interior positioned in a calm row at z = -34
// completely separated from the city avenue & shop walls so cameras never clip.
export const HOME_INTERIORS: Record<string, HomeInteriorTheme> = {
  home_maple: {
    id: 'home_maple',
    name: 'Maple House',
    tierLabel: 'Cozy Apartment',
    qualityStars: 2,
    styleKind: 'apartment',
    description: 'Warm cedar apartment with terracotta rug, sunlit kitchen & chess nook.',
    originX: -50,
    originZ: -34,
    roomW: 14,
    roomD: 11,
    floorColor: 0x6c4f3d,
    floorTileAccent: 0x563c2c,
    wallColor: 0xe6d5c3,
    accentWallColor: 0xb94a3e,
    rugColor: 0xc2593f,
    bedColor: 0x9c3d3d,
    sofaColor: 0x556b4e,
    woodColor: 0x7c5333,
    kitchenColor: 0xdfd3c3,
    bathColor: 0xd9e8ec,
    lampColor: 0xfde68a,
    accentHex: '#fca5a5',
    decorNote: 'Bookshelf, chess table, potted monstera & sunrise canvas',
    hasChessTable: true,
    hasDeskPc: true,
  },
  home_oak: {
    id: 'home_oak',
    name: 'Oak Flats',
    tierLabel: 'Simple Studio',
    qualityStars: 1,
    styleKind: 'studio',
    description: 'Compact birch studio featuring a music corner, futon lounge & kitchenette.',
    originX: -30,
    originZ: -34,
    roomW: 14,
    roomD: 11,
    floorColor: 0xb89c78,
    floorTileAccent: 0xa18460,
    wallColor: 0xdcd7cf,
    accentWallColor: 0xd97706,
    rugColor: 0xd4a017,
    bedColor: 0x3b82f6,
    sofaColor: 0x3f3f46,
    woodColor: 0x8b6b46,
    kitchenColor: 0x374151,
    bathColor: 0xe2e8f0,
    lampColor: 0xfef08a,
    accentHex: '#fcd34d',
    decorNote: 'Guitar stand, vinyl shelves, work desk & mustard rug',
    hasGuitarStand: true,
    hasDeskPc: true,
  },
  home_pine: {
    id: 'home_pine',
    name: 'Pine Duplex',
    tierLabel: 'Family Duplex',
    qualityStars: 3,
    styleKind: 'duplex',
    description: 'Airy sage-green duplex with twin beds, dining table for four & full kitchen.',
    originX: -10,
    originZ: -34,
    roomW: 14,
    roomD: 11,
    floorColor: 0x8a6d4b,
    floorTileAccent: 0x73583b,
    wallColor: 0xd5e3d8,
    accentWallColor: 0x059669,
    rugColor: 0x0f766e,
    bedColor: 0x10b981,
    sofaColor: 0x155e75,
    woodColor: 0x6b4f35,
    kitchenColor: 0xf3f4f6,
    bathColor: 0xcffafe,
    lampColor: 0xfef3c7,
    accentHex: '#6ee7b7',
    decorNote: 'Twin beds, trophy shelf, ferns & family dining set',
    hasExtraBed: true,
    hasTrophyCase: true,
  },
  home_cedar: {
    id: 'home_cedar',
    name: 'Cedar Lofts',
    tierLabel: 'Modern Loft',
    qualityStars: 4,
    styleKind: 'loft',
    description: 'Sleek industrial slate loft with skyline windows, wide TV & arcade cabinet.',
    originX: 10,
    originZ: -34,
    roomW: 14,
    roomD: 11,
    floorColor: 0x334155,
    floorTileAccent: 0x263244,
    wallColor: 0x1e293b,
    accentWallColor: 0x0284c7,
    rugColor: 0x0ea5e9,
    bedColor: 0x1e40af,
    sofaColor: 0x475569,
    woodColor: 0x4b5563,
    kitchenColor: 0x1f2937,
    bathColor: 0xbae6fd,
    lampColor: 0x7dd3fc,
    accentHex: '#7dd3fc',
    decorNote: 'Mini arcade cabinet, neon poster, steel kitchen & PC rig',
    hasArcadeMini: true,
    hasDeskPc: true,
  },
  home_birch: {
    id: 'home_birch',
    name: 'Birch Court',
    tierLabel: 'Artist Townhouse',
    qualityStars: 4,
    styleKind: 'townhouse',
    description: 'Creative lavender townhouse with studio easel, plush velvet sofa & gallery wall.',
    originX: 30,
    originZ: -34,
    roomW: 14,
    roomD: 11,
    floorColor: 0xc4a98c,
    floorTileAccent: 0xad9174,
    wallColor: 0xede9fe,
    accentWallColor: 0x7c3aed,
    rugColor: 0x9333ea,
    bedColor: 0xec4899,
    sofaColor: 0x6d28d9,
    woodColor: 0x926e53,
    kitchenColor: 0xfaf5ff,
    bathColor: 0xf3e8ff,
    lampColor: 0xf5d0fe,
    accentHex: '#c4b5fd',
    decorNote: 'Painter easel, guitar stand, framed art & floral curtains',
    hasEasel: true,
    hasGuitarStand: true,
  },
  home_elm: {
    id: 'home_elm',
    name: 'Elm Residence',
    tierLabel: 'Luxury Villa',
    qualityStars: 5,
    styleKind: 'villa',
    description: 'Marble villa with canopy king bed, grand piano, fireplace & kitchen island.',
    originX: 50,
    originZ: -34,
    roomW: 15,
    roomD: 12,
    floorColor: 0xe2e8f0,
    floorTileAccent: 0xcbd5e1,
    wallColor: 0xf8fafc,
    accentWallColor: 0x1e293b,
    rugColor: 0xd97706,
    bedColor: 0x065f46,
    sofaColor: 0x1e293b,
    woodColor: 0x451a03,
    kitchenColor: 0xf1f5f9,
    bathColor: 0xecfeff,
    lampColor: 0xfde68a,
    accentHex: '#fde68a',
    decorNote: 'Canopy bed, fireplace, grand piano, marble island & trophy case',
    hasFireplace: true,
    hasKitchenIsland: true,
    hasCanopyBed: true,
    hasPiano: true,
    hasTrophyCase: true,
  },
};

export const HOME_INTERIOR_LIST: HomeInteriorTheme[] = [
  HOME_INTERIORS.home_maple,
  HOME_INTERIORS.home_oak,
  HOME_INTERIORS.home_pine,
  HOME_INTERIORS.home_cedar,
  HOME_INTERIORS.home_birch,
  HOME_INTERIORS.home_elm,
];

export function getHomeInterior(id: BuildingId | null | undefined): HomeInteriorTheme | null {
  if (!id) return null;
  return HOME_INTERIORS[id] ?? null;
}

// =====================================================
// Player Shop Interior Themes & Customizable Decor
// =====================================================
export interface ShopThemeSpec {
  id: ShopThemeId;
  name: string;
  swatchHex: string;
  floorTint: number;
  wallTint: number;
  awningColor: number;
  matColor: number;
  headerColor: number;
  accentHex: string;
}

export const SHOP_THEMES: ShopThemeSpec[] = [
  {
    id: 'cyber_slate',
    name: 'Cyber Slate',
    swatchHex: '#38bdf8',
    floorTint: 0xffffff,
    wallTint: 0xffffff,
    awningColor: 0x0284c7,
    matColor: 0x0f172a,
    headerColor: 0x0f172a,
    accentHex: '#38bdf8',
  },
  {
    id: 'warm_oak',
    name: 'Warm Oak',
    swatchHex: '#d97706',
    floorTint: 0xf5d6b4,
    wallTint: 0xfff3e0,
    awningColor: 0xb45309,
    matColor: 0x451a03,
    headerColor: 0x451a03,
    accentHex: '#fbbf24',
  },
  {
    id: 'pastel_mint',
    name: 'Mint Café',
    swatchHex: '#34d399',
    floorTint: 0xdffaf0,
    wallTint: 0xe6fcf5,
    awningColor: 0x059669,
    matColor: 0x064e3b,
    headerColor: 0x064e3b,
    accentHex: '#4ade80',
  },
  {
    id: 'obsidian_gold',
    name: 'Obsidian Gold',
    swatchHex: '#eab308',
    floorTint: 0x52525b,
    wallTint: 0x27272a,
    awningColor: 0xca8a04,
    matColor: 0x18181b,
    headerColor: 0x09090b,
    accentHex: '#facc15',
  },
  {
    id: 'studio_white',
    name: 'Studio White',
    swatchHex: '#e2e8f0',
    floorTint: 0xf8fafc,
    wallTint: 0xf1f5f9,
    awningColor: 0x4f46e5,
    matColor: 0x1e293b,
    headerColor: 0x1e293b,
    accentHex: '#818cf8',
  },
];

export interface ShopDecorCatalogItem {
  id: ShopDecorId;
  name: string;
  category: 'display' | 'decor' | 'lighting' | 'furniture';
  description: string;
  accentHex: string;
}

export const SHOP_DECOR_CATALOG: ShopDecorCatalogItem[] = [
  { id: 'neon_sign', name: 'Neon Wall Sign', category: 'lighting', description: 'Glowing back-wall storefront sign', accentHex: '#38bdf8' },
  { id: 'tall_plants', name: 'Corner Palms', category: 'decor', description: 'Fresh indoor planters framing the shop', accentHex: '#4ade80' },
  { id: 'velvet_rug', name: 'Lounge Carpet', category: 'decor', description: 'Woven centerpiece rug by the queue', accentHex: '#f472b6' },
  { id: 'snack_rack', name: 'Snack Shelf Rack', category: 'display', description: 'Stocked impulse-buy display shelving', accentHex: '#fbbf24' },
  { id: 'display_table', name: 'Promo Display Table', category: 'display', description: 'Featured drinks & plushies table', accentHex: '#fb923c' },
  { id: 'coffee_cart', name: 'Espresso Bar Cart', category: 'furniture', description: 'Mini cafe counter for shoppers', accentHex: '#a78bfa' },
  { id: 'mini_arcade', name: 'Retro Mini Arcade', category: 'furniture', description: 'Glowing upright cabinet by side wall', accentHex: '#c084fc' },
  { id: 'gallery_art', name: 'Framed Wall Art', category: 'decor', description: 'Curated modern posters on walls', accentHex: '#60a5fa' },
  { id: 'pendant_lights', name: 'Pendant Lamps', category: 'lighting', description: 'Warm hanging lights over center floor', accentHex: '#fde68a' },
];

export const DEFAULT_PLAYER_SHOP_SETTINGS: PlayerShopSettings = {
  scheduleMode: 'auto',
  openHour: 7,
  closeHour: 23,
  themeId: 'cyber_slate',
  decorLayout: {
    neon_sign: { enabled: true, offsetX: 0, rotY: 0 },
    tall_plants: { enabled: true, offsetX: 0, rotY: 0 },
    velvet_rug: { enabled: true, offsetX: 0, rotY: 0 },
    snack_rack: { enabled: true, offsetX: 0, rotY: 0 },
    display_table: { enabled: false, offsetX: 0, rotY: 0 },
    coffee_cart: { enabled: false, offsetX: 0, rotY: 0 },
    mini_arcade: { enabled: false, offsetX: 0, rotY: 0 },
    gallery_art: { enabled: true, offsetX: 0, rotY: 0 },
    pendant_lights: { enabled: true, offsetX: 0, rotY: 0 },
  },
};

// =====================================================
// 3D Home Interior Builder
// =====================================================
export function buildHomeInteriors(
  scene: THREE.Scene,
  _anisotropy = 1
): HomeInteriorsHandle {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'home_interiors_root';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const anchorsByHome: Partial<Record<BuildingId, HomeInteriorAnchor>> = {};

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  for (const theme of HOME_INTERIOR_LIST) {
    const homeGroup = new THREE.Group();
    homeGroup.position.set(theme.originX, 0, theme.originZ);

    const wallH = 3.6;
    const wallT = 0.28;
    const halfW = theme.roomW / 2;
    const halfD = theme.roomD / 2;

    const floorMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.floorColor, roughness: 0.72 }));
    const wallMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.wallColor, roughness: 0.85 }));
    const accentWallMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.accentWallColor, roughness: 0.75 }));
    const woodMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.woodColor, roughness: 0.6 }));
    const rugMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.rugColor, roughness: 0.92 }));
    const bedMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.bedColor, roughness: 0.82 }));
    const sofaMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.sofaColor, roughness: 0.78 }));
    const kitchenMat = trackMat(new THREE.MeshStandardMaterial({ color: theme.kitchenColor, roughness: 0.45 }));
    const lampMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: theme.lampColor,
        emissive: theme.lampColor,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      })
    );

    // Floor & rug
    const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(theme.roomW, 0.2, theme.roomD)), floorMat);
    floor.position.y = -0.1;
    floor.receiveShadow = true;
    homeGroup.add(floor);

    const rug = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.4, 0.04, 3.1)), rugMat);
    rug.position.set(0, 0.02, 0.4);
    homeGroup.add(rug);

    // Back, left, right walls
    const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(theme.roomW, wallH, wallT)), accentWallMat);
    backWall.position.set(0, wallH / 2, -halfD);
    homeGroup.add(backWall);

    const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, wallH, theme.roomD)), wallMat);
    leftWall.position.set(-halfW, wallH / 2, 0);
    homeGroup.add(leftWall);

    const rightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(wallT, wallH, theme.roomD)), wallMat);
    rightWall.position.set(halfW, wallH / 2, 0);
    homeGroup.add(rightWall);

    // Exit door marker on front edge
    const doorFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 2.3, 0.16)), woodMat);
    doorFrame.position.set(0, 1.15, halfD - 0.1);
    doorFrame.userData.interactive = 'home';
    doorFrame.userData.homeExitId = theme.id;
    homeGroup.add(doorFrame);

    // Primary bed (back-left)
    const bedFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.42, 2.6)), woodMat);
    bedFrame.position.set(-halfW + 2.1, 0.21, -halfD + 2.2);
    homeGroup.add(bedFrame);

    const mattress = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.28, 2.35)), bedMat);
    mattress.position.set(-halfW + 2.1, 0.52, -halfD + 2.25);
    homeGroup.add(mattress);

    if (theme.hasCanopyBed) {
      const canopy = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.3, 0.12, 2.8)), woodMat);
      canopy.position.set(-halfW + 2.1, 2.55, -halfD + 2.2);
      homeGroup.add(canopy);
    }

    const bedSlots: HomeSlotAnchor[] = [
      { x: theme.originX - halfW + 2.1, z: theme.originZ - halfD + 2.2, rotY: 0 },
    ];

    if (theme.hasExtraBed) {
      const extraBed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.6, 0.45, 2.2)), bedMat);
      extraBed.position.set(-halfW + 4.5, 0.22, -halfD + 2.0);
      homeGroup.add(extraBed);
      bedSlots.push({ x: theme.originX - halfW + 4.5, z: theme.originZ - halfD + 2.0, rotY: 0 });
    }

    // Sofa (center-right)
    const sofa = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.8, 0.72, 1.05)), sofaMat);
    sofa.position.set(1.6, 0.36, -0.8);
    homeGroup.add(sofa);

    // Kitchen counter (back-right)
    const counter = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.95, 1.0)), kitchenMat);
    counter.position.set(halfW - 2.3, 0.475, -halfD + 1.4);
    homeGroup.add(counter);

    if (theme.hasKitchenIsland) {
      const island = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.4, 0.95, 1.1)), kitchenMat);
      island.position.set(halfW - 2.5, 0.475, 1.2);
      homeGroup.add(island);
    }

    if (theme.hasFireplace) {
      const hearth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 1.4, 0.6)), woodMat);
      hearth.position.set(0, 0.7, -halfD + 0.45);
      homeGroup.add(hearth);
    }

    // Warm ceiling lamp
    const lamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 12, 10)), lampMat);
    lamp.position.set(0, wallH - 0.35, 0);
    homeGroup.add(lamp);

    const daySlots: HomeSlotAnchor[] = [
      { x: theme.originX + 1.6, z: theme.originZ + 0.6, rotY: Math.PI },
      { x: theme.originX - 1.8, z: theme.originZ + 1.8, rotY: 0.4 },
      { x: theme.originX + halfW - 2.3, z: theme.originZ - halfD + 2.8, rotY: 0 },
    ];

    anchorsByHome[theme.id] = {
      theme,
      entryPos: [theme.originX, theme.originZ + halfD - 1.5],
      exitDoorPos: [theme.originX, theme.originZ + halfD - 0.4],
      bedSlots,
      daySlots,
    };

    rootGroup.add(homeGroup);
  }

  scene.add(rootGroup);

  return {
    anchorsByHome,
    dispose: () => {
      scene.remove(rootGroup);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
