import React, { useState } from 'react';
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
import { CheckSquare, Plus, Square, Trash2 } from 'lucide-react';
import type {
  DelayIssueItem,
  Discipline,
  ExecutiveDirective,
  PlantArea,
} from '../types/overhaul';
import type { ParetoItem } from '../utils/analytics';
import {
  AREA_LIST,
  DISCIPLINE_LABELS,
  DISCIPLINE_LIST,
  formatNumberFa,
  formatPercentFa,
  toPersianDigits,
} from '../utils/format';

interface ParetoDirectivesModuleProps {
  pareto: ParetoItem[];
  issues: DelayIssueItem[];
  directives: ExecutiveDirective[];
  executiveSummaryNote: string;
  currentReportDay: number;
  isDark: boolean;
  chartAnimations?: boolean;
  onAddIssue: (issue: DelayIssueItem) => void;
  onDeleteIssue: (id: string) => void;
  onToggleIssueStatus: (id: string) => void;
  onUpdateExecutiveNote: (note: string) => void;
  onAddDirective: (dir: ExecutiveDirective) => void;
  onToggleDirective: (id: string) => void;
  onDeleteDirective: (id: string) => void;
}

export const ParetoDirectivesModule: React.FC<ParetoDirectivesModuleProps> = ({
  pareto,
  issues,
  directives,
  executiveSummaryNote,
  currentReportDay,
  isDark,
  chartAnimations = false,
  onAddIssue,
  onDeleteIssue,
  onToggleIssueStatus,
  onUpdateExecutiveNote,
  onAddDirective,
  onToggleDirective,
  onDeleteDirective,
}) => {
  // Add issue state
  const [issueCategory, setIssueCategory] = useState('وال‌اسکیل و رسوب کوره احیا');
  const [issueTitle, setIssueTitle] = useState('');
  const [issueHours, setIssueHours] = useState('120');
  const [issueDisc, setIssueDisc] = useState<Discipline>('Mechanical');
  const [issueArea, setIssueArea] = useState<PlantArea>('Core');
  const [issueOwner, setIssueOwner] = useState('');
  const [issuePlan, setIssuePlan] = useState('');
  const [issueErr, setIssueErr] = useState('');

  // Add directive state
  const [dirTopic, setDirTopic] = useState('');
  const [dirDecision, setDirDecision] = useState('');
  const [dirOwner, setDirOwner] = useState('');
  const [dirPriority, setDirPriority] = useState<'urgent' | 'high' | 'normal'>('high');
  const [dirErr, setDirErr] = useState('');

  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const tooltipBg = isDark ? '#0F172A' : '#FFFFFF';
  const tooltipBorder = isDark ? '#334155' : '#CBD5E1';

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hours = Number(issueHours);
    if (!issueTitle.trim()) {
      setIssueErr('شرح مشکل یا علت تاخیر الزامی است.');
      return;
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setIssueErr('میزان تاثیر تاخیر (نفر-ساعت) باید عدد مثبت باشد.');
      return;
    }
    setIssueErr('');
    onAddIssue({
      id: `ISS-${Date.now()}`,
      category: issueCategory.trim() || 'سایر عوامل اجرایی',
      title: issueTitle.trim(),
      discipline: issueDisc,
      area: issueArea,
      impactHours: Math.round(hours),
      severity: hours >= 300 ? 'critical' : hours >= 150 ? 'high' : 'medium',
      status: 'open',
      owner: issueOwner.trim() || 'واحد کنترل پروژه',
      mitigationPlan: issuePlan.trim() || 'در دست پیگیری اجرایی',
      reportedDay: currentReportDay,
    });
    setIssueTitle('');
    setIssuePlan('');
  };

  const handleDirectiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirTopic.trim() || !dirDecision.trim()) {
      setDirErr('عنوان موضوع و شرح مصوبه نیازمند تصمیم هر دو الزامی هستند.');
      return;
    }
    setDirErr('');
    onAddDirective({
      id: `DIR-${Date.now()}`,
      priority: dirPriority,
      topic: dirTopic.trim(),
      decisionRequired: dirDecision.trim(),
      owner: dirOwner.trim() || 'مدیریت پروژه اورهال',
      dueDate: `1405/10/${String(Math.min(18, currentReportDay + 1)).padStart(2, '0')}`,
      resolved: false,
    });
    setDirTopic('');
    setDirDecision('');
    setDirOwner('');
  };

  const totalLostHours = pareto.reduce((s, p) => s + p.impactHours, 0);

  return (
    <div className="space-y-6">
      {/* Pareto Combo Chart */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              نمودار پارتو علل تاخیر و گلوگاه‌های اجرایی (Pareto Analysis — 80/20)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              شناسایی عوامل کلیدی ایجادکننده ۸۰٪ از کل ساعات تاخیر اورهال جهت تمرکز تصمیمات مدیریتی
            </p>
          </div>
          <div className="text-xs font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
            مجموع اثر تاخیرات ثبت‌شده: {formatNumberFa(totalLostHours)} نفر-ساعت
          </div>
        </div>

        <div className="h-[340px] w-full" dir="ltr">
          {pareto.length === 0 ? (
            <div
              dir="rtl"
              className="h-full w-full flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/30 p-6 text-center"
            >
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                هنوز مورد تاخیر یا گلوگاه اجرایی ثبت نشده است
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-md">
                به محض ثبت اولین مورد در جدول «فهرست ریسک‌ها و علل تاخیر» در پایین همین صفحه، نمودار پارتو ۸۰/۲۰ به‌صورت خودکار ترسیم می‌شود.
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={220}>
              <ComposedChart data={pareto} margin={{ top: 12, right: 20, left: 10, bottom: 32 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="category"
                  tick={{ fill: axisColor, fontSize: 10 }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={55}
                />
                <YAxis
                  yAxisId="hours"
                  orientation="left"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  tickFormatter={(v) => formatNumberFa(v)}
                />
                <YAxis
                  yAxisId="pct"
                  orientation="right"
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
                    textAlign: 'right',
                  }}
                  formatter={(value: unknown, name?: string | number) => {
                    const labelName = String(name ?? '');
                    return [
                      labelName.includes('تجمعی')
                        ? formatPercentFa(Number(value))
                        : `${formatNumberFa(Number(value))} نفر-ساعت`,
                      labelName,
                    ];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <ReferenceLine
                  yAxisId="pct"
                  y={80}
                  stroke="#DC2626"
                  strokeDasharray="4 4"
                  label={{ value: 'آستانه ۸۰٪ پارتو', fill: '#DC2626', fontSize: 11 }}
                />
                <Bar
                  yAxisId="hours"
                  dataKey="impactHours"
                  name="ساعات تاخیر (نفر-ساعت)"
                  fill="#2563EB"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                  isAnimationActive={chartAnimations}
                />
                <Line
                  yAxisId="pct"
                  type="monotone"
                  dataKey="cumulativePct"
                  name="درصد تجمعی پارتو (%)"
                  stroke="#D97706"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#D97706' }}
                  isAnimationActive={chartAnimations}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Direct-Editable Executive Brief & CEO Action Directives */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
            نکات کلیدی مدیریتی روز (ویرایش مستقیم متن)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            این متن به‌صورت خودکار در گزارش چاپی یک‌صفحه‌ای مدیرعامل (A4) و فایل اکسل داشبورد درج می‌شود
          </p>
          <label htmlFor="exec-summary-textarea" className="sr-only">
            متن خلاصه مدیریتی روزانه
          </label>
          <textarea
            id="exec-summary-textarea"
            rows={8}
            value={executiveSummaryNote}
            onChange={(e) => onUpdateExecutiveNote(e.target.value)}
            className="flex-1 w-full p-3.5 text-sm leading-7 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
          />
          <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            ذخیره‌سازی خودکار در حافظه محلی فعال است.
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
            مصوبات نیازمند تصمیم مدیرعامل و پیگیری‌های فوری (Action Log)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            ثبت، اولویت‌بندی و پایش تصمیمات کلیدی جلسات روزانه ستاد اورهال
          </p>

          <form onSubmit={handleDirectiveSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-4">
            <input
              type="text"
              aria-label="موضوع مصوبه مدیریتی"
              value={dirTopic}
              onChange={(e) => setDirTopic(e.target.value)}
              placeholder="موضوع تصمیم / مصوبه..."
              className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              aria-label="شرح تصمیم مورد نیاز مدیرعامل"
              value={dirDecision}
              onChange={(e) => setDirDecision(e.target.value)}
              placeholder="تصمیم مورد نیاز..."
              className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <select
              aria-label="اولویت مصوبه"
              value={dirPriority}
              onChange={(e) => setDirPriority(e.target.value as 'urgent' | 'high' | 'normal')}
              className="sm:col-span-2 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="urgent">فوری</option>
              <option value="high">بالا</option>
              <option value="normal">عادی</option>
            </select>
            <button
              type="submit"
              className="sm:col-span-2 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap cursor-pointer"
            >
              ثبت مصوبه
            </button>
          </form>
          {dirErr && <p className="text-xs text-rose-600 mb-3">{dirErr}</p>}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {directives.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                هنوز مصوبه مدیریتی ثبت نشده است؛ برای ثبت مصوبه جدید از فرم بالا استفاده کنید.
              </div>
            ) : (
              directives.map((dir) => (
                <div key={dir.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleDirective(dir.id)}
                      aria-label={`تغییر وضعیت مصوبه ${dir.topic}`}
                      className="mt-0.5 text-blue-700 dark:text-blue-400 cursor-pointer shrink-0"
                    >
                      {dir.resolved ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <div className={dir.resolved ? 'opacity-60 line-through' : ''}>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {dir.topic}
                        <span
                          className={`mr-2 font-semibold ${
                            dir.priority === 'urgent'
                              ? 'text-rose-600 dark:text-rose-400'
                              : dir.priority === 'high'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500'
                          }`}
                        >
                          · {dir.priority === 'urgent' ? 'فوری' : dir.priority === 'high' ? 'اولویت بالا' : 'عادی'}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {dir.decisionRequired}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        مسئول: {dir.owner} · مهلت: {toPersianDigits(dir.dueDate)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDirective(dir.id)}
                    aria-label={`حذف مصوبه ${dir.topic}`}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Detailed Delay & Risk Register Table + Add Issue Form */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">
          فهرست ریسک‌ها و علل تاخیر ثبت‌شده (منبع تغذیه نمودار پارتو)
        </h3>

        <form onSubmit={handleIssueSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 mb-5 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
          <input
            type="text"
            aria-label="دسته علت تاخیر"
            value={issueCategory}
            onChange={(e) => setIssueCategory(e.target.value)}
            placeholder="دسته علت تاخیر (پارتو)"
            className="md:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="text"
            aria-label="شرح مشکل"
            value={issueTitle}
            onChange={(e) => setIssueTitle(e.target.value)}
            placeholder="شرح دقیق مشکل یا گلوگاه اجرایی..."
            className="md:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="number"
            min={1}
            aria-label="ساعات تاخیر"
            value={issueHours}
            onChange={(e) => setIssueHours(e.target.value)}
            placeholder="ساعات تاخیر"
            className="md:col-span-1 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
          />
          <select
            aria-label="گرایش مشکل"
            value={issueDisc}
            onChange={(e) => setIssueDisc(e.target.value as Discipline)}
            className="md:col-span-1 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {DISCIPLINE_LIST.map((d) => (
              <option key={d} value={d}>
                {DISCIPLINE_LABELS[d]}
              </option>
            ))}
          </select>
          <select
            aria-label="ناحیه مشکل"
            value={issueArea}
            onChange={(e) => setIssueArea(e.target.value as PlantArea)}
            className="md:col-span-1 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {AREA_LIST.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-700 text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            ثبت تاخیر جدید
          </button>
          <input
            type="text"
            aria-label="مسئول رفع مشکل"
            value={issueOwner}
            onChange={(e) => setIssueOwner(e.target.value)}
            placeholder="مسئول پیگیری (اختیاری)"
            className="md:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="text"
            aria-label="اقدام جبرانی مشکل"
            value={issuePlan}
            onChange={(e) => setIssuePlan(e.target.value)}
            placeholder="اقدام جبرانی پیشنهادی..."
            className="md:col-span-8 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </form>
        {issueErr && <p className="text-xs text-rose-600 mb-3">{issueErr}</p>}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-3 font-medium">دسته پارتو و شرح مشکل</th>
                <th className="py-2.5 px-2 font-medium text-center">گرایش / ناحیه</th>
                <th className="py-2.5 px-2 font-medium text-center">اثر (نفر-ساعت)</th>
                <th className="py-2.5 px-2 font-medium text-center">وضعیت</th>
                <th className="py-2.5 px-2 font-medium">مسئول و اقدام جبرانی</th>
                <th className="py-2.5 pr-2 font-medium text-center">حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {issues.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    هیچ مورد تاخیر یا ریسک اجرایی ثبت نشده است؛ در صورت بروز مانع، از فرم بالا اضافه کنید.
                  </td>
                </tr>
              ) : (
                issues.map((iss) => (
                  <tr key={iss.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 pl-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{iss.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        دسته: {iss.category} · روز {toPersianDigits(iss.reportedDay)}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {DISCIPLINE_LABELS[iss.discipline]} / {iss.area}
                    </td>
                    <td className="py-3 px-2 text-center font-bold tabular-nums text-rose-700 dark:text-rose-400">
                      {formatNumberFa(iss.impactHours)}
                    </td>
                    <td className="py-3 px-2 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onToggleIssueStatus(iss.id)}
                        className={`text-xs font-semibold underline-offset-2 hover:underline cursor-pointer ${
                          iss.status === 'resolved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : iss.status === 'mitigating'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {iss.status === 'resolved'
                          ? 'رفع‌شده'
                          : iss.status === 'mitigating'
                          ? 'در حال جبران'
                          : 'باز'}
                      </button>
                    </td>
                    <td className="py-3 px-2 max-w-sm">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{iss.owner}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {iss.mitigationPlan}
                      </div>
                    </td>
                    <td className="py-3 pr-2 text-center">
                      <button
                        type="button"
                        onClick={() => onDeleteIssue(iss.id)}
                        aria-label={`حذف مشکل ${iss.title}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
