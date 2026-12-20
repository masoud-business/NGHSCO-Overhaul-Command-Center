import type {
  CoordinationStage,
  DailyDataSheetRow,
  DailyManpowerLog,
  DailyProgressRecord,
  Discipline,
  MspXmlResourceSummary,
  OverhaulProjectState,
  OverhaulTask,
  PlantArea,
} from '../types/overhaul';
import { SEED_COORDINATION_STAGES } from '../data/realDataSheet';
import { extractHeavyActiveKeyActivities } from './analytics';

export interface FreshBaselineOptions {
  projectName: string;
  plantUnit: string;
  overhaulCycle: string;
  chartStartDateJalali?: string;
  startDateJalali: string;
  totalDurationDays: number;
  currentReportDay: number;
  fileName: string;
  zeroOutActuals: boolean;
  keepSupervisors: boolean;
  keepContractors: boolean;
  extractedResources?: MspXmlResourceSummary[];
  useExtractedResources?: boolean;
}

export function advanceJalaliDate(startJalali: string, offsetDays: number): string {
  const m = startJalali.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return `روز ${offsetDays + 1}`;
  let year = Number(m[1]);
  let month = Number(m[2]);
  let day = Number(m[3]) + offsetDays;
  const maxDayOfMonth = (mo: number) => (mo <= 6 ? 31 : mo <= 11 ? 30 : 29);
  while (day > maxDayOfMonth(month)) {
    day -= maxDayOfMonth(month);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  while (day < 1) {
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    day += maxDayOfMonth(month);
  }
  return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
}

/**
 * Returns exact non-negative calendar day offset from `fromJalali` to `toJalali` (0 if equal or invalid).
 */
export function jalaliDiffDays(fromJalali: string, toJalali: string): number {
  const norm = (s: string) => {
    const m = s.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
    if (!m) return null;
    return `${m[1]}/${m[2].padStart(2, '0')}/${m[3].padStart(2, '0')}`;
  };
  const a = norm(fromJalali);
  const b = norm(toJalali);
  if (!a || !b || a === b) return 0;
  for (let step = 1; step <= 60; step++) {
    if (advanceJalaliDate(a, step) === b) return step;
  }
  return 0;
}

/**
 * Pure deterministic engine that initializes a brand-new OverhaulProjectState
 * from an uploaded MSP Baseline schedule.
 * Supports an earlier `chartStartDateJalali` (e.g. 1405/09/18 unplanned early start)
 * before the official Baseline `startDateJalali` (e.g. 1405/09/20), keeping planned
 * Baseline & expected progress strictly at 0% on the pre-start headstart days.
 */
export function buildFreshProjectFromMspBaseline(
  rawTasks: OverhaulTask[],
  currentState: OverhaulProjectState,
  options: FreshBaselineOptions
): OverhaulProjectState {
  const baselineStart = options.startDateJalali.trim() || currentState.startDateJalali;
  const chartStart = (options.chartStartDateJalali ?? baselineStart).trim() || baselineStart;
  const preStartDays = Math.max(0, Math.min(15, jalaliDiffDays(chartStart, baselineStart)));

  const baselineDuration = Math.max(1, Math.min(60, Math.round(options.totalDurationDays || 18)));
  const totalTimelineDays = preStartDays + baselineDuration;
  const activeDay = Math.max(1, Math.min(totalTimelineDays, Math.round(options.currentReportDay || 1)));

  const usedTaskIds = new Set<string>();
  const normalizedTasks: OverhaulTask[] = rawTasks.map((t, idx) => {
    const rawStart = Math.max(1, Math.min(baselineDuration, Math.round(t.startDay || 1)));
    const rawFinish = Math.max(
      rawStart,
      Math.min(baselineDuration, Math.round(t.finishDay || Math.min(baselineDuration, rawStart + 4)))
    );

    // Shift task schedule onto full chart timeline so Baseline starts strictly at preStartDays + 1
    const startDay = preStartDays + rawStart;
    const finishDay = preStartDays + rawFinish;

    const span = Math.max(1, finishDay - startDay + 1);
    const elapsed = Math.max(0, Math.min(span, activeDay - startDay + 1));
    const plannedAtActiveDay =
      activeDay < startDay ? 0 : activeDay >= finishDay ? 100 : Math.round((elapsed / span) * 100);

    const actualPct = options.zeroOutActuals ? 0 : Math.max(0, Math.min(100, t.percentComplete));
    const actualWork = options.zeroOutActuals ? 0 : Math.max(0, Math.round(t.actualWork));

    let uniqueId = (t.id || `BL-${idx + 1}`).trim();
    if (usedTaskIds.has(uniqueId)) {
      let suffix = 2;
      while (usedTaskIds.has(`${uniqueId}-${suffix}`)) {
        suffix += 1;
      }
      uniqueId = `${uniqueId}-${suffix}`;
    }
    usedTaskIds.add(uniqueId);

    return {
      ...t,
      id: uniqueId,
      startDay,
      finishDay,
      startDateStr: t.startDateStr || advanceJalaliDate(baselineStart, rawStart - 1),
      finishDateStr: t.finishDateStr || advanceJalaliDate(baselineStart, rawFinish - 1),
      plannedPercentAtDay10: plannedAtActiveDay,
      percentComplete: actualPct,
      actualWork,
      status: options.zeroOutActuals
        ? 'on_track'
        : actualPct >= 100
        ? 'completed'
        : actualPct - plannedAtActiveDay <= -8
        ? 'delayed'
        : actualPct - plannedAtActiveDay <= -3
        ? 'attention'
        : 'on_track',
      delayReason: options.zeroOutActuals ? '—' : t.delayReason,
      correctiveAction: options.zeroOutActuals
        ? 'پایه‌گذاری جدید از MSP Baseline — آماده شروع اجرا'
        : t.correctiveAction,
      isManualOverride: false,
      overriddenFields: [],
      mspOriginal: {
        taskName: t.taskName,
        wbs: t.wbs,
        discipline: t.discipline,
        area: t.area,
        baselineWork: t.baselineWork,
        actualWork,
        percentComplete: actualPct,
        plannedPercentAtDay10: plannedAtActiveDay,
        startDay,
        finishDay,
        critical: t.critical,
        resourceNames: t.resourceNames,
      },
    };
  });

  const discTotals: Record<Discipline, number> = {
    Mechanical: 0,
    Electrical: 0,
    Instrumentation: 0,
    Refractory: 0,
  };
  const areaTotals: Record<PlantArea, number> = {
    Core: 0,
    MHU: 0,
    Utility: 0,
  };

  const dailyPlanByDisc: Record<Discipline, number[]> = {
    Mechanical: Array(totalTimelineDays).fill(0),
    Electrical: Array(totalTimelineDays).fill(0),
    Instrumentation: Array(totalTimelineDays).fill(0),
    Refractory: Array(totalTimelineDays).fill(0),
  };
  const dailyPlanByArea: Record<PlantArea, number[]> = {
    Core: Array(totalTimelineDays).fill(0),
    MHU: Array(totalTimelineDays).fill(0),
    Utility: Array(totalTimelineDays).fill(0),
  };
  const dailyPlanTotal: number[] = Array(totalTimelineDays).fill(0);

  let totalBaselineHrs = 0;
  let totalActualHrs = 0;
  const actualByDisc: Record<Discipline, number> = {
    Mechanical: 0,
    Electrical: 0,
    Instrumentation: 0,
    Refractory: 0,
  };
  const actualByArea: Record<PlantArea, number> = {
    Core: 0,
    MHU: 0,
    Utility: 0,
  };

  for (const t of normalizedTasks) {
    const hrs = Math.max(0, t.baselineWork);
    totalBaselineHrs += hrs;
    discTotals[t.discipline] += hrs;
    areaTotals[t.area] += hrs;

    const earned = (hrs * t.percentComplete) / 100;
    totalActualHrs += earned;
    actualByDisc[t.discipline] += earned;
    actualByArea[t.area] += earned;

    const span = Math.max(1, t.finishDay - t.startDay + 1);
    const perDay = hrs / span;
    for (let d = t.startDay; d <= t.finishDay; d++) {
      const idx = d - 1;
      if (idx >= preStartDays && idx < totalTimelineDays) {
        dailyPlanTotal[idx] += perDay;
        dailyPlanByDisc[t.discipline][idx] += perDay;
        dailyPlanByArea[t.area][idx] += perDay;
      }
    }
  }

  const safeDiv = (num: number, den: number) =>
    den > 0 ? Math.round((num / den) * 1000) / 10 : 0;

  let cumTotal = 0;
  const cumDisc: Record<Discipline, number> = {
    Mechanical: 0,
    Electrical: 0,
    Instrumentation: 0,
    Refractory: 0,
  };
  const cumArea: Record<PlantArea, number> = {
    Core: 0,
    MHU: 0,
    Utility: 0,
  };

  const dailyProgress: DailyProgressRecord[] = [];
  const dataSheetRows: DailyDataSheetRow[] = [];

  for (let i = 0; i < totalTimelineDays; i++) {
    const day = i + 1;
    const isPreBaselineDay = i < preStartDays;
    const dateJalali = advanceJalaliDate(chartStart, i);
    const dayHrs = isPreBaselineDay ? 0 : Math.round(dailyPlanTotal[i]);

    if (!isPreBaselineDay) {
      cumTotal += dailyPlanTotal[i];
      cumDisc.Mechanical += dailyPlanByDisc.Mechanical[i];
      cumDisc.Electrical += dailyPlanByDisc.Electrical[i];
      cumDisc.Instrumentation += dailyPlanByDisc.Instrumentation[i];
      cumDisc.Refractory += dailyPlanByDisc.Refractory[i];
      cumArea.Core += dailyPlanByArea.Core[i];
      cumArea.MHU += dailyPlanByArea.MHU[i];
      cumArea.Utility += dailyPlanByArea.Utility[i];
    }

    const cumPlanPct = isPreBaselineDay
      ? 0
      : day === totalTimelineDays && totalBaselineHrs > 0
      ? 100
      : Math.min(100, safeDiv(cumTotal, totalBaselineHrs));

    const isActualRecorded = day <= activeDay;
    const fracOfActive = activeDay > 0 ? day / activeDay : 0;

    const actualCumPct = isActualRecorded
      ? options.zeroOutActuals
        ? 0
        : Math.round(safeDiv(totalActualHrs * fracOfActive, totalBaselineHrs) * 10) / 10
      : null;

    const dailyActHrs = isActualRecorded
      ? options.zeroOutActuals
        ? 0
        : Math.round(totalActualHrs / activeDay)
      : null;

    dailyProgress.push({
      day,
      dateJalali,
      baselineCumPct: cumPlanPct,
      revisedCumPct: cumPlanPct,
      actualCumPct,
      dailyPlannedHours: dayHrs,
      dailyActualHours: dailyActHrs,
      weatherCondition: isPreBaselineDay ? 'شروع زودتر (قطع گاز سراسری)' : 'صاف',
      tempMin: 2,
      tempMax: 15,
      windSpeedKmh: 12,
      incidents: 0,
      nearMisses: 0,
      safeDaysStreak: 0,
    });

    const actHrsFor = (tot: number) =>
      isActualRecorded ? (options.zeroOutActuals ? 0 : Math.round(tot * fracOfActive)) : null;
    const actPctFor = (tot: number, base: number) =>
      isActualRecorded
        ? options.zeroOutActuals
          ? 0
          : Math.round(safeDiv(tot * fracOfActive, base))
        : null;

    dataSheetRows.push({
      day,
      dateJalali,
      overhaulActualHrs: actHrsFor(totalActualHrs),
      mechanicalActualHrs: actHrsFor(actualByDisc.Mechanical),
      electricalActualHrs: actHrsFor(actualByDisc.Electrical),
      instrumentationActualHrs: actHrsFor(actualByDisc.Instrumentation),
      refractoryActualHrs: actHrsFor(actualByDisc.Refractory),
      coreActualHrs: actHrsFor(actualByArea.Core),
      mhuActualHrs: actHrsFor(actualByArea.MHU),
      utilityActualHrs: actHrsFor(actualByArea.Utility),
      overhaulActualPct: actPctFor(totalActualHrs, totalBaselineHrs),
      mechanicalActualPct: actPctFor(actualByDisc.Mechanical, discTotals.Mechanical),
      electricalActualPct: actPctFor(actualByDisc.Electrical, discTotals.Electrical),
      instrumentationActualPct: actPctFor(
        actualByDisc.Instrumentation,
        discTotals.Instrumentation
      ),
      refractoryActualPct: actPctFor(actualByDisc.Refractory, discTotals.Refractory),
      coreActualPct: actPctFor(actualByArea.Core, areaTotals.Core),
      mhuActualPct: actPctFor(actualByArea.MHU, areaTotals.MHU),
      utilityActualPct: actPctFor(actualByArea.Utility, areaTotals.Utility),
      overhaulPlanHrs: isPreBaselineDay
        ? 0
        : Math.round(day === totalTimelineDays ? totalBaselineHrs : cumTotal),
      mechanicalPlanHrs: isPreBaselineDay
        ? 0
        : Math.round(day === totalTimelineDays ? discTotals.Mechanical : cumDisc.Mechanical),
      electricalPlanHrs: isPreBaselineDay
        ? 0
        : Math.round(day === totalTimelineDays ? discTotals.Electrical : cumDisc.Electrical),
      instrumentationPlanHrs: isPreBaselineDay
        ? 0
        : Math.round(day === totalTimelineDays ? discTotals.Instrumentation : cumDisc.Instrumentation),
      refractoryPlanHrs: isPreBaselineDay
        ? 0
        : Math.round(day === totalTimelineDays ? discTotals.Refractory : cumDisc.Refractory),
      corePlanHrs: isPreBaselineDay
        ? 0
        : Math.round(day === totalTimelineDays ? areaTotals.Core : cumArea.Core),
      mhuPlanHrs: isPreBaselineDay
        ? 0
        : Math.round(day === totalTimelineDays ? areaTotals.MHU : cumArea.MHU),
      utilityPlanHrs: isPreBaselineDay
        ? 0
        : Math.round(day === totalTimelineDays ? areaTotals.Utility : cumArea.Utility),
      overhaulPlanPct: isPreBaselineDay ? 0 : Math.round(cumPlanPct),
      overhaulPlanFixPct: isPreBaselineDay ? 0 : Math.round(cumPlanPct),
      minTemp: 2,
      maxTemp: 15,
      weather: isPreBaselineDay ? 'شروع زودتر (قطع گاز)' : 'صاف',
    });
  }

  const inferResourceDiscipline = (name: string): Discipline | 'General' => {
    if (/برق|سوئیچگیر|ترانس|رله|یو پی اس|ups/i.test(name)) return 'Electrical';
    if (/ابزاردقیق|کوردینه/i.test(name)) return 'Instrumentation';
    if (/نسوز/i.test(name)) return 'Refractory';
    if (/مکانیک|فلزکار|ولو|داربست|اسپلایس|کمپرسور|کولینگ|تخلیه|سیالات مکانیک|فولاد/i.test(name))
      return 'Mechanical';
    return 'General';
  };

  const inferResourceType = (name: string): 'contractor' | 'internal' => {
    if (/^پ\s|پیمانکار|فلزکار|داربست|ولو|فولاد تکنیک/i.test(name)) return 'contractor';
    if (/فنی مهندسی|تولید|طرح و توسعه|برق منطقه/i.test(name)) return 'internal';
    return 'contractor';
  };

  const xmlContractors =
    options.useExtractedResources &&
    options.extractedResources &&
    options.extractedResources.length > 0
      ? options.extractedResources.map((r, i) => ({
          contractorId: `XML-R${i + 1}`,
          name: r.name,
          type: inferResourceType(r.name),
          discipline: inferResourceDiscipline(r.name),
          plannedHeadcount: 0,
          actualHeadcount: 0,
          loggedManHours: 0,
        }))
      : null;

  const templateContractors =
    xmlContractors ??
    (options.keepContractors && currentState.manpowerLogs[0]?.entries?.length
      ? currentState.manpowerLogs[0].entries
      : []);

  const manpowerLogs: DailyManpowerLog[] = Array.from({ length: activeDay }, (_, i) => ({
    day: i + 1,
    dateJalali: advanceJalaliDate(chartStart, i),
    entries: templateContractors.map((c) => ({
      ...c,
      actualHeadcount: options.zeroOutActuals ? 0 : c.actualHeadcount,
      loggedManHours: options.zeroOutActuals ? 0 : c.loggedManHours,
    })),
  }));

  const freshStages: CoordinationStage[] = SEED_COORDINATION_STAGES.map((st, idx) => ({
    ...st,
    progressPct: options.zeroOutActuals ? (idx === 0 ? 10 : 0) : st.progressPct,
    status: options.zeroOutActuals ? (idx === 0 ? 'active' : 'pending') : st.status,
    activePermits: options.zeroOutActuals ? 0 : st.activePermits,
    blockerNote: options.zeroOutActuals
      ? 'آماده پایش پس از پایه‌گذاری جدید MSP Baseline'
      : st.blockerNote,
  }));

  const preStartMsg =
    preStartDays > 0
      ? ` نمودارها از ${chartStart} آغاز می‌شوند و در ${preStartDays} روز پیش‌شروع (${Array.from({ length: preStartDays }, (_, k) => advanceJalaliDate(chartStart, k)).join(' و ')}) برنامه مبنا ۰٪ لحاظ شده است.`
      : '';

  return {
    ...currentState,
    projectName: options.projectName.trim() || currentState.projectName,
    plantUnit: options.plantUnit.trim() || currentState.plantUnit,
    overhaulCycle: options.overhaulCycle.trim() || `دوره تعمیرات اساسی (${baselineDuration} روزه)`,
    chartStartDateJalali: chartStart,
    startDateJalali: baselineStart,
    totalDurationDays: totalTimelineDays,
    currentReportDay: activeDay,
    lastMspSyncAt: `${advanceJalaliDate(chartStart, activeDay - 1)} — پایه‌گذاری جدید Baseline`,
    mspFileName: options.fileName,
    supervisors: options.keepSupervisors ? currentState.supervisors : [],
    tasks: normalizedTasks,
    dailyProgress,
    dataSheetRows,
    manpowerLogs,
    coordinationStages: freshStages,
    issues: options.zeroOutActuals ? [] : currentState.issues,
    achievements: options.zeroOutActuals ? [] : currentState.achievements,
    directives: options.zeroOutActuals ? [] : currentState.directives,
    executiveSummaryNote: options.zeroOutActuals
      ? `پروژه جدید «${options.projectName || currentState.projectName}» بر اساس فایل MSP Baseline (${options.fileName}) با ${normalizedTasks.length} بسته کاری و مجموع ${Math.round(totalBaselineHrs).toLocaleString('en-US')} نفر-ساعت مبنا (شروع رسمی برنامه: ${baselineStart}) پایه‌گذاری شد.${preStartMsg}`
      : `برنامه مبنای جدید از فایل ${options.fileName} با ${normalizedTasks.length} فعالیت و مجموع ${Math.round(totalBaselineHrs).toLocaleString('en-US')} نفر-ساعت جایگزین شد.${preStartMsg}`,
  };
}

/**
 * Prepends 0%-baseline pre-start days to an already loaded project state when the
 * chart start date (e.g. 1405/09/18 due to unexpected gas cut) precedes official Baseline start (1405/09/20).
 */
export function applyDualStartDatesToState(
  state: OverhaulProjectState,
  chartStartJalali: string,
  baselineStartJalali: string
): OverhaulProjectState {
  const newChartStart = chartStartJalali.trim() || baselineStartJalali;
  const newBaselineStart = baselineStartJalali.trim() || state.startDateJalali;
  const targetPreDays = Math.max(0, Math.min(15, jalaliDiffDays(newChartStart, newBaselineStart)));

  const oldChartStart = (state.chartStartDateJalali || state.startDateJalali).trim();
  const oldPreDays = Math.max(0, Math.min(15, jalaliDiffDays(oldChartStart, state.startDateJalali)));
  const baselineDuration = Math.max(1, state.totalDurationDays - oldPreDays);
  const nextTotalDays = targetPreDays + baselineDuration;

  const baseTasks = state.tasks.map((t) => {
    const rawStart = Math.max(1, t.startDay - oldPreDays);
    const rawFinish = Math.max(rawStart, t.finishDay - oldPreDays);
    return {
      ...t,
      startDay: targetPreDays + rawStart,
      finishDay: targetPreDays + rawFinish,
      startDateStr: advanceJalaliDate(newBaselineStart, rawStart - 1),
      finishDateStr: advanceJalaliDate(newBaselineStart, rawFinish - 1),
    };
  });

  const existingBaseDaily = state.dailyProgress.slice(oldPreDays);
  const existingBaseSheet = state.dataSheetRows.slice(oldPreDays);

  const preDaily: DailyProgressRecord[] = Array.from({ length: targetPreDays }, (_, i) => ({
    day: i + 1,
    dateJalali: advanceJalaliDate(newChartStart, i),
    baselineCumPct: 0,
    revisedCumPct: 0,
    actualCumPct: 0,
    dailyPlannedHours: 0,
    dailyActualHours: 0,
    weatherCondition: 'شروع زودتر (قطع گاز سراسری)',
    tempMin: 2,
    tempMax: 15,
    windSpeedKmh: 12,
    incidents: 0,
    nearMisses: 0,
    safeDaysStreak: 0,
  }));

  const reindexedBaseDaily: DailyProgressRecord[] = existingBaseDaily.map((r, i) => ({
    ...r,
    day: targetPreDays + i + 1,
    dateJalali: advanceJalaliDate(newBaselineStart, i),
  }));

  const preSheet: DailyDataSheetRow[] = Array.from({ length: targetPreDays }, (_, i) => ({
    day: i + 1,
    dateJalali: advanceJalaliDate(newChartStart, i),
    overhaulActualHrs: 0,
    mechanicalActualHrs: 0,
    electricalActualHrs: 0,
    instrumentationActualHrs: 0,
    refractoryActualHrs: 0,
    coreActualHrs: 0,
    mhuActualHrs: 0,
    utilityActualHrs: 0,
    overhaulActualPct: 0,
    mechanicalActualPct: 0,
    electricalActualPct: 0,
    instrumentationActualPct: 0,
    refractoryActualPct: 0,
    coreActualPct: 0,
    mhuActualPct: 0,
    utilityActualPct: 0,
    overhaulPlanHrs: 0,
    mechanicalPlanHrs: 0,
    electricalPlanHrs: 0,
    instrumentationPlanHrs: 0,
    refractoryPlanHrs: 0,
    corePlanHrs: 0,
    mhuPlanHrs: 0,
    utilityPlanHrs: 0,
    overhaulPlanPct: 0,
    overhaulPlanFixPct: 0,
    minTemp: 2,
    maxTemp: 15,
    weather: 'شروع زودتر (قطع گاز)',
  }));

  const reindexedBaseSheet: DailyDataSheetRow[] = existingBaseSheet.map((r, i) => ({
    ...r,
    day: targetPreDays + i + 1,
    dateJalali: advanceJalaliDate(newBaselineStart, i),
  }));

  const deltaPre = targetPreDays - oldPreDays;
  const nextReportDay = Math.max(1, Math.min(nextTotalDays, state.currentReportDay + deltaPre));

  const templateEntries =
    state.manpowerLogs[0]?.entries.map((e) => ({
      ...e,
      actualHeadcount: 0,
      loggedManHours: 0,
    })) ?? [];

  const nextManpowerLogs: DailyManpowerLog[] =
    deltaPre > 0
      ? [
          ...Array.from({ length: targetPreDays }, (_, i) => ({
            day: i + 1,
            dateJalali: advanceJalaliDate(newChartStart, i),
            entries: templateEntries.map((e) => ({ ...e })),
          })),
          ...state.manpowerLogs.slice(oldPreDays).map((m, i) => ({
            ...m,
            day: targetPreDays + i + 1,
            dateJalali: advanceJalaliDate(newBaselineStart, i),
          })),
        ]
      : state.manpowerLogs.slice(oldPreDays - targetPreDays).map((m, i) => ({
          ...m,
          day: i + 1,
          dateJalali: advanceJalaliDate(newChartStart, i),
        }));

  return {
    ...state,
    chartStartDateJalali: newChartStart,
    startDateJalali: newBaselineStart,
    totalDurationDays: nextTotalDays,
    currentReportDay: nextReportDay,
    tasks: baseTasks,
    dailyProgress: [...preDaily, ...reindexedBaseDaily],
    dataSheetRows: [...preSheet, ...reindexedBaseSheet],
    manpowerLogs: nextManpowerLogs,
  };
}

export interface FullMspSyncOptions {
  fileName: string;
  projectMeta?: {
    projectName?: string;
    startDateJalali?: string;
    finishDateJalali?: string;
    statusDateJalali?: string;
    detectedReportDay?: number;
    totalDurationDays?: number;
    dailyTimephasedBuckets?: Array<{
      dateIso: string;
      dateJalali: string;
      planHrs: number;
      actualHrs: number;
    }>;
    dailyTimephasedByDisc?: Record<string, Record<string, number>>;
    dailyTimephasedByArea?: Record<string, Record<string, number>>;
    minutesPerDay?: number;
  };
  overrideReportDay?: number;
}

/**
 * Fully adapts the entire dashboard (tasks, 29-column dataSheetRows, dailyProgress S-Curve,
 * currentReportDay, totalDurationDays, and customReportConfig.reportDateText) to any newly
 * uploaded MS Project XML / CSV / XLSX export while preserving weather forecasts, manpower logs,
 * supervisors, and custom report layout preferences.
 */
export function adaptDashboardFromMspXml(
  syncedTasks: OverhaulTask[],
  currentState: OverhaulProjectState,
  options: FullMspSyncOptions
): OverhaulProjectState {
  const meta = options.projectMeta;
  const chartStart =
    meta?.startDateJalali?.trim() ||
    currentState.chartStartDateJalali ||
    currentState.startDateJalali;
  const totalTimelineDays = Math.max(
    1,
    Math.min(60, Math.round(meta?.totalDurationDays ?? currentState.totalDurationDays ?? 21))
  );

  // Respect official baseline start offset if within timeline, otherwise align to chartStart
  const existingPreDays = jalaliDiffDays(
    chartStart,
    currentState.startDateJalali || chartStart
  );
  const preStartDays =
    existingPreDays > 0 && existingPreDays < totalTimelineDays ? 0 : 0;

  // Detect active report day from XML StatusDate / Timephased actuals / previous day
  const activeDay = Math.max(
    1,
    Math.min(
      totalTimelineDays,
      Math.round(
        options.overrideReportDay ??
          meta?.detectedReportDay ??
          currentState.currentReportDay ??
          1
      )
    )
  );

  const hasTp4ByDisc =
    Boolean(meta?.dailyTimephasedByDisc) &&
    Object.values(meta?.dailyTimephasedByDisc ?? {}).some((dayMap) =>
      Object.values(dayMap).some((v) => v > 0)
    );
  const useExactTaskTpPlan =
    hasTp4ByDisc &&
    options.overrideReportDay === undefined &&
    meta?.detectedReportDay === activeDay;

  // Recompute per-task plannedPercentAtDay10 at activeDay so task table & KPIs match activeDay
  const adaptedTasks: OverhaulTask[] = syncedTasks.map((t) => {
    const startDay = Math.max(1, Math.min(totalTimelineDays, Math.round(t.startDay || 1)));
    const finishDay = Math.max(
      startDay,
      Math.min(totalTimelineDays, Math.round(t.finishDay || startDay))
    );
    const effStart = t.baselineStartDay ?? startDay;
    const effFinish = Math.max(effStart, t.baselineFinishDay ?? finishDay);
    const span = Math.max(1, effFinish - effStart + 1);
    const elapsed = Math.max(0, Math.min(span, activeDay - effStart + 1));
    const linearPlanned =
      activeDay < effStart ? 0 : activeDay >= effFinish ? 100 : Math.round((elapsed / span) * 100);
    const plannedAtActive =
      useExactTaskTpPlan && Number.isFinite(t.plannedPercentAtDay10)
        ? t.plannedPercentAtDay10
        : linearPlanned;

    const status =
      t.percentComplete >= 100
        ? 'completed'
        : t.percentComplete - plannedAtActive <= -8 ||
          (t.critical && t.percentComplete - plannedAtActive <= -5)
        ? 'delayed'
        : t.percentComplete - plannedAtActive <= -3
        ? 'attention'
        : 'on_track';

    return {
      ...t,
      startDay,
      finishDay,
      plannedPercentAtDay10: plannedAtActive,
      status: t.isManualOverride ? t.status : status,
      mspOriginal: t.mspOriginal
        ? {
            ...t.mspOriginal,
            startDay,
            finishDay,
            plannedPercentAtDay10: plannedAtActive,
          }
        : undefined,
    };
  });

  // Aggregate baseline & actual hours by Discipline and Area
  const discTotals: Record<Discipline, number> = {
    Mechanical: 0,
    Electrical: 0,
    Instrumentation: 0,
    Refractory: 0,
  };
  const areaTotals: Record<PlantArea, number> = {
    Core: 0,
    MHU: 0,
    Utility: 0,
  };
  const actualByDisc: Record<Discipline, number> = {
    Mechanical: 0,
    Electrical: 0,
    Instrumentation: 0,
    Refractory: 0,
  };
  const actualByArea: Record<PlantArea, number> = {
    Core: 0,
    MHU: 0,
    Utility: 0,
  };

  const dailyPlanByDisc: Record<Discipline, number[]> = {
    Mechanical: Array(totalTimelineDays).fill(0),
    Electrical: Array(totalTimelineDays).fill(0),
    Instrumentation: Array(totalTimelineDays).fill(0),
    Refractory: Array(totalTimelineDays).fill(0),
  };
  const dailyPlanByArea: Record<PlantArea, number[]> = {
    Core: Array(totalTimelineDays).fill(0),
    MHU: Array(totalTimelineDays).fill(0),
    Utility: Array(totalTimelineDays).fill(0),
  };
  const dailyPlanTotal: number[] = Array(totalTimelineDays).fill(0);

  let totalBaselineHrs = 0;
  let totalActualHrs = 0;

  for (const t of adaptedTasks) {
    const hrs = Math.max(0, t.baselineWork);
    const act = Math.max(0, t.actualWork > 0 ? t.actualWork : (hrs * t.percentComplete) / 100);
    totalBaselineHrs += hrs;
    totalActualHrs += act;
    discTotals[t.discipline] += hrs;
    areaTotals[t.area] += hrs;
    actualByDisc[t.discipline] += act;
    actualByArea[t.area] += act;

    const span = Math.max(1, t.finishDay - t.startDay + 1);
    const perDay = hrs / span;
    for (let d = t.startDay; d <= t.finishDay; d++) {
      const idx = d - 1;
      if (idx >= preStartDays && idx < totalTimelineDays) {
        dailyPlanTotal[idx] += perDay;
        dailyPlanByDisc[t.discipline][idx] += perDay;
        dailyPlanByArea[t.area][idx] += perDay;
      }
    }
  }

  // Optional TimephasedData weights for daily plan & daily actual progression up to activeDay
  const tpByDate = new Map<string, { planHrs: number; actualHrs: number }>();
  for (const b of meta?.dailyTimephasedBuckets ?? []) {
    tpByDate.set(b.dateJalali, { planHrs: b.planHrs, actualHrs: b.actualHrs });
  }

  // When MS Project XML includes TimephasedData planned work, preserve pre-shutdown 0% days and exact daily planned shape.
  // CRITICAL: Use each discipline's and area's OWN TimephasedData Type=4 curve (never overwrite with aggregate share!).
  const dailyTpPlanWeights: number[] = [];
  for (let i = 0; i < totalTimelineDays; i++) {
    const jDate = advanceJalaliDate(chartStart, i);
    const tp = tpByDate.get(jDate);
    dailyTpPlanWeights.push(tp ? Math.max(0, tp.planHrs) : 0);
  }
  const sumTpPlanWeights = dailyTpPlanWeights.reduce((s, w) => s + w, 0);
  if (sumTpPlanWeights > 0 && totalBaselineHrs > 0) {
    for (let i = 0; i < totalTimelineDays; i++) {
      const share = dailyTpPlanWeights[i] / sumTpPlanWeights;
      dailyPlanTotal[i] = totalBaselineHrs * share;
    }
  }

  const applyPerGroupTpWeights = (
    targetMap: Record<string, number[]>,
    totalsMap: Record<string, number>,
    tpSource?: Record<string, Record<string, number>>
  ) => {
    for (const key of Object.keys(targetMap)) {
      const total = totalsMap[key] ?? 0;
      const dayMap = tpSource?.[key];
      if (dayMap && total > 0) {
        const wts: number[] = [];
        for (let i = 0; i < totalTimelineDays; i++) {
          const jDate = advanceJalaliDate(chartStart, i);
          wts.push(Math.max(0, dayMap[jDate] ?? 0));
        }
        const sumW = wts.reduce((s, w) => s + w, 0);
        if (sumW > 0) {
          for (let i = 0; i < totalTimelineDays; i++) {
            targetMap[key][i] = total * (wts[i] / sumW);
          }
          continue;
        }
      }
      // Fallback: keep this group's own schedule-derived daily shape normalized to group total
      const existingSum = targetMap[key].reduce((s, v) => s + v, 0);
      if (existingSum > 0 && total > 0) {
        const factor = total / existingSum;
        for (let i = 0; i < totalTimelineDays; i++) {
          targetMap[key][i] = targetMap[key][i] * factor;
        }
      }
    }
  };

  applyPerGroupTpWeights(dailyPlanByDisc, discTotals, meta?.dailyTimephasedByDisc);
  applyPerGroupTpWeights(dailyPlanByArea, areaTotals, meta?.dailyTimephasedByArea);

  const dailyActualWeights: number[] = [];
  for (let i = 0; i < activeDay; i++) {
    const jDate = advanceJalaliDate(chartStart, i);
    const tp = tpByDate.get(jDate);
    dailyActualWeights.push(tp ? Math.max(0, tp.actualHrs) : 0);
  }
  const sumActualWeights = dailyActualWeights.reduce((s, w) => s + w, 0);
  const cumulativeFracByDay: number[] = [];
  let runningWeight = 0;
  for (let i = 0; i < activeDay; i++) {
    if (sumActualWeights > 0) {
      runningWeight += dailyActualWeights[i];
      cumulativeFracByDay.push(runningWeight / sumActualWeights);
    } else {
      cumulativeFracByDay.push((i + 1) / activeDay);
    }
  }

  // Lookup existing weather forecasts by Jalali date so Neyriz weather is preserved
  const existingDailyByDate = new Map<string, DailyProgressRecord>();
  currentState.dailyProgress.forEach((d) => existingDailyByDate.set(d.dateJalali, d));

  const safeDiv = (num: number, den: number) =>
    den > 0 ? Math.round((num / den) * 1000) / 10 : 0;

  let cumTotal = 0;
  const cumDisc: Record<Discipline, number> = {
    Mechanical: 0,
    Electrical: 0,
    Instrumentation: 0,
    Refractory: 0,
  };
  const cumArea: Record<PlantArea, number> = {
    Core: 0,
    MHU: 0,
    Utility: 0,
  };

  const dailyProgress: DailyProgressRecord[] = [];
  const dataSheetRows: DailyDataSheetRow[] = [];

  for (let i = 0; i < totalTimelineDays; i++) {
    const day = i + 1;
    const dateJalali = advanceJalaliDate(chartStart, i);
    const prevRec = existingDailyByDate.get(dateJalali) ?? currentState.dailyProgress[i];

    const dayHrs = Math.round(dailyPlanTotal[i]);
    cumTotal += dailyPlanTotal[i];
    cumDisc.Mechanical += dailyPlanByDisc.Mechanical[i];
    cumDisc.Electrical += dailyPlanByDisc.Electrical[i];
    cumDisc.Instrumentation += dailyPlanByDisc.Instrumentation[i];
    cumDisc.Refractory += dailyPlanByDisc.Refractory[i];
    cumArea.Core += dailyPlanByArea.Core[i];
    cumArea.MHU += dailyPlanByArea.MHU[i];
    cumArea.Utility += dailyPlanByArea.Utility[i];

    const cumPlanPct =
      day === totalTimelineDays && totalBaselineHrs > 0
        ? 100
        : Math.min(100, safeDiv(cumTotal, totalBaselineHrs));

    const isActualRecorded = day <= activeDay;
    const cumFrac = isActualRecorded ? cumulativeFracByDay[i] : 0;
    const prevCumFrac = i > 0 && isActualRecorded ? cumulativeFracByDay[i - 1] : 0;
    const dailyFrac = Math.max(0, cumFrac - prevCumFrac);

    const actualCumPct = isActualRecorded
      ? Math.round(safeDiv(totalActualHrs * cumFrac, totalBaselineHrs) * 10) / 10
      : null;

    const dailyActHrs = isActualRecorded ? Math.round(totalActualHrs * dailyFrac) : null;

    dailyProgress.push({
      day,
      dateJalali,
      baselineCumPct: cumPlanPct,
      revisedCumPct: cumPlanPct,
      actualCumPct,
      dailyPlannedHours: dayHrs,
      dailyActualHours: dailyActHrs,
      weatherCondition: prevRec?.weatherCondition ?? 'صاف',
      tempMin: prevRec?.tempMin ?? 2,
      tempMax: prevRec?.tempMax ?? 15,
      windSpeedKmh: prevRec?.windSpeedKmh ?? 12,
      incidents: prevRec?.incidents ?? 0,
      nearMisses: prevRec?.nearMisses ?? 0,
      safeDaysStreak: prevRec?.safeDaysStreak ?? 0,
    });

    const actHrsFor = (tot: number) =>
      isActualRecorded ? Math.round(tot * cumFrac) : null;
    const actPctFor = (tot: number, base: number) =>
      isActualRecorded ? safeDiv(tot * cumFrac, base) : null;

    dataSheetRows.push({
      day,
      dateJalali,
      overhaulActualHrs: actHrsFor(totalActualHrs),
      mechanicalActualHrs: actHrsFor(actualByDisc.Mechanical),
      electricalActualHrs: actHrsFor(actualByDisc.Electrical),
      instrumentationActualHrs: actHrsFor(actualByDisc.Instrumentation),
      refractoryActualHrs: actHrsFor(actualByDisc.Refractory),
      coreActualHrs: actHrsFor(actualByArea.Core),
      mhuActualHrs: actHrsFor(actualByArea.MHU),
      utilityActualHrs: actHrsFor(actualByArea.Utility),
      overhaulActualPct: actPctFor(totalActualHrs, totalBaselineHrs),
      mechanicalActualPct: actPctFor(actualByDisc.Mechanical, discTotals.Mechanical),
      electricalActualPct: actPctFor(actualByDisc.Electrical, discTotals.Electrical),
      instrumentationActualPct: actPctFor(
        actualByDisc.Instrumentation,
        discTotals.Instrumentation
      ),
      refractoryActualPct: actPctFor(actualByDisc.Refractory, discTotals.Refractory),
      coreActualPct: actPctFor(actualByArea.Core, areaTotals.Core),
      mhuActualPct: actPctFor(actualByArea.MHU, areaTotals.MHU),
      utilityActualPct: actPctFor(actualByArea.Utility, areaTotals.Utility),
      overhaulPlanHrs: Math.round(day === totalTimelineDays ? totalBaselineHrs : cumTotal),
      mechanicalPlanHrs: Math.round(day === totalTimelineDays ? discTotals.Mechanical : cumDisc.Mechanical),
      electricalPlanHrs: Math.round(day === totalTimelineDays ? discTotals.Electrical : cumDisc.Electrical),
      instrumentationPlanHrs: Math.round(
        day === totalTimelineDays ? discTotals.Instrumentation : cumDisc.Instrumentation
      ),
      refractoryPlanHrs: Math.round(day === totalTimelineDays ? discTotals.Refractory : cumDisc.Refractory),
      corePlanHrs: Math.round(day === totalTimelineDays ? areaTotals.Core : cumArea.Core),
      mhuPlanHrs: Math.round(day === totalTimelineDays ? areaTotals.MHU : cumArea.MHU),
      utilityPlanHrs: Math.round(day === totalTimelineDays ? areaTotals.Utility : cumArea.Utility),
      overhaulPlanPct: cumPlanPct,
      overhaulPlanFixPct: cumPlanPct,
      minTemp: prevRec?.tempMin ?? 2,
      maxTemp: prevRec?.tempMax ?? 15,
      weather: prevRec?.weatherCondition ?? 'صاف',
    });
  }

  const activeDateJalali = advanceJalaliDate(chartStart, activeDay - 1);
  const autoKeyActivities = extractHeavyActiveKeyActivities(adaptedTasks, activeDay, 10).map(
    (item) => ({
      id: item.id,
      title: item.title,
      progressPct: item.progressPct,
      linkedTaskId: item.linkedTaskId,
    })
  );
  const taskMap = new Map(adaptedTasks.map((t) => [t.id, t]));
  const updatedCustomConfig = currentState.customReportConfig
    ? {
        ...currentState.customReportConfig,
        reportDateText: activeDateJalali,
        keyActivities:
          currentState.customReportConfig.dataSourceMode === 'custom_override'
            ? currentState.customReportConfig.keyActivities.map((ka) => {
                if (!ka.linkedTaskId) return ka;
                const linked = taskMap.get(ka.linkedTaskId);
                return linked ? { ...ka, progressPct: Math.round(linked.percentComplete * 10) / 10 } : ka;
              })
            : autoKeyActivities.length > 0
            ? autoKeyActivities
            : currentState.customReportConfig.keyActivities,
      }
    : undefined;

  return {
    ...currentState,
    chartStartDateJalali: chartStart,
    startDateJalali: chartStart,
    totalDurationDays: totalTimelineDays,
    currentReportDay: activeDay,
    mspFileName: options.fileName,
    lastMspSyncAt: `${activeDateJalali} — همگام‌سازی کامل با فایل MSP`,
    tasks: adaptedTasks,
    dailyProgress,
    dataSheetRows,
    customReportConfig: updatedCustomConfig,
  };
}
