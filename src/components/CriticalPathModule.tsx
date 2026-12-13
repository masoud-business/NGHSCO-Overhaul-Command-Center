import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  DailyAchievement,
  Discipline,
  GlobalFilters,
  OverhaulTask,
  PlantArea,
  TaskStatus,
} from '../types/overhaul';
import {
  AREA_LIST,
  DISCIPLINE_LABELS,
  DISCIPLINE_LIST,
  STATUS_LABELS,
  formatNumberFa,
  formatPercentFa,
  formatSignedPercentFa,
  toPersianDigits,
} from '../utils/format';

interface CriticalPathModuleProps {
  tasks: OverhaulTask[];
  achievements: DailyAchievement[];
  filters: GlobalFilters;
  currentReportDay: number;
  onUpdateTask: (taskId: string, patch: Partial<OverhaulTask>, editedFields: string[]) => void;
  onRevertTaskToMsp: (taskId: string) => void;
  onAddTask: (task: OverhaulTask) => void;
  onDeleteTask: (taskId: string) => void;
  onAddAchievement: (ach: DailyAchievement) => void;
  onDeleteAchievement: (id: string) => void;
  onOpenMspImport?: () => void;
}

const STATUS_FILTER_OPTIONS: Array<{ value: TaskStatus | 'ALL'; label: string }> = [
  { value: 'ALL', label: 'همه وضعیت‌ها' },
  { value: 'delayed', label: 'دارای تاخیر' },
  { value: 'attention', label: 'نیازمند توجه' },
  { value: 'on_track', label: 'در مسیر' },
  { value: 'completed', label: 'تکمیل‌شده' },
  { value: 'halted', label: 'متوقف' },
];

export const CriticalPathModule: React.FC<CriticalPathModuleProps> = ({
  tasks,
  achievements,
  filters,
  currentReportDay,
  onUpdateTask,
  onRevertTaskToMsp,
  onAddTask,
  onDeleteTask,
  onAddAchievement,
  onDeleteAchievement,
  onOpenMspImport,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'ALL'>('ALL');
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(50);

  // Inline editing state
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    percentComplete: string;
    actualWork: string;
    status: TaskStatus;
    responsible: string;
    delayReason: string;
    correctiveAction: string;
  } | null>(null);

  // New Task Form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [formError, setFormError] = useState('');
  const [newTask, setNewTask] = useState({
    wbs: '',
    taskName: '',
    discipline: 'Mechanical' as Discipline,
    area: 'Core' as PlantArea,
    baselineWork: '450',
    percentComplete: '0',
    plannedPercentAtDay10: '50',
    critical: true,
    responsible: '',
    delayReason: '',
    correctiveAction: '',
  });

  // New Achievement state
  const [newAchTitle, setNewAchTitle] = useState('');
  const [newAchImpact, setNewAchImpact] = useState('');
  const [newAchArea, setNewAchArea] = useState<PlantArea>('Core');
  const [newAchDisc, setNewAchDisc] = useState<Discipline>('Mechanical');
  const [achError, setAchError] = useState('');

  const totalBaselineAll = useMemo(
    () => tasks.reduce((s, t) => s + t.baselineWork, 0),
    [tasks]
  );

  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (filters.discipline !== 'ALL' && t.discipline !== filters.discipline) return false;
      if (filters.area !== 'ALL' && t.area !== filters.area) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (criticalOnly && !t.critical) return false;
      if (q) {
        const hay = `${t.wbs} ${t.taskName} ${t.responsible} ${t.delayReason} ${t.resourceNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, filters.discipline, filters.area, statusFilter, criticalOnly, searchQuery]);

  useEffect(() => {
    setPageIndex(0);
  }, [searchQuery, statusFilter, criticalOnly, filters.discipline, filters.area]);

  const totalPages = Math.max(1, Math.ceil(visibleTasks.length / pageSize));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const pagedTasks = useMemo(() => {
    const start = safePageIndex * pageSize;
    return visibleTasks.slice(start, start + pageSize);
  }, [visibleTasks, safePageIndex, pageSize]);

  const startInlineEdit = (task: OverhaulTask) => {
    setEditingTaskId(task.id);
    setEditDraft({
      percentComplete: String(task.percentComplete),
      actualWork: String(task.actualWork),
      status: task.status,
      responsible: task.responsible,
      delayReason: task.delayReason,
      correctiveAction: task.correctiveAction,
    });
  };

  const commitInlineEdit = (task: OverhaulTask) => {
    if (!editDraft) return;
    const pct = Math.max(0, Math.min(100, Number(editDraft.percentComplete)));
    const hrs = Math.max(0, Math.round(Number(editDraft.actualWork)));
    if (!Number.isFinite(pct) || !Number.isFinite(hrs)) return;

    const changed: string[] = [];
    if (pct !== task.percentComplete) changed.push('percentComplete');
    if (hrs !== task.actualWork) changed.push('actualWork');
    if (editDraft.status !== task.status) changed.push('status');
    if (editDraft.responsible !== task.responsible) changed.push('responsible');
    if (editDraft.delayReason !== task.delayReason) changed.push('delayReason');
    if (editDraft.correctiveAction !== task.correctiveAction) changed.push('correctiveAction');

    onUpdateTask(
      task.id,
      {
        percentComplete: Math.round(pct * 10) / 10,
        actualWork: hrs,
        status: editDraft.status,
        responsible: editDraft.responsible.trim() || task.responsible,
        delayReason: editDraft.delayReason.trim() || '—',
        correctiveAction: editDraft.correctiveAction.trim() || '—',
      },
      changed
    );
    setEditingTaskId(null);
    setEditDraft(null);
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newTask.taskName.trim();
    const baseWork = Number(newTask.baselineWork);
    const pct = Number(newTask.percentComplete);
    const planPct = Number(newTask.plannedPercentAtDay10);

    if (!trimmedName) {
      setFormError('نام فعالیت الزامی است.');
      return;
    }
    if (!Number.isFinite(baseWork) || baseWork <= 0) {
      setFormError('نفر-ساعت مبنا باید عددی بزرگ‌تر از صفر باشد.');
      return;
    }
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      setFormError('درصد پیشرفت واقعی باید بین ۰ تا ۱۰۰ باشد.');
      return;
    }

    setFormError('');
    const variance = pct - planPct;
    const status: TaskStatus =
      pct >= 100 ? 'completed' : variance <= -6 ? 'delayed' : variance <= -2 ? 'attention' : 'on_track';

    const created: OverhaulTask = {
      id: `USR-${Date.now()}`,
      wbs: newTask.wbs.trim() || `4.${tasks.length + 1}`,
      taskName: trimmedName,
      discipline: newTask.discipline,
      area: newTask.area,
      baselineWork: Math.round(baseWork),
      actualWork: Math.round((baseWork * pct) / 100),
      percentComplete: Math.round(pct * 10) / 10,
      plannedPercentAtDay10: Math.max(0, Math.min(100, Math.round(planPct * 10) / 10)),
      startDay: 1,
      finishDay: 16,
      startDateStr: '1405/10/01',
      finishDateStr: '1405/10/16',
      critical: newTask.critical,
      status,
      responsible: newTask.responsible.trim() || 'سرپرست اجرایی',
      resourceNames: 'ثبت دستی در داشبورد',
      delayReason: newTask.delayReason.trim() || '—',
      correctiveAction: newTask.correctiveAction.trim() || 'پایش روزانه',
      isManualOverride: true,
      overriddenFields: ['createdManually'],
    };

    onAddTask(created);
    setShowAddForm(false);
    setNewTask({
      wbs: '',
      taskName: '',
      discipline: 'Mechanical',
      area: 'Core',
      baselineWork: '450',
      percentComplete: '0',
      plannedPercentAtDay10: '50',
      critical: true,
      responsible: '',
      delayReason: '',
      correctiveAction: '',
    });
  };

  const handleAddAchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAchTitle.trim()) {
      setAchError('عنوان دستاورد فنی را وارد کنید.');
      return;
    }
    setAchError('');
    onAddAchievement({
      id: `ACH-${Date.now()}`,
      day: currentReportDay,
      area: newAchArea,
      discipline: newAchDisc,
      title: newAchTitle.trim(),
      impactNote: newAchImpact.trim() || 'ثبت در گزارش روزانه اورهال',
    });
    setNewAchTitle('');
    setNewAchImpact('');
  };

  return (
    <div className="space-y-6">
      {/* Main Critical Path & Editable MSP Tasks Section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              جدول جامع فعالیت‌های MSP، مسیر بحرانی و ویرایش دستی (Manual Override)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              هر فعالیت واردشده از MS Project قابل ویرایش مستقیم است؛ سلول‌های اصلاح‌شده با نشانگر «ویرایش دستی» مشخص و قابل بازگردانی به مقدار اصلی MSP هستند
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
            {onOpenMspImport && (
              <button
                type="button"
                onClick={onOpenMspImport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-4 h-4" aria-hidden="true" />
                بارگذاری XML / اکسل MSP
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              افزودن فعالیت کلیدی جدید
            </button>
          </div>
        </div>

        {/* Add Task Inline Form */}
        {showAddForm && (
          <form
            onSubmit={handleCreateTask}
            className="mb-6 p-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ثبت فعالیت کلیدی یا بسته کاری جدید
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                aria-label="بستن فرم افزودن فعالیت"
                className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {formError && (
              <div role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label htmlFor="new-task-wbs" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  کد WBS
                </label>
                <input
                  id="new-task-wbs"
                  type="text"
                  value={newTask.wbs}
                  onChange={(e) => setNewTask({ ...newTask, wbs: e.target.value })}
                  placeholder="مثلاً 1.1.7"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
              <div className="md:col-span-3">
                <label htmlFor="new-task-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  شرح فعالیت کلیدی *
                </label>
                <input
                  id="new-task-name"
                  type="text"
                  value={newTask.taskName}
                  onChange={(e) => setNewTask({ ...newTask, taskName: e.target.value })}
                  placeholder="مثلاً تعویض شیر اضطراری خط گاز ریفرمر"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="new-task-disc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  گرایش تخصصی
                </label>
                <select
                  id="new-task-disc"
                  value={newTask.discipline}
                  onChange={(e) => setNewTask({ ...newTask, discipline: e.target.value as Discipline })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  {DISCIPLINE_LIST.map((d) => (
                    <option key={d} value={d}>
                      {DISCIPLINE_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-task-area" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  ناحیه کارخانه
                </label>
                <select
                  id="new-task-area"
                  value={newTask.area}
                  onChange={(e) => setNewTask({ ...newTask, area: e.target.value as PlantArea })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  {AREA_LIST.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="new-task-work" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  نفر-ساعت مبنا *
                </label>
                <input
                  id="new-task-work"
                  type="number"
                  min={1}
                  value={newTask.baselineWork}
                  onChange={(e) => setNewTask({ ...newTask, baselineWork: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="new-task-pct" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  پیشرفت واقعی (%)
                </label>
                <input
                  id="new-task-pct"
                  type="number"
                  min={0}
                  max={100}
                  value={newTask.percentComplete}
                  onChange={(e) => setNewTask({ ...newTask, percentComplete: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="new-task-plan-pct" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  پیشرفت برنامه‌ای مبنا (%)
                </label>
                <input
                  id="new-task-plan-pct"
                  type="number"
                  min={0}
                  max={100}
                  value={newTask.plannedPercentAtDay10}
                  onChange={(e) => setNewTask({ ...newTask, plannedPercentAtDay10: e.target.value })}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="new-task-resp" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  مسئول پیگیری
                </label>
                <input
                  id="new-task-resp"
                  type="text"
                  value={newTask.responsible}
                  onChange={(e) => setNewTask({ ...newTask, responsible: e.target.value })}
                  placeholder="نام مسئول اجرایی"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
              <div className="md:col-span-2">
                <label htmlFor="new-task-action" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  اقدام جبرانی / توضیحات اجرایی
                </label>
                <input
                  id="new-task-action"
                  type="text"
                  value={newTask.correctiveAction}
                  onChange={(e) => setNewTask({ ...newTask, correctiveAction: e.target.value })}
                  placeholder="اقدام اصلاحی یا وضعیت اجرا"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer pb-2">
                  <input
                    type="checkbox"
                    checked={newTask.critical}
                    onChange={(e) => setNewTask({ ...newTask, critical: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  فعالیت در مسیر بحرانی است
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
              >
                ذخیره فعالیت در برنامه
              </button>
            </div>
          </form>
        )}

        {/* Search & Status Filter Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="جستجو در فعالیت‌ها، کد WBS، مسئول یا دلیل تاخیر"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو بر اساس نام فعالیت، کد WBS، مسئول یا علت تاخیر..."
              className="w-full pr-9 pl-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatusFilter(opt.value)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === opt.value
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setCriticalOnly((prev) => !prev)}
              aria-pressed={criticalOnly}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                criticalOnly
                  ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                  : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              فقط مسیر بحرانی
            </button>
          </div>
        </div>

        {/* High-Density Editable Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pl-3 font-medium">فعالیت و کد WBS</th>
                <th className="py-2.5 px-2 font-medium text-center">وزن (نفر-ساعت)</th>
                <th className="py-2.5 px-2 font-medium text-center w-40">نوار پیشرفت (واقعی / برنامه)</th>
                <th className="py-2.5 px-2 font-medium text-center">انحراف</th>
                <th className="py-2.5 px-2 font-medium text-center">وضعیت</th>
                <th className="py-2.5 px-2 font-medium">مسئول و اقدام جبرانی</th>
                <th className="py-2.5 pr-2 font-medium text-center">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {visibleTasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    هیچ فعالیتی با فیلترهای انتخاب‌شده یافت نشد. فیلتر جستجو یا وضعیت را تغییر دهید.
                  </td>
                </tr>
              ) : (
                pagedTasks.map((t) => {
                  const isEditing = editingTaskId === t.id && editDraft !== null;
                  const variance = Math.round((t.percentComplete - t.plannedPercentAtDay10) * 10) / 10;
                  const weightPct =
                    totalBaselineAll > 0 ? Math.round((t.baselineWork * 1000) / totalBaselineAll) / 10 : 0;

                  return (
                    <tr
                      key={t.id}
                      className={`align-top transition-colors ${
                        t.isManualOverride
                          ? 'bg-amber-50/45 dark:bg-amber-950/15'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-3 pl-3 max-w-xs">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                          {t.taskName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>WBS {toPersianDigits(t.wbs)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{DISCIPLINE_LABELS[t.discipline]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{t.area}</span>
                          {t.critical && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-rose-700 dark:text-rose-400">
                                مسیر بحرانی
                              </span>
                            </>
                          )}
                          {t.isManualOverride && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                data-testid={`manual-override-flag-${t.id}`}
                                className="font-bold text-amber-700 dark:text-amber-400"
                              >
                                ویرایش دستی
                              </span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-2 text-center tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatNumberFa(t.baselineWork)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          وزن {formatPercentFa(weightPct, 1)}
                        </div>
                        {isEditing ? (
                          <div className="mt-1">
                            <input
                              type="number"
                              aria-label={`نفر-ساعت واقعی ${t.taskName}`}
                              value={editDraft.actualWork}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, actualWork: e.target.value })
                              }
                              className="w-20 px-1.5 py-1 text-center text-xs rounded border border-blue-500 bg-white dark:bg-slate-900 tabular-nums"
                            />
                          </div>
                        ) : (
                          <div className="text-[11px] text-blue-700 dark:text-blue-400 mt-0.5">
                            واقعی: {formatNumberFa(t.actualWork)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-2 text-center tabular-nums">
                        {isEditing ? (
                          <div className="flex flex-col items-center gap-1">
                            <label className="text-[10px] text-slate-500">درصد واقعی (%)</label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.5}
                              aria-label={`درصد پیشرفت ${t.taskName}`}
                              value={editDraft.percentComplete}
                              onChange={(e) => {
                                const val = e.target.value;
                                const num = Number(val);
                                const syncedActual = Number.isFinite(num)
                                  ? String(Math.round((t.baselineWork * Math.max(0, Math.min(100, num))) / 100))
                                  : editDraft.actualWork;
                                setEditDraft({
                                  ...editDraft,
                                  percentComplete: val,
                                  actualWork: syncedActual,
                                });
                              }}
                              className="w-20 px-2 py-1 text-center text-xs font-bold rounded border border-blue-500 bg-white dark:bg-slate-900"
                            />
                          </div>
                        ) : (
                          <div>
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="font-bold text-slate-900 dark:text-white">
                                {formatPercentFa(t.percentComplete, 1)}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                برنامه {formatPercentFa(t.plannedPercentAtDay10, 0)}
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 relative overflow-hidden">
                              <div
                                className={`h-full ${
                                  variance < -5
                                    ? 'bg-rose-600'
                                    : variance < -2
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-600'
                                }`}
                                style={{ width: `${Math.min(100, t.percentComplete)}%` }}
                              />
                              <div
                                className="absolute top-0 bottom-0 w-0.5 bg-slate-900 dark:bg-white"
                                style={{ right: `${Math.min(100, t.plannedPercentAtDay10)}%` }}
                              />
                            </div>
                            {t.isManualOverride && t.mspOriginal && (
                              <div className="text-[10px] text-amber-700 dark:text-amber-400 mt-1">
                                مقدار اصلی MSP: {formatPercentFa(t.mspOriginal.percentComplete, 1)}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td
                        className={`py-3 px-2 text-center tabular-nums font-bold whitespace-nowrap ${
                          variance < -5
                            ? 'text-rose-600 dark:text-rose-400'
                            : variance < -2
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {formatSignedPercentFa(variance, 1)}
                      </td>

                      <td className="py-3 px-2 text-center whitespace-nowrap">
                        {isEditing ? (
                          <select
                            aria-label={`وضعیت ${t.taskName}`}
                            value={editDraft.status}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, status: e.target.value as TaskStatus })
                            }
                            className="px-2 py-1 text-xs rounded border border-blue-500 bg-white dark:bg-slate-900"
                          >
                            {(Object.keys(STATUS_LABELS) as TaskStatus[]).map((st) => (
                              <option key={st} value={st}>
                                {STATUS_LABELS[st]}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`font-semibold ${
                              t.status === 'delayed' || t.status === 'halted'
                                ? 'text-rose-700 dark:text-rose-400'
                                : t.status === 'attention'
                                ? 'text-amber-700 dark:text-amber-400'
                                : t.status === 'completed'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-blue-700 dark:text-blue-400'
                            }`}
                          >
                            {STATUS_LABELS[t.status]}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-2 max-w-sm">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              aria-label="مسئول پیگیری"
                              value={editDraft.responsible}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, responsible: e.target.value })
                              }
                              placeholder="مسئول پیگیری"
                              className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                            <input
                              type="text"
                              aria-label="دلیل تاخیر"
                              value={editDraft.delayReason}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, delayReason: e.target.value })
                              }
                              placeholder="دلیل تاخیر"
                              className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                            <input
                              type="text"
                              aria-label="اقدام جبرانی"
                              value={editDraft.correctiveAction}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, correctiveAction: e.target.value })
                              }
                              placeholder="اقدام جبرانی"
                              className="w-full px-2 py-1 text-xs rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                        ) : (
                          <div className="space-y-0.5 leading-relaxed">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {t.responsible}
                            </div>
                            {t.delayReason && t.delayReason !== '—' && (
                              <div className="text-[11px] text-rose-700 dark:text-rose-400">
                                علت تاخیر: {t.delayReason}
                              </div>
                            )}
                            <div className="text-[11px] text-slate-600 dark:text-slate-400">
                              اقدام: {t.correctiveAction}
                            </div>
                          </div>
                        )}
                      </td>

                      <td className="py-3 pr-2 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                onClick={() => commitInlineEdit(t)}
                                aria-label={`ذخیره ویرایش ${t.taskName}`}
                                className="p-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                title="ذخیره ویرایش دستی"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTaskId(null);
                                  setEditDraft(null);
                                }}
                                aria-label={`انصراف از ویرایش ${t.taskName}`}
                                className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                                title="انصراف"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => startInlineEdit(t)}
                                aria-label={`ویرایش دستی ${t.taskName}`}
                                className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                title="ویرایش دستی ردیف"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              {t.isManualOverride && t.mspOriginal && (
                                <button
                                  type="button"
                                  onClick={() => onRevertTaskToMsp(t.id)}
                                  aria-label={`بازگردانی ${t.taskName} به مقدار MSP`}
                                  className="p-1.5 rounded-md text-amber-700 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-950/40 cursor-pointer"
                                  title="بازگردانی به مقدار اصلی MSP"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDeleteTask(t.id)}
                                aria-label={`حذف فعالیت ${t.taskName}`}
                                className="p-1.5 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                title="حذف فعالیت"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        {visibleTasks.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-slate-600 dark:text-slate-400 tabular-nums">
              نمایش ردیف{' '}
              <strong>{formatNumberFa(safePageIndex * pageSize + 1)}</strong> تا{' '}
              <strong>
                {formatNumberFa(Math.min((safePageIndex + 1) * pageSize, visibleTasks.length))}
              </strong>{' '}
              از مجموع <strong>{formatNumberFa(visibleTasks.length)}</strong> فعالیت
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                <span>تعداد در صفحه:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPageIndex(0);
                  }}
                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value={25}>۲۵</option>
                  <option value={50}>۵۰</option>
                  <option value={100}>۱۰۰</option>
                  <option value={250}>۲۵۰</option>
                </select>
              </label>

              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePageIndex === 0}
                  onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  قبلی
                </button>
                <span className="px-2 tabular-nums text-slate-700 dark:text-slate-300">
                  صفحه {formatNumberFa(safePageIndex + 1)} از {formatNumberFa(totalPages)}
                </span>
                <button
                  type="button"
                  disabled={safePageIndex >= totalPages - 1}
                  onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  بعدی
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Daily Technical Achievements (آیتم‌های مهم) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
          دستاوردهای فنی روزانه و آیتم‌های مهم اجراشده
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          ثبت فعالیت‌های شاخص تکمیل‌شده جهت درج در گزارش روزانه مدیرعامل (معادل شیت آیتم‌های مهم)
        </p>

        <form onSubmit={handleAddAchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 mb-5">
          <input
            type="text"
            aria-label="عنوان دستاورد فنی روزانه"
            value={newAchTitle}
            onChange={(e) => setNewAchTitle(e.target.value)}
            placeholder="شرح دستاورد فنی جدید (مثلاً تکمیل تست هیدرواستاتیک باندل B رکوپراتور)..."
            className="md:col-span-5 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
          <input
            type="text"
            aria-label="اثر فنی یا زمانی دستاورد"
            value={newAchImpact}
            onChange={(e) => setNewAchImpact(e.target.value)}
            placeholder="اثر زمانی / فنی (اختیاری)"
            className="md:col-span-3 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          />
          <select
            aria-label="ناحیه دستاورد"
            value={newAchArea}
            onChange={(e) => setNewAchArea(e.target.value as PlantArea)}
            className="md:col-span-1 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {AREA_LIST.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select
            aria-label="گرایش دستاورد"
            value={newAchDisc}
            onChange={(e) => setNewAchDisc(e.target.value as Discipline)}
            className="md:col-span-1 px-2 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
          >
            {DISCIPLINE_LIST.map((d) => (
              <option key={d} value={d}>
                {DISCIPLINE_LABELS[d]}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="md:col-span-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-700 text-white hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap cursor-pointer"
          >
            ثبت دستاورد
          </button>
        </form>
        {achError && <p className="text-xs text-rose-600 mb-3">{achError}</p>}

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {achievements.map((ach) => (
            <div key={ach.id} className="py-3 flex items-start justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {ach.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  روز {toPersianDigits(ach.day)} · ناحیه {ach.area} · {DISCIPLINE_LABELS[ach.discipline]} — {ach.impactNote}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDeleteAchievement(ach.id)}
                aria-label={`حذف دستاورد ${ach.title}`}
                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
