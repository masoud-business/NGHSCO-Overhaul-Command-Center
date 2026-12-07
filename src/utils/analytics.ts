import type {
  DailyManpowerLog,
  DailyProgressRecord,
  DelayIssueItem,
  Discipline,
  GlobalFilters,
  OverhaulProjectState,
  OverhaulTask,
  PlantArea,
} from '../types/overhaul';
import { AREA_LIST, DISCIPLINE_LIST } from './format';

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

  const remainingHours = Math.max(0, Math.round(totalBaselineHours - totalActualHours));
  const variancePct = round1(actualProgressPct - plannedProgressPct);
  const spi = round2(safeDivide(actualProgressPct, plannedProgressPct, 1));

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
  if (remainingPct <= 0.1) {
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

  // HSE & Weather
  const logsUpToDay = state.dailyProgress.filter((d) => d.day <= effectiveActualDay);
  const totalIncidents = logsUpToDay.reduce((a, d) => a + d.incidents, 0);
  const totalNearMisses = logsUpToDay.reduce((a, d) => a + d.nearMisses, 0);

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

  let prevBaselinePct = 0;
  let prevActualPct = 0;

  return state.dailyProgress.map((rec) => {
    // Baseline % for filtered subset
    const baselinePct = round1(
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
      actualHours: actualPct !== null ? Math.round((actualPct / 100) * totalBaselineHours) : null,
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
