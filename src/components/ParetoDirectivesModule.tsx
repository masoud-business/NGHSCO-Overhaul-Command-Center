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
  DISCIPLINE_LIST,
  formatNumberFa,
  formatPercentFa,
  getDisciplineLabel,
  toPersianDigits,
} from '../utils/format';
import { translateAreaAny, useI18n } from '../utils/i18n';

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
  const { lang, isEn, dir, tr } = useI18n();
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
      setIssueErr(tr('شرح مشکل یا علت تاخیر الزامی است.', 'Issue title / delay cause is required.'));
      return;
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setIssueErr(
        tr(
          'میزان تاثیر تاخیر (نفر-ساعت) باید عدد مثبت باشد.',
          'Delay impact (man-hours) must be a positive number.'
        )
      );
      return;
    }
    setIssueErr('');
    onAddIssue({
      id: `ISS-${Date.now()}`,
      category: issueCategory.trim() || tr('سایر عوامل اجرایی', 'Other Execution Factors'),
      title: issueTitle.trim(),
      discipline: issueDisc,
      area: issueArea,
      impactHours: Math.round(hours),
      severity: hours >= 300 ? 'critical' : hours >= 150 ? 'high' : 'medium',
      status: 'open',
      owner: issueOwner.trim() || tr('واحد کنترل پروژه', 'Project Control'),
      mitigationPlan: issuePlan.trim() || tr('در دست پیگیری اجرایی', 'Action plan under execution'),
      reportedDay: currentReportDay,
    });
    setIssueTitle('');
    setIssuePlan('');
  };

  const handleDirectiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dirTopic.trim() || !dirDecision.trim()) {
      setDirErr(
        tr(
          'عنوان موضوع و شرح مصوبه نیازمند تصمیم هر دو الزامی هستند.',
          'Both directive topic and required decision are required.'
        )
      );
      return;
    }
    setDirErr('');
    onAddDirective({
      id: `DIR-${Date.now()}`,
      priority: dirPriority,
      topic: dirTopic.trim(),
      decisionRequired: dirDecision.trim(),
      owner: dirOwner.trim() || tr('مدیریت پروژه اورهال', 'Overhaul Project Management'),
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
              {tr(
                'نمودار پارتو علل تاخیر و گلوگاه‌های اجرایی (Pareto Analysis — 80/20)',
                'Pareto Delay Causes & Bottleneck Analysis (80/20 Rule)'
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {tr(
                'شناسایی عوامل کلیدی ایجادکننده ۸۰٪ از کل ساعات تاخیر اورهال جهت تمرکز تصمیمات مدیریتی',
                'Isolate the vital few root causes accounting for 80% of cumulative overhaul delay man-hours'
              )}
            </p>
          </div>
          <div className="text-xs font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
            {tr(
              `مجموع اثر تاخیرات ثبت‌شده: ${formatNumberFa(totalLostHours)} نفر-ساعت`,
              `Total Logged Delay Impact: ${formatNumberFa(totalLostHours)} man-hrs`
            )}
          </div>
        </div>

        <div className="h-[340px] w-full" dir="ltr">
          {pareto.length === 0 ? (
            <div
              dir={dir}
              className="h-full w-full flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/30 p-6 text-center"
            >
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                {tr(
                  'هنوز مورد تاخیر یا گلوگاه اجرایی ثبت نشده است',
                  'No execution delays or bottlenecks logged yet'
                )}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 max-w-md">
                {tr(
                  'به محض ثبت اولین مورد در جدول «فهرست ریسک‌ها و علل تاخیر» در پایین همین صفحه، نمودار پارتو ۸۰/۲۰ به‌صورت خودکار ترسیم می‌شود.',
                  'Once you add an item in the Risk & Delay Register below, the 80/20 Pareto chart updates automatically.'
                )}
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
                    direction: dir,
                    textAlign: isEn ? 'left' : 'right',
                  }}
                  formatter={(value: unknown, name?: string | number) => {
                    const labelName = String(name ?? '');
                    const isCumulative =
                      labelName.includes('تجمعی') || labelName.includes('Cumulative');
                    return [
                      isCumulative
                        ? formatPercentFa(Number(value))
                        : `${formatNumberFa(Number(value))} ${tr('نفر-ساعت', 'man-hrs')}`,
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
                  label={{
                    value: tr('آستانه ۸۰٪ پارتو', '80% Pareto Threshold'),
                    fill: '#DC2626',
                    fontSize: 11,
                  }}
                />
                <Bar
                  yAxisId="hours"
                  dataKey="impactHours"
                  name={tr('ساعات تاخیر (نفر-ساعت)', 'Delay Impact (Man-Hrs)')}
                  fill="#2563EB"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={44}
                  isAnimationActive={chartAnimations}
                />
                <Line
                  yAxisId="pct"
                  type="monotone"
                  dataKey="cumulativePct"
                  name={tr('درصد تجمعی پارتو (%)', 'Cumulative Pareto (%)')}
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
            {tr('نکات کلیدی مدیریتی روز (ویرایش مستقیم متن)', 'Daily Executive Brief (Direct Edit)')}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            {tr(
              'این متن به‌صورت خودکار در گزارش چاپی یک‌صفحه‌ای مدیرعامل (A4) و فایل اکسل داشبورد درج می‌شود',
              'Automatically synced into the CEO 1-Page A4 PDF Report and Excel Executive Summary'
            )}
          </p>
          <label htmlFor="exec-summary-textarea" className="sr-only">
            {tr('متن خلاصه مدیریتی روزانه', 'Daily executive brief text')}
          </label>
          <textarea
            id="exec-summary-textarea"
            rows={8}
            value={executiveSummaryNote}
            onChange={(e) => onUpdateExecutiveNote(e.target.value)}
            className="flex-1 w-full p-3.5 text-sm leading-7 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
          />
          <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {tr('ذخیره‌سازی خودکار در حافظه محلی فعال است.', 'Auto-save to local storage is active.')}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
            {tr(
              'مصوبات نیازمند تصمیم مدیرعامل و پیگیری‌های فوری (Action Log)',
              'CEO Directives & Immediate Action Log'
            )}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            {tr(
              'ثبت، اولویت‌بندی و پایش تصمیمات کلیدی جلسات روزانه ستاد اورهال',
              'Log, prioritize, and track daily overhaul war-room decisions'
            )}
          </p>

          <form onSubmit={handleDirectiveSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-2 mb-4">
            <input
              type="text"
              aria-label={tr('موضوع مصوبه مدیریتی', 'Directive topic')}
              value={dirTopic}
              onChange={(e) => setDirTopic(e.target.value)}
              placeholder={tr('موضوع تصمیم / مصوبه...', 'Directive / topic...')}
              className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              aria-label={tr('شرح تصمیم مورد نیاز مدیرعامل', 'Decision required')}
              value={dirDecision}
              onChange={(e) => setDirDecision(e.target.value)}
              placeholder={tr('تصمیم مورد نیاز...', 'Required decision...')}
              className="sm:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <select
              aria-label={tr('اولویت مصوبه', 'Directive priority')}
              value={dirPriority}
              onChange={(e) => setDirPriority(e.target.value as 'urgent' | 'high' | 'normal')}
              className="sm:col-span-2 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="urgent">{tr('فوری', 'Urgent')}</option>
              <option value="high">{tr('بالا', 'High')}</option>
              <option value="normal">{tr('عادی', 'Normal')}</option>
            </select>
            <button
              type="submit"
              className="sm:col-span-2 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white whitespace-nowrap cursor-pointer"
            >
              {tr('ثبت مصوبه', 'Add Directive')}
            </button>
          </form>
          {dirErr && <p className="text-xs text-rose-600 mb-3">{dirErr}</p>}

          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {directives.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {tr(
                  'هنوز مصوبه مدیریتی ثبت نشده است؛ برای ثبت مصوبه جدید از فرم بالا استفاده کنید.',
                  'No executive directives logged yet; use the form above to add one.'
                )}
              </div>
            ) : (
              directives.map((dirItem) => (
                <div key={dirItem.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => onToggleDirective(dirItem.id)}
                      aria-label={`${tr('تغییر وضعیت مصوبه', 'Toggle directive status')} ${dirItem.topic}`}
                      className="mt-0.5 text-blue-700 dark:text-blue-400 cursor-pointer shrink-0"
                    >
                      {dirItem.resolved ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                    <div className={dirItem.resolved ? 'opacity-60 line-through' : ''}>
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {dirItem.topic}
                        <span
                          className={`${isEn ? 'ml-2' : 'mr-2'} font-semibold ${
                            dirItem.priority === 'urgent'
                              ? 'text-rose-600 dark:text-rose-400'
                              : dirItem.priority === 'high'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500'
                          }`}
                        >
                          ·{' '}
                          {dirItem.priority === 'urgent'
                            ? tr('فوری', 'Urgent')
                            : dirItem.priority === 'high'
                            ? tr('اولویت بالا', 'High')
                            : tr('عادی', 'Normal')}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {dirItem.decisionRequired}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {tr('مسئول:', 'Owner:')} {dirItem.owner} · {tr('مهلت:', 'Due:')}{' '}
                        {toPersianDigits(dirItem.dueDate)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteDirective(dirItem.id)}
                    aria-label={`${tr('حذف مصوبه', 'Delete directive')} ${dirItem.topic}`}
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
          {tr(
            'فهرست ریسک‌ها و علل تاخیر ثبت‌شده (منبع تغذیه نمودار پارتو)',
            'Delay & Risk Register (Pareto Data Source)'
          )}
        </h3>

        <form onSubmit={handleIssueSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 mb-5 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
          <input
            type="text"
            aria-label={tr('دسته علت تاخیر', 'Delay category')}
            value={issueCategory}
            onChange={(e) => setIssueCategory(e.target.value)}
            placeholder={tr('دسته علت تاخیر (پارتو)', 'Pareto category')}
            className="md:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="text"
            aria-label={tr('شرح مشکل', 'Issue title')}
            value={issueTitle}
            onChange={(e) => setIssueTitle(e.target.value)}
            placeholder={tr('شرح دقیق مشکل یا گلوگاه اجرایی...', 'Describe execution bottleneck or delay...')}
            className="md:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="number"
            min={1}
            aria-label={tr('ساعات تاخیر', 'Delay man-hours')}
            value={issueHours}
            onChange={(e) => setIssueHours(e.target.value)}
            placeholder={tr('ساعات تاخیر', 'Delay hrs')}
            className="md:col-span-1 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 tabular-nums"
          />
          <select
            aria-label={tr('گرایش مشکل', 'Issue discipline')}
            value={issueDisc}
            onChange={(e) => setIssueDisc(e.target.value as Discipline)}
            className="md:col-span-1 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {DISCIPLINE_LIST.map((d) => (
              <option key={d} value={d}>
                {getDisciplineLabel(d, lang)}
              </option>
            ))}
          </select>
          <select
            aria-label={tr('ناحیه مشکل', 'Issue area')}
            value={issueArea}
            onChange={(e) => setIssueArea(e.target.value as PlantArea)}
            className="md:col-span-1 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            {AREA_LIST.map((a) => (
              <option key={a} value={a}>
                {translateAreaAny(a, lang)}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-700 text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            {tr('ثبت تاخیر جدید', 'Log Delay')}
          </button>
          <input
            type="text"
            aria-label={tr('مسئول رفع مشکل', 'Issue owner')}
            value={issueOwner}
            onChange={(e) => setIssueOwner(e.target.value)}
            placeholder={tr('مسئول پیگیری (اختیاری)', 'Owner (optional)')}
            className="md:col-span-4 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
          <input
            type="text"
            aria-label={tr('اقدام جبرانی مشکل', 'Mitigation plan')}
            value={issuePlan}
            onChange={(e) => setIssuePlan(e.target.value)}
            placeholder={tr('اقدام جبرانی پیشنهادی...', 'Proposed mitigation plan...')}
            className="md:col-span-8 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </form>
        {issueErr && <p className="text-xs text-rose-600 mb-3">{issueErr}</p>}

        <div className="overflow-x-auto">
          <table className={`w-full text-xs ${isEn ? 'text-left' : 'text-right'} border-collapse`}>
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className={`py-2.5 ${isEn ? 'pr-3' : 'pl-3'} font-medium`}>{tr('دسته پارتو و شرح مشکل', 'Category & Description')}</th>
                <th className="py-2.5 px-2 font-medium text-center">{tr('گرایش / ناحیه', 'Discipline / Area')}</th>
                <th className="py-2.5 px-2 font-medium text-center">{tr('اثر (نفر-ساعت)', 'Impact (Man-Hrs)')}</th>
                <th className="py-2.5 px-2 font-medium text-center">{tr('وضعیت', 'Status')}</th>
                <th className="py-2.5 px-2 font-medium">{tr('مسئول و اقدام جبرانی', 'Owner & Mitigation')}</th>
                <th className={`py-2.5 ${isEn ? 'pl-2' : 'pr-2'} font-medium text-center`}>{tr('حذف', 'Delete')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {issues.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'هیچ مورد تاخیر یا ریسک اجرایی ثبت نشده است؛ در صورت بروز مانع، از فرم بالا اضافه کنید.',
                      'No delay or risk entries yet; add any execution bottleneck above.'
                    )}
                  </td>
                </tr>
              ) : (
                issues.map((iss) => (
                  <tr key={iss.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className={`py-3 ${isEn ? 'pr-3' : 'pl-3'}`}>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{iss.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {tr(
                          `دسته: ${iss.category} · روز ${toPersianDigits(iss.reportedDay)}`,
                          `Category: ${iss.category} · Day ${iss.reportedDay}`
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-2 text-center whitespace-nowrap text-slate-600 dark:text-slate-300">
                      {getDisciplineLabel(iss.discipline, lang)} / {translateAreaAny(iss.area, lang)}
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
                          ? tr('رفع‌شده', 'Resolved')
                          : iss.status === 'mitigating'
                          ? tr('در حال جبران', 'Mitigating')
                          : tr('باز', 'Open')}
                      </button>
                    </td>
                    <td className="py-3 px-2 max-w-sm">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{iss.owner}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {iss.mitigationPlan}
                      </div>
                    </td>
                    <td className={`py-3 ${isEn ? 'pl-2' : 'pr-2'} text-center`}>
                      <button
                        type="button"
                        onClick={() => onDeleteIssue(iss.id)}
                        aria-label={`${tr('حذف مشکل', 'Delete issue')} ${iss.title}`}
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
