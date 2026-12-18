import React, { useMemo, useRef, useState } from 'react';
import {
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
import { FileDown, Loader2, PieChart as PieChartIcon, Users2 } from 'lucide-react';
import type { GlobalFilters, OverhaulProjectState } from '../types/overhaul';
import {
  computeDataSheetSnapshot,
  computeResourceBreakdown,
  type DimensionMetric,
  type ParetoItem,
  type ProductivityPoint,
  type SCurvePoint,
} from '../utils/analytics';
import {
  formatNumberFa,
  formatPercentFa,
  formatShortJalaliTick,
  getDisciplineLabel,
  toPersianDigits,
} from '../utils/format';
import { translateAreaAny, translateResourceName, useI18n } from '../utils/i18n';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import { BrandLogo } from './BrandLogo';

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

type GalleryCategory = 'all' | 'progress' | 'share' | 'variance' | 'resources';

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
  const { lang, isEn, dir, tr } = useI18n();
  const [category, setCategory] = useState<GalleryCategory>('all');
  const [pdfExporting, setPdfExporting] = useState(false);
  const galleryRef = useRef<HTMLDivElement>(null);

  const dsSnap = useMemo(
    () => computeDataSheetSnapshot(state.dataSheetRows, filters.reportDay, lang),
    [state.dataSheetRows, filters.reportDay, lang]
  );

  const resourceMetrics = useMemo(
    () => computeResourceBreakdown(state, filters),
    [state, filters]
  );

  const totalBaselineHours = useMemo(
    () => Math.round(state.tasks.reduce((sum, t) => sum + Math.max(0, t.baselineWork), 0)),
    [state.tasks]
  );

  const resourceChartData = useMemo(
    () =>
      resourceMetrics.slice(0, 10).map((r) => ({
        ...r,
        displayName: translateResourceName(r.resourceName, lang),
        baselineHrsRound: Math.round(r.baselineHours),
        actualHrsRound: Math.round(r.actualHours),
      })),
    [resourceMetrics, lang]
  );

  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#CBD5E1',
    borderRadius: '8px',
    fontSize: '11px',
    direction: dir,
  };

  // Chart 2 Data: Schedule Performance Index (SPI) vs 1.0 target & Cumulative Progress Gap (%)
  const dsSpiTrendData = useMemo(
    () =>
      state.dataSheetRows.map((r) => {
        const plan = r.overhaulPlanPct ?? 0;
        const act = r.overhaulActualPct;
        const spi =
          act !== null && plan > 0
            ? Number((act / plan).toFixed(2))
            : act !== null
            ? 1
            : null;
        const variancePct = act !== null ? Number((act - plan).toFixed(1)) : null;
        return {
          dayLabel: formatShortJalaliTick(r.dateJalali, r.day),
          fullDate: r.dateJalali,
          spi,
          variancePct,
        };
      }),
    [state.dataSheetRows]
  );

  // Chart Data: 7-Axis Radar (4 Disciplines + 3 Plant Areas)
  const radarData = useMemo(() => {
    const discRows = disciplines.map((d) => ({
      axis: getDisciplineLabel(d.key, lang),
      planned: d.plannedPct,
      actual: d.actualPct,
    }));
    const areaRows = areas.map((a) => ({
      axis: translateAreaAny(a.key, lang, true),
      planned: a.plannedPct,
      actual: a.actualPct,
    }));
    return [...discRows, ...areaRows];
  }, [disciplines, areas, lang]);

  // Chart Data: Diverging Man-Hours Variance (Actual - Plan) per Discipline & Area
  const divergingVarianceData = useMemo(() => {
    const discItems = dsSnap.disciplineDonuts.map((d) => ({
      name: d.label,
      varianceHrs: Math.round(d.varianceHrs),
    }));
    const areaItems = dsSnap.areaDonuts.map((a) => ({
      name: translateAreaAny(a.key, lang, true),
      varianceHrs: Math.round(a.varianceHrs),
    }));
    return [...discItems, ...areaItems];
  }, [dsSnap, lang]);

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
        avoidBreakSelector: '[data-pdf-block]',
      });
      onNotify(
        tr(
          `فایل PDF گالری چارت‌های تحلیلی (${fn}) ساخته و دانلود شد.`,
          `Analytics Charts Gallery PDF (${fn}) generated and downloaded.`
        )
      );
    } catch {
      onNotify(
        tr('خطا در تولید خروجی PDF گالری چارت‌ها.', 'Error exporting Analytics Gallery PDF.')
      );
    } finally {
      setPdfExporting(false);
    }
  };

  const showProgress = category === 'all' || category === 'progress';
  const showShare = category === 'all' || category === 'share';
  const showVariance = category === 'all' || category === 'variance';
  const showResources = category === 'all' || category === 'resources';

  return (
    <div className="space-y-6">
      {/* Header & Category Filter Strip */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <BrandLogo imgClassName="h-9 w-auto object-contain" framed />
          <div>
            <div className="flex items-center gap-2">
              <PieChartIcon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {tr(
                  'گالری جامع چارت‌ها و نمودارهای تحلیلی-مدیریتی (Executive BI Gallery)',
                  'Executive BI Analytics & Chart Gallery'
                )}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {tr(
                '۱۰ نمودار تخصصی زنده (S-Curve، شاخص راندمان SPI، دونات گرایش‌ها، سهم نواحی، رادار ۷ محوره، انحراف واگرا، نرخ مصرف روزانه، پارتو، بهره‌وری و تحلیل منابع MSP)',
                '10 live analytical visuals (S-Curve, SPI Trend, Discipline Donuts, Area Share, 7-Axis Radar, Variance Divergence, Daily Burn Rate, Pareto, Manpower & MSP Resource Breakdown)'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: tr('همه نمودارها (۱۰)', 'All Charts (10)') },
              { id: 'progress', label: tr('پیشرفت و شاخص SPI', 'Progress & SPI') },
              { id: 'share', label: tr('دونات، Pie و رادار', 'Donuts, Pie & Radar') },
              { id: 'variance', label: tr('انحراف، پارتو و نفرات', 'Variance & Pareto') },
              { id: 'resources', label: tr('منابع اجرایی (Resources)', 'MSP Resources') },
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
            {pdfExporting
              ? tr('در حال تولید PDF...', 'Generating PDF...')
              : tr('دانلود PDF گالری چارت‌ها', 'Export Gallery PDF')}
          </button>
        </div>
      </section>

      {/* Exportable Visual BI Canvas */}
      <div ref={galleryRef} className="space-y-6">
        {/* SECTION A: Progress S-Curve + Distinct SPI & Schedule Gap */}
        {showProgress && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Chart 1: Executive S-Curve */}
            <section data-pdf-block className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <div className="mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {tr(
                    '۱. منحنی S پیشرفت تجمعی (برنامه مبنا، واقعی و مسیر تکمیل)',
                    '1. Cumulative S-Curve (Baseline, Actual & Completion Forecast)'
                  )}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tr(
                    'مقایسه روند تجمعی کل اورهال همراه با میله‌های پیشرفت روزانه',
                    'Cumulative overhaul progress compared against daily actual bars'
                  )}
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
                        return tr(
                          `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(label ?? ''))})`,
                          `Date ${pt?.dateJalali ?? ''} (Day ${String(label ?? '')})`
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      dataKey="dailyActualPct"
                      name={tr('عملکرد روزانه (٪)', 'Daily Actual (%)')}
                      fill="#93C5FD"
                      radius={[3, 3, 0, 0]}
                      barSize={12}
                      isAnimationActive={chartAnimations}
                    />
                    <Line
                      type="monotone"
                      dataKey="baselinePct"
                      name={tr('برنامه مبنا (٪)', 'Baseline Plan (%)')}
                      stroke="#475569"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={chartAnimations}
                    />
                    <Line
                      type="monotone"
                      dataKey="actualPct"
                      name={tr('پیشرفت واقعی (٪)', 'Actual Progress (%)')}
                      stroke="#059669"
                      strokeWidth={3}
                      dot={{ r: 3 }}
                      isAnimationActive={chartAnimations}
                    />
                    <Line
                      type="monotone"
                      dataKey="forecastPct"
                      name={tr('مسیر تکمیل (Forecast)', 'Completion Forecast')}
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

            {/* Chart 2 (Distinct): Schedule Performance Index (SPI) & Cumulative Gap */}
            <section
              data-pdf-block
              data-testid="gallery-chart-spi"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
            >
              <div className="mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {tr(
                    '۲. پایش شاخص راندمان زمانی (SPI) و شکاف پیشرفت روزانه',
                    '2. Schedule Performance Index (SPI) Trend & Daily Progress Gap'
                  )}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tr(
                    'کنترل نسبت تحقق به برنامه در مقایسه با خط مرجع SPI = ۱.۰ (میله سبز پیشروی و قرمز تاخیر تجمعی)',
                    'Tracks cumulative SPI against the 1.00 benchmark alongside positive/negative variance bars'
                  )}
                </p>
              </div>
              <div className="h-[270px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={110}>
                  <ComposedChart data={dsSpiTrendData} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis dataKey="dayLabel" tick={{ fontSize: 10, fill: axisColor }} />
                    <YAxis
                      yAxisId="left"
                      domain={[
                        (dataMin: number) => Math.min(-0.5, Math.floor(dataMin)),
                        (dataMax: number) => Math.max(0.5, Math.ceil(dataMax)),
                      ]}
                      tick={{ fontSize: 10, fill: axisColor }}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[0, 1.5]}
                      tick={{ fontSize: 10, fill: axisColor }}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <ReferenceLine
                      yAxisId="right"
                      y={1}
                      stroke="#059669"
                      strokeDasharray="4 3"
                      strokeWidth={1.6}
                    />
                    <ReferenceLine yAxisId="left" y={0} stroke="#64748B" strokeWidth={1} />
                    <Bar
                      yAxisId="left"
                      dataKey="variancePct"
                      name={tr('شکاف پیشرفت (٪)', 'Progress Variance (%)')}
                      radius={[3, 3, 3, 3]}
                      barSize={14}
                      isAnimationActive={chartAnimations}
                    >
                      {dsSpiTrendData.map((entry, idx) => (
                        <Cell
                          key={`spi-var-${idx}`}
                          fill={(entry.variancePct ?? 0) >= 0 ? '#16A34A' : '#DC2626'}
                        />
                      ))}
                    </Bar>
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="spi"
                      name={tr('شاخص راندمان زمانی (SPI)', 'Schedule Index (SPI)')}
                      stroke="#2563EB"
                      strokeWidth={2.8}
                      dot={{ r: 3.5 }}
                      connectNulls={false}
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
            <section data-pdf-block className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {tr('۳. نمودارهای دونات پیشرفت ۴ گرایش تخصصی', '3. Discipline Execution Donuts')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-4">
                {tr(
                  `درصد تحقق فیزیکی و نفر-ساعت واقعی هر گرایش تا روز ${toPersianDigits(dsSnap.activeDay)}`,
                  `Physical completion % and executed man-hours up to Day ${dsSnap.activeDay}`
                )}
              </p>
              <div className="grid grid-cols-2 gap-3">
                {dsSnap.disciplineDonuts.map((d) => {
                  const donutSeries = [
                    { name: tr('تحقق‌یافته', 'Completed'), value: Math.max(0, Math.min(100, d.actualPct)) },
                    { name: tr('باقیمانده', 'Remaining'), value: Math.max(0, 100 - Math.min(100, d.actualPct)) },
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
                        {formatNumberFa(d.actualHrs)} {tr('از', 'of')} {formatNumberFa(d.planHrs)}{' '}
                        {tr('ساعت', 'hrs')}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Chart 4: Dual Pie Distribution */}
            {(() => {
              const hasAreaActuals = dsSnap.areaPie.some((s) => s.actualHrs > 0);
              return (
                <section data-pdf-block className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {tr('۴. سهم وزنی نواحی کارخانه (Pie Chart)', '4. Plant Area Workload Share')}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {hasAreaActuals
                        ? tr(
                            'سهم حجم کار واقعی Core، MHU و Utility از کل نفر-ساعت اورهال',
                            'Executed man-hour distribution across Core, MHU & Utility'
                          )
                        : tr(
                            'نمایش سهم بر اساس وزن برنامه مبنا (تا ثبت کارکرد واقعی روز ۱)',
                            'Showing baseline man-hour weight share'
                          )}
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
                        <div className="text-[10px] text-slate-500">
                          {translateAreaAny(s.key, lang, true)}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}

            {/* Chart 5: 7-Axis Radar Performance Comparison */}
            <section data-pdf-block className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {tr('۵. رادار ۷ محوره توازن پیشرفت', '5. 7-Axis Progress Balance Radar')}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tr(
                    'مقایسه هم‌زمان واقعی و برنامه در ۴ گرایش و ۳ ناحیه',
                    'Simultaneous Planned vs Actual balance across 4 disciplines & 3 areas'
                  )}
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
                      name={tr('برنامه (٪)', 'Plan (%)')}
                      dataKey="planned"
                      stroke="#64748B"
                      fill="#94A3B8"
                      fillOpacity={0.22}
                      isAnimationActive={chartAnimations}
                    />
                    <Radar
                      name={tr('واقعی (٪)', 'Actual (%)')}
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
            <section data-pdf-block className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {tr(
                  '۶. نمودار واگرایی انحراف نفر-ساعت (واقعی منهای برنامه)',
                  '6. Diverging Man-Hours Variance (Actual minus Plan)'
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                {tr(
                  'مقادیر منفی (قرمز) بیانگر عقب‌ماندگی نفر-ساعت و مقادیر مثبت (سبز) بیانگر پیشروی است',
                  'Negative values (red) show backlog hours; positive values (green) show ahead-of-plan hours'
                )}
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
                      width={92}
                      tick={{ fontSize: 10.5, fill: axisColor }}
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <ReferenceLine x={0} stroke="#64748B" strokeWidth={1.5} />
                    <Bar
                      dataKey="varianceHrs"
                      name={tr('انحراف نفر-ساعت', 'Variance (hrs)')}
                      radius={[4, 4, 4, 4]}
                      isAnimationActive={chartAnimations}
                    >
                      {divergingVarianceData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.varianceHrs >= 0 ? '#059669' : '#DC2626'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Chart 7: Daily Burn Rate (Actual vs Planned Man-Hours) */}
            <section data-pdf-block className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {tr(
                  '۷. نرخ مصرف روزانه نفر-ساعت (Daily Burn Rate)',
                  '7. Daily Man-Hour Burn Rate (Planned vs Actual)'
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                {tr(
                  'مقایسه حجم کار انجام‌شده روزانه در برابر ظرفیت برنامه‌ریزی‌شده',
                  'Daily executed workload vs planned baseline capacity'
                )}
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
                      name={tr('برنامه‌ای روزانه', 'Daily Planned')}
                      fill="#94A3B8"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={chartAnimations}
                    />
                    <Bar
                      dataKey="actualHrs"
                      name={tr('واقعی روزانه', 'Daily Actual')}
                      fill="#2563EB"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={chartAnimations}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Chart 8: Pareto 80/20 Delay Causes */}
            <section data-pdf-block className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {tr(
                  '۸. نمودار پارتو علل تاخیر (قانون ۸۰/۲۰)',
                  '8. Pareto 80/20 Delay Bottleneck Analysis'
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                {tr(
                  'اولویت‌بندی گلوگاه‌ها بر اساس بیشترین ساعات تاثیر بر برنامه زمان‌بندی',
                  'Prioritizing operational bottlenecks by cumulative schedule delay impact'
                )}
              </p>
              <div className="h-[250px] w-full" dir="ltr">
                {pareto.length === 0 ? (
                  <div
                    dir={dir}
                    className="h-full w-full flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/30 p-4 text-center"
                  >
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {tr('هنوز مورد تاخیری ثبت نشده است', 'No Delay Issues Logged Yet')}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {tr(
                        'با ثبت علل تاخیر در تب «پارتو و مصوبات»، تحلیل ۸۰/۲۰ به‌صورت خودکار نمایش داده می‌شود.',
                        'Add delay items under Pareto & Directives to generate live 80/20 charts.'
                      )}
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
                        name={tr('ساعات تاخیر', 'Delay Hours')}
                        fill="#E11D48"
                        radius={[4, 4, 0, 0]}
                        barSize={26}
                        isAnimationActive={chartAnimations}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="cumulativePct"
                        name={tr('درصد تجمعی پارتو', 'Cumulative %')}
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

            {/* Chart 9: Manpower Headcount vs Productivity */}
            <section data-pdf-block className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {tr(
                  '۹. روند نیروی انسانی حاضر (پیمانکاری/سازمانی) و بهره‌وری نفر-ساعت',
                  '9. Site Manpower Attendance & Productivity Index'
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                {tr(
                  'نسبت ساعات کار موثر ثبت‌شده به ازای هر نفر-روز در سایت',
                  'Daily contractor/internal headcount stacked against hours-per-person productivity'
                )}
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
                        return tr(
                          `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(label ?? ''))})`,
                          `Date ${pt?.dateJalali ?? ''} (Day ${String(label ?? '')})`
                        );
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="contractorHeadcount"
                      stackId="hc"
                      name={tr('پیمانکاری', 'Contractors')}
                      fill="#2563EB"
                      isAnimationActive={chartAnimations}
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="internalHeadcount"
                      stackId="hc"
                      name={tr('سازمانی NGHSCO', 'NGHSCO Internal')}
                      fill="#10B981"
                      radius={[3, 3, 0, 0]}
                      isAnimationActive={chartAnimations}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="hoursPerPersonDay"
                      name={tr('بهره‌وری (ساعت/نفر)', 'Productivity (hrs/person)')}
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

        {/* SECTION D: NEW Chart 10 + Table — MSP Resource Name Workload & Progress Analytics */}
        {showResources && (
          <section
            data-testid="resource-analytics-section"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5"
          >
            <div data-pdf-block className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Users2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    {tr(
                      '۱۰. تحلیل حجم کار، پیشرفت و وضعیت فعالیت‌ها بر اساس نام منابع (Resource Name)',
                      '10. Workload, Progress & Execution Status by MSP Resource Name'
                    )}
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {tr(
                    `تفکیک دقیق ${toPersianDigits(resourceMetrics.length)} منبع/پیمانکار تخصیص‌یافته در برنامه زمان‌بندی MSP (مبنای ${formatNumberFa(totalBaselineHours)} نفر-ساعت کل پروژه)`,
                    `Breakdown of ${resourceMetrics.length} assigned MSP resources and execution groups across ${formatNumberFa(totalBaselineHours)} total man-hours`
                  )}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold tabular-nums">
                {tr(
                  `${toPersianDigits(resourceMetrics.length)} منبع فعال`,
                  `${resourceMetrics.length} Active Resources`
                )}
              </span>
            </div>

            {resourceMetrics.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
                {tr(
                  'هیچ منبعی با فیلترهای انتخابی مطابقت ندارد.',
                  'No resources match the currently selected filters.'
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Horizontal Grouped Bar Chart: Top 10 Resources Baseline vs Actual Man-Hours */}
                <div data-pdf-block className="xl:col-span-6 h-[330px] w-full" data-testid="resource-name-chart" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={160}>
                    <BarChart
                      data={resourceChartData}
                      layout="vertical"
                      margin={{ top: 6, right: 16, left: 20, bottom: 6 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis type="number" tick={{ fontSize: 10, fill: axisColor }} />
                      <YAxis
                        type="category"
                        dataKey="displayName"
                        width={118}
                        tick={{ fontSize: 10, fill: axisColor }}
                      />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Bar
                        dataKey="baselineHrsRound"
                        name={tr('حجم کار مبنا (ساعت)', 'Baseline Workload (hrs)')}
                        fill="#94A3B8"
                        radius={[0, 3, 3, 0]}
                        barSize={10}
                        isAnimationActive={chartAnimations}
                      />
                      <Bar
                        dataKey="actualHrsRound"
                        name={tr('کارکرد واقعی (ساعت)', 'Actual Executed (hrs)')}
                        fill="#059669"
                        radius={[0, 3, 3, 0]}
                        barSize={10}
                        isAnimationActive={chartAnimations}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Full Resource Breakdown Table */}
                <div data-pdf-block className="xl:col-span-6 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table
                    data-testid="resource-breakdown-table"
                    className="w-full text-[11px] border-collapse"
                  >
                    <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200">
                      <tr>
                        <th className={`py-2 px-2.5 font-bold ${isEn ? 'text-left' : 'text-right'}`}>
                          {tr('نام منبع (Resource)', 'Resource Name')}
                        </th>
                        <th className="py-2 px-2 text-center font-bold">
                          {tr('فعالیت', 'Tasks')}
                        </th>
                        <th className="py-2 px-2 text-center font-bold">
                          {tr('مبنا (ساعت)', 'Base (hrs)')}
                        </th>
                        <th className="py-2 px-2 text-center font-bold">
                          {tr('وزن٪', 'Wt%')}
                        </th>
                        <th className="py-2 px-2 text-center font-bold">
                          {tr('واقعی٪', 'Act%')}
                        </th>
                        <th className="py-2 px-2 text-center font-bold">
                          {tr('برنامه٪', 'Plan%')}
                        </th>
                        <th className="py-2 px-2 text-center font-bold">SPI</th>
                        <th className="py-2 px-2 text-center font-bold">
                          {tr('تأخیر', 'Delayed')}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {resourceMetrics.map((res) => (
                        <tr
                          key={res.resourceName}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        >
                          <td
                            className={`py-1.5 px-2.5 font-semibold text-slate-900 dark:text-slate-100 ${
                              isEn ? 'text-left' : 'text-right'
                            }`}
                          >
                            {translateResourceName(res.resourceName, lang)}
                          </td>
                          <td className="py-1.5 px-2 text-center tabular-nums">
                            {formatNumberFa(res.taskCount)}
                          </td>
                          <td className="py-1.5 px-2 text-center tabular-nums">
                            {formatNumberFa(Math.round(res.baselineHours))}
                          </td>
                          <td className="py-1.5 px-2 text-center tabular-nums text-slate-500">
                            {formatPercentFa(res.weightPct, 1)}
                          </td>
                          <td className="py-1.5 px-2 text-center tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                            {formatPercentFa(res.actualPct, 1)}
                          </td>
                          <td className="py-1.5 px-2 text-center tabular-nums text-slate-500">
                            {formatPercentFa(res.plannedPct, 1)}
                          </td>
                          <td
                            className={`py-1.5 px-2 text-center tabular-nums font-bold ${
                              res.spi >= 0.95
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : res.spi >= 0.8
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {formatNumberFa(res.spi, 2)}
                          </td>
                          <td className="py-1.5 px-2 text-center tabular-nums">
                            {res.delayedCount > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold">
                                {formatNumberFa(res.delayedCount)}
                              </span>
                            ) : (
                              <span className="text-slate-400">{formatNumberFa(0)}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
};
