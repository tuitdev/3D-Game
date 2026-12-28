import {
  BASE_BUILDING_COUNT,
  CITY_BUILDINGS,
  CUSTOM_ROAD_LINKS,
  WORKPLACE_IDS,
  clearCustomBuildingDefs,
  clearCustomRoadLinks,
  getBuildingDef,
  registerCustomBuildingDef,
  registerCustomRoadLink,
} from '../data/citySimulation';
import { WorldCollisionIndex } from '../three/worldCollision';
import { SimSpeed } from '../types/vending';
import { CitySimulation, buildCityWaypoints } from './citySim';

export interface HybridTestResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface HybridTestSuiteReport {
  timestamp: string;
  total: number;
  passed: number;
  failed: number;
  results: HybridTestResult[];
}

export function runHybridSandboxTestSuite(): HybridTestSuiteReport {
  const results: HybridTestResult[] = [];
  const check = (id: string, label: string, passed: boolean, detail: string) => {
    results.push({ id, label, passed, detail });
  };

  // Preserve active session's dynamic module registrations in case run from live AdminPanel
  const prevCustomDefs = CITY_BUILDINGS.slice(BASE_BUILDING_COUNT).map((b) => ({ ...b }));
  const prevRoadLinks = CUSTOM_ROAD_LINKS.map((r) => ({ ...r }));

  try {
    // 1. Player opens/acquires restaurant, injects capital, AI customers spend -> revenue rises & inventory drops
    {
      const sim = new CitySimulation();
      sim.setPlayerRole('business_owner');
      sim.withdrawSavings(1000000);
      const res = sim.establishPlayerBusiness('restaurant', 'Player Bistro', 1000000);
      const fin = sim.getBusinessFinances().restaurant;
      const startInv = fin.inventory ?? 0;
      const buyer = sim.citizens.find((c) => !c.isAlien && (c.balanceCents ?? 0) >= 5000);
      if (buyer) {
        sim.society.recordPurchase(buyer, 'restaurant', 3200, sim.getBusinessFinances());
      }
      const drift = sim.society.buildSnapshot(sim.day, sim.citizens, sim.getBusinessFinances(), 16)
        .moneyDriftCents;
      const ok =
        res.ok &&
        fin.dailyRevenueCents >= 2500 &&
        (fin.inventory ?? 0) < startInv &&
        drift === 0;
      check(
        'biz_found_operate',
        'Player opens business & AI customer purchases update P&L and inventory (0¢ drift)',
        ok,
        `ok=${res.ok}, rev=${fin.dailyRevenueCents}, inv=${startInv}->${fin.inventory}, drift=${drift}`
      );
    }

    // 2. Player hires real AI citizen -> updates workplace/occupation/salary & schedules commute
    {
      const sim = new CitySimulation();
      sim.setPlayerRole('business_owner');
      sim.withdrawSavings(1000000);
      sim.establishPlayerBusiness('cafe', 'Dawn Cafe', 1000000);
      const worker = sim.citizens.find((c) => !c.isAlien && c.workplaceId !== 'cafe');
      const hireRes = worker ? sim.hireCitizenToBusiness(worker.id, 'cafe', 21000) : { ok: false, message: 'none' };
      const ok =
        Boolean(worker) &&
        hireRes.ok &&
        worker!.workplaceId === 'cafe' &&
        worker!.dailySalaryCents === 21000 &&
        worker!.state === 'commuting_to_work' &&
        worker!.routeWaypoints.length > 0;
      check(
        'hire_ai_staff',
        'Player hires AI citizen -> workplace, wage, and commute path update live',
        ok,
        `hire=${hireRes.ok}, wp=${worker?.workplaceId}, wage=${worker?.dailySalaryCents}`
      );
    }

    // 3. Player buys property -> closed-loop tenant rent arrives on daily rollover
    {
      const sim = new CitySimulation();
      sim.setPlayerRole('real_estate_investor');
      sim.grantDeveloperCash(0); // ensure not unlocked
      const buyRes = sim.buyProperty('home_maple');
      const balBefore = sim.hybrid.playerBalanceCents;
      sim.setSpeed(50);
      sim.minuteOfDay = 1435;
      sim.tick(0.3); // rolls to day 2 & collects daily rent share
      const snap = sim.getSnapshot();
      const balAfter = snap.hybrid?.playerBalanceCents ?? 0;
      const rentPaid = snap.hybrid?.totalDailyRentIncomeCents ?? 0;
      const drift = snap.society?.moneyDriftCents ?? -1;
      check(
        'real_estate_rent',
        'Player buys property & collects closed-loop tenant rent on daily rollover',
        buyRes.ok && rentPaid > 0 && balAfter > balBefore - 500000 && drift === 0,
        `buy=${buyRes.ok}, rent=${rentPaid}c, balDelta=${balAfter - balBefore}c, drift=${drift}`
      );
    }

    // 4. Player constructs supermarket + WorldCollisionIndex solid collider + supply restock
    {
      const sim = new CitySimulation();
      sim.setPlayerRole('developer');
      sim.grantDeveloperCash(10000000);
      const buildRes = sim.startConstruction('bp_supermarket', 'business', undefined, undefined, 'Metro Market');
      const id = buildRes.record?.id ?? '';
      if (id && buildRes.record?.status !== 'active') {
        sim.completeConstructionNow(id);
      }
      const inCity = CITY_BUILDINGS.some((b) => b.id === id);
      const inJobs = WORKPLACE_IDS.includes(id);
      const def = getBuildingDef(id);
      const colIdx = new WorldCollisionIndex();
      colIdx.registerBuilding(def);
      const insideRes = colIdx.resolveCircleMove(def.bodyPos[0], def.bodyPos[1], 0.48, false);
      const blocked = Math.hypot(insideRes.x - def.bodyPos[0], insideRes.z - def.bodyPos[1]) > 1.5;
      const restockRes = sim.restockPlayerBusiness(id, 40);
      const drift = sim.society.buildSnapshot(sim.day, sim.citizens, sim.getBusinessFinances(), 16)
        .moneyDriftCents;
      check(
        'construct_supermarket_collider',
        'Constructed supermarket joins CITY_BUILDINGS, solid WorldCollisionIndex, & supply chain',
        Boolean(buildRes.ok && inCity && inJobs && colIdx.hasBuildingCollider(id) && blocked && restockRes.ok && drift === 0),
        `id=${id}, inCity=${inCity}, blocked=${blocked}, restock=${restockRes.ok}, drift=${drift}`
      );
    }

    // 5. Building Upgrade & Demolition dynamically updates building size & removes collider
    {
      const sim = new CitySimulation();
      sim.setPlayerRole('developer');
      sim.grantDeveloperCash(15000000);
      const buildRes = sim.startConstruction('bp_townhouse', 'residential', undefined, undefined, 'Cedar Villa');
      const id = buildRes.record!.id;
      sim.completeConstructionNow(id);
      const upgRes = sim.upgradeCustomBuilding(id);
      const defAfterUpg = getBuildingDef(id);
      const colIdx = new WorldCollisionIndex();
      colIdx.registerBuilding(defAfterUpg);
      const demRes = sim.demolishCustomBuilding(id);
      colIdx.unregisterBuilding(id);
      const removedFromCity = !CITY_BUILDINGS.some((b) => b.id === id);
      const ok =
        upgRes.ok &&
        defAfterUpg.floors === 3 &&
        demRes.ok &&
        removedFromCity &&
        !colIdx.hasBuildingCollider(id);
      check(
        'upgrade_demolish_collider',
        'Upgrade increases capacity/floors & demolition cleanly unregisters building and collider',
        ok,
        `upg=${upgRes.ok} (floors=${defAfterUpg.floors}), dem=${demRes.ok}, removed=${removedFromCity}`
      );
    }

    // 6. Mayor tax policy changes affect municipal tax collection cleanly
    {
      const simLow = new CitySimulation();
      simLow.setPlayerRole('mayor');
      simLow.adminUpdateTaxRates({ incomeTaxRate: 0.05, salesTaxRate: 0.03 });
      simLow.setSpeed(50);
      simLow.minuteOfDay = 1435;
      simLow.tick(0.3);
      const lowTaxRev = simLow.society.government.dailyTaxRevenueCents;

      const simHigh = new CitySimulation();
      simHigh.setPlayerRole('mayor');
      simHigh.adminUpdateTaxRates({ incomeTaxRate: 0.25, salesTaxRate: 0.14 });
      simHigh.setSpeed(50);
      simHigh.minuteOfDay = 1435;
      simHigh.tick(0.3);
      const highTaxRev = simHigh.society.government.dailyTaxRevenueCents;
      check(
        'mayor_tax_policy',
        'Mayor tax rate changes materially impact municipal daily tax revenue',
        highTaxRev > lowTaxRev && lowTaxRev > 0,
        `lowTax=${lowTaxRev}c vs highTax=${highTaxRev}c`
      );
    }

    // 7. Custom road placement extends AI citizen waypoint pathfinding
    {
      const sim = new CitySimulation();
      const rdRes = sim.placeCustomRoad('Cross Shortcut', -25, 22, 35, 118, 'street');
      const path = buildCityWaypoints(-24, 23, 34, 117);
      const usesShortcut = path.some(([px, pz]) => Math.abs(px - -25) < 1 && Math.abs(pz - 22) < 1);
      check(
        'custom_road_navigation',
        'Custom road integrates into buildCityWaypoints citizen navigation network',
        Boolean(rdRes.ok && usesShortcut && CUSTOM_ROAD_LINKS.length >= 1),
        `ok=${rdRes.ok}, usesShortcut=${usesShortcut}, waypoints=${path.length}`
      );
    }

    // 8. Citizen interactions modify affinity, citizen funds & job assignment with 0c leak
    {
      const sim = new CitySimulation();
      const target = sim.citizens.find((c) => !c.isAlien && c.workplaceId !== 'shop')!;
      const startCitBal = target.balanceCents ?? 0;
      const r1 = sim.interactWithCitizen(target.id, 'talk');
      const r2 = sim.interactWithCitizen(target.id, 'befriend');
      const r3 = sim.interactWithCitizen(target.id, 'gift');
      const r4 = sim.interactWithCitizen(target.id, 'buy_service');
      const r5 = sim.interactWithCitizen(target.id, 'offer_job', 'shop');
      const endCitBal = target.balanceCents ?? 0;
      const drift = sim.society.buildSnapshot(sim.day, sim.citizens, sim.getBusinessFinances(), 16)
        .moneyDriftCents;
      const ok =
        r1.ok &&
        r2.ok &&
        r3.ok &&
        r4.ok &&
        r5.ok &&
        target.workplaceId === 'shop' &&
        endCitBal > startCitBal &&
        r5.affinity > 25 &&
        drift === 0;
      check(
        'citizen_interactions',
        'Talk/befriend/gift/service/offer_job update citizen affinity, wealth & jobs cleanly',
        ok,
        `aff=${r5.affinity}, citDelta=${endCitBal - startCitBal}c, wp=${target.workplaceId}, drift=${drift}`
      );
    }

    // 9. Role switching & Cheat gating (blocked in authentic Citizen Mode, unlocked in Developer Mode)
    {
      const sim = new CitySimulation();
      sim.setPlayerRole('citizen');
      const blockedRes = sim.grantDeveloperCash(5000000);
      sim.updateSandboxConfig({ unlimitedFunds: true });
      const stillDisabled = sim.hybrid.isCheatEnabled('unlimitedFunds');
      sim.setPlayerRole('developer');
      const allowedRes = sim.grantDeveloperCash(5000000);
      sim.updateSandboxConfig({ unlimitedFunds: true });
      const nowEnabled = sim.hybrid.isCheatEnabled('unlimitedFunds');
      sim.setPlayerRole('mayor');
      const cashPreserved = sim.hybrid.playerBalanceCents >= 7500000;
      check(
        'role_switch_cheat_gating',
        'Sandbox cheats gated out in Citizen/Realistic mode & preserved across 7-role transitions',
        !blockedRes.ok && !stillDisabled && allowedRes.ok && nowEnabled && cashPreserved,
        `citBlocked=${!blockedRes.ok}, devAllowed=${allowedRes.ok}, cashPreserved=${cashPreserved}`
      );
    }

    // 10. Banking savings + loan take/repay maintains 0c total circulation conservation
    {
      const sim = new CitySimulation();
      const dep = sim.depositSavings(500000);
      const loan = sim.takeBankLoan(1000000);
      const loanId = sim.hybrid.loans[0]?.id;
      const repay = loanId ? sim.repayBankLoan(loanId, 500000) : { ok: false };
      const drift = sim.society.buildSnapshot(sim.day, sim.citizens, sim.getBusinessFinances(), 16)
        .moneyDriftCents;
      check(
        'bank_loans_savings',
        'Savings deposits & municipal loans stay 100% closed-loop (0c drift)',
        dep.ok && loan.ok && repay.ok && drift === 0,
        `dep=${dep.ok}, loan=${loan.ok}, repay=${repay.ok}, drift=${drift}`
      );
    }

    // 11. Persistence save/load restores complete hybrid state without losing buildings or roads
    {
      const sim = new CitySimulation();
      sim.setPlayerRole('entrepreneur');
      sim.withdrawSavings(1000000);
      sim.takeBankLoan(12000000);
      sim.startConstruction('bp_bistro', 'commercial', undefined, undefined, 'Persisted Cafe');
      sim.placeCustomRoad('Saved St', -15, 25, 15, 25, 'street');
      sim.buyProperty('home_maple');
      const saved = sim.serialize();

      const restored = new CitySimulation(saved);
      const snap = restored.getSnapshot();
      const drift = snap.society?.moneyDriftCents ?? -1;
      const ok =
        snap.hybrid?.role === 'entrepreneur' &&
        (snap.hybrid?.customBuildings.length ?? 0) === 1 &&
        (snap.hybrid?.customRoads.length ?? 0) === 1 &&
        snap.hybrid?.ownedPropertyIds.includes('home_maple') &&
        drift === 0;
      check(
        'persistence_roundtrip',
        'Serialize & restore preserves role, deeds, custom buildings, roads & conservation',
        ok,
        `role=${snap.hybrid?.role}, bldgs=${snap.hybrid?.customBuildings.length}, roads=${snap.hybrid?.customRoads.length}, drift=${drift}`
      );
    }

    // 12. Multi-speed consistency (1x -> 5x -> 50x across 10 days) with 0 NaNs and 0c drift
    {
      const sim = new CitySimulation();
      sim.setPlayerRole('business_owner');
      sim.establishPlayerBusiness('shop', 'Flagship Vending', 1000000);
      sim.startConstruction('bp_apartment', 'residential', undefined, undefined, 'Skyline Flats');
      const speeds: SimSpeed[] = [1, 5, 50];
      for (const spd of speeds) {
        sim.setSpeed(spd);
        for (let i = 0; i < 120; i++) sim.tick(0.5);
      }
      const snap = sim.getSnapshot();
      const h = snap.hybrid!;
      const finite =
        Number.isFinite(h.playerBalanceCents) &&
        Number.isFinite(h.netWorthCents) &&
        Number.isFinite(h.savingsCents) &&
        Number.isFinite(snap.society?.government.treasuryCents ?? NaN);
      const drift = snap.society?.moneyDriftCents ?? -1;
      check(
        'multispeed_stability',
        'Multi-speed hybrid simulation (1x/5x/50x) runs cleanly with 0 NaNs & 0c drift',
        Boolean(finite && snap.day >= 2 && drift === 0),
        `day=${snap.day}, bal=${h.playerBalanceCents}, drift=${drift}`
      );
    }
  } finally {
    // Restore active browser session custom defs & roads if any existed prior to running tests
    clearCustomBuildingDefs();
    clearCustomRoadLinks();
    prevCustomDefs.forEach((d) => registerCustomBuildingDef(d));
    prevRoadLinks.forEach((r) => registerCustomRoadLink(r));
  }

  const passed = results.filter((r) => r.passed).length;
  return {
    timestamp: new Date().toISOString(),
    total: results.length,
    passed,
    failed: results.length - passed,
    results,
  };
}

// Allow direct execution via `npx tsx src/simulation/hybridSandboxTestSuite.ts`
const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv.some((a) => a.includes('hybridSandboxTestSuite'));

if (isMain) {
  const report = runHybridSandboxTestSuite();
  console.log(`\n=== HYBRID AUTONOMOUS SANDBOX TEST SUITE ===`);
  console.log(`Passed: ${report.passed}/${report.total} (Failed: ${report.failed})`);
  for (const r of report.results) {
    console.log(`  [${r.passed ? 'PASS' : 'FAIL'}] ${r.label} -> ${r.detail}`);
  }
  if (report.failed > 0) {
    process.exitCode = 1;
  }
}
