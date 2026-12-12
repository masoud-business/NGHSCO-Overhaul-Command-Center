import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialProjectState, SEED_TASKS } from '../data/seedData';
import { ATTACHED_EXCEL_DATA_SHEET } from '../data/realDataSheet';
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
import {
  applyDualStartDatesToState,
  buildFreshProjectFromMspBaseline,
} from './baselineBuilder';
import { deduplicateTasks } from './storage';
import {
  applyWeatherForecastToState,
  buildDeterministicNeyrizForecast,
  jalaliToGregorianIso,
} from './weatherForecast';

test('default initial state uses attached Overhaul_1405_09_18.2BASELINE0.xml (30,021 hrs, 1,553 tasks, 22 days, 24 resources)', () => {
  const state = createInitialProjectState();
  const totalBaseline = state.tasks.reduce((sum, t) => sum + t.baselineWork, 0);
  assert.equal(totalBaseline, 30021);
  assert.equal(state.tasks.length, 1553);
  assert.equal(state.totalDurationDays, 22);
  assert.equal(state.chartStartDateJalali, '1405/09/18');
  assert.equal(state.startDateJalali, '1405/09/20');
  assert.equal(state.dailyProgress.length, 22);
  assert.equal(state.dailyProgress[0].dateJalali, '1405/09/18');
  assert.equal(state.dailyProgress[21].dateJalali, '1405/10/09');
  assert.equal(state.dailyProgress[0].baselineCumPct, 0);
  assert.equal(state.dailyProgress[1].baselineCumPct, 0);
  assert.equal(state.dailyProgress[21].baselineCumPct, 100);
  assert.equal(state.manpowerLogs[0].entries.length, 24);
  assert.equal(state.supervisors.length, 8);
});

test('executive KPIs and S-Curve accurately compute metrics on default XML baseline & manual task edits', () => {
  const state = createInitialProjectState();
  const kpisBefore = computeExecutiveKpis(state, {
    reportDay: 1,
    discipline: 'ALL',
    area: 'ALL',
  });

  assert.equal(kpisBefore.totalBaselineHours, 30021);
  assert.equal(kpisBefore.totalTaskCount, 1553);
  assert.equal(kpisBefore.spi, 1);
  assert.equal(kpisBefore.forecastFinishDay, 22);
  assert.equal(kpisBefore.forecastDelayDays, 0);

  // Manual task completion on task 0 updates KPIs dynamically
  const idxWithHours = state.tasks.findIndex((t) => t.baselineWork >= 50);
  assert.ok(idxWithHours >= 0);
  state.tasks[idxWithHours] = {
    ...state.tasks[idxWithHours],
    percentComplete: 100,
    actualWork: state.tasks[idxWithHours].baselineWork,
    isManualOverride: true,
    overriddenFields: ['percentComplete', 'actualWork'],
  };

  const kpisAfter = computeExecutiveKpis(state, {
    reportDay: 1,
    discipline: 'ALL',
    area: 'ALL',
  });
  assert.ok(kpisAfter.actualProgressPct > kpisBefore.actualProgressPct);
  assert.equal(kpisAfter.manualOverrideCount, 1);

  const scurve = computeSCurveSeries(state, { reportDay: 1, discipline: 'ALL', area: 'ALL' });
  assert.equal(scurve.length, 22);
  assert.equal(scurve[0].baselinePct, 0);
  assert.equal(scurve[1].baselinePct, 0);
  assert.ok(scurve[2].baselinePct > 0);
  assert.equal(scurve[21].baselinePct, 100);
});

test('global discipline & area filters dynamically narrow KPIs and 4x3 Heatmap covers breakdown', () => {
  const state = createInitialProjectState();
  const allKpis = computeExecutiveKpis(state, { reportDay: 1, discipline: 'ALL', area: 'ALL' });
  const mechCoreKpis = computeExecutiveKpis(state, {
    reportDay: 1,
    discipline: 'Mechanical',
    area: 'Core',
  });

  assert.ok(mechCoreKpis.totalBaselineHours > 0);
  assert.ok(mechCoreKpis.totalBaselineHours < allKpis.totalBaselineHours);

  const filters = { reportDay: 1, discipline: 'ALL' as const, area: 'ALL' as const };
  const heatmap = computeHeatmapMatrix(state, filters);
  assert.equal(heatmap.length, 12);
  const heatmapSum = heatmap.reduce((s, c) => s + c.baselineHours, 0);
  assert.equal(heatmapSum, 30021);

  const discs = computeDisciplineBreakdown(state, filters);
  const areas = computeAreaBreakdown(state, filters);
  assert.equal(discs.length, 4);
  assert.equal(areas.length, 3);
  assert.equal(discs.reduce((s, d) => s + d.baselineHours, 0), 30021);
  assert.equal(areas.reduce((s, a) => s + a.baselineHours, 0), 30021);

  const prod = computeManpowerProductivity(state.manpowerLogs, 'ALL');
  assert.equal(prod.length, 1);
  assert.equal(Object.keys(prod[0].byContractor).length, 24);
});

test('MSP parser handles ISO-8601 duration, CSV round-trip, XML tasks, and manual override preservation', () => {
  assert.equal(parseWorkHours('PT120H30M0S'), 121);
  assert.equal(parseWorkHours('3,850 hrs'), 3850);
  assert.equal(parseWorkHours('۲۴۲۰ ساعت'), 2420);

  const legacyTasks = SEED_TASKS.map((t) => ({ ...t, overriddenFields: [...t.overriddenFields] }));
  assert.equal(legacyTasks.length, 24);
  legacyTasks[0].percentComplete = 88;
  legacyTasks[0].isManualOverride = true;
  legacyTasks[0].overriddenFields = ['percentComplete'];

  const csv = buildSampleMspCsvString(legacyTasks);
  const preview = parseCsvText(csv, 'test_msp.csv');
  assert.equal(preview.rawRows.length, 24);
  assert.equal(preview.suggestedMapping.taskName, 'Task Name');
  assert.equal(preview.suggestedMapping.baselineWork, 'Baseline Work');

  const merged = convertMappedRowsToTasks(
    preview.rawRows,
    preview.suggestedMapping,
    legacyTasks,
    true
  );
  assert.equal(merged.length, 24);
  assert.equal(merged[0].percentComplete, 88);
  assert.equal(merged[0].isManualOverride, true);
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
  assert.equal(ATTACHED_EXCEL_DATA_SHEET.length, 18);

  const snap = computeDataSheetSnapshot(ATTACHED_EXCEL_DATA_SHEET);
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

  const discShareSum = snap.disciplinePie.reduce((s, d) => s + d.sharePct, 0);
  const areaShareSum = snap.areaPie.reduce((s, a) => s + a.sharePct, 0);
  assert.ok(discShareSum >= 99.8 && discShareSum <= 100.2, `discShareSum=${discShareSum}`);
  assert.ok(areaShareSum >= 99.8 && areaShareSum <= 100.2, `areaShareSum=${areaShareSum}`);

  const mech = snap.disciplineDonuts.find((d) => d.key === 'Mechanical');
  assert.ok(mech);
  assert.equal(mech.actualHrs, 23498);
  assert.equal(mech.actualPct, 90);
});

test('Offline deterministic STO engineering audit produces structured Persian report without internet', () => {
  const state = createInitialProjectState();
  const report = buildOfflineStoAuditReport(state, {
    reportDay: 1,
    discipline: 'ALL',
    area: 'ALL',
  });
  assert.ok(report.includes('مسیر بحرانی'));
  assert.ok(report.length > 250);
});

test('MSP Baseline fresh-start builder regenerates S-Curve, Data Sheet baselines, and clean Day 1 zero actuals', () => {
  const base = createInitialProjectState();
  const legacyTasks = SEED_TASKS.map((t) => ({ ...t, overriddenFields: [...t.overriddenFields] }));
  const fresh = buildFreshProjectFromMspBaseline(legacyTasks, base, {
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

test('MS Project XML parser handles attached Overhaul_1405_09_18.2BASELINE0_112df418.xml accurately', () => {
  const xmlPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Overhaul_1405_09_18.2BASELINE0_112df418.xml'
  );
  assert.equal(fs.existsSync(xmlPath), true, 'Attached Baseline XML fixture must exist');

  const xmlText = fs.readFileSync(xmlPath, 'utf8');
  const preview = parseMspXmlText(xmlText, 'Overhaul_1405_09_18.2BASELINE0.xml');

  assert.equal(preview.rawRows.length, 1553);
  assert.equal(preview.projectMeta?.totalDurationDays, 20);
  assert.equal(preview.projectMeta?.startDateJalali, '1405/09/20');
  assert.equal(preview.projectMeta?.finishDateJalali, '1405/10/09');
  assert.equal(preview.projectMeta?.totalBaselineHours, 30021);
  assert.equal(preview.projectMeta?.milestoneCount, 21);
  assert.equal(preview.projectMeta?.criticalCount, 34);
  assert.equal(preview.projectMeta?.resourcesFound?.length, 24);
});

test('convertMappedRowsToTasks and deduplicateTasks guarantee unique IDs across duplicate WBS & reordered syncs', () => {
  const initialCsv = [
    'WBS,Task Name,Discipline,Area,Baseline Work,% Complete',
    '1.1,Task A,Mechanical,Core,100,10',
    '1.2,Task B,Electrical,MHU,100,20',
    '1.3,Task C,Refractory,Core,100,30',
  ].join('\n');
  const parsed1 = parseCsvText(initialCsv, 'init.csv');
  const initialTasks = convertMappedRowsToTasks(parsed1.rawRows, parsed1.suggestedMapping, [], false);
  assert.deepEqual(initialTasks.map((t) => t.id), ['MSP-101', 'MSP-102', 'MSP-103']);

  const syncCsv = [
    'WBS,Task Name,Discipline,Area,Baseline Work,% Complete',
    '9.9,New Inserted Task,Utility,Utility,50,0',
    '1.1,Task A,Mechanical,Core,100,40',
    '1.1,Task A Duplicate WBS,Mechanical,Core,80,15',
    '1.3,Task C,Refractory,Core,100,60',
  ].join('\n');
  const parsed2 = parseCsvText(syncCsv, 'sync.csv');
  const syncedTasks = convertMappedRowsToTasks(parsed2.rawRows, parsed2.suggestedMapping, initialTasks, true);
  assert.equal(syncedTasks.length, 4);
  const idSet = new Set(syncedTasks.map((t) => t.id));
  assert.equal(idSet.size, 4, 'All synced task IDs must be strictly unique');

  const corrupted = [
    { ...initialTasks[0], id: 'MSP-101' },
    { ...initialTasks[1], id: 'MSP-101' },
    { ...initialTasks[2], id: 'MSP-103' },
    { ...initialTasks[2], id: 'MSP-103' },
  ];
  const healed = deduplicateTasks(corrupted);
  assert.equal(new Set(healed.map((t) => t.id)).size, 4);
});

test('Jalali weather alignment and Neyriz forecast update cover full 22-day timeline through 1405/10/09', () => {
  assert.equal(jalaliToGregorianIso('1405/09/18'), '2026-12-09');
  assert.equal(jalaliToGregorianIso('1405/09/20'), '2026-12-11');
  assert.equal(jalaliToGregorianIso('1405/10/09'), '2026-12-30');

  const state = createInitialProjectState();
  const payload = buildDeterministicNeyrizForecast('1405/09/18', 22);
  assert.equal(payload.days.length, 22);
  assert.equal(payload.days[0].dateIso, '2026-12-09');
  assert.equal(payload.days[21].dateIso, '2026-12-30');

  const updated = applyWeatherForecastToState(state, payload);
  assert.equal(updated.dailyProgress.length, 22);
  assert.equal(updated.dataSheetRows.length, 22);
  assert.equal(updated.dailyProgress[21].tempMin, payload.days[21].tempMin);
  assert.equal(updated.dataSheetRows[21].maxTemp, payload.days[21].tempMax);

  // Dynamic Work Permits KPI updates
  updated.permitCategories[0] = {
    ...updated.permitCategories[0],
    activeCount: 14,
  };
  const kpis = computeExecutiveKpis(updated, {
    reportDay: 1,
    discipline: 'ALL',
    area: 'ALL',
  });
  const expectedTotalPermits = updated.permitCategories.reduce((s, p) => s + p.activeCount, 0);
  assert.equal(kpis.activePermitsTotal, expectedTotalPermits);

  // applyDualStartDatesToState preserves 0% pre-start on custom states
  const shifted = applyDualStartDatesToState(updated, '1405/09/16', '1405/09/20');
  assert.equal(shifted.dailyProgress[0].dateJalali, '1405/09/16');
  assert.equal(shifted.dailyProgress[0].baselineCumPct, 0);

  // Pareto empty case handles gracefully
  const emptyPareto = computeParetoAnalysis([], { discipline: 'ALL', area: 'ALL' });
  assert.equal(emptyPareto.length, 0);
});
