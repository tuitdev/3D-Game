/**
 * Centralized Dynamic Admin Feature Registry (#18).
 *
 * Every city subsystem registers its monitoring metrics, status, warnings,
 * configurable knobs, and executable actions here so the Admin Panel
 * automatically reflects new features without rebuilding its layout.
 */

export type AdminModuleCategory =
  | 'overview'
  | 'world_editor'
  | 'hierarchy'
  | 'studio'
  | 'assets'
  | 'hybrid'
  | 'citizens'
  | 'social'
  | 'vehicles'
  | 'businesses'
  | 'economy'
  | 'employment'
  | 'buildings'
  | 'transportation'
  | 'services'
  | 'world'
  | 'collision'
  | 'debugger'
  | 'monitoring'
  | 'backup'
  | 'settings';

export interface AdminModuleDescriptor {
  id: string;
  name: string;
  category: AdminModuleCategory;
  version: string;
  description: string;
  status: 'active' | 'warning' | 'degraded' | 'disabled';
  capabilities: {
    monitor: boolean;
    configure: boolean;
    control: boolean;
    test: boolean;
    logErrors: boolean;
  };
  summaryLine?: string;
}

type RegistryListener = (modules: AdminModuleDescriptor[]) => void;

class DynamicAdminRegistry {
  private modules = new Map<string, AdminModuleDescriptor>();
  private listeners = new Set<RegistryListener>();

  public register(mod: AdminModuleDescriptor): void {
    this.modules.set(mod.id, mod);
    this.notify();
  }

  public unregister(id: string): boolean {
    const removed = this.modules.delete(id);
    if (removed) this.notify();
    return removed;
  }

  public getAll(): AdminModuleDescriptor[] {
    return Array.from(this.modules.values());
  }

  public getByCategory(category: AdminModuleCategory): AdminModuleDescriptor[] {
    return this.getAll().filter((m) => m.category === category);
  }

  public subscribe(listener: RegistryListener): () => void {
    this.listeners.add(listener);
    listener(this.getAll());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snap = this.getAll();
    this.listeners.forEach((fn) => fn(snap));
  }
}

export const adminRegistry = new DynamicAdminRegistry();

// Pre-register core integrated subsystems
adminRegistry.register({
  id: 'core_collision_v2',
  name: 'Fixed-Timestep PBD + SAT + Roof Physics',
  category: 'collision',
  version: '2.1',
  description: '60 Hz spatial-hashed crowd separation, exact SAT OBB vehicle collisions, CCD anti-tunneling, and 275-building roof/ceiling support.',
  status: 'active',
  capabilities: { monitor: true, configure: false, control: true, test: true, logErrors: true },
  summaryLine: '1,545 automated collision & roof tests',
});

adminRegistry.register({
  id: 'core_smooth_roster',
  name: '83-Character Roster & Crowd LOD',
  category: 'citizens',
  version: '1.4',
  description: '54 smooth + 14 voxel + city staff models with background economy simulation scaling up to 1,000 citizens.',
  status: 'active',
  capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
  summaryLine: 'Up to 56 active 3D rigs + full background sim',
});

adminRegistry.register({
  id: 'core_economy_loop',
  name: 'Closed-Loop Economy & Municipal Government',
  category: 'economy',
  version: '2.0',
  description: 'Employer-funded payroll, income/sales/corporate/property taxes, rent, utilities, dynamic pricing, and 60-day fiscal ledger.',
  status: 'active',
  capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
  summaryLine: 'Zero-leak closed-loop treasury tracking',
});

adminRegistry.register({
  id: 'core_supply_chain',
  name: 'Inventory & Supply Chain Network',
  category: 'businesses',
  version: '1.2',
  description: 'Daily wholesale restocking, scarcity/surplus dynamic price multipliers (0.85×–1.45×), insolvency closures & hiring waves.',
  status: 'active',
  capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
  summaryLine: 'Automated restock & dynamic retail pricing',
});

adminRegistry.register({
  id: 'core_fly_mode',
  name: 'Roof-Aware Flight & Ceiling Clamp',
  category: 'world',
  version: '1.3',
  description: 'Vertical takeoff/landing clamped to exact building roof surfaces and overhead ceiling slabs.',
  status: 'active',
  capabilities: { monitor: true, configure: false, control: true, test: true, logErrors: false },
  summaryLine: 'Exact roof landing across 275 structures',
});

adminRegistry.register({
  id: 'core_closed_loop_civilization',
  name: 'Closed-Loop Civilization & Conservation Ledger',
  category: 'economy',
  version: '1.0',
  description: 'Zero-leak recycling for rent, wholesale restocking, operating costs, living expenses, transit fares, infrastructure, and entrepreneurial reopening across multi-year economic cycles.',
  status: 'active',
  capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
  summaryLine: '100% conservation verified across 1,095 simulated days (0¢ drift)',
});

adminRegistry.register({
  id: 'core_hybrid_sandbox',
  name: 'Hybrid Playable Roles & Player Economy',
  category: 'hybrid',
  version: '1.0',
  description: '7 switchable perspectives (Citizen, Business Owner, Real Estate Investor, Entrepreneur, City Admin, Mayor, Developer), closed-loop player banking, equity investments, loans, and deep citizen interactions.',
  status: 'active',
  capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
  summaryLine: '7 switchable roles · zero-leak personal banking & business P&L',
});

adminRegistry.register({
  id: 'core_dynamic_construction',
  name: 'Dynamic 3D Construction, Roads & AI Urban Growth',
  category: 'hybrid',
  version: '1.0',
  description: 'Real-time plot placement across 8 blueprints, timed build queues, multi-floor upgrades, custom road navigation shortcuts, live WorldCollisionIndex colliders, and autonomous city expansion.',
  status: 'active',
  capabilities: { monitor: true, configure: true, control: true, test: true, logErrors: true },
  summaryLine: 'Live 3D meshes, solid colliders & AI urban development',
});
