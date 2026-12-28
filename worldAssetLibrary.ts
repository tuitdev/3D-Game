import { BLUEPRINT_CATALOG } from '../simulation/hybridSandbox';
import { adminRegistry } from '../simulation/adminRegistry';
import {
  WorldAssetCategory,
  WorldAssetDefinition,
} from '../types/vending';

export const ASSET_CATEGORY_META: Record<
  WorldAssetCategory,
  { label: string; shortLabel: string; accentHex: string; description: string }
> = {
  buildings: {
    label: 'Buildings & Structures',
    shortLabel: 'Buildings',
    accentHex: '#38bdf8',
    description: 'Constructible townhouses, apartments, shops, clinics, offices, and pavilions.',
  },
  vehicles: {
    label: 'Vehicles & Transit',
    shortLabel: 'Vehicles',
    accentHex: '#f59e0b',
    description: 'Drivable & parked cars, taxis, city buses, delivery vans, trucks, and police cruisers.',
  },
  vegetation: {
    label: 'Vegetation & Parks',
    shortLabel: 'Vegetation',
    accentHex: '#4ade80',
    description: 'Oak trees, cypress pines, trimmed hedges, flowerbed planters, and grass turf tiles.',
  },
  infrastructure: {
    label: 'Roads, Paths & Barriers',
    shortLabel: 'Infrastructure',
    accentHex: '#94a3b8',
    description: 'Asphalt lanes, zebra crosswalks, sidewalks, fences, guardrails, street lamps & signals.',
  },
  decorations: {
    label: 'Street Furniture & Props',
    shortLabel: 'Decorations',
    accentHex: '#c084fc',
    description: 'Stone fountains, park benches, litter bins, plaza signposts, playgrounds, and billboards.',
  },
  furniture: {
    label: 'Exterior & Shop Furniture',
    shortLabel: 'Furniture',
    accentHex: '#fb7185',
    description: 'Bistro table sets, pergolas, vending kiosks, shop counters, and cargo crate stacks.',
  },
};

export const ALL_ASSET_CATEGORIES: WorldAssetCategory[] = [
  'buildings',
  'vehicles',
  'vegetation',
  'infrastructure',
  'decorations',
  'furniture',
];

const CORE_WORLD_ASSETS: WorldAssetDefinition[] = [
  // --- BUILDINGS (Additional customizable architectural presets) ---
  {
    id: 'bldg_gazebo_pavilion',
    name: 'Park Gazebo Pavilion',
    category: 'buildings',
    subcategory: 'Pavilion',
    description: 'Open-air stone & timber pavilion for plazas and recreation gardens.',
    defaultSize: [6, 4.4, 6],
    defaultColor: 0xe2d5be,
    accentColor: 0x0f766e,
    materialPreset: 'limestone',
    colliderKind: 'building',
    costCents: 1800000,
    buildingKind: 'recreation',
    roofStyle: 'dome',
    floors: 1,
    interiorCategory: 'none',
    desiredStaff: 0,
    residentialCapacity: 0,
    tags: ['park', 'pavilion', 'recreation', 'gazebo'],
  },
  {
    id: 'bldg_corner_bistro',
    name: 'Corner Terrace Bistro',
    category: 'buildings',
    subcategory: 'Hospitality',
    description: 'Two-story European street bistro with terracotta roof and warm awning trim.',
    defaultSize: [11, 7.6, 10],
    defaultColor: 0xf4a261,
    accentColor: 0x9b2226,
    materialPreset: 'stucco',
    colliderKind: 'building',
    costCents: 4600000,
    buildingKind: 'shop',
    roofStyle: 'pitched',
    floors: 2,
    interiorCategory: 'restaurant',
    desiredStaff: 4,
    residentialCapacity: 0,
    tags: ['cafe', 'restaurant', 'bistro', 'shop'],
  },
  {
    id: 'bldg_luxury_loft',
    name: 'Grand Marble Lofts',
    category: 'buildings',
    subcategory: 'Residential',
    description: 'High-capacity residential loft block with marble cladding and slate mansard roof.',
    defaultSize: [12, 13.5, 11],
    defaultColor: 0xf1f5f9,
    accentColor: 0x334155,
    materialPreset: 'marble',
    colliderKind: 'building',
    costCents: 8500000,
    buildingKind: 'home',
    roofStyle: 'mansard',
    floors: 4,
    interiorCategory: 'home',
    desiredStaff: 0,
    residentialCapacity: 10,
    tags: ['housing', 'apartment', 'residential', 'marble'],
  },
  {
    id: 'bldg_tech_hub',
    name: 'Glass Innovation Hub',
    category: 'buildings',
    subcategory: 'Office',
    description: 'Modern steel-and-glass office building for high-paying city jobs.',
    defaultSize: [14, 15.0, 12],
    defaultColor: 0x38bdf8,
    accentColor: 0x0f172a,
    materialPreset: 'glass',
    colliderKind: 'building',
    costCents: 11200000,
    buildingKind: 'workplace',
    roofStyle: 'flat',
    floors: 5,
    interiorCategory: 'office',
    desiredStaff: 8,
    residentialCapacity: 0,
    tags: ['office', 'glass', 'workplace', 'tech'],
  },

  // --- VEHICLES ---
  {
    id: 'veh_city_sedan',
    name: 'Urban Commuter Sedan',
    category: 'vehicles',
    subcategory: 'Passenger',
    description: 'Compact 4-door city sedan; spawns as live drivable/autonomous traffic or parked car.',
    defaultSize: [3.2, 1.35, 1.65],
    defaultColor: 0x3b82f6,
    accentColor: 0xe2e8f0,
    materialPreset: 'metal',
    colliderKind: 'vehicle_parked',
    costCents: 1800000,
    vehicleKind: 'car',
    tags: ['car', 'sedan', 'commuter', 'traffic'],
  },
  {
    id: 'veh_yellow_taxi',
    name: 'Metropolis Yellow Cab',
    category: 'vehicles',
    subcategory: 'Transit',
    description: 'Official city taxi cab with illuminated roof beacon.',
    defaultSize: [3.3, 1.45, 1.68],
    defaultColor: 0xfacc15,
    accentColor: 0xfef08a,
    materialPreset: 'metal',
    colliderKind: 'vehicle_parked',
    costCents: 2200000,
    vehicleKind: 'taxi',
    tags: ['taxi', 'cab', 'transit', 'car'],
  },
  {
    id: 'veh_transit_bus',
    name: 'Municipal Articulated Bus',
    category: 'vehicles',
    subcategory: 'Public Transit',
    description: 'High-capacity sky-blue transit coach serving avenue routes.',
    defaultSize: [5.8, 2.35, 1.95],
    defaultColor: 0x0284c7,
    accentColor: 0xf8fafc,
    materialPreset: 'metal',
    colliderKind: 'vehicle_parked',
    costCents: 7500000,
    vehicleKind: 'bus',
    tags: ['bus', 'transit', 'public', 'coach'],
  },
  {
    id: 'veh_delivery_van',
    name: 'Express Supply Van',
    category: 'vehicles',
    subcategory: 'Logistics',
    description: 'High-roof cargo van used for wholesale shop & market deliveries.',
    defaultSize: [4.0, 1.95, 1.75],
    defaultColor: 0xef4444,
    accentColor: 0xf8fafc,
    materialPreset: 'metal',
    colliderKind: 'vehicle_parked',
    costCents: 3100000,
    vehicleKind: 'van',
    tags: ['van', 'delivery', 'logistics', 'supply'],
  },
  {
    id: 'veh_police_cruiser',
    name: 'Patrol Police Cruiser',
    category: 'vehicles',
    subcategory: 'Emergency',
    description: 'City police interceptor with roof lightbar for street patrol.',
    defaultSize: [3.4, 1.5, 1.7],
    defaultColor: 0x1e3a8a,
    accentColor: 0xffffff,
    materialPreset: 'metal',
    colliderKind: 'vehicle_parked',
    costCents: 3800000,
    vehicleKind: 'police',
    tags: ['police', 'patrol', 'emergency', 'service'],
  },

  // --- VEGETATION ---
  {
    id: 'veg_oak_tree',
    name: 'Broadleaf Boulevard Oak',
    category: 'vegetation',
    subcategory: 'Trees',
    description: 'Lush rounded canopy oak tree with solid trunk collider.',
    defaultSize: [2.4, 4.4, 2.4],
    defaultColor: 0x15803d,
    accentColor: 0x5c3a21,
    materialPreset: 'wood',
    colliderKind: 'tree',
    costCents: 18000,
    tags: ['tree', 'oak', 'nature', 'park'],
  },
  {
    id: 'veg_cypress_pine',
    name: 'Italian Cypress Tree',
    category: 'vegetation',
    subcategory: 'Trees',
    description: 'Tall slender Mediterranean cypress ideal for avenues and Vatican gardens.',
    defaultSize: [1.6, 5.8, 1.6],
    defaultColor: 0x166534,
    accentColor: 0x4a311c,
    materialPreset: 'wood',
    colliderKind: 'tree',
    costCents: 22000,
    tags: ['tree', 'cypress', 'pine', 'vatican'],
  },
  {
    id: 'veg_hedge_row',
    name: 'Sculpted Boxwood Hedge',
    category: 'vegetation',
    subcategory: 'Shrubs',
    description: 'Neat geometric perimeter hedge for parks, plazas, and courtyards.',
    defaultSize: [3.6, 1.15, 0.9],
    defaultColor: 0x22c55e,
    accentColor: 0x14532d,
    materialPreset: 'stucco',
    colliderKind: 'fence',
    costCents: 12000,
    tags: ['hedge', 'bush', 'shrub', 'border'],
  },
  {
    id: 'veg_flower_planter',
    name: 'Stone Flowerbed Planter',
    category: 'vegetation',
    subcategory: 'Flowers',
    description: 'Limestone planter filled with blooming seasonal flowers.',
    defaultSize: [2.4, 0.85, 1.2],
    defaultColor: 0xf43f5e,
    accentColor: 0xd6cfc2,
    materialPreset: 'limestone',
    colliderKind: 'furniture',
    costCents: 15000,
    tags: ['flowers', 'planter', 'plaza', 'garden'],
  },
  {
    id: 'veg_grass_pad',
    name: 'Manicured Lawn Tile',
    category: 'vegetation',
    subcategory: 'Turf',
    description: 'Walkable 6×6m green grass tile for building new parks anywhere.',
    defaultSize: [6.0, 0.12, 6.0],
    defaultColor: 0x265336,
    accentColor: 0x4ade80,
    materialPreset: 'stucco',
    colliderKind: 'none',
    costCents: 10000,
    tags: ['grass', 'lawn', 'turf', 'park', 'tile'],
  },

  // --- INFRASTRUCTURE ---
  {
    id: 'inf_road_segment',
    name: '2-Lane Asphalt Road',
    category: 'infrastructure',
    subcategory: 'Roads',
    description: 'Modular 8×6m asphalt street tile with center lane dashes and concrete curbs.',
    defaultSize: [8.0, 0.16, 6.4],
    defaultColor: 0x1e293b,
    accentColor: 0xfde68a,
    materialPreset: 'concrete',
    colliderKind: 'none',
    costCents: 45000,
    tags: ['road', 'asphalt', 'street', 'tile'],
  },
  {
    id: 'inf_crosswalk_tile',
    name: 'Zebra Crosswalk Tile',
    category: 'infrastructure',
    subcategory: 'Roads',
    description: 'Pedestrian striped road crossing segment.',
    defaultSize: [4.2, 0.16, 6.4],
    defaultColor: 0x1e293b,
    accentColor: 0xe2e8f0,
    materialPreset: 'concrete',
    colliderKind: 'none',
    costCents: 35000,
    tags: ['crosswalk', 'road', 'pedestrian', 'tile'],
  },
  {
    id: 'inf_sidewalk_tile',
    name: 'Granite Sidewalk Slab',
    category: 'infrastructure',
    subcategory: 'Walkways',
    description: 'Walkable 4×4m paved pedestrian sidewalk slab.',
    defaultSize: [4.0, 0.18, 4.0],
    defaultColor: 0x64748b,
    accentColor: 0x94a3b8,
    materialPreset: 'limestone',
    colliderKind: 'none',
    costCents: 20000,
    tags: ['sidewalk', 'pavement', 'walkway', 'tile'],
  },
  {
    id: 'inf_wooden_fence',
    name: 'Timber Perimeter Fence',
    category: 'infrastructure',
    subcategory: 'Fencing',
    description: 'Post-and-rail wooden fence segment with solid collision.',
    defaultSize: [3.6, 1.15, 0.28],
    defaultColor: 0x7c4a26,
    accentColor: 0x451a03,
    materialPreset: 'wood',
    colliderKind: 'fence',
    costCents: 9000,
    tags: ['fence', 'wood', 'barrier'],
  },
  {
    id: 'inf_concrete_barrier',
    name: 'Jersey Traffic Barrier',
    category: 'infrastructure',
    subcategory: 'Barriers',
    description: 'Heavy sloped concrete roadblock with hazard stripe trim.',
    defaultSize: [3.2, 1.0, 0.72],
    defaultColor: 0xcbd5e1,
    accentColor: 0xf59e0b,
    materialPreset: 'concrete',
    colliderKind: 'wall',
    costCents: 14000,
    tags: ['barrier', 'roadblock', 'safety', 'concrete'],
  },
  {
    id: 'inf_street_lamp',
    name: 'Dual Avenue Streetlamp',
    category: 'infrastructure',
    subcategory: 'Lighting',
    description: 'Cast-iron double luminaire pole with warm glowing globes.',
    defaultSize: [1.4, 4.6, 0.6],
    defaultColor: 0x1e293b,
    accentColor: 0xfef08a,
    materialPreset: 'metal',
    colliderKind: 'lamp',
    costCents: 28000,
    tags: ['lamp', 'light', 'street', 'pole'],
  },
  {
    id: 'inf_traffic_signal',
    name: 'Intersection Traffic Light',
    category: 'infrastructure',
    subcategory: 'Signals',
    description: 'Cantilevered 3-aspect traffic signal pole for road junctions.',
    defaultSize: [1.2, 5.2, 0.9],
    defaultColor: 0x334155,
    accentColor: 0x22c55e,
    materialPreset: 'metal',
    colliderKind: 'lamp',
    costCents: 65000,
    tags: ['traffic', 'signal', 'light', 'junction'],
  },

  // --- DECORATIONS ---
  {
    id: 'dec_stone_fountain',
    name: 'Tiered Plaza Fountain',
    category: 'decorations',
    subcategory: 'Monuments',
    description: 'Classical sculpted marble water fountain centerpiece.',
    defaultSize: [4.2, 2.7, 4.2],
    defaultColor: 0xcbd5e1,
    accentColor: 0x0ea5e9,
    materialPreset: 'marble',
    colliderKind: 'fountain',
    costCents: 340000,
    tags: ['fountain', 'plaza', 'water', 'marble'],
  },
  {
    id: 'dec_park_bench',
    name: 'Slatted Park Bench',
    category: 'decorations',
    subcategory: 'Seating',
    description: 'Timber & wrought-iron bench for parks and sidewalks.',
    defaultSize: [2.2, 0.95, 0.72],
    defaultColor: 0x92400e,
    accentColor: 0x1e293b,
    materialPreset: 'wood',
    colliderKind: 'furniture',
    costCents: 16000,
    tags: ['bench', 'seat', 'park', 'street'],
  },
  {
    id: 'dec_trash_bin',
    name: 'Municipal Waste Bin',
    category: 'decorations',
    subcategory: 'Sanitation',
    description: 'Brushed-steel street recycling & litter receptacle.',
    defaultSize: [0.68, 1.05, 0.68],
    defaultColor: 0x334155,
    accentColor: 0x10b981,
    materialPreset: 'metal',
    colliderKind: 'furniture',
    costCents: 7500,
    tags: ['bin', 'trash', 'sanitation', 'street'],
  },
  {
    id: 'dec_wayfinding_sign',
    name: 'District Wayfinding Signpost',
    category: 'decorations',
    subcategory: 'Signage',
    description: 'Illuminated city directory pylon with directional blades.',
    defaultSize: [1.1, 2.9, 0.45],
    defaultColor: 0x0f172a,
    accentColor: 0x38bdf8,
    materialPreset: 'metal',
    colliderKind: 'lamp',
    costCents: 24000,
    tags: ['sign', 'wayfinding', 'post', 'directory'],
  },
  {
    id: 'dec_playground_slide',
    name: 'Park Playground Set',
    category: 'decorations',
    subcategory: 'Recreation',
    description: 'Colorful neighborhood play structure with slide and A-frame swing.',
    defaultSize: [4.2, 2.6, 2.8],
    defaultColor: 0xf59e0b,
    accentColor: 0xec4899,
    materialPreset: 'metal',
    colliderKind: 'furniture',
    costCents: 185000,
    tags: ['playground', 'park', 'swing', 'slide', 'kids'],
  },
  {
    id: 'dec_billboard_kiosk',
    name: 'Neon Media Kiosk',
    category: 'decorations',
    subcategory: 'Advertising',
    description: 'Glass-faced illuminated city display board.',
    defaultSize: [2.2, 2.8, 0.65],
    defaultColor: 0x1e293b,
    accentColor: 0xa855f7,
    materialPreset: 'glass',
    colliderKind: 'furniture',
    costCents: 95000,
    tags: ['billboard', 'kiosk', 'ad', 'neon'],
  },
  {
    id: 'dec_bollard',
    name: 'Steel Plaza Bollard',
    category: 'decorations',
    subcategory: 'Safety',
    description: 'Reflective pedestrian zone bollard post.',
    defaultSize: [0.42, 0.95, 0.42],
    defaultColor: 0x334155,
    accentColor: 0xfbbf24,
    materialPreset: 'metal',
    colliderKind: 'lamp',
    costCents: 6000,
    tags: ['bollard', 'post', 'safety', 'plaza'],
  },

  // --- FURNITURE ---
  {
    id: 'furn_bistro_set',
    name: 'Cafe Patio Table & Chairs',
    category: 'furniture',
    subcategory: 'Dining',
    description: 'Round cafe table with umbrella and two matching chairs.',
    defaultSize: [2.0, 2.3, 2.0],
    defaultColor: 0xf8fafc,
    accentColor: 0xe11d48,
    materialPreset: 'wood',
    colliderKind: 'furniture',
    costCents: 32000,
    tags: ['table', 'chairs', 'cafe', 'patio'],
  },
  {
    id: 'furn_vending_kiosk',
    name: 'Standalone Vending Kiosk',
    category: 'furniture',
    subcategory: 'Retail',
    description: 'Illuminated automated snack & drink vending kiosk.',
    defaultSize: [1.5, 2.4, 1.1],
    defaultColor: 0x2563eb,
    accentColor: 0x38bdf8,
    materialPreset: 'metal',
    colliderKind: 'furniture',
    costCents: 140000,
    tags: ['vending', 'kiosk', 'shop', 'machine'],
  },
  {
    id: 'furn_shop_counter',
    name: 'Retail Display Counter',
    category: 'furniture',
    subcategory: 'Retail',
    description: 'Oak & glass retail checkout desk for markets or plazas.',
    defaultSize: [2.6, 1.15, 0.95],
    defaultColor: 0x854d0e,
    accentColor: 0xbae6fd,
    materialPreset: 'wood',
    colliderKind: 'furniture',
    costCents: 48000,
    tags: ['counter', 'desk', 'shop', 'interior'],
  },
  {
    id: 'furn_pergola',
    name: 'Timber Shade Pergola',
    category: 'furniture',
    subcategory: 'Structures',
    description: 'Slatted wooden shade canopy over paved patio seating.',
    defaultSize: [4.2, 3.0, 3.6],
    defaultColor: 0x7c4a26,
    accentColor: 0xd6cfc2,
    materialPreset: 'wood',
    colliderKind: 'furniture',
    costCents: 120000,
    tags: ['pergola', 'patio', 'shade', 'wood'],
  },
  {
    id: 'furn_crate_stack',
    name: 'Supply Cargo Crates',
    category: 'furniture',
    subcategory: 'Storage',
    description: 'Stacked wooden shipping crates for loading docks and markets.',
    defaultSize: [1.8, 1.5, 1.6],
    defaultColor: 0xb45309,
    accentColor: 0xfde68a,
    materialPreset: 'wood',
    colliderKind: 'furniture',
    costCents: 14000,
    tags: ['crates', 'cargo', 'storage', 'warehouse'],
  },
];

function blueprintToWorldAsset(): WorldAssetDefinition[] {
  return BLUEPRINT_CATALOG.map((bp) => ({
    id: `bp_${bp.id}`,
    name: bp.name,
    category: 'buildings',
    subcategory: bp.category.charAt(0).toUpperCase() + bp.category.slice(1),
    description: bp.description,
    defaultSize: [...bp.size] as [number, number, number],
    defaultColor: bp.bodyColor,
    accentColor: bp.accentColor,
    materialPreset:
      bp.style === 'luxury_residential' || bp.style === 'vatican_monumental'
        ? 'marble'
        : bp.style === 'historic_european' || bp.style === 'industrial'
          ? 'brick'
          : bp.style === 'mediterranean'
            ? 'stucco'
            : 'concrete',
    colliderKind: 'building',
    costCents: bp.costCents,
    blueprintId: bp.id,
    buildingKind: bp.kind,
    roofStyle: bp.roofStyle,
    floors: bp.floors,
    interiorCategory: bp.interiorCategory,
    desiredStaff: bp.desiredStaff,
    residentialCapacity: bp.residentialCapacity,
    tags: [bp.category, bp.kind, bp.style, bp.roofStyle, 'blueprint'],
  }));
}

type AssetListener = (assets: WorldAssetDefinition[]) => void;

class WorldAssetRegistry {
  private assets = new Map<string, WorldAssetDefinition>();
  private listeners = new Set<AssetListener>();

  constructor() {
    [...blueprintToWorldAsset(), ...CORE_WORLD_ASSETS].forEach((a) => {
      this.assets.set(a.id, a);
    });
    this.syncAdminModuleSummary();
  }

  public getAll(): WorldAssetDefinition[] {
    return Array.from(this.assets.values());
  }

  public getById(id: string): WorldAssetDefinition | null {
    return this.assets.get(id) ?? null;
  }

  public getByCategory(category: WorldAssetCategory | 'all'): WorldAssetDefinition[] {
    const all = this.getAll();
    if (category === 'all') return all;
    return all.filter((a) => a.category === category);
  }

  public search(query: string, category: WorldAssetCategory | 'all' = 'all'): WorldAssetDefinition[] {
    const q = query.trim().toLowerCase();
    return this.getByCategory(category).filter((a) => {
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        a.subcategory.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }

  public register(asset: WorldAssetDefinition): void {
    this.assets.set(asset.id, asset);
    this.syncAdminModuleSummary();
    this.notify();
  }

  public unregister(id: string): boolean {
    const removed = this.assets.delete(id);
    if (removed) {
      this.syncAdminModuleSummary();
      this.notify();
    }
    return removed;
  }

  public loadCustomAssets(list: WorldAssetDefinition[]): void {
    // Remove previous custom assets and load persisted custom assets cleanly
    for (const [id, item] of this.assets.entries()) {
      if (item.custom) this.assets.delete(id);
    }
    list.forEach((item) => {
      this.assets.set(item.id, { ...item, custom: true });
    });
    this.syncAdminModuleSummary();
    this.notify();
  }

  public subscribe(listener: AssetListener): () => void {
    this.listeners.add(listener);
    listener(this.getAll());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const all = this.getAll();
    this.listeners.forEach((fn) => fn(all));
  }

  private syncAdminModuleSummary(): void {
    const total = this.assets.size;
    adminRegistry.register({
      id: 'core_asset_library',
      name: 'Searchable World Asset Library',
      category: 'assets',
      version: '1.0',
      description: 'Auto-synced kitbash asset browser covering buildings, vehicles, vegetation, infrastructure, decorations & furniture.',
      status: 'active',
      capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
      summaryLine: `${total} ready-to-place 3D assets across 6 categories`,
    });
  }
}

export const worldAssetRegistry = new WorldAssetRegistry();

adminRegistry.register({
  id: 'core_world_editor',
  name: '3D World Editor & Gizmo Inspector',
  category: 'world_editor',
  version: '1.0',
  description: 'In-viewport 3D TransformControls gizmos, grid snapping, multi-select, copy/paste, undo/redo, collision warnings & named world layouts.',
  status: 'active',
  capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
  summaryLine: 'Live 3D move/rotate/scale + undo/redo + layout manager',
});

adminRegistry.register({
  id: 'core_building_configurator',
  name: 'Live Building Editor & Configurator',
  category: 'buildings',
  version: '1.0',
  description: 'Edit geometry, material preset, colors, roof, schedule, staff capacity, ownership & finances across all 275+ city buildings.',
  status: 'active',
  capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
  summaryLine: 'Real-time override + collision + Three.js mesh rebuild',
});

adminRegistry.register({
  id: 'core_vehicle_manager',
  name: 'Fleet & Traffic Vehicle Manager',
  category: 'vehicles',
  version: '1.0',
  description: 'Add, customize, recolor, speed-tune, park, teleport & remove autonomous city traffic and parked vehicles.',
  status: 'active',
  capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
  summaryLine: 'Dynamic fleet creation + live SAT physics sync',
});
