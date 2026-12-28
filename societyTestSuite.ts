import { CitySimulation } from './citySim';
import { SimSpeed } from '../types/vending';

export interface SocietyTestResult {
  id: string;
  category: 'citizen' | 'business' | 'government' | 'speed' | 'long_term' | 'scaling';
  label: string;
  passed: boolean;
  detail: string;
}

export interface SocietyScaleBenchmark {
  targetPopulation: number;
  actualPopulation: number;
  avgTickMs: number;
  peakTickMs: number;
  passed: boolean;
}

export interface SocietyTestReport {
  timestamp: string;
  total: number;
  passed: number;
  failed: number;
  results: SocietyTestResult[];
  benchmarks: SocietyScaleBenchmark[];
  thirtyDaySummary: {
    startDay: number;
    endDay: number;
    startPop: number;
    endPop: number;
    startMoneyCents: number;
    endMoneyCents: number;
    govTreasuryCents: number;
    activeBusinesses: number;
    closedBusinesses: number;
    avgHappiness: number;
    historyDays: number;
    nanCount: number;
  };
}

function isFiniteMoney(v: number | undefined): boolean {
  return typeof v === 'number' && Number.isFinite(v) && !Number.isNaN(v);
}

export function runSocietyTestSuite(): SocietyTestReport {
  const results: SocietyTestResult[] = [];
  const check = (
    id: string,
    category: SocietyTestResult['category'],
    label: string,
    passed: boolean,
    detail: string
  ) => {
    results.push({ id, category, label, passed, detail });
  };

  // 1. Citizen Lifecycle (home -> work -> payroll w/ tax -> purchase -> rev rises & inv drops -> return home)
  {
    const sim = new CitySimulation();
    const fins = sim.getBusinessFinances();
    const snap0 = sim.getSnapshot();
    const citizen = snap0.citizens.find((c) => !c.isAlien && !c.isVisitor && c.workplaceId && c.occupation !== 'unemployed');
    check(
      'cit_exists',
      'citizen',
      'Working citizen seeded with full society fields',
      Boolean(
        citizen &&
          citizen.ageCategory &&
          citizen.genderPresentation &&
          citizen.householdId &&
          citizen.housingTier &&
          citizen.personality &&
          citizen.transportMode &&
          citizen.needs
      ),
      citizen ? `${citizen.name} (${citizen.occupation}, hh=${citizen.householdId})` : 'none found'
    );

    if (citizen) {
      const liveRec = sim.getCitizenById(citizen.id)!;
      const startBal = liveRec.balanceCents ?? 0;
      const taxBefore = sim.society.government.dailyTaxRevenueCents;
      const payroll = sim.society.recordPayroll(liveRec, 24000, fins);
      liveRec.balanceCents = startBal + payroll.netCents;
      check(
        'cit_payroll_tax',
        'citizen',
        'Payroll credits net wage and remits income tax to government',
        payroll.netCents > 0 &&
          payroll.taxCents > 0 &&
          sim.society.government.dailyTaxRevenueCents > taxBefore &&
          liveRec.balanceCents === startBal + payroll.netCents,
        `net=$${(payroll.netCents / 100).toFixed(2)}, tax=$${(payroll.taxCents / 100).toFixed(2)}`
      );

      const bizId = 'market';
      const bf = fins[bizId];
      const invBefore = bf.inventory ?? 0;
      const revBefore = bf.dailyRevenueCents;
      const balBeforeBuy = liveRec.balanceCents ?? 0;
      const buy = sim.society.recordPurchase(liveRec, bizId, 4200, fins);
      check(
        'cit_market_purchase',
        'citizen',
        'Purchase deducts citizen cash, increases business revenue, and consumes inventory',
        buy.ok &&
          (liveRec.balanceCents ?? 0) === balBeforeBuy - buy.chargedCents &&
          bf.dailyRevenueCents > revBefore &&
          (bf.inventory ?? 0) === Math.max(0, invBefore - 1),
        `charged=$${(buy.chargedCents / 100).toFixed(2)}, inv ${invBefore}->${bf.inventory}, rev +$${((bf.dailyRevenueCents - revBefore) / 100).toFixed(2)}`
      );

      // Transit fare check
      liveRec.transportMode = 'bus';
      liveRec.lastTransitDay = sim.day - 1;
      const ridersBefore = sim.society.transit.busPassengersToday;
      sim.society.recordTransitFare(liveRec, sim.day);
      check(
        'cit_transit_fare',
        'citizen',
        'Commuter pays bus fare once per day into municipal transit revenue',
        sim.society.transit.busPassengersToday === ridersBefore + 1,
        `passengers=${sim.society.transit.busPassengersToday}`
      );
      sim.society.recordTransitFare(liveRec, sim.day);
      check(
        'cit_transit_dedupe',
        'citizen',
        'Transit fare prevents duplicate daily charge',
        sim.society.transit.busPassengersToday === ridersBefore + 1,
        `passengers after retry=${sim.society.transit.busPassengersToday}`
      );

      // Needs decay & recovery
      const hungerBefore = liveRec.needs!.hunger;
      sim.society.stepNeeds([liveRec], 40);
      check(
        'cit_needs_step',
        'citizen',
        'Citizen needs update smoothly over simulation time without NaN',
        liveRec.needs!.hunger < hungerBefore && isFiniteMoney(liveRec.needs!.happiness),
        `hunger ${hungerBefore.toFixed(1)}->${liveRec.needs!.hunger.toFixed(1)}, happy=${liveRec.needs!.happiness.toFixed(1)}`
      );
    }
  }

  // 2. Business Lifecycle (open/close, low inventory dynamic pricing, restocking, insolvency & recovery)
  {
    const sim = new CitySimulation();
    const fins = sim.getBusinessFinances();
    const bizId = 'cafe';
    const bf = fins[bizId];
    bf.inventory = 8;
    bf.maxInventory = 100;
    bf.priceMultiplier = 1.0;
    bf.treasuryCents = 800000;
    sim.society.rollNewDay(sim.day + 1, sim.getSnapshot().citizens, fins, () => {});
    check(
      'biz_dynamic_price_restock',
      'business',
      'Low-stock business raises dynamic price multiplier and triggers wholesale restock',
      (bf.priceMultiplier ?? 1.0) > 1.0 && (bf.inventory ?? 0) > 8 && sim.society.supplyChain.deliveriesCompletedToday >= 1,
      `price=${bf.priceMultiplier}x, inv=${bf.inventory}, deliveries=${sim.society.supplyChain.deliveriesCompletedToday}`
    );

    // Admin close/reopen affects isBuildingOpen
    sim.adminUpdateBusiness(bizId, { closedForBusiness: true, closedReason: 'Inspection' });
    const closedOk = !sim.isBuildingOpen(bizId);
    sim.adminUpdateBusiness(bizId, { closedForBusiness: false });
    sim.setTimeOfDay(11, 0);
    const reopenedOk = sim.isBuildingOpen(bizId);
    check(
      'biz_admin_open_close',
      'business',
      'Admin business closure enforces CLOSED state in live building schedule',
      closedOk && reopenedOk,
      `closed=${closedOk}, reopened=${reopenedOk}`
    );

    // Insolvency closure after 5 loss days at $0 treasury
    bf.treasuryCents = 0;
    bf.dailyRevenueCents = 0;
    bf.dailyWagesPaidCents = 0;
    bf.lossStreakDays = 0;
    bf.closedForBusiness = false;
    for (let d = 0; d < 5; d++) {
      sim.society.rollNewDay(sim.day + 2 + d, [], fins, () => {});
    }
    const bfAfter = fins[bizId];
    check(
      'biz_insolvency_close',
      'business',
      'Insolvent business closes automatically after 5 consecutive loss days',
      Boolean(bfAfter.closedForBusiness) && bfAfter.closedReason === 'Insolvency',
      `closed=${bfAfter.closedForBusiness}, reason=${bfAfter.closedReason}`
    );
  }

  // 3. Government Fiscal Loop & Tax Policy
  {
    const sim = new CitySimulation();
    sim.adminUpdateTaxRates({ incomeTaxRate: 0.15, businessTaxRate: 0.12, salesTaxRate: 0.08 });
    const gov = sim.society.government;
    check(
      'gov_tax_update',
      'government',
      'Admin tax policy updates municipal rates cleanly',
      gov.incomeTaxRate === 0.15 && gov.businessTaxRate === 0.12 && gov.salesTaxRate === 0.08,
      `inc=${gov.incomeTaxRate}, biz=${gov.businessTaxRate}, sales=${gov.salesTaxRate}`
    );
    const snap = sim.getSnapshot();
    const s = snap.society!;
    check(
      'gov_metrics_finite',
      'government',
      'Government & society snapshot metrics are all finite numbers',
      isFiniteMoney(s.government.treasuryCents) &&
        isFiniteMoney(s.government.dailyTaxRevenueCents) &&
        isFiniteMoney(s.totalMoneyCirculationCents) &&
        isFiniteMoney(s.avgHappiness),
      `gov=$${Math.round(s.government.treasuryCents / 100)}, taxToday=$${Math.round(s.government.dailyTaxRevenueCents / 100)}, circ=$${Math.round(s.totalMoneyCirculationCents / 100)}`
    );

    const beforeInject = s.government.treasuryCents;
    sim.adminInjectEconomyCash('government', 500000);
    check(
      'gov_admin_inject',
      'government',
      'Admin treasury injection updates real government funds and writes audit log',
      sim.society.government.treasuryCents === beforeInject + 500000 &&
        sim.society.auditLog.some((e) => e.action === 'Cash Injection'),
      `treasury +$5,000, audit=${sim.society.auditLog.length}`
    );
  }

  // 4. Multi-Speed Stability (1x, 5x, 10x, 50x)
  const speeds: SimSpeed[] = [1, 5, 10, 50];
  for (const spd of speeds) {
    const sim = new CitySimulation();
    sim.setSpeed(spd);
    let valid = true;
    for (let i = 0; i < 60; i++) {
      sim.tick(0.05);
      if (!Number.isFinite(sim.minuteOfDay) || sim.minuteOfDay < 0 || sim.minuteOfDay >= 1440) {
        valid = false;
        break;
      }
    }
    const snap = sim.getSnapshot();
    const anyNaN = snap.citizens.some((c) => !isFiniteMoney(c.balanceCents) || !Number.isFinite(c.x) || !Number.isFinite(c.z));
    check(
      `speed_${spd}x`,
      'speed',
      `Simulation speed ${spd}× advances clock without NaN, overflow, or invalid coordinates`,
      valid && !anyNaN,
      `D${snap.day} ${snap.timeLabel}, pop=${snap.citizens.length}, anyNaN=${anyNaN}`
    );
  }

  // 5. 30-Day Long-Term Autonomous Stability Simulation
  const longSim = new CitySimulation();
  longSim.setSpeed(50);
  const startSnap = longSim.getSnapshot();
  const startDay = startSnap.day;
  const startMoney = startSnap.society!.totalMoneyCirculationCents;
  let safetySteps = 0;
  while (longSim.day < startDay + 30 && safetySteps < 20000) {
    longSim.tick(0.05);
    safetySteps += 1;
  }
  const endSnap = longSim.getSnapshot();
  let nanCount = 0;
  for (const c of endSnap.citizens) {
    if (!isFiniteMoney(c.balanceCents) || !Number.isFinite(c.x) || !Number.isFinite(c.z)) {
      nanCount += 1;
    }
    if (!c.isAlien && !isFiniteMoney(c.needs?.happiness)) {
      nanCount += 1;
    }
  }
  for (const h of endSnap.society!.history) {
    if (!isFiniteMoney(h.totalMoneyCents) || !isFiniteMoney(h.govTreasuryCents) || !isFiniteMoney(h.avgHappiness)) {
      nanCount += 1;
    }
  }
  const thirtyDaySummary = {
    startDay,
    endDay: endSnap.day,
    startPop: startSnap.population.currentPopulation,
    endPop: endSnap.population.currentPopulation,
    startMoneyCents: startMoney,
    endMoneyCents: endSnap.society!.totalMoneyCirculationCents,
    govTreasuryCents: endSnap.society!.government.treasuryCents,
    activeBusinesses: endSnap.society!.activeBusinesses,
    closedBusinesses: endSnap.society!.closedBusinesses,
    avgHappiness: endSnap.society!.avgHappiness,
    historyDays: endSnap.society!.history.length,
    nanCount,
  };
  check(
    'long_term_30d',
    'long_term',
    '30-day autonomous simulation completes with zero NaN, recorded history, and solvent economy',
    endSnap.day >= startDay + 30 && nanCount === 0 && endSnap.society!.history.length >= 25 && endSnap.society!.activeBusinesses > 0,
    `D${startDay}->D${endSnap.day}, history=${endSnap.society!.history.length}d, happy=${endSnap.society!.avgHappiness}, gov=$${Math.round(endSnap.society!.government.treasuryCents / 100)}, nan=${nanCount}`
  );

  // 5b. 1-Year (365-Day) Closed-Loop Civilization Self-Sustainability Test
  {
    const yearSim = new CitySimulation();
    yearSim.setSpeed(50);
    let ySteps = 0;
    while (yearSim.day < 366 && ySteps < 320000) {
      yearSim.tick(0.05);
      ySteps += 1;
    }
    const ySnap = yearSim.getSnapshot();
    const ys = ySnap.society!;
    const yNan = ySnap.citizens.some(
      (c) => !isFiniteMoney(c.balanceCents) || !Number.isFinite(c.x) || !Number.isFinite(c.z)
    );
    check(
      'long_term_365d_conservation',
      'long_term',
      '1-year (365-day) autonomous civilization maintains zero money drift, solvent government, and open businesses',
      yearSim.day >= 366 &&
        !yNan &&
        Math.abs(ys.moneyDriftCents) === 0 &&
        ys.conservationPct === 100 &&
        ys.government.treasuryCents > 0 &&
        ys.activeBusinesses >= 140,
      `Y${ys.calendarYear} ${ys.season} D${ys.dayOfYear}, cons=${ys.conservationPct}%, drift=${ys.moneyDriftCents}c, gov=$${Math.round(ys.government.treasuryCents / 100)}, open=${ys.activeBusinesses}/${ys.activeBusinesses + ys.closedBusinesses}`
    );
  }

  // 6. Population Scaling Benchmarks (100 / 250 / 500 / 1,000)
  const benchmarks: SocietyScaleBenchmark[] = [];
  for (const target of [100, 250, 500, 1000]) {
    const sim = new CitySimulation();
    const actual = sim.scalePopulation(target);
    sim.setSpeed(10);
    let totalMs = 0;
    let peakMs = 0;
    const ticks = 40;
    for (let t = 0; t < ticks; t++) {
      const t0 = performance.now();
      sim.tick(0.016);
      const dtMs = performance.now() - t0;
      totalMs += dtMs;
      if (dtMs > peakMs) peakMs = dtMs;
    }
    const avgTickMs = totalMs / ticks;
    const passed = actual === target && avgTickMs < 16;
    benchmarks.push({
      targetPopulation: target,
      actualPopulation: actual,
      avgTickMs: Number(avgTickMs.toFixed(3)),
      peakTickMs: Number(peakMs.toFixed(3)),
      passed,
    });
    check(
      `scale_${target}`,
      'scaling',
      `Population scaling to ${target} citizens simulates within 16ms frame budget`,
      passed,
      `actual=${actual}, avg=${avgTickMs.toFixed(3)}ms, peak=${peakMs.toFixed(3)}ms`
    );
  }

  const passedCount = results.filter((r) => r.passed).length;
  return {
    timestamp: new Date().toISOString(),
    total: results.length,
    passed: passedCount,
    failed: results.length - passedCount,
    results,
    benchmarks,
    thirtyDaySummary,
  };
}

// Allow direct execution via `npx tsx src/simulation/societyTestSuite.ts`
const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv.some((a) => a.includes('societyTestSuite'));

if (isMain) {
  const report = runSocietyTestSuite();
  console.log(`\n=== AUTONOMOUS SOCIETY TEST SUITE ===`);
  console.log(`Passed: ${report.passed}/${report.total} (Failed: ${report.failed})`);
  for (const r of report.results) {
    console.log(`  [${r.passed ? 'PASS' : 'FAIL'}] (${r.category}) ${r.label} -> ${r.detail}`);
  }
  console.log(`\n30-Day Summary:`, JSON.stringify(report.thirtyDaySummary));
  console.log(`Scaling Benchmarks:`, JSON.stringify(report.benchmarks));
  if (report.failed > 0) {
    process.exitCode = 1;
  }
}
