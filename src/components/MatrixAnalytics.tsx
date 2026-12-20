import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  DailyDataSheetRow,
  Discipline,
  GlobalFilters,
  PlantArea,
} from '../types/overhaul';
import {
  computeDataSheetSnapshot,
  type DimensionMetric,
  type HeatmapCell,
} from '../utils/analytics';
import {
  AREA_LIST,
  DISCIPLINE_LIST,
  formatNumberFa,
  formatPercentFa,
  formatSignedHours,
  formatSignedPercentFa,
  getSpiThreshold,
  toPersianDigits,
} from '../utils/format';
import { getAreaLabel, getDisciplineLabel, useI18n } from '../utils/i18n';

interface MatrixAnalyticsProps {
  disciplines: DimensionMetric[];
  areas: DimensionMetric[];
  heatmap: HeatmapCell[];
  dataSheetRows: DailyDataSheetRow[];
  filters: GlobalFilters;
  isDark: boolean;
  chartAnimations?: boolean;
  onSelectCellFilter: (discipline: Discipline | 'ALL', area: PlantArea | 'ALL') => void;
}

export const MatrixAnalytics: React.FC<MatrixAnalyticsProps> = ({
  disciplines,
  areas,
  heatmap,
  dataSheetRows,
  filters,
  isDark,
  chartAnimations = false,
  onSelectCellFilter,
}) => {
  const { lang, isEn, dir, tr } = useI18n();
  const dsSnap = useMemo(
    () => computeDataSheetSnapshot(dataSheetRows, filters.reportDay, lang),
    [dataSheetRows, filters.reportDay, lang]
  );
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipBg = isDark ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = isDark ? '#334155' : '#CBD5E1';

  const discChartData = disciplines.map((d) => ({
    name: getDisciplineLabel(d.key as Discipline, lang),
    plan: d.plannedPct,
    actual: d.actualPct,
    variance: d.variancePct,
  }));

  const areaChartData = areas.map((a) => ({
    name: a.key,
    plan: a.plannedPct,
    actual: a.actualPct,
    variance: a.variancePct,
  }));

  const liveRadarSeries = useMemo(
    () => [
      ...disciplines.map((d) => ({
        subject: getDisciplineLabel(d.key as Discipline, lang),
        group: 'discipline' as const,
        actualPct: d.actualPct,
        planPct: d.plannedPct,
        variancePct: d.variancePct,
      })),
      ...areas.map((a) => ({
        subject: isEn ? `Area: ${a.key}` : `ناحیه ${a.key}`,
        group: 'area' as const,
        actualPct: a.actualPct,
        planPct: a.plannedPct,
        variancePct: a.variancePct,
      })),
    ],
    [disciplines, areas, lang, isEn]
  );

  const radarMaxVal = useMemo(() => {
    const peak = Math.max(
      20,
      ...liveRadarSeries.flatMap((p) => [p.planPct, p.actualPct])
    );
    return Math.min(100, Math.ceil((peak + 10) / 10) * 10);
  }, [liveRadarSeries]);

  const getHeatCellClasses = (variance: number) => {
    if (variance >= 0) {
      return 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-900 dark:text-emerald-200';
    }
    if (variance >= -3) {
      return 'bg-sky-50 dark:bg-sky-950/35 border-sky-200 dark:border-sky-800/80 text-sky-900 dark:text-sky-200';
    }
    if (variance >= -6) {
      return 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/80 text-amber-900 dark:text-amber-200';
    }
    return 'bg-rose-50 dark:bg-rose-950/45 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200';
  };

  const getHeatStatusText = (variance: number) => {
    if (variance >= 0) return tr('جلوتر / مطابق برنامه', 'On / Ahead of Plan');
    if (variance >= -3) return tr('انحراف جزئی', 'Minor Slip');
    if (variance >= -6) return tr('نیازمند توجه', 'Needs Attention');
    return tr('گلوگاه بحرانی', 'Critical Bottleneck');
  };

  return (
    <div className="space-y-6">
      {/* Advanced Comparative Analytics: 7-Axis Radar & Horizontal Diverging Man-Hours Variance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="mb-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {tr('نمودار رادار ۷ محوره — توازن پیشرفت واقعی در برابر برنامه', '7-Axis Radar — Actual vs Planned Progress Balance')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {tr(
                `مقایسه هم‌زمان درصد برنامه اختصاصی و واقعی ۴ گرایش تخصصی و ۳ ناحیه بر اساس WBS زنده (روز ${formatNumberFa(filters.reportDay)})`,
                `Distinct per-discipline & per-area planned vs actual progress from live WBS (Day ${formatNumberFa(filters.reportDay)})`
              )}
            </p>
          </div>
          <div className="h-[290px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
              <RadarChart cx="50%" cy="50%" outerRadius="72%" data={liveRadarSeries}>
                <PolarGrid stroke={gridColor} />
                <PolarAngleAxis dataKey="subject" tick={{ fill: axisColor, fontSize: 11 }} />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, radarMaxVal]}
                  tick={{ fill: axisColor, fontSize: 10 }}
                  tickFormatter={(v) => `${toPersianDigits(v)}%`}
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
                  formatter={(v: unknown, name?: string | number) => [
                    formatPercentFa(Number(v), 1),
                    String(name ?? ''),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Radar
                  name={tr('برنامه اختصاصی (%)', 'Plan (%)')}
                  dataKey="planPct"
                  stroke="#64748B"
                  fill="#94A3B8"
                  fillOpacity={0.18}
                  strokeWidth={2}
                  isAnimationActive={chartAnimations}
                />
                <Radar
                  name={tr('واقعی (%)', 'Actual (%)')}
                  dataKey="actualPct"
                  stroke="#2563EB"
                  fill="#2563EB"
                  fillOpacity={0.32}
                  strokeWidth={2.5}
                  isAnimationActive={chartAnimations}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="mb-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {tr('نمودار واگرای انحراف نفر-ساعت (واقعی منهای برنامه)', 'Diverging Man-Hours Variance (Actual minus Plan)')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {tr(
                `مقادیر مثبت (سبز): مازاد عملکرد · مقادیر منفی (قرمز): کسری نفر-ساعت تا روز ${formatNumberFa(dsSnap.activeDay)}`,
                `Positive (Green): Surplus hours · Negative (Red): Man-hour deficit through Day ${formatNumberFa(dsSnap.activeDay)}`
              )}
            </p>
          </div>
          <div className="h-[290px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
              <BarChart
                data={dsSnap.divergingVariance}
                layout="vertical"
                margin={{ top: 8, right: 24, left: 20, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  tickFormatter={(v) => formatNumberFa(Number(v))}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={98}
                  tick={{ fill: axisColor, fontSize: 11 }}
                />
                <ReferenceLine x={0} stroke={isDark ? '#CBD5E1' : '#334155'} strokeWidth={1.5} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: '10px',
                    fontSize: '12px',
                    direction: dir,
                    textAlign: isEn ? 'left' : 'right',
                  }}
                  formatter={(v: unknown) => {
                    const num = Number(v);
                    return [
                      `${formatSignedHours(num)} ${tr('نفر-ساعت', 'M-hrs')}`,
                      tr('انحراف نفر-ساعت', 'Man-Hour Variance'),
                    ];
                  }}
                />
                <Bar dataKey="varianceHrs" radius={[4, 4, 4, 4]} maxBarSize={20} isAnimationActive={chartAnimations}>
                  {dsSnap.divergingVariance.map((entry) => (
                    <Cell
                      key={entry.key}
                      fill={entry.varianceHrs >= 0 ? '#059669' : '#E11D48'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Cross-Sectional Deviation Heatmap (4 Disciplines x 3 Plant Areas) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {tr('ماتریس حرارتی انحراف تقاطعی گرایش‌ها و نواحی کارخانه (Deviation Heatmap)', 'Cross-Sectional Deviation Heatmap (4 Disciplines × 3 Plant Areas)')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {tr(
                'برای فیلتر کردن کل داشبورد روی هر تقاطع (مثلاً نسوز در ناحیه Core)، روی سلول مربوطه کلیک کنید',
                'Click any matrix cell (e.g., Refractory in Core) to filter the entire dashboard to that intersection'
              )}
            </p>
          </div>
          {(filters.discipline !== 'ALL' || filters.area !== 'ALL') && (
            <button
              type="button"
              onClick={() => onSelectCellFilter('ALL', 'ALL')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {tr('پاک‌سازی فیلتر تقاطعی', 'Clear Matrix Filter')}
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-separate border-spacing-2">
            <thead>
              <tr>
                <th className={`p-2 ${isEn ? 'text-left' : 'text-right'} font-semibold text-slate-600 dark:text-slate-400 w-36`}>
                  {tr('گرایش \\ ناحیه', 'Discipline \\ Area')}
                </th>
                {AREA_LIST.map((area) => (
                  <th
                    key={area}
                    className="p-2 text-center font-bold text-slate-800 dark:text-slate-200"
                  >
                    {getAreaLabel(area, lang)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DISCIPLINE_LIST.map((disc) => (
                <tr key={disc}>
                  <td className="p-3 font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/60 rounded-lg">
                    {getDisciplineLabel(disc, lang)}
                  </td>
                  {AREA_LIST.map((area) => {
                    const cell = heatmap.find((c) => c.discipline === disc && c.area === area);
                    if (!cell) return <td key={area} />;
                    const isSelected = filters.discipline === disc && filters.area === area;
                    return (
                      <td key={area} className="p-0">
                        <button
                          type="button"
                          onClick={() =>
                            isSelected
                              ? onSelectCellFilter('ALL', 'ALL')
                              : onSelectCellFilter(disc, area)
                          }
                          aria-label={tr(
                            `فیلتر ${getDisciplineLabel(disc, lang)} در ناحیه ${area} با انحراف ${cell.variancePct} درصد`,
                            `Filter ${getDisciplineLabel(disc, lang)} in ${area} (${cell.variancePct}% variance)`
                          )}
                          className={`w-full ${isEn ? 'text-left' : 'text-right'} p-3.5 rounded-lg border transition-all cursor-pointer ${getHeatCellClasses(
                            cell.variancePct
                          )} ${
                            isSelected
                              ? 'ring-2 ring-blue-600 dark:ring-blue-400 ring-offset-1 dark:ring-offset-slate-900'
                              : 'hover:opacity-90'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-lg font-extrabold tabular-nums">
                              {formatSignedPercentFa(cell.variancePct, 1)}
                            </span>
                            <span className="text-[11px] font-semibold opacity-90">
                              {getHeatStatusText(cell.variancePct)}
                            </span>
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] opacity-85 tabular-nums">
                            <span>
                              {tr('واقعی', 'Actual')} {formatPercentFa(cell.actualPct, 1)} / {tr('برنامه', 'Plan')} {formatPercentFa(cell.plannedPct, 1)}
                            </span>
                            <span>SPI: {formatNumberFa(cell.spi, 2)}</span>
                          </div>
                          <div className="mt-1 text-[11px] opacity-75 tabular-nums">
                            {tr('حجم کار:', 'Scope:')} {formatNumberFa(cell.baselineHours)} {tr('نفر-ساعت', 'M-hrs')} ({toPersianDigits(cell.taskCount)} {tr('بسته کاری', 'tasks')})
                          </div>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Side-by-Side Comparison Charts: 4 Disciplines vs 3 Plant Areas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Disciplines Bar Chart & Table */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {tr('عملکرد گرایش‌های تخصصی (۴ گرایش)', 'Discipline Performance (4 Trades)')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr('مقایسه پیشرفت برنامه‌ای در برابر واقعی و شاخص SPI', 'Planned vs Actual progress comparison and SPI')}
            </p>
          </div>
          <div className="h-60 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
              <BarChart data={discChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 12 }} />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  tickFormatter={(v) => `${toPersianDigits(v)}%`}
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
                  formatter={(v: unknown, name?: string | number) => [
                    formatPercentFa(Number(v)),
                    String(name ?? ''),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="plan" name={tr('برنامه', 'Plan')} fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={chartAnimations} />
                <Bar dataKey="actual" name={tr('واقعی', 'Actual')} fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={chartAnimations} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className={`w-full text-xs ${isEn ? 'text-left' : 'text-right'} border-collapse`}>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 font-medium">{tr('گرایش', 'Discipline')}</th>
                  <th className="py-2 text-center font-medium">{tr('نفر-ساعت (وزن)', 'Man-Hours (Wt)')}</th>
                  <th className="py-2 text-center font-medium">{tr('برنامه', 'Plan')}</th>
                  <th className="py-2 text-center font-medium">{tr('واقعی', 'Actual')}</th>
                  <th className="py-2 text-center font-medium">{tr('انحراف', 'Var')}</th>
                  <th className="py-2 text-center font-medium">SPI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 tabular-nums">
                {disciplines.map((d) => {
                  const st = getSpiThreshold(d.spi, lang);
                  return (
                    <tr key={d.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                        {getDisciplineLabel(d.key as Discipline, lang)}
                      </td>
                      <td className="py-2.5 text-center text-slate-600 dark:text-slate-300">
                        {formatNumberFa(d.baselineHours)} ({formatPercentFa(d.weightPct, 1)})
                      </td>
                      <td className="py-2.5 text-center">{formatPercentFa(d.plannedPct)}</td>
                      <td className="py-2.5 text-center font-bold text-slate-900 dark:text-white">
                        {formatPercentFa(d.actualPct)}
                      </td>
                      <td
                        className={`py-2.5 text-center font-bold ${
                          d.variancePct < -5
                            ? 'text-rose-600 dark:text-rose-400'
                            : d.variancePct < -2
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatSignedPercentFa(d.variancePct)}
                      </td>
                      <td className="py-2.5 text-center font-semibold">
                        <span
                          className={
                            st.level === 'good'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : st.level === 'warn'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }
                        >
                          {formatNumberFa(d.spi, 2)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Plant Areas Bar Chart & Table */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {tr('عملکرد نواحی کارخانه (Core، MHU و Utility)', 'Plant Areas Performance (Core, MHU & Utility)')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr('پایش تمرکز حجم کار و وضعیت انحراف در سه ناحیه اصلی واحد PERED', 'Workload concentration and variance across the 3 main PERED plant zones')}
            </p>
          </div>
          <div className="h-60 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
              <BarChart data={areaChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 12 }} />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  tickFormatter={(v) => `${toPersianDigits(v)}%`}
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
                  formatter={(v: unknown, name?: string | number) => [
                    formatPercentFa(Number(v)),
                    String(name ?? ''),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="plan" name={tr('برنامه', 'Plan')} fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={chartAnimations} />
                <Bar dataKey="actual" name={tr('واقعی', 'Actual')} fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={chartAnimations} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className={`w-full text-xs ${isEn ? 'text-left' : 'text-right'} border-collapse`}>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 font-medium">{tr('ناحیه کارخانه', 'Plant Area')}</th>
                  <th className="py-2 text-center font-medium">{tr('نفر-ساعت (وزن)', 'Man-Hours (Wt)')}</th>
                  <th className="py-2 text-center font-medium">{tr('برنامه', 'Plan')}</th>
                  <th className="py-2 text-center font-medium">{tr('واقعی', 'Actual')}</th>
                  <th className="py-2 text-center font-medium">{tr('انحراف', 'Var')}</th>
                  <th className="py-2 text-center font-medium">SPI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 tabular-nums">
                {areas.map((a) => {
                  const st = getSpiThreshold(a.spi, lang);
                  return (
                    <tr key={a.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                        {getAreaLabel(a.key as PlantArea, lang)}
                      </td>
                      <td className="py-2.5 text-center text-slate-600 dark:text-slate-300">
                        {formatNumberFa(a.baselineHours)} ({formatPercentFa(a.weightPct, 1)})
                      </td>
                      <td className="py-2.5 text-center">{formatPercentFa(a.plannedPct)}</td>
                      <td className="py-2.5 text-center font-bold text-slate-900 dark:text-white">
                        {formatPercentFa(a.actualPct)}
                      </td>
                      <td
                        className={`py-2.5 text-center font-bold ${
                          a.variancePct < -5
                            ? 'text-rose-600 dark:text-rose-400'
                            : a.variancePct < -2
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatSignedPercentFa(a.variancePct)}
                      </td>
                      <td className="py-2.5 text-center font-semibold">
                        <span
                          className={
                            st.level === 'good'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : st.level === 'warn'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }
                        >
                          {formatNumberFa(a.spi, 2)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
};
