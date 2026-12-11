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
} from '../utils/mspParser';
import { formatNumberFa, formatPercentFa } from '../utils/format';

const ATTACHED_BASELINE_XML_PATH =
  '/assets/aistudio/Overhaul_1405_09_18.2BASELINE0_aeeecbbb.xml';
const ATTACHED_BASELINE_XML_NAME = 'Overhaul_1405_09_18.2BASELINE0.xml';

export type MspWizardMode = 'daily_sync' | 'fresh_baseline';

interface MspImportModalProps {
  isOpen: boolean;
  initialMode?: MspWizardMode;
  projectState: OverhaulProjectState;
  onClose: () => void;
  onConfirmImport: (tasks: OverhaulTask[], fileName: string) => void;
  onConfirmFreshBaseline: (nextState: OverhaulProjectState) => void;
}

export const MspImportModal: React.FC<MspImportModalProps> = ({
  isOpen,
  initialMode = 'daily_sync',
  projectState,
  onClose,
  onConfirmImport,
  onConfirmFreshBaseline,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<MspWizardMode>(initialMode);
  const [preview, setPreview] = useState<MspImportPreview | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [preserveOverrides, setPreserveOverrides] = useState(true);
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
      if (parsedStart === '1405/09/20' || /09[_-]18/.test(parsed.fileName)) {
        setChartStartDateJalali('1405/09/18');
      } else {
        setChartStartDateJalali(parsedStart);
      }
    }
    if (parsed.projectMeta?.totalDurationDays) {
      setTotalDurationDays(parsed.projectMeta.totalDurationDays);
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
      setErrorMsg(err instanceof Error ? err.message : 'خطا در خواندن فایل ورودی MS Project.');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleLoadAttachedBaselineXml = async () => {
    setErrorMsg('');
    setLoading(true);
    setMode('fresh_baseline');
    try {
      const resp = await fetch(ATTACHED_BASELINE_XML_PATH);
      if (!resp.ok) {
        throw new Error('فایل Baseline پیوست در دسترس نیست؛ لطفاً فایل XML را مستقیماً انتخاب کنید.');
      }
      const xmlText = await resp.text();
      const parsed = parseMspXmlText(xmlText, ATTACHED_BASELINE_XML_NAME);
      if (parsed.rawRows.length === 0) {
        throw new Error('هیچ فعالیتی در فایل XML یافت نشد.');
      }
      applyPreviewAndMeta(parsed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در خواندن فایل XML پیوست.');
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
      setErrorMsg('نگاشت ستون «نام فعالیت (Task Name)» برای ادامه الزامی است.');
      return;
    }

    if (mode === 'fresh_baseline') {
      const converted = convertMappedRowsToTasks(preview.rawRows, mapping, [], false);
      if (converted.length === 0) {
        setErrorMsg('هیچ ردیف فعالی از فایل Baseline استخراج نشد.');
        return;
      }
      const opts: FreshBaselineOptions = {
        projectName,
        plantUnit,
        overhaulCycle: `دوره تعمیرات اساسی (${totalDurationDays} روزه)`,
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
      setErrorMsg('هیچ ردیف فعالی پس از اعمال نگاشت ستون‌ها استخراج نشد.');
      return;
    }
    onConfirmImport(converted, preview.fileName);
    setPreview(null);
    setMapping(null);
    setErrorMsg('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="msp-wizard-title"
    >
      <div className="w-full max-w-4xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 id="msp-wizard-title" className="text-base font-bold text-slate-900 dark:text-white">
              ویزارد ورود داده MS Project و پایه‌گذاری MSP Baseline
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              پشتیبانی مستقیم از فایل‌های Excel (.xlsx)، CSV (UTF-8) و MS Project XML (.xml) — بدون نیاز به اینترنت
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره ورود داده MSP"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="px-6 pt-4 pb-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMode('daily_sync')}
              className={`flex items-center gap-3 p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                mode === 'daily_sync'
                  ? 'border-blue-600 dark:border-blue-400 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              <RefreshCw className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <div>
                <div className="text-xs font-bold">همگام‌سازی روزانه (Daily MSP Sync)</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  به‌روزرسانی پیشرفت فعالیت‌ها با حفظ ویرایش‌های دستی قبلی
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMode('fresh_baseline')}
              className={`flex items-center gap-3 p-3 rounded-lg border text-right transition-colors cursor-pointer ${
                mode === 'fresh_baseline'
                  ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/40 text-slate-900 dark:text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Rocket className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <div className="text-xs font-bold">شروع پروژه جدید از MSP Baseline (شروع از صفر)</div>
                <div className="text-[11px] opacity-80 mt-0.5">
                  بازسازی کامل منحنی S، شیت Data و برنامه مبنا از فایل جدید
                </div>
              </div>
            </button>
          </div>
        </div>

        <div className="p-6 space-y-5 max-h-[68vh] overflow-y-auto">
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
                تنظیمات پایه‌گذاری پروژه جدید از MSP Baseline
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    عنوان پروژه جدید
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
                    شروع نمودارها / شروع زودتر (شمسی)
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
                    شروع رسمی برنامه مبنا (Baseline)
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
                    مدت برنامه مبنا (روز)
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
                در روزهای پیش‌شروع بین تاریخ شروع نمودارها و تاریخ شروع رسمی Baseline (مثلاً ۱۸ و ۱۹ آذر ناشی از قطع گاز)، برنامه مبنا و پیشرفت مورد انتظار ۰٪ لحاظ می‌شود و پلن رسمی از ۲۰ آذر محاسبه می‌گردد.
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
                    صفر کردن پیشرفت واقعی و شروع تمیز از روز ۱ (۰٪)
                  </span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepSupervisors}
                    onChange={(e) => setKeepSupervisors(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span className="text-slate-700 dark:text-slate-300">حفظ لیست ناظران فعلی</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepContractors}
                    onChange={(e) => setKeepContractors(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span className="text-slate-700 dark:text-slate-300">حفظ لیست پیمانکاران فعلی</span>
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
                    ? 'فایل MSP Baseline جدید را برای شروع پروژه از ابتدا انتخاب کنید'
                    : 'فایل خروجی روزانه MS Project خود را انتخاب کنید'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-lg mx-auto">
                  فایل‌های خروجی گرفته‌شده با فرمت <span className="font-mono-num">.xlsx</span>،{' '}
                  <span className="font-mono-num">.csv</span> یا{' '}
                  <span className="font-mono-num">.xml</span> مستقیماً پردازش شده و در گام بعد ستون‌ها به‌صورت بصری نگاشت می‌شوند.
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
                    {loading ? 'در حال خواندن فایل...' : 'انتخاب فایل Excel / CSV / XML'}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleLoadAttachedBaselineXml()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                  >
                    <Rocket className="w-4 h-4" aria-hidden="true" />
                    بارگذاری فوری فایل XML پیوست (۱,۵۵۳ فعالیت)
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSampleMsp}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    آزمایش با نمونه CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSampleTemplate}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    دانلود قالب CSV استاندارد MSP
                  </button>
                </div>
              </div>

              {/* Export Map Quick Reference */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white mb-2">
                  ساختار ستون‌های پیشنهادی Export Map در MS Project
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
                        {f.labelFa}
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
                  <span className="font-bold text-slate-900 dark:text-white">فایل خوانده‌شده: </span>
                  <span className="font-mono-num text-blue-700 dark:text-blue-400">{preview.fileName}</span>
                  <span className="mx-2 text-slate-400">·</span>
                  <span className="tabular-nums">
                    {formatNumberFa(preview.rawRows.length)} فعالیت شناسایی شد ({formatNumberFa(preview.headers.length)} ستون)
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
                  انتخاب فایل دیگر
                </button>
              </div>

              {preview.projectMeta && (
                <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/50 dark:bg-blue-950/20 p-4 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-blue-900 dark:text-blue-200">
                      ممیزی فنی خودکار فایل MS Project XML
                    </div>
                    <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 tabular-nums">
                      بازه: {preview.projectMeta.startDateJalali ?? '—'} تا{' '}
                      {preview.projectMeta.finishDateJalali ?? '—'} (
                      {formatNumberFa(preview.projectMeta.totalDurationDays ?? totalDurationDays)} روز)
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-blue-100 dark:border-blue-900/50 px-2.5 py-2">
                      <div className="text-slate-500 dark:text-slate-400">کل نفر-ساعت Baseline</div>
                      <div className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {formatNumberFa(preview.projectMeta.totalBaselineHours ?? 0)} ساعت
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-blue-100 dark:border-blue-900/50 px-2.5 py-2">
                      <div className="text-slate-500 dark:text-slate-400">مسیر بحرانی / مایلستون</div>
                      <div className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {formatNumberFa(preview.projectMeta.criticalCount ?? 0)} بحرانی ·{' '}
                        {formatNumberFa(preview.projectMeta.milestoneCount ?? 0)} مایلستون
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-blue-100 dark:border-blue-900/50 px-2.5 py-2">
                      <div className="text-slate-500 dark:text-slate-400">منابع / پیمانکاران XML</div>
                      <div className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {formatNumberFa(preview.projectMeta.resourcesFound?.length ?? 0)} پیمانکار و واحد
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-amber-200 dark:border-amber-900/50 px-2.5 py-2">
                      <div className="text-amber-700 dark:text-amber-300">نیازمند تکمیل از فایل خام</div>
                      <div className="font-bold text-amber-800 dark:text-amber-200 tabular-nums mt-0.5">
                        {formatNumberFa(preview.projectMeta.missingSupervisorsCount ?? 0)} ناظر / نفرات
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
                          جایگزینی خودکار لیست {formatNumberFa(preview.projectMeta.resourcesFound!.length)}{' '}
                          پیمانکار و واحد استخراج‌شده از XML در بخش نیروی انسانی
                        </span>
                      </label>
                    )}
                </div>
              )}

              {/* Column Mapping Dropdown Grid */}
              <div>
                <h3 className="text-xs font-bold text-slate-900 dark:text-white mb-3">
                  تطبیق ستون‌های فایل ورودی با مدل داده استاندارد داشبورد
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
                        {fieldDef.labelFa}
                        {fieldDef.required && <span className="text-rose-600 mr-1">*</span>}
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
                        <option value="">— عدم نگاشت / تشخیص خودکار —</option>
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
                  پیش‌نمایش ۴ ردیف اول پس از نگاشت ستون‌ها
                </h4>
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-[11px] text-right border-collapse">
                    <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-2 px-2">WBS</th>
                        <th className="py-2 px-2">نام فعالیت</th>
                        <th className="py-2 px-2">گرایش</th>
                        <th className="py-2 px-2">ناحیه</th>
                        <th className="py-2 px-2">نفر-ساعت مبنا</th>
                        <th className="py-2 px-2">پیشرفت</th>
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
                            {mapping?.discipline ? String(row[mapping.discipline] ?? 'خودکار') : 'خودکار'}
                          </td>
                          <td className="py-2 px-2">
                            {mapping?.area ? String(row[mapping.area] ?? 'خودکار') : 'خودکار'}
                          </td>
                          <td className="py-2 px-2 tabular-nums">
                            {mapping?.baselineWork ? String(row[mapping.baselineWork] ?? '—') : '—'}
                          </td>
                          <td className="py-2 px-2 tabular-nums">
                            {mode === 'fresh_baseline' && zeroOutActuals
                              ? '۰٪ (شروع صفر)'
                              : mapping?.percentComplete
                              ? formatPercentFa(parsePercent(row[mapping.percentComplete]), 0)
                              : '۰٪'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {mode === 'daily_sync' && (
                <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveOverrides}
                    onChange={(e) => setPreserveOverrides(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">
                      حفظ ویرایش‌های دستی فعلی (Manual Override Coexistence)
                    </div>
                    <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                      ردیف‌هایی که قبلاً توسط کاربر دستی اصلاح شده‌اند حفظ می‌شوند و مقدار جدید MSP در پس‌زمینه جهت مقایسه و بازگردانی ذخیره می‌گردد.
                    </div>
                  </div>
                </label>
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
            بستن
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
                ? 'اعمال MSP Baseline و شروع پروژه جدید از ابتدا'
                : 'تایید نگاشت و همگام‌سازی داده‌های MSP'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
