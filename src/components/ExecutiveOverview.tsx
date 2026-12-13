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
  DISCIPLINE_LABELS,
  STATUS_LABELS,
  formatNumberFa,
  formatPercentFa,
  formatShortJalaliTick,
  formatSignedHours,
  formatSignedPercentFa,
  getSpiThreshold,
  getVarianceThreshold,
  toPersianDigits,
} from '../utils/format';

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
  const [chartUnit, setChartUnit] = useState<'pct' | 'hours'>('pct');
  const dsSnap = useMemo(
    () => computeDataSheetSnapshot(state.dataSheetRows, filters.reportDay),
    [state.dataSheetRows, filters.reportDay]
  );

  const effectiveActualDay = Math.min(filters.reportDay, state.currentReportDay);

  const spiState = getSpiThreshold(kpis.spi);
  const varState = getVarianceThreshold(kpis.variancePct);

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
      <section aria-label="شاخص‌های کلیدی عملکرد اورهال">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {/* KPI 1: Actual vs Plan % */}
          <div className={`rounded-xl border p-5 transition-colors ${levelSurfaceClass(varState.level)}`}>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">پیشرفت واقعی کل در برابر برنامه مبنا</span>
              <span className={`font-semibold ${levelTextClass(varState.level)}`}>{varState.label}</span>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatPercentFa(kpis.actualProgressPct)}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                برنامه: <span className="font-semibold text-slate-900 dark:text-white">{formatPercentFa(kpis.plannedProgressPct)}</span>
              </div>
            </div>
            <div className="mt-3 h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden relative">
              <div
                className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                style={{ width: `${Math.min(100, kpis.actualProgressPct)}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-slate-900 dark:bg-white"
                style={{ right: `${Math.min(100, kpis.plannedProgressPct)}%` }}
                title={`برنامه مبنا: ${formatPercentFa(kpis.plannedProgressPct)}`}
              />
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                رشد روزانه: +{formatPercentFa(kpis.dailyProgressGainPct)}
              </span>
              <span>برنامه بازنگری‌شده: {formatPercentFa(kpis.revisedPlannedPct)}</span>
            </div>
          </div>

          {/* KPI 2: Schedule Variance & SPI */}
          <div className={`rounded-xl border p-5 transition-colors ${levelSurfaceClass(spiState.level)}`}>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">انحراف برنامه (SV) و شاخص SPI</span>
              <span className={`font-semibold ${levelTextClass(spiState.level)}`}>{spiState.label}</span>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className={`text-3xl font-extrabold tracking-tight tabular-nums ${levelTextClass(spiState.level)}`}>
                {formatSignedPercentFa(kpis.variancePct)}
              </div>
              <div className="text-left tabular-nums">
                <span className="text-xs text-slate-500 dark:text-slate-400 block">شاخص SPI</span>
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
                تغییر نسبت به دیروز: {formatSignedPercentFa(varianceDelta)}
              </span>
              <span>فعالیت دارای تاخیر: {formatNumberFa(kpis.delayedTaskCount)}</span>
            </div>
          </div>

          {/* KPI 3: Workload Balance & Work Packages Status */}
          <div
            className={`rounded-xl border p-5 transition-colors ${levelSurfaceClass(
              kpis.delayedTaskCount <= 3 ? 'good' : kpis.delayedTaskCount <= 8 ? 'warn' : 'critical'
            )}`}
          >
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">تراز اجرایی، حجم باقیمانده و بسته‌های کاری</span>
              <CalendarClock className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatNumberFa(kpis.completedTaskCount)}{' '}
                <span className="text-sm font-medium text-slate-500">
                  از {formatNumberFa(kpis.totalTaskCount)} بسته
                </span>
              </div>
              <div className="text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                باقیمانده: {formatNumberFa(kpis.remainingHours)} ساعت
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>نیاز روزانه تا پایان: {formatNumberFa(kpis.requiredDailyBurnHours)} نفر-ساعت</span>
              <span>مسیر بحرانی: {formatNumberFa(kpis.criticalTaskCount)} فعالیت</span>
            </div>
          </div>

          {/* KPI 4: Man-Hours (Actual vs Planned vs Remaining) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">نفر-ساعت تجمعی واقعی در برابر مبنا</span>
              <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                کل: {formatNumberFa(kpis.totalBaselineHours)} نفر-ساعت
              </span>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatNumberFa(kpis.totalActualHours)}
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                باقیمانده: <span className="font-bold text-blue-700 dark:text-blue-400">{formatNumberFa(kpis.remainingHours)}</span>
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>میانگین مصرف روزانه: {formatNumberFa(kpis.burnRateHoursPerDay)} نفر-ساعت</span>
              <span>
                ویرایش دستی: {formatNumberFa(kpis.manualOverrideCount)} ردیف
              </span>
            </div>
          </div>

          {/* KPI 5: Site Manpower Today vs Peak */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium">حاضرین سایت امروز و نسبت به اوج (Peak)</span>
              <Users className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {formatNumberFa(kpis.manpowerTodayTotal)} <span className="text-sm font-medium text-slate-500">نفر</span>
              </div>
              <div className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                {kpis.manpowerPeakTotal > 0 ? (
                  <>
                    نسبت به اوج ({formatNumberFa(kpis.manpowerPeakTotal)}):{' '}
                    <span className="font-bold text-slate-900 dark:text-white">{formatPercentFa(kpis.manpowerPeakRatioPct, 0)}</span>
                  </>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    در انتظار ثبت آمار {toPersianDigits(state.manpowerLogs[0]?.entries.length ?? 36)} گروه
                  </span>
                )}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              <span>
                پیمانکاری: <strong className="text-slate-900 dark:text-slate-200">{formatNumberFa(kpis.manpowerTodayContractor)}</strong> · سازمانی:{' '}
                <strong className="text-slate-900 dark:text-slate-200">{formatNumberFa(kpis.manpowerTodayInternal)}</strong>
              </span>
              {kpis.manpowerTodayTotal === 0 && kpis.manpowerYesterdayTotal === 0 ? (
                <span className="text-slate-500 dark:text-slate-400">آماده ثبت آمار روزانه</span>
              ) : (
                <span className={manpowerDelta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {manpowerDelta >= 0 ? '+' : '−'}
                  {formatNumberFa(Math.abs(manpowerDelta))} نسبت به دیروز
                </span>
              )}
            </div>
          </div>

          {/* KPI 6: Site Weather & Inter-Unit MC Handoff Readiness */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="font-medium truncate">شرایط جوی نی‌ریز و آمادگی تحویل</span>
              <div className="flex items-center gap-2 shrink-0">
                {onNavigateCoordination && (
                  <button
                    type="button"
                    onClick={onNavigateCoordination}
                    className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    تحویل و هواشناسی
                  </button>
                )}
                <CloudSun className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {toPersianDigits(kpis.tempMin)}° <span className="text-sm font-medium text-slate-500">تا</span>{' '}
                {toPersianDigits(kpis.tempMax)}°C
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                باد {formatNumberFa(kpis.windSpeedKmh)} km/h · {kpis.weatherCondition}
              </div>
            </div>
            <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
              گیت‌های تحویل MC:{' '}
              {formatNumberFa(
                state.coordinationStages.filter((s) => s.status === 'completed').length
              )}{' '}
              از {formatNumberFa(state.coordinationStages.length)} گیت تکمیل‌شده (متوسط پیشرفت{' '}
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
                <span className="truncate">پایش پیش‌بینی جوی تا پایان اورهال ({toPersianDigits(state.totalDurationDays)} روز)</span>
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {onRefreshWeather && (
                  <button
                    type="button"
                    disabled={weatherLoading}
                    onClick={onRefreshWeather}
                    title="به‌روزرسانی آنلاین آب‌وهوا و پیش‌بینی تا پایان پروژه"
                    className="inline-flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 text-[10.5px] font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3 h-3 ${weatherLoading ? 'animate-spin' : ''}`} />
                    به‌روزرسانی هوا
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Excel Data Sheet Visuals: 4 Discipline Radial Donuts + Discipline & Area Man-Hours Pie Charts */}
      <section aria-label="نمودارهای دونات و دایره‌ای شیت Data" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              نمای یکپارچه پیشرفت گرایش‌ها و سهم نفر-ساعت (همگام با شیت Data — روز {formatNumberFa(dsSnap.activeDay)})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {toPersianDigits(dsSnap.activeDateJalali)} · کل واقعی {formatNumberFa(dsSnap.overhaulActualHrs)} نفر-ساعت ({formatPercentFa(dsSnap.overhaulActualPct, 0)}) در برابر برنامه {formatNumberFa(dsSnap.overhaulPlanHrs)} ({formatPercentFa(dsSnap.overhaulPlanPct, 0)}) · برنامه {formatNumberFa(state.totalDurationDays)} روزه: {formatNumberFa(dsSnap.totalBaselinePlanHrs)} ساعت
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
                ثبت و ویرایش شیت Data
              </button>
            )}
            {onNavigateCoordination && (
              <button
                type="button"
                onClick={onNavigateCoordination}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <GitBranch className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                تحویل بین‌واحدی و آب‌وهوای سایت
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
                    گرایش {disc.label}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    واقعی: <strong className="text-slate-900 dark:text-white">{formatNumberFa(disc.actualHrs)}</strong>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    برنامه تا امروز: {formatNumberFa(disc.planHrs)} ساعت
                  </div>
                  <div
                    className={`mt-1 text-[11px] font-bold tabular-nums ${
                      disc.varianceHrs >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {formatSignedHours(disc.varianceHrs)} ساعت{' '}
                    <span className="font-medium text-slate-500 dark:text-slate-400">
                      (تحقق روز: {formatPercentFa(safeDivide(disc.actualHrs * 100, disc.planHrs, 100), 1)})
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
                      سهم نفر-ساعت {hasDiscActuals ? 'واقعی' : 'برنامه مبنا'} به تفکیک ۴ گرایش (Donut)
                    </h3>
                    {!hasDiscActuals && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        در انتظار ثبت کارکرد روز ۱ — نمایش سهم وزنی بر اساس برنامه مبنا
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    مجموع: {formatNumberFa(hasDiscActuals ? dsSnap.overhaulActualHrs : dsSnap.totalBaselinePlanHrs)} ساعت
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
                            direction: 'rtl',
                            textAlign: 'right',
                          }}
                          formatter={(v: unknown, name?: string | number) => [
                            `${formatNumberFa(Number(v))} نفر-ساعت ${hasDiscActuals ? 'واقعی' : 'مبنا'}`,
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
                          <span className="mr-1.5 text-[11px] font-normal text-slate-500">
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
                      توزیع نفر-ساعت {hasAreaActuals ? 'واقعی' : 'برنامه مبنا'} در ۳ ناحیه کارخانه (Pie)
                    </h3>
                    {!hasAreaActuals && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                        در انتظار ثبت کارکرد روز ۱ — نمایش توزیع بر اساس برنامه مبنا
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
                            direction: 'rtl',
                            textAlign: 'right',
                          }}
                          formatter={(v: unknown, name?: string | number) => [
                            `${formatNumberFa(Number(v))} نفر-ساعت ${hasAreaActuals ? 'واقعی' : 'مبنا'}`,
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
                          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums pr-4">
                            <span>
                              {formatNumberFa(hasAreaActuals ? area.actualHrs : area.baselineTotalHrs)}{' '}
                              {hasAreaActuals ? 'نفر-ساعت واقعی' : 'نفر-ساعت مبنا'}
                            </span>
                            <span>پیشرفت ناحیه: {formatPercentFa(area.actualPct, 0)}</span>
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
              منحنی پیشرفت تجمعی (S-Curve) و نرخ اجرای روزانه (Burn Rate)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              مقایسه برنامه مبنا، برنامه بازنگری‌شده، پیشرفت واقعی، خط پیش‌بینی اتمام و میله‌های سرعت اجرای روزانه
            </p>
          </div>
          <div
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start"
            role="group"
            aria-label="واحد نمایش نمودار منحنی S"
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
              درصد پیشرفت (٪)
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
              نفر-ساعت (Man-Hours)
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
                  direction: 'rtl',
                  textAlign: 'right',
                }}
                labelFormatter={(label) => {
                  const pt = sCurve.find((p) => p.day === Number(label));
                  return `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(label ?? ''))})`;
                }}
                formatter={(value: unknown, name?: string | number) => {
                  const labelName = String(name ?? '');
                  if (value === null || value === undefined) return ['—', labelName];
                  const num = Number(value);
                  const formatted =
                    chartUnit === 'pct' ? formatPercentFa(num, 1) : `${formatNumberFa(num)} نفر-ساعت`;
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
                      value: `تاریخ گزارش (${formatShortJalaliTick(cutoffDate, cutoffDay)})`,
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
                name={chartUnit === 'pct' ? 'پیشرفت روزانه واقعی (%)' : 'نفر-ساعت روزانه واقعی'}
                fill={isDark ? '#1D4ED8' : '#93C5FD'}
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
                isAnimationActive={chartAnimations}
              />
              <Line
                yAxisId="cum"
                type="monotone"
                dataKey={chartUnit === 'pct' ? 'baselinePct' : 'baselineHours'}
                name="برنامه مبنا (Baseline)"
                stroke="#475569"
                strokeWidth={2}
                dot={false}
                isAnimationActive={chartAnimations}
              />
              <Line
                yAxisId="cum"
                type="monotone"
                dataKey={chartUnit === 'pct' ? 'revisedPct' : 'revisedHours'}
                name="برنامه بازنگری‌شده (Revised)"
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
                name="پیشرفت واقعی (Actual)"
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
                name="پیش‌بینی اتمام (Forecast)"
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
                گلوگاه‌های بحرانی و فعالیت‌های دارای بیشترین انحراف
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                مرتب‌شده بر اساس بیشترین انحراف منفی نسبت به برنامه مبنا
              </p>
            </div>
            <button
              type="button"
              onClick={onNavigateCritical}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              مشاهده و ویرایش همه فعالیت‌ها
            </button>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-3 font-medium">فعالیت و کد WBS</th>
                  <th className="py-2.5 px-2 font-medium text-center">برنامه</th>
                  <th className="py-2.5 px-2 font-medium text-center">واقعی</th>
                  <th className="py-2.5 px-2 font-medium text-center">انحراف</th>
                  <th className="py-2.5 pr-2 font-medium text-center">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {topDelayedTasks.map(({ task: t, plannedAtDay, actualAtDay, variance }) => {
                  return (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 pl-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {t.taskName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {toPersianDigits(t.wbs)} · {DISCIPLINE_LABELS[t.discipline]} · {t.area}
                          {t.critical ? ' · مسیر بحرانی' : ''}
                          {t.isManualOverride ? ' · ویرایش دستی' : ''}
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
                      <td className="py-3 pr-2 text-center whitespace-nowrap">
                        <span
                          className={`text-xs font-medium ${
                            t.status === 'delayed' || t.status === 'halted'
                              ? 'text-rose-700 dark:text-rose-400'
                              : t.status === 'attention'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {STATUS_LABELS[t.status]}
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
                خلاصه مدیریتی روز گزارش
              </h3>
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </div>
            <p className="text-sm leading-7 text-slate-700 dark:text-slate-300">
              {state.executiveSummaryNote}
            </p>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-3">
              دستاوردهای فنی اخیر ثبت‌شده (آیتم‌های مهم)
            </h4>
            <ul className="space-y-2.5">
              {state.achievements.slice(0, 3).map((ach) => (
                <li key={ach.id} className="flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{ach.title}</div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      روز {toPersianDigits(ach.day)} · {ach.area} / {DISCIPLINE_LABELS[ach.discipline]} — {ach.impactNote}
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
