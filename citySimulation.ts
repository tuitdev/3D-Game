import {
  CITY_ROAD_RECTS,
  DISTRICTS,
  DISTRICT_MAP,
  EW_AVENUES_Z,
  MASTER_CITY_BUILDINGS,
  MASTER_OCCUPATIONS,
  NS_AVENUES_FULL_X,
  validateCityWorld,
} from './cityMasterRegistry';
import { BuildingDef, BuildingId, DistrictId, OccupationId } from '../types/vending';

export const BASE_BUILDING_COUNT = MASTER_CITY_BUILDINGS.length;
export const CITY_BUILDINGS: BuildingDef[] = [...MASTER_CITY_BUILDINGS];
export const CITY_OCCUPATIONS = MASTER_OCCUPATIONS;
export { CITY_ROAD_RECTS, DISTRICTS, DISTRICT_MAP, EW_AVENUES_Z, NS_AVENUES_FULL_X, validateCityWorld };

const MASTER_INDEX = new Map<string, BuildingDef>(MASTER_CITY_BUILDINGS.map((b) => [b.id, b]));
const BUILDING_INDEX = new Map<string, BuildingDef>(CITY_BUILDINGS.map((b) => [b.id, b]));
const CUSTOM_BUILDING_IDS = new Set<string>();

export const HOME_IDS: BuildingId[] = CITY_BUILDINGS.filter((b) => b.kind === 'home').map((b) => b.id);
export const SHOP_IDS: BuildingId[] = CITY_BUILDINGS.filter((b) => b.kind === 'shop').map((b) => b.id);
export const WORKPLACE_IDS: BuildingId[] = CITY_BUILDINGS.filter((b) => b.kind !== 'home' && b.desiredStaff > 0).map(
  (b) => b.id
);
export const NON_HOME_BUILDINGS: BuildingDef[] = CITY_BUILDINGS.filter((b) => b.kind !== 'home');

function syncDerivedBuildingArrays(): void {
  BUILDING_INDEX.clear();
  HOME_IDS.length = 0;
  SHOP_IDS.length = 0;
  WORKPLACE_IDS.length = 0;
  NON_HOME_BUILDINGS.length = 0;
  for (let i = 0; i < CITY_BUILDINGS.length; i++) {
    const b = CITY_BUILDINGS[i];
    BUILDING_INDEX.set(b.id, b);
    if (b.kind === 'home') {
      HOME_IDS.push(b.id);
    } else {
      NON_HOME_BUILDINGS.push(b);
      if (b.kind === 'shop') SHOP_IDS.push(b.id);
      if (b.desiredStaff > 0) WORKPLACE_IDS.push(b.id);
    }
  }
}

export function getMasterBuildingDef(id: BuildingId): BuildingDef | null {
  return MASTER_INDEX.get(id) ?? null;
}

export function upsertRuntimeBuildingDef(def: BuildingDef, markCustom = false): void {
  const idx = CITY_BUILDINGS.findIndex((b) => b.id === def.id);
  if (idx >= 0) {
    CITY_BUILDINGS[idx] = def;
  } else {
    CITY_BUILDINGS.push(def);
  }
  if (markCustom || !MASTER_INDEX.has(def.id)) {
    CUSTOM_BUILDING_IDS.add(def.id);
  }
  syncDerivedBuildingArrays();
}

export function removeRuntimeBuildingDef(id: BuildingId): boolean {
  const idx = CITY_BUILDINGS.findIndex((b) => b.id === id);
  if (idx < 0) return false;
  CITY_BUILDINGS.splice(idx, 1);
  CUSTOM_BUILDING_IDS.delete(id);
  syncDerivedBuildingArrays();
  return true;
}

export function restoreMasterBuildingDefs(): void {
  CITY_BUILDINGS.length = 0;
  for (let i = 0; i < MASTER_CITY_BUILDINGS.length; i++) {
    const b = MASTER_CITY_BUILDINGS[i];
    CITY_BUILDINGS.push({
      ...b,
      doorPos: [...b.doorPos] as [number, number],
      bodyPos: [...b.bodyPos] as [number, number],
      size: [...b.size] as [number, number, number],
    });
  }
  CUSTOM_BUILDING_IDS.clear();
  syncDerivedBuildingArrays();
}

export function registerCustomBuildingDef(def: BuildingDef): void {
  upsertRuntimeBuildingDef(def, true);
}

export function unregisterCustomBuildingDef(id: BuildingId): boolean {
  if (!CUSTOM_BUILDING_IDS.has(id)) return false;
  return removeRuntimeBuildingDef(id);
}

export function clearCustomBuildingDefs(): void {
  for (const id of Array.from(CUSTOM_BUILDING_IDS)) {
    unregisterCustomBuildingDef(id);
  }
}

export interface CustomRoadWaypointLink {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

export const CUSTOM_ROAD_LINKS: CustomRoadWaypointLink[] = [];

export function registerCustomRoadLink(link: CustomRoadWaypointLink): void {
  const idx = CUSTOM_ROAD_LINKS.findIndex((l) => l.id === link.id);
  if (idx >= 0) CUSTOM_ROAD_LINKS[idx] = link;
  else CUSTOM_ROAD_LINKS.push(link);
}

export function unregisterCustomRoadLink(id: string): boolean {
  const idx = CUSTOM_ROAD_LINKS.findIndex((l) => l.id === id);
  if (idx < 0) return false;
  CUSTOM_ROAD_LINKS.splice(idx, 1);
  return true;
}

export function clearCustomRoadLinks(): void {
  CUSTOM_ROAD_LINKS.length = 0;
}

export function getBuildingDef(id: BuildingId): BuildingDef {
  return BUILDING_INDEX.get(id) ?? CITY_BUILDINGS[0];
}

export function getBuildingsByDistrict(districtId: DistrictId): BuildingDef[] {
  return CITY_BUILDINGS.filter((b) => b.districtId === districtId);
}

export const ALL_OCCUPATION_IDS = Object.keys(CITY_OCCUPATIONS) as OccupationId[];

export const CITIZEN_FIRST_NAMES = [
  'Elena', 'Marcus', 'Priya', 'Lucas', 'Hana', 'Devon', 'Sofia', 'Noah',
  'Mila', 'Omar', 'Chloe', 'Ethan', 'Yuki', 'Mateo', 'Aria', 'Liam',
  'Nadia', 'Caleb', 'Zara', 'Julian', 'Tessa', 'Owen', 'Ines', 'Felix',
  'Marco', 'Giulia', 'Lorenzo', 'Chiara', 'Rafael', 'Camille', 'Soren', 'Freya',
  'Viktor', 'Amara', 'Dante', 'Beatrice', 'Leonardo', 'Clara', 'Hugo', 'Nina',
];

export const CITIZEN_LAST_NAMES = [
  'Brooks', 'Reed', 'Patel', 'Hayes', 'Sato', 'Carter', 'Morales', 'Kim',
  'Bennett', 'Farah', 'Grant', 'Lopez', 'Tanaka', 'Diaz', 'Collins', 'Shaw',
  'Rossi', 'Conti', 'Moretti', 'Bellini', 'Laurent', 'Weber', 'Keller', 'Navarro',
  'Vance', 'Lindqvist', 'Kowalski', 'Alvarez', 'Ferrari', 'Richter',
];

export function isHourInRange(hour: number, openHour: number, closeHour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  if (openHour === 0 && closeHour >= 24) return true;
  if (openHour < closeHour) {
    return h >= openHour && h < closeHour;
  }
  return h >= openHour || h < closeHour;
}

export function formatHour(hour: number): string {
  const wrapped = ((hour % 24) + 24) % 24;
  const h = Math.floor(wrapped);
  const m = Math.round((wrapped - h) * 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatScheduleLabel(b: BuildingDef): string {
  if (b.is24h || (b.openHour === 0 && b.closeHour >= 24)) return '24/7';
  return `${formatHour(b.openHour)}–${formatHour(b.closeHour)}`;
}

export function formatGameTime(minuteOfDay: number): string {
  const total = ((Math.floor(minuteOfDay) % 1440) + 1440) % 1440;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
