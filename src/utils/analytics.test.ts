import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialProjectState } from '../data/seedData';
import { hydrateAttachedXmlTasks } from '../data/attachedXmlBaseline';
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
  computeResourceBreakdown,
  computeSCurveSeries,
  extractHeavyActiveKeyActivities,
  extractUpcomingCriticalAttentionTasks,
  parseTaskResourceNames,
} from './analytics';
import { computeSmartPdfPageSlices } from './pdfExport';
import {
  buildSampleMspCsvString,
  convertMappedRowsToTasks,
  parseCsvText,
  parseMspXmlText,
  parseWorkHours,
  suggestColumnMapping,
} from './mspParser';
import {
  adaptDashboardFromMspXml,
  advanceJalaliDate,
  applyDualStartDatesToState,
  buildFreshProjectFromMspBaseline,
} from './baselineBuilder';
import { deduplicateTasks } from './storage';
import { parseMasterRawInputWorkbookBuffer } from './rawTemplateWorkbook';
import { parseContractorAttendanceCsv } from './manpowerCsv';
import { createDefaultCustomReportConfig } from '../data/customReportSeed';
import {
  applyWeatherForecastToState,
  buildDeterministicNeyrizForecast,
  gregorianIsoToJalali,
  jalaliToGregorianIso,
} from './weatherForecast';

test('default initial state uses real Overhaul_1405_09_21.xml and CSV supervisors (30,296 hrs, 1,563 tasks, 21 days, Day 3 = 1,097 hrs, 72 supervisors, 24 contractors)', () => {
  const state = createInitialProjectState();
  const totalBaseline = state.tasks.reduce((sum, t) => sum + t.baselineWork, 0);
  const totalActual = state.tasks.reduce((sum, t) => sum + t.actualWork, 0);
  assert.equal(totalBaseline, 30296);
  assert.equal(totalActual, 1097);
  assert.equal(state.tasks.length, 1563);
  assert.equal(state.totalDurationDays, 21);
  assert.equal(state.currentReportDay, 3);
  assert.equal(state.chartStartDateJalali, '1405/09/18');
  assert.equal(state.startDateJalali, '1405/09/18');
  assert.equal(state.dailyProgress.length, 21);
  assert.equal(state.dailyProgress[0].dateJalali, '1405/09/18');
  assert.equal(state.dailyProgress[2].dateJalali, '1405/09/20');
  assert.equal(state.dailyProgress[20].dateJalali, '1405/10/08');
  assert.equal(state.dailyProgress[20].baselineCumPct, 100);
  assert.equal(state.manpowerLogs.length, 5);
  assert.equal(state.manpowerLogs[0].entries.length, 36);
  const day3Sum = state.manpowerLogs
    .find((l) => l.day === 3)!
    .entries.reduce((s, e) => s + e.actualHeadcount, 0);
  const day5Sum = state.manpowerLogs
    .find((l) => l.day === 5)!
    .entries.reduce((s, e) => s + e.actualHeadcount, 0);
  assert.equal(day3Sum, 402);
  assert.equal(day5Sum, 537);
  assert.equal(state.supervisors.length, 72);
  assert.equal(state.issues.length, 0);
  assert.equal(state.directives.length, 0);
  assert.ok(state.overhaulManager.includes('هادی اعمالی'));
  assert.ok(state.planningLead.includes('علی تاج بخش'));
  assert.ok(state.hseLead.includes('امین محب ایران'));
});

test('executive KPIs and S-Curve accurately compute Day 3 metrics on real XML baseline & manual task edits', () => {
  const state = createInitialProjectState();
  const kpisBefore = computeExecutiveKpis(state, {
    reportDay: 3,
    discipline: 'ALL',
    area: 'ALL',
  });

  assert.equal(kpisBefore.totalBaselineHours, 30296);
  assert.equal(kpisBefore.totalActualHours, 1097);
  assert.equal(kpisBefore.totalTaskCount, 1563);
  assert.equal(kpisBefore.actualProgressPct, 3.7);
  assert.equal(kpisBefore.plannedProgressPct, 4.7);
  assert.equal(kpisBefore.criticalTaskCount, 10);

  // Manual task completion on a pending task updates KPIs dynamically
  const idxWithHours = state.tasks.findIndex((t) => t.baselineWork >= 50 && t.percentComplete === 0);
  assert.ok(idxWithHours >= 0);
  state.tasks[idxWithHours] = {
    ...state.tasks[idxWithHours],
    percentComplete: 100,
    actualWork: state.tasks[idxWithHours].baselineWork,
    isManualOverride: true,
    overriddenFields: ['percentComplete', 'actualWork'],
  };

  const kpisAfter = computeExecutiveKpis(state, {
    reportDay: 3,
    discipline: 'ALL',
    area: 'ALL',
  });
  assert.ok(kpisAfter.actualProgressPct > kpisBefore.actualProgressPct);
  assert.equal(kpisAfter.manualOverrideCount, 1);

  const scurve = computeSCurveSeries(state, { reportDay: 3, discipline: 'ALL', area: 'ALL' });
  assert.equal(scurve.length, 21);
  assert.ok(scurve[0].baselinePct > 0);
  assert.equal(scurve[20].baselinePct, 100);
});

test('global discipline & area filters dynamically narrow KPIs and 4x3 Heatmap covers breakdown', () => {
  const state = createInitialProjectState();
  const allKpis = computeExecutiveKpis(state, { reportDay: 3, discipline: 'ALL', area: 'ALL' });
  const mechCoreKpis = computeExecutiveKpis(state, {
    reportDay: 3,
    discipline: 'Mechanical',
    area: 'Core',
  });

  assert.ok(mechCoreKpis.totalBaselineHours > 0);
  assert.ok(mechCoreKpis.totalBaselineHours < allKpis.totalBaselineHours);

  const filters = { reportDay: 3, discipline: 'ALL' as const, area: 'ALL' as const };
  const heatmap = computeHeatmapMatrix(state, filters);
  assert.equal(heatmap.length, 12);
  const heatmapSum = heatmap.reduce((s, c) => s + c.baselineHours, 0);
  assert.equal(heatmapSum, 30296);

  const discs = computeDisciplineBreakdown(state, filters);
  const areas = computeAreaBreakdown(state, filters);
  assert.equal(discs.length, 4);
  assert.equal(areas.length, 3);
  assert.equal(discs.reduce((s, d) => s + d.baselineHours, 0), 30296);
  assert.equal(areas.reduce((s, a) => s + a.baselineHours, 0), 30296);

  const prod = computeManpowerProductivity(state.manpowerLogs, 'ALL');
  assert.equal(prod.length, 5);
  assert.equal(Object.keys(prod[0].byContractor).length, 36);
});

test('MSP parser handles ISO-8601 duration, CSV round-trip, XML tasks, and manual override preservation', () => {
  assert.equal(parseWorkHours('PT120H30M0S'), 121);
  assert.equal(parseWorkHours('3,850 hrs'), 3850);
  assert.equal(parseWorkHours('۲۴۲۰ ساعت'), 2420);

  const sampleTasks = hydrateAttachedXmlTasks().slice(0, 24);
  assert.equal(sampleTasks.length, 24);
  sampleTasks[0].percentComplete = 88;
  sampleTasks[0].isManualOverride = true;
  sampleTasks[0].overriddenFields = ['percentComplete'];

  const csv = buildSampleMspCsvString(sampleTasks);
  const preview = parseCsvText(csv, 'test_msp.csv');
  assert.equal(preview.rawRows.length, 24);
  assert.equal(preview.suggestedMapping.taskName, 'Task Name');
  assert.equal(preview.suggestedMapping.baselineWork, 'Baseline Work');

  const merged = convertMappedRowsToTasks(
    preview.rawRows,
    preview.suggestedMapping,
    sampleTasks,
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

test('Data Sheet snapshot computes real 21-day Day 3 metrics (1,097 actual / 30,296 plan), Pie shares = 100%, Radar & Diverging Variance', () => {
  assert.equal(ATTACHED_EXCEL_DATA_SHEET.length, 21);

  const snap = computeDataSheetSnapshot(ATTACHED_EXCEL_DATA_SHEET);
  assert.equal(snap.activeDay, 3);
  assert.equal(snap.activeDateJalali, '1405/09/20');
  assert.equal(snap.overhaulActualHrs, 1097);
  assert.equal(snap.overhaulPlanHrs, 1427);
  assert.equal(snap.totalBaselinePlanHrs, 30296);
  assert.equal(snap.overhaulActualPct, 3.7);
  assert.equal(snap.overhaulPlanPct, 4.7);
  assert.equal(snap.variancePct, -1);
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
  assert.equal(mech.actualHrs, 796);
  assert.equal(mech.actualPct, 3.6);
});

test('Offline deterministic STO engineering audit produces structured Persian report without internet', () => {
  const state = createInitialProjectState();
  const report = buildOfflineStoAuditReport(state, {
    reportDay: 3,
    discipline: 'ALL',
    area: 'ALL',
  });
  assert.ok(report.includes('مسیر بحرانی'));
  assert.ok(report.length > 250);
});

test('MSP Baseline fresh-start builder regenerates S-Curve, Data Sheet baselines, and clean Day 1 zero actuals', () => {
  const base = createInitialProjectState();
  const sampleTasks = hydrateAttachedXmlTasks().slice(0, 24);
  const expectedTotalHrs = sampleTasks.reduce((s, t) => s + t.baselineWork, 0);
  const fresh = buildFreshProjectFromMspBaseline(sampleTasks, base, {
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
  assert.equal(fresh.dataSheetRows[13].overhaulPlanHrs, expectedTotalHrs);
  assert.equal(fresh.tasks.every((t) => t.percentComplete === 0 && t.actualWork === 0), true);
  assert.equal(fresh.supervisors.length, base.supervisors.length);
  assert.equal(fresh.issues.length, 0);
});

test('MS Project XML parser handles attached Overhaul_1405_09_21_1a9dfeb0.xml accurately', () => {
  const xmlPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Overhaul_1405_09_21_1a9dfeb0.xml'
  );
  assert.equal(fs.existsSync(xmlPath), true, 'Attached Overhaul_1405_09_21 XML fixture must exist');

  const xmlText = fs.readFileSync(xmlPath, 'utf8');
  const preview = parseMspXmlText(xmlText, 'Overhaul_1405_09_21.xml');

  assert.equal(preview.rawRows.length, 1554);
  assert.equal(preview.projectMeta?.deactivatedCount, 9);
  assert.equal(preview.projectMeta?.totalDurationDays, 21);
  assert.equal(preview.projectMeta?.startDateJalali, '1405/09/18');
  assert.equal(preview.projectMeta?.finishDateJalali, '1405/10/08');
  assert.equal(preview.projectMeta?.totalBaselineHours, 30116);
  assert.equal(preview.projectMeta?.milestoneCount, 14);
  assert.equal(preview.projectMeta?.criticalCount, 10);
  assert.equal(preview.projectMeta?.resourcesFound?.length, 24);
});

test('Stacked CSV master template parser imports all 72 supervisors and 24 contractors from attached CSV', () => {
  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/NGHSCO_Overhaul_Master_Input_Template-1_-_Copy_b45c93da.csv'
  );
  assert.equal(fs.existsSync(csvPath), true, 'Attached CSV template fixture must exist');

  const csvText = fs.readFileSync(csvPath, 'utf8');
  const base = createInitialProjectState();
  const res = parseMasterRawInputWorkbookBuffer(csvText, 'NGHSCO_Overhaul_Master_Input_Template-1.csv', base, false);

  assert.equal(res.summary.supervisorsCount, 72);
  assert.equal(res.summary.contractorsCount, 24);
  assert.ok(res.summary.tasksCount > 1500);
  assert.equal(res.nextState.supervisors[0].fullName, 'هادی اعمالی');
  assert.equal(res.nextState.supervisors[0].discipline, 'Management');
  assert.equal(res.nextState.supervisors.find((s) => s.code === 'OVR-43')?.shift, 'شیفت C');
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

test('Jalali weather alignment and Neyriz forecast update cover full 21-day timeline through 1405/10/08', () => {
  assert.equal(jalaliToGregorianIso('1405/09/18'), '2026-12-09');
  assert.equal(jalaliToGregorianIso('1405/09/20'), '2026-12-11');
  assert.equal(jalaliToGregorianIso('1405/10/08'), '2026-12-29');

  const state = createInitialProjectState();
  const payload = buildDeterministicNeyrizForecast('1405/09/18', 21);
  assert.equal(payload.days.length, 21);
  assert.equal(payload.days[0].dateIso, '2026-12-09');
  assert.equal(payload.days[20].dateIso, '2026-12-29');

  const updated = applyWeatherForecastToState(state, payload);
  assert.equal(updated.dailyProgress.length, 21);
  assert.equal(updated.dataSheetRows.length, 21);
  assert.equal(updated.dailyProgress[20].tempMin, payload.days[20].tempMin);
  assert.equal(updated.dataSheetRows[20].maxTemp, payload.days[20].tempMax);

  // Dynamic Work Permits KPI updates
  updated.permitCategories[0] = {
    ...updated.permitCategories[0],
    activeCount: 14,
  };
  const kpis = computeExecutiveKpis(updated, {
    reportDay: 3,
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

test('Real contractor attendance CSV parses all 36 contractors and exact 5-day headcounts (0, 347, 402, 491, 537)', () => {
  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/_______________________________________1405_98136f2e.csv'
  );
  assert.equal(fs.existsSync(csvPath), true, 'Attached contractor CSV fixture must exist');

  const buf = fs.readFileSync(csvPath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const state = createInitialProjectState();
  const projectDates = state.dailyProgress.map((d) => ({ day: d.day, dateJalali: d.dateJalali }));
  const parsed = parseContractorAttendanceCsv(ab, projectDates);

  assert.equal(parsed.contractors.length, 36);
  assert.equal(parsed.logs.length, 5);
  assert.deepEqual(
    parsed.logs.map((l) => l.entries.reduce((s, e) => s + e.actualHeadcount, 0)),
    [0, 347, 402, 491, 537]
  );
  assert.ok(parsed.contractors.every((c) => Boolean(c.name) && Boolean(c.contractorId)));
});

test('XML parser StatusDate/TimephasedData extraction and adaptDashboardFromMspXml full dashboard sync', () => {
  assert.equal(gregorianIsoToJalali('2026-12-09'), '1405/09/18');
  assert.equal(gregorianIsoToJalali('2026-12-11T18:00:00'), '1405/09/20');

  const xmlPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Overhaul_1405_09_21_1a9dfeb0.xml'
  );
  const xmlText = fs.readFileSync(xmlPath, 'utf8');
  const preview = parseMspXmlText(xmlText, 'Overhaul_1405_09_21.xml');

  assert.equal(preview.projectMeta?.statusDateJalali, '1405/09/20');
  assert.equal(preview.projectMeta?.detectedReportDay, 3);
  assert.equal(preview.projectMeta?.totalActualHours, 1049);
  assert.ok((preview.projectMeta?.dailyTimephasedBuckets?.length ?? 0) >= 3);

  const baseState = createInitialProjectState();
  const converted = convertMappedRowsToTasks(
    preview.rawRows,
    preview.suggestedMapping,
    baseState.tasks,
    false
  );
  const adapted = adaptDashboardFromMspXml(converted, baseState, {
    fileName: 'Overhaul_1405_09_21.xml',
    projectMeta: preview.projectMeta,
  });

  assert.equal(adapted.currentReportDay, 3);
  assert.equal(adapted.totalDurationDays, 21);
  assert.equal(adapted.dailyProgress.length, 21);
  assert.equal(adapted.dataSheetRows.length, 21);
  assert.equal(adapted.dailyProgress[20].baselineCumPct, 100);
  assert.equal(adapted.manpowerLogs.length, baseState.manpowerLogs.length);
  assert.equal(adapted.customReportConfig?.reportDateText, '1405/09/20');

  // Verify default custom report config replicates attached PDF defaults cleanly
  const defaultCfg = createDefaultCustomReportConfig();
  assert.equal(defaultCfg.keyActivities.length, 10);
  assert.equal(defaultCfg.dailyRisks.length, 4);
  assert.equal(defaultCfg.dailyRisks.reduce((s, r) => s + r.sharePct, 0), 100);
});

test('computeDataSheetSnapshot scopes by selectedDay cleanly, handles empty rows safely, and advanceJalaliDate crosses month boundaries', () => {
  const day1Snap = computeDataSheetSnapshot(ATTACHED_EXCEL_DATA_SHEET, 1);
  assert.equal(day1Snap.activeDay, 1);
  assert.equal(day1Snap.activeDateJalali, '1405/09/18');

  const futureDaySnap = computeDataSheetSnapshot(ATTACHED_EXCEL_DATA_SHEET, 15);
  assert.equal(futureDaySnap.activeDay, 3);

  const emptySnap = computeDataSheetSnapshot([]);
  assert.equal(emptySnap.activeDay, 1);
  assert.equal(emptySnap.overhaulActualHrs, 0);

  assert.equal(advanceJalaliDate('1405/09/30', 1), '1405/10/01');
  assert.equal(advanceJalaliDate('1405/10/08', 1), '1405/10/09');
});

test('computeResourceBreakdown aggregates MSP Resource Names with baseline hour conservation and bilingual reports', () => {
  assert.deepEqual(parseTaskResourceNames('مکانیک، برق'), ['مکانیک', 'برق']);
  assert.deepEqual(parseTaskResourceNames(''), ['تخصیص‌نیافته']);

  const state = createInitialProjectState();
  const allResources = computeResourceBreakdown(state, {
    reportDay: 3,
    discipline: 'ALL',
    area: 'ALL',
  });
  assert.ok(allResources.length >= 10);
  const sumBaseline = allResources.reduce((s, r) => s + r.baselineHours, 0);
  // Rounding across ~15 resources keeps total within +/- 15 hours of 30,296
  assert.ok(Math.abs(sumBaseline - 30296) <= 15, `sumBaseline=${sumBaseline}`);

  const mechResources = computeResourceBreakdown(state, {
    reportDay: 3,
    discipline: 'Mechanical',
    area: 'Core',
  });
  assert.ok(mechResources.length > 0);
  assert.ok(mechResources.every((r) => r.disciplines.includes('Mechanical')));

  const enSnap = computeDataSheetSnapshot(ATTACHED_EXCEL_DATA_SHEET, undefined, 'en');
  assert.equal(enSnap.disciplineDonuts[0].label, 'Mechanical');
  assert.ok(enSnap.areaDonuts[0].label.startsWith('Core'));

  const enReport = buildOfflineStoAuditReport(
    state,
    { reportDay: 3, discipline: 'ALL', area: 'ALL' },
    'en'
  );
  assert.ok(enReport.includes('Offline STO Engineering Diagnostic Report'));
  assert.ok(enReport.includes('Critical Path Risks'));
});

test('Day 8 XML (Overhaul_1405_09_26.xml) excludes deactivated tasks, computes exact 29,678 baseline hrs & 9,244 actual hrs, and matches Executive KPIs cleanly', () => {
  const xmlPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Overhaul_1405_09_26_bcd5b93d.xml'
  );
  assert.equal(fs.existsSync(xmlPath), true, 'Day 8 XML fixture must exist');

  const xmlText = fs.readFileSync(xmlPath, 'utf8');
  const preview = parseMspXmlText(xmlText, 'Overhaul_1405_09_26.xml');

  assert.equal(preview.rawRows.length, 1567);
  assert.equal(preview.projectMeta?.deactivatedCount, 40);
  assert.equal(preview.projectMeta?.totalBaselineHours, 29678);
  assert.equal(preview.projectMeta?.totalActualHours, 9244);
  assert.equal(preview.projectMeta?.detectedReportDay, 8);
  assert.equal(preview.projectMeta?.statusDateJalali, '1405/09/25');

  const baseState = createInitialProjectState();
  const converted = convertMappedRowsToTasks(
    preview.rawRows,
    preview.suggestedMapping,
    baseState.tasks,
    false
  );
  const adapted = adaptDashboardFromMspXml(converted, baseState, {
    fileName: 'Overhaul_1405_09_26.xml',
    projectMeta: preview.projectMeta,
  });

  const execKpis = computeExecutiveKpis(adapted, {
    reportDay: adapted.currentReportDay,
    discipline: 'ALL',
    area: 'ALL',
  });
  const sCurve = computeSCurveSeries(adapted, {
    reportDay: adapted.currentReportDay,
    discipline: 'ALL',
    area: 'ALL',
  });
  const day8Curve = sCurve.find((pt) => pt.day === 8)!;

  assert.equal(execKpis.totalBaselineHours, 29678);
  assert.equal(execKpis.totalActualHours, 9244);
  assert.equal(day8Curve.actualHours, execKpis.totalActualHours);
  assert.equal(adapted.customReportConfig?.keyActivities.length, 10);

  // Heavy active key activities supports 5 & 10 item extraction
  const top5Heavy = extractHeavyActiveKeyActivities(adapted.tasks, adapted.currentReportDay, 5);
  const top10Heavy = extractHeavyActiveKeyActivities(adapted.tasks, adapted.currentReportDay, 10);
  assert.equal(top5Heavy.length, 5);
  assert.equal(top10Heavy.length, 10);
  assert.ok(top5Heavy.every((item) => item.progressPct < 100 && item.title.length > 0));

  // Upcoming critical / near-critical attention items scan incomplete high-priority work
  const attention = extractUpcomingCriticalAttentionTasks(adapted.tasks, adapted.currentReportDay, 8);
  assert.ok(attention.length > 0);
  assert.ok(attention.every((t) => t.percentComplete < 100 && Boolean(t.reason)));
});

test('computeSmartPdfPageSlices snaps cleanly above mid-card splits for portrait A4 galleries', () => {
  const slices = computeSmartPdfPageSlices(2400, 1000, [
    { top: 0, bottom: 450 },
    { top: 470, bottom: 920 },
    { top: 940, bottom: 1380 }, // straddles 1000px boundary!
    { top: 1400, bottom: 2350 },
  ]);

  // First slice must break cleanly BEFORE y=940 instead of slicing through the 940..1380 block
  assert.ok(slices.length >= 3);
  assert.equal(slices[0].startY, 0);
  assert.ok(slices[0].heightPx <= 940, `Expected first slice <= 940, got ${slices[0].heightPx}`);
  assert.equal(slices[1].startY, slices[0].heightPx);
});

test('Day 8 XML gives distinct planned % across all 7 radar axes, honest negative Days 3-8 variance, and extracts float & critical-path predecessors', () => {
  const xmlPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Overhaul_1405_09_26_bcd5b93d.xml'
  );
  const xmlText = fs.readFileSync(xmlPath, 'utf8');
  const preview = parseMspXmlText(xmlText, 'Overhaul_1405_09_26.xml');
  const baseState = createInitialProjectState();
  const converted = convertMappedRowsToTasks(
    preview.rawRows,
    preview.suggestedMapping,
    baseState.tasks,
    false
  );
  const adapted = adaptDashboardFromMspXml(converted, baseState, {
    fileName: 'Overhaul_1405_09_26.xml',
    projectMeta: preview.projectMeta,
  });
  const filters = {
    reportDay: adapted.currentReportDay,
    discipline: 'ALL' as const,
    area: 'ALL' as const,
  };

  // 1. Distinct planned % per discipline & area (Radar Chart & Data Sheet)
  const discs = computeDisciplineBreakdown(adapted, filters);
  const areas = computeAreaBreakdown(adapted, filters);
  const distinctDiscPlans = new Set(discs.map((d) => d.plannedPct));
  const distinctAreaPlans = new Set(areas.map((a) => a.plannedPct));
  assert.ok(distinctDiscPlans.size >= 3, `Expected distinct discipline plan % values, got ${[...distinctDiscPlans]}`);
  assert.ok(distinctAreaPlans.size >= 2, `Expected distinct area plan % values, got ${[...distinctAreaPlans]}`);

  const dsSnap = computeDataSheetSnapshot(adapted.dataSheetRows, adapted.currentReportDay, 'en');
  assert.ok(new Set(dsSnap.radarSeries.map((r) => r.planPct)).size >= 5);

  // 2. Honest variance against real MSP TimephasedData Type=4 baseline (Days 3..8 are negative, NOT false positive)
  const sCurve = computeSCurveSeries(adapted, filters);
  for (const dayNum of [3, 4, 5, 6, 7, 8]) {
    const pt = sCurve.find((p) => p.day === dayNum)!;
    assert.ok(pt.actualPct !== null);
    assert.ok(
      pt.actualPct! < pt.baselinePct,
      `Day ${dayNum} should be behind real MSP baseline (${pt.actualPct}% vs ${pt.baselinePct}%)`
    );
  }

  // 3. Float & Predecessor-to-Critical extraction
  assert.ok(adapted.tasks.some((t) => typeof t.totalSlackHours === 'number'));
  assert.ok(adapted.tasks.some((t) => (t.feedsCriticalCount ?? 0) > 0));

  const attention = extractUpcomingCriticalAttentionTasks(adapted.tasks, adapted.currentReportDay, 4, 15);
  assert.ok(attention.length > 0);
  assert.ok(
    attention.some((it) => it.reason === 'feeds_critical_path' || it.reason === 'near_critical_low_float'),
    `Expected near-critical or feeds_critical_path items in attention watchlist, got reasons: ${attention.map((a) => a.reason).join(', ')}`
  );
  // Ensure no high-slack (>60h) feeds_critical_path task crowds out urgent bottlenecks
  assert.ok(
    attention
      .filter((it) => it.reason === 'feeds_critical_path')
      .every((it) => it.totalSlackHours === undefined || it.totalSlackHours <= 60)
  );
});




