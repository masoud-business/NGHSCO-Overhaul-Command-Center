import React, { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  CloudSun,
  FileSpreadsheet,
  GitBranch,
  RefreshCw,
  Users,
} from 'lucide-react';
import type { GlobalFilters, OverhaulProjectState } from '../types/overhaul';
import {
  computeDataSheetSnapshot,
  getTaskActualPctAtDay,
  getTaskPlannedPctAtDay,
  safeDivide,
  type ExecutiveKpiSummary,
  type SCurvePoint,
} from '../utils/analytics';
import {
  formatNumberFa,
  formatPercentFa,
  formatShortJalaliTick,
  formatSignedHours,
  formatSignedPercentFa,
  getSpiThreshold,
  getVarianceThreshold,
  toPersianDigits,
} from '../utils/format';
import {
  getDisciplineLabel,
  getStatusLabel,
  translateWeatherText,
  useI18n,
} from '../utils/i18n';

interface ExecutiveOverviewProps {
  state: OverhaulProjectState;
  filters: GlobalFilters;
  kpis: ExecutiveKpiSummary;
  sCurve: SCurvePoint[];
  isDark: boolean;
  chartAnimations?: boolean;
  onNavigateCritical: () => void;
  onNavigateDataSheet?: () => void;
  onNavigateCoordination?: () => void;
  onNavigatePermits?: () => void;
  onRefreshWeather?: () => void;
  weatherLoading?: boolean;
}

export const ExecutiveOverview: React.FC<ExecutiveOverviewProps> = ({
  state,
  filters,
  kpis,
  sCurve,
  isDark,
  chartAnimations = false,
  onNavigateCritical,
  onNavigateDataSheet,
  onNavigateCoordination,
  onNavigatePermits,
  onRefreshWeather,
  weatherLoading = false,
}) => {
  const { lang, isEn, dir, tr } = useI18n();
  const [chartUnit, setChartUnit] = useState<'pct' | 'hours'>('pct');
  const dsSnap = useMemo(
    () => computeDataSheetSnapshot(state.dataSheetRows, filters.reportDay, lang),
    [state.dataSheetRows, filters.reportDay, lang]
  );

  const effectiveActualDay = Math.min(filters.reportDay, state.currentReportDay);

  const spiState = getSpiThreshold(kpis.spi, lang);
  const varState = getVarianceThreshold(kpis.variancePct, lang);

  const levelTextClass = (level: 'good' | 'warn' | 'critical') => {
    if (level === 'good') return 'text-emerald-700 dark:text-emerald-400';
    if (level === 'warn') return 'text-amber-700 dark:text-amber-400';
    return 'text-rose-700 dark:text-rose-400';
  };

  const levelSurfaceClass = (level: 'good' | 'warn' | 'critical') => {
    if (level === 'good') return 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/60';
    if (level === 'warn') return 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/60';
    return 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200 dark:border-rose-900/60';
  };

  const topDelayedTasks = [...state.tasks]
    .filter((t) => {
      if (filters.discipline !== 'ALL' && t.discipline !== filters.discipline) return false;
      if (filters.area !== 'ALL' && t.area !== filters.area) return false;
      return true;
    })
    .map((t) => {
      const plannedAtDay = Math.round(
        getTaskPlannedPctAtDay(t, filters.reportDay, state.currentReportDay)
      );
      const actualAtDay = Math.round(
        getTaskActualPctAtDay(t, effectiveActualDay, state.currentReportDay, state.dailyProgress)
      );
      return {
        task: t,
        plannedAtDay,
        actualAtDay,
        variance: Math.round((actualAtDay - plannedAtDay) * 10) / 10,
      };
    })
    .sort((a, b) => a.variance - b.variance)
    .slice(0, 5);

  const manpowerDelta = kpis.manpowerTodayTotal - kpis.manpowerYesterdayTotal;
  const varianceDelta = Math.round((kpis.variancePct - kpis.prevDayVariancePct) * 10) / 10;

  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipBg = isDark ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = isDark ? '#334155' : '#CBD5E1';

  return (
    <div className="space-y-6">
      {/* 6 Executive KPI Cards — Single-elevation, threshold-colored, tabular numerals */}
      <section aria-label={tr('شاخص‌های کلیدی عملکرد اورهال', 'Overhaul Key Performance Indicators')}>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {/* KPI 1: Actual vs Plan % */}
          <div className={`rounded-xl border p-5 transition-colors ${levelSurfaceClass(varState.level)}`}>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">{tr('پیشرفت واقعی کل در برابر برنامه مبنا', 'Overall Actual vs Baseline Plan')}</span>
              <span className={`font-semibold ${levelTextClass(varState.level)}`}>{varState.label}</span>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatPercentFa(kpis.actualProgressPct)}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                {tr('برنامه:', 'Plan:')}{' '}
                <span className="font-semibold text-slate-900 dark:text-white">{formatPercentFa(kpis.plannedProgressPct)}</span>
              </div>
            </div>
            <div className="mt-3 h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden relative">
              <div
                className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                style={{ width: `${Math.min(100, kpis.actualProgressPct)}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-900 dark:bg-white"
                style={{ [isEn ? 'left' : 'right']: `${Math.min(100, kpis.plannedProgressPct)}%` }}
                title={`${tr('برنامه مبنا', 'Baseline Plan')}: ${formatPercentFa(kpis.plannedProgressPct)}`}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                {tr('رشد روزانه:', 'Daily Gain:')} +{formatPercentFa(kpis.dailyProgressGainPct)}
              </span>
              <span>{tr('برنامه بازنگری‌شده:', 'Revised Plan:')} {formatPercentFa(kpis.revisedPlannedPct)}</span>
            </div>
          </div>

          {/* KPI 2: Schedule Variance & SPI */}
          <div className={`rounded-xl border p-5 transition-colors ${levelSurfaceClass(spiState.level)}`}>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">{tr('انحراف برنامه (SV) و شاخص SPI', 'Schedule Variance (SV) & SPI')}</span>
              <span className={`font-semibold ${levelTextClass(spiState.level)}`}>{spiState.label}</span>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className={`text-3xl font-extrabold tracking-tight tabular-nums ${levelTextClass(spiState.level)}`}>
                {formatSignedPercentFa(kpis.variancePct)}
              </div>
              <div className={`${isEn ? 'text-right' : 'text-left'} tabular-nums`}>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">{tr('شاخص SPI', 'SPI Index')}</span>
                <span className={`text-xl font-bold ${levelTextClass(spiState.level)}`}>
                  {formatNumberFa(kpis.spi, 2)}
                </span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1">
                {varianceDelta >= 0 ? (
                  <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                )}
                {tr('تغییر نسبت به دیروز:', 'vs Yesterday:')} {formatSignedPercentFa(varianceDelta)}
              </span>
              <span>{tr('فعالیت دارای تاخیر:', 'Delayed Tasks:')} {formatNumberFa(kpis.delayedTaskCount)}</span>
            </div>
          </div>

          {/* KPI 3: Workload Balance & Work Packages Status */}
          <div
            className={`rounded-xl border p-5 transition-colors ${levelSurfaceClass(
              kpis.delayedTaskCount <= 3 ? 'good' : kpis.delayedTaskCount <= 8 ? 'warn' : 'critical'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">{tr('تراز اجرایی، حجم باقیمانده و بسته‌های کاری', 'Work Packages & Remaining Backlog')}</span>
              <CalendarClock className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatNumberFa(kpis.completedTaskCount)}{' '}
                <span className="text-sm font-medium text-slate-500">
                  {tr(`از ${formatNumberFa(kpis.totalTaskCount)} بسته`, `of ${formatNumberFa(kpis.totalTaskCount)} tasks`)}
                </span>
              </div>
              <div className="text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                {tr('باقیمانده:', 'Remaining:')} {formatNumberFa(kpis.remainingHours)} {tr('ساعت', 'hrs')}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>{tr('نیاز روزانه تا پایان:', 'Req. Daily Burn:')} {formatNumberFa(kpis.requiredDailyBurnHours)} {tr('نفر-ساعت', 'M-hrs')}</span>
              <span>{tr('مسیر بحرانی:', 'Critical Path:')} {formatNumberFa(kpis.criticalTaskCount)} {tr('فعالیت', 'tasks')}</span>
            </div>
          </div>

          {/* KPI 4: Man-Hours (Actual vs Planned vs Remaining) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">{tr('نفر-ساعت تجمعی واقعی در برابر مبنا', 'Cumulative Actual vs Baseline Man-Hours')}</span>
              <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                {tr('کل:', 'Total:')} {formatNumberFa(kpis.totalBaselineHours)} {tr('نفر-ساعت', 'M-hrs')}
              </span>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatNumberFa(kpis.totalActualHours)}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                {tr('باقیمانده:', 'Remaining:')} <span className="font-bold text-blue-700 dark:text-blue-400">{formatNumberFa(kpis.remainingHours)}</span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>{tr('میانگین مصرف روزانه:', 'Avg Daily Burn:')} {formatNumberFa(kpis.burnRateHoursPerDay)} {tr('نفر-ساعت', 'M-hrs')}</span>
              <span>
                {tr('ویرایش دستی:', 'Manual Edits:')} {formatNumberFa(kpis.manualOverrideCount)} {tr('ردیف', 'rows')}
              </span>
            </div>
          </div>

          {/* KPI 5: Site Manpower Today vs Peak */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">{tr('حاضرین سایت امروز و نسبت به اوج (Peak)', 'Site Manpower Today vs Peak')}</span>
              <Users className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatNumberFa(kpis.manpowerTodayTotal)} <span className="text-sm font-medium text-slate-500">{tr('نفر', 'pax')}</span>
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                {kpis.manpowerPeakTotal > 0 ? (
                  <>
                    {tr(`نسبت به اوج (${formatNumberFa(kpis.manpowerPeakTotal)}):`, `vs Peak (${formatNumberFa(kpis.manpowerPeakTotal)}):`)}{' '}
                    <span className="font-bold text-slate-900 dark:text-white">{formatPercentFa(kpis.manpowerPeakRatioPct, 0)}</span>
                  </>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      `در انتظار ثبت آمار ${toPersianDigits(state.manpowerLogs[0]?.entries.length ?? 36)} گروه`,
                      `Awaiting attendance for ${formatNumberFa(state.manpowerLogs[0]?.entries.length ?? 36)} teams`
                    )}
                  </span>
                )}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>
                {tr('پیمانکاری:', 'Contractors:')} <strong className="text-slate-900 dark:text-slate-200">{formatNumberFa(kpis.manpowerTodayContractor)}</strong> · {tr('سازمانی:', 'Internal:')}{' '}
                <strong className="text-slate-900 dark:text-slate-200">{formatNumberFa(kpis.manpowerTodayInternal)}</strong>
              </span>
              {kpis.manpowerTodayTotal === 0 && kpis.manpowerYesterdayTotal === 0 ? (
                <span className="text-slate-500 dark:text-slate-400">{tr('آماده ثبت آمار روزانه', 'Ready for daily log')}</span>
              ) : (
                <span className={manpowerDelta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {manpowerDelta >= 0 ? '+' : '−'}
                  {formatNumberFa(Math.abs(manpowerDelta))} {tr('نسبت به دیروز', 'vs yesterday')}
                </span>
              )}
            </div>
          </div>

          {/* KPI 6: Site Weather & Inter-Unit MC Handoff Readiness */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium truncate">{tr('شرایط جوی نی‌ریز و آمادگی تحویل', 'Neyriz Weather & Handoffs')}</span>
              <div className="flex items-center gap-2 shrink-0">
                {onNavigateCoordination && (
                  <button
                    type="button"
                    onClick={onNavigateCoordination}
                    className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {tr('تحویل و هواشناسی', 'Handoff & Weather')}
                  </button>
                )}
                <CloudSun className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {toPersianDigits(kpis.tempMin)}° <span className="text-sm font-medium text-slate-500">{tr('تا', 'to')}</span>{' '}
                {toPersianDigits(kpis.tempMax)}°C
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                {tr('باد', 'Wind')} {formatNumberFa(kpis.windSpeedKmh)} km/h · {translateWeatherText(kpis.weatherCondition, lang)}
              </div>
            </div>
            <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
              {tr('گیت‌های تحویل MC:', 'MC Handoff Gates:')}{' '}
              {formatNumberFa(
                state.coordinationStages.filter((s) => s.status === 'completed').length
              )}{' '}
              {tr('از', 'of')} {formatNumberFa(state.coordinationStages.length)} {tr('گیت تکمیل‌شده (متوسط', 'completed (avg')}{' '}
              {formatPercentFa(
                state.coordinationStages.length > 0
                  ? Math.round(
                      state.coordinationStages.reduce((acc, s) => acc + s.progressPct, 0) /
                        state.coordinationStages.length
                    )
                  : 0,
                0
              )}
              )
            </div>
            <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {tr(
                    `پایش پیش‌بینی جوی تا پایان اورهال (${toPersianDigits(state.totalDurationDays)} روز)`,
                    `${formatNumberFa(state.totalDurationDays)}-day site weather forecast`
                  )}
                </span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {onRefreshWeather && (
                  <button
                    type="button"
                    disabled={weatherLoading}
                    onClick={onRefreshWeather}
                    title={tr('به‌روزرسانی آنلاین آب‌وهوا و پیش‌بینی تا پایان پروژه', 'Refresh live Neyriz forecast through project end')}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[10.5px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${weatherLoading ? 'animate-spin' : ''}`} />
                    {tr('به‌روزرسانی هوا', 'Update Weather')}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Excel Data Sheet Visuals: 4 Discipline Radial Donuts + Discipline & Area Man-Hours Pie Charts */}
      <section aria-label={tr('نمودارهای دونات و دایره‌ای شیت Data', 'Data Sheet Donut and Pie Charts')} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {tr(
                `نمای یکپارچه پیشرفت گرایش‌ها و سهم نفر-ساعت (همگام با شیت Data — روز ${formatNumberFa(dsSnap.activeDay)})`,
                `Unified Discipline Progress & Man-Hour Share (Data Sheet Sync — Day ${formatNumberFa(dsSnap.activeDay)})`
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {toPersianDigits(dsSnap.activeDateJalali)} · {tr('کل واقعی', 'Total Actual')}{' '}
              {formatNumberFa(dsSnap.overhaulActualHrs)} {tr('نفر-ساعت', 'M-hrs')} ({formatPercentFa(dsSnap.overhaulActualPct, 0)}){' '}
              {tr('در برابر برنامه', 'vs Plan')} {formatNumberFa(dsSnap.overhaulPlanHrs)} ({formatPercentFa(dsSnap.overhaulPlanPct, 0)}) ·{' '}
              {tr(`برنامه ${formatNumberFa(state.totalDurationDays)} روزه:`, `${formatNumberFa(state.totalDurationDays)}-Day Plan:`)}{' '}
              {formatNumberFa(dsSnap.totalBaselinePlanHrs)} {tr('ساعت', 'hrs')}
            </p>
          </div>
          <div className="flex items-center gap-2 self-start">
            {onNavigateDataSheet && (
              <button
                type="button"
                onClick={onNavigateDataSheet}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                {tr('ثبت و ویرایش شیت Data', 'Edit Data Sheet')}
              </button>
            )}
            {onNavigateCoordination && (
              <button
                type="button"
                onClick={onNavigateCoordination}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                {tr('تحویل بین‌واحدی و آب‌وهوای سایت', 'Handoff & Site Weather')}
              </button>
            )}
          </div>
        </div>

        {/* 4 Radial Progress Donut Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {dsSnap.disciplineDonuts.map((disc) => {
            const radius = 34;
            const circumference = 2 * Math.PI * radius;
            const dashOffset =
              circumference * (1 - Math.max(0, Math.min(100, disc.actualPct)) / 100);
            return (
              <div
                key={disc.key}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-4"
              >
                <svg width="84" height="84" viewBox="0 0 84 84" className="shrink-0">
                  <circle
                    cx="42"
                    cy="42"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    className="text-slate-100 dark:text-slate-800"
                    strokeWidth="7.5"
                  />
                  <circle
                    cx="42"
                    cy="42"
                    r={radius}
                    fill="none"
                    stroke={disc.color}
                    strokeWidth="7.5"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="round"
                    transform="rotate(-90 42 42)"
                  />
                  <text
                    x="42"
                    y="46"
                    textAnchor="middle"
                    className="fill-slate-900 dark:fill-white text-sm font-extrabold tabular-nums"
                  >
                    {formatPercentFa(disc.actualPct, 0)}
                  </text>
                </svg>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {tr(`گرایش ${disc.label}`, disc.label)}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    {tr('واقعی:', 'Actual:')} <strong className="text-slate-900 dark:text-white">{formatNumberFa(disc.actualHrs)}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {tr('برنامه تا امروز:', 'Plan to Date:')} {formatNumberFa(disc.planHrs)} {tr('ساعت', 'hrs')}
                  </div>
                  <div
                    className={`mt-1 text-[11px] font-bold tabular-nums ${
                      disc.varianceHrs >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatSignedHours(disc.varianceHrs)} {tr('ساعت', 'h')}{' '}
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      ({tr('تحقق روز:', 'Attainment:')} {formatPercentFa(safeDivide(disc.actualHrs * 100, disc.planHrs, 100), 1)})
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 2 Interactive Man-Hours Distribution Donut / Pie Charts */}
        {(() => {
          const hasDiscActuals = dsSnap.disciplinePie.some((s) => s.actualHrs > 0);
          const hasAreaActuals = dsSnap.areaPie.some((s) => s.actualHrs > 0);
          return (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {tr(
                        `سهم نفر-ساعت ${hasDiscActuals ? 'واقعی' : 'برنامه مبنا'} به تفکیک ۴ گرایش (Donut)`,
                        `${hasDiscActuals ? 'Actual' : 'Baseline'} Man-Hours Share by 4 Disciplines (Donut)`
                      )}
                    </h3>
                    {!hasDiscActuals && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        {tr('در انتظار ثبت کارکرد روز ۱ — نمایش سهم وزنی بر اساس برنامه مبنا', 'Awaiting Day 1 actuals — showing baseline weighting')}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {tr('مجموع:', 'Total:')} {formatNumberFa(hasDiscActuals ? dsSnap.overhaulActualHrs : dsSnap.totalBaselinePlanHrs)} {tr('ساعت', 'hrs')}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3">
                  <div className="sm:col-span-6 h-[210px]" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
                      <PieChart>
                        <Pie
                          data={dsSnap.disciplinePie}
                          dataKey={hasDiscActuals ? 'actualHrs' : 'baselineTotalHrs'}
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={2}
                          isAnimationActive={chartAnimations}
                        >
                          {dsSnap.disciplinePie.map((slice) => (
                            <Cell key={slice.key} fill={slice.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: tooltipBg,
                            borderColor: tooltipBorder,
                            borderRadius: '10px',
                            fontSize: '12px',
                            direction: dir,
                            textAlign: isEn ? 'left' : 'right',
                          }}
                          formatter={(v: unknown, name?: string | number) => [
                            `${formatNumberFa(Number(v))} ${tr(
                              `نفر-ساعت ${hasDiscActuals ? 'واقعی' : 'مبنا'}`,
                              hasDiscActuals ? 'Actual M-hrs' : 'Baseline M-hrs'
                            )}`,
                            String(name ?? ''),
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="sm:col-span-6 space-y-2.5 text-xs">
                    {dsSnap.disciplinePie.map((slice) => (
                      <div key={slice.key} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: slice.color }}
                          />
                          {slice.label}
                        </span>
                        <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                          {formatPercentFa(hasDiscActuals ? slice.sharePct : slice.baselineSharePct, 1)}
                          <span className="mx-1.5 text-[11px] font-normal text-slate-500">
                            ({formatNumberFa(hasDiscActuals ? slice.actualHrs : slice.baselineTotalHrs)})
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {tr(
                        `توزیع نفر-ساعت ${hasAreaActuals ? 'واقعی' : 'برنامه مبنا'} در ۳ ناحیه کارخانه (Pie)`,
                        `${hasAreaActuals ? 'Actual' : 'Baseline'} Man-Hours across 3 Plant Areas (Pie)`
                      )}
                    </h3>
                    {!hasAreaActuals && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        {tr('در انتظار ثبت کارکرد روز ۱ — نمایش توزیع بر اساس برنامه مبنا', 'Awaiting Day 1 actuals — showing baseline split')}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Core · MHU · Utility
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-3">
                  <div className="sm:col-span-6 h-[210px]" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
                      <PieChart>
                        <Pie
                          data={dsSnap.areaPie}
                          dataKey={hasAreaActuals ? 'actualHrs' : 'baselineTotalHrs'}
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          outerRadius={82}
                          paddingAngle={1.5}
                          isAnimationActive={chartAnimations}
                        >
                          {dsSnap.areaPie.map((slice) => (
                            <Cell key={slice.key} fill={slice.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: tooltipBg,
                            borderColor: tooltipBorder,
                            borderRadius: '10px',
                            fontSize: '12px',
                            direction: dir,
                            textAlign: isEn ? 'left' : 'right',
                          }}
                          formatter={(v: unknown, name?: string | number) => [
                            `${formatNumberFa(Number(v))} ${tr(
                              `نفر-ساعت ${hasAreaActuals ? 'واقعی' : 'مبنا'}`,
                              hasAreaActuals ? 'Actual M-hrs' : 'Baseline M-hrs'
                            )}`,
                            String(name ?? ''),
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="sm:col-span-6 space-y-3 text-xs">
                    {dsSnap.areaDonuts.map((area) => {
                      const slice = dsSnap.areaPie.find((p) => p.key === area.key);
                      return (
                        <div key={area.key} className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: area.color }}
                              />
                              {area.label}
                            </span>
                            <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                              {formatPercentFa(
                                hasAreaActuals ? slice?.sharePct ?? 0 : slice?.baselineSharePct ?? 0,
                                1
                              )}
                            </span>
                          </div>
                          <div className={`flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums ${isEn ? 'pl-4' : 'pr-4'}`}>
                            <span>
                              {formatNumberFa(hasAreaActuals ? area.actualHrs : area.baselineTotalHrs)}{' '}
                              {tr(hasAreaActuals ? 'نفر-ساعت واقعی' : 'نفر-ساعت مبنا', hasAreaActuals ? 'Actual M-hrs' : 'Baseline M-hrs')}
                            </span>
                            <span>{tr('پیشرفت ناحیه:', 'Area Progress:')} {formatPercentFa(area.actualPct, 0)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </section>

      {/* S-Curve & Daily Burn Rate Interactive Combo Chart */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {tr(
                'منحنی پیشرفت تجمعی (S-Curve) و نرخ اجرای روزانه (Burn Rate)',
                'Cumulative Progress S-Curve & Daily Execution Burn Rate'
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {tr(
                'مقایسه برنامه مبنا، برنامه بازنگری‌شده، پیشرفت واقعی، خط پیش‌بینی اتمام و میله‌های سرعت اجرای روزانه',
                'Comparing Baseline, Revised Plan, Actual Progress, Completion Forecast, and Daily Burn Bars'
              )}
            </p>
          </div>
          <div
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start"
            role="group"
            aria-label={tr('واحد نمایش نمودار منحنی S', 'S-Curve Chart Display Unit')}
          >
            <button
              type="button"
              onClick={() => setChartUnit('pct')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartUnit === 'pct'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr('درصد پیشرفت (٪)', 'Progress (%)')}
            </button>
            <button
              type="button"
              onClick={() => setChartUnit('hours')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartUnit === 'hours'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tr('نفر-ساعت (Man-Hours)', 'Man-Hours')}
            </button>
          </div>
        </div>

        <div className="h-[360px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260}>
            <ComposedChart data={sCurve} margin={{ top: 28, right: 18, left: 10, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="day"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(d) =>
                  formatShortJalaliTick(
                    sCurve.find((p) => p.day === Number(d))?.dateJalali,
                    Number(d)
                  )
                }
              />
              <YAxis
                yAxisId="cum"
                orientation="left"
                tick={{ fill: axisColor, fontSize: 11 }}
                domain={chartUnit === 'pct' ? [0, 100] : [0, 'auto']}
                tickFormatter={(v) =>
                  chartUnit === 'pct' ? `${toPersianDigits(v)}%` : formatNumberFa(v)
                }
              />
              <YAxis
                yAxisId="daily"
                orientation="right"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) =>
                  chartUnit === 'pct' ? `${toPersianDigits(v)}%` : formatNumberFa(v)
                }
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: tooltipBg,
                  borderColor: tooltipBorder,
                  borderRadius: '10px',
                  fontSize: '12px',
                  direction: dir,
                  textAlign: isEn ? 'left' : 'right',
                }}
                labelFormatter={(label) => {
                  const pt = sCurve.find((p) => p.day === Number(label));
                  return tr(
                    `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(label ?? ''))})`,
                    `Date ${pt?.dateJalali ?? ''} (Day ${String(label ?? '')})`
                  );
                }}
                formatter={(value: unknown, name?: string | number) => {
                  const labelName = String(name ?? '');
                  if (value === null || value === undefined) return ['—', labelName];
                  const num = Number(value);
                  const formatted =
                    chartUnit === 'pct' ? formatPercentFa(num, 1) : `${formatNumberFa(num)} ${tr('نفر-ساعت', 'M-hrs')}`;
                  return [formatted, labelName];
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              {(() => {
                const cutoffDay = Math.min(filters.reportDay, state.currentReportDay);
                const cutoffDate = sCurve.find((p) => p.day === cutoffDay)?.dateJalali;
                return (
                  <ReferenceLine
                    yAxisId="cum"
                    x={cutoffDay}
                    stroke="#0284C7"
                    strokeDasharray="4 4"
                    label={{
                      value: `${tr('تاریخ گزارش', 'Report Date')} (${formatShortJalaliTick(cutoffDate, cutoffDay)})`,
                      fill: '#0284C7',
                      fontSize: 11,
                      position: 'top',
                      offset: 8,
                    }}
                  />
                );
              })()}
              <Bar
                yAxisId="daily"
                dataKey={chartUnit === 'pct' ? 'dailyActualPct' : 'dailyActualHours'}
                name={
                  chartUnit === 'pct'
                    ? tr('پیشرفت روزانه واقعی (%)', 'Daily Actual Progress (%)')
                    : tr('نفر-ساعت روزانه واقعی', 'Daily Actual Man-Hours')
                }
                fill={isDark ? '#1D4ED8' : '#93C5FD'}
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
                isAnimationActive={chartAnimations}
              />
              <Line
                yAxisId="cum"
                type="monotone"
                dataKey={chartUnit === 'pct' ? 'baselinePct' : 'baselineHours'}
                name={tr('برنامه مبنا (Baseline)', 'Baseline Plan')}
                stroke="#475569"
                strokeWidth={2}
                dot={false}
                isAnimationActive={chartAnimations}
              />
              <Line
                yAxisId="cum"
                type="monotone"
                dataKey={chartUnit === 'pct' ? 'revisedPct' : 'revisedHours'}
                name={tr('برنامه بازنگری‌شده (Revised)', 'Revised Plan')}
                stroke="#D97706"
                strokeWidth={2}
                strokeDasharray="5 3"
                dot={false}
                isAnimationActive={chartAnimations}
              />
              <Line
                yAxisId="cum"
                type="monotone"
                dataKey={chartUnit === 'pct' ? 'actualPct' : 'actualHours'}
                name={tr('پیشرفت واقعی (Actual)', 'Actual Progress')}
                stroke="#059669"
                strokeWidth={3}
                dot={{ r: 3.5, fill: '#059669' }}
                connectNulls={false}
                isAnimationActive={chartAnimations}
              />
              <Line
                yAxisId="cum"
                type="monotone"
                dataKey={chartUnit === 'pct' ? 'forecastPct' : 'forecastHours'}
                name={tr('پیش‌بینی اتمام (Forecast)', 'Completion Forecast')}
                stroke="#DC2626"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                dot={false}
                connectNulls
                isAnimationActive={chartAnimations}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Bottom 2-Column Operational Brief: Top 5 Critical Watchlist + Executive Summary & Achievements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {tr('گلوگاه‌های بحرانی و فعالیت‌های دارای بیشترین انحراف', 'Critical Bottlenecks & Top Delayed Activities')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tr('مرتب‌شده بر اساس بیشترین انحراف منفی نسبت به برنامه مبنا', 'Sorted by worst negative schedule variance vs baseline')}
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateCritical}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('مشاهده و ویرایش همه فعالیت‌ها', 'View & Edit All Activities')}
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className={`w-full text-xs ${isEn ? 'text-left' : 'text-right'} border-collapse`}>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className={`py-2.5 ${isEn ? 'pr-3' : 'pl-3'} font-medium`}>{tr('فعالیت و کد WBS', 'Activity & WBS')}</th>
                  <th className="py-2.5 px-2 font-medium text-center">{tr('برنامه', 'Plan')}</th>
                  <th className="py-2.5 px-2 font-medium text-center">{tr('واقعی', 'Actual')}</th>
                  <th className="py-2.5 px-2 font-medium text-center">{tr('انحراف', 'Variance')}</th>
                  <th className={`py-2.5 ${isEn ? 'pl-2' : 'pr-2'} font-medium text-center`}>{tr('وضعیت', 'Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {topDelayedTasks.map(({ task: t, plannedAtDay, actualAtDay, variance }) => {
                  return (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className={`py-3 ${isEn ? 'pr-3' : 'pl-3'}`}>
                        <div className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {t.taskName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {toPersianDigits(t.wbs)} · {getDisciplineLabel(t.discipline, lang)} · {t.area}
                          {t.critical ? tr(' · مسیر بحرانی', ' · Critical Path') : ''}
                          {t.isManualOverride ? tr(' · ویرایش دستی', ' · Manual Edit') : ''}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-center tabular-nums text-slate-600 dark:text-slate-300">
                        {formatPercentFa(plannedAtDay, 0)}
                      </td>
                      <td className="py-3 px-2 text-center tabular-nums font-semibold text-slate-900 dark:text-white">
                        {formatPercentFa(actualAtDay, 0)}
                      </td>
                      <td
                        className={`py-3 px-2 text-center tabular-nums font-bold ${
                          variance < -5
                            ? 'text-rose-600 dark:text-rose-400'
                            : variance < -2
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatSignedPercentFa(variance, 1)}
                      </td>
                      <td className={`py-3 ${isEn ? 'pl-2' : 'pr-2'} text-center whitespace-nowrap`}>
                        <span
                          className={`text-xs font-medium ${
                            t.status === 'delayed' || t.status === 'halted'
                              ? 'text-rose-700 dark:text-rose-400'
                              : t.status === 'attention'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {getStatusLabel(t.status, lang)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {tr('خلاصه مدیریتی روز گزارش', 'Executive Daily Summary')}
              </h3>
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </div>
            <p className="text-sm leading-7 text-slate-700 dark:text-slate-300">
              {state.executiveSummaryNote}
            </p>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-3">
              {tr('دستاوردهای فنی اخیر ثبت‌شده (آیتم‌های مهم)', 'Recent Technical Milestones & Key Achievements')}
            </h4>
            <ul className="space-y-2.5">
              {state.achievements.slice(0, 3).map((ach) => (
                <li key={ach.id} className="flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{ach.title}</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {tr('روز', 'Day')} {toPersianDigits(ach.day)} · {ach.area} / {getDisciplineLabel(ach.discipline, lang)} — {ach.impactNote}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
