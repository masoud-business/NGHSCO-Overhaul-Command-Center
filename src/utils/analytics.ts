import type {
  DailyDataSheetRow,
  DailyManpowerLog,
  DailyProgressRecord,
  DelayIssueItem,
  Discipline,
  GlobalFilters,
  OverhaulProjectState,
  OverhaulTask,
  PlantArea,
  PlatformLanguage,
} from '../types/overhaul';
import {
  AREA_LABELS,
  AREA_LIST,
  DISCIPLINE_LABELS,
  DISCIPLINE_LIST,
  getAreaLabel,
  getDisciplineLabel,
} from './format';

export interface ExecutiveKpiSummary {
  totalBaselineHours: number;
  totalActualHours: number;
  remainingHours: number;
  actualProgressPct: number;
  plannedProgressPct: number;
  revisedPlannedPct: number;
  variancePct: number;
  spi: number;
  prevDayActualPct: number;
  prevDayPlannedPct: number;
  prevDayVariancePct: number;
  dailyProgressGainPct: number;
  burnRatePctPerDay: number;
  burnRateHoursPerDay: number;
  forecastFinishDay: number;
  forecastDelayDays: number;
  manpowerTodayTotal: number;
  manpowerTodayContractor: number;
  manpowerTodayInternal: number;
  manpowerPeakTotal: number;
  manpowerPeakRatioPct: number;
  manpowerYesterdayTotal: number;
  safeDaysStreak: number;
  totalIncidents: number;
  totalNearMisses: number;
  weatherCondition: string;
  tempMin: number;
  tempMax: number;
  windSpeedKmh: number;
  manualOverrideCount: number;
  criticalTaskCount: number;
  delayedTaskCount: number;
  completedTaskCount: number;
  totalTaskCount: number;
  requiredDailyBurnHours: number;
  remainingBaselineDays: number;
  activePermitsTotal: number;
  issuedTodayPermitsTotal: number;
  closedPermitsTotal: number;
}

export interface SCurvePoint {
  day: number;
  dateJalali: string;
  baselinePct: number;
  revisedPct: number;
  actualPct: number | null;
  forecastPct: number | null;
  baselineHours: number;
  revisedHours: number;
  actualHours: number | null;
  forecastHours: number | null;
  dailyPlannedHours: number;
  dailyActualHours: number | null;
  dailyActualPct: number | null;
}

export interface DimensionMetric {
  key: string;
  baselineHours: number;
  actualHours: number;
  remainingHours: number;
  plannedPct: number;
  actualPct: number;
  variancePct: number;
  spi: number;
  weightPct: number;
  taskCount: number;
  delayedCount: number;
}

export interface ResourceMetric {
  resourceName: string;
  baselineHours: number;
  actualHours: number;
  remainingHours: number;
  plannedPct: number;
  actualPct: number;
  variancePct: number;
  spi: number;
  weightPct: number;
  taskCount: number;
  criticalTaskCount: number;
  completedTaskCount: number;
  delayedCount: number;
  disciplines: Discipline[];
}

export interface HeatmapCell {
  discipline: Discipline;
  area: PlantArea;
  baselineHours: number;
  plannedPct: number;
  actualPct: number;
  variancePct: number;
  spi: number;
  taskCount: number;
}

export interface ParetoItem {
  category: string;
  impactHours: number;
  sharePct: number;
  cumulativePct: number;
  issueCount: number;
}

export interface ProductivityPoint {
  day: number;
  dateJalali: string;
  contractorHeadcount: number;
  internalHeadcount: number;
  totalHeadcount: number;
  plannedHeadcount: number;
  loggedManHours: number;
  hoursPerPersonDay: number;
  targetHoursPerPersonDay: number;
  utilizationPct: number;
  byContractor: Record<string, number>;
}

/**
 * Filter tasks by Discipline and Area.
 */
export function filterTasks(
  tasks: OverhaulTask[],
  filters: Pick<GlobalFilters, 'discipline' | 'area'>
): OverhaulTask[] {
  return tasks.filter((t) => {
    if (filters.discipline !== 'ALL' && t.discipline !== filters.discipline) return false;
    if (filters.area !== 'ALL' && t.area !== filters.area) return false;
    return true;
  });
}

/**
 * Compute task-level planned % at a given overhaul day (1..totalDurationDays).
 * At day === currentReportDay (10), uses exact task.plannedPercentAtDay10.
 * For other days, smoothly interpolates across [startDay, finishDay].
 */
export function getTaskPlannedPctAtDay(
  task: OverhaulTask,
  day: number,
  currentReportDay: number
): number {
  if (day === currentReportDay) {
    return clamp(task.plannedPercentAtDay10, 0, 100);
  }
  if (day < task.startDay) return 0;
  if (day >= task.finishDay) return 100;
  const span = Math.max(1, task.finishDay - task.startDay + 1);
  const elapsed = day - task.startDay + 1;
  // Smooth anchor through plannedPercentAtDay10 when currentReportDay is within [startDay, finishDay]
  if (currentReportDay >= task.startDay && currentReportDay <= task.finishDay) {
    if (day < currentReportDay) {
      const denom = Math.max(1, currentReportDay - task.startDay + 1);
      return clamp((elapsed / denom) * task.plannedPercentAtDay10, 0, 100);
    } else {
      const remSpan = Math.max(1, task.finishDay - currentReportDay);
      const frac = (day - currentReportDay) / remSpan;
      return clamp(
        task.plannedPercentAtDay10 + frac * (100 - task.plannedPercentAtDay10),
        0,
        100
      );
    }
  }
  return clamp((elapsed / span) * 100, 0, 100);
}

/**
 * Compute task-level actual % at a given day <= currentReportDay.
 */
export function getTaskActualPctAtDay(
  task: OverhaulTask,
  day: number,
  currentReportDay: number,
  dailyProgress: DailyProgressRecord[]
): number {
  if (day >= currentReportDay) {
    return clamp(task.percentComplete, 0, 100);
  }
  const curRec = dailyProgress.find((d) => d.day === currentReportDay);
  const targetRec = dailyProgress.find((d) => d.day === day);
  if (!curRec?.actualCumPct || !targetRec?.actualCumPct || curRec.actualCumPct <= 0) {
    const ratio = day / Math.max(1, currentReportDay);
    return clamp(task.percentComplete * ratio, 0, 100);
  }
  const scale = targetRec.actualCumPct / curRec.actualCumPct;
  return clamp(task.percentComplete * scale, 0, 100);
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function safeDivide(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return fallback;
  }
  return numerator / denominator;
}

/**
 * Compute Executive KPI Summary fully dynamically from tasks, daily progress, manpower logs, and global filters.
 */
export function computeExecutiveKpis(
  state: OverhaulProjectState,
  filters: GlobalFilters
): ExecutiveKpiSummary {
  const filtered = filterTasks(state.tasks, filters);
  const reportDay = clamp(filters.reportDay, 1, state.totalDurationDays);
  const effectiveActualDay = Math.min(reportDay, state.currentReportDay);

  const totalBaselineHours = filtered.reduce((acc, t) => acc + t.baselineWork, 0);

  // Weighted planned & actual %
  const weightedPlanned = filtered.reduce(
    (acc, t) => acc + t.baselineWork * getTaskPlannedPctAtDay(t, reportDay, state.currentReportDay),
    0
  );
  const weightedActual = filtered.reduce(
    (acc, t) =>
      acc +
      t.baselineWork *
        getTaskActualPctAtDay(t, effectiveActualDay, state.currentReportDay, state.dailyProgress),
    0
  );

  const plannedProgressPct = round1(safeDivide(weightedPlanned, totalBaselineHours, 0));
  const actualProgressPct = round1(safeDivide(weightedActual, totalBaselineHours, 0));

  // Previous day comparison
  const prevDay = Math.max(1, effectiveActualDay - 1);
  const prevWeightedPlanned = filtered.reduce(
    (acc, t) => acc + t.baselineWork * getTaskPlannedPctAtDay(t, prevDay, state.currentReportDay),
    0
  );
  const prevWeightedActual = filtered.reduce(
    (acc, t) =>
      acc +
      t.baselineWork *
        getTaskActualPctAtDay(t, prevDay, state.currentReportDay, state.dailyProgress),
    0
  );
  const prevDayPlannedPct = round1(safeDivide(prevWeightedPlanned, totalBaselineHours, 0));
  const prevDayActualPct = round1(safeDivide(prevWeightedActual, totalBaselineHours, 0));
  const prevDayVariancePct = round1(prevDayActualPct - prevDayPlannedPct);

  const dailyProgressGainPct =
    effectiveActualDay === 1 ? actualProgressPct : round1(actualProgressPct - prevDayActualPct);

  // Actual man-hours: at currentReportDay use exact sum of task.actualWork (reflects manual edits directly!)
  let totalActualHours: number;
  if (effectiveActualDay === state.currentReportDay) {
    totalActualHours = Math.round(filtered.reduce((acc, t) => acc + t.actualWork, 0));
  } else {
    const scale = safeDivide(actualProgressPct, Math.max(1, round1(safeDivide(filtered.reduce((a, t) => a + t.baselineWork * t.percentComplete, 0), totalBaselineHours, 1))), 1);
    totalActualHours = Math.round(
      filtered.reduce((acc, t) => acc + t.actualWork, 0) * scale
    );
  }

  const isPreStartDay1 = effectiveActualDay <= 1 && totalActualHours === 0 && actualProgressPct === 0;
  const remainingHours = Math.max(0, Math.round(totalBaselineHours - totalActualHours));
  const variancePct = round1(actualProgressPct - plannedProgressPct);
  const spi = isPreStartDay1 ? 1 : round2(safeDivide(actualProgressPct, plannedProgressPct, 1));

  // Revised plan from dailyProgress offset
  const dayRec =
    state.dailyProgress.find((d) => d.day === reportDay) ??
    state.dailyProgress[state.dailyProgress.length - 1];
  const revisedRatio = dayRec ? safeDivide(dayRec.revisedCumPct, dayRec.baselineCumPct, 1) : 1;
  const revisedPlannedPct = round1(clamp(plannedProgressPct * revisedRatio, 0, 100));

  // Burn rate & Forecast Finish (EAC)
  const burnRatePctPerDay = round2(safeDivide(actualProgressPct, effectiveActualDay, 0));
  const burnRateHoursPerDay = Math.round(safeDivide(totalActualHours, effectiveActualDay, 0));

  // Earned Schedule / SPI-based Forecast Finish (EAC) accounting for S-Curve tail deceleration
  const remainingPct = Math.max(0, 100 - actualProgressPct);
  let forecastFinishDay = state.totalDurationDays;
  if (isPreStartDay1) {
    forecastFinishDay = state.totalDurationDays;
  } else if (remainingPct <= 0.1) {
    forecastFinishDay = effectiveActualDay;
  } else {
    const remainingPlanDays = Math.max(0.5, state.totalDurationDays - effectiveActualDay);
    const effectiveSpi = Math.max(0.45, spi);
    forecastFinishDay = round1(effectiveActualDay + safeDivide(remainingPlanDays, effectiveSpi, remainingPlanDays));
  }
  const forecastDelayDays = round1(forecastFinishDay - state.totalDurationDays);

  // Manpower stats for selected day (filtered by discipline if selected)
  const manpowerSummary = computeDayManpowerTotals(
    state.manpowerLogs,
    effectiveActualDay,
    filters.discipline
  );

  // HSE Permits & Weather
  const logsUpToDay = state.dailyProgress.filter((d) => d.day <= effectiveActualDay);
  const totalIncidents = logsUpToDay.reduce((a, d) => a + d.incidents, 0);
  const totalNearMisses = logsUpToDay.reduce((a, d) => a + d.nearMisses, 0);
  const permitList = state.permitCategories ?? [];
  const activePermitsTotal = permitList.reduce((a, p) => a + (p.activeCount || 0), 0);
  const issuedTodayPermitsTotal = permitList.reduce((a, p) => a + (p.issuedToday || 0), 0);
  const closedPermitsTotal = permitList.reduce((a, p) => a + (p.closedCount || 0), 0);

  const completedTaskCount = filtered.filter((t) => t.percentComplete >= 100 || t.status === 'completed').length;
  const remainingBaselineDays = Math.max(0, state.totalDurationDays - effectiveActualDay);
  const requiredDailyBurnHours =
    remainingBaselineDays > 0
      ? Math.round(remainingHours / remainingBaselineDays)
      : remainingHours;

  return {
    totalBaselineHours,
    totalActualHours,
    remainingHours,
    actualProgressPct,
    plannedProgressPct,
    revisedPlannedPct,
    variancePct,
    spi,
    prevDayActualPct,
    prevDayPlannedPct,
    prevDayVariancePct,
    dailyProgressGainPct,
    burnRatePctPerDay,
    burnRateHoursPerDay,
    forecastFinishDay,
    forecastDelayDays,
    manpowerTodayTotal: manpowerSummary.todayTotal,
    manpowerTodayContractor: manpowerSummary.todayContractor,
    manpowerTodayInternal: manpowerSummary.todayInternal,
    manpowerPeakTotal: manpowerSummary.peakTotal,
    manpowerPeakRatioPct: manpowerSummary.peakRatioPct,
    manpowerYesterdayTotal: manpowerSummary.yesterdayTotal,
    safeDaysStreak: dayRec?.safeDaysStreak ?? 0,
    totalIncidents,
    totalNearMisses,
    weatherCondition: dayRec?.weatherCondition ?? 'صاف',
    tempMin: dayRec?.tempMin ?? 0,
    tempMax: dayRec?.tempMax ?? 12,
    windSpeedKmh: dayRec?.windSpeedKmh ?? 12,
    manualOverrideCount: filtered.filter((t) => t.isManualOverride).length,
    criticalTaskCount: filtered.filter((t) => t.critical).length,
    delayedTaskCount: filtered.filter((t) => t.status === 'delayed' || t.status === 'halted').length,
    completedTaskCount,
    totalTaskCount: filtered.length,
    requiredDailyBurnHours,
    remainingBaselineDays,
    activePermitsTotal,
    issuedTodayPermitsTotal,
    closedPermitsTotal,
  };
}

function computeDayManpowerTotals(
  logs: DailyManpowerLog[],
  day: number,
  disciplineFilter: Discipline | 'ALL'
) {
  const filterEntry = (entryDiscipline: Discipline | 'General') =>
    disciplineFilter === 'ALL' || entryDiscipline === disciplineFilter || entryDiscipline === 'General';

  const getTotals = (log: DailyManpowerLog | undefined) => {
    if (!log) return { total: 0, contractor: 0, internal: 0 };
    let contractor = 0;
    let internal = 0;
    for (const e of log.entries) {
      if (!filterEntry(e.discipline)) continue;
      if (e.type === 'contractor') contractor += e.actualHeadcount;
      else internal += e.actualHeadcount;
    }
    return { total: contractor + internal, contractor, internal };
  };

  const todayLog = logs.find((l) => l.day === day) ?? logs[logs.length - 1];
  const prevLog = logs.find((l) => l.day === Math.max(1, day - 1));
  const today = getTotals(todayLog);
  const yesterday = getTotals(prevLog);

  let peakTotal = today.total;
  for (const log of logs) {
    const t = getTotals(log).total;
    if (t > peakTotal) peakTotal = t;
  }

  return {
    todayTotal: today.total,
    todayContractor: today.contractor,
    todayInternal: today.internal,
    yesterdayTotal: yesterday.total,
    peakTotal,
    peakRatioPct: round1(safeDivide(today.total * 100, peakTotal, 0)),
  };
}

/**
 * Compute Interactive S-Curve & Burn Rate series dynamically reflecting filters and live task overrides.
 */
export function computeSCurveSeries(
  state: OverhaulProjectState,
  filters: GlobalFilters
): SCurvePoint[] {
  const filtered = filterTasks(state.tasks, filters);
  const totalBaselineHours = filtered.reduce((acc, t) => acc + t.baselineWork, 0);
  const effectiveActualDay = Math.min(filters.reportDay, state.currentReportDay);

  // Live actual % at effectiveActualDay from filtered tasks
  const liveActualAtCutoff = safeDivide(
    filtered.reduce(
      (acc, t) =>
        acc +
        t.baselineWork *
          getTaskActualPctAtDay(t, effectiveActualDay, state.currentReportDay, state.dailyProgress),
      0
    ),
    totalBaselineHours,
    0
  );

  // Forecast finish day from KPIs
  const kpis = computeExecutiveKpis(state, filters);
  const remainingDaysToForecast = Math.max(1, kpis.forecastFinishDay - effectiveActualDay);

  const isUnfiltered = filters.discipline === 'ALL' && filters.area === 'ALL';
  const dpAtCurrent = state.dailyProgress.find((d) => d.day === state.currentReportDay);
  const kpiAtCurrentPlanPct = safeDivide(
    filtered.reduce((acc, t) => acc + t.baselineWork * t.plannedPercentAtDay10, 0),
    totalBaselineHours,
    0
  );
  // When project baseline curve comes from real MS Project TimephasedData Type=4,
  // use it directly so Days 1..N variance never mixes linear Start/Finish with Timephased actuals.
  const useDailyProgressBaselineCurve =
    isUnfiltered &&
    dpAtCurrent !== undefined &&
    Math.abs(dpAtCurrent.baselineCumPct - kpiAtCurrentPlanPct) <= 1.5;

  let prevBaselinePct = 0;
  let prevActualPct = 0;

  return state.dailyProgress.map((rec) => {
    // Baseline % for filtered subset (or exact MSP Timephased curve when unfiltered & synced)
    const baselinePct = useDailyProgressBaselineCurve
      ? round1(clamp(rec.baselineCumPct, 0, 100))
      : round1(
          safeDivide(
            filtered.reduce(
              (acc, t) => acc + t.baselineWork * getTaskPlannedPctAtDay(t, rec.day, state.currentReportDay),
              0
            ),
            totalBaselineHours,
            0
          )
        );
    const revisedRatio = safeDivide(rec.revisedCumPct, rec.baselineCumPct, 1);
    const revisedPct = round1(clamp(baselinePct * revisedRatio, 0, 100));

    let actualPct: number | null = null;
    if (rec.day <= effectiveActualDay) {
      actualPct = round1(
        safeDivide(
          filtered.reduce(
            (acc, t) =>
              acc +
              t.baselineWork *
                getTaskActualPctAtDay(t, rec.day, state.currentReportDay, state.dailyProgress),
            0
          ),
          totalBaselineHours,
          0
        )
      );
    }

    // Smooth forecast trajectory starting at effectiveActualDay
    let forecastPct: number | null = null;
    if (rec.day === effectiveActualDay) {
      forecastPct = actualPct;
    } else if (rec.day > effectiveActualDay) {
      const stepsForward = rec.day - effectiveActualDay;
      const tNorm = clamp(stepsForward / remainingDaysToForecast, 0, 1);
      // Ease-out curve mirroring S-curve tail deceleration
      const eased = 1 - Math.pow(1 - tNorm, 1.35);
      forecastPct = round1(
        clamp(liveActualAtCutoff + (100 - liveActualAtCutoff) * eased, 0, 100)
      );
    }

    const dailyPlannedPct = Math.max(0, baselinePct - prevBaselinePct);
    const dailyPlannedHours = Math.round((dailyPlannedPct / 100) * totalBaselineHours);

    let dailyActualPct: number | null = null;
    let dailyActualHours: number | null = null;
    if (actualPct !== null) {
      dailyActualPct = round1(Math.max(0, actualPct - prevActualPct));
      dailyActualHours = Math.round((dailyActualPct / 100) * totalBaselineHours);
      prevActualPct = actualPct;
    }

    prevBaselinePct = baselinePct;

    return {
      day: rec.day,
      dateJalali: rec.dateJalali,
      baselinePct,
      revisedPct,
      actualPct,
      forecastPct,
      baselineHours: Math.round((baselinePct / 100) * totalBaselineHours),
      revisedHours: Math.round((revisedPct / 100) * totalBaselineHours),
      actualHours:
        actualPct !== null
          ? rec.day === effectiveActualDay
            ? kpis.totalActualHours
            : Math.round((actualPct / 100) * totalBaselineHours)
          : null,
      forecastHours:
        forecastPct !== null ? Math.round((forecastPct / 100) * totalBaselineHours) : null,
      dailyPlannedHours,
      dailyActualHours,
      dailyActualPct,
    };
  });
}

/**
 * Compute performance breakdown by Discipline (4 disciplines).
 */
export function computeDisciplineBreakdown(
  state: OverhaulProjectState,
  filters: GlobalFilters
): DimensionMetric[] {
  const effectiveDay = Math.min(filters.reportDay, state.currentReportDay);
  const scopedTasks = filterTasks(state.tasks, { discipline: 'ALL', area: filters.area });
  const grandTotalHours = scopedTasks.reduce((a, t) => a + t.baselineWork, 0);

  return DISCIPLINE_LIST.map((disc) => {
    const list = scopedTasks.filter((t) => t.discipline === disc);
    return aggregateDimension(disc, list, grandTotalHours, filters.reportDay, effectiveDay, state);
  });
}

/**
 * Compute performance breakdown by Plant Area (3 areas).
 */
export function computeAreaBreakdown(
  state: OverhaulProjectState,
  filters: GlobalFilters
): DimensionMetric[] {
  const effectiveDay = Math.min(filters.reportDay, state.currentReportDay);
  const scopedTasks = filterTasks(state.tasks, { discipline: filters.discipline, area: 'ALL' });
  const grandTotalHours = scopedTasks.reduce((a, t) => a + t.baselineWork, 0);

  return AREA_LIST.map((area) => {
    const list = scopedTasks.filter((t) => t.area === area);
    return aggregateDimension(area, list, grandTotalHours, filters.reportDay, effectiveDay, state);
  });
}

function aggregateDimension(
  key: string,
  list: OverhaulTask[],
  grandTotalHours: number,
  reportDay: number,
  effectiveActualDay: number,
  state: OverhaulProjectState
): DimensionMetric {
  const baselineHours = list.reduce((a, t) => a + t.baselineWork, 0);
  const plannedPct = round1(
    safeDivide(
      list.reduce(
        (a, t) => a + t.baselineWork * getTaskPlannedPctAtDay(t, reportDay, state.currentReportDay),
        0
      ),
      baselineHours,
      0
    )
  );
  const actualPct = round1(
    safeDivide(
      list.reduce(
        (a, t) =>
          a +
          t.baselineWork *
            getTaskActualPctAtDay(t, effectiveActualDay, state.currentReportDay, state.dailyProgress),
        0
      ),
      baselineHours,
      0
    )
  );
  const actualHours =
    effectiveActualDay === state.currentReportDay
      ? Math.round(list.reduce((a, t) => a + t.actualWork, 0))
      : Math.round((actualPct / 100) * baselineHours);
  const variancePct = round1(actualPct - plannedPct);
  const spi = round2(safeDivide(actualPct, plannedPct, 1));

  return {
    key,
    baselineHours,
    actualHours,
    remainingHours: Math.max(0, baselineHours - actualHours),
    plannedPct,
    actualPct,
    variancePct,
    spi,
    weightPct: round1(safeDivide(baselineHours * 100, grandTotalHours, 0)),
    taskCount: list.length,
    delayedCount: list.filter((t) => t.status === 'delayed' || t.status === 'halted').length,
  };
}

/**
 * Split multi-resource strings from MSP XML / CSV (e.g. "مکانیک، برق") into clean unique names.
 */
export function parseTaskResourceNames(raw?: string): string[] {
  const clean = (raw ?? '').trim();
  if (!clean || clean === '—' || clean === '-') {
    return ['تخصیص‌نیافته'];
  }
  const tokens = clean
    .split(/[,،;/|]+/)
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && s !== '—' && s !== '-');

  if (tokens.length === 0) return ['تخصیص‌نیافته'];
  const unique = Array.from(new Set(tokens));
  if (unique.length > 1) {
    return unique.filter((t) => t !== 'تخصیص‌یافته در MSP');
  }
  return unique;
}

/**
 * Compute workload, progress, SPI, and status breakdown grouped by MSP Resource Name.
 * Splits multi-resource task hours evenly across assigned resources so total baselineHours
 * stays conserved with the filtered task total.
 */
export function computeResourceBreakdown(
  state: OverhaulProjectState,
  filters: GlobalFilters
): ResourceMetric[] {
  const effectiveDay = Math.min(filters.reportDay, state.currentReportDay);
  const scopedTasks = filterTasks(state.tasks, filters);
  const grandTotalHours = scopedTasks.reduce((acc, t) => acc + t.baselineWork, 0);

  interface Bucket {
    baselineExact: number;
    actualExact: number;
    weightedPlanned: number;
    weightedActual: number;
    taskCount: number;
    criticalTaskCount: number;
    completedTaskCount: number;
    delayedCount: number;
    disciplines: Set<Discipline>;
  }

  const buckets = new Map<string, Bucket>();

  for (const task of scopedTasks) {
    const resources = parseTaskResourceNames(task.resourceNames);
    const shareFactor = 1 / Math.max(1, resources.length);
    const sharedBaseline = task.baselineWork * shareFactor;
    const plannedPct = getTaskPlannedPctAtDay(task, filters.reportDay, state.currentReportDay);
    const actualPct = getTaskActualPctAtDay(
      task,
      effectiveDay,
      state.currentReportDay,
      state.dailyProgress
    );
    const sharedActualWork =
      effectiveDay === state.currentReportDay
        ? task.actualWork * shareFactor
        : (actualPct / 100) * sharedBaseline;
    const isCompleted = task.percentComplete >= 100 || task.status === 'completed';
    const isDelayed = task.status === 'delayed' || task.status === 'halted';

    for (const resName of resources) {
      let b = buckets.get(resName);
      if (!b) {
        b = {
          baselineExact: 0,
          actualExact: 0,
          weightedPlanned: 0,
          weightedActual: 0,
          taskCount: 0,
          criticalTaskCount: 0,
          completedTaskCount: 0,
          delayedCount: 0,
          disciplines: new Set<Discipline>(),
        };
        buckets.set(resName, b);
      }
      b.baselineExact += sharedBaseline;
      b.actualExact += sharedActualWork;
      b.weightedPlanned += sharedBaseline * plannedPct;
      b.weightedActual += sharedBaseline * actualPct;
      b.taskCount += 1;
      if (task.critical) b.criticalTaskCount += 1;
      if (isCompleted) b.completedTaskCount += 1;
      if (isDelayed) b.delayedCount += 1;
      b.disciplines.add(task.discipline);
    }
  }

  return Array.from(buckets.entries())
    .map(([resourceName, b]) => {
      const baselineHours = Math.round(b.baselineExact);
      const actualHours = Math.round(b.actualExact);
      const plannedPct = round1(safeDivide(b.weightedPlanned, b.baselineExact, 0));
      const actualPct = round1(safeDivide(b.weightedActual, b.baselineExact, 0));
      const variancePct = round1(actualPct - plannedPct);
      const spi = round2(safeDivide(actualPct, plannedPct, 1));
      return {
        resourceName,
        baselineHours,
        actualHours,
        remainingHours: Math.max(0, baselineHours - actualHours),
        plannedPct,
        actualPct,
        variancePct,
        spi,
        weightPct: round1(safeDivide(b.baselineExact * 100, grandTotalHours, 0)),
        taskCount: b.taskCount,
        criticalTaskCount: b.criticalTaskCount,
        completedTaskCount: b.completedTaskCount,
        delayedCount: b.delayedCount,
        disciplines: Array.from(b.disciplines),
      };
    })
    .sort((a, b) => b.baselineHours - a.baselineHours || b.taskCount - a.taskCount);
}

/**
 * Compute 4 Disciplines × 3 Plant Areas Cross-Sectional Deviation Heatmap.
 */
export function computeHeatmapMatrix(
  state: OverhaulProjectState,
  filters: GlobalFilters
): HeatmapCell[] {
  const effectiveDay = Math.min(filters.reportDay, state.currentReportDay);
  const cells: HeatmapCell[] = [];

  for (const discipline of DISCIPLINE_LIST) {
    for (const area of AREA_LIST) {
      const subset = state.tasks.filter(
        (t) => t.discipline === discipline && t.area === area
      );
      const baselineHours = subset.reduce((a, t) => a + t.baselineWork, 0);
      const plannedPct = round1(
        safeDivide(
          subset.reduce(
            (a, t) =>
              a + t.baselineWork * getTaskPlannedPctAtDay(t, filters.reportDay, state.currentReportDay),
            0
          ),
          baselineHours,
          0
        )
      );
      const actualPct = round1(
        safeDivide(
          subset.reduce(
            (a, t) =>
              a +
              t.baselineWork *
                getTaskActualPctAtDay(t, effectiveDay, state.currentReportDay, state.dailyProgress),
            0
          ),
          baselineHours,
          0
        )
      );
      cells.push({
        discipline,
        area,
        baselineHours,
        plannedPct,
        actualPct,
        variancePct: round1(actualPct - plannedPct),
        spi: round2(safeDivide(actualPct, plannedPct, 1)),
        taskCount: subset.length,
      });
    }
  }
  return cells;
}

/**
 * Compute Pareto analysis of Delay Causes (sorted descending by impactHours + cumulative %).
 */
export function computeParetoAnalysis(
  issues: DelayIssueItem[],
  filters: Pick<GlobalFilters, 'discipline' | 'area'>
): ParetoItem[] {
  const scoped = issues.filter((i) => {
    if (filters.discipline !== 'ALL' && i.discipline !== filters.discipline) return false;
    if (filters.area !== 'ALL' && i.area !== filters.area) return false;
    return true;
  });

  const grouped = new Map<string, { hours: number; count: number }>();
  for (const issue of scoped) {
    const prev = grouped.get(issue.category) ?? { hours: 0, count: 0 };
    grouped.set(issue.category, {
      hours: prev.hours + issue.impactHours,
      count: prev.count + 1,
    });
  }

  const sorted = Array.from(grouped.entries())
    .map(([category, data]) => ({
      category,
      impactHours: data.hours,
      issueCount: data.count,
    }))
    .sort((a, b) => b.impactHours - a.impactHours);

  const totalImpact = sorted.reduce((acc, item) => acc + item.impactHours, 0);
  let running = 0;

  return sorted.map((item) => {
    running += item.impactHours;
    return {
      category: item.category,
      impactHours: item.impactHours,
      issueCount: item.issueCount,
      sharePct: round1(safeDivide(item.impactHours * 100, totalImpact, 0)),
      cumulativePct: round1(safeDivide(running * 100, totalImpact, 0)),
    };
  });
}

/**
 * Compute daily Manpower & Productivity time series (Man-Hours logged vs Man-Days on site).
 */
export function computeManpowerProductivity(
  logs: DailyManpowerLog[],
  disciplineFilter: Discipline | 'ALL',
  targetHoursPerPersonDay = 8.5
): ProductivityPoint[] {
  return logs.map((log) => {
    let contractorHeadcount = 0;
    let internalHeadcount = 0;
    let plannedHeadcount = 0;
    let loggedManHours = 0;
    const byContractor: Record<string, number> = {};

    for (const entry of log.entries) {
      if (
        disciplineFilter !== 'ALL' &&
        entry.discipline !== disciplineFilter &&
        entry.discipline !== 'General'
      ) {
        continue;
      }
      if (entry.type === 'contractor') contractorHeadcount += entry.actualHeadcount;
      else internalHeadcount += entry.actualHeadcount;
      plannedHeadcount += entry.plannedHeadcount;
      loggedManHours += entry.loggedManHours;
      byContractor[entry.contractorId] = entry.actualHeadcount;
    }

    const totalHeadcount = contractorHeadcount + internalHeadcount;
    const hoursPerPersonDay = round2(safeDivide(loggedManHours, totalHeadcount, 0));
    const utilizationPct = round1(
      safeDivide(hoursPerPersonDay * 100, targetHoursPerPersonDay, 0)
    );

    return {
      day: log.day,
      dateJalali: log.dateJalali,
      contractorHeadcount,
      internalHeadcount,
      totalHeadcount,
      plannedHeadcount,
      loggedManHours,
      hoursPerPersonDay,
      targetHoursPerPersonDay,
      utilizationPct,
      byContractor,
    };
  });
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface DataSheetDonutMetric {
  key: string;
  label: string;
  color: string;
  actualHrs: number;
  planHrs: number;
  baselineTotalHrs: number;
  actualPct: number;
  planPct: number;
  variancePct: number;
  varianceHrs: number;
  spi: number;
}

export interface DataSheetPieSlice {
  key: string;
  label: string;
  color: string;
  actualHrs: number;
  planHrs: number;
  baselineTotalHrs: number;
  sharePct: number;
  baselineSharePct: number;
}

export interface DataSheetRadarPoint {
  subject: string;
  group: 'discipline' | 'area';
  actualPct: number;
  planPct: number;
  variancePct: number;
}

export interface DataSheetDivergingPoint {
  key: string;
  label: string;
  group: 'discipline' | 'area';
  varianceHrs: number;
  actualHrs: number;
  planHrs: number;
  actualPct: number;
  planPct: number;
}

export interface DataSheetSCurvePoint {
  day: number;
  dateJalali: string;
  planPct: number;
  planFixPct: number;
  actualPct: number | null;
  planHrs: number;
  actualHrs: number | null;
  dailyActualHrs: number | null;
  dailyPlanHrs: number;
  weather: string;
  minTemp: number | null;
  maxTemp: number | null;
}

export interface DataSheetSnapshot {
  activeDay: number;
  activeDateJalali: string;
  totalDays: number;
  overhaulActualHrs: number;
  overhaulPlanHrs: number;
  totalBaselinePlanHrs: number;
  remainingPlanHrs: number;
  overhaulActualPct: number;
  overhaulPlanPct: number;
  overhaulPlanFixPct: number;
  variancePct: number;
  varianceHrs: number;
  spi: number;
  dailyGainHrs: number;
  dailyGainPct: number;
  weather: string;
  minTemp: number | null;
  maxTemp: number | null;
  disciplineDonuts: DataSheetDonutMetric[];
  areaDonuts: DataSheetDonutMetric[];
  disciplinePie: DataSheetPieSlice[];
  areaPie: DataSheetPieSlice[];
  radarSeries: DataSheetRadarPoint[];
  divergingVariance: DataSheetDivergingPoint[];
  scurveSeries: DataSheetSCurvePoint[];
}

const DISC_COLORS: Record<Discipline, string> = {
  Mechanical: '#2563eb',
  Electrical: '#d97706',
  Instrumentation: '#7c3aed',
  Refractory: '#e11d48',
};

const AREA_COLORS: Record<PlantArea, string> = {
  Core: '#1d4ed8',
  MHU: '#0d9488',
  Utility: '#64748b',
};

/**
 * Compute full visual & analytical snapshot from the editable Excel `Data` sheet rows.
 * If selectedDay is omitted, automatically picks the latest day that has recorded actuals.
 */
export function computeDataSheetSnapshot(
  rows: DailyDataSheetRow[],
  selectedDay?: number,
  lang: PlatformLanguage = 'fa'
): DataSheetSnapshot {
  const sorted = [...rows].sort((a, b) => a.day - b.day);
  const lastRow = sorted[sorted.length - 1];
  const rowsWithActuals = sorted.filter(
    (r) => r.overhaulActualHrs !== null && r.overhaulActualPct !== null
  );
  const latestActualRow =
    rowsWithActuals.length > 0 ? rowsWithActuals[rowsWithActuals.length - 1] : sorted[0];

  const activeRow =
    (selectedDay !== undefined
      ? sorted.find((r) => r.day === selectedDay && r.overhaulActualHrs !== null)
      : undefined) ?? latestActualRow;

  const prevRow = activeRow ? sorted.find((r) => r.day === activeRow.day - 1) : undefined;

  const totalBaselinePlanHrs = lastRow?.overhaulPlanHrs ?? 30296;
  const overhaulActualHrs = activeRow?.overhaulActualHrs ?? 0;
  const overhaulPlanHrs = activeRow?.overhaulPlanHrs ?? 0;
  const overhaulActualPct = activeRow?.overhaulActualPct ?? 0;
  const overhaulPlanPct = activeRow?.overhaulPlanPct ?? 0;
  const overhaulPlanFixPct = activeRow?.overhaulPlanFixPct ?? overhaulPlanPct;

  const isSheetPreStartDay1 =
    (activeRow?.day ?? 1) <= 1 && overhaulActualHrs === 0 && overhaulActualPct === 0;
  const variancePct = round1(overhaulActualPct - overhaulPlanPct);
  const varianceHrs = Math.round(overhaulActualHrs - overhaulPlanHrs);
  const spi = isSheetPreStartDay1 ? 1 : round2(safeDivide(overhaulActualPct, overhaulPlanPct, 1));
  const dailyGainHrs = prevRow?.overhaulActualHrs != null
    ? Math.max(0, overhaulActualHrs - prevRow.overhaulActualHrs)
    : overhaulActualHrs;
  const dailyGainPct = prevRow?.overhaulActualPct != null
    ? round1(Math.max(0, overhaulActualPct - prevRow.overhaulActualPct))
    : overhaulActualPct;

  const buildMetric = (
    key: string,
    label: string,
    color: string,
    actualHrs: number | null,
    planHrs: number,
    baselineTotalHrs: number,
    actualPctVal: number | null
  ): DataSheetDonutMetric => {
    const actHrs = actualHrs ?? 0;
    const planPct = round1(clamp(safeDivide(planHrs * 100, baselineTotalHrs, 0), 0, 100));
    const actPct =
      actualPctVal !== null
        ? round1(actualPctVal)
        : round1(clamp(safeDivide(actHrs * 100, baselineTotalHrs, 0), 0, 100));
    return {
      key,
      label,
      color,
      actualHrs: actHrs,
      planHrs,
      baselineTotalHrs,
      actualPct: actPct,
      planPct,
      variancePct: round1(actPct - planPct),
      varianceHrs: Math.round(actHrs - planHrs),
      spi: round2(safeDivide(actPct, planPct, 1)),
    };
  };

  const disciplineDonuts: DataSheetDonutMetric[] = [
    buildMetric(
      'Mechanical',
      getDisciplineLabel('Mechanical', lang),
      DISC_COLORS.Mechanical,
      activeRow?.mechanicalActualHrs ?? null,
      activeRow?.mechanicalPlanHrs ?? 0,
      lastRow?.mechanicalPlanHrs ?? 0,
      activeRow?.mechanicalActualPct ?? null
    ),
    buildMetric(
      'Electrical',
      getDisciplineLabel('Electrical', lang),
      DISC_COLORS.Electrical,
      activeRow?.electricalActualHrs ?? null,
      activeRow?.electricalPlanHrs ?? 0,
      lastRow?.electricalPlanHrs ?? 0,
      activeRow?.electricalActualPct ?? null
    ),
    buildMetric(
      'Instrumentation',
      getDisciplineLabel('Instrumentation', lang),
      DISC_COLORS.Instrumentation,
      activeRow?.instrumentationActualHrs ?? null,
      activeRow?.instrumentationPlanHrs ?? 0,
      lastRow?.instrumentationPlanHrs ?? 0,
      activeRow?.instrumentationActualPct ?? null
    ),
    buildMetric(
      'Refractory',
      getDisciplineLabel('Refractory', lang),
      DISC_COLORS.Refractory,
      activeRow?.refractoryActualHrs ?? null,
      activeRow?.refractoryPlanHrs ?? 0,
      lastRow?.refractoryPlanHrs ?? 0,
      activeRow?.refractoryActualPct ?? null
    ),
  ];

  const areaDonuts: DataSheetDonutMetric[] = [
    buildMetric(
      'Core',
      getAreaLabel('Core', lang),
      AREA_COLORS.Core,
      activeRow?.coreActualHrs ?? null,
      activeRow?.corePlanHrs ?? 0,
      lastRow?.corePlanHrs ?? 0,
      activeRow?.coreActualPct ?? null
    ),
    buildMetric(
      'MHU',
      getAreaLabel('MHU', lang),
      AREA_COLORS.MHU,
      activeRow?.mhuActualHrs ?? null,
      activeRow?.mhuPlanHrs ?? 0,
      lastRow?.mhuPlanHrs ?? 0,
      activeRow?.mhuActualPct ?? null
    ),
    buildMetric(
      'Utility',
      getAreaLabel('Utility', lang),
      AREA_COLORS.Utility,
      activeRow?.utilityActualHrs ?? null,
      activeRow?.utilityPlanHrs ?? 0,
      lastRow?.utilityPlanHrs ?? 0,
      activeRow?.utilityActualPct ?? null
    ),
  ];

  const totalDiscActualHrs = disciplineDonuts.reduce((s, d) => s + d.actualHrs, 0);
  const totalDiscBaselineHrs = disciplineDonuts.reduce((s, d) => s + d.baselineTotalHrs, 0);
  const disciplinePie: DataSheetPieSlice[] = disciplineDonuts.map((d) => ({
    key: d.key,
    label: d.label,
    color: d.color,
    actualHrs: d.actualHrs,
    planHrs: d.planHrs,
    baselineTotalHrs: d.baselineTotalHrs,
    sharePct: round1(safeDivide(d.actualHrs * 100, totalDiscActualHrs, 0)),
    baselineSharePct: round1(safeDivide(d.baselineTotalHrs * 100, totalDiscBaselineHrs, 0)),
  }));

  const totalAreaActualHrs = areaDonuts.reduce((s, a) => s + a.actualHrs, 0);
  const totalAreaBaselineHrs = areaDonuts.reduce((s, a) => s + a.baselineTotalHrs, 0);
  const areaPie: DataSheetPieSlice[] = areaDonuts.map((a) => ({
    key: a.key,
    label: a.label,
    color: a.color,
    actualHrs: a.actualHrs,
    planHrs: a.planHrs,
    baselineTotalHrs: a.baselineTotalHrs,
    sharePct: round1(safeDivide(a.actualHrs * 100, totalAreaActualHrs, 0)),
    baselineSharePct: round1(safeDivide(a.baselineTotalHrs * 100, totalAreaBaselineHrs, 0)),
  }));

  const conciseAreaLabel = (key: string): string => {
    if (lang === 'en') {
      if (key === 'Core') return 'Area: Core';
      if (key === 'MHU') return 'Area: MHU';
      if (key === 'Utility') return 'Area: Utility';
      return key;
    }
    if (key === 'Core') return 'ناحیه Core';
    if (key === 'MHU') return 'ناحیه MHU';
    if (key === 'Utility') return 'ناحیه Utility';
    return key;
  };

  const radarSeries: DataSheetRadarPoint[] = [
    ...disciplineDonuts.map((d) => ({
      subject: d.label,
      group: 'discipline' as const,
      actualPct: d.actualPct,
      planPct: d.planPct,
      variancePct: d.variancePct,
    })),
    ...areaDonuts.map((a) => ({
      subject: conciseAreaLabel(a.key),
      group: 'area' as const,
      actualPct: a.actualPct,
      planPct: a.planPct,
      variancePct: a.variancePct,
    })),
  ];

  const divergingVariance: DataSheetDivergingPoint[] = [
    ...disciplineDonuts.map((d) => ({
      key: d.key,
      label: d.label,
      group: 'discipline' as const,
      varianceHrs: d.varianceHrs,
      actualHrs: d.actualHrs,
      planHrs: d.planHrs,
      actualPct: d.actualPct,
      planPct: d.planPct,
    })),
    ...areaDonuts.map((a) => ({
      key: a.key,
      label: conciseAreaLabel(a.key),
      group: 'area' as const,
      varianceHrs: a.varianceHrs,
      actualHrs: a.actualHrs,
      planHrs: a.planHrs,
      actualPct: a.actualPct,
      planPct: a.planPct,
    })),
  ];

  let prevPlanHrs = 0;
  let prevActHrs = 0;
  const scurveSeries: DataSheetSCurvePoint[] = sorted.map((r) => {
    const dailyPlanHrs = Math.max(0, r.overhaulPlanHrs - prevPlanHrs);
    prevPlanHrs = r.overhaulPlanHrs;
    let dailyActualHrs: number | null = null;
    if (r.overhaulActualHrs !== null) {
      dailyActualHrs = Math.max(0, r.overhaulActualHrs - prevActHrs);
      prevActHrs = r.overhaulActualHrs;
    }
    return {
      day: r.day,
      dateJalali: r.dateJalali,
      planPct: r.overhaulPlanPct,
      planFixPct: r.overhaulPlanFixPct,
      actualPct: r.overhaulActualPct,
      planHrs: r.overhaulPlanHrs,
      actualHrs: r.overhaulActualHrs,
      dailyActualHrs,
      dailyPlanHrs,
      weather: r.weather,
      minTemp: r.minTemp,
      maxTemp: r.maxTemp,
    };
  });

  return {
    activeDay: activeRow?.day ?? 1,
    activeDateJalali: activeRow?.dateJalali ?? '1405/09/18',
    totalDays: sorted.length,
    overhaulActualHrs,
    overhaulPlanHrs,
    totalBaselinePlanHrs,
    remainingPlanHrs: Math.max(0, totalBaselinePlanHrs - overhaulActualHrs),
    overhaulActualPct,
    overhaulPlanPct,
    overhaulPlanFixPct,
    variancePct,
    varianceHrs,
    spi,
    dailyGainHrs,
    dailyGainPct,
    weather: activeRow?.weather ?? 'آفتابی',
    minTemp: activeRow?.minTemp ?? null,
    maxTemp: activeRow?.maxTemp ?? null,
    disciplineDonuts,
    areaDonuts,
    disciplinePie,
    areaPie,
    radarSeries,
    divergingVariance,
    scurveSeries,
  };
}

/**
 * Deterministic Offline STO Engineering Audit Engine (zero-internet fallback mode).
 * Explicitly separate from LLM API calls — produces pure mathematical diagnostics from project state.
 */
export function buildOfflineStoAuditReport(
  state: OverhaulProjectState,
  filters: GlobalFilters,
  lang: PlatformLanguage = 'fa'
): string {
  const kpis = computeExecutiveKpis(state, filters);
  const ds = computeDataSheetSnapshot(state.dataSheetRows, undefined, lang);
  const pareto = computeParetoAnalysis(state.issues, filters);
  const resources = computeResourceBreakdown(state, filters);
  const delayedCritical = state.tasks
    .filter((t) => t.critical && (t.status === 'delayed' || t.status === 'attention'))
    .sort((a, b) => (a.percentComplete - a.plannedPercentAtDay10) - (b.percentComplete - a.plannedPercentAtDay10))
    .slice(0, 3);
  const laggingDisc = [...ds.disciplineDonuts].sort((a, b) => a.varianceHrs - b.varianceHrs)[0];
  const leadingDisc = [...ds.disciplineDonuts].sort((a, b) => b.actualPct - a.actualPct)[0];
  const topResource = resources[0];

  if (lang === 'en') {
    return [
      `# Offline STO Engineering Diagnostic Report (${state.projectName})`,
      '',
      '## 1. Macro Progress Status (Source: Daily Data Sheet & WBS)',
      `- **Latest Logged Data Sheet Day (Day ${ds.activeDay} — ${ds.activeDateJalali}):** Actual progress **${ds.overhaulActualPct}%** (${ds.overhaulActualHrs.toLocaleString('en-US')} man-hrs) vs. Baseline Plan **${ds.overhaulPlanPct}%** (${ds.overhaulPlanHrs.toLocaleString('en-US')} man-hrs) and Revised Plan **${ds.overhaulPlanFixPct}%**.`,
      `- **Cumulative Variance & SPI:** Cumulative Data Sheet variance is **${ds.variancePct}%** (${ds.varianceHrs >= 0 ? '+' : ''}${ds.varianceHrs.toLocaleString('en-US')} man-hrs) with **SPI = ${ds.spi}**. Total ${ds.totalDays}-day baseline scope: **${ds.totalBaselinePlanHrs.toLocaleString('en-US')}** man-hrs (Remaining: ${ds.remainingPlanHrs.toLocaleString('en-US')} man-hrs).`,
      `- **Detailed WBS Analysis (MS Project — ${state.dailyProgress[filters.reportDay - 1]?.dateJalali ?? `Day ${filters.reportDay}`}):** Weighted actual **${kpis.actualProgressPct}%** vs. planned **${kpis.plannedProgressPct}%** (SPI = ${kpis.spi}), ${kpis.completedTaskCount} of ${kpis.totalTaskCount} work packages completed, required burn rate ${kpis.requiredDailyBurnHours.toLocaleString('en-US')} man-hrs/day.`,
      '',
      '## 2. Discipline, Area & Resource Bottleneck Root-Cause',
      `- **Highest Man-Hour Backlog:** **${laggingDisc.label}** at ${laggingDisc.actualHrs.toLocaleString('en-US')} actual hrs vs. ${laggingDisc.planHrs.toLocaleString('en-US')} planned (Variance: ${laggingDisc.varianceHrs.toLocaleString('en-US')} hrs, ${laggingDisc.actualPct}% complete).`,
      `- **Leading Discipline:** **${leadingDisc.label}** at **${leadingDisc.actualPct}%** (${leadingDisc.actualHrs.toLocaleString('en-US')} man-hrs).`,
      `- **Top Resource Workload:** **${topResource?.resourceName ?? 'N/A'}** carrying **${(topResource?.baselineHours ?? 0).toLocaleString('en-US')}** baseline hrs (${topResource?.weightPct ?? 0}% share, ${topResource?.actualPct ?? 0}% complete, SPI = ${topResource?.spi ?? 1}).`,
      `- **Primary Pareto Delay Cause:** "${pareto[0]?.category ?? 'None recorded'}" (${pareto[0]?.sharePct ?? 0}% share, ${pareto[0]?.impactHours ?? 0} hrs impact).`,
      '',
      '## 3. Critical Path Risks & Schedule Lookahead',
      ...(delayedCritical.length > 0
        ? delayedCritical.map(
            (t, i) =>
              `${i + 1}. **[${t.wbs}] ${t.taskName}** (${getDisciplineLabel(t.discipline, 'en')} / ${getAreaLabel(t.area, 'en')}) — Actual ${t.percentComplete}% vs. Plan ${t.plannedPercentAtDay10}% | Mitigation: ${t.correctiveAction || 'Accelerate critical workfront'}`
          )
        : ['- No critical-path tasks are currently flagged as delayed or requiring escalation.']),
      '',
      '## 4. Recommended 24-Hour Operational Actions (Offline Engine)',
      `1. **Reallocate Crew Capacity to ${laggingDisc.label} & Core Unit:** Recover the ${Math.abs(laggingDisc.varianceHrs).toLocaleString('en-US')} man-hr deficit via night-shift overlap and clearing scaffolding/refractory interferences.`,
      `2. **Weather-Safe Execution (${ds.minTemp ?? '—'} to ${ds.maxTemp ?? '—'} °C):** Enforce lifting and leak-test checklists prior to Mechanical Completion sign-off.`,
      `3. **Advance Pre-Commissioning Readiness:** Expedite Utility (${ds.areaDonuts.find((a) => a.key === 'Utility')?.actualPct ?? 0}%) and MHU (${ds.areaDonuts.find((a) => a.key === 'MHU')?.actualPct ?? 0}%) clearance for parallel cold run.`,
    ].join('\n');
  }

  return [
    `# گزارش تحلیل مهندسی آفلاین اورهال (${state.projectName})`,
    '',
    '## ۱. وضعیت کلان پیشرفت (منبع: شیت واقعی Data و WBS)',
    `- **آخرین روز ثبت‌شده شیت Data (روز ${ds.activeDay} — ${ds.activeDateJalali}):** پیشرفت واقعی **${ds.overhaulActualPct}٪** (${ds.overhaulActualHrs.toLocaleString('en-US')} نفر-ساعت) در برابر برنامه مبنا **${ds.overhaulPlanPct}٪** (${ds.overhaulPlanHrs.toLocaleString('en-US')} نفر-ساعت) و برنامه اصلاحی **${ds.overhaulPlanFixPct}٪**.`,
    `- **انحراف کل و شاخص زمانی:** انحراف تجمعی شیت Data برابر **${ds.variancePct}٪** (${ds.varianceHrs >= 0 ? '+' : ''}${ds.varianceHrs.toLocaleString('en-US')} نفر-ساعت) و شاخص **SPI = ${ds.spi}** است. حجم کل برنامه ${ds.totalDays} روزه: **${ds.totalBaselinePlanHrs.toLocaleString('en-US')}** نفر-ساعت (باقی‌مانده: ${ds.remainingPlanHrs.toLocaleString('en-US')} نفر-ساعت).`,
    `- **تحلیل WBS تفصیلی (MS Project — تاریخ ${state.dailyProgress[filters.reportDay - 1]?.dateJalali ?? `روز ${filters.reportDay}`}):** پیشرفت وزنی ${kpis.actualProgressPct}٪ در برابر ${kpis.plannedProgressPct}٪ (SPI = ${kpis.spi})، تکمیل ${kpis.completedTaskCount} از ${kpis.totalTaskCount} بسته کاری و نرخ مورد نیاز ${kpis.requiredDailyBurnHours.toLocaleString('en-US')} نفر-ساعت/روز.`,
    '',
    '## ۲. ریشه‌یابی گلوگاه‌های گرایشی، نواحی و منابع',
    `- **بیشترین عقب‌ماندگی نفر-ساعت (شیت Data):** گرایش **${laggingDisc.label}** با ${laggingDisc.actualHrs.toLocaleString('en-US')} نفر-ساعت واقعی در برابر ${laggingDisc.planHrs.toLocaleString('en-US')} برنامه‌ای (انحراف ${laggingDisc.varianceHrs.toLocaleString('en-US')} نفر-ساعت، پیشرفت ${laggingDisc.actualPct}٪).`,
    `- **پیشتاز اجرا:** گرایش **${leadingDisc.label}** با پیشرفت **${leadingDisc.actualPct}٪** (${leadingDisc.actualHrs.toLocaleString('en-US')} نفر-ساعت).`,
    `- **بیشترین حجم کار در سطح منابع (Resource Name):** منبع **${topResource?.resourceName ?? '—'}** با سهم **${topResource?.weightPct ?? 0}٪** (${(topResource?.baselineHours ?? 0).toLocaleString('en-US')} نفر-ساعت مبنا و پیشرفت ${topResource?.actualPct ?? 0}٪).`,
    `- **علت اول پارتو توقفات:** «${pareto[0]?.category ?? '—'}» با سهم **${pareto[0]?.sharePct ?? 0}٪** (${pareto[0]?.impactHours ?? 0} نفر-ساعت اثر تاخیر).`,
    '',
    '## ۳. ریسک‌های مسیر بحرانی (Critical Path) و پایش پیش‌رو',
    ...delayedCritical.map(
      (t, i) =>
        `${i + 1}. **[${t.wbs}] ${t.taskName}** (${DISCIPLINE_LABELS[t.discipline]} / ${AREA_LABELS[t.area]}) — واقعی ${t.percentComplete}٪ در برابر برنامه ${t.plannedPercentAtDay10}٪ | اقدام جبرانی: ${t.correctiveAction}`
    ),
    '',
    '## ۴. توصیه‌های عملیاتی ۲۴ ساعت آینده (بدون نیاز به اینترنت)',
    `1. **تمرکز منابع بر ${laggingDisc.label} و ناحیه Core:** جبران کسری ${Math.abs(laggingDisc.varianceHrs).toLocaleString('en-US')} نفر-ساعتی از طریق همپوشانی شیفت شب و حذف تداخل داربست/نسوز.`,
    `2. **تضمین ایمنی در شرایط جوی (${ds.weather}، دمای ${ds.minTemp ?? '—'} تا ${ds.maxTemp ?? '—'} درجه):** کنترل عملیات لیفتینگ و تست نشتی پیش از تایید مراحل تکمیل مکانیکی.`,
    `3. **آماده‌سازی مسیر پیش‌راه‌اندازی:** آزادسازی فوری نواحی Utility (${ds.areaDonuts.find((a) => a.key === 'Utility')?.actualPct ?? 0}٪) و MHU (${ds.areaDonuts.find((a) => a.key === 'MHU')?.actualPct ?? 0}٪) جهت شروع پیش‌راه‌اندازی موازی.`,
  ].join('\n');
}

export interface ExtractedKeyActivity {
  id: string;
  title: string;
  progressPct: number;
  linkedTaskId: string;
  wbs: string;
  baselineWork: number;
  actualWork: number;
  critical: boolean;
  discipline: Discipline;
  area: PlantArea;
  isInProgress: boolean;
}

/**
 * Extracts the most important, highest-volume (man-hour heavy), and currently active
 * tasks for Executive Daily Report "Key Activities" tables.
 */
export function extractHeavyActiveKeyActivities(
  tasks: OverhaulTask[],
  currentReportDay: number,
  limit = 10
): ExtractedKeyActivity[] {
  const workTasks = tasks.filter((t) => t.baselineWork > 0);
  const pool = workTasks.length > 0 ? workTasks : tasks;

  const scored = pool.map((t) => {
    const isInProgress =
      (t.percentComplete > 0 && t.percentComplete < 100) ||
      (t.startDay <= currentReportDay &&
        t.finishDay >= currentReportDay &&
        t.percentComplete < 100);
    const isNearTerm =
      t.percentComplete < 100 &&
      t.startDay <= currentReportDay + 2 &&
      t.finishDay >= currentReportDay - 1;
    const isRecentComplete =
      t.percentComplete >= 100 && t.finishDay >= currentReportDay - 1;

    const activeTier = isInProgress
      ? 1_000_000
      : isNearTerm
      ? 350_000
      : isRecentComplete
      ? 120_000
      : 0;
    const criticalBoost = t.critical ? 180_000 : 0;
    const volumeScore = t.baselineWork * 100 + t.actualWork * 30;
    return {
      task: t,
      isInProgress,
      score: activeTier + criticalBoost + volumeScore,
    };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.task.baselineWork - a.task.baselineWork;
  });

  return scored.slice(0, Math.max(1, limit)).map(({ task, isInProgress }, idx) => ({
    id: `ka-auto-${idx + 1}-${task.id}`,
    title: task.taskName,
    progressPct: Math.round(task.percentComplete * 10) / 10,
    linkedTaskId: task.id,
    wbs: task.wbs,
    baselineWork: task.baselineWork,
    actualWork: task.actualWork,
    critical: task.critical,
    discipline: task.discipline,
    area: task.area,
    isInProgress,
  }));
}

export type UpcomingAttentionReason =
  | 'critical_overdue'
  | 'critical_active'
  | 'critical_upcoming'
  | 'feeds_critical_path'
  | 'near_critical_low_float'
  | 'near_critical_deadline'
  | 'heavy_upcoming_start'
  | 'schedule_slippage';

export interface UpcomingCriticalAttentionItem {
  id: string;
  wbs: string;
  taskName: string;
  discipline: Discipline;
  area: PlantArea;
  baselineWork: number;
  actualWork: number;
  remainingHours: number;
  percentComplete: number;
  plannedPercent: number;
  variancePct: number;
  startDay: number;
  finishDay: number;
  startDateStr: string;
  finishDateStr: string;
  critical: boolean;
  totalSlackHours?: number;
  freeSlackHours?: number;
  feedsCriticalCount?: number;
  downstreamCount?: number;
  responsible: string;
  reason: UpcomingAttentionReason;
  urgencyScore: number;
}

/**
 * Identifies incomplete critical-path and near-critical activities requiring
 * executive attention in the upcoming days: active/overdue critical tasks,
 * direct predecessors that feed the critical path, low-float near-critical
 * activities whose delay could turn them critical, tight deadlines, slippage,
 * and heavy upcoming starts.
 */
export function extractUpcomingCriticalAttentionTasks(
  tasks: OverhaulTask[],
  currentReportDay: number,
  lookaheadDays = 4,
  limit = 18
): UpcomingCriticalAttentionItem[] {
  const items: UpcomingCriticalAttentionItem[] = [];
  const NEAR_CRITICAL_FLOAT_HRS = 20; // <= 2 shifts (~2 work days) of Total Slack

  for (const t of tasks) {
    if (t.percentComplete >= 100) continue;

    const variancePct = Math.round((t.percentComplete - t.plannedPercentAtDay10) * 10) / 10;
    const effectiveAct =
      t.actualWork > 0 ? t.actualWork : (t.baselineWork * t.percentComplete) / 100;
    const remainingHours = Math.max(0, Math.round(t.baselineWork - effectiveAct));
    const totalSlack = t.totalSlackHours;
    const feedsCrit = t.feedsCriticalCount ?? 0;
    const inNearWindow = t.startDay <= currentReportDay + lookaheadDays;

    let reason: UpcomingAttentionReason | null = null;
    let urgencyScore = 0;

    if (t.critical && t.finishDay < currentReportDay) {
      reason = 'critical_overdue';
      urgencyScore = 6000 + t.baselineWork + Math.abs(Math.min(0, variancePct)) * 25;
    } else if (t.critical && t.startDay <= currentReportDay) {
      reason = 'critical_active';
      urgencyScore = 5200 + t.baselineWork + Math.abs(Math.min(0, variancePct)) * 20;
    } else if (t.critical && inNearWindow) {
      reason = 'critical_upcoming';
      urgencyScore = 4700 + t.baselineWork;
    } else if (
      feedsCrit > 0 &&
      inNearWindow &&
      (totalSlack === undefined || totalSlack <= 60)
    ) {
      // Delaying this tight-float direct predecessor directly shifts the critical path!
      reason = 'feeds_critical_path';
      const floatUrgency = totalSlack !== undefined ? Math.max(0, 60 - totalSlack) * 15 : 300;
      urgencyScore = 4200 + floatUrgency + feedsCrit * 220 + t.baselineWork + Math.abs(Math.min(0, variancePct)) * 18;
    } else if (
      totalSlack !== undefined &&
      totalSlack <= NEAR_CRITICAL_FLOAT_HRS &&
      inNearWindow &&
      t.baselineWork > 0
    ) {
      // Low float (<= 2 work days): any small delay pushes this task onto the critical path
      reason = 'near_critical_low_float';
      const floatPenalty = Math.max(0, NEAR_CRITICAL_FLOAT_HRS - totalSlack) * 28;
      urgencyScore = 3900 + floatPenalty + t.baselineWork + Math.abs(Math.min(0, variancePct)) * 16;
    } else if (t.finishDay <= currentReportDay + 2 && t.percentComplete < 85 && t.baselineWork > 0) {
      reason = 'near_critical_deadline';
      urgencyScore = 3200 + t.baselineWork + Math.abs(Math.min(0, variancePct)) * 20;
    } else if (variancePct <= -8 && t.startDay <= currentReportDay) {
      reason = 'schedule_slippage';
      urgencyScore = 2500 + t.baselineWork + Math.abs(variancePct) * 18;
    } else if (
      t.startDay > currentReportDay &&
      inNearWindow &&
      t.baselineWork >= 40
    ) {
      reason = 'heavy_upcoming_start';
      urgencyScore = 1500 + t.baselineWork;
    }

    if (!reason) continue;

    items.push({
      id: t.id,
      wbs: t.wbs,
      taskName: t.taskName,
      discipline: t.discipline,
      area: t.area,
      baselineWork: t.baselineWork,
      actualWork: t.actualWork,
      remainingHours,
      percentComplete: Math.round(t.percentComplete * 10) / 10,
      plannedPercent: Math.round(t.plannedPercentAtDay10 * 10) / 10,
      variancePct,
      startDay: t.startDay,
      finishDay: t.finishDay,
      startDateStr: t.startDateStr,
      finishDateStr: t.finishDateStr,
      critical: t.critical,
      totalSlackHours: t.totalSlackHours,
      freeSlackHours: t.freeSlackHours,
      feedsCriticalCount: t.feedsCriticalCount,
      downstreamCount: t.downstreamCount,
      responsible: t.responsible,
      reason,
      urgencyScore,
    });
  }

  items.sort((a, b) => {
    if (b.urgencyScore !== a.urgencyScore) return b.urgencyScore - a.urgencyScore;
    return b.baselineWork - a.baselineWork;
  });

  return items.slice(0, Math.max(1, limit));
}

