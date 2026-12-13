import React, { useMemo, useRef, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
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
import { FileDown, Loader2, PieChart as PieChartIcon } from 'lucide-react';
import type { GlobalFilters, OverhaulProjectState } from '../types/overhaul';
import {
  computeDataSheetSnapshot,
  type DimensionMetric,
  type ParetoItem,
  type ProductivityPoint,
  type SCurvePoint,
} from '../utils/analytics';
import {
  DISCIPLINE_LABELS,
  formatNumberFa,
  formatPercentFa,
  formatShortJalaliTick,
  toPersianDigits,
} from '../utils/format';
import { exportElementToA4Pdf } from '../utils/pdfExport';

interface AnalyticsChartsGalleryProps {
  state: OverhaulProjectState;
  filters: GlobalFilters;
  sCurve: SCurvePoint[];
  disciplines: DimensionMetric[];
  areas: DimensionMetric[];
  pareto: ParetoItem[];
  productivity: ProductivityPoint[];
  isDark: boolean;
  chartAnimations: boolean;
  onNotify: (msg: string) => void;
}

type GalleryCategory = 'all' | 'progress' | 'share' | 'variance';

export const AnalyticsChartsGallery: React.FC<AnalyticsChartsGalleryProps> = ({
  state,
  filters,
  sCurve,
  disciplines,
  areas,
  pareto,
  productivity,
  isDark,
  chartAnimations,
  onNotify,
}) => {
  const [category, setCategory] = useState<GalleryCategory>('all');
  const [pdfExporting, setPdfExporting] = useState(false);
  const galleryRef = useRef<HTMLDivElement>(null);

  const dsSnap = useMemo(
    () => computeDataSheetSnapshot(state.dataSheetRows, filters.reportDay),
    [state.dataSheetRows, filters.reportDay]
  );

  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#CBD5E1',
    borderRadius: '8px',
    fontSize: '11px',
    direction: 'rtl' as const,
  };

  // Chart Data: cumulative hours Area/Line from Data Sheet
  const dsTrendData = useMemo(
    () =>
      state.dataSheetRows.map((r) => ({
        dayLabel: formatShortJalaliTick(r.dateJalali, r.day),
        fullDate: r.dateJalali,
        planHrs: r.overhaulPlanHrs,
        actualHrs: r.overhaulActualHrs,
        planPct: r.overhaulPlanPct,
        actualPct: r.overhaulActualPct,
      })),
    [state.dataSheetRows]
  );

  // Chart Data: 7-Axis Radar (4 Disciplines + 3 Plant Areas)
  const radarData = useMemo(() => {
    const discRows = disciplines.map((d) => ({
      axis: DISCIPLINE_LABELS[d.key as keyof typeof DISCIPLINE_LABELS] ?? d.key,
      planned: d.plannedPct,
      actual: d.actualPct,
    }));
    const areaRows = areas.map((a) => ({
      axis: a.key,
      planned: a.plannedPct,
      actual: a.actualPct,
    }));
    return [...discRows, ...areaRows];
  }, [disciplines, areas]);

  // Chart Data: Diverging Man-Hours Variance (Actual - Plan) per Discipline & Area
  const divergingVarianceData = useMemo(() => {
    const discItems = dsSnap.disciplineDonuts.map((d) => ({
      name: d.label,
      varianceHrs: Math.round(d.varianceHrs),
    }));
    const areaItems = dsSnap.areaDonuts.map((a) => ({
      name: a.key,
      varianceHrs: Math.round(a.varianceHrs),
    }));
    return [...discItems, ...areaItems];
  }, [dsSnap]);

  // Chart Data: Daily Burn Rate (Actual vs Plan Hours)
  const burnRateData = useMemo(
    () =>
      state.dailyProgress.map((d) => ({
        dayLabel: formatShortJalaliTick(d.dateJalali, d.day),
        fullDate: d.dateJalali,
        plannedHrs: d.dailyPlannedHours,
        actualHrs: d.dailyActualHours,
      })),
    [state.dailyProgress]
  );

  const handleDownloadGalleryPdf = async () => {
    const el = galleryRef.current;
    if (!el) return;
    setPdfExporting(true);
    try {
      const fn = await exportElementToA4Pdf(el, {
        fileName: `NGHSCO_Analytics_Charts_Gallery_Day${filters.reportDay}.pdf`,
        orientation: 'portrait',
        fitSinglePage: false,
      });
      onNotify(`فایل PDF گالری چارت‌های تحلیلی (${fn}) ساخته و دانلود شد.`);
    } catch {
      onNotify('خطا در تولید خروجی PDF گالری چارت‌ها.');
    } finally {
      setPdfExporting(false);
    }
  };

  const showProgress = category === 'all' || category === 'progress';
  const showShare = category === 'all' || category === 'share';
  const showVariance = category === 'all' || category === 'variance';

  return (
    <div className="space-y-6">
      {/* Header & Category Filter Strip */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <PieChartIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              گالری جامع چارت‌ها و نمودارهای تحلیلی-مدیریتی (Executive BI Gallery)
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ۸ نمودار تخصصی زنده (S-Curve، دونات‌های پیشرفت، پای‌چارت سهم، رادار ۷ محوره، انحراف واگرا، نرخ مصرف روزانه، پارتو و بهره‌وری نفرات) متصل به داده‌های لحظه‌ای پروژه
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: 'همه نمودارها (۸)' },
              { id: 'progress', label: 'پیشرفت و S-Curve' },
              { id: 'share', label: 'دونات، Pie و رادار' },
              { id: 'variance', label: 'انحراف، پارتو و منابع' },
            ] as Array<{ id: GalleryCategory; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                category === tab.id
                  ? 'nav-accent-active border-transparent'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}

          <button
            type="button"
            disabled={pdfExporting}
            onClick={handleDownloadGalleryPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white transition-colors cursor-pointer"
          >
            {pdfExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            {pdfExporting ? 'در حال تولید PDF...' : 'دانلود PDF گالری چارت‌ها'}
          </button>
        </div>
      </section>

      {/* Exportable Visual BI Canvas */}
      <div ref={galleryRef} className="space-y-6">
        {/* SECTION A: Progress & S-Curve Charts */}
        {showProgress && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Executive S-Curve */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  ۱. منحنی S پیشرفت تجمعی (برنامه مبنا، واقعی و مسیر تکمیل)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  مقایسه روند تجمعی کل اورهال همراه با میله‌های پیشرفت روزانه
                </p>
              </div>
              <div className="h-[270px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={110}>
                  <ComposedChart data={sCurve} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 10.5, fill: axisColor }}
                      tickFormatter={(d) =>
                        formatShortJalaliTick(
                          sCurve.find((p) => p.day === Number(d))?.dateJalali,
                          Number(d)
                        )
                      }
                    />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: axisColor }} tickFormatter={(v) => `${v}%`} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelFormatter={(label) => {
                        const pt = sCurve.find((p) => p.day === Number(label));
                        return `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(label ?? ''))})`;
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="dailyActualPct"
                      name="عملکرد روزانه (٪)"
                      fill="#93C5FD"
                      radius={[3, 3, 0, 0]}
                      barSize={12}
                      isAnimationActive={chartAnimations}
                    />
                    <Line
                      type="monotone"
                      dataKey="baselinePct"
                      name="برنامه مبنا (٪)"
                      stroke="#475569"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={chartAnimations}
                    />
                    <Line
                      type="monotone"
                      dataKey="actualPct"
                      name="پیشرفت واقعی (٪)"
                      stroke="#059669"
                      strokeWidth={3}
                      dot={{ r: 3 }}
                      isAnimationActive={chartAnimations}
                    />
                    <Line
                      type="monotone"
                      dataKey="forecastPct"
                      name="مسیر تکمیل (Forecast)"
                      stroke="#DC2626"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      dot={false}
                      isAnimationActive={chartAnimations}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Chart 2: Cumulative Man-Hours Area Trend from Data Sheet */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  ۲. روند تجمعی نفر-ساعت شیت Data (واقعی در برابر برنامه کل)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  پوشش کامل {toPersianDigits(state.totalDurationDays)} روزه حجم کار بر مبنای داده‌های ثبت‌شده شیت Data
                </p>
              </div>
              <div className="h-[270px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={110}>
                  <ComposedChart data={dsTrendData} margin={{ top: 10, right: 12, left: 4, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis dataKey="dayLabel" tick={{ fontSize: 10, fill: axisColor }} />
                    <YAxis tick={{ fontSize: 10, fill: axisColor }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Area
                      type="monotone"
                      dataKey="planHrs"
                      name="نفر-ساعت برنامه‌ای تجمعی"
                      fill="#DBEAFE"
                      stroke="#2563EB"
                      strokeWidth={2}
                      isAnimationActive={chartAnimations}
                    />
                    <Line
                      type="monotone"
                      dataKey="actualHrs"
                      name="نفر-ساعت واقعی تجمعی"
                      stroke="#059669"
                      strokeWidth={3}
                      dot={{ r: 3 }}
                      isAnimationActive={chartAnimations}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        )}

        {/* SECTION B: Donut, Pie & 7-Axis Radar Charts */}
        {showShare && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Chart 3: 4 Discipline Progress Donuts */}
            <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ۳. نمودارهای دونات پیشرفت ۴ گرایش تخصصی
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-4">
                درصد تحقق فیزیکی و نفر-ساعت واقعی هر گرایش تا روز {toPersianDigits(dsSnap.activeDay)}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {dsSnap.disciplineDonuts.map((d) => {
                  const donutSeries = [
                    { name: 'تحقق‌یافته', value: Math.max(0, Math.min(100, d.actualPct)) },
                    { name: 'باقیمانده', value: Math.max(0, 100 - Math.min(100, d.actualPct)) },
                  ];
                  return (
                    <div
                      key={d.key}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 flex flex-col items-center bg-slate-50/50 dark:bg-slate-950/30"
                    >
                      <div className="relative w-24 h-24">
                        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={88}>
                          <PieChart>
                            <Pie
                              data={donutSeries}
                              dataKey="value"
                              innerRadius={30}
                              outerRadius={42}
                              startAngle={90}
                              endAngle={-270}
                              stroke="none"
                              isAnimationActive={chartAnimations}
                            >
                              <Cell fill={d.color} />
                              <Cell fill={isDark ? '#1E293B' : '#E2E8F0'} />
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none tabular-nums">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {formatPercentFa(d.actualPct, 0)}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white mt-1">
                        {d.label}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatNumberFa(d.actualHrs)} از {formatNumberFa(d.planHrs)} ساعت
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Chart 4: Dual Pie Distribution (Plant Area & Discipline Share) */}
            {(() => {
              const hasAreaActuals = dsSnap.areaPie.some((s) => s.actualHrs > 0);
              return (
                <section className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      ۴. سهم وزنی نواحی کارخانه (Pie Chart)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {hasAreaActuals
                        ? 'سهم حجم کار واقعی Core، MHU و Utility از کل نفر-ساعت اورهال'
                        : 'نمایش سهم بر اساس وزن برنامه مبنا (تا ثبت کارکرد واقعی روز ۱)'}
                    </p>
                  </div>
                  <div className="h-[220px] w-full" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={110}>
                      <PieChart>
                        <Pie
                          data={dsSnap.areaPie}
                          dataKey={hasAreaActuals ? 'actualHrs' : 'baselineTotalHrs'}
                          nameKey="label"
                          cx="50%"
                          cy="50%"
                          innerRadius={45}
                          outerRadius={82}
                          paddingAngle={2}
                          isAnimationActive={chartAnimations}
                        >
                          {dsSnap.areaPie.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-slate-200 dark:border-slate-800 tabular-nums">
                    {dsSnap.areaPie.map((s) => (
                      <div key={s.key}>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {formatPercentFa(hasAreaActuals ? s.sharePct : s.baselineSharePct, 0)}
                        </div>
                        <div className="text-[10px] text-slate-500">{s.key}</div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}

            {/* Chart 5: 7-Axis Radar Performance Comparison */}
            <section className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  ۵. رادار ۷ محوره توازن پیشرفت
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  مقایسه هم‌زمان واقعی و برنامه در ۴ گرایش و ۳ ناحیه
                </p>
              </div>
              <div className="h-[245px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={110}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke={gridColor} />
                    <PolarAngleAxis dataKey="axis" tick={{ fontSize: 10, fill: axisColor }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: axisColor }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Radar
                      name="برنامه (٪)"
                      dataKey="planned"
                      stroke="#64748B"
                      fill="#94A3B8"
                      fillOpacity={0.22}
                      isAnimationActive={chartAnimations}
                    />
                    <Radar
                      name="واقعی (٪)"
                      dataKey="actual"
                      stroke="#2563EB"
                      fill="#2563EB"
                      fillOpacity={0.35}
                      isAnimationActive={chartAnimations}
                    />
                    <Legend wrapperStyle={{ fontSize: '10.5px' }} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        )}

        {/* SECTION C: Diverging Variance, Daily Burn Rate, Pareto 80/20 & Manpower Productivity */}
        {showVariance && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 6: Horizontal Diverging Man-Hours Variance */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ۶. نمودار واگرایی انحراف نفر-ساعت (واقعی منهای برنامه)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                مقادیر منفی (قرمز) بیانگر عقب‌ماندگی نفر-ساعت و مقادیر مثبت (سبز) بیانگر پیشروی است
              </p>
              <div className="h-[250px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={110}>
                  <BarChart
                    data={divergingVarianceData}
                    layout="vertical"
                    margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: axisColor }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={82}
                      tick={{ fontSize: 10.5, fill: axisColor }}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <ReferenceLine x={0} stroke="#64748B" strokeWidth={1.5} />
                    <Bar
                      dataKey="varianceHrs"
                      name="انحراف نفر-ساعت"
                      radius={[4, 4, 4, 4]}
                      isAnimationActive={chartAnimations}
                    >
                      {divergingVarianceData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.varianceHrs >= 0 ? '#059669' : '#E11D48'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Chart 7: Daily Burn Rate (Actual vs Planned Man-Hours) */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ۷. نرخ مصرف روزانه نفر-ساعت (Daily Burn Rate)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                مقایسه حجم کار انجام‌شده روزانه در برابر ظرفیت برنامه‌ریزی‌شده
              </p>
              <div className="h-[250px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={110}>
                  <BarChart data={burnRateData} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis dataKey="dayLabel" tick={{ fontSize: 10, fill: axisColor }} />
                    <YAxis tick={{ fontSize: 10, fill: axisColor }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="plannedHrs"
                      name="برنامه‌ای روزانه"
                      fill="#94A3B8"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={chartAnimations}
                    />
                    <Bar
                      dataKey="actualHrs"
                      name="واقعی روزانه"
                      fill="#2563EB"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={chartAnimations}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Chart 8A: Pareto 80/20 Delay Causes */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ۸. نمودار پارتو علل تاخیر (قانون ۸۰/۲۰) و بهره‌وری نیروی انسانی
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                اولویت‌بندی گلوگاه‌ها بر اساس بیشترین ساعات تاثیر بر برنامه زمان‌بندی
              </p>
              <div className="h-[250px] w-full" dir="ltr">
                {pareto.length === 0 ? (
                  <div
                    dir="rtl"
                    className="h-full w-full flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/30 p-4 text-center"
                  >
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      هنوز مورد تاخیری ثبت نشده است
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      با ثبت علل تاخیر در تب «پارتو و مصوبات»، تحلیل ۸۰/۲۰ به‌صورت خودکار نمایش داده می‌شود.
                    </p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={110}>
                    <ComposedChart data={pareto} margin={{ top: 10, right: 12, left: 0, bottom: 25 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis
                        dataKey="category"
                        tick={{ fontSize: 9.5, fill: axisColor }}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                      />
                      <YAxis yAxisId="left" tick={{ fontSize: 10, fill: axisColor }} />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        domain={[0, 100]}
                        tick={{ fontSize: 10, fill: axisColor }}
                        tickFormatter={(v) => `${v}%`}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar
                        yAxisId="left"
                        dataKey="impactHours"
                        name="ساعات تاخیر"
                        fill="#E11D48"
                        radius={[4, 4, 0, 0]}
                        barSize={26}
                        isAnimationActive={chartAnimations}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="cumulativePct"
                        name="درصد تجمعی پارتو"
                        stroke="#0F172A"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                        isAnimationActive={chartAnimations}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                )}
              </div>
            </section>

            {/* Chart 8B: Manpower Headcount vs Productivity */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ۹. روند نیروی انسانی حاضر (پیمانکاری/سازمانی) و بهره‌وری نفر-ساعت
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                نسبت ساعات کار موثر ثبت‌شده به ازای هر نفر-روز در سایت
              </p>
              <div className="h-[250px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={110}>
                  <ComposedChart data={productivity} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 10, fill: axisColor }}
                      tickFormatter={(d) =>
                        formatShortJalaliTick(
                          productivity.find((p) => p.day === Number(d))?.dateJalali,
                          Number(d)
                        )
                      }
                    />
                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: axisColor }} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 10]}
                      tick={{ fontSize: 10, fill: axisColor }}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      labelFormatter={(label) => {
                        const pt = productivity.find((p) => p.day === Number(label));
                        return `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(label ?? ''))})`;
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="contractorHeadcount"
                      stackId="hc"
                      name="پیمانکاری"
                      fill="#2563EB"
                      isAnimationActive={chartAnimations}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="internalHeadcount"
                      stackId="hc"
                      name="سازمانی NGHSCO"
                      fill="#10B981"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={chartAnimations}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="hoursPerPersonDay"
                      name="بهره‌وری (ساعت/نفر)"
                      stroke="#F59E0B"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      isAnimationActive={chartAnimations}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
