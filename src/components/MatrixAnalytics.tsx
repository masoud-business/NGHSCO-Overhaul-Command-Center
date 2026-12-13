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
  AREA_LABELS,
  AREA_LIST,
  DISCIPLINE_LABELS,
  DISCIPLINE_LIST,
  formatNumberFa,
  formatPercentFa,
  formatSignedHours,
  formatSignedPercentFa,
  getSpiThreshold,
  toPersianDigits,
} from '../utils/format';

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
  const dsSnap = useMemo(
    () => computeDataSheetSnapshot(dataSheetRows, filters.reportDay),
    [dataSheetRows, filters.reportDay]
  );
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipBg = isDark ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = isDark ? '#334155' : '#CBD5E1';

  const discChartData = disciplines.map((d) => ({
    name: DISCIPLINE_LABELS[d.key as Discipline] ?? d.key,
    برنامه: d.plannedPct,
    واقعی: d.actualPct,
    انحراف: d.variancePct,
  }));

  const areaChartData = areas.map((a) => ({
    name: a.key,
    برنامه: a.plannedPct,
    واقعی: a.actualPct,
    انحراف: a.variancePct,
  }));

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
    if (variance >= 0) return 'جلوتر / مطابق برنامه';
    if (variance >= -3) return 'انحراف جزئی';
    if (variance >= -6) return 'نیازمند توجه';
    return 'گلوگاه بحرانی';
  };

  return (
    <div className="space-y-6">
      {/* Advanced Comparative Analytics: 7-Axis Radar & Horizontal Diverging Man-Hours Variance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="mb-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              نمودار رادار ۷ محوره — توازن پیشرفت واقعی در برابر برنامه
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              مقایسه هم‌زمان ۴ گرایش تخصصی و ۳ ناحیه کارخانه بر اساس شیت Data (روز {formatNumberFa(dsSnap.activeDay)})
            </p>
          </div>
          <div className="h-[290px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={180}>
              <RadarChart cx="50%" cy="50%" outerRadius="72%" data={dsSnap.radarSeries}>
                <PolarGrid stroke={gridColor} />
                <PolarAngleAxis dataKey="subject" tick={{ fill: axisColor, fontSize: 11 }} />
                <PolarRadiusAxis
                  angle={30}
                  domain={[0, 100]}
                  tick={{ fill: axisColor, fontSize: 10 }}
                  tickFormatter={(v) => `${toPersianDigits(v)}%`}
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
                  formatter={(v: unknown, name?: string | number) => [
                    formatPercentFa(Number(v), 1),
                    String(name ?? ''),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Radar
                  name="برنامه (%)"
                  dataKey="planPct"
                  stroke="#64748B"
                  fill="#94A3B8"
                  fillOpacity={0.18}
                  strokeWidth={2}
                  isAnimationActive={chartAnimations}
                />
                <Radar
                  name="واقعی (%)"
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
              نمودار واگرای انحراف نفر-ساعت (واقعی منهای برنامه)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              مقادیر مثبت (سبز): مازاد عملکرد · مقادیر منفی (قرمز): کسری نفر-ساعت تا روز {formatNumberFa(dsSnap.activeDay)}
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
                    direction: 'rtl',
                    textAlign: 'right',
                  }}
                  formatter={(v: unknown) => {
                    const num = Number(v);
                    return [
                      `${formatSignedHours(num)} نفر-ساعت`,
                      'انحراف نفر-ساعت',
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
              ماتریس حرارتی انحراف تقاطعی گرایش‌ها و نواحی کارخانه (Deviation Heatmap)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              برای فیلتر کردن کل داشبورد روی هر تقاطع (مثلاً نسوز در ناحیه Core)، روی سلول مربوطه کلیک کنید
            </p>
          </div>
          {(filters.discipline !== 'ALL' || filters.area !== 'ALL') && (
            <button
              type="button"
              onClick={() => onSelectCellFilter('ALL', 'ALL')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              پاک‌سازی فیلتر تقاطعی
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-separate border-spacing-2">
            <thead>
              <tr>
                <th className="p-2 text-right font-semibold text-slate-600 dark:text-slate-400 w-36">
                  گرایش \ ناحیه
                </th>
                {AREA_LIST.map((area) => (
                  <th
                    key={area}
                    className="p-2 text-center font-bold text-slate-800 dark:text-slate-200"
                  >
                    {AREA_LABELS[area]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DISCIPLINE_LIST.map((disc) => (
                <tr key={disc}>
                  <td className="p-3 font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/60 rounded-lg">
                    {DISCIPLINE_LABELS[disc]}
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
                          aria-label={`فیلتر ${DISCIPLINE_LABELS[disc]} در ناحیه ${area} با انحراف ${cell.variancePct} درصد`}
                          className={`w-full text-right p-3.5 rounded-lg border transition-all cursor-pointer ${getHeatCellClasses(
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
                              واقعی {formatPercentFa(cell.actualPct, 1)} / برنامه {formatPercentFa(cell.plannedPct, 1)}
                            </span>
                            <span>SPI: {formatNumberFa(cell.spi, 2)}</span>
                          </div>
                          <div className="mt-1 text-[11px] opacity-75 tabular-nums">
                            حجم کار: {formatNumberFa(cell.baselineHours)} نفر-ساعت ({toPersianDigits(cell.taskCount)} بسته کاری)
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
              عملکرد گرایش‌های تخصصی (۴ گرایش)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              مقایسه پیشرفت برنامه‌ای در برابر واقعی و شاخص SPI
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
                    direction: 'rtl',
                  }}
                  formatter={(v: unknown, name?: string | number) => [
                    formatPercentFa(Number(v)),
                    String(name ?? ''),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="برنامه" fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={chartAnimations} />
                <Bar dataKey="واقعی" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={32} isAnimationActive={chartAnimations} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 font-medium">گرایش</th>
                  <th className="py-2 text-center font-medium">نفر-ساعت (وزن)</th>
                  <th className="py-2 text-center font-medium">برنامه</th>
                  <th className="py-2 text-center font-medium">واقعی</th>
                  <th className="py-2 text-center font-medium">انحراف</th>
                  <th className="py-2 text-center font-medium">SPI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 tabular-nums">
                {disciplines.map((d) => {
                  const st = getSpiThreshold(d.spi);
                  return (
                    <tr key={d.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                        {DISCIPLINE_LABELS[d.key as Discipline]}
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
              عملکرد نواحی کارخانه (Core، MHU و Utility)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              پایش تمرکز حجم کار و وضعیت انحراف در سه ناحیه اصلی واحد PERED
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
                    direction: 'rtl',
                  }}
                  formatter={(v: unknown, name?: string | number) => [
                    formatPercentFa(Number(v)),
                    String(name ?? ''),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="برنامه" fill="#64748B" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={chartAnimations} />
                <Bar dataKey="واقعی" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={chartAnimations} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 font-medium">ناحیه کارخانه</th>
                  <th className="py-2 text-center font-medium">نفر-ساعت (وزن)</th>
                  <th className="py-2 text-center font-medium">برنامه</th>
                  <th className="py-2 text-center font-medium">واقعی</th>
                  <th className="py-2 text-center font-medium">انحراف</th>
                  <th className="py-2 text-center font-medium">SPI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 tabular-nums">
                {areas.map((a) => {
                  const st = getSpiThreshold(a.spi);
                  return (
                    <tr key={a.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 font-semibold text-slate-900 dark:text-slate-100">
                        {AREA_LABELS[a.key as PlantArea]}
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
