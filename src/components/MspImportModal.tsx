import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Rocket,
  Upload,
  X,
} from 'lucide-react';
import type {
  ColumnMapping,
  MspImportPreview,
  OverhaulProjectState,
  OverhaulTask,
} from '../types/overhaul';
import {
  adaptDashboardFromMspXml,
  buildFreshProjectFromMspBaseline,
  type FreshBaselineOptions,
} from '../utils/baselineBuilder';
import {
  MSP_EXPORT_MAP_FIELDS,
  buildSampleMspCsvString,
  convertMappedRowsToTasks,
  parseCsvText,
  parseMspXmlText,
  parsePercent,
  parseUploadedMspFile,
  suggestColumnMapping,
} from '../utils/mspParser';
import {
  ATTACHED_XML_META,
  ATTACHED_XML_RESOURCES,
  hydrateAttachedXmlTasks,
} from '../data/attachedXmlBaseline';
import { formatNumberFa, formatPercentFa } from '../utils/format';
import { useI18n } from '../utils/i18n';

const MSP_FIELD_LABEL_EN: Record<string, string> = {
  wbs: 'WBS Code',
  taskName: 'Task Name',
  discipline: 'Engineering Discipline',
  area: 'Plant Area',
  baselineWork: 'Baseline Work (Man-Hrs)',
  actualWork: 'Actual Work (Man-Hrs)',
  percentComplete: '% Complete (Actual)',
  plannedPercent: 'Baseline % Plan',
  start: 'Start Date',
  finish: 'Finish Date',
  critical: 'Critical Path Flag',
  resourceNames: 'Resource Names',
};

const ATTACHED_BASELINE_XML_PATH =
  '/assets/aistudio/Overhaul_1405_09_21_1a9dfeb0.xml';
const ATTACHED_BASELINE_XML_NAME = 'Overhaul_1405_09_21.xml';
const ATTACHED_DAY8_XML_PATH =
  '/assets/aistudio/Overhaul_1405_09_26_bcd5b93d.xml';
const ATTACHED_DAY8_XML_NAME = 'Overhaul_1405_09_26.xml';

export type MspWizardMode = 'daily_sync' | 'fresh_baseline';

interface MspImportModalProps {
  isOpen: boolean;
  initialMode?: MspWizardMode;
  projectState: OverhaulProjectState;
  onClose: () => void;
  onConfirmImport: (tasks: OverhaulTask[], fileName: string) => void;
  onConfirmFullSync?: (nextState: OverhaulProjectState) => void;
  onConfirmFreshBaseline: (nextState: OverhaulProjectState) => void;
}

export const MspImportModal: React.FC<MspImportModalProps> = ({
  isOpen,
  initialMode = 'daily_sync',
  projectState,
  onClose,
  onConfirmImport,
  onConfirmFullSync,
  onConfirmFreshBaseline,
}) => {
  const { isEn, tr } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<MspWizardMode>(initialMode);
  const [preview, setPreview] = useState<MspImportPreview | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [preserveOverrides, setPreserveOverrides] = useState(true);
  const [adaptFullDashboard, setAdaptFullDashboard] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  // Fresh Baseline Reset options
  const [projectName, setProjectName] = useState(projectState.projectName);
  const [plantUnit, setPlantUnit] = useState(projectState.plantUnit);
  const [chartStartDateJalali, setChartStartDateJalali] = useState(
    projectState.chartStartDateJalali || projectState.startDateJalali || '1405/09/18'
  );
  const [startDateJalali, setStartDateJalali] = useState(projectState.startDateJalali || '1405/09/20');
  const [totalDurationDays, setTotalDurationDays] = useState(projectState.totalDurationDays || 18);
  const [currentReportDay, setCurrentReportDay] = useState(1);
  const [zeroOutActuals, setZeroOutActuals] = useState(true);
  const [keepSupervisors, setKeepSupervisors] = useState(true);
  const [keepContractors, setKeepContractors] = useState(true);
  const [useExtractedResources, setUseExtractedResources] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setProjectName(projectState.projectName);
      setPlantUnit(projectState.plantUnit);
      setChartStartDateJalali(
        projectState.chartStartDateJalali || projectState.startDateJalali || '1405/09/18'
      );
      setStartDateJalali(projectState.startDateJalali || '1405/09/20');
      setTotalDurationDays(projectState.totalDurationDays || 18);
      setCurrentReportDay(1);
    }
  }, [isOpen, initialMode, projectState]);

  if (!isOpen) return null;

  const applyPreviewAndMeta = (parsed: MspImportPreview) => {
    setPreview(parsed);
    setMapping(parsed.suggestedMapping);
    const parsedStart = parsed.projectMeta?.startDateJalali;
    if (parsedStart) {
      setStartDateJalali(parsedStart);
      if (parsedStart === '1405/09/20' || parsedStart === '1405/09/18' || /09[_-]18/.test(parsed.fileName)) {
        setChartStartDateJalali('1405/09/18');
      } else {
        setChartStartDateJalali(parsedStart);
      }
    }
    if (parsed.projectMeta?.totalDurationDays) {
      setTotalDurationDays(parsed.projectMeta.totalDurationDays);
    }
    if (parsed.projectMeta?.detectedReportDay) {
      setCurrentReportDay(parsed.projectMeta.detectedReportDay);
    }
    if ((parsed.projectMeta?.totalActualHours ?? 0) > 0) {
      setZeroOutActuals(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setLoading(true);
    try {
      const parsed = await parseUploadedMspFile(file);
      applyPreviewAndMeta(parsed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tr('خطا در خواندن فایل ورودی MS Project.', 'Failed to read MS Project input file.')
      );
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const buildBundledXmlFallbackPreview = (): MspImportPreview => {
    const bundledTasks = hydrateAttachedXmlTasks();
    const headers = [
      'WBS',
      'Task Name',
      'Discipline',
      'Area',
      'Baseline Work',
      'Actual Work',
      '% Complete',
      'Start',
      'Finish',
      'Critical',
      'Resource Names',
    ];
    const rawRows: Record<string, unknown>[] = bundledTasks.map((t) => ({
      WBS: t.wbs,
      'Task Name': t.taskName,
      Discipline: t.discipline,
      Area: t.area,
      'Baseline Work': t.baselineWork,
      'Actual Work': t.actualWork,
      '% Complete': t.percentComplete,
      Start: t.startDateStr,
      Finish: t.finishDateStr,
      Critical: t.critical ? 'Yes' : 'No',
      'Resource Names': t.resourceNames,
      __responsible: t.responsible,
      __startDay: t.startDay,
      __finishDay: t.finishDay,
      __isMilestone: t.baselineWork === 0,
    }));
    return {
      fileName: ATTACHED_BASELINE_XML_NAME,
      fileType: 'xml',
      headers,
      rawRows,
      suggestedMapping: suggestColumnMapping(headers),
      projectMeta: {
        projectName: ATTACHED_XML_META.projectName,
        startDateJalali: ATTACHED_XML_META.startDateJalali,
        finishDateJalali: ATTACHED_XML_META.finishDateJalali,
        detectedReportDay: 3,
        totalDurationDays: ATTACHED_XML_META.totalDurationDays,
        totalBaselineHours: ATTACHED_XML_META.totalBaselineHours,
        totalActualHours: ATTACHED_XML_META.totalActualHours,
        milestoneCount: ATTACHED_XML_META.milestoneCount,
        criticalCount: ATTACHED_XML_META.criticalCount,
        resourcesFound: [...ATTACHED_XML_RESOURCES],
      },
    };
  };

  const handleLoadAttachedBaselineXml = async () => {
    setErrorMsg('');
    setLoading(true);
    setMode('fresh_baseline');
    try {
      if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
        applyPreviewAndMeta(buildBundledXmlFallbackPreview());
        return;
      }
      const resp = await fetch(ATTACHED_BASELINE_XML_PATH);
      if (!resp.ok) {
        applyPreviewAndMeta(buildBundledXmlFallbackPreview());
        return;
      }
      const xmlText = await resp.text();
      const parsed = parseMspXmlText(xmlText, ATTACHED_BASELINE_XML_NAME);
      if (parsed.rawRows.length === 0) {
        applyPreviewAndMeta(buildBundledXmlFallbackPreview());
        return;
      }
      applyPreviewAndMeta(parsed);
    } catch {
      applyPreviewAndMeta(buildBundledXmlFallbackPreview());
    } finally {
      setLoading(false);
    }
  };

  const handleLoadAttachedDay8Xml = async () => {
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await fetch(ATTACHED_DAY8_XML_PATH);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const xmlText = await res.text();
      const parsed = parseMspXmlText(xmlText, ATTACHED_DAY8_XML_NAME);
      applyPreviewAndMeta(parsed);
    } catch {
      setErrorMsg(
        tr(
          'بارگذاری فایل XML روز ۲۵ آذر با خطا مواجه شد.',
          'Failed to load Day 8 (1405/09/25) XML file.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSampleMsp = () => {
    setErrorMsg('');
    const csv = buildSampleMspCsvString(projectState.tasks);
    const sampleName =
      mode === 'fresh_baseline'
        ? 'Overhaul_Baseline_Clean_Start.csv'
        : 'Overhaul_1405_09_10_Evening_Sync.csv';
    const parsed = parseCsvText(csv, sampleName);
    applyPreviewAndMeta(parsed);
  };

  const handleDownloadSampleTemplate = () => {
    const csv = buildSampleMspCsvString(projectState.tasks);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'NGHSCO_MSP_Export_Template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleConfirm = () => {
    if (!preview || !mapping) return;
    if (!mapping.taskName) {
      setErrorMsg(
        tr(
          'نگاشت ستون «نام فعالیت (Task Name)» برای ادامه الزامی است.',
          'Mapping the "Task Name" column is required to proceed.'
        )
      );
      return;
    }

    if (mode === 'fresh_baseline') {
      const converted = convertMappedRowsToTasks(preview.rawRows, mapping, [], false);
      if (converted.length === 0) {
        setErrorMsg(
          tr('هیچ ردیف فعالی از فایل Baseline استخراج نشد.', 'No active tasks were extracted from the Baseline file.')
        );
        return;
      }
      const opts: FreshBaselineOptions = {
        projectName,
        plantUnit,
        overhaulCycle: tr(
          `دوره تعمیرات اساسی (${totalDurationDays} روزه)`,
          `Major Overhaul Cycle (${totalDurationDays}-Day)`
        ),
        chartStartDateJalali,
        startDateJalali,
        totalDurationDays,
        currentReportDay: zeroOutActuals ? 1 : currentReportDay,
        fileName: preview.fileName,
        zeroOutActuals,
        keepSupervisors,
        keepContractors,
        extractedResources: preview.projectMeta?.resourcesFound,
        useExtractedResources:
          useExtractedResources && Boolean(preview.projectMeta?.resourcesFound?.length),
      };
      const freshState = buildFreshProjectFromMspBaseline(converted, projectState, opts);
      onConfirmFreshBaseline(freshState);
      setPreview(null);
      setMapping(null);
      setErrorMsg('');
      onClose();
      return;
    }

    const converted = convertMappedRowsToTasks(
      preview.rawRows,
      mapping,
      projectState.tasks,
      preserveOverrides
    );
    if (converted.length === 0) {
      setErrorMsg(
        tr(
          'هیچ ردیف فعالی پس از اعمال نگاشت ستون‌ها استخراج نشد.',
          'No active tasks were extracted after applying column mapping.'
        )
      );
      return;
    }
    if (adaptFullDashboard && onConfirmFullSync) {
      const nextState = adaptDashboardFromMspXml(converted, projectState, {
        fileName: preview.fileName,
        projectMeta: preview.projectMeta,
      });
      onConfirmFullSync(nextState);
    } else {
      onConfirmImport(converted, preview.fileName);
    }
    setPreview(null);
    setMapping(null);
    setErrorMsg('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/60 p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="msp-wizard-title"
    >
      <div className="w-full max-w-4xl max-h-[94vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="min-w-0">
            <h2 id="msp-wizard-title" className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {tr('ویزارد ورود داده MS Project و پایه‌گذاری MSP Baseline', 'MS Project Data Import & Baseline Wizard')}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                'پشتیبانی مستقیم از فایل‌های Excel (.xlsx)، CSV (UTF-8) و MS Project XML (.xml) — بدون نیاز به اینترنت',
                'Direct support for Excel (.xlsx), CSV (UTF-8), and MS Project XML (.xml) — 100% offline capable'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('بستن پنجره ورود داده MSP', 'Close MSP import modal')}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('daily_sync')}
              className={`flex items-center gap-2.5 p-2.5 sm:p-3 rounded-lg border ${isEn ? 'text-left' : 'text-right'} transition-colors cursor-pointer ${
                mode === 'daily_sync'
                  ? 'border-blue-600 dark:border-blue-400 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              <RefreshCw className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold">
                  {tr('همگام‌سازی روزانه (Daily MSP Sync)', 'Daily Progress Sync (MSP Sync)')}
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  {tr(
                    'به‌روزرسانی پیشرفت فعالیت‌ها با حفظ ویرایش‌های دستی قبلی',
                    'Update task progress & dashboard metrics while preserving manual overrides'
                  )}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMode('fresh_baseline')}
              className={`flex items-center gap-2.5 p-2.5 sm:p-3 rounded-lg border ${isEn ? 'text-left' : 'text-right'} transition-colors cursor-pointer ${
                mode === 'fresh_baseline'
                  ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/40 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Rocket className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold">
                  {tr('شروع پروژه جدید از MSP Baseline (شروع از صفر)', 'Start Fresh Project from MSP Baseline')}
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  {tr(
                    'بازسازی کامل منحنی S، شیت Data و برنامه مبنا از فایل جدید',
                    'Rebuild S-Curve, Data Sheet, and baseline schedule from a new MSP file'
                  )}
                </div>
              </div>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 p-4 sm:p-6 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          {/* Fresh Baseline Configuration Card */}
          {mode === 'fresh_baseline' && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-3">
              <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                {tr('تنظیمات پایه‌گذاری پروژه جدید از MSP Baseline', 'New Project MSP Baseline Setup')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('عنوان پروژه جدید', 'New Project Title')}
                  </label>
                  <input
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('شروع نمودارها / شروع زودتر (شمسی)', 'Chart Window Start (Jalali)')}
                  </label>
                  <input
                    type="text"
                    value={chartStartDateJalali}
                    onChange={(e) => setChartStartDateJalali(e.target.value)}
                    placeholder="1405/09/18"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('شروع رسمی برنامه مبنا (Baseline)', 'Official Baseline Start')}
                  </label>
                  <input
                    type="text"
                    value={startDateJalali}
                    onChange={(e) => setStartDateJalali(e.target.value)}
                    placeholder="1405/09/20"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('مدت برنامه مبنا (روز)', 'Baseline Duration (Days)')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={totalDurationDays}
                    onChange={(e) => setTotalDurationDays(Math.max(1, Number(e.target.value) || 18))}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                  />
                </div>
              </div>
              <p className="text-[11px] text-emerald-800 dark:text-emerald-300">
                {tr(
                  'در روزهای پیش‌شروع بین تاریخ شروع نمودارها و تاریخ شروع رسمی Baseline (مثلاً ۱۸ و ۱۹ آذر ناشی از قطع گاز)، برنامه مبنا و پیشرفت مورد انتظار ۰٪ لحاظ می‌شود و پلن رسمی از ۲۰ آذر محاسبه می‌گردد.',
                  'Pre-shutdown window days between Chart Start and Official Baseline Start (e.g., Dec 9–10 gas curtailment) retain 0% planned baseline while actual progress is tracked.'
                )}
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={zeroOutActuals}
                    onChange={(e) => setZeroOutActuals(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {tr('صفر کردن پیشرفت واقعی و شروع تمیز از روز ۱ (۰٪)', 'Reset actual progress & start clean from Day 1 (0%)')}
                  </span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepSupervisors}
                    onChange={(e) => setKeepSupervisors(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span className="text-slate-700 dark:text-slate-300">
                    {tr('حفظ لیست ناظران فعلی', 'Keep current supervisors')}
                  </span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepContractors}
                    onChange={(e) => setKeepContractors(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span className="text-slate-700 dark:text-slate-300">
                    {tr('حفظ لیست پیمانکاران فعلی', 'Keep current contractors')}
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* Step 1: File Upload or Sample Test */}
          {!preview ? (
            <div className="space-y-4">
              <div className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-7 text-center">
                <FileSpreadsheet
                  className="w-10 h-10 text-blue-700 dark:text-blue-400 mx-auto mb-3"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {mode === 'fresh_baseline'
                    ? tr(
                        'فایل خروجی XML یا Excel پروژه جدید را برای پایه‌گذاری Baseline انتخاب کنید',
                        'Select an MS Project XML or Excel file to establish a Fresh Baseline'
                      )
                    : tr(
                        'فایل خروجی روزانه MS Project (.xml / .xlsx / .csv) را انتخاب کنید',
                        'Select daily MS Project export (.xml / .xlsx / .csv)'
                      )}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl mx-auto leading-6">
                  {tr('در نرم‌افزار', 'In')} <strong>Microsoft Project</strong> {tr('از مسیر', 'export via')}{' '}
                  <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                    File &gt; Save As &gt; XML Format (*.xml)
                  </span>{' '}
                  {tr(
                    'خروجی بگیرید و با دکمه زیر بارگذاری کنید تا کل داشبورد، S-Curve و جدول فعالیت‌ها به‌صورت خودکار با آن منطبق شود (کاملاً آفلاین).',
                    'and upload below to automatically align the S-Curve, Data Sheet, and task table (100% offline).'
                  )}
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv,.xml"
                  onChange={handleFileChange}
                  className="hidden"
                  id="msp-file-upload-input"
                />

                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 text-white cursor-pointer"
                  >
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    {loading
                      ? tr('در حال خواندن فایل...', 'Reading file...')
                      : tr('انتخاب فایل Excel / CSV / XML', 'Choose Excel / CSV / XML')}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleLoadAttachedDay8Xml()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" aria-hidden="true" />
                    {tr('بارگذاری فایل XML روز ۲۵ آذر (۲۹,۶۷۸ ساعت)', 'Load Day 8 XML (1405/09/25 · 29,678 hrs)')}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleLoadAttachedBaselineXml()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                  >
                    <Rocket className="w-4 h-4" aria-hidden="true" />
                    {tr('بارگذاری XML روز اول (۱۴۰۵/۰۹/۲۱)', 'Load Day 3 XML (1405/09/21)')}
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSampleMsp}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    {tr('آزمایش با نمونه CSV', 'Test with Sample CSV')}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSampleTemplate}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    {tr('دانلود قالب CSV استاندارد MSP', 'Download Standard MSP CSV Template')}
                  </button>
                </div>
              </div>

              {/* Export Map Quick Reference */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white mb-2">
                  {tr('ساختار ستون‌های پیشنهادی Export Map در MS Project', 'Recommended MS Project Export Map Columns')}
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  {MSP_EXPORT_MAP_FIELDS.map((f) => (
                    <div
                      key={f.field}
                      className="p-2 rounded bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60"
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {f.mspSourceField}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {isEn ? MSP_FIELD_LABEL_EN[f.field] ?? f.mspSourceField : f.labelFa}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Step 2: Visual Column Mapping Matrix */
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs">
                <div>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {tr('فایل خوانده‌شده:', 'Loaded File:')}{' '}
                  </span>
                  <span className="font-mono-num text-blue-700 dark:text-blue-400">{preview.fileName}</span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="tabular-nums">
                    {tr(
                      `${formatNumberFa(preview.rawRows.length)} فعالیت شناسایی شد (${formatNumberFa(preview.headers.length)} ستون)`,
                      `${formatNumberFa(preview.rawRows.length)} tasks detected (${formatNumberFa(preview.headers.length)} columns)`
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPreview(null);
                    setMapping(null);
                  }}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {tr('انتخاب فایل دیگر', 'Choose Another File')}
                </button>
              </div>

              {preview.projectMeta && (
                <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-blue-900 dark:text-blue-200">
                      {tr('ممیزی فنی خودکار فایل MS Project XML', 'Automated MS Project XML Technical Audit')}
                    </div>
                    <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 tabular-nums">
                      {tr('بازه:', 'Span:')} {preview.projectMeta.startDateJalali ?? '—'}{' '}
                      {tr('تا', 'to')} {preview.projectMeta.finishDateJalali ?? '—'} (
                      {formatNumberFa(preview.projectMeta.totalDurationDays ?? totalDurationDays)}{' '}
                      {tr('روز', 'days')})
                      {preview.projectMeta.statusDateJalali && (
                        <span className={isEn ? 'ml-2' : 'mr-2'}>
                          · {tr('تاریخ وضعیت (StatusDate):', 'Status Date:')}{' '}
                          {preview.projectMeta.statusDateJalali} ({tr('روز', 'Day')}{' '}
                          {formatNumberFa(preview.projectMeta.detectedReportDay ?? 1)})
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-blue-100 dark:border-blue-900/50 px-2.5 py-2">
                      <div className="text-slate-500 dark:text-slate-400">
                        {tr('نفر-ساعت مبنا / واقعی', 'Baseline / Actual Work')}
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {formatNumberFa(preview.projectMeta.totalBaselineHours ?? 0)} /{' '}
                        {formatNumberFa(preview.projectMeta.totalActualHours ?? 0)} {tr('ساعت', 'hrs')}
                      </div>
                      {(preview.projectMeta.deactivatedCount ?? 0) > 0 && (
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {tr(
                            `${formatNumberFa(preview.projectMeta.deactivatedCount ?? 0)} فعالیت غیرفعال (Deactivated) کسر شد`,
                            `${formatNumberFa(preview.projectMeta.deactivatedCount ?? 0)} deactivated tasks excluded`
                          )}
                        </div>
                      )}
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-blue-100 dark:border-blue-900/50 px-2.5 py-2">
                      <div className="text-slate-500 dark:text-slate-400">
                        {tr('مسیر بحرانی / مایلستون', 'Critical / Milestones')}
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {formatNumberFa(preview.projectMeta.criticalCount ?? 0)} {tr('بحرانی', 'critical')} ·{' '}
                        {formatNumberFa(preview.projectMeta.milestoneCount ?? 0)} {tr('مایلستون', 'milestones')}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-blue-100 dark:border-blue-900/50 px-2.5 py-2">
                      <div className="text-slate-500 dark:text-slate-400">
                        {tr('منابع / پیمانکاران XML', 'XML Resources / Contractors')}
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {formatNumberFa(preview.projectMeta.resourcesFound?.length ?? 0)}{' '}
                        {tr('پیمانکار و واحد', 'contractors & units')}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-amber-200 dark:border-amber-900/50 px-2.5 py-2">
                      <div className="text-amber-700 dark:text-amber-300">
                        {tr('نیازمند تکمیل از فایل خام', 'Needs Raw CSV/Sheet Data')}
                      </div>
                      <div className="font-bold text-amber-800 dark:text-amber-200 tabular-nums mt-0.5">
                        {formatNumberFa(preview.projectMeta.missingSupervisorsCount ?? 0)}{' '}
                        {tr('ناظر / نفرات', 'supervisors / headcount')}
                      </div>
                    </div>
                  </div>
                  {mode === 'fresh_baseline' &&
                    Boolean(preview.projectMeta.resourcesFound?.length) && (
                      <label className="inline-flex items-center gap-2 pt-1 cursor-pointer text-[11.5px]">
                        <input
                          type="checkbox"
                          checked={useExtractedResources}
                          onChange={(e) => setUseExtractedResources(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {tr(
                            `جایگزینی خودکار لیست ${formatNumberFa(preview.projectMeta.resourcesFound!.length)} پیمانکار و واحد استخراج‌شده از XML در بخش نیروی انسانی`,
                            `Replace Workforce Roster with ${formatNumberFa(preview.projectMeta.resourcesFound!.length)} XML-extracted resources`
                          )}
                        </span>
                      </label>
                    )}
                </div>
              )}

              {/* Column Mapping Dropdown Grid */}
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3">
                  {tr('تطبیق ستون‌های فایل ورودی با مدل داده استاندارد داشبورد', 'Map File Columns to Platform Data Schema')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {MSP_EXPORT_MAP_FIELDS.map((fieldDef) => (
                    <div
                      key={fieldDef.field}
                      className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40"
                    >
                      <label
                        htmlFor={`map-${fieldDef.field}`}
                        className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5"
                      >
                        {isEn ? MSP_FIELD_LABEL_EN[fieldDef.field] ?? fieldDef.mspSourceField : fieldDef.labelFa}
                        {fieldDef.required && <span className={`text-rose-600 ${isEn ? 'ml-1' : 'mr-1'}`}>*</span>}
                      </label>
                      <select
                        id={`map-${fieldDef.field}`}
                        value={mapping?.[fieldDef.field] ?? ''}
                        onChange={(e) =>
                          setMapping((prev) =>
                            prev ? { ...prev, [fieldDef.field]: e.target.value } : prev
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                      >
                        <option value="">{tr('— عدم نگاشت / تشخیص خودکار —', '— Auto-detect / Unmapped —')}</option>
                        {preview.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Preview of First 4 Mapped Rows */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  {tr('پیش‌نمایش ۴ ردیف اول پس از نگاشت ستون‌ها', 'Preview of First 4 Mapped Rows')}
                </h4>
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className={`w-full text-[11px] ${isEn ? 'text-left' : 'text-right'} border-collapse`}>
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-2 px-2">WBS</th>
                        <th className="py-2 px-2">{tr('نام فعالیت', 'Task Name')}</th>
                        <th className="py-2 px-2">{tr('گرایش', 'Discipline')}</th>
                        <th className="py-2 px-2">{tr('ناحیه', 'Area')}</th>
                        <th className="py-2 px-2">{tr('نفر-ساعت مبنا', 'Baseline Hrs')}</th>
                        <th className="py-2 px-2">{tr('پیشرفت', 'Progress')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {preview.rawRows.slice(0, 4).map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-2 tabular-nums">
                            {mapping?.wbs ? String(row[mapping.wbs] ?? '—') : '—'}
                          </td>
                          <td className="py-2 px-2 font-medium text-slate-900 dark:text-slate-100">
                            {mapping?.taskName ? String(row[mapping.taskName] ?? '—') : '—'}
                          </td>
                          <td className="py-2 px-2">
                            {mapping?.discipline ? String(row[mapping.discipline] ?? tr('خودکار', 'Auto')) : tr('خودکار', 'Auto')}
                          </td>
                          <td className="py-2 px-2">
                            {mapping?.area ? String(row[mapping.area] ?? tr('خودکار', 'Auto')) : tr('خودکار', 'Auto')}
                          </td>
                          <td className="py-2 px-2 tabular-nums">
                            {mapping?.baselineWork ? String(row[mapping.baselineWork] ?? '—') : '—'}
                          </td>
                          <td className="py-2 px-2 tabular-nums">
                            {mode === 'fresh_baseline' && zeroOutActuals
                              ? tr('۰٪ (شروع صفر)', '0% (Fresh Start)')
                              : mapping?.percentComplete
                              ? formatPercentFa(parsePercent(row[mapping.percentComplete]), 0)
                              : formatPercentFa(0, 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {mode === 'daily_sync' && (
                <div className="space-y-2.5">
                  <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adaptFullDashboard}
                      onChange={(e) => setAdaptFullDashboard(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {tr('انطباق خودکار و کامل کل داشبورد با فایل MSP XML', 'Full Dashboard & S-Curve Alignment with MSP XML')}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                        {tr(
                          'منحنی S، شیت ۲۹ ستونه Data، روز جاری گزارش (بر اساس StatusDate یا TimephasedData)، KPIها و گزارش سفارشی PDF به‌صورت خودکار با این فایل هماهنگ می‌شوند (پیش‌بینی آب‌وهوا و آمار نفرات حفظ می‌گردد).',
                          'Automatically synchronizes S-Curve, 29-column Data Sheet, current report day, KPIs, and custom PDF report (preserving weather forecast and manpower attendance logs).'
                        )}
                      </div>
                    </div>
                  </label>
                  <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preserveOverrides}
                      onChange={(e) => setPreserveOverrides(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {tr('حفظ ویرایش‌های دستی فعلی (Manual Override Coexistence)', 'Preserve Manual Edits (Manual Override Coexistence)')}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                        {tr(
                          'ردیف‌هایی که قبلاً توسط کاربر دستی اصلاح شده‌اند حفظ می‌شوند و مقدار جدید MSP در پس‌زمینه جهت مقایسه و بازگردانی ذخیره می‌گردد.',
                          'Previously manually edited task rows remain intact while the incoming MSP values are stored in the background for comparison or revert.'
                        )}
                      </div>
                    </div>
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {tr('بستن', 'Close')}
          </button>
          {preview && (
            <button
              type="button"
              onClick={handleConfirm}
              className={`px-5 py-2 text-xs font-semibold rounded-lg text-white cursor-pointer ${
                mode === 'fresh_baseline'
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              {mode === 'fresh_baseline'
                ? tr('اعمال MSP Baseline و شروع پروژه جدید از ابتدا', 'Apply MSP Baseline & Start Fresh Project')
                : tr('تایید نگاشت و همگام‌سازی داده‌های MSP', 'Confirm Mapping & Sync MSP Data')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
