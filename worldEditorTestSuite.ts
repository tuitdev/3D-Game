import {
  BASE_BUILDING_COUNT,
  CITY_BUILDINGS,
  CUSTOM_ROAD_LINKS,
  clearCustomBuildingDefs,
  clearCustomRoadLinks,
  getBuildingDef,
  registerCustomBuildingDef,
  registerCustomRoadLink,
  restoreMasterBuildingDefs,
} from '../data/citySimulation';
import { worldAssetRegistry } from '../data/worldAssetLibrary';
import { WorldCollisionIndex } from '../three/worldCollision';
import { adminRegistry } from './adminRegistry';
import { CitySimulation } from './citySim';

export interface WorldEditorTestResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface WorldEditorTestSuiteReport {
  timestamp: string;
  total: number;
  passed: number;
  failed: number;
  results: WorldEditorTestResult[];
}

export function runWorldEditorTestSuite(): WorldEditorTestSuiteReport {
  const results: WorldEditorTestResult[] = [];
  const check = (id: string, label: string, passed: boolean, detail: string) => {
    results.push({ id, label, passed, detail });
  };

  // Preserve active live session custom registries before running isolated simulation tests
  const prevCustomDefs = CITY_BUILDINGS.slice(BASE_BUILDING_COUNT).map((b) => ({ ...b }));
  const prevRoadLinks = CUSTOM_ROAD_LINKS.map((r) => ({ ...r }));

  try {
    // 1. Asset Library search, categories & custom preset registration
    {
      const all = worldAssetRegistry.getAll();
      const oakSearch = worldAssetRegistry.search('oak', 'vegetation');
      const cats = new Set(all.map((a) => a.category));
      const sim = new CitySimulation();
      sim.worldEditor.registerCustomAsset({
        id: 'custom_test_pavilion',
        name: 'Test Marble Column',
        category: 'decorations',
        subcategory: 'Custom',
        description: 'Automated test asset',
        defaultSize: [2, 4, 2],
        defaultColor: 0xf8fafc,
        accentColor: 0x38bdf8,
        materialPreset: 'marble',
        colliderKind: 'furniture',
        costCents: 15000,
        tags: ['test', 'column'],
      });
      const registered = worldAssetRegistry.getById('custom_test_pavilion');
      const ok = all.length >= 30 && cats.size === 6 && oakSearch.length >= 1 && Boolean(registered);
      worldAssetRegistry.unregister('custom_test_pavilion');
      check(
        'asset_library_search',
        'Asset Library covers all 6 categories, search filtering & custom presets',
        ok,
        `total=${all.length}, cats=${cats.size}, oakHits=${oakSearch.length}, customReg=${Boolean(registered)}`
      );
    }

    // 2. Object Editor place, move, rotate, scale, duplicate, delete + collision index sync
    {
      const sim = new CitySimulation();
      const col = new WorldCollisionIndex();
      const placed = sim.worldEditor.placeObjectFromAsset('dec_park_bench', 12, 11, 1, sim.hybrid);
      const id = placed.object?.id ?? '';
      if (placed.object) col.registerPlacedObject(placed.object);
      const colCountBefore = col.getColliderCount();

      const updated = sim.worldEditor.updateObject(
        id,
        { x: 16, z: 12, rotY: Math.PI / 2, scale: [1.5, 1.2, 1.5] },
        true,
        sim.hybrid
      );
      const dups = sim.worldEditor.duplicateObjects([id], 1, sim.hybrid);
      const deletedCount = sim.worldEditor.deleteObjects([id], sim.hybrid);
      if (deletedCount > 0) col.unregisterPlacedObject(id);
      const ok =
        placed.ok &&
        Boolean(updated) &&
        updated!.x === 16 &&
        updated!.scale[0] === 1.5 &&
        dups.length === 1 &&
        deletedCount === 1 &&
        sim.worldEditor.placedObjects.length === 1 &&
        colCountBefore > 0;
      check(
        'object_crud_collision',
        'Object placement, move/rotate/scale, duplicate, delete & collider sync',
        ok,
        `placed=${placed.ok}, dups=${dups.length}, deleted=${deletedCount}, remaining=${sim.worldEditor.placedObjects.length}`
      );
    }

    // 3. Locking enforcement prevents edit/delete until unlocked
    {
      const sim = new CitySimulation();
      const res = sim.worldEditor.placeObjectFromAsset('veg_oak_tree', -28, 36, 1, sim.hybrid);
      const id = res.object!.id;
      sim.worldEditor.updateObject(id, { locked: true }, false, sim.hybrid);
      sim.worldEditor.updateObject(id, { x: 99 }, false, sim.hybrid);
      const delLocked = sim.worldEditor.deleteObjects([id], sim.hybrid);
      const obj = sim.worldEditor.placedObjects.find((o) => o.id === id);
      sim.worldEditor.updateObject(id, { locked: false }, false, sim.hybrid);
      const delUnlocked = sim.worldEditor.deleteObjects([id], sim.hybrid);
      const ok = obj?.x !== 99 && delLocked === 0 && delUnlocked === 1;
      check(
        'object_locking',
        'Locked objects block transform changes and deletion until unlocked',
        ok,
        `xAfterLockedEdit=${obj?.x}, delLocked=${delLocked}, delUnlocked=${delUnlocked}`
      );
    }

    // 4. Multi-step Undo / Redo + Multi-Selection Copy / Paste
    {
      const sim = new CitySimulation();
      const p1 = sim.worldEditor.placeObjectFromAsset('inf_street_lamp', 14, 14, 1, sim.hybrid);
      const p2 = sim.worldEditor.placeObjectFromAsset('dec_trash_bin', 18, 14, 1, sim.hybrid);
      const copied = sim.worldEditor.copySelection(
        [
          { kind: 'object', id: p1.object!.id },
          { kind: 'object', id: p2.object!.id },
        ],
        []
      );
      const pasted = sim.worldEditor.pasteClipboard(24, 18, 1, sim.hybrid, sim.getBusinessFinances(), sim.society);
      const countAfterPaste = sim.worldEditor.placedObjects.length;
      const undone = sim.worldEditor.undo(sim.hybrid, sim.getBusinessFinances(), sim.day);
      const countAfterUndo = sim.worldEditor.placedObjects.length;
      const redone = sim.worldEditor.redo(sim.hybrid, sim.getBusinessFinances(), sim.day);
      const countAfterRedo = sim.worldEditor.placedObjects.length;
      const ok =
        copied === 2 &&
        pasted.length === 2 &&
        countAfterPaste === 4 &&
        Boolean(undone) &&
        countAfterUndo === 2 &&
        Boolean(redone) &&
        countAfterRedo === 4;
      check(
        'undo_redo_copypaste',
        'Multi-selection copy/paste and multi-step Undo/Redo restore exact state',
        ok,
        `copied=${copied}, pasted=${pasted.length}, paste=${countAfterPaste}, undo=${countAfterUndo}, redo=${countAfterRedo}`
      );
    }

    // 5. Overlap & road encroachment validation + snapping
    {
      const sim = new CitySimulation();
      const snapped = sim.worldEditor.snapCoord(14.37);
      const angleSnapped = Math.round((sim.worldEditor.snapAngleRad((22 * Math.PI) / 180) * 180) / Math.PI);
      const roadCheck = sim.worldEditor.validatePlacement(0, 14, 6, 6, 0, undefined, false);
      const shopCheck = sim.worldEditor.validatePlacement(0, 0, 6, 6, 0, undefined, false);
      const ok =
        snapped === 14 &&
        angleSnapped === 15 &&
        !roadCheck.valid &&
        roadCheck.overlapsRoadIds.length > 0 &&
        !shopCheck.valid &&
        shopCheck.overlapsBuildingIds.includes('shop');
      check(
        'snap_and_overlap_validation',
        'Grid/angle snapping and building/road overlap warnings detect conflicts accurately',
        ok,
        `snap=${snapped}, angle=${angleSnapped}deg, roadHits=${roadCheck.overlapsRoadIds.length}, shopHits=${shopCheck.overlapsBuildingIds.length}`
      );
    }

    // 6. Building Editor: create, deep configure, duplicate, restore base, delete & shop safeguard
    {
      const sim = new CitySimulation();
      const created = sim.worldEditor.createBuildingFromAsset(
        'bldg_corner_bistro',
        -60,
        40,
        1,
        sim.hybrid,
        sim.getBusinessFinances(),
        sim.society,
        'Grand Piazza Bistro'
      );
      const bId = created.building?.id ?? '';
      const configured = sim.worldEditor.updateBuildingConfig(
        bId,
        {
          name: 'Renamed Bistro',
          floors: 4,
          materialPreset: 'marble',
          roofStyle: 'mansard',
          bodyColor: 0xfef3c7,
          desiredStaff: 5,
          maintenanceCondition: 90,
        },
        sim.hybrid,
        sim.getBusinessFinances(),
        sim.society
      );
      const renamedName = getBuildingDef(bId)?.name;
      const renamedFloors = getBuildingDef(bId)?.floors;
      const duped = sim.worldEditor.duplicateBuilding(bId, sim.hybrid, sim.getBusinessFinances(), sim.society, 1);
      const shopDeleteBlocked = sim.worldEditor.deleteBuilding(
        'shop',
        sim.hybrid,
        sim.citizens,
        sim.getBusinessFinances(),
        sim.society
      );
      const bistroDeleted = sim.worldEditor.deleteBuilding(
        bId,
        sim.hybrid,
        sim.citizens,
        sim.getBusinessFinances(),
        sim.society
      );
      // Edit then restore base building 'cafe'
      sim.worldEditor.updateBuildingConfig(
        'cafe',
        { name: 'Temp Cafe Edit', floors: 6 },
        sim.hybrid,
        sim.getBusinessFinances(),
        sim.society
      );
      const restoredCafe = sim.worldEditor.restoreBaseBuilding('cafe', sim.hybrid, sim.society);

      const ok =
        created.ok &&
        configured.ok &&
        renamedName === 'Renamed Bistro' &&
        renamedFloors === 4 &&
        duped.ok &&
        !shopDeleteBlocked.ok &&
        bistroDeleted.ok &&
        restoredCafe.ok &&
        getBuildingDef('cafe').name !== 'Temp Cafe Edit';
      check(
        'building_editor_full_lifecycle',
        'Building create, configure, duplicate, restore base, delete & core shop safeguard',
        ok,
        `create=${created.ok}, cfg=${configured.ok}, name=${renamedName}, floors=${renamedFloors}, dup=${duped.ok}, shopSafe=${!shopDeleteBlocked.ok}, del=${bistroDeleted.ok}`
      );
    }

    // 7. Vehicle Manager CRUD (create, update color/speed/parked/condition, delete)
    {
      const sim = new CitySimulation();
      const veh = sim.worldEditor.createCustomVehicle(
        { kind: 'bus', x: -12, z: 14.4, speed: 6.5, isParked: true, colorHex: 0x0ea5e9 },
        sim.hybrid
      );
      sim.worldEditor.updateVehicle(veh.id, { isParked: false, speed: 9.2, conditionPct: 85 }, true, sim.hybrid);
      const found = sim.worldEditor.customVehicles.find((v) => v.id === veh.id);
      const deleted = sim.worldEditor.deleteVehicle(veh.id, sim.hybrid);
      const ok =
        Boolean(found) &&
        found!.isParked === false &&
        found!.speed === 9.2 &&
        found!.conditionPct === 85 &&
        deleted &&
        sim.worldEditor.customVehicles.length === 0;
      check(
        'vehicle_manager_crud',
        'Vehicle spawn, speed/parked/condition tuning & fleet deletion',
        ok,
        `speed=${found?.speed}, cond=${found?.conditionPct}, deleted=${deleted}`
      );
    }

    // 8. Full Citizen Editor + Zero-Leak Closed-Loop Money Conservation
    {
      const sim = new CitySimulation();
      const target = sim.citizens.find((c) => !c.isAlien)!;
      const beforeBal = target.balanceCents ?? 0;
      const okEdit = sim.adminUpdateCitizenDetails(target.id, {
        name: 'Elena Vance',
        archetype: 'chef',
        occupation: 'doctor',
        dailySalaryCents: 42000,
        balanceCents: beforeBal + 25000,
        homeId: 'home_birch',
      });
      const drift = sim.society.buildSnapshot(sim.day, sim.citizens, sim.getBusinessFinances(), 16)
        .moneyDriftCents;
      const ok =
        okEdit &&
        target.name === 'Elena Vance' &&
        target.archetype === 'chef' &&
        target.occupation === 'doctor' &&
        target.dailySalaryCents === 42000 &&
        target.homeId === 'home_birch' &&
        target.balanceCents === beforeBal + 25000 &&
        drift === 0;
      check(
        'citizen_editor_zero_drift',
        'Full Citizen editor updates profile, appearance, wages & preserves 0¢ drift',
        ok,
        `edited=${okEdit}, name=${target.name}, occ=${target.occupation}, drift=${drift}`
      );
    }

    // 9. Named Layouts Save/Load & Persistent Serialization Roundtrip
    {
      const sim = new CitySimulation();
      sim.worldEditor.placeObjectFromAsset('dec_stone_fountain', 18, 8, 1, sim.hybrid);
      const layout = sim.worldEditor.saveLayout('Festival Square', sim.day, sim.hybrid);
      sim.worldEditor.placeObjectFromAsset('veg_oak_tree', -24, 34, 1, sim.hybrid);
      const beforeLoadCount = sim.worldEditor.placedObjects.length;
      const loaded = sim.worldEditor.loadLayout(layout.id, sim.hybrid, sim.getBusinessFinances(), sim.day);
      const serialized = sim.serialize();
      const restoredSim = new CitySimulation(serialized);
      const ok =
        beforeLoadCount === 2 &&
        Boolean(loaded) &&
        sim.worldEditor.placedObjects.length === 1 &&
        restoredSim.worldEditor.placedObjects.length === 1 &&
        restoredSim.worldEditor.savedLayouts.length === 1;
      check(
        'layouts_and_persistence',
        'Named layouts save/load snapshot and persist cleanly across CitySimulation reload',
        ok,
        `before=${beforeLoadCount}, afterLoad=${sim.worldEditor.placedObjects.length}, reloaded=${restoredSim.worldEditor.placedObjects.length}`
      );
    }

    // 10. Dynamic Admin Registry integration check
    {
      const mods = adminRegistry.getAll();
      const ids = new Set(mods.map((m) => m.id));
      const ok =
        ids.has('core_world_editor') &&
        ids.has('core_asset_library') &&
        ids.has('core_building_configurator') &&
        ids.has('core_vehicle_manager');
      check(
        'admin_registry_autosync',
        'World Editor, Asset Library, Building Configurator & Vehicle Manager auto-registered in Admin Registry',
        ok,
        `registeredCount=${mods.length}`
      );
    }
  } finally {
    restoreMasterBuildingDefs();
    clearCustomBuildingDefs();
    clearCustomRoadLinks();
    prevCustomDefs.forEach((b) => registerCustomBuildingDef(b));
    prevRoadLinks.forEach((r) => registerCustomRoadLink(r));
  }

  const passed = results.filter((r) => r.passed).length;
  return {
    timestamp: new Date().toLocaleTimeString(),
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
  };
}
