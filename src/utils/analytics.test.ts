import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
import {
  applyDualStartDatesToState,
  buildFreshProjectFromMspBaseline,
} from './baselineBuilder';
import { deduplicateTasks } from './storage';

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

test('MS Project XML parser handles real Overhaul_1405_09_18.2BASELINE0.xml accurately (30,021 hrs, 1,553 tasks, 20 days, 24 resources)', () => {
  const xmlPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Overhaul_1405_09_18.2BASELINE0_aeeecbbb.xml'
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

  const tasks = convertMappedRowsToTasks(
    preview.rawRows,
    preview.suggestedMapping,
    [],
    false
  );
  assert.equal(tasks.length, 1553);
  const sumBaseline = tasks.reduce((acc, t) => acc + t.baselineWork, 0);
  assert.equal(sumBaseline, 30021);
  assert.equal(tasks[0].startDay, 1);

  const base = createInitialProjectState();
  const fresh = buildFreshProjectFromMspBaseline(tasks, base, {
    projectName: 'اورهال زمستان ۱۴۰۵ واحد احیای مستقیم (PERED)',
    plantUnit: base.plantUnit,
    overhaulCycle: 'دوره ۲۰ روزه از ۱۴۰۵/۰۹/۲۰',
    startDateJalali: preview.projectMeta?.startDateJalali || '1405/09/20',
    totalDurationDays: preview.projectMeta?.totalDurationDays || 20,
    currentReportDay: 1,
    fileName: preview.fileName,
    zeroOutActuals: true,
    keepSupervisors: true,
    keepContractors: false,
    extractedResources: preview.projectMeta?.resourcesFound,
    useExtractedResources: true,
  });

  assert.equal(fresh.totalDurationDays, 20);
  assert.equal(fresh.dailyProgress.length, 20);
  assert.equal(fresh.dataSheetRows[19].overhaulPlanHrs, 30021);
  assert.equal(fresh.manpowerLogs[0].entries.length, 24);

  const day1Kpis = computeExecutiveKpis(fresh, {
    reportDay: 1,
    discipline: 'ALL',
    area: 'ALL',
  });
  assert.equal(day1Kpis.spi, 1);
  assert.equal(day1Kpis.forecastFinishDay, 20);
  assert.equal(day1Kpis.forecastDelayDays, 0);

  const day1Snap = computeDataSheetSnapshot(fresh.dataSheetRows);
  assert.equal(day1Snap.spi, 1);
  assert.ok(day1Snap.disciplinePie[0].baselineSharePct > 70);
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

  // Sync a reordered CSV containing a brand new row at index 0 + duplicate WBS '1.1' + '1.3'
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
  assert.ok(syncedTasks.some((t) => t.id === 'MSP-101'));
  assert.ok(syncedTasks.some((t) => t.id === 'MSP-103'));

  // Storage healer repairs pre-existing duplicate IDs safely
  const corrupted = [
    { ...initialTasks[0], id: 'MSP-101' },
    { ...initialTasks[1], id: 'MSP-101' },
    { ...initialTasks[2], id: 'MSP-103' },
    { ...initialTasks[2], id: 'MSP-103' },
  ];
  const healed = deduplicateTasks(corrupted);
  assert.equal(new Set(healed.map((t) => t.id)).size, 4);
});

test('dual start dates (1405/09/18 chart start vs 1405/09/20 official baseline) keep 0% baseline on pre-start days and permits KPI aggregates edits', () => {
  const xmlPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Overhaul_1405_09_18.2BASELINE0_aeeecbbb.xml'
  );
  const xmlText = fs.readFileSync(xmlPath, 'utf8');
  const preview = parseMspXmlText(xmlText, 'Overhaul_1405_09_18.2BASELINE0.xml');
  const tasks = convertMappedRowsToTasks(preview.rawRows, preview.suggestedMapping, [], false);
  const base = createInitialProjectState();

  const dualFresh = buildFreshProjectFromMspBaseline(tasks, base, {
    projectName: base.projectName,
    plantUnit: base.plantUnit,
    overhaulCycle: 'شروع ۱۸ آذر / مبنای ۲۰ آذر',
    chartStartDateJalali: '1405/09/18',
    startDateJalali: '1405/09/20',
    totalDurationDays: 20,
    currentReportDay: 1,
    fileName: preview.fileName,
    zeroOutActuals: true,
    keepSupervisors: true,
    keepContractors: false,
    extractedResources: preview.projectMeta?.resourcesFound,
    useExtractedResources: true,
  });

  // 2 pre-start days (09/18, 09/19) + 20 official baseline days = 22 total timeline days
  assert.equal(dualFresh.totalDurationDays, 22);
  assert.equal(dualFresh.dailyProgress.length, 22);
  assert.equal(dualFresh.dailyProgress[0].dateJalali, '1405/09/18');
  assert.equal(dualFresh.dailyProgress[1].dateJalali, '1405/09/19');
  assert.equal(dualFresh.dailyProgress[2].dateJalali, '1405/09/20');
  assert.equal(dualFresh.dailyProgress[21].dateJalali, '1405/10/09');

  // Pre-start days must stay strictly 0% Baseline / Plan
  assert.equal(dualFresh.dailyProgress[0].baselineCumPct, 0);
  assert.equal(dualFresh.dailyProgress[1].baselineCumPct, 0);
  assert.equal(dualFresh.dailyProgress[0].dailyPlannedHours, 0);
  assert.equal(dualFresh.dailyProgress[1].dailyPlannedHours, 0);
  assert.equal(dualFresh.dataSheetRows[0].overhaulPlanHrs, 0);
  assert.equal(dualFresh.dataSheetRows[1].overhaulPlanHrs, 0);
  assert.equal(dualFresh.dataSheetRows[0].overhaulPlanPct, 0);
  assert.equal(dualFresh.dataSheetRows[1].overhaulPlanPct, 0);

  // Official baseline begins progressing on Day 3 (1405/09/20) and reaches 100% (30,021h) on Day 22
  assert.ok(dualFresh.dailyProgress[2].baselineCumPct > 0);
  assert.equal(dualFresh.dailyProgress[21].baselineCumPct, 100);
  assert.equal(dualFresh.dataSheetRows[21].overhaulPlanHrs, 30021);

  const scurve = computeSCurveSeries(dualFresh, {
    reportDay: 1,
    discipline: 'ALL',
    area: 'ALL',
  });
  assert.equal(scurve.length, 22);
  assert.equal(scurve[0].baselinePct, 0);
  assert.equal(scurve[1].baselinePct, 0);
  assert.ok(scurve[2].baselinePct > 0);

  // applyDualStartDatesToState also works on an existing project state
  const shiftedBase = applyDualStartDatesToState(base, '1405/09/18', '1405/09/20');
  assert.equal(shiftedBase.totalDurationDays, base.totalDurationDays + 2);
  assert.equal(shiftedBase.dailyProgress[0].dateJalali, '1405/09/18');
  assert.equal(shiftedBase.dailyProgress[0].baselineCumPct, 0);
  assert.equal(shiftedBase.dailyProgress[1].baselineCumPct, 0);
  assert.equal(shiftedBase.dailyProgress[2].dateJalali, '1405/09/20');

  // Dynamic Work Permits KPI updates
  base.permitCategories[0] = {
    ...base.permitCategories[0],
    activeCount: 28,
    issuedToday: 9,
  };
  const kpis = computeExecutiveKpis(base, {
    reportDay: base.currentReportDay,
    discipline: 'ALL',
    area: 'ALL',
  });
  assert.equal(kpis.activePermitsTotal, 89);
  assert.equal(kpis.totalTaskCount, base.tasks.length);
  assert.ok(kpis.requiredDailyBurnHours > 0);
});





