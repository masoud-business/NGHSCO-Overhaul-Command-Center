import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Rocket,
  Save,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import type {
  DailyProgressRecord,
  OverhaulProjectState,
  SupervisorProfile,
} from '../types/overhaul';
import {
  downloadMasterRawInputTemplate,
  importMasterRawInputWorkbook,
} from '../utils/rawTemplateWorkbook';
import { formatNumberFa, toPersianDigits } from '../utils/format';
import {
  translateDisciplineAny,
  translateShiftName,
  translateWeatherText,
  useI18n,
} from '../utils/i18n';
import { BrandLogo } from './BrandLogo';

interface ProjectSetupHubProps {
  state: OverhaulProjectState;
  onUpdateProjectMeta: (patch: Partial<OverhaulProjectState>) => void;
  onUpdateSupervisors: (supervisors: SupervisorProfile[]) => void;
  onUpdateDailyProgress: (rows: DailyProgressRecord[]) => void;
  onApplyDualStartDates?: (chartStartJalali: string, baselineStartJalali: string) => void;
  onApplyImportedWorkbook: (nextState: OverhaulProjectState) => void;
  onOpenFreshBaselineModal: () => void;
  onNotify: (msg: string) => void;
}

const TEMPLATE_SHEETS_INFO = [
  {
    name: '01_مشخصات_پروژه',
    nameEn: '01_Project_Profile',
    desc: 'نام پروژه، واحد، تاریخ شروع، مدت کل، مدیر اورهال، برنامه‌ریزی و HSE',
    descEn: 'Project name, plant unit, start date, duration, Overhaul/Planning/HSE leads',
  },
  {
    name: '02_ناظران_و_تیم_اجرایی',
    nameEn: '02_Supervisors_Roster',
    desc: 'نام ناظران اجرایی، سمت، گرایش، ناحیه، شیفت کاری و تماس',
    descEn: 'Site supervisors, role titles, disciplines, areas, work shifts & contacts',
  },
  {
    name: '03_پیمانکاران_و_نفرات',
    nameEn: '03_Contractors_Manpower',
    desc: 'لیست پیمانکاران و واحدهای سازمانی همراه با نفرات برنامه‌ای و واقعی',
    descEn: 'Contractors & internal units with planned and actual daily headcount',
  },
  {
    name: '04_فعالیتهای_MSP_Baseline',
    nameEn: '04_MSP_Baseline_Tasks',
    desc: 'فعالیت‌های WBS، نفر-ساعت مبنا، شروع/پایان و مسیر بحرانی',
    descEn: 'WBS tasks, baseline work hours, start/finish dates & critical path flags',
  },
  {
    name: '05_شیت_Data_روزانه',
    nameEn: '05_Daily_Data_Sheet',
    desc: 'مقادیر روزانه شیت Data (اختیاری — در صورت خالی بودن خودکار ساخته می‌شود)',
    descEn: 'Daily Data Sheet rows (optional — auto-generated if left blank)',
  },
  {
    name: '06_مراحل_هماهنگی_PERED',
    nameEn: '06_PERED_Coordination',
    desc: 'گیت‌های تحویل بین‌واحدی، آمادگی MC، PTW و مسئول هر گیت',
    descEn: 'Inter-unit MC handoff gates, PTW readiness & gate coordinators',
  },
];

export const ProjectSetupHub: React.FC<ProjectSetupHubProps> = ({
  state,
  onUpdateProjectMeta,
  onUpdateSupervisors,
  onUpdateDailyProgress,
  onApplyDualStartDates,
  onApplyImportedWorkbook,
  onOpenFreshBaselineModal,
  onNotify,
}) => {
  const { lang, isEn, tr } = useI18n();
  const templateUploadRef = useRef<HTMLInputElement>(null);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [importingTemplate, setImportingTemplate] = useState(false);
  const [zeroActualsOnTemplate, setZeroActualsOnTemplate] = useState(false);

  // Editable project meta draft
  const [metaDraft, setMetaDraft] = useState({
    projectName: state.projectName,
    plantUnit: state.plantUnit,
    overhaulCycle: state.overhaulCycle,
    chartStartDateJalali: state.chartStartDateJalali ?? state.startDateJalali,
    startDateJalali: state.startDateJalali,
    totalDurationDays: state.totalDurationDays,
    currentReportDay: state.currentReportDay,
    overhaulManager: state.overhaulManager,
    planningLead: state.planningLead,
    hseLead: state.hseLead,
    executiveSummaryNote: state.executiveSummaryNote,
  });

  useEffect(() => {
    setMetaDraft({
      projectName: state.projectName,
      plantUnit: state.plantUnit,
      overhaulCycle: state.overhaulCycle,
      chartStartDateJalali: state.chartStartDateJalali ?? state.startDateJalali,
      startDateJalali: state.startDateJalali,
      totalDurationDays: state.totalDurationDays,
      currentReportDay: state.currentReportDay,
      overhaulManager: state.overhaulManager,
      planningLead: state.planningLead,
      hseLead: state.hseLead,
      executiveSummaryNote: state.executiveSummaryNote,
    });
  }, [
    state.projectName,
    state.plantUnit,
    state.overhaulCycle,
    state.chartStartDateJalali,
    state.startDateJalali,
    state.totalDurationDays,
    state.currentReportDay,
    state.overhaulManager,
    state.planningLead,
    state.hseLead,
    state.executiveSummaryNote,
  ]);

  // New supervisor inline form
  const [newSup, setNewSup] = useState<Omit<SupervisorProfile, 'id'>>({
    code: `OVR-${String((state.supervisors?.length ?? 0) + 1).padStart(2, '0')}`,
    fullName: '',
    roleTitle: '',
    discipline: 'Mechanical',
    area: 'Core',
    shift: 'روزکار',
    phone: '',
    notes: '',
  });

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    try {
      const fn = await downloadMasterRawInputTemplate(state);
      onNotify(
        tr(
          `فایل خام استاندارد ۶ شیتی (${fn}) دانلود شد. پس از تکمیل سلول‌های آبی آن را بارگذاری کنید.`,
          `6-sheet Master Input Template (${fn}) downloaded. Fill blue cells and upload it back.`
        )
      );
    } catch {
      onNotify(tr('خطا در تولید فایل خام استاندارد.', 'Error generating master input template.'));
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleUploadTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingTemplate(true);
    try {
      const result = await importMasterRawInputWorkbook(file, state, zeroActualsOnTemplate);
      onApplyImportedWorkbook(result.nextState);
      const { summary } = result;
      onNotify(
        tr(
          `فایل خام «${file.name}» اعمال شد: ${formatNumberFa(summary.supervisorsCount)} ناظر، ${formatNumberFa(summary.contractorsCount)} پیمانکار، ${formatNumberFa(summary.tasksCount)} فعالیت Baseline.`,
          `Master workbook "${file.name}" applied: ${formatNumberFa(summary.supervisorsCount)} supervisors, ${formatNumberFa(summary.contractorsCount)} contractors, ${formatNumberFa(summary.tasksCount)} baseline tasks.`
        )
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? tr(`خطا در خواندن فایل خام: ${err.message}`, `Error reading master workbook: ${err.message}`)
          : tr('فایل اکسل انتخاب‌شده ساختار استاندارد فایل خام را ندارد.', 'Selected Excel file does not match the Master Template structure.')
      );
    } finally {
      setImportingTemplate(false);
      if (templateUploadRef.current) templateUploadRef.current.value = '';
    }
  };

  const handleSaveMeta = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProjectMeta({
      ...metaDraft,
      totalDurationDays: Math.max(1, Math.min(60, Number(metaDraft.totalDurationDays) || 18)),
      currentReportDay: Math.max(
        1,
        Math.min(Number(metaDraft.totalDurationDays) || 18, Number(metaDraft.currentReportDay) || 1)
      ),
    });
    onNotify(tr('مشخصات کلان پروژه، اسامی مدیران و یادداشت مدیریتی با موفقیت ذخیره شد.', 'Project metadata, leads, and executive brief saved successfully.'));
  };

  const handleAddSupervisor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSup.fullName.trim()) return;
    const item: SupervisorProfile = {
      ...newSup,
      id: `SUP-${Date.now()}`,
      fullName: newSup.fullName.trim(),
      roleTitle: newSup.roleTitle.trim() || tr('ناظر اجرایی', 'Site Supervisor'),
    };
    onUpdateSupervisors([...state.supervisors, item]);
    setNewSup({
      code: `OVR-${String(state.supervisors.length + 2).padStart(2, '0')}`,
      fullName: '',
      roleTitle: '',
      discipline: 'Mechanical',
      area: 'Core',
      shift: 'روزکار',
      phone: '',
      notes: '',
    });
    onNotify(tr(`ناظر جدید «${item.fullName}» به فهرست تیم اجرایی اضافه شد.`, `Supervisor "${item.fullName}" added to roster.`));
  };

  const handlePatchSupervisor = (id: string, patch: Partial<SupervisorProfile>) => {
    onUpdateSupervisors(
      state.supervisors.map((s) => (s.id === id ? { ...s, ...patch } : s))
    );
  };

  const handleDeleteSupervisor = (id: string) => {
    onUpdateSupervisors(state.supervisors.filter((s) => s.id !== id));
    onNotify(tr('ردیف ناظر از لیست حذف شد.', 'Supervisor entry removed.'));
  };

  const handlePatchDailyRow = (day: number, patch: Partial<DailyProgressRecord>) => {
    onUpdateDailyProgress(
      state.dailyProgress.map((r) => (r.day === day ? { ...r, ...patch } : r))
    );
  };

  return (
    <div className="space-y-6">
      {/* Row 1: MSP Baseline Fresh Start + Standardized 6-Sheet Raw Master Input Template */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Card A: MSP Baseline Fresh Start */}
        <section className="lg:col-span-5 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Rocket className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {tr('آپلود فایل MSP Baseline و شروع همه‌چیز از ابتدا', 'Upload MSP Baseline & Start Fresh Project')}
                </h2>
              </div>
              <BrandLogo framed imgClassName="h-7 w-auto object-contain" />
            </div>
            <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
              {tr(
                'فایل برنامه مبنای MS Project (.xlsx / .csv / .xml) را بارگذاری کنید تا کل ساختار پروژه، منحنی S مبنا، شیت Data برنامه‌ای و مراحل هماهنگی به‌صورت یکپارچه و تمیز از روز ۱ (یا با درصد پیشرفت فعلی فایل) بازسازی شود.',
                'Upload your MS Project baseline (.xlsx / .csv / .xml) to rebuild the WBS, Baseline S-Curve, Data Sheet plan, and coordination gates cleanly from Day 1 (or keep file progress).'
              )}
            </p>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3 text-[11px] space-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
              <div>
                <strong>{tr('فایل مبنای فعلی:', 'Current Baseline File:')}</strong> {state.mspFileName}
              </div>
              <div>
                <strong>{tr('آخرین همگام‌سازی:', 'Last Sync:')}</strong> {state.lastMspSyncAt}
              </div>
              <div>
                <strong>{tr('تعداد بسته‌های کاری WBS:', 'WBS Work Packages:')}</strong> {formatNumberFa(state.tasks.length)} {tr('فعالیت', 'tasks')}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenFreshBaselineModal}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {tr('آپلود MSP Baseline و شروع پروژه جدید از صفر', 'Upload MSP Baseline & Re-initialize Project')}
          </button>
        </section>

        {/* Card B: Raw Master Input Template (.xlsx) Download & Upload */}
        <section className="lg:col-span-7 rounded-xl border border-blue-200 dark:border-blue-900/70 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {tr('فایل خام استاندارد ورود کلیه متغیرهای پروژه (Master Input Template)', 'Standard 6-Sheet Master Input Template (.xlsx)')}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {tr(
                  'فایل اکسل ۶ شیتی زیر را دانلود کنید، متغیرهای خود (مشخصات، ناظران، پیمانکاران، نفرات و فعالیت‌های Baseline) را در سلول‌های آبی وارد کرده و مجدداً همین‌جا بارگذاری نمایید.',
                  'Download the 6-sheet Excel template below, enter project variables (profile, supervisors, contractors, headcount & Baseline tasks) into blue cells, and upload it back.'
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-[11px]">
            {TEMPLATE_SHEETS_INFO.map((sh) => (
              <div
                key={sh.name}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-2.5"
              >
                <div className="font-bold text-blue-800 dark:text-blue-300 text-[11px] tracking-tight">
                  {isEn ? sh.nameEn : sh.name}
                </div>
                <div className="text-slate-600 dark:text-slate-400 mt-1 leading-4">
                  {isEn ? sh.descEn : sh.desc}
                </div>
              </div>
            ))}
          </div>

          <input
            ref={templateUploadRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleUploadTemplate}
            className="hidden"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={zeroActualsOnTemplate}
                onChange={(e) => setZeroActualsOnTemplate(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>{tr('هنگام بارگذاری فایل خام، مقادیر واقعی را صفر کن (شروع از روز ۱)', 'Zero out actuals upon upload (clean Day 1 start)')}</span>
            </label>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={downloadingTemplate}
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white cursor-pointer"
              >
                {downloadingTemplate ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                {tr('دانلود فایل خام استاندارد (.xlsx)', 'Download Master Template (.xlsx)')}
              </button>
              <button
                type="button"
                disabled={importingTemplate}
                onClick={() => templateUploadRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950/70 cursor-pointer"
              >
                {importingTemplate ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {tr('بارگذاری و اعمال فایل تکمیل‌شده', 'Upload & Apply Completed Workbook')}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Project Metadata & Leadership Manual Editor */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <form onSubmit={handleSaveMeta} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {tr('ویرایش دستی مشخصات کلان پروژه، ستاد مدیریت و یادداشت گزارش مدیرعامل', 'Edit Project Metadata, Leadership Roster & CEO Summary Note')}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {tr(
                  'تمامی تغییرات بلافاصله در سربرگ داشبورد، گزارش PDF و فایل اکسل ۳ لایه اعمال می‌شوند',
                  'All updates immediately sync with the header, PDF reports, and 3-layer Excel workbook'
                )}
              </p>
            </div>
            <button
              type="submit"
              className="btn-accent inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {tr('ذخیره مشخصات پروژه', 'Save Project Profile')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('نام پروژه اورهال', 'Overhaul Project Name')}
              </label>
              <input
                type="text"
                value={metaDraft.projectName}
                onChange={(e) => setMetaDraft((d) => ({ ...d, projectName: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('واحد صنعتی / مجتمع', 'Plant Unit / Complex')}
              </label>
              <input
                type="text"
                value={metaDraft.plantUnit}
                onChange={(e) => setMetaDraft((d) => ({ ...d, plantUnit: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('شروع نمودارها / شروع زودتر (شمسی)', 'Chart Start / Early Mobilization (Jalali)')}
              </label>
              <input
                type="text"
                value={metaDraft.chartStartDateJalali}
                onChange={(e) =>
                  setMetaDraft((d) => ({ ...d, chartStartDateJalali: e.target.value }))
                }
                placeholder="1405/09/18"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('شروع رسمی برنامه مبنا (Baseline)', 'Official Baseline Start Date')}
              </label>
              <input
                type="text"
                value={metaDraft.startDateJalali}
                onChange={(e) => setMetaDraft((d) => ({ ...d, startDateJalali: e.target.value }))}
                placeholder="1405/09/20"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('مدت کل برنامه (روز)', 'Total Duration (Days)')}
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={metaDraft.totalDurationDays}
                onChange={(e) =>
                  setMetaDraft((d) => ({ ...d, totalDurationDays: Number(e.target.value) || 18 }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('روز جاری گزارش', 'Current Report Day')}
              </label>
              <input
                type="number"
                min={1}
                max={metaDraft.totalDurationDays}
                value={metaDraft.currentReportDay}
                onChange={(e) =>
                  setMetaDraft((d) => ({ ...d, currentReportDay: Number(e.target.value) || 1 }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('مدیر تعمیرات اساسی (Overhaul Manager)', 'Overhaul Manager')}
              </label>
              <input
                type="text"
                value={metaDraft.overhaulManager}
                onChange={(e) => setMetaDraft((d) => ({ ...d, overhaulManager: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('رئیس برنامه‌ریزی و کنترل پروژه', 'Planning & Project Control Lead')}
              </label>
              <input
                type="text"
                value={metaDraft.planningLead}
                onChange={(e) => setMetaDraft((d) => ({ ...d, planningLead: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {tr('رئیس ایمنی و HSE اورهال', 'Overhaul HSE Lead')}
              </label>
              <input
                type="text"
                value={metaDraft.hseLead}
                onChange={(e) => setMetaDraft((d) => ({ ...d, hseLead: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {tr(
                'یادداشت خلاصه مدیریتی (درج در صفحه اول گزارش PDF و شیت داشبورد اکسل)',
                'Executive Summary Note (Included in PDF Front Page & Excel Dashboard Sheet)'
              )}
            </label>
            <textarea
              rows={2}
              value={metaDraft.executiveSummaryNote}
              onChange={(e) =>
                setMetaDraft((d) => ({ ...d, executiveSummaryNote: e.target.value }))
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs leading-6"
            />
          </div>

          {onApplyDualStartDates && (
            <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <span className="text-slate-700 dark:text-slate-300">
                {tr(
                  'در صورت شروع زودتر اجرا نسبت به Baseline (مثلاً ۱۸ آذر پیش از ۲۰ آذر)، این دکمه روزهای پیش‌شروع را با برنامه مبنای ۰٪ به ابتدای تمام نمودارها و جدول اضافه می‌کند.',
                  'If mobilization starts earlier than the Baseline (e.g., Azar 18 prior to Azar 20), prepend zero-baseline pre-start days across all charts and tables.'
                )}
              </span>
              <button
                type="button"
                onClick={() =>
                  onApplyDualStartDates(metaDraft.chartStartDateJalali, metaDraft.startDateJalali)
                }
                className="px-3.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tr('اعمال بازه پیش‌شروع بر نمودارها و جدول', 'Apply Pre-Start Span to Charts & Tables')}
              </button>
            </div>
          )}
        </form>
      </section>

      {/* Row 3: Editable Executive Supervisors & Inspectors Roster */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {tr(
                  `مدیریت و ویرایش دستی ناظران اجرایی، مسئولین گرایش‌ها و تیم ستاد (${formatNumberFa(state.supervisors.length)} نفر)`,
                  `Executive Supervisors, Discipline Leads & HQ Roster (${formatNumberFa(state.supervisors.length)} personnel)`
                )}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tr(
                  'تمام فیلدها به‌صورت مستقیم قابل ویرایش هستند و در شیت «ناظران_و_تیم_اجرایی» فایل اکسل نیز خروجی گرفته می‌شوند',
                  'All cells are inline-editable and automatically exported to the Supervisors Excel sheet'
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Inline Add Supervisor Form */}
        <form
          onSubmit={handleAddSupervisor}
          className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs"
        >
          <input
            type="text"
            placeholder={tr('کد (OVR-09)', 'Code (OVR-09)')}
            value={newSup.code}
            onChange={(e) => setNewSup((s) => ({ ...s, code: e.target.value }))}
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
          />
          <input
            type="text"
            required
            placeholder={tr('نام و نام خانوادگی *', 'Full Name *')}
            value={newSup.fullName}
            onChange={(e) => setNewSup((s) => ({ ...s, fullName: e.target.value }))}
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
          />
          <input
            type="text"
            placeholder={tr('سمت / حوزه نظارت', 'Role / Inspection Scope')}
            value={newSup.roleTitle}
            onChange={(e) => setNewSup((s) => ({ ...s, roleTitle: e.target.value }))}
            className="col-span-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
          />
          <select
            value={newSup.discipline}
            onChange={(e) =>
              setNewSup((s) => ({
                ...s,
                discipline: e.target.value as SupervisorProfile['discipline'],
              }))
            }
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
          >
            <option value="Mechanical">{translateDisciplineAny('Mechanical', lang)}</option>
            <option value="Electrical">{translateDisciplineAny('Electrical', lang)}</option>
            <option value="Instrumentation">{translateDisciplineAny('Instrumentation', lang)}</option>
            <option value="Refractory">{translateDisciplineAny('Refractory', lang)}</option>
            <option value="Operations">{translateDisciplineAny('Operations', lang)}</option>
            <option value="HSE">{translateDisciplineAny('HSE', lang)}</option>
            <option value="Planning">{translateDisciplineAny('Planning', lang)}</option>
            <option value="Management">{translateDisciplineAny('Management', lang)}</option>
            <option value="Technical">{translateDisciplineAny('Technical', lang)}</option>
            <option value="General Services">{translateDisciplineAny('General Services', lang)}</option>
          </select>
          <select
            value={newSup.area}
            onChange={(e) =>
              setNewSup((s) => ({ ...s, area: e.target.value as SupervisorProfile['area'] }))
            }
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5"
          >
            <option value="Core">Core</option>
            <option value="MHU">MHU</option>
            <option value="Utility">Utility</option>
            <option value="All">All</option>
          </select>
          <input
            type="text"
            placeholder={tr('تماس / داخلی', 'Phone / Ext')}
            value={newSup.phone}
            onChange={(e) => setNewSup((s) => ({ ...s, phone: e.target.value }))}
            className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 tabular-nums"
          />
          <button
            type="submit"
            className="btn-accent inline-flex items-center justify-center gap-1 rounded-md px-3 py-1.5 font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {tr('افزودن', 'Add')}
          </button>
        </form>

        {/* Editable Supervisors Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className={`w-full text-xs ${isEn ? 'text-left' : 'text-right'} border-collapse`}>
            <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-2 px-2">{tr('کد', 'Code')}</th>
                <th className="py-2 px-2">{tr('نام ناظر', 'Supervisor')}</th>
                <th className="py-2 px-2">{tr('سمت / حوزه مسئولیت', 'Role / Responsibility')}</th>
                <th className="py-2 px-2">{tr('گرایش', 'Discipline')}</th>
                <th className="py-2 px-2">{tr('ناحیه', 'Area')}</th>
                <th className="py-2 px-2">{tr('شیفت', 'Shift')}</th>
                <th className="py-2 px-2">{tr('تماس', 'Contact')}</th>
                <th className="py-2 px-2">{tr('توضیحات', 'Notes')}</th>
                <th className="py-2 px-2 text-center">{tr('حذف', 'Delete')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.supervisors.map((sup) => (
                <tr key={sup.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={sup.code}
                      onChange={(e) => handlePatchSupervisor(sup.id, { code: e.target.value })}
                      className="w-20 rounded border border-transparent hover:border-slate-300 dark:hover:border-slate-700 bg-transparent px-1.5 py-1 tabular-nums"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={sup.fullName}
                      onChange={(e) => handlePatchSupervisor(sup.id, { fullName: e.target.value })}
                      className="w-36 font-semibold rounded border border-transparent hover:border-slate-300 dark:hover:border-slate-700 bg-transparent px-1.5 py-1"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={sup.roleTitle}
                      onChange={(e) => handlePatchSupervisor(sup.id, { roleTitle: e.target.value })}
                      className="w-52 rounded border border-transparent hover:border-slate-300 dark:hover:border-slate-700 bg-transparent px-1.5 py-1"
                    />
                  </td>
                  <td className="p-1.5">
                    <select
                      value={sup.discipline}
                      onChange={(e) =>
                        handlePatchSupervisor(sup.id, {
                          discipline: e.target.value as SupervisorProfile['discipline'],
                        })
                      }
                      className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px]"
                    >
                      <option value="Mechanical">{translateDisciplineAny('Mechanical', lang)}</option>
                      <option value="Electrical">{translateDisciplineAny('Electrical', lang)}</option>
                      <option value="Instrumentation">{translateDisciplineAny('Instrumentation', lang)}</option>
                      <option value="Refractory">{translateDisciplineAny('Refractory', lang)}</option>
                      <option value="Operations">{translateDisciplineAny('Operations', lang)}</option>
                      <option value="HSE">{translateDisciplineAny('HSE', lang)}</option>
                      <option value="Planning">{translateDisciplineAny('Planning', lang)}</option>
                      <option value="Management">{translateDisciplineAny('Management', lang)}</option>
                      <option value="Technical">{translateDisciplineAny('Technical', lang)}</option>
                      <option value="General Services">{translateDisciplineAny('General Services', lang)}</option>
                    </select>
                  </td>
                  <td className="p-1.5">
                    <select
                      value={sup.area}
                      onChange={(e) =>
                        handlePatchSupervisor(sup.id, {
                          area: e.target.value as SupervisorProfile['area'],
                        })
                      }
                      className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px]"
                    >
                      <option value="Core">Core</option>
                      <option value="MHU">MHU</option>
                      <option value="Utility">Utility</option>
                      <option value="All">All</option>
                    </select>
                  </td>
                  <td className="p-1.5">
                    <select
                      value={sup.shift}
                      onChange={(e) =>
                        handlePatchSupervisor(sup.id, {
                          shift: e.target.value as SupervisorProfile['shift'],
                        })
                      }
                      className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-1 text-[11px]"
                    >
                      {['روزکار', 'شیفت A', 'شیفت B', 'شیفت C', 'شیفت D', 'شب‌کار', 'مقیم ۲۴ ساعته'].map((sh) => (
                        <option key={sh} value={sh}>
                          {translateShiftName(sh, lang)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={sup.phone}
                      onChange={(e) => handlePatchSupervisor(sup.id, { phone: e.target.value })}
                      className="w-28 rounded border border-transparent hover:border-slate-300 dark:hover:border-slate-700 bg-transparent px-1.5 py-1 tabular-nums"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={sup.notes}
                      onChange={(e) => handlePatchSupervisor(sup.id, { notes: e.target.value })}
                      className="w-44 rounded border border-transparent hover:border-slate-300 dark:hover:border-slate-700 bg-transparent px-1.5 py-1"
                    />
                  </td>
                  <td className="p-1.5 text-center">
                    <button
                      type="button"
                      onClick={() => handleDeleteSupervisor(sup.id)}
                      aria-label={tr(`حذف ${sup.fullName}`, `Delete ${sup.fullName}`)}
                      className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Row 4: Manual Editor for Daily S-Curve & Weather Logs */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {tr('ویرایشگر دستی تقویم روزانه پیشرفت و شرایط جوی', 'Manual Daily Progress Calendar & Weather Editor')}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {tr(
              'اصلاح مستقیم درصد مبنا/واقعی/اصلاحی روزانه، نفر-ساعت، وضعیت آب‌وهوا و سرعت باد',
              'Edit daily baseline/actual/revised %, man-hours, weather status, and wind speed directly'
            )}
          </p>
        </div>
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 max-h-[340px]">
          <table className="w-full text-xs text-center border-collapse tabular-nums">
            <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <th className="py-2 px-2">{tr('روز', 'Day')}</th>
                <th className="py-2 px-2">{tr('تاریخ', 'Date')}</th>
                <th className="py-2 px-2">{tr('مبنا (%)', 'Baseline (%)')}</th>
                <th className="py-2 px-2">{tr('واقعی (%)', 'Actual (%)')}</th>
                <th className="py-2 px-2">{tr('ساعت برنامه', 'Plan Hrs')}</th>
                <th className="py-2 px-2">{tr('ساعت واقعی', 'Actual Hrs')}</th>
                <th className="py-2 px-2">{tr('وضعیت جوی', 'Weather')}</th>
                <th className="py-2 px-2">{tr('باد (km/h)', 'Wind (km/h)')}</th>
                <th className="py-2 px-2">{tr('برنامه اصلاحی (%)', 'Revised (%)')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.dailyProgress.map((d) => (
                <tr key={d.day}>
                  <td className="p-1.5 font-bold">{tr('روز', 'Day')} {toPersianDigits(d.day)}</td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={d.dateJalali}
                      onChange={(e) => handlePatchDailyRow(d.day, { dateJalali: e.target.value })}
                      className="w-24 text-center rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1 py-0.5"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.1"
                      value={d.baselineCumPct}
                      onChange={(e) =>
                        handlePatchDailyRow(d.day, { baselineCumPct: Number(e.target.value) || 0 })
                      }
                      className="w-16 text-center rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1 py-0.5"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.1"
                      placeholder="—"
                      value={d.actualCumPct ?? ''}
                      onChange={(e) =>
                        handlePatchDailyRow(d.day, {
                          actualCumPct: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-16 text-center rounded border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/30 px-1 py-0.5 font-semibold"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      value={d.dailyPlannedHours}
                      onChange={(e) =>
                        handlePatchDailyRow(d.day, { dailyPlannedHours: Number(e.target.value) || 0 })
                      }
                      className="w-20 text-center rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1 py-0.5"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      placeholder="—"
                      value={d.dailyActualHours ?? ''}
                      onChange={(e) =>
                        handlePatchDailyRow(d.day, {
                          dailyActualHours: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-20 text-center rounded border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/30 px-1 py-0.5 font-semibold"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={isEn ? translateWeatherText(d.weatherCondition, lang) : d.weatherCondition}
                      onChange={(e) =>
                        handlePatchDailyRow(d.day, { weatherCondition: e.target.value })
                      }
                      className={`w-32 ${isEn ? 'text-left' : 'text-right'} rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1.5 py-0.5`}
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      value={d.windSpeedKmh}
                      onChange={(e) =>
                        handlePatchDailyRow(d.day, { windSpeedKmh: Number(e.target.value) || 0 })
                      }
                      className="w-14 text-center rounded border border-slate-200 dark:border-slate-700 bg-transparent px-1 py-0.5"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.1"
                      value={d.revisedCumPct}
                      onChange={(e) =>
                        handlePatchDailyRow(d.day, { revisedCumPct: Number(e.target.value) || 0 })
                      }
                      className="w-16 text-center rounded border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/30 px-1 py-0.5 font-semibold"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
