import React from 'react';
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
import type { DailyManpowerLog, GlobalFilters } from '../types/overhaul';
import type { ProductivityPoint } from '../utils/analytics';
import {
  DISCIPLINE_LABELS,
  formatNumberFa,
  formatPercentFa,
  formatShortJalaliTick,
  toPersianDigits,
} from '../utils/format';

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
}) => {
  const effectiveDay = Math.min(filters.reportDay, currentReportDay);
  const activeDayLog =
    manpowerLogs.find((l) => l.day === effectiveDay) ?? manpowerLogs[manpowerLogs.length - 1];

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
    label: entry.name,
    color: STACK_PALETTE[idx % STACK_PALETTE.length],
  }));
  if (otherIds.size > 0) {
    dynamicSeries.push({
      id: '__OTHER_RESOURCES__',
      label: `سایر واحدها و پیمانکاران (${toPersianDigits(otherIds.size)} گروه)`,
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

  const avgProductivity =
    productivity.length > 0
      ? Math.round(
          (productivity.reduce((s, p) => s + p.hoursPerPersonDay, 0) / productivity.length) * 100
        ) / 100
      : 0;
  const totalLoggedManHours = productivity.reduce((s, p) => s + p.loggedManHours, 0);
  const totalManDays = productivity.reduce((s, p) => s + p.totalHeadcount, 0);

  const activeDaysWithData = productivity.filter((p) => p.totalHeadcount > 0);
  const lowestProdDay =
    activeDaysWithData.length > 0
      ? activeDaysWithData.reduce((min, cur) =>
          cur.hoursPerPersonDay < min.hoursPerPersonDay ? cur : min
        )
      : null;

  return (
    <div className="space-y-6">
      {/* Top 3 Productivity Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">مجموع نفر-روز تجمعی تا روز {toPersianDigits(effectiveDay)}</div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2 tabular-nums">
            {formatNumberFa(totalManDays)} <span className="text-xs font-medium text-slate-500">نفر-روز</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            مجموع نفر-ساعت کارکرد ثبت‌شده: {formatNumberFa(totalLoggedManHours)} ساعت
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">میانگین بهره‌وری (ساعت مفید / نفر-روز)</div>
          <div className="text-2xl font-extrabold text-blue-700 dark:text-blue-400 mt-2 tabular-nums">
            {formatNumberFa(avgProductivity, 2)} <span className="text-xs font-medium text-slate-500">ساعت از ۸.۵ هدف</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            نرخ بهره‌وری موثر سایت: {formatPercentFa((avgProductivity / 8.5) * 100, 1)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">پایش بهره‌وری / کمترین بازدهی ثبت‌شده</div>
          <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-400 mt-2 tabular-nums">
            {lowestProdDay
              ? `روز ${toPersianDigits(lowestProdDay.day)} (${formatNumberFa(lowestProdDay.hoursPerPersonDay, 2)} h/d)`
              : 'آماده ثبت حضور'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lowestProdDay
              ? `ثبت‌شده در تاریخ ${toPersianDigits(lowestProdDay.dateJalali)} — بررسی نیاز به رفع مانع اجرایی`
              : `${toPersianDigits(baseEntries.length)} واحد/پیمانکار بارگذاری‌شده از فایل MSP XML`}
          </div>
        </div>
      </div>

      {/* Stacked Bar Chart: Daily Headcount by Contractors & Internal Units */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="mb-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            روند حضور روزانه نیروی انسانی به تفکیک پیمانکاران و واحدهای سازمانی (Stacked Bar)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ترکیب نفرات حاضر در سایت برای {toPersianDigits(baseEntries.length)} گروه و پیمانکار استخراج‌شده از برنامه مبنا (قابل ویرایش در جدول زیر)
          </p>
        </div>
        <div className="h-[340px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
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
                  direction: 'rtl',
                  textAlign: 'right',
                }}
                labelFormatter={(d) => {
                  const pt = stackedChartData.find((p) => p.day === Number(d));
                  return `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(d ?? ''))})`;
                }}
                formatter={(v: unknown, name?: string | number) => [
                  `${formatNumberFa(Number(v))} نفر`,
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
            تحلیل بهره‌وری نیروی انسانی: مقایسه نفر-ساعت ثبت‌شده در برابر نفر-روز حاضر در سایت
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            شناسایی روزهای دارای اتلاف وقت، توقف مجوز کار (PTW) یا کمبود نیروی تخصصی نسبت به خط هدف ۸.۵ ساعت مفید به ازای هر نفر
          </p>
        </div>
        <div className="h-[300px] w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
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
                  direction: 'rtl',
                }}
                labelFormatter={(d) => {
                  const pt = productivity.find((p) => p.day === Number(d));
                  return `تاریخ ${toPersianDigits(pt?.dateJalali ?? '')} (روز ${toPersianDigits(String(d ?? ''))})`;
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <ReferenceLine
                yAxisId="ratio"
                y={8.5}
                stroke="#059669"
                strokeDasharray="4 4"
                label={{ value: 'هدف ۸.۵ ساعت/نفر', fill: '#059669', fontSize: 11 }}
              />
              <Bar
                yAxisId="hours"
                dataKey="loggedManHours"
                name="نفر-ساعت کارکرد ثبت‌شده"
                fill="#3B82F6"
                radius={[4, 4, 0, 0]}
                maxBarSize={30}
                isAnimationActive={chartAnimations}
              />
              <Line
                yAxisId="ratio"
                type="monotone"
                dataKey="hoursPerPersonDay"
                name="بهره‌وری موثر (ساعت/نفر-روز)"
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
              جدول تفکیکی و قابل ویرایش حضور نفرات روز {toPersianDigits(activeDayLog.day)} ({toPersianDigits(activeDayLog.dateJalali)})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              ویرایش مستقیم تعداد نفرات حاضر یا نفر-ساعت ثبت‌شده بلافاصله نمودارها و کارت‌های KPI اتاق فرمان را به‌روزرسانی می‌کند
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pl-3 font-medium">نام پیمانکار / واحد سازمانی</th>
                  <th className="py-2.5 px-2 font-medium text-center">نوع</th>
                  <th className="py-2.5 px-2 font-medium text-center">گرایش</th>
                  <th className="py-2.5 px-2 font-medium text-center">برنامه‌ای (نفر)</th>
                  <th className="py-2.5 px-2 font-medium text-center">حاضر واقعی (ویرایش)</th>
                  <th className="py-2.5 px-2 font-medium text-center">نفر-ساعت ثبت‌شده (ویرایش)</th>
                  <th className="py-2.5 pr-2 font-medium text-center">بهره‌وری (h/d)</th>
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
                      <td className="py-2.5 pl-3 font-semibold text-slate-900 dark:text-slate-100">
                        {entry.name}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-600 dark:text-slate-300">
                        {entry.type === 'contractor' ? 'پیمانکاری' : 'سازمانی'}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-600 dark:text-slate-300">
                        {entry.discipline === 'General' ? 'عمومی' : DISCIPLINE_LABELS[entry.discipline]}
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-600 dark:text-slate-300">
                        {formatNumberFa(entry.plannedHeadcount)}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={500}
                          aria-label={`نفرات حاضر ${entry.name}`}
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
                          aria-label={`نفر-ساعت ثبت‌شده ${entry.name}`}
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
                        className={`py-2.5 pr-2 text-center font-bold ${
                          ratio >= 7.8
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : ratio >= 7.0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {formatNumberFa(ratio, 2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
