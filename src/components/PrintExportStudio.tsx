import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FolderTree,
  Loader2,
  Printer,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type {
  Discipline,
  GlobalFilters,
  OverhaulProjectState,
  PlantArea,
  PrintTemplateId,
} from '../types/overhaul';
import {
  computeDataSheetSnapshot,
  getTaskActualPctAtDay,
  getTaskPlannedPctAtDay,
  type DimensionMetric,
  type ExecutiveKpiSummary,
  type HeatmapCell,
  type ParetoItem,
  type ProductivityPoint,
  type SCurvePoint,
} from '../utils/analytics';
import {
  AREA_LIST,
  DISCIPLINE_LABELS,
  DISCIPLINE_LIST,
  STATUS_LABELS,
  formatNumberFa,
  formatPercentFa,
  formatShortJalaliTick,
  formatSignedPercentFa,
  toPersianDigits,
} from '../utils/format';
import {
  exportCleanTasksCsv,
  exportCleanTasksXlsx,
  generateThreeLayerExcelDashboard,
} from '../utils/excelExport';
import { MSP_EXPORT_MAP_FIELDS } from '../utils/mspParser';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import { downloadMasterRawInputTemplate } from '../utils/rawTemplateWorkbook';
import { exportProjectBackupJson, parseProjectBackupJson } from '../utils/storage';
import { BrandLogo } from './BrandLogo';
import { DigitalSignatureMark } from './DigitalSignatureBadge';

interface PrintExportStudioProps {
  state: OverhaulProjectState;
  filters: GlobalFilters;
  kpis: ExecutiveKpiSummary;
  sCurve: SCurvePoint[];
  disciplines: DimensionMetric[];
  areas: DimensionMetric[];
  heatmap: HeatmapCell[];
  pareto: ParetoItem[];
  productivity: ProductivityPoint[];
  onImportJsonBackup: (restored: OverhaulProjectState) => void;
  onResetToSeed: () => void;
  onNotify: (msg: string) => void;
}

const TEMPLATES: Array<{
  id: PrintTemplateId;
  title: string;
  subtitle: string;
  orientation: 'landscape' | 'portrait';
}> = [
  {
    id: 'ceo_flash_a4_landscape',
    title: '۱. گزارش یک‌صفحه‌ای مدیرعامل (A4 افقی)',
    subtitle: 'KPIها، منحنی S، گرایش/ناحیه، ۵ فعالیت بحرانی و مصوبات',
    orientation: 'landscape',
  },
  {
    id: 'full_technical_daily',
    title: '۲. گزارش تحلیلی کامل روزانه (A4 عمودی)',
    subtitle: 'ماتریس حرارتی، پارتو تاخیرات، دستاوردها و فهرست کامل بحرانی',
    orientation: 'portrait',
  },
  {
    id: 'manpower_contractor',
    title: '۳. گزارش عملکرد پیمانکاران و نفرات',
    subtitle: 'حضور تفکیکی، بهره‌وری نفر-ساعت و تحلیل کمبود نیرو',
    orientation: 'portrait',
  },
  {
    id: 'clean_data_export',
    title: '۴. فایل اکسل ۳ لایه، خروجی تمیز و Export Map',
    subtitle: 'تولید اکسل فرمول‌دار (.xlsx)، CSV، بکاپ JSON و راهنمای MSP',
    orientation: 'landscape',
  },
];

export const PrintExportStudio: React.FC<PrintExportStudioProps> = ({
  state,
  filters,
  kpis,
  sCurve,
  disciplines,
  areas,
  heatmap,
  pareto,
  productivity,
  onImportJsonBackup,
  onResetToSeed,
  onNotify,
}) => {
  const [activeTemplate, setActiveTemplate] = useState<PrintTemplateId>('ceo_flash_a4_landscape');
  const [excelGenerating, setExcelGenerating] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [templateGenerating, setTemplateGenerating] = useState(false);
  const [backupError, setBackupError] = useState('');
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const printSheetRef = useRef<HTMLElement>(null);

  const dsSnap = useMemo(
    () => computeDataSheetSnapshot(state.dataSheetRows, filters.reportDay),
    [state.dataSheetRows, filters.reportDay]
  );

  const reportDayDate =
    state.dailyProgress.find((d) => d.day === filters.reportDay)?.dateJalali ?? '1405/10/10';

  const handleDownloadPdf = async () => {
    const el = printSheetRef.current;
    if (!el) {
      onNotify('لطفاً یکی از قالب‌های گزارش (۱ تا ۳) را انتخاب کنید.');
      return;
    }
    const tmpl = TEMPLATES.find((t) => t.id === activeTemplate);
    const orientation = tmpl?.orientation ?? 'landscape';
    setPdfGenerating(true);
    try {
      const fileName = await exportElementToA4Pdf(el, {
        fileName: `NGHSCO_Overhaul_${activeTemplate}_Day${filters.reportDay}.pdf`,
        orientation,
        fitSinglePage: orientation === 'landscape',
      });
      onNotify(`فایل PDF باکیفیت (${fileName}) با موفقیت ساخته و دانلود شد.`);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `خطا در تولید فایل PDF: ${err.message}`
          : 'خطا در تولید مستقیم PDF؛ می‌توانید از چاپ مرورگر استفاده کنید.'
      );
    } finally {
      setPdfGenerating(false);
    }
  };

  const handleBrowserPrint = () => {
    const tmpl = TEMPLATES.find((t) => t.id === activeTemplate);
    const styleId = 'dynamic-print-page-orientation';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@page { size: A4 ${tmpl?.orientation ?? 'landscape'}; margin: 8mm; }`;
    window.print();
  };

  const handleDownloadRawTemplate = async () => {
    setTemplateGenerating(true);
    try {
      const fn = await downloadMasterRawInputTemplate(state);
      onNotify(`فایل خام استاندارد ورود متغیرهای پروژه (${fn}) دانلود شد.`);
    } catch {
      onNotify('خطا در ساخت فایل خام استاندارد.');
    } finally {
      setTemplateGenerating(false);
    }
  };

  const handleDownload3LayerExcel = async () => {
    setExcelGenerating(true);
    try {
      const fileName = await generateThreeLayerExcelDashboard(state, filters);
      onNotify(`فایل اکسل داشبورد ۳ لایه فرمول‌دار (${fileName}) با موفقیت تولید و دانلود شد.`);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `خطا در تولید فایل اکسل: ${err.message}`
          : 'خطا در تولید فایل اکسل ۳ لایه.'
      );
    } finally {
      setExcelGenerating(false);
    }
  };

  const handleExportCleanCsv = () => {
    const fn = exportCleanTasksCsv(state);
    onNotify(`خروجی داده تمیز CSV (${fn}) با اعمال ویرایش‌های دستی دانلود شد.`);
  };

  const handleExportCleanXlsx = () => {
    const fn = exportCleanTasksXlsx(state);
    onNotify(`خروجی داده تمیز اکسل (${fn}) دانلود شد.`);
  };

  const handleExportJson = () => {
    const fn = exportProjectBackupJson(state);
    onNotify(`فایل بکاپ کامل پروژه (${fn}) دانلود شد.`);
  };

  const handleRestoreJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError('');
    try {
      const text = await file.text();
      const restored = parseProjectBackupJson(text);
      onImportJsonBackup(restored);
      onNotify('بکاپ کامل پروژه با موفقیت بازیابی و جایگزین شد.');
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'فایل JSON نامعتبر است.');
    } finally {
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  const effectiveDay = Math.min(filters.reportDay, state.currentReportDay);
  const top5Critical = [...state.tasks]
    .filter((t) => t.critical)
    .map((t) => {
      const plannedAtDay = Math.round(
        getTaskPlannedPctAtDay(t, filters.reportDay, state.currentReportDay)
      );
      const actualAtDay = Math.round(
        getTaskActualPctAtDay(t, effectiveDay, state.currentReportDay, state.dailyProgress)
      );
      return { task: t, plannedAtDay, actualAtDay, variance: actualAtDay - plannedAtDay };
    })
    .sort((a, b) => a.variance - b.variance)
    .slice(0, 5);

  const activeManpowerLog =
    state.manpowerLogs.find((m) => m.day === effectiveDay) ??
    state.manpowerLogs[state.manpowerLogs.length - 1];

  // Crisp inline SVG S-Curve renderer for exact zero-clip A4 PDF printing
  const renderPrintSCurveSvg = () => {
    const w = 500;
    const h = 155;
    const padL = 32;
    const padR = 14;
    const padT = 14;
    const padB = 22;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxDay = Math.max(18, sCurve.length);

    const xOf = (day: number) => padL + ((day - 1) / (maxDay - 1)) * plotW;
    const yOf = (pct: number) => padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

    const toPolyline = (pts: Array<{ day: number; val: number | null }>) =>
      pts
        .filter((p): p is { day: number; val: number } => p.val !== null)
        .map((p) => `${xOf(p.day).toFixed(1)},${yOf(p.val).toFixed(1)}`)
        .join(' ');

    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36" role="img" aria-label="نمودار چاپی منحنی S">
        {[0, 25, 50, 75, 100].map((pct) => (
          <g key={pct}>
            <line
              x1={padL}
              x2={w - padR}
              y1={yOf(pct)}
              y2={yOf(pct)}
              stroke="#E2E8F0"
              strokeWidth="1"
            />
            <text x={padL - 4} y={yOf(pct) + 3} fontSize="8" fill="#64748B" textAnchor="end">
              {pct}%
            </text>
          </g>
        ))}
        {/* Daily bars */}
        {sCurve.map((pt) =>
          pt.dailyActualPct !== null ? (
            <rect
              key={pt.day}
              x={xOf(pt.day) - 5}
              y={yOf(Math.min(100, pt.dailyActualPct * 6))}
              width="10"
              height={Math.max(1, yOf(0) - yOf(Math.min(100, pt.dailyActualPct * 6)))}
              fill="#BFDBFE"
            />
          ) : null
        )}
        <polyline
          fill="none"
          stroke="#475569"
          strokeWidth="1.8"
          points={toPolyline(sCurve.map((p) => ({ day: p.day, val: p.baselinePct })))}
        />
        <polyline
          fill="none"
          stroke="#D97706"
          strokeWidth="1.5"
          strokeDasharray="4 2"
          points={toPolyline(sCurve.map((p) => ({ day: p.day, val: p.revisedPct })))}
        />
        <polyline
          fill="none"
          stroke="#059669"
          strokeWidth="2.5"
          points={toPolyline(sCurve.map((p) => ({ day: p.day, val: p.actualPct })))}
        />
        <polyline
          fill="none"
          stroke="#DC2626"
          strokeWidth="2"
          strokeDasharray="5 3"
          points={toPolyline(sCurve.map((p) => ({ day: p.day, val: p.forecastPct })))}
        />
        {sCurve
          .filter((_, idx) => idx % 2 === 0 || idx === sCurve.length - 1)
          .map((p) => (
            <text
              key={p.day}
              x={xOf(p.day)}
              y={h - 6}
              fontSize="7.5"
              fill="#475569"
              textAnchor="middle"
            >
              {formatShortJalaliTick(p.dateJalali, p.day)}
            </text>
          ))}
      </svg>
    );
  };

  return (
    <div className="space-y-6">
      {/* Studio Control Bar (hidden on print) */}
      <section className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              استودیو چاپ گزارش‌های استاندارد A4 و تولید فایل اکسل داشبورد ۳ لایه (.xlsx)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              انتخاب قالب گزارش مدیریتی یا فنی با CSS Print اختصاصی بدون بریدگی نمودارها + تولید فایل اکسل فرمول‌دار RTL
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={excelGenerating}
              onClick={handleDownload3LayerExcel}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
              {excelGenerating ? 'در حال تولید اکسل ۳ لایه...' : 'دانلود فایل اکسل داشبورد ۳ لایه (.xlsx)'}
            </button>
            {activeTemplate !== 'clean_data_export' && (
              <>
                <button
                  type="button"
                  disabled={pdfGenerating}
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {pdfGenerating ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileDown className="w-4 h-4" aria-hidden="true" />
                  )}
                  {pdfGenerating ? 'در حال تولید فایل PDF...' : 'دانلود مستقیم فایل PDF این قالب'}
                </button>
                <button
                  type="button"
                  onClick={handleBrowserPrint}
                  title="ارسال مستقیم به پرینتر مرورگر"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  چاپ مرورگر
                </button>
              </>
            )}
          </div>
        </div>

        {/* 4 Template Selector Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {TEMPLATES.map((t) => {
            const selected = activeTemplate === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTemplate(t.id)}
                className={`text-right p-3.5 rounded-lg border transition-all cursor-pointer ${
                  selected
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="text-xs font-bold">{t.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{t.subtitle}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* TEMPLATE 1: 1-Page CEO Executive Flash Report (A4 Landscape) */}
      {activeTemplate === 'ceo_flash_a4_landscape' && (
        <article
          ref={printSheetRef}
          className="print-sheet rounded-xl border border-slate-300 bg-white text-slate-900 p-6 shadow-sm max-w-[1120px] mx-auto space-y-4"
        >
          <header className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3">
            <div className="flex items-center gap-3 min-w-0">
              <BrandLogo imgClassName="h-11 w-auto object-contain" framed={false} />
              <div>
                <h1 className="text-lg font-extrabold text-slate-900">
                  گزارش روزانه یک‌صفحه‌ای مدیرعامل — اورهال زمستان ۱۴۰۵ واحد احیای مستقیم (PERED)
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  مجتمع فولاد غدیر نی‌ریز (NGHSCO) · فایل مبنا: {state.mspFileName}
                </p>
              </div>
            </div>
            <div className="text-left text-xs tabular-nums shrink-0">
              <div className="font-bold text-slate-900">
                روز گزارش: روز {toPersianDigits(filters.reportDay)} از {toPersianDigits(state.totalDurationDays)}
              </div>
              <div className="text-slate-600">تاریخ: {toPersianDigits(reportDayDate)}</div>
            </div>
          </header>

          {/* 6 Compact Print KPIs */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 text-center tabular-nums">
            <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-[10px] text-slate-600">پیشرفت واقعی / برنامه</div>
              <div className="text-base font-extrabold text-slate-900 mt-1">
                {formatPercentFa(kpis.actualProgressPct)} / {formatPercentFa(kpis.plannedProgressPct)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 bg-amber-50">
              <div className="text-[10px] text-slate-600">انحراف و SPI</div>
              <div className="text-base font-extrabold text-amber-800 mt-1">
                {formatSignedPercentFa(kpis.variancePct)} · {formatNumberFa(kpis.spi, 2)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-[10px] text-slate-600">تراز بسته‌ها و باقیمانده</div>
              <div className="text-sm font-extrabold text-slate-900 mt-1">
                {formatNumberFa(kpis.completedTaskCount)}/{formatNumberFa(kpis.totalTaskCount)} · {formatNumberFa(kpis.remainingHours)}h
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-[10px] text-slate-600">نفر-ساعت واقعی / کل</div>
              <div className="text-sm font-extrabold text-slate-900 mt-1">
                {formatNumberFa(kpis.totalActualHours)} / {formatNumberFa(kpis.totalBaselineHours)}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 bg-slate-50">
              <div className="text-[10px] text-slate-600">حاضرین سایت امروز</div>
              <div className="text-base font-extrabold text-slate-900 mt-1">
                {formatNumberFa(kpis.manpowerTodayTotal)} نفر
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-slate-200 bg-emerald-50">
              <div className="text-[10px] text-slate-600">شرایط جوی سایت نی‌ریز</div>
              <div className="text-sm font-extrabold text-emerald-800 mt-1">
                {toPersianDigits(kpis.tempMin)}° تا {toPersianDigits(kpis.tempMax)}°C · {kpis.weatherCondition}
              </div>
            </div>
          </div>

          {/* Visual Row 1: 4 Discipline Donut Rings + Coordination Flowchart Strip */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 print-break-avoid">
            <div className="md:col-span-7 p-2.5 rounded-lg border border-slate-200">
              <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-800 mb-2">
                <span>پیشرفت ۴ گرایش تخصصی — شیت Data (روز {toPersianDigits(dsSnap.activeDay)})</span>
                <span className="font-normal text-slate-500 tabular-nums">
                  کل واقعی: {formatNumberFa(dsSnap.overhaulActualHrs)} از {formatNumberFa(dsSnap.totalBaselinePlanHrs)} ساعت ({formatPercentFa(dsSnap.overhaulActualPct, 0)})
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                {dsSnap.disciplineDonuts.map((d) => {
                  const r = 18;
                  const c = 2 * Math.PI * r;
                  const off = c * (1 - Math.max(0, Math.min(100, d.actualPct)) / 100);
                  return (
                    <div key={d.key} className="flex flex-col items-center p-1.5 rounded-md bg-slate-50 border border-slate-100">
                      <svg width="46" height="46" viewBox="0 0 46 46">
                        <circle cx="23" cy="23" r={r} fill="none" stroke="#E2E8F0" strokeWidth="4.5" />
                        <circle
                          cx="23"
                          cy="23"
                          r={r}
                          fill="none"
                          stroke={d.color}
                          strokeWidth="4.5"
                          strokeDasharray={c}
                          strokeDashoffset={off}
                          strokeLinecap="round"
                          transform="rotate(-90 23 23)"
                        />
                        <text x="23" y="26" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#0F172A">
                          {formatPercentFa(d.actualPct, 0)}
                        </text>
                      </svg>
                      <div className="text-[10px] font-bold text-slate-800 mt-0.5">{d.label}</div>
                      <div className="text-[9px] text-slate-500 tabular-nums">
                        {formatNumberFa(d.actualHrs)} ساعت
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-5 p-2.5 rounded-lg border border-slate-200 flex flex-col justify-between">
              <div className="text-[10.5px] font-bold text-slate-800 mb-1.5">
                گیت‌های تحویل بین‌واحدی PERED (آمادگی مکانیکال MC)
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-right">
                {state.coordinationStages.slice(0, 6).map((st) => (
                  <div key={st.id} className="p-1.5 rounded border border-slate-200 bg-slate-50">
                    <div className="flex items-center justify-between text-[9px] font-bold text-slate-800">
                      <span className="truncate">{toPersianDigits(st.order)}. {st.shortTitle}</span>
                      <span className="tabular-nums text-blue-700">{formatPercentFa(st.progressPct, 0)}</span>
                    </div>
                    <div className="mt-1 h-1 w-full bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.min(100, st.progressPct)}%`,
                          backgroundColor:
                            st.status === 'completed'
                              ? '#059669'
                              : st.status === 'at_risk'
                              ? '#E11D48'
                              : '#2563EB',
                        }}
                      />
                    </div>
                    <div className="mt-0.5 text-[8.5px] text-slate-500 truncate">
                      {st.handoffTo}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Middle Row: SVG S-Curve + Area Pie & Discipline/Area Tables */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 print-break-avoid">
            <div className="md:col-span-6 p-3 rounded-lg border border-slate-200">
              <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-800 mb-1">
                <span>منحنی S پیشرفت تجمعی (برنامه مبنا / واقعی / مسیر تکمیل)</span>
                <span className="text-[9.5px] font-normal text-slate-500">
                  سبز: واقعی · خاکستری: مبنا · قرمز: مسیر تکمیل
                </span>
              </div>
              {renderPrintSCurveSvg()}
            </div>

            <div className="md:col-span-6 grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg border border-slate-200">
                {(() => {
                  const hasAreaActuals = dsSnap.areaPie.some((s) => s.actualHrs > 0);
                  const r = 24;
                  const circ = 2 * Math.PI * r;
                  let acc = 0;
                  return (
                    <>
                      <div className="text-[10.5px] font-bold text-slate-800 mb-2">
                        سهم نواحی کارخانه ({hasAreaActuals ? 'واقعی' : 'وزن مبنا'} — شیت Data)
                      </div>
                      <div className="flex items-center gap-2.5">
                        <svg width="64" height="64" viewBox="0 0 64 64" className="shrink-0">
                          {dsSnap.areaPie.map((sl) => {
                            const pct = hasAreaActuals ? sl.sharePct : sl.baselineSharePct;
                            const seg = (pct / 100) * circ;
                            const dashArray = `${seg} ${circ - seg}`;
                            const offset = -acc;
                            acc += seg;
                            return (
                              <circle
                                key={sl.key}
                                cx="32"
                                cy="32"
                                r={r}
                                fill="none"
                                stroke={sl.color}
                                strokeWidth="12"
                                strokeDasharray={dashArray}
                                strokeDashoffset={offset}
                                transform="rotate(-90 32 32)"
                              />
                            );
                          })}
                        </svg>
                        <div className="flex-1 space-y-1.5 text-[9.5px] tabular-nums">
                          {dsSnap.areaDonuts.map((a) => {
                            const slice = dsSnap.areaPie.find((p) => p.key === a.key);
                            const pct = hasAreaActuals ? slice?.sharePct ?? 0 : slice?.baselineSharePct ?? 0;
                            return (
                              <div key={a.key} className="flex items-center justify-between">
                                <span className="flex items-center gap-1 font-semibold text-slate-800">
                                  <span
                                    className="w-2 h-2 rounded-full inline-block"
                                    style={{ backgroundColor: a.color }}
                                  />
                                  {a.key}
                                </span>
                                <span>
                                  <strong>{formatPercentFa(pct, 0)}</strong> ({formatPercentFa(a.actualPct, 0)})
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  );
                })()}
                <div className="mt-2 pt-1.5 border-t border-slate-100 text-[9px] text-slate-500 tabular-nums">
                  جوی روز {toPersianDigits(dsSnap.activeDay)}: {dsSnap.weather} ({dsSnap.minTemp ?? '—'}° / {dsSnap.maxTemp ?? '—'}°)
                </div>
              </div>

              <div className="p-3 rounded-lg border border-slate-200">
                <div className="text-[10.5px] font-bold text-slate-800 mb-2">جدول عملکرد WBS نواحی و گرایش</div>
                <table className="w-full text-[9.5px] border-collapse tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-0.5 text-right">بخش</th>
                      <th className="py-0.5 text-center">برنامه</th>
                      <th className="py-0.5 text-center">واقعی</th>
                      <th className="py-0.5 text-center">SPI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {disciplines.map((d) => (
                      <tr key={d.key}>
                        <td className="py-1 font-semibold">{DISCIPLINE_LABELS[d.key as Discipline]}</td>
                        <td className="py-1 text-center">{formatPercentFa(d.plannedPct, 0)}</td>
                        <td className="py-1 text-center font-bold">{formatPercentFa(d.actualPct, 0)}</td>
                        <td className="py-1 text-center font-bold">{formatNumberFa(d.spi, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Bottom Row: Top 5 Critical Activities + Executive Summary & CEO Decisions */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 print-break-avoid">
            <div className="md:col-span-7 p-3 rounded-lg border border-slate-200">
              <div className="text-[11px] font-bold text-slate-800 mb-2">۵ فعالیت بحرانی برتر و اقدام جبرانی</div>
              <table className="w-full text-[10px] border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1 text-right">فعالیت بحرانی</th>
                    <th className="py-1 text-center">واقعی/برنامه</th>
                    <th className="py-1 text-right">اقدام جبرانی</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {top5Critical.map(({ task: t, plannedAtDay, actualAtDay }) => (
                    <tr key={t.id}>
                      <td className="py-1.5 pl-2 font-semibold">{t.taskName}</td>
                      <td className="py-1.5 px-1 text-center tabular-nums whitespace-nowrap font-bold">
                        {formatPercentFa(actualAtDay, 0)} / {formatPercentFa(plannedAtDay, 0)}
                      </td>
                      <td className="py-1.5 pr-1 text-slate-600">{t.correctiveAction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:col-span-5 p-3 rounded-lg border border-slate-200 space-y-2">
              <div className="text-[11px] font-bold text-slate-800">خلاصه مدیریتی و مصوبات نیازمند تصمیم مدیرعامل</div>
              <p className="text-[10.5px] leading-5 text-slate-700">{state.executiveSummaryNote}</p>
              <ul className="space-y-1 pt-2 border-t border-slate-200 text-[10px]">
                {state.directives.slice(0, 3).map((d) => (
                  <li key={d.id} className="text-slate-800">
                    <strong>• {d.topic}:</strong> {d.decisionRequired}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <footer className="pt-2 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-500">
            <span>مجتمع فولاد غدیر نی‌ریز (NGHSCO) · گزارش مدیریتی اورهال PERED</span>
            <span className="inline-flex items-center gap-1.5">
              <span dir="ltr" className="font-semibold text-slate-700">Masoud A.</span>
              <DigitalSignatureMark size={16} variant="light-bg" />
            </span>
          </footer>
        </article>
      )}

      {/* TEMPLATE 2: Full Technical Daily Report (A4 Portrait) */}
      {activeTemplate === 'full_technical_daily' && (
        <article
          ref={printSheetRef}
          className="print-sheet rounded-xl border border-slate-300 bg-white text-slate-900 p-6 shadow-sm max-w-[900px] mx-auto space-y-5"
        >
          <header className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3">
            <div className="flex items-center gap-3 min-w-0">
              <BrandLogo imgClassName="h-10 w-auto object-contain" framed={false} />
              <div>
                <h1 className="text-lg font-extrabold">
                  گزارش تحلیلی کامل روزانه اورهال — واحد احیای مستقیم (PERED)
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  مجتمع فولاد غدیر نی‌ریز (NGHSCO) · روز {toPersianDigits(filters.reportDay)} ({toPersianDigits(reportDayDate)})
                </p>
              </div>
            </div>
            <div className="text-left text-xs tabular-nums font-bold shrink-0">
              پیشرفت واقعی: {formatPercentFa(kpis.actualProgressPct)} | SPI: {formatNumberFa(kpis.spi, 2)}
            </div>
          </header>

          {/* Heatmap Table */}
          <div className="print-break-avoid">
            <h2 className="text-xs font-bold text-slate-900 mb-2">
              ۱. ماتریس تقاطعی انحراف گرایش‌ها در نواحی کارخانه (Heatmap)
            </h2>
            <table className="w-full text-[11px] border border-slate-200 border-collapse tabular-nums">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 border border-slate-200 text-right">گرایش \ ناحیه</th>
                  {AREA_LIST.map((a) => (
                    <th key={a} className="p-2 border border-slate-200 text-center">
                      {a}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DISCIPLINE_LIST.map((d) => (
                  <tr key={d}>
                    <td className="p-2 border border-slate-200 font-bold">{DISCIPLINE_LABELS[d]}</td>
                    {AREA_LIST.map((a) => {
                      const c = heatmap.find((x) => x.discipline === d && x.area === a);
                      return (
                        <td key={a} className="p-2 border border-slate-200 text-center">
                          <span className="font-bold">{formatSignedPercentFa(c?.variancePct ?? 0)}</span>{' '}
                          <span className="text-slate-500">
                            (واقعی {formatPercentFa(c?.actualPct ?? 0, 0)})
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pareto Table */}
          <div className="print-break-avoid">
            <h2 className="text-xs font-bold text-slate-900 mb-2">
              ۲. تحلیل پارتو علل تاخیر و گلوگاه‌های اجرایی
            </h2>
            <table className="w-full text-[11px] border border-slate-200 border-collapse tabular-nums">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 border border-slate-200 text-right">دسته علت تاخیر</th>
                  <th className="p-2 border border-slate-200 text-center">ساعات تاخیر</th>
                  <th className="p-2 border border-slate-200 text-center">سهم (%)</th>
                  <th className="p-2 border border-slate-200 text-center">تجمعی پارتو (%)</th>
                </tr>
              </thead>
              <tbody>
                {pareto.map((p) => (
                  <tr key={p.category}>
                    <td className="p-2 border border-slate-200 font-semibold">{p.category}</td>
                    <td className="p-2 border border-slate-200 text-center">{formatNumberFa(p.impactHours)}</td>
                    <td className="p-2 border border-slate-200 text-center">{formatPercentFa(p.sharePct)}</td>
                    <td className="p-2 border border-slate-200 text-center font-bold">{formatPercentFa(p.cumulativePct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Full Activities Status Table */}
          <div>
            <h2 className="text-xs font-bold text-slate-900 mb-2">
              ۳. فهرست تفصیلی بسته‌های کاری و وضعیت انحراف ({toPersianDigits(state.tasks.length)} فعالیت)
            </h2>
            <table className="w-full text-[10px] border border-slate-200 border-collapse tabular-nums">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-1.5 border border-slate-200">WBS</th>
                  <th className="p-1.5 border border-slate-200 text-right">شرح فعالیت</th>
                  <th className="p-1.5 border border-slate-200">گرایش/ناحیه</th>
                  <th className="p-1.5 border border-slate-200">نفر-ساعت</th>
                  <th className="p-1.5 border border-slate-200">برنامه/واقعی</th>
                  <th className="p-1.5 border border-slate-200">وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {state.tasks.map((t) => (
                  <tr key={t.id}>
                    <td className="p-1.5 border border-slate-200 text-center">{toPersianDigits(t.wbs)}</td>
                    <td className="p-1.5 border border-slate-200 font-medium">{t.taskName}</td>
                    <td className="p-1.5 border border-slate-200 text-center">
                      {DISCIPLINE_LABELS[t.discipline]} / {t.area}
                    </td>
                    <td className="p-1.5 border border-slate-200 text-center">{formatNumberFa(t.baselineWork)}</td>
                    <td className="p-1.5 border border-slate-200 text-center font-bold">
                      {formatPercentFa(t.plannedPercentAtDay10, 0)} / {formatPercentFa(t.percentComplete, 0)}
                    </td>
                    <td className="p-1.5 border border-slate-200 text-center">{STATUS_LABELS[t.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <footer className="pt-2 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-500">
            <span>مجتمع فولاد غدیر نی‌ریز (NGHSCO) · گزارش فنی کامل روزانه PERED</span>
            <span className="inline-flex items-center gap-1.5">
              <span dir="ltr" className="font-semibold text-slate-700">Masoud A.</span>
              <DigitalSignatureMark size={16} variant="light-bg" />
            </span>
          </footer>
        </article>
      )}

      {/* TEMPLATE 3: Manpower & Contractor Report */}
      {activeTemplate === 'manpower_contractor' && (
        <article
          ref={printSheetRef}
          className="print-sheet rounded-xl border border-slate-300 bg-white text-slate-900 p-6 shadow-sm max-w-[900px] mx-auto space-y-5"
        >
          <header className="flex items-center justify-between gap-4 border-b-2 border-slate-900 pb-3">
            <div className="flex items-center gap-3 min-w-0">
              <BrandLogo imgClassName="h-10 w-auto object-contain" framed={false} />
              <div>
                <h1 className="text-lg font-extrabold">
                  گزارش عملکرد پیمانکاران، حضور نفرات و بهره‌وری سایت
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  مجتمع فولاد غدیر نی‌ریز (NGHSCO) · روز {toPersianDigits(effectiveDay)} ({toPersianDigits(activeManpowerLog?.dateJalali ?? reportDayDate)})
                </p>
              </div>
            </div>
            <div className="text-left text-xs font-bold tabular-nums shrink-0">
              کل حاضرین: {formatNumberFa(kpis.manpowerTodayTotal)} نفر (اوج: {formatNumberFa(kpis.manpowerPeakTotal)} نفر)
            </div>
          </header>

          {activeManpowerLog && (
            <div className="print-break-avoid">
              <h2 className="text-xs font-bold mb-2">۱. تفکیک حضور روزانه پیمانکاران و واحدهای سازمانی</h2>
              <table className="w-full text-[11px] border border-slate-200 border-collapse tabular-nums">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="p-2 border border-slate-200 text-right">پیمانکار / واحد</th>
                    <th className="p-2 border border-slate-200 text-center">نوع</th>
                    <th className="p-2 border border-slate-200 text-center">برنامه‌ای</th>
                    <th className="p-2 border border-slate-200 text-center">حاضر واقعی</th>
                    <th className="p-2 border border-slate-200 text-center">اختلاف</th>
                    <th className="p-2 border border-slate-200 text-center">نفر-ساعت ثبت‌شده</th>
                    <th className="p-2 border border-slate-200 text-center">بهره‌وری (h/d)</th>
                  </tr>
                </thead>
                <tbody>
                  {activeManpowerLog.entries.map((e) => {
                    const diff = e.actualHeadcount - e.plannedHeadcount;
                    const ratio =
                      e.actualHeadcount > 0
                        ? Math.round((e.loggedManHours / e.actualHeadcount) * 100) / 100
                        : 0;
                    return (
                      <tr key={e.contractorId}>
                        <td className="p-2 border border-slate-200 font-semibold">{e.name}</td>
                        <td className="p-2 border border-slate-200 text-center">
                          {e.type === 'contractor' ? 'پیمانکاری' : 'سازمانی'}
                        </td>
                        <td className="p-2 border border-slate-200 text-center">{formatNumberFa(e.plannedHeadcount)}</td>
                        <td className="p-2 border border-slate-200 text-center font-bold">{formatNumberFa(e.actualHeadcount)}</td>
                        <td className={`p-2 border border-slate-200 text-center font-bold ${diff < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {diff >= 0 ? '+' : '−'}
                          {formatNumberFa(Math.abs(diff))}
                        </td>
                        <td className="p-2 border border-slate-200 text-center">{formatNumberFa(e.loggedManHours)}</td>
                        <td className="p-2 border border-slate-200 text-center font-bold">{formatNumberFa(ratio, 2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="print-break-avoid">
            <h2 className="text-xs font-bold mb-2">۲. روند ۱۰ روزه نفر-روز و شاخص بهره‌وری سایت</h2>
            <table className="w-full text-[11px] border border-slate-200 border-collapse tabular-nums">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-2 border border-slate-200">روز</th>
                  <th className="p-2 border border-slate-200">تاریخ</th>
                  <th className="p-2 border border-slate-200">پیمانکاری</th>
                  <th className="p-2 border border-slate-200">سازمانی</th>
                  <th className="p-2 border border-slate-200">مجموع حاضرین</th>
                  <th className="p-2 border border-slate-200">نفر-ساعت ثبت‌شده</th>
                  <th className="p-2 border border-slate-200">بهره‌وری (ساعت/نفر)</th>
                </tr>
              </thead>
              <tbody>
                {productivity.map((p) => (
                  <tr key={p.day}>
                    <td className="p-1.5 border border-slate-200 text-center">روز {toPersianDigits(p.day)}</td>
                    <td className="p-1.5 border border-slate-200 text-center">{toPersianDigits(p.dateJalali)}</td>
                    <td className="p-1.5 border border-slate-200 text-center">{formatNumberFa(p.contractorHeadcount)}</td>
                    <td className="p-1.5 border border-slate-200 text-center">{formatNumberFa(p.internalHeadcount)}</td>
                    <td className="p-1.5 border border-slate-200 text-center font-bold">{formatNumberFa(p.totalHeadcount)}</td>
                    <td className="p-1.5 border border-slate-200 text-center">{formatNumberFa(p.loggedManHours)}</td>
                    <td className="p-1.5 border border-slate-200 text-center font-bold">{formatNumberFa(p.hoursPerPersonDay, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <footer className="pt-2 border-t border-slate-200 flex items-center justify-between text-[9.5px] text-slate-500">
            <span>مجتمع فولاد غدیر نی‌ریز (NGHSCO) · گزارش نیروی انسانی و پیمانکاران PERED</span>
            <span className="inline-flex items-center gap-1.5">
              <span dir="ltr" className="font-semibold text-slate-700">Masoud A.</span>
              <DigitalSignatureMark size={16} variant="light-bg" />
            </span>
          </footer>
        </article>
      )}

      {/* TEMPLATE 4: 3-Layer Excel Dashboard, Clean Data Export, JSON Backup & MSP Export Map Reference */}
      {activeTemplate === 'clean_data_export' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 3-Layer Excel & Clean Exports */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                تولید فایل اکسل داشبورد هم‌تراز ۳ لایه (.xlsx) و خروجی‌های تمیز
              </h3>
              <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                فایل اکسل ۳ لایه به‌صورت کاملاً راست‌به‌چپ (RTL)، بدون خطای فرمولی (مجهز به{' '}
                <span className="font-mono-num">IFERROR</span> و <span className="font-mono-num">SUMIFS</span>) و شامل شیت‌های{' '}
                <strong>داشبورد_مدیریتی</strong> (آماده چاپ A4 افقی)، <strong>موتور_محاسباتی</strong>،{' '}
                <strong>MSP_Import_Raw</strong>، <strong>ورودی_روزانه</strong> (سلول‌های آبی قابل ویرایش)،{' '}
                <strong>فعالیت‌های_بحرانی</strong> (با Data Validation)، <strong>حضور_نفرات</strong>،{' '}
                <strong>مشکلات_و_ریسک‌ها</strong> و <strong>راهنمای_خروجی_MSP</strong> تولید می‌شود.
              </p>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={excelGenerating}
                  onClick={handleDownload3LayerExcel}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                  {excelGenerating ? 'در حال ساخت فایل...' : 'دانلود اکسل داشبورد ۳ لایه (.xlsx)'}
                </button>
                <button
                  type="button"
                  onClick={handleExportCleanXlsx}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  داده تمیز اکسل (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={handleExportCleanCsv}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  داده تمیز CSV (UTF-8)
                </button>
                <button
                  type="button"
                  disabled={templateGenerating}
                  onClick={handleDownloadRawTemplate}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/70 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                  {templateGenerating ? 'در حال ساخت قالب...' : 'دانلود فایل خام ورود متغیرها (.xlsx)'}
                </button>
              </div>
            </section>

            {/* JSON Full Backup & Restore + Google Drive Organization */}
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                بکاپ کامل JSON، بازیابی بین سیستم‌ها و ساختار بایگانی درایو
              </h3>
              <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
                تمام تغییرات و ویرایش‌های دستی به‌صورت خودکار در حافظه مرورگر (<span className="font-mono-num">localStorage</span>) ذخیره می‌شوند. برای انتقال کامل به سیستم همکاران یا بایگانی روزانه از بکاپ JSON استفاده کنید.
              </p>

              <input
                ref={jsonInputRef}
                type="file"
                accept=".json"
                onChange={handleRestoreJsonFile}
                className="hidden"
              />
              {backupError && <p className="text-xs text-rose-600">{backupError}</p>}

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleExportJson}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-700 text-white hover:bg-slate-800 cursor-pointer"
                >
                  <FileJson className="w-4 h-4" aria-hidden="true" />
                  خروجی بکاپ کامل (JSON)
                </button>
                <button
                  type="button"
                  onClick={() => jsonInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Upload className="w-4 h-4" aria-hidden="true" />
                  بازیابی بکاپ (Import JSON)
                </button>
                <button
                  type="button"
                  onClick={onResetToSeed}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  بازنشانی به داده مرجع
                </button>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-200">
                  <FolderTree className="w-3.5 h-3.5" aria-hidden="true" />
                  ساختار استاندارد پوشه‌بندی Google Drive پروژه:
                </div>
                <div className="font-mono-num text-[11px] dir-ltr text-left bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-lg leading-5">
                  NGHSCO / Overhaul_Management /<br />
                  ├── 01_MSP_Schedules_and_Inputs/<br />
                  ├── 02_Interactive_Dashboards/<br />
                  ├── 03_Excel_Dashboards/<br />
                  └── 04_Daily_and_Executive_Reports/
                </div>
              </div>
            </section>
          </div>

          {/* Step-by-Step MSP Export Map Table */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
              ساختار نهایی Export Map در MS Project و مدل داده واحد (Data Schema)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              تنظیم یک‌باره این نگاشت در MS Project (`File → Save As → Excel/CSV → New Map`) تغذیه دقیق و بدون خطای هر دو وب‌اپ و اکسل ۳ لایه را تضمین می‌کند
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 px-2 font-medium">ردیف</th>
                    <th className="py-2 px-2 font-medium">فیلد مبدا در MS Project</th>
                    <th className="py-2 px-2 font-medium">عنوان در مدل داده واحد</th>
                    <th className="py-2 px-2 font-medium text-center">وضعیت الزام</th>
                    <th className="py-2 px-2 font-medium">نمونه مقدار استاندارد</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {MSP_EXPORT_MAP_FIELDS.map((f, idx) => (
                    <tr key={f.field}>
                      <td className="py-2.5 px-2 tabular-nums text-slate-500">{toPersianDigits(idx + 1)}</td>
                      <td className="py-2.5 px-2 font-mono-num font-semibold text-blue-700 dark:text-blue-400">
                        {f.mspSourceField}
                      </td>
                      <td className="py-2.5 px-2 font-medium text-slate-900 dark:text-slate-100">
                        {f.labelFa}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <span className={f.required ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-500'}>
                          {f.required ? 'الزامی' : 'اختیاری'}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">{f.example}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
