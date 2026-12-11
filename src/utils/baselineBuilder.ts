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

export interface FreshBaselineOptions {
  projectName: string;
  plantUnit: string;
  overhaulCycle: string;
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

function advanceJalaliDate(startJalali: string, offsetDays: number): string {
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
  return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
}

/**
 * Pure deterministic engine that initializes a brand-new OverhaulProjectState
 * from an uploaded MSP Baseline schedule (starting cleanly from Day 0/1 or
 * importing existing progress while recalculating the entire 1..N S-Curve
 * and Data Sheet planned baselines).
 */
export function buildFreshProjectFromMspBaseline(
  rawTasks: OverhaulTask[],
  currentState: OverhaulProjectState,
  options: FreshBaselineOptions
): OverhaulProjectState {
  const duration = Math.max(1, Math.min(60, Math.round(options.totalDurationDays || 18)));
  const activeDay = Math.max(1, Math.min(duration, Math.round(options.currentReportDay || 1)));

  const usedTaskIds = new Set<string>();
  const normalizedTasks: OverhaulTask[] = rawTasks.map((t, idx) => {
    const startDay = Math.max(1, Math.min(duration, Math.round(t.startDay || 1)));
    const finishDay = Math.max(
      startDay,
      Math.min(duration, Math.round(t.finishDay || Math.min(duration, startDay + 4)))
    );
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
      startDateStr: t.startDateStr || advanceJalaliDate(options.startDateJalali, startDay - 1),
      finishDateStr: t.finishDateStr || advanceJalaliDate(options.startDateJalali, finishDay - 1),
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

  // Accumulate planned daily man-hours per discipline & area across 1..duration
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
    Mechanical: Array(duration).fill(0),
    Electrical: Array(duration).fill(0),
    Instrumentation: Array(duration).fill(0),
    Refractory: Array(duration).fill(0),
  };
  const dailyPlanByArea: Record<PlantArea, number[]> = {
    Core: Array(duration).fill(0),
    MHU: Array(duration).fill(0),
    Utility: Array(duration).fill(0),
  };
  const dailyPlanTotal: number[] = Array(duration).fill(0);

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
      if (idx >= 0 && idx < duration) {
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

  for (let i = 0; i < duration; i++) {
    const day = i + 1;
    const dateJalali = advanceJalaliDate(options.startDateJalali, i);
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
      day === duration && totalBaselineHrs > 0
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
      weatherCondition: 'صاف',
      tempMin: 2,
      tempMax: 15,
      windSpeedKmh: 12,
      incidents: 0,
      nearMisses: 0,
      safeDaysStreak: 151 + (isActualRecorded ? day : activeDay),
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
      overhaulPlanHrs: Math.round(day === duration ? totalBaselineHrs : cumTotal),
      mechanicalPlanHrs: Math.round(day === duration ? discTotals.Mechanical : cumDisc.Mechanical),
      electricalPlanHrs: Math.round(day === duration ? discTotals.Electrical : cumDisc.Electrical),
      instrumentationPlanHrs: Math.round(
        day === duration ? discTotals.Instrumentation : cumDisc.Instrumentation
      ),
      refractoryPlanHrs: Math.round(day === duration ? discTotals.Refractory : cumDisc.Refractory),
      corePlanHrs: Math.round(day === duration ? areaTotals.Core : cumArea.Core),
      mhuPlanHrs: Math.round(day === duration ? areaTotals.MHU : cumArea.MHU),
      utilityPlanHrs: Math.round(day === duration ? areaTotals.Utility : cumArea.Utility),
      overhaulPlanPct: Math.round(cumPlanPct),
      overhaulPlanFixPct: Math.round(cumPlanPct),
      minTemp: 2,
      maxTemp: 15,
      weather: 'صاف',
    });
  }

  // Build fresh manpower logs for days 1..activeDay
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
          plannedHeadcount: Math.max(
            Math.round(r.maxUnits) || 2,
            Math.round(r.totalWorkHours / Math.max(1, duration * 8))
          ),
          actualHeadcount: 0,
          loggedManHours: 0,
        }))
      : null;

  const templateContractors =
    xmlContractors ??
    (options.keepContractors && currentState.manpowerLogs[0]?.entries?.length
      ? currentState.manpowerLogs[0].entries
      : [
          {
            contractorId: 'C-METAL',
            name: 'پیمانکار فلزکاری و تعمیرات مکانیک',
            type: 'contractor' as const,
            discipline: 'Mechanical' as const,
            plannedHeadcount: 80,
            actualHeadcount: 0,
            loggedManHours: 0,
          },
          {
            contractorId: 'C-REFR',
            name: 'پیمانکار نسوزکاری',
            type: 'contractor' as const,
            discipline: 'Refractory' as const,
            plannedHeadcount: 55,
            actualHeadcount: 0,
            loggedManHours: 0,
          },
          {
            contractorId: 'C-ELEC',
            name: 'پیمانکار برق و سوئیچگیر',
            type: 'contractor' as const,
            discipline: 'Electrical' as const,
            plannedHeadcount: 28,
            actualHeadcount: 0,
            loggedManHours: 0,
          },
          {
            contractorId: 'I-NGHSCO',
            name: 'واحدهای سازمانی NGHSCO (نت، بازرسی و HSE)',
            type: 'internal' as const,
            discipline: 'General' as const,
            plannedHeadcount: 70,
            actualHeadcount: 0,
            loggedManHours: 0,
          },
        ]);

  const manpowerLogs: DailyManpowerLog[] = Array.from({ length: activeDay }, (_, i) => ({
    day: i + 1,
    dateJalali: advanceJalaliDate(options.startDateJalali, i),
    entries: templateContractors.map((c) => ({
      ...c,
      actualHeadcount: options.zeroOutActuals ? 0 : c.plannedHeadcount,
      loggedManHours: options.zeroOutActuals ? 0 : Math.round(c.plannedHeadcount * 7.5),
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

  return {
    ...currentState,
    projectName: options.projectName.trim() || currentState.projectName,
    plantUnit: options.plantUnit.trim() || currentState.plantUnit,
    overhaulCycle: options.overhaulCycle.trim() || `دوره تعمیرات اساسی (${duration} روزه)`,
    startDateJalali: options.startDateJalali.trim() || currentState.startDateJalali,
    totalDurationDays: duration,
    currentReportDay: activeDay,
    lastMspSyncAt: `${advanceJalaliDate(options.startDateJalali, activeDay - 1)} — پایه‌گذاری جدید Baseline`,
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
      ? `پروژه جدید «${options.projectName || currentState.projectName}» بر اساس فایل MSP Baseline (${options.fileName}) با ${normalizedTasks.length} بسته کاری و مجموع ${Math.round(totalBaselineHrs).toLocaleString('en-US')} نفر-ساعت مبنا برای دوره ${duration} روزه از ابتدا پایه‌گذاری شد. آماده ثبت پیشرفت واقعی روزانه از روز ۱.`
      : `برنامه مبنای جدید از فایل ${options.fileName} با ${normalizedTasks.length} فعالیت و مجموع ${Math.round(totalBaselineHrs).toLocaleString('en-US')} نفر-ساعت جایگزین شد.`,
  };
}
