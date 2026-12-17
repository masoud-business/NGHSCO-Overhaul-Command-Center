import React, { useRef } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Clock, Upload } from 'lucide-react';
import type { DailyManpowerLog, GlobalFilters } from '../types/overhaul';
import type { ProductivityPoint } from '../utils/analytics';
import {
  formatNumberFa,
  formatPercentFa,
  formatShortJalaliTick,
  toPersianDigits,
} from '../utils/format';
import { translateDisciplineAny, translateResourceName, useI18n } from '../utils/i18n';

interface ManpowerModuleProps {
  manpowerLogs: DailyManpowerLog[];
  productivity: ProductivityPoint[];
  filters: GlobalFilters;
  currentReportDay: number;
  isDark: boolean;
  chartAnimations?: boolean;
  onUpdateAttendance: (
    day: number,
    contractorId: string,
    actualHeadcount: number,
    loggedManHours: number
  ) => void;
  onImportManpowerCsv?: (file: File) => Promise<void> | void;
  onAutoFillManHours?: (day: number) => void;
}

const STACK_PALETTE = [
  '#1D4ED8',
  '#D97706',
  '#0284C7',
  '#7C3AED',
  '#0D9488',
  '#2563EB',
  '#EA580C',
  '#059669',
  '#64748B',
  '#475569',
];

export const ManpowerModule: React.FC<ManpowerModuleProps> = ({
  manpowerLogs,
  productivity,
  filters,
  currentReportDay,
  isDark,
  chartAnimations = false,
  onUpdateAttendance,
  onImportManpowerCsv,
  onAutoFillManHours,
}) => {
  const { lang, isEn, dir, tr } = useI18n();
  const csvInputRef = useRef<HTMLInputElement>(null);
  const directDayLog = manpowerLogs.find((l) => l.day === filters.reportDay);
  const fallbackDay = Math.min(filters.reportDay, currentReportDay);
  const activeDayLog =
    directDayLog ??
    manpowerLogs.find((l) => l.day === fallbackDay) ??
    manpowerLogs[manpowerLogs.length - 1];

  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipBg = isDark ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = isDark ? '#334155' : '#CBD5E1';

  const baseEntries = activeDayLog?.entries ?? manpowerLogs[0]?.entries ?? [];
  const sortedByWeight = [...baseEntries].sort(
    (a, b) => (b.actualHeadcount || b.plannedHeadcount) - (a.actualHeadcount || a.plannedHeadcount)
  );
  const topEntries = sortedByWeight.slice(0, 9);
  const otherIds = new Set(sortedByWeight.slice(9).map((e) => e.contractorId));

  const dynamicSeries = topEntries.map((entry, idx) => ({
    id: entry.contractorId,
    label: translateResourceName(entry.name, lang),
    color: STACK_PALETTE[idx % STACK_PALETTE.length],
  }));
  if (otherIds.size > 0) {
    dynamicSeries.push({
      id: '__OTHER_RESOURCES__',
      label: tr(
        `سایر واحدها و پیمانکاران (${toPersianDigits(otherIds.size)} گروه)`,
        `Other Units (${otherIds.size})`
      ),
      color: STACK_PALETTE[9],
    });
  }

  const stackedChartData = productivity.map((p) => {
    const row: Record<string, string | number> = {
      day: p.day,
      dateJalali: p.dateJalali,
    };
    let otherSum = 0;
    Object.entries(p.byContractor).forEach(([id, val]) => {
      if (otherIds.has(id)) {
        otherSum += Number(val || 0);
      } else {
        row[id] = Number(val || 0);
      }
    });
    if (otherIds.size > 0) {
      row.__OTHER_RESOURCES__ = otherSum;
    }
    return row;
  });

  const activeHoursDays = productivity.filter((p) => p.loggedManHours > 0 && p.totalHeadcount > 0);
  const avgProductivity =
    activeHoursDays.length > 0
      ? Math.round(
          (activeHoursDays.reduce((s, p) => s + p.hoursPerPersonDay, 0) / activeHoursDays.length) * 100
        ) / 100
      : 0;
  const totalLoggedManHours = productivity.reduce((s, p) => s + p.loggedManHours, 0);
  const totalManDays = productivity.reduce((s, p) => s + p.totalHeadcount, 0);

  const activeDaysWithData = productivity.filter((p) => p.totalHeadcount > 0);
  const peakHeadcountDay =
    activeDaysWithData.length > 0
      ? activeDaysWithData.reduce((max, cur) =>
          cur.totalHeadcount > max.totalHeadcount ? cur : max
        )
      : null;

  return (
    <div className="space-y-6">
      {/* CSV Attendance Import Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-600 dark:text-slate-300">
          <span className="font-bold text-slate-900 dark:text-white">
            {tr(
              `آمار تجمیع‌شده ${toPersianDigits(baseEntries.length)} واحد سازمانی و پیمانکاری`,
              `Aggregated Workforce Across ${baseEntries.length} Contractors & Units`
            )}
          </span>
          <span className="mx-2 text-slate-400">·</span>
          <span>
            {tr(
              `ثبت واقعی در ${toPersianDigits(activeDaysWithData.length)} روز از ${toPersianDigits(manpowerLogs.length)} روز دوره (اوج حضور: روز ${peakHeadcountDay ? `${toPersianDigits(peakHeadcountDay.day)} با ${formatNumberFa(peakHeadcountDay.totalHeadcount)} نفر` : '—'})`,
              `Actual logs in ${activeDaysWithData.length} of ${manpowerLogs.length} days (Peak: ${peakHeadcountDay ? `Day ${peakHeadcountDay.day} · ${formatNumberFa(peakHeadcountDay.totalHeadcount)} pax` : '—'})`
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onAutoFillManHours && activeDayLog && (
            <button
              type="button"
              onClick={() => onAutoFillManHours(activeDayLog.day)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              {tr(
                `محاسبه نفر-ساعت روز ${toPersianDigits(activeDayLog.day)} (× ۸.۵ ساعت)`,
                `Calculate Day ${activeDayLog.day} Man-Hours (× 8.5 hrs)`
              )}
            </button>
          )}
          {onImportManpowerCsv && (
            <>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onImportManpowerCsv(file);
                  if (csvInputRef.current) csvInputRef.current.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="btn-accent inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {tr('بارگذاری CSV آمار حضور پیمانکاران', 'Upload Contractor Attendance CSV')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Top 3 Productivity Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {tr(
              `مجموع نفر-روز تجمعی (${toPersianDigits(manpowerLogs.length)} روز ثبت‌شده)`,
              `Cumulative Man-Days (${manpowerLogs.length} logged days)`
            )}
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2 tabular-nums">
            {formatNumberFa(totalManDays)}{' '}
            <span className="text-xs font-medium text-slate-500">{tr('نفر-روز', 'man-days')}</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {tr(
              `مجموع نفر-ساعت کارکرد ثبت‌شده: ${formatNumberFa(totalLoggedManHours)} ساعت`,
              `Total Logged Man-Hours: ${formatNumberFa(totalLoggedManHours)} hrs`
            )}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {tr('میانگین بهره‌وری (ساعت مفید / نفر-روز)', 'Average Productivity (Effective Hrs / Man-Day)')}
          </div>
          <div className="text-2xl font-extrabold text-blue-700 dark:text-blue-400 mt-2 tabular-nums">
            {totalLoggedManHours > 0 ? (
              <>
                {formatNumberFa(avgProductivity, 2)}{' '}
                <span className="text-xs font-medium text-slate-500">
                  {tr('ساعت از ۸.۵ هدف', 'hrs vs 8.5 target')}
                </span>
              </>
            ) : (
              <span className="text-base font-bold text-slate-600 dark:text-slate-300">
                {tr('در انتظار ثبت نفر-ساعت', 'Awaiting Man-Hour Logs')}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {totalLoggedManHours > 0
              ? tr(
                  `نرخ بهره‌وری موثر سایت: ${formatPercentFa((avgProductivity / 8.5) * 100, 1)}`,
                  `Effective Site Productivity Rate: ${formatPercentFa((avgProductivity / 8.5) * 100, 1)}`
                )
              : tr(
                  'با ثبت یا محاسبه نفر-ساعت، ضریب بهره‌وری به‌روز می‌شود',
                  'Enter or calculate man-hours to compute productivity ratio'
                )}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {tr('اوج حضور نفرات در سایت (Peak)', 'Peak Site Headcount')}
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 mt-2 tabular-nums">
            {peakHeadcountDay
              ? tr(
                  `${formatNumberFa(peakHeadcountDay.totalHeadcount)} نفر (روز ${toPersianDigits(peakHeadcountDay.day)})`,
                  `${formatNumberFa(peakHeadcountDay.totalHeadcount)} pax (Day ${peakHeadcountDay.day})`
                )
              : tr('آماده ثبت حضور', 'Ready for Logging')}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {peakHeadcountDay
              ? tr(
                  `تاریخ ${toPersianDigits(peakHeadcountDay.dateJalali)} — پیمانکاری: ${formatNumberFa(peakHeadcountDay.contractorHeadcount)} · سازمانی: ${formatNumberFa(peakHeadcountDay.internalHeadcount)}`,
                  `Date ${peakHeadcountDay.dateJalali} — Contractors: ${formatNumberFa(peakHeadcountDay.contractorHeadcount)} · Internal: ${formatNumberFa(peakHeadcountDay.internalHeadcount)}`
                )
              : tr(
                  `${toPersianDigits(baseEntries.length)} واحد/پیمانکار آماده ثبت آمار`,
                  `${baseEntries.length} contractors/units ready for attendance logs`
                )}
          </div>
        </div>
      </div>

      {totalManDays === 0 && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 px-4 py-3 text-xs text-blue-900 dark:text-blue-200">
          {tr(
            `هنوز آمار حضور و نفر-ساعت واقعی ${toPersianDigits(baseEntries.length)} گروه پیمانکاری و سازمانی ثبت نشده است. می‌توانید از دکمه بارگذاری CSV بالا یا جدول زیر استفاده کنید.`,
            `No actual headcount or man-hours logged yet for the ${baseEntries.length} contractor & internal units. Upload CSV above or edit directly below.`
          )}
        </div>
      )}

      {/* Stacked Bar Chart: Daily Headcount by Contractors & Internal Units */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {tr(
              'روند حضور روزانه نیروی انسانی به تفکیک پیمانکاران و واحدهای سازمانی (Stacked Bar)',
              'Daily Workforce Attendance Trend by Contractors & Internal Units (Stacked Bar)'
            )}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tr(
              `آمار واقعی حضور نفرات برای ${toPersianDigits(baseEntries.length)} گروه و پیمانکار (قابل به‌روزرسانی با آپلود CSV یا ویرایش در جدول زیر)`,
              `Actual headcount distribution across ${baseEntries.length} contractors & units (update via CSV upload or table below)`
            )}
          </p>
        </div>
        <div className="h-[340px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
            <ComposedChart data={stackedChartData} margin={{ top: 10, right: 12, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="day"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(d) =>
                  formatShortJalaliTick(
                    String(stackedChartData.find((p) => p.day === Number(d))?.dateJalali ?? ''),
                    Number(d)
                  )
                }
              />
              <YAxis tick={{ fill: axisColor, fontSize: 11 }} tickFormatter={(v) => formatNumberFa(v)} />
              <Tooltip
                contentStyle={{
                  backgroundColor: tooltipBg,
                  borderColor: tooltipBorder,
                  borderRadius: '10px',
                  fontSize: '11px',
                  direction: dir,
                  textAlign: isEn ? 'left' : 'right',
                }}
                labelFormatter={(d) => {
                  const pt = stackedChartData.find((p) => p.day === Number(d));
                  return tr(
                    `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(d ?? ''))})`,
                    `Date ${pt?.dateJalali ?? ''} (Day ${String(d ?? '')})`
                  );
                }}
                formatter={(v: unknown, name?: string | number) => [
                  `${formatNumberFa(Number(v))} ${tr('نفر', 'pax')}`,
                  String(name ?? ''),
                ]}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
              {dynamicSeries.map((s) => (
                <Bar
                  key={s.id}
                  dataKey={s.id}
                  name={s.label}
                  stackId="manpower"
                  fill={s.color}
                  maxBarSize={40}
                  isAnimationActive={chartAnimations}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Productivity Analysis Chart: Logged Man-Hours vs Site Headcount */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="mb-4">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {tr(
              'تحلیل بهره‌وری نیروی انسانی: مقایسه نفر-ساعت ثبت‌شده در برابر نفر-روز حاضر در سایت',
              'Workforce Productivity Analysis: Logged Man-Hours vs. Site Headcount'
            )}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tr(
              'شناسایی روزهای دارای اتلاف وقت یا کمبود نیروی تخصصی نسبت به خط هدف ۸.۵ ساعت مفید به ازای هر نفر',
              'Detect productivity gaps or idle shifts against the 8.5 effective hours/person-day target line'
            )}
          </p>
        </div>
        <div className="h-[300px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
            <ComposedChart data={productivity} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="day"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(d) =>
                  formatShortJalaliTick(
                    productivity.find((p) => p.day === Number(d))?.dateJalali,
                    Number(d)
                  )
                }
              />
              <YAxis
                yAxisId="hours"
                orientation="left"
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) => formatNumberFa(v)}
              />
              <YAxis
                yAxisId="ratio"
                orientation="right"
                domain={[4, 10]}
                tick={{ fill: axisColor, fontSize: 11 }}
                tickFormatter={(v) => `${toPersianDigits(v)}h`}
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
                labelFormatter={(d) => {
                  const pt = productivity.find((p) => p.day === Number(d));
                  return tr(
                    `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(d ?? ''))})`,
                    `Date ${pt?.dateJalali ?? ''} (Day ${String(d ?? '')})`
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <ReferenceLine
                yAxisId="ratio"
                y={8.5}
                stroke="#059669"
                strokeDasharray="4 4"
                label={{ value: tr('هدف ۸.۵ ساعت/نفر', 'Target 8.5 h/pax'), fill: '#059669', fontSize: 11 }}
              />
              <Bar
                yAxisId="hours"
                dataKey="loggedManHours"
                name={tr('نفر-ساعت کارکرد ثبت‌شده', 'Logged Man-Hours')}
                fill="#3B82F6"
                radius={[4, 4, 0, 0]}
                maxBarSize={30}
                isAnimationActive={chartAnimations}
              />
              <Line
                yAxisId="ratio"
                type="monotone"
                dataKey="hoursPerPersonDay"
                name={tr('بهره‌وری موثر (ساعت/نفر-روز)', 'Effective Productivity (h/pax)')}
                stroke="#DC2626"
                strokeWidth={2.5}
                dot={{ r: 3.5 }}
                isAnimationActive={chartAnimations}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Live Daily Attendance Editor Table for Active Report Day */}
      {activeDayLog && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {tr(
                `جدول تفکیکی و قابل ویرایش حضور نفرات روز ${toPersianDigits(activeDayLog.day)} (${toPersianDigits(activeDayLog.dateJalali)})`,
                `Editable Daily Headcount & Man-Hours Log — Day ${activeDayLog.day} (${activeDayLog.dateJalali})`
              )}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {tr(
                'ویرایش مستقیم تعداد نفرات حاضر یا نفر-ساعت ثبت‌شده بلافاصله نمودارها و کارت‌های KPI اتاق فرمان را به‌روزرسانی می‌کند',
                'Direct edits to actual headcount or logged man-hours immediately recalculate all charts and command center KPIs'
              )}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className={`w-full text-xs ${isEn ? 'text-left' : 'text-right'} border-collapse`}>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className={`py-2.5 ${isEn ? 'pr-3' : 'pl-3'} font-medium`}>{tr('نام پیمانکار / واحد سازمانی', 'Contractor / Internal Unit')}</th>
                  <th className="py-2.5 px-2 font-medium text-center">{tr('نوع', 'Type')}</th>
                  <th className="py-2.5 px-2 font-medium text-center">{tr('گرایش', 'Discipline')}</th>
                  <th className="py-2.5 px-2 font-medium text-center">{tr('برنامه‌ای (نفر)', 'Planned (Pax)')}</th>
                  <th className="py-2.5 px-2 font-medium text-center">{tr('حاضر واقعی (ویرایش)', 'Actual Present (Edit)')}</th>
                  <th className="py-2.5 px-2 font-medium text-center">{tr('نفر-ساعت ثبت‌شده (ویرایش)', 'Logged Man-Hrs (Edit)')}</th>
                  <th className={`py-2.5 ${isEn ? 'pl-2' : 'pr-2'} font-medium text-center`}>{tr('بهره‌وری (h/d)', 'Productivity (h/d)')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 tabular-nums">
                {activeDayLog.entries.map((entry) => {
                  const ratio =
                    entry.actualHeadcount > 0
                      ? Math.round((entry.loggedManHours / entry.actualHeadcount) * 100) / 100
                      : 0;
                  return (
                    <tr key={entry.contractorId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className={`py-2.5 ${isEn ? 'pr-3' : 'pl-3'}`}>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {translateResourceName(entry.name, lang)}
                        </div>
                        {(entry.receiverName || entry.activityDescription) && (
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {entry.receiverName ? `${tr('تحویل‌گیرنده:', 'Receiver:')} ${entry.receiverName}` : ''}
                            {entry.receiverName && entry.activityDescription ? ' · ' : ''}
                            {entry.activityDescription ?? ''}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-600 dark:text-slate-300">
                        {entry.type === 'contractor' ? tr('پیمانکاری', 'Contractor') : tr('سازمانی', 'Internal')}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-600 dark:text-slate-300">
                        {translateDisciplineAny(entry.discipline, lang)}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-600 dark:text-slate-300">
                        {formatNumberFa(entry.plannedHeadcount)}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={500}
                          aria-label={`${tr('نفرات حاضر', 'Actual headcount')} ${translateResourceName(entry.name, lang)}`}
                          value={entry.actualHeadcount}
                          onChange={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateAttendance(
                              activeDayLog.day,
                              entry.contractorId,
                              val,
                              entry.loggedManHours
                            );
                          }}
                          className="w-20 px-2 py-1 text-center font-semibold rounded border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 text-slate-900 dark:text-white"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={5000}
                          aria-label={`${tr('نفر-ساعت ثبت‌شده', 'Logged man-hours')} ${translateResourceName(entry.name, lang)}`}
                          value={entry.loggedManHours}
                          onChange={(e) => {
                            const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                            onUpdateAttendance(
                              activeDayLog.day,
                              entry.contractorId,
                              entry.actualHeadcount,
                              val
                            );
                          }}
                          className="w-24 px-2 py-1 text-center font-semibold rounded border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 text-slate-900 dark:text-white"
                        />
                      </td>
                      <td
                        className={`py-2.5 ${isEn ? 'pl-2' : 'pr-2'} text-center font-bold ${
                          entry.loggedManHours === 0
                            ? 'text-slate-400 dark:text-slate-500'
                            : ratio >= 7.8
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : ratio >= 7.0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {entry.loggedManHours > 0 ? formatNumberFa(ratio, 2) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 font-bold text-slate-900 dark:text-white tabular-nums">
                <tr>
                  <td colSpan={3} className={`py-2.5 ${isEn ? 'pr-3' : 'pl-3'}`}>
                    {tr(
                      `جمع کل روز ${toPersianDigits(activeDayLog.day)} (${toPersianDigits(activeDayLog.dateJalali)})`,
                      `Day ${activeDayLog.day} Total (${activeDayLog.dateJalali})`
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    {formatNumberFa(activeDayLog.entries.reduce((s, e) => s + e.plannedHeadcount, 0))}
                  </td>
                  <td className="py-2.5 px-2 text-center text-blue-700 dark:text-blue-400">
                    {formatNumberFa(activeDayLog.entries.reduce((s, e) => s + e.actualHeadcount, 0))}{' '}
                    {tr('نفر', 'pax')}
                  </td>
                  <td className="py-2.5 px-2 text-center">
                    {formatNumberFa(activeDayLog.entries.reduce((s, e) => s + e.loggedManHours, 0))}{' '}
                    {tr('ساعت', 'hrs')}
                  </td>
                  <td className={`py-2.5 ${isEn ? 'pl-2' : 'pr-2'} text-center`}>
                    {(() => {
                      const totH = activeDayLog.entries.reduce((s, e) => s + e.loggedManHours, 0);
                      const totP = activeDayLog.entries.reduce((s, e) => s + e.actualHeadcount, 0);
                      return totH > 0 && totP > 0 ? formatNumberFa(totH / totP, 2) : '—';
                    })()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
