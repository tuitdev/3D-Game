import {
  CITY_BUILDINGS,
  CITY_ROAD_RECTS,
  getBuildingDef,
  getMasterBuildingDef,
  removeRuntimeBuildingDef,
  restoreMasterBuildingDefs,
  upsertRuntimeBuildingDef,
} from '../data/citySimulation';
import { worldAssetRegistry } from '../data/worldAssetLibrary';
import {
  ArchitecturalStyle,
  BuildingDef,
  BuildingFinanceState,
  BuildingId,
  BuildingOverridePatch,
  CitizenRecord,
  CityVehicleSpec,
  CustomBuildingRecord,
  CustomRoadRecord,
  DistrictId,
  MaterialPresetId,
  PersistedWorldEditorState,
  PlacedWorldObject,
  WorldAssetDefinition,
  WorldLayoutSnapshot,
} from '../types/vending';
import { AutonomousSocietyEngine } from './autonomousSociety';
import { HybridSandboxEngine } from './hybridSandbox';

interface EditorUndoFrame {
  label: string;
  placedObjects: PlacedWorldObject[];
  buildingOverrides: Record<string, BuildingOverridePatch>;
  vehicleOverrides: Record<string, Partial<CityVehicleSpec>>;
  customVehicles: CityVehicleSpec[];
  customBuildings: CustomBuildingRecord[];
  customRoads: CustomRoadRecord[];
}

export interface PlacementValidationResult {
  valid: boolean;
  warnings: string[];
  overlapsBuildingIds: string[];
  overlapsRoadIds: string[];
  overlapsObjectIds: string[];
}

export function materialPresetToStyle(preset: MaterialPresetId): ArchitecturalStyle {
  switch (preset) {
    case 'brick':
      return 'historic_european';
    case 'marble':
      return 'luxury_residential';
    case 'limestone':
      return 'renaissance';
    case 'stucco':
      return 'mediterranean';
    case 'glass':
    case 'metal':
    case 'wood':
    case 'concrete':
    default:
      return 'modern_european';
  }
}

export function styleToMaterialPreset(style: ArchitecturalStyle): MaterialPresetId {
  switch (style) {
    case 'vatican_monumental':
    case 'luxury_residential':
      return 'marble';
    case 'historic_european':
    case 'industrial':
      return 'brick';
    case 'renaissance':
    case 'baroque':
      return 'limestone';
    case 'mediterranean':
      return 'stucco';
    default:
      return 'concrete';
  }
}

export function computeDoorPos(
  bx: number,
  bz: number,
  w: number,
  d: number,
  rotY: number
): [number, number] {
  // Default front entrance aligns with local +Z facingYaw = 0 (or -Z for facingYaw = PI)
  const sinY = Math.sin(rotY);
  const cosY = Math.cos(rotY);
  const localDist = Math.abs(sinY) > Math.abs(cosY) ? w * 0.5 + 1.15 : d * 0.5 + 1.15;
  return [
    Number((bx + sinY * localDist).toFixed(2)),
    Number((bz + cosY * localDist).toFixed(2)),
  ];
}

export function inferDistrictFromCoords(x: number, z: number): DistrictId {
  if (Math.abs(x) < 82 && z >= 170) return 'vatican';
  if (x >= -126 && x <= -88 && z >= 50 && z <= 205) return 'historic';
  if (x >= 90) return z >= 125 ? 'recreation' : 'industrial';
  if (x <= -132) return 'residential';
  if (z <= 20 && Math.abs(x) < 42) return 'commercial';
  if (z >= 28 && z <= 44 && Math.abs(x) < 42) return 'residential';
  return 'business';
}

export class WorldEditorEngine {
  public placedObjects: PlacedWorldObject[] = [];
  public buildingOverrides: Record<string, BuildingOverridePatch> = {};
  public vehicleOverrides: Record<string, Partial<CityVehicleSpec>> = {};
  public customVehicles: CityVehicleSpec[] = [];
  public savedLayouts: WorldLayoutSnapshot[] = [];
  public customAssets: WorldAssetDefinition[] = [];

  public nextObjectSeq = 1;
  public nextVehicleSeq = 1;
  public gridEnabled = true;
  public snapEnabled = true;
  public gridSize = 1;
  public angleSnapDeg = 15;

  private undoStack: EditorUndoFrame[] = [];
  private redoStack: EditorUndoFrame[] = [];
  private clipboard: Array<
    | { kind: 'object'; data: PlacedWorldObject }
    | { kind: 'building'; data: BuildingDef }
    | { kind: 'vehicle'; data: CityVehicleSpec }
  > = [];

  // Callbacks wired by VendingShopScene when 3D view is mounted
  public onPlacedObjectSynced?: (obj: PlacedWorldObject) => void;
  public onPlacedObjectRemoved?: (id: string) => void;
  public onBuildingSynced?: (def: BuildingDef, patch?: BuildingOverridePatch) => void;
  public onBuildingRemoved?: (id: BuildingId) => void;
  public onBuildingRestored?: (def: BuildingDef) => void;
  public onVehicleSynced?: (spec: CityVehicleSpec) => void;
  public onVehicleRemoved?: (id: string) => void;
  public onFullResyncNeeded?: () => void;

  constructor(saved?: PersistedWorldEditorState) {
    if (saved) {
      this.placedObjects = Array.isArray(saved.placedObjects)
        ? saved.placedObjects.map((o) => ({
            ...o,
            scale: [...o.scale] as [number, number, number],
            size: [...o.size] as [number, number, number],
          }))
        : [];
      this.buildingOverrides = saved.buildingOverrides ? { ...saved.buildingOverrides } : {};
      this.vehicleOverrides = saved.vehicleOverrides ? { ...saved.vehicleOverrides } : {};
      this.customVehicles = Array.isArray(saved.customVehicles)
        ? saved.customVehicles.map((v) => ({ ...v }))
        : [];
      this.savedLayouts = Array.isArray(saved.savedLayouts) ? [...saved.savedLayouts] : [];
      this.customAssets = Array.isArray(saved.customAssets) ? [...saved.customAssets] : [];
      this.nextObjectSeq = Math.max(1, saved.nextObjectSeq || this.placedObjects.length + 1);
      this.nextVehicleSeq = Math.max(1, saved.nextVehicleSeq || this.customVehicles.length + 1);
      this.gridEnabled = saved.gridEnabled ?? true;
      this.snapEnabled = saved.snapEnabled ?? true;
      this.gridSize = saved.gridSize || 1;
      this.angleSnapDeg = saved.angleSnapDeg || 15;
    }

    if (this.customAssets.length > 0) {
      worldAssetRegistry.loadCustomAssets(this.customAssets);
    }
    this.reapplyAllBuildingOverrides();
  }

  public snapCoord(v: number): number {
    if (!this.snapEnabled || this.gridSize <= 0) return Number(v.toFixed(2));
    return Number((Math.round(v / this.gridSize) * this.gridSize).toFixed(2));
  }

  public snapAngleRad(rad: number): number {
    if (!this.snapEnabled || this.angleSnapDeg <= 0) return rad;
    const step = (this.angleSnapDeg * Math.PI) / 180;
    return Math.round(rad / step) * step;
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public getClipboardCount(): number {
    return this.clipboard.length;
  }

  private captureFrame(label: string, hybrid?: HybridSandboxEngine): EditorUndoFrame {
    return {
      label,
      placedObjects: JSON.parse(JSON.stringify(this.placedObjects)) as PlacedWorldObject[],
      buildingOverrides: JSON.parse(JSON.stringify(this.buildingOverrides)) as Record<string, BuildingOverridePatch>,
      vehicleOverrides: JSON.parse(JSON.stringify(this.vehicleOverrides)) as Record<string, Partial<CityVehicleSpec>>,
      customVehicles: JSON.parse(JSON.stringify(this.customVehicles)) as CityVehicleSpec[],
      customBuildings: hybrid
        ? (JSON.parse(JSON.stringify(hybrid.customBuildings)) as CustomBuildingRecord[])
        : [],
      customRoads: hybrid
        ? (JSON.parse(JSON.stringify(hybrid.customRoads)) as CustomRoadRecord[])
        : [],
    };
  }

  public pushUndoCheckpoint(label: string, hybrid?: HybridSandboxEngine): void {
    this.undoStack.push(this.captureFrame(label, hybrid));
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  private restoreFrame(
    frame: EditorUndoFrame,
    hybrid?: HybridSandboxEngine,
    finances?: Record<string, BuildingFinanceState>,
    day = 1
  ): void {
    this.placedObjects = JSON.parse(JSON.stringify(frame.placedObjects)) as PlacedWorldObject[];
    this.buildingOverrides = JSON.parse(JSON.stringify(frame.buildingOverrides)) as Record<string, BuildingOverridePatch>;
    this.vehicleOverrides = JSON.parse(JSON.stringify(frame.vehicleOverrides)) as Record<string, Partial<CityVehicleSpec>>;
    this.customVehicles = JSON.parse(JSON.stringify(frame.customVehicles)) as CityVehicleSpec[];

    if (hybrid) {
      hybrid.restoreCustomGeometry(frame.customBuildings, frame.customRoads);
    }

    restoreMasterBuildingDefs();
    if (hybrid) {
      hybrid.syncBuildingsIntoRegistry(finances, day);
    }
    this.reapplyAllBuildingOverrides();
    this.onFullResyncNeeded?.();
  }

  public undo(hybrid?: HybridSandboxEngine, finances?: Record<string, BuildingFinanceState>, day = 1): string | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(this.captureFrame(prev.label, hybrid));
    this.restoreFrame(prev, hybrid, finances, day);
    return prev.label;
  }

  public redo(hybrid?: HybridSandboxEngine, finances?: Record<string, BuildingFinanceState>, day = 1): string | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(this.captureFrame(next.label, hybrid));
    this.restoreFrame(next, hybrid, finances, day);
    return next.label;
  }

  public reapplyAllBuildingOverrides(): void {
    for (const patch of Object.values(this.buildingOverrides)) {
      if (patch.deleted) {
        removeRuntimeBuildingDef(patch.id);
        continue;
      }
      const existing = CITY_BUILDINGS.find((b) => b.id === patch.id) ?? getMasterBuildingDef(patch.id);
      if (!existing) continue;
      const merged = this.mergeBuildingDef(existing, patch);
      upsertRuntimeBuildingDef(merged, !getMasterBuildingDef(patch.id));
    }
  }

  private mergeBuildingDef(base: BuildingDef, patch: BuildingOverridePatch): BuildingDef {
    const bx = patch.x ?? base.bodyPos[0];
    const bz = patch.z ?? base.bodyPos[1];
    const size = (patch.size ? [...patch.size] : [...base.size]) as [number, number, number];
    const rotY = patch.rotY ?? base.facingYaw;
    const style = patch.materialPreset ? materialPresetToStyle(patch.materialPreset) : base.style;
    const name = patch.name ?? base.name;
    const shortLabel =
      patch.shortLabel ?? (name.length > 18 ? `${name.slice(0, 16)}…` : name);
    return {
      ...base,
      name,
      shortLabel,
      kind: patch.kind ?? base.kind,
      districtId: patch.districtId ?? base.districtId,
      openHour: patch.openHour ?? base.openHour,
      closeHour: patch.closeHour ?? base.closeHour,
      is24h: patch.is24h ?? base.is24h,
      bodyPos: [bx, bz],
      doorPos: computeDoorPos(bx, bz, size[0], size[2], rotY),
      facingYaw: rotY,
      size,
      floors: patch.floors ?? base.floors,
      style,
      roofStyle: patch.roofStyle ?? base.roofStyle,
      interiorCategory: patch.interiorCategory ?? base.interiorCategory,
      desiredStaff: patch.desiredStaff ?? base.desiredStaff,
      residentialCapacity: patch.residentialCapacity ?? base.residentialCapacity,
      ownerName: patch.ownerName ?? base.ownerName,
      maintenanceCondition: patch.maintenanceCondition ?? base.maintenanceCondition,
      enterable: patch.enterable ?? base.enterable,
      bodyColor: patch.bodyColor ?? base.bodyColor,
      accentColor: patch.accentColor ?? base.accentColor,
      signText: name.toUpperCase(),
    };
  }

  public isBuildingLocked(id: BuildingId): boolean {
    return Boolean(this.buildingOverrides[id]?.locked);
  }

  public isObjectLocked(id: string): boolean {
    return Boolean(this.placedObjects.find((o) => o.id === id)?.locked);
  }

  public validatePlacement(
    x: number,
    z: number,
    w: number,
    d: number,
    rotY = 0,
    ignoreId?: string,
    allowOnRoads = false
  ): PlacementValidationResult {
    const absCos = Math.abs(Math.cos(rotY));
    const absSin = Math.abs(Math.sin(rotY));
    const hw = (w * absCos + d * absSin) * 0.5;
    const hd = (w * absSin + d * absCos) * 0.5;
    const xMin = x - hw;
    const xMax = x + hw;
    const zMin = z - hd;
    const zMax = z + hd;

    const overlapsBuildingIds: string[] = [];
    const overlapsRoadIds: string[] = [];
    const overlapsObjectIds: string[] = [];
    const warnings: string[] = [];

    for (let i = 0; i < CITY_BUILDINGS.length; i++) {
      const b = CITY_BUILDINGS[i];
      if (b.id === ignoreId) continue;
      const bCos = Math.abs(Math.cos(b.facingYaw));
      const bSin = Math.abs(Math.sin(b.facingYaw));
      const bhw = (b.size[0] * bCos + b.size[2] * bSin) * 0.5;
      const bhd = (b.size[0] * bSin + b.size[2] * bCos) * 0.5;
      if (
        xMin < b.bodyPos[0] + bhw &&
        xMax > b.bodyPos[0] - bhw &&
        zMin < b.bodyPos[1] + bhd &&
        zMax > b.bodyPos[1] - bhd
      ) {
        overlapsBuildingIds.push(b.id);
      }
    }

    if (!allowOnRoads) {
      for (let i = 0; i < CITY_ROAD_RECTS.length; i++) {
        const r = CITY_ROAD_RECTS[i];
        if (r.kind !== 'avenue' && r.kind !== 'street') continue;
        if (xMin < r.xMax && xMax > r.xMin && zMin < r.zMax && zMax > r.zMin) {
          overlapsRoadIds.push(r.id);
        }
      }
    }

    for (let i = 0; i < this.placedObjects.length; i++) {
      const o = this.placedObjects[i];
      if (o.id === ignoreId || o.colliderKind === 'none') continue;
      const oCos = Math.abs(Math.cos(o.rotY));
      const oSin = Math.abs(Math.sin(o.rotY));
      const ow = o.size[0] * o.scale[0];
      const od = o.size[2] * o.scale[2];
      const ohw = (ow * oCos + od * oSin) * 0.5;
      const ohd = (ow * oSin + od * oCos) * 0.5;
      if (xMin < o.x + ohw && xMax > o.x - ohw && zMin < o.z + ohd && zMax > o.z - ohd) {
        overlapsObjectIds.push(o.id);
      }
    }

    if (overlapsBuildingIds.length > 0) {
      warnings.push(`Overlaps ${overlapsBuildingIds.length} building(s)`);
    }
    if (overlapsRoadIds.length > 0) {
      warnings.push(`Encroaches on active road (${overlapsRoadIds[0]})`);
    }
    if (overlapsObjectIds.length > 0) {
      warnings.push(`Overlaps ${overlapsObjectIds.length} placed object(s)`);
    }

    return {
      valid: warnings.length === 0,
      warnings,
      overlapsBuildingIds,
      overlapsRoadIds,
      overlapsObjectIds,
    };
  }

  // --- Object Placement & Editing ---

  public placeObjectFromAsset(
    assetId: string,
    x: number,
    z: number,
    day: number,
    hybrid?: HybridSandboxEngine,
    skipSnap = false,
    y = 0,
    rotY = 0
  ): { ok: boolean; object: PlacedWorldObject | null; warnings: string[] } {
    const asset = worldAssetRegistry.getById(assetId);
    if (!asset) {
      return { ok: false, object: null, warnings: ['Asset not found in library.'] };
    }
    this.pushUndoCheckpoint(`Place ${asset.name}`, hybrid);
    const sx = skipSnap ? Number(x.toFixed(2)) : this.snapCoord(x);
    const sz = skipSnap ? Number(z.toFixed(2)) : this.snapCoord(z);
    const allowRoads = asset.category === 'infrastructure' || asset.category === 'vehicles' || asset.colliderKind === 'none';
    const check = this.validatePlacement(
      sx,
      sz,
      asset.defaultSize[0],
      asset.defaultSize[2],
      rotY,
      undefined,
      allowRoads
    );

    const obj: PlacedWorldObject = {
      id: `obj_${this.nextObjectSeq++}_${Math.random().toString(36).slice(2, 6)}`,
      assetId: asset.id,
      category: asset.category,
      name: asset.name,
      x: sx,
      y,
      z: sz,
      rotY,
      scale: [1, 1, 1],
      size: [...asset.defaultSize] as [number, number, number],
      colorHex: asset.defaultColor,
      accentHex: asset.accentColor,
      materialPreset: asset.materialPreset,
      colliderKind: asset.colliderKind,
      locked: false,
      createdAtDay: day,
      tags: [...asset.tags],
    };
    this.placedObjects.push(obj);
    this.onPlacedObjectSynced?.(obj);
    return { ok: true, object: obj, warnings: check.warnings };
  }

  public updateObject(
    id: string,
    patch: Partial<PlacedWorldObject>,
    recordUndo = true,
    hybrid?: HybridSandboxEngine
  ): PlacedWorldObject | null {
    const idx = this.placedObjects.findIndex((o) => o.id === id);
    if (idx < 0) return null;
    const current = this.placedObjects[idx];
    if (current.locked && patch.locked === undefined) return current;

    if (recordUndo) this.pushUndoCheckpoint(`Edit ${current.name}`, hybrid);
    const next: PlacedWorldObject = {
      ...current,
      ...patch,
      scale: patch.scale ? ([...patch.scale] as [number, number, number]) : current.scale,
      size: patch.size ? ([...patch.size] as [number, number, number]) : current.size,
    };
    next.scale = [
      Math.max(0.25, Math.min(6, next.scale[0])),
      Math.max(0.25, Math.min(6, next.scale[1])),
      Math.max(0.25, Math.min(6, next.scale[2])),
    ];
    this.placedObjects[idx] = next;
    this.onPlacedObjectSynced?.(next);
    return next;
  }

  public duplicateObjects(ids: string[], day: number, hybrid?: HybridSandboxEngine): PlacedWorldObject[] {
    if (ids.length === 0) return [];
    this.pushUndoCheckpoint(`Duplicate ${ids.length} object(s)`, hybrid);
    const created: PlacedWorldObject[] = [];
    for (const id of ids) {
      const src = this.placedObjects.find((o) => o.id === id);
      if (!src) continue;
      const copy: PlacedWorldObject = {
        ...src,
        id: `obj_${this.nextObjectSeq++}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${src.name} Copy`,
        x: Number((src.x + Math.max(2, src.size[0] * 0.65)).toFixed(2)),
        z: Number((src.z + 1.5).toFixed(2)),
        scale: [...src.scale] as [number, number, number],
        size: [...src.size] as [number, number, number],
        locked: false,
        createdAtDay: day,
      };
      this.placedObjects.push(copy);
      this.onPlacedObjectSynced?.(copy);
      created.push(copy);
    }
    return created;
  }

  public deleteObjects(ids: string[], hybrid?: HybridSandboxEngine): number {
    const deletable = ids.filter((id) => {
      const obj = this.placedObjects.find((o) => o.id === id);
      return obj && !obj.locked;
    });
    if (deletable.length === 0) return 0;
    this.pushUndoCheckpoint(`Delete ${deletable.length} object(s)`, hybrid);
    for (const id of deletable) {
      const idx = this.placedObjects.findIndex((o) => o.id === id);
      if (idx >= 0) {
        this.placedObjects.splice(idx, 1);
        this.onPlacedObjectRemoved?.(id);
      }
    }
    return deletable.length;
  }

  // --- Building Editor & Full Configurator ---

  public createBuildingFromAsset(
    assetId: string,
    x: number,
    z: number,
    day: number,
    hybrid: HybridSandboxEngine,
    finances: Record<string, BuildingFinanceState>,
    society: AutonomousSocietyEngine,
    customName?: string
  ): { ok: boolean; building: BuildingDef | null; message: string } {
    const asset = worldAssetRegistry.getById(assetId);
    if (!asset || asset.category !== 'buildings') {
      return { ok: false, building: null, message: 'Selected asset is not a building.' };
    }
    this.pushUndoCheckpoint(`Create ${customName || asset.name}`, hybrid);
    const sx = this.snapCoord(x);
    const sz = this.snapCoord(z);
    const distId = inferDistrictFromCoords(sx, sz);

    const bpId = asset.blueprintId ?? 'cottage_home';
    const customId = `edb_${hybrid.nextCustomSeq++}_${Date.now().toString(36).slice(-4)}`;
    const name = (customName ?? asset.name).trim();
    const size = [...asset.defaultSize] as [number, number, number];
    const floors = asset.floors ?? Math.max(1, Math.round(size[1] / 3.4));
    const kind = asset.buildingKind ?? 'shop';
    const roofStyle = asset.roofStyle ?? 'flat';
    const interiorCategory = asset.interiorCategory ?? (kind === 'home' ? 'home' : 'retail');
    const style = materialPresetToStyle(asset.materialPreset);

    const rec: CustomBuildingRecord = {
      id: customId,
      blueprintId: bpId,
      name,
      category:
        kind === 'home'
          ? 'residential'
          : kind === 'workplace'
            ? 'industrial'
            : kind === 'service'
              ? 'service'
              : 'commercial',
      kind,
      districtId: distId,
      x: sx,
      z: sz,
      size,
      floors,
      style,
      roofStyle,
      interiorCategory,
      bodyColor: asset.defaultColor,
      accentColor: asset.accentColor,
      desiredStaff: asset.desiredStaff ?? (kind === 'home' ? 0 : 2),
      residentialCapacity: asset.residentialCapacity ?? (kind === 'home' ? 6 : 0),
      owner: 'ai_city',
      costCents: asset.costCents,
      upkeepDailyCents: Math.max(1500, Math.round(asset.costCents * 0.002)),
      builtDay: day,
      status: 'active',
      buildProgress: 1,
      buildTotalSec: 1,
      upgradedLevel: 1,
    };

    hybrid.customBuildings.push(rec);
    const def = hybrid.registerRecordIntoCity(rec, finances, day, society);
    this.onBuildingSynced?.(def, this.buildingOverrides[def.id]);
    society.logAudit('admin', 'buildings', 'Create Building', `${def.name} @ (${sx}, ${sz})`);
    return { ok: true, building: def, message: `Placed ${def.name} in ${distId}.` };
  }

  public updateBuildingConfig(
    id: BuildingId,
    patch: Omit<BuildingOverridePatch, 'id'>,
    hybrid: HybridSandboxEngine,
    finances: Record<string, BuildingFinanceState>,
    society: AutonomousSocietyEngine,
    recordUndo = true
  ): { ok: boolean; building: BuildingDef | null; message: string } {
    const current = CITY_BUILDINGS.find((b) => b.id === id);
    if (!current) return { ok: false, building: null, message: 'Building not found.' };
    if (this.isBuildingLocked(id) && patch.locked === undefined) {
      return { ok: false, building: current, message: `${current.name} is locked.` };
    }

    if (recordUndo) this.pushUndoCheckpoint(`Configure ${current.name}`, hybrid);

    const prevPatch = this.buildingOverrides[id] ?? { id };
    const nextPatch: BuildingOverridePatch = {
      ...prevPatch,
      ...patch,
      id,
      size: patch.size ? ([...patch.size] as [number, number, number]) : prevPatch.size,
    };
    this.buildingOverrides[id] = nextPatch;

    const updated = this.mergeBuildingDef(current, nextPatch);
    upsertRuntimeBuildingDef(updated, !getMasterBuildingDef(id));

    // Also keep CustomBuildingRecord mirrored if it's a custom building
    const customRec = hybrid.customBuildings.find((cb) => cb.id === id);
    if (customRec) {
      customRec.name = updated.name;
      customRec.kind = updated.kind;
      customRec.districtId = updated.districtId;
      customRec.x = updated.bodyPos[0];
      customRec.z = updated.bodyPos[1];
      customRec.size = [...updated.size] as [number, number, number];
      customRec.floors = updated.floors;
      customRec.style = updated.style;
      customRec.roofStyle = updated.roofStyle;
      customRec.interiorCategory = updated.interiorCategory;
      customRec.bodyColor = updated.bodyColor;
      customRec.accentColor = updated.accentColor;
      customRec.desiredStaff = updated.desiredStaff;
      if (updated.residentialCapacity !== undefined) {
        customRec.residentialCapacity = updated.residentialCapacity;
      }
    }

    // Ensure business finance state reflects desiredStaff changes & non-home status
    if (updated.kind !== 'home') {
      if (!finances[id]) {
        finances[id] = {
          treasuryCents: 650000,
          dailyRevenueCents: 0,
          dailyWagesPaidCents: 0,
          customersServedToday: 0,
          inventory: 90,
          maxInventory: 140,
          priceMultiplier: 1.0,
          operatingCostDailyCents: 18000,
          requiredStaff: Math.max(1, updated.desiredStaff),
          activeStaff: 0,
          lossStreakDays: 0,
          closedForBusiness: false,
        };
      } else {
        finances[id].requiredStaff = Math.max(0, updated.desiredStaff);
      }
    }

    this.onBuildingSynced?.(updated, nextPatch);
    society.logAudit('admin', 'buildings', 'Configure Building', `${updated.name} updated`);
    return { ok: true, building: updated, message: `Updated ${updated.name}.` };
  }

  public duplicateBuilding(
    sourceId: BuildingId,
    hybrid: HybridSandboxEngine,
    finances: Record<string, BuildingFinanceState>,
    society: AutonomousSocietyEngine,
    day: number,
    offsetX?: number,
    offsetZ?: number
  ): { ok: boolean; building: BuildingDef | null; message: string } {
    const src = CITY_BUILDINGS.find((b) => b.id === sourceId);
    if (!src) return { ok: false, building: null, message: 'Source building not found.' };
    this.pushUndoCheckpoint(`Duplicate ${src.name}`, hybrid);

    const nx = this.snapCoord(src.bodyPos[0] + (offsetX ?? src.size[0] + 3));
    const nz = this.snapCoord(src.bodyPos[1] + (offsetZ ?? 0));
    const newId = `edb_${hybrid.nextCustomSeq++}_${Date.now().toString(36).slice(-4)}`;

    const rec: CustomBuildingRecord = {
      id: newId,
      blueprintId: 'retail_shop',
      name: `${src.name} Copy`,
      category:
        src.kind === 'home'
          ? 'residential'
          : src.kind === 'workplace'
            ? 'industrial'
            : src.kind === 'service'
              ? 'service'
              : 'commercial',
      kind: src.kind,
      districtId: inferDistrictFromCoords(nx, nz),
      x: nx,
      z: nz,
      size: [...src.size] as [number, number, number],
      floors: src.floors,
      style: src.style,
      roofStyle: src.roofStyle,
      interiorCategory: src.interiorCategory,
      bodyColor: src.bodyColor,
      accentColor: src.accentColor,
      desiredStaff: src.desiredStaff,
      residentialCapacity: src.residentialCapacity ?? (src.kind === 'home' ? 4 : 0),
      owner: 'ai_city',
      costCents: 2500000,
      upkeepDailyCents: 4500,
      builtDay: day,
      status: 'active',
      buildProgress: 1,
      buildTotalSec: 1,
      upgradedLevel: 1,
    };

    hybrid.customBuildings.push(rec);
    const def = hybrid.registerRecordIntoCity(rec, finances, day, society);
    def.openHour = src.openHour;
    def.closeHour = src.closeHour;
    def.is24h = src.is24h;
    def.facingYaw = src.facingYaw;
    def.doorPos = computeDoorPos(nx, nz, def.size[0], def.size[2], def.facingYaw);
    upsertRuntimeBuildingDef(def, true);
    this.buildingOverrides[newId] = {
      id: newId,
      rotY: src.facingYaw,
      materialPreset: this.buildingOverrides[sourceId]?.materialPreset ?? styleToMaterialPreset(src.style),
    };
    this.onBuildingSynced?.(def, this.buildingOverrides[newId]);
    society.logAudit('admin', 'buildings', 'Duplicate Building', `${src.name} -> ${def.name}`);
    return { ok: true, building: def, message: `Duplicated ${src.name}.` };
  }

  public deleteBuilding(
    id: BuildingId,
    hybrid: HybridSandboxEngine,
    citizens: CitizenRecord[],
    finances: Record<string, BuildingFinanceState>,
    society: AutonomousSocietyEngine
  ): { ok: boolean; message: string } {
    if (id === 'shop') {
      return { ok: false, message: 'Core storefront shop cannot be deleted (you can restyle/move it).' };
    }
    const existing = CITY_BUILDINGS.find((b) => b.id === id);
    if (!existing) return { ok: false, message: 'Building not found.' };
    if (this.isBuildingLocked(id)) {
      return { ok: false, message: `${existing.name} is locked.` };
    }
    this.pushUndoCheckpoint(`Delete ${existing.name}`, hybrid);

    const customIdx = hybrid.customBuildings.findIndex((cb) => cb.id === id);
    if (customIdx >= 0) {
      hybrid.customBuildings.splice(customIdx, 1);
      delete this.buildingOverrides[id];
    } else {
      this.buildingOverrides[id] = { id, deleted: true };
    }

    removeRuntimeBuildingDef(id);
    delete finances[id];

    // Reassign displaced citizens gracefully
    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.homeId === id) c.homeId = 'home_maple';
      if (c.workplaceId === id) {
        c.workplaceId = null;
        c.occupation = 'unemployed';
        c.dailySalaryCents = 0;
      }
      if (c.targetBuildingId === id) {
        c.targetBuildingId = null;
        c.insideBuilding = false;
      }
    }

    this.onBuildingRemoved?.(id);
    society.logAudit('admin', 'buildings', 'Delete Building', `Deleted ${existing.name} (${id})`);
    return { ok: true, message: `Deleted ${existing.name}.` };
  }

  public restoreBaseBuilding(
    id: BuildingId,
    hybrid: HybridSandboxEngine,
    society: AutonomousSocietyEngine
  ): { ok: boolean; building: BuildingDef | null; message: string } {
    const master = getMasterBuildingDef(id);
    if (!master) return { ok: false, building: null, message: 'Not a base city building.' };
    this.pushUndoCheckpoint(`Restore ${master.name}`, hybrid);
    delete this.buildingOverrides[id];
    const cloned: BuildingDef = {
      ...master,
      doorPos: [...master.doorPos] as [number, number],
      bodyPos: [...master.bodyPos] as [number, number],
      size: [...master.size] as [number, number, number],
    };
    upsertRuntimeBuildingDef(cloned, false);
    this.onBuildingRestored?.(cloned);
    society.logAudit('admin', 'buildings', 'Restore Building', `Restored ${master.name}`);
    return { ok: true, building: cloned, message: `Restored ${master.name} to city defaults.` };
  }

  // --- Copy & Paste ---

  public copySelection(
    items: Array<{ kind: 'object' | 'building' | 'vehicle'; id: string }>,
    currentVehicles: CityVehicleSpec[]
  ): number {
    this.clipboard.length = 0;
    for (const item of items) {
      if (item.kind === 'object') {
        const obj = this.placedObjects.find((o) => o.id === item.id);
        if (obj) this.clipboard.push({ kind: 'object', data: JSON.parse(JSON.stringify(obj)) as PlacedWorldObject });
      } else if (item.kind === 'building') {
        const b = CITY_BUILDINGS.find((it) => it.id === item.id);
        if (b) this.clipboard.push({ kind: 'building', data: JSON.parse(JSON.stringify(b)) as BuildingDef });
      } else if (item.kind === 'vehicle') {
        const v = currentVehicles.find((it) => it.id === item.id);
        if (v) this.clipboard.push({ kind: 'vehicle', data: JSON.parse(JSON.stringify(v)) as CityVehicleSpec });
      }
    }
    return this.clipboard.length;
  }

  public pasteClipboard(
    targetX: number,
    targetZ: number,
    day: number,
    hybrid: HybridSandboxEngine,
    finances: Record<string, BuildingFinanceState>,
    society: AutonomousSocietyEngine
  ): Array<{ kind: 'object' | 'building' | 'vehicle'; id: string; label: string }> {
    if (this.clipboard.length === 0) return [];
    this.pushUndoCheckpoint('Paste selection', hybrid);
    const created: Array<{ kind: 'object' | 'building' | 'vehicle'; id: string; label: string }> = [];

    this.clipboard.forEach((entry, idx) => {
      const offset = idx * 3;
      if (entry.kind === 'object') {
        const src = entry.data;
        const copy: PlacedWorldObject = {
          ...src,
          id: `obj_${this.nextObjectSeq++}_${Math.random().toString(36).slice(2, 6)}`,
          name: `${src.name} Paste`,
          x: this.snapCoord(targetX + offset),
          z: this.snapCoord(targetZ + offset),
          scale: [...src.scale] as [number, number, number],
          size: [...src.size] as [number, number, number],
          locked: false,
          createdAtDay: day,
        };
        this.placedObjects.push(copy);
        this.onPlacedObjectSynced?.(copy);
        created.push({ kind: 'object', id: copy.id, label: copy.name });
      } else if (entry.kind === 'building') {
        const src = entry.data;
        const bx = this.snapCoord(targetX + offset);
        const bz = this.snapCoord(targetZ + offset);
        const newId = `edb_${hybrid.nextCustomSeq++}_${Date.now().toString(36).slice(-4)}`;
        const rec: CustomBuildingRecord = {
          id: newId,
          blueprintId: 'retail_shop',
          name: `${src.name} Copy`,
          category: src.kind === 'home' ? 'residential' : src.kind === 'workplace' ? 'industrial' : 'commercial',
          kind: src.kind,
          districtId: inferDistrictFromCoords(bx, bz),
          x: bx,
          z: bz,
          size: [...src.size] as [number, number, number],
          floors: src.floors,
          style: src.style,
          roofStyle: src.roofStyle,
          interiorCategory: src.interiorCategory,
          bodyColor: src.bodyColor,
          accentColor: src.accentColor,
          desiredStaff: src.desiredStaff,
          residentialCapacity: src.residentialCapacity ?? 0,
          owner: 'ai_city',
          costCents: 2500000,
          upkeepDailyCents: 4500,
          builtDay: day,
          status: 'active',
          buildProgress: 1,
          buildTotalSec: 1,
          upgradedLevel: 1,
        };
        hybrid.customBuildings.push(rec);
        const def = hybrid.registerRecordIntoCity(rec, finances, day, society);
        def.facingYaw = src.facingYaw;
        def.doorPos = computeDoorPos(bx, bz, def.size[0], def.size[2], def.facingYaw);
        upsertRuntimeBuildingDef(def, true);
        this.onBuildingSynced?.(def, this.buildingOverrides[newId]);
        created.push({ kind: 'building', id: def.id, label: def.name });
      } else if (entry.kind === 'vehicle') {
        const v = entry.data;
        const spec: CityVehicleSpec = {
          ...v,
          id: `cveh_${this.nextVehicleSeq++}_${Math.random().toString(36).slice(2, 5)}`,
          x: this.snapCoord(targetX + offset),
          z: this.snapCoord(targetZ + offset),
          deleted: false,
          custom: true,
        };
        this.customVehicles.push(spec);
        this.onVehicleSynced?.(spec);
        created.push({ kind: 'vehicle', id: spec.id, label: spec.kind.toUpperCase() });
      }
    });
    return created;
  }

  // --- Vehicle Manager ---

  public createCustomVehicle(
    specInput: Partial<CityVehicleSpec> & { kind: CityVehicleSpec['kind'] },
    hybrid?: HybridSandboxEngine
  ): CityVehicleSpec {
    this.pushUndoCheckpoint(`Spawn ${specInput.kind}`, hybrid);
    const id = `cveh_${this.nextVehicleSeq++}_${Math.random().toString(36).slice(2, 5)}`;
    const defaultColors: Record<CityVehicleSpec['kind'], [number, number]> = {
      car: [0x3b82f6, 0xe2e8f0],
      taxi: [0xfacc15, 0xfef08a],
      bus: [0x0284c7, 0xf8fafc],
      van: [0xef4444, 0xf8fafc],
      police: [0x1e3a8a, 0xffffff],
    };
    const [defCol, defCab] = defaultColors[specInput.kind];
    const axis = specInput.axis ?? 'x';
    const dir = specInput.dir ?? 1;
    const spec: CityVehicleSpec = {
      id,
      kind: specInput.kind,
      colorHex: specInput.colorHex ?? defCol,
      cabColorHex: specInput.cabColorHex ?? defCab,
      speed: specInput.speed ?? (specInput.kind === 'bus' ? 4.8 : specInput.kind === 'police' ? 7.6 : 6.4),
      isParked: specInput.isParked ?? false,
      x: this.snapCoord(specInput.x ?? 0),
      z: this.snapCoord(specInput.z ?? 14.4),
      axis,
      dir,
      rotY: specInput.rotY ?? (axis === 'x' ? (dir === 1 ? 0 : Math.PI) : dir === 1 ? -Math.PI / 2 : Math.PI / 2),
      conditionPct: specInput.conditionPct ?? 100,
      ownerName: specInput.ownerName ?? 'Municipal Fleet',
      locked: false,
      deleted: false,
      custom: true,
    };
    this.customVehicles.push(spec);
    this.onVehicleSynced?.(spec);
    return spec;
  }

  public updateVehicle(
    id: string,
    patch: Partial<CityVehicleSpec>,
    recordUndo = true,
    hybrid?: HybridSandboxEngine
  ): void {
    if (recordUndo) this.pushUndoCheckpoint(`Update vehicle ${id}`, hybrid);
    const customIdx = this.customVehicles.findIndex((v) => v.id === id);
    if (customIdx >= 0) {
      this.customVehicles[customIdx] = { ...this.customVehicles[customIdx], ...patch };
      this.onVehicleSynced?.(this.customVehicles[customIdx]);
      return;
    }
    const prev = this.vehicleOverrides[id] ?? {};
    const merged = { ...prev, ...patch };
    this.vehicleOverrides[id] = merged;
    // Construct complete view if caller wants sync; VendingShopScene reads patch or full car
    this.onVehicleSynced?.({
      id,
      kind: merged.kind ?? 'car',
      colorHex: merged.colorHex ?? 0x3b82f6,
      cabColorHex: merged.cabColorHex ?? 0xe2e8f0,
      speed: merged.speed ?? 6,
      isParked: merged.isParked ?? false,
      x: merged.x ?? 0,
      z: merged.z ?? 14.4,
      axis: merged.axis ?? 'x',
      dir: merged.dir ?? 1,
      rotY: merged.rotY ?? 0,
      conditionPct: merged.conditionPct ?? 100,
      ownerName: merged.ownerName,
      locked: merged.locked,
      deleted: merged.deleted,
    });
  }

  public deleteVehicle(id: string, hybrid?: HybridSandboxEngine): boolean {
    this.pushUndoCheckpoint(`Remove vehicle ${id}`, hybrid);
    const idx = this.customVehicles.findIndex((v) => v.id === id);
    if (idx >= 0) {
      this.customVehicles.splice(idx, 1);
    } else {
      this.vehicleOverrides[id] = { ...(this.vehicleOverrides[id] ?? {}), deleted: true };
    }
    this.onVehicleRemoved?.(id);
    return true;
  }

  // --- Custom Assets ---

  public registerCustomAsset(asset: WorldAssetDefinition): void {
    const tagged = { ...asset, custom: true };
    const idx = this.customAssets.findIndex((a) => a.id === tagged.id);
    if (idx >= 0) this.customAssets[idx] = tagged;
    else this.customAssets.push(tagged);
    worldAssetRegistry.register(tagged);
  }

  // --- Named World Layouts ---

  public saveLayout(name: string, day: number, hybrid: HybridSandboxEngine): WorldLayoutSnapshot {
    const snap: WorldLayoutSnapshot = {
      id: `layout_${Date.now().toString(36)}`,
      name: name.trim() || `City Layout Day ${day}`,
      savedAt: new Date().toLocaleString(),
      day,
      placedObjects: JSON.parse(JSON.stringify(this.placedObjects)) as PlacedWorldObject[],
      buildingOverrides: JSON.parse(JSON.stringify(this.buildingOverrides)) as Record<string, BuildingOverridePatch>,
      vehicleOverrides: JSON.parse(JSON.stringify(this.vehicleOverrides)) as Record<string, Partial<CityVehicleSpec>>,
      customVehicles: JSON.parse(JSON.stringify(this.customVehicles)) as CityVehicleSpec[],
      customBuildings: JSON.parse(JSON.stringify(hybrid.customBuildings)) as CustomBuildingRecord[],
      customRoads: JSON.parse(JSON.stringify(hybrid.customRoads)) as CustomRoadRecord[],
    };
    this.savedLayouts = [snap, ...this.savedLayouts.filter((l) => l.name !== snap.name)].slice(0, 12);
    return snap;
  }

  public loadLayout(
    layoutId: string,
    hybrid: HybridSandboxEngine,
    finances: Record<string, BuildingFinanceState>,
    day: number
  ): WorldLayoutSnapshot | null {
    const layout = this.savedLayouts.find((l) => l.id === layoutId);
    if (!layout) return null;
    this.pushUndoCheckpoint(`Load layout "${layout.name}"`, hybrid);
    this.restoreFrame(
      {
        label: layout.name,
        placedObjects: layout.placedObjects,
        buildingOverrides: layout.buildingOverrides,
        vehicleOverrides: layout.vehicleOverrides,
        customVehicles: layout.customVehicles,
        customBuildings: layout.customBuildings,
        customRoads: layout.customRoads,
      },
      hybrid,
      finances,
      day
    );
    return layout;
  }

  public deleteLayout(layoutId: string): boolean {
    const len = this.savedLayouts.length;
    this.savedLayouts = this.savedLayouts.filter((l) => l.id !== layoutId);
    return this.savedLayouts.length !== len;
  }

  public getEffectiveBuildingDef(id: BuildingId): BuildingDef {
    return getBuildingDef(id);
  }

  public serialize(): PersistedWorldEditorState {
    return {
      placedObjects: JSON.parse(JSON.stringify(this.placedObjects)) as PlacedWorldObject[],
      buildingOverrides: JSON.parse(JSON.stringify(this.buildingOverrides)) as Record<string, BuildingOverridePatch>,
      vehicleOverrides: JSON.parse(JSON.stringify(this.vehicleOverrides)) as Record<string, Partial<CityVehicleSpec>>,
      customVehicles: JSON.parse(JSON.stringify(this.customVehicles)) as CityVehicleSpec[],
      savedLayouts: JSON.parse(JSON.stringify(this.savedLayouts)) as WorldLayoutSnapshot[],
      customAssets: JSON.parse(JSON.stringify(this.customAssets)) as WorldAssetDefinition[],
      nextObjectSeq: this.nextObjectSeq,
      nextVehicleSeq: this.nextVehicleSeq,
      gridEnabled: this.gridEnabled,
      snapEnabled: this.snapEnabled,
      gridSize: this.gridSize,
      angleSnapDeg: this.angleSnapDeg,
    };
  }
}
