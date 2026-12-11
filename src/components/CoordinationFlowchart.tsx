import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GitBranch,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { CoordinationStage, WorkPermitCategory } from '../types/overhaul';
import { formatNum, formatPct } from '../utils/format';

interface CoordinationFlowchartProps {
  stages: CoordinationStage[];
  permitCategories?: WorkPermitCategory[];
  onChangeStages: (stages: CoordinationStage[]) => void;
  onChangePermits?: (permits: WorkPermitCategory[]) => void;
}

const STATUS_META: Record<
  CoordinationStage['status'],
  { label: string; color: string; dotClass: string; textClass: string }
> = {
  completed: {
    label: 'تکمیل و تحویل‌شده',
    color: '#059669',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
  active: {
    label: 'در حال اجرا',
    color: '#2563eb',
    dotClass: 'bg-blue-500',
    textClass: 'text-blue-700 dark:text-blue-400',
  },
  at_risk: {
    label: 'گلوگاه / نیازمند هماهنگی',
    color: '#e11d48',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700 dark:text-rose-400',
  },
  pending: {
    label: 'در انتظار پیش‌نیاز',
    color: '#64748b',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600 dark:text-slate-400',
  },
};

const LEAD_LABELS: Record<CoordinationStage['leadDiscipline'], string> = {
  Mechanical: 'مکانیک',
  Electrical: 'برق',
  Instrumentation: 'ابزاردقیق',
  Refractory: 'نسوز',
  Operations: 'بهره‌برداری',
  HSE: 'ایمنی / MC',
};

export const CoordinationFlowchart: React.FC<CoordinationFlowchartProps> = ({
  stages,
  permitCategories = [],
  onChangeStages,
  onChangePermits,
}) => {
  const sortedStages = useMemo(
    () => [...stages].sort((a, b) => a.order - b.order),
    [stages]
  );
  const [selectedId, setSelectedId] = useState<string>(
    sortedStages.find((s) => s.status === 'at_risk')?.id ?? sortedStages[0]?.id ?? ''
  );

  const selectedStage =
    sortedStages.find((s) => s.id === selectedId) ?? sortedStages[0] ?? null;

  const summary = useMemo(() => {
    const activePermitsFromCategories = permitCategories.reduce((s, p) => s + (p.activeCount || 0), 0);
    const issuedTodayPermits = permitCategories.reduce((s, p) => s + (p.issuedToday || 0), 0);
    const closedPermits = permitCategories.reduce((s, p) => s + (p.closedCount || 0), 0);
    const totalPermits =
      permitCategories.length > 0
        ? activePermitsFromCategories
        : sortedStages.reduce((s, st) => s + st.activePermits, 0);
    const completedCount = sortedStages.filter((s) => s.status === 'completed').length;
    const atRiskCount = sortedStages.filter((s) => s.status === 'at_risk').length;
    const avgProgress =
      sortedStages.length > 0
        ? Math.round(
            sortedStages.reduce((s, st) => s + st.progressPct, 0) / sortedStages.length
          )
        : 0;
    return {
      totalPermits,
      issuedTodayPermits,
      closedPermits,
      completedCount,
      atRiskCount,
      avgProgress,
    };
  }, [sortedStages, permitCategories]);

  const handlePatchPermit = (id: string, patch: Partial<WorkPermitCategory>) => {
    if (!onChangePermits) return;
    onChangePermits(permitCategories.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleAddPermit = () => {
    if (!onChangePermits) return;
    const nextItem: WorkPermitCategory = {
      id: `PTW-${Date.now().toString().slice(-4)}`,
      typeName: 'پرمیت تخصصی جدید',
      nature: 'عملیات ویژه شیفت',
      activeCount: 1,
      issuedToday: 1,
      closedCount: 0,
      notes: 'تایید مشترک بهره‌برداری و HSE',
    };
    onChangePermits([...permitCategories, nextItem]);
  };

  const handleDeletePermit = (id: string) => {
    if (!onChangePermits) return;
    onChangePermits(permitCategories.filter((p) => p.id !== id));
  };

  const updateStage = (id: string, patch: Partial<CoordinationStage>) => {
    onChangeStages(
      stages.map((s) => {
        if (s.id !== id) return s;
        const next = { ...s, ...patch };
        if (patch.progressPct !== undefined) {
          if (patch.progressPct >= 100 && next.status !== 'completed') {
            next.status = 'completed';
          }
        }
        return next;
      })
    );
  };

  const handleAddStage = () => {
    const nextOrder = (sortedStages[sortedStages.length - 1]?.order ?? 0) + 1;
    const newStage: CoordinationStage = {
      id: `STG-${Date.now().toString().slice(-4)}`,
      order: nextOrder,
      title: 'مرحله هماهنگی جدید واحد احیای مستقیم',
      shortTitle: `مرحله ${nextOrder}`,
      leadDiscipline: 'Operations',
      area: 'All',
      progressPct: 0,
      status: 'pending',
      activePermits: 0,
      handoffFrom: sortedStages[sortedStages.length - 1]?.shortTitle ?? 'مرحله قبل',
      handoffTo: 'بهره‌برداری',
      coordinator: 'ستاد هماهنگی اورهال',
      blockerNote: 'در انتظار برنامه‌ریزی دقیق شیفت',
    };
    onChangeStages([...stages, newStage]);
    setSelectedId(newStage.id);
  };

  return (
    <div className="space-y-6">
      {/* Top Coordination KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">میانگین آمادگی زنجیره هماهنگی</p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {formatPct(summary.avgProgress, 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {formatNum(summary.completedCount)} از {formatNum(sortedStages.length)} مرحله تکمیل شده
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">مجوزهای کار فعال (Active PTW)</p>
          <p className="mt-1 text-2xl font-bold text-blue-600 dark:text-blue-400 tabular-nums">
            {formatNum(summary.totalPermits)}
            <span className="mr-1.5 text-xs font-medium text-slate-500">مجوز فعال</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            صادره امروز: {formatNum(summary.issuedTodayPermits)} · بسته‌شده: {formatNum(summary.closedPermits)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">گلوگاه‌های نیازمند تصمیم فوری</p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              summary.atRiskCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatNum(summary.atRiskCount)}
            <span className="mr-1.5 text-xs font-medium text-slate-500">گلوگاه فعال</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            جهت جلوگیری از تاخیر در صدور MC
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">وضعیت پیش‌راه‌اندازی (Cold Run)</p>
          <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-50">
            Utility و MHU آماده
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Core در انتظار بستن اسکرابر و بستل
          </p>
        </div>
      </div>

      {/* Interactive Visual Flowchart Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                فلوچارت تعاملی سامانه هماهنگی اورهال PERED (از خاموشی تا راه‌اندازی)
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              روی هر مرحله کلیک کنید تا درصد پیشرفت، مجوزهای کار (PTW)، تحویل‌گیرنده و گلوگاه آن را به‌صورت زنده ویرایش کنید.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddStage}
            className="btn-accent inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors self-start"
          >
            <Plus className="w-3.5 h-3.5" />
            افزودن مرحله جدید
          </button>
        </div>

        {/* Connected Flowchart Strip */}
        <div className="overflow-x-auto pb-2">
          <div className="flex items-stretch gap-2 min-w-[960px]">
            {sortedStages.map((stage, idx) => {
              const meta = STATUS_META[stage.status];
              const isSelected = selectedStage?.id === stage.id;
              const radius = 20;
              const circ = 2 * Math.PI * radius;
              const dashOffset = circ * (1 - Math.max(0, Math.min(100, stage.progressPct)) / 100);

              return (
                <React.Fragment key={stage.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(stage.id)}
                    className={`flex-1 min-w-[148px] text-right rounded-xl border p-3.5 transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-blue-600 dark:border-blue-400 bg-blue-50/40 dark:bg-blue-950/30 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div>
                        <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                          مرحله {formatNum(stage.order)}
                        </span>
                        <h3 className="mt-0.5 text-xs font-bold text-slate-900 dark:text-slate-50 leading-snug">
                          {stage.shortTitle}
                        </h3>
                      </div>

                      {/* Mini SVG Donut Progress Ring */}
                      <svg width="48" height="48" viewBox="0 0 48 48" className="shrink-0">
                        <circle
                          cx="24"
                          cy="24"
                          r={radius}
                          fill="none"
                          stroke="currentColor"
                          className="text-slate-200 dark:text-slate-800"
                          strokeWidth="4.5"
                        />
                        <circle
                          cx="24"
                          cy="24"
                          r={radius}
                          fill="none"
                          stroke={meta.color}
                          strokeWidth="4.5"
                          strokeDasharray={circ}
                          strokeDashoffset={dashOffset}
                          strokeLinecap="round"
                          transform="rotate(-90 24 24)"
                        />
                        <text
                          x="24"
                          y="27"
                          textAnchor="middle"
                          className="fill-slate-800 dark:fill-slate-100 text-[10px] font-bold tabular-nums"
                        >
                          {formatNum(stage.progressPct)}٪
                        </text>
                      </svg>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800/80 space-y-1 w-full">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className={`font-semibold flex items-center gap-1 ${meta.textClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{LEAD_LABELS[stage.leadDiscipline]}</span>
                        <span className="tabular-nums font-medium">
                          PTW: {formatNum(stage.activePermits)}
                        </span>
                      </div>
                    </div>
                  </button>

                  {idx < sortedStages.length - 1 && (
                    <div className="flex items-center justify-center px-0.5 text-slate-400 dark:text-slate-600 shrink-0">
                      <ArrowLeft className="w-4 h-4" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Stage Live Editor & Inter-Discipline Handoff Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {selectedStage && (
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  ویرایشگر زنده مرحله {formatNum(selectedStage.order)}
                </p>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                  {selectedStage.title}
                </h3>
              </div>
              {selectedStage.status === 'completed' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              ) : selectedStage.status === 'at_risk' ? (
                <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
              ) : (
                <Clock className="w-5 h-5 text-blue-500 shrink-0" />
              )}
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    درصد پیشرفت مرحله
                  </label>
                  <span className="font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {formatPct(selectedStage.progressPct, 0)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={selectedStage.progressPct}
                  onChange={(e) =>
                    updateStage(selectedStage.id, { progressPct: Number(e.target.value) })
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    وضعیت اجرایی
                  </label>
                  <select
                    value={selectedStage.status}
                    onChange={(e) =>
                      updateStage(selectedStage.id, {
                        status: e.target.value as CoordinationStage['status'],
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    <option value="completed">تکمیل و تحویل‌شده</option>
                    <option value="active">در حال اجرا</option>
                    <option value="at_risk">گلوگاه / نیازمند هماهنگی</option>
                    <option value="pending">در انتظار پیش‌نیاز</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    تعداد مجوز کار فعال (PTW)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={200}
                    value={selectedStage.activePermits}
                    onChange={(e) =>
                      updateStage(selectedStage.id, {
                        activePermits: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    تحویل‌دهنده (از واحد)
                  </label>
                  <input
                    type="text"
                    value={selectedStage.handoffFrom}
                    onChange={(e) =>
                      updateStage(selectedStage.id, { handoffFrom: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    تحویل‌گیرنده (به واحد)
                  </label>
                  <input
                    type="text"
                    value={selectedStage.handoffTo}
                    onChange={(e) =>
                      updateStage(selectedStage.id, { handoffTo: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  هماهنگ‌کننده مسئول
                </label>
                <input
                  type="text"
                  value={selectedStage.coordinator}
                  onChange={(e) =>
                    updateStage(selectedStage.id, { coordinator: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  یادداشت گلوگاه / اقدام هماهنگی
                </label>
                <textarea
                  rows={2}
                  value={selectedStage.blockerNote}
                  onChange={(e) =>
                    updateStage(selectedStage.id, { blockerNote: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        )}

        {/* Inter-Discipline Handoff Matrix */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                ماتریس تحویل بین‌واحدی و کنترل مجوز کار (Handoff & MC Gate)
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              پروتکل LOTO / MC
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <th className="py-2 pl-3 font-semibold">مرحله</th>
                  <th className="py-2 px-2 font-semibold">زنجیره تحویل (از ← به)</th>
                  <th className="py-2 px-2 font-semibold">مسئول هماهنگی</th>
                  <th className="py-2 px-2 text-center font-semibold">پیشرفت</th>
                  <th className="py-2 pr-2 text-center font-semibold">PTW</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {sortedStages.map((stage) => {
                  const meta = STATUS_META[stage.status];
                  return (
                    <tr
                      key={stage.id}
                      onClick={() => setSelectedId(stage.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedStage?.id === stage.id
                          ? 'bg-blue-50/50 dark:bg-blue-950/20'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 pl-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatNum(stage.order)}. {stage.shortTitle}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${meta.textClass}`}>{meta.label}</div>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                        <span>{stage.handoffFrom}</span>
                        <span className="mx-1.5 text-slate-400">←</span>
                        <span className="font-medium text-slate-800 dark:text-slate-100">
                          {stage.handoffTo}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-400">
                        {stage.coordinator}
                      </td>
                      <td className="py-2.5 px-2 text-center tabular-nums font-bold text-slate-900 dark:text-slate-100">
                        {formatPct(stage.progressPct, 0)}
                      </td>
                      <td className="py-2.5 pr-2 text-center tabular-nums font-semibold text-blue-600 dark:text-blue-400">
                        {formatNum(stage.activePermits)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Editable Work Permits by Type & Nature Manager */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                مدیریت و ویرایش تعداد پرمیت‌ها بر اساس نوع و ماهیت درخواست (PTW)
              </h3>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              تغییر تعداد پرمیت‌های فعال، صادره امروز و بسته‌شده برای هر نوع درخواست، بلافاصله در کارت HSE اتاق فرمان مدیریتی و گزارش‌ها به‌روزرسانی می‌شود.
            </p>
          </div>
          {onChangePermits && (
            <button
              type="button"
              onClick={handleAddPermit}
              className="btn-accent inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors self-start cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              افزودن نوع پرمیت
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-right text-xs border-collapse">
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[11px]">
              <tr>
                <th className="py-2.5 px-2.5 font-semibold">نوع پرمیت</th>
                <th className="py-2.5 px-2.5 font-semibold">ماهیت درخواست و دامنه کار</th>
                <th className="py-2.5 px-2 text-center font-semibold">پرمیت فعال</th>
                <th className="py-2.5 px-2 text-center font-semibold">صادره امروز</th>
                <th className="py-2.5 px-2 text-center font-semibold">بسته‌شده / تحویل</th>
                <th className="py-2.5 px-2.5 font-semibold">توضیحات / ضوابط HSE</th>
                {onChangePermits && <th className="py-2.5 px-2 text-center font-semibold">حذف</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {permitCategories.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="p-2">
                    <input
                      type="text"
                      aria-label={`نوع پرمیت ${p.typeName}`}
                      value={p.typeName}
                      onChange={(e) => handlePatchPermit(p.id, { typeName: e.target.value })}
                      className="w-40 font-semibold rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="text"
                      aria-label={`ماهیت درخواست ${p.typeName}`}
                      value={p.nature}
                      onChange={(e) => handlePatchPermit(p.id, { nature: e.target.value })}
                      className="w-56 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                    />
                  </td>
                  <td className="p-2 text-center">
                    <input
                      type="number"
                      min={0}
                      max={500}
                      aria-label={`تعداد فعال ${p.typeName}`}
                      value={p.activeCount}
                      onChange={(e) =>
                        handlePatchPermit(p.id, {
                          activeCount: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        })
                      }
                      className="w-20 text-center font-bold rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 px-2 py-1 text-xs tabular-nums"
                    />
                  </td>
                  <td className="p-2 text-center">
                    <input
                      type="number"
                      min={0}
                      max={500}
                      aria-label={`صادره امروز ${p.typeName}`}
                      value={p.issuedToday}
                      onChange={(e) =>
                        handlePatchPermit(p.id, {
                          issuedToday: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        })
                      }
                      className="w-20 text-center font-semibold rounded border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 px-2 py-1 text-xs tabular-nums"
                    />
                  </td>
                  <td className="p-2 text-center">
                    <input
                      type="number"
                      min={0}
                      max={500}
                      aria-label={`بسته شده ${p.typeName}`}
                      value={p.closedCount}
                      onChange={(e) =>
                        handlePatchPermit(p.id, {
                          closedCount: Math.max(0, Math.round(Number(e.target.value) || 0)),
                        })
                      }
                      className="w-20 text-center rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs tabular-nums"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="text"
                      aria-label={`توضیحات ${p.typeName}`}
                      value={p.notes}
                      onChange={(e) => handlePatchPermit(p.id, { notes: e.target.value })}
                      className="w-52 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                    />
                  </td>
                  {onChangePermits && (
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeletePermit(p.id)}
                        aria-label={`حذف ${p.typeName}`}
                        className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
