import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialProjectState } from '../data/seedData';
import {
  buildOfflineStoAuditReport,
  computeAreaBreakdown,
  computeDataSheetSnapshot,
  computeDisciplineBreakdown,
  computeExecutiveKpis,
  computeHeatmapMatrix,
  computeManpowerProductivity,
  computeParetoAnalysis,
  computeSCurveSeries,
} from './analytics';
import {
  buildSampleMspCsvString,
  convertMappedRowsToTasks,
  parseCsvText,
  parseMspXmlText,
  parseWorkHours,
  suggestColumnMapping,
} from './mspParser';
import { buildFreshProjectFromMspBaseline } from './baselineBuilder';

test('seed dataset baseline man-hours strictly equals 29,456', () => {
  const state = createInitialProjectState();
  const totalBaseline = state.tasks.reduce((sum, t) => sum + t.baselineWork, 0);
  assert.equal(totalBaseline, 29456);
});

test('executive KPIs calculate weighted progress, SPI, variance, and EAC accurately', () => {
  const state = createInitialProjectState();
  const kpis = computeExecutiveKpis(state, {
    reportDay: 10,
    discipline: 'ALL',
    area: 'ALL',
  });

  assert.equal(kpis.totalBaselineHours, 29456);
  assert.ok(kpis.actualProgressPct > 55 && kpis.actualProgressPct < 75);
  assert.ok(kpis.plannedProgressPct > 60 && kpis.plannedProgressPct < 80);
  assert.equal(
    Math.round((kpis.actualProgressPct - kpis.plannedProgressPct) * 10) / 10,
    kpis.variancePct
  );
  assert.ok(kpis.spi > 0.8 && kpis.spi < 1.0);
  assert.ok(kpis.forecastFinishDay > state.totalDurationDays && kpis.forecastFinishDay <= 20);
  assert.ok(kpis.forecastDelayDays > 0);
  assert.ok(kpis.manpowerTodayTotal > 300);
});

test('global discipline & area filters dynamically narrow KPIs and totals', () => {
  const state = createInitialProjectState();
  const allKpis = computeExecutiveKpis(state, { reportDay: 10, discipline: 'ALL', area: 'ALL' });
  const mechCoreKpis = computeExecutiveKpis(state, {
    reportDay: 10,
    discipline: 'Mechanical',
    area: 'Core',
  });

  assert.equal(mechCoreKpis.totalBaselineHours, 12170);
  assert.ok(mechCoreKpis.totalBaselineHours < allKpis.totalBaselineHours);
  assert.notEqual(mechCoreKpis.actualProgressPct, allKpis.actualProgressPct);
});

test('manual task edit dynamically updates KPIs and S-Curve actuals', () => {
  const state = createInitialProjectState();
  const before = computeExecutiveKpis(state, { reportDay: 10, discipline: 'ALL', area: 'ALL' });

  state.tasks[0] = {
    ...state.tasks[0],
    percentComplete: 100,
    actualWork: state.tasks[0].baselineWork,
    isManualOverride: true,
    overriddenFields: ['percentComplete', 'actualWork'],
  };

  const after = computeExecutiveKpis(state, { reportDay: 10, discipline: 'ALL', area: 'ALL' });
  assert.ok(after.actualProgressPct > before.actualProgressPct);
  assert.equal(after.manualOverrideCount, 1);

  const scurve = computeSCurveSeries(state, { reportDay: 10, discipline: 'ALL', area: 'ALL' });
  assert.equal(scurve.length, 18);
  assert.equal(scurve[9].actualPct, after.actualProgressPct);
  assert.equal(scurve[10].actualPct, null);
  assert.ok(scurve[17].forecastPct !== null && scurve[17].forecastPct >= 90);
});

test('4x3 Heatmap covers all 12 discipline-area intersections and Pareto reaches 100%', () => {
  const state = createInitialProjectState();
  const filters = { reportDay: 10, discipline: 'ALL' as const, area: 'ALL' as const };
  const heatmap = computeHeatmapMatrix(state, filters);
  assert.equal(heatmap.length, 12);
  for (const cell of heatmap) {
    assert.ok(cell.baselineHours > 0, `Expected hours > 0 for ${cell.discipline}/${cell.area}`);
  }

  const discs = computeDisciplineBreakdown(state, filters);
  const areas = computeAreaBreakdown(state, filters);
  assert.equal(discs.length, 4);
  assert.equal(areas.length, 3);
  assert.equal(
    discs.reduce((s, d) => s + d.baselineHours, 0),
    29456
  );
  assert.equal(
    areas.reduce((s, a) => s + a.baselineHours, 0),
    29456
  );

  const pareto = computeParetoAnalysis(state.issues, filters);
  assert.ok(pareto.length >= 5);
  assert.ok(pareto[0].impactHours >= pareto[1].impactHours);
  assert.equal(pareto[pareto.length - 1].cumulativePct, 100);

  const prod = computeManpowerProductivity(state.manpowerLogs, 'ALL');
  assert.equal(prod.length, 10);
  assert.ok(prod[9].hoursPerPersonDay > 5 && prod[9].hoursPerPersonDay < 10);
});

test('MSP parser handles ISO-8601 duration, CSV round-trip, XML tasks, and manual override preservation', () => {
  assert.equal(parseWorkHours('PT120H30M0S'), 121);
  assert.equal(parseWorkHours('3,850 hrs'), 3850);
  assert.equal(parseWorkHours('۲۴۲۰ ساعت'), 2420);

  const state = createInitialProjectState();
  // Mark task 0 as manually overridden
  state.tasks[0].percentComplete = 88;
  state.tasks[0].isManualOverride = true;
  state.tasks[0].overriddenFields = ['percentComplete'];

  const csv = buildSampleMspCsvString(state.tasks);
  const preview = parseCsvText(csv, 'test_msp.csv');
  assert.equal(preview.rawRows.length, 24);
  assert.equal(preview.suggestedMapping.taskName, 'Task Name');
  assert.equal(preview.suggestedMapping.baselineWork, 'Baseline Work');

  const merged = convertMappedRowsToTasks(
    preview.rawRows,
    preview.suggestedMapping,
    state.tasks,
    true
  );
  assert.equal(merged.length, 24);
  // Preserved manual override on task 0
  assert.equal(merged[0].percentComplete, 88);
  assert.equal(merged[0].isManualOverride, true);
  // Updated mspOriginal reflects incoming CSV value
  assert.ok(merged[0].mspOriginal && merged[0].mspOriginal.percentComplete >= 88);

  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <Project>
    <Tasks>
      <Task><UID>0</UID><Name>Root</Name><Summary>1</Summary></Task>
      <Task>
        <UID>1</UID><WBS>1.1.1</WBS><Name>اورهال کمپرسور گاز پروسس</Name>
        <Summary>0</Summary><BaselineWork>PT1200H0M0S</BaselineWork>
        <ActualWork>PT720H0M0S</ActualWork><PercentComplete>60</PercentComplete>
        <Start>2026-12-22T08:00:00</Start><Finish>2027-01-03T17:00:00</Finish>
        <Critical>1</Critical>
      </Task>
    </Tasks>
  </Project>`;
  const xmlPreview = parseMspXmlText(sampleXml, 'schedule.xml');
  assert.equal(xmlPreview.rawRows.length, 1);
  assert.equal(xmlPreview.rawRows[0]['Baseline Work'], 1200);
  assert.equal(xmlPreview.rawRows[0]['Critical'], 'Yes');

  const persianMapping = suggestColumnMapping([
    'کد WBS',
    'نام فعالیت',
    'گرایش',
    'ناحیه',
    'نفر-ساعت برنامه',
    'درصد پیشرفت',
  ]);
  assert.equal(persianMapping.wbs, 'کد WBS');
  assert.equal(persianMapping.taskName, 'نام فعالیت');
  assert.equal(persianMapping.discipline, 'گرایش');
  assert.equal(persianMapping.area, 'ناحیه');
});

test('Data Sheet snapshot computes exact attached Excel Day 13 metrics, Pie shares = 100%, Radar & Diverging Variance', () => {
  const state = createInitialProjectState();
  assert.equal(state.dataSheetRows.length, 18);

  const snap = computeDataSheetSnapshot(state.dataSheetRows);
  assert.equal(snap.activeDay, 13);
  assert.equal(snap.activeDateJalali, '1405/10/02');
  assert.equal(snap.overhaulActualHrs, 29628);
  assert.equal(snap.overhaulPlanHrs, 29959);
  assert.equal(snap.totalBaselinePlanHrs, 31767);
  assert.equal(snap.overhaulActualPct, 92);
  assert.equal(snap.overhaulPlanPct, 94);
  assert.equal(snap.overhaulPlanFixPct, 92);
  assert.equal(snap.variancePct, -2);
  assert.equal(snap.disciplineDonuts.length, 4);
  assert.equal(snap.areaDonuts.length, 3);
  assert.equal(snap.radarSeries.length, 7);
  assert.equal(snap.divergingVariance.length, 7);

  // Verify Pie shares sum to ~100%
  const discShareSum = snap.disciplinePie.reduce((s, d) => s + d.sharePct, 0);
  const areaShareSum = snap.areaPie.reduce((s, a) => s + a.sharePct, 0);
  assert.ok(discShareSum >= 99.8 && discShareSum <= 100.2, `discShareSum=${discShareSum}`);
  assert.ok(areaShareSum >= 99.8 && areaShareSum <= 100.2, `areaShareSum=${areaShareSum}`);

  // Verify Mechanical Day 13 exact numbers
  const mech = snap.disciplineDonuts.find((d) => d.key === 'Mechanical');
  assert.ok(mech);
  assert.equal(mech.actualHrs, 23498);
  assert.equal(mech.actualPct, 90);
});

test('Offline deterministic STO engineering audit produces structured Persian report without internet', () => {
  const state = createInitialProjectState();
  const report = buildOfflineStoAuditReport(state, {
    reportDay: 10,
    discipline: 'ALL',
    area: 'ALL',
  });
  assert.ok(report.includes('29,628') || report.includes('۲۹,۶۲۸') || report.includes('۹۲'));
  assert.ok(report.includes('مسیر بحرانی'));
  assert.ok(report.length > 250);
});

test('MSP Baseline fresh-start builder regenerates S-Curve, Data Sheet baselines, and clean Day 1 zero actuals', () => {
  const base = createInitialProjectState();
  const fresh = buildFreshProjectFromMspBaseline(base.tasks, base, {
    projectName: 'اورهال بهار ۱۴۰۶ واحد PERED',
    plantUnit: base.plantUnit,
    overhaulCycle: 'دوره ۱۴ روزه بهار ۱۴۰۶',
    startDateJalali: '1406/02/01',
    totalDurationDays: 14,
    currentReportDay: 1,
    fileName: 'Spring_1406_Baseline.xlsx',
    zeroOutActuals: true,
    keepSupervisors: true,
    keepContractors: true,
  });

  assert.equal(fresh.projectName, 'اورهال بهار ۱۴۰۶ واحد PERED');
  assert.equal(fresh.totalDurationDays, 14);
  assert.equal(fresh.currentReportDay, 1);
  assert.equal(fresh.dailyProgress.length, 14);
  assert.equal(fresh.dataSheetRows.length, 14);
  assert.equal(fresh.dailyProgress[13].baselineCumPct, 100);
  assert.equal(fresh.dailyProgress[0].actualCumPct, 0);
  assert.equal(fresh.dailyProgress[1].actualCumPct, null);
  assert.equal(fresh.dataSheetRows[13].overhaulPlanHrs, 29456);
  assert.equal(fresh.tasks.every((t) => t.percentComplete === 0 && t.actualWork === 0), true);
  assert.equal(fresh.supervisors.length, base.supervisors.length);
  assert.equal(fresh.issues.length, 0);
});


