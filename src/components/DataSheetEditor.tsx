import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Download,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { DailyDataSheetRow } from '../types/overhaul';
import { computeDataSheetSnapshot } from '../utils/analytics';
import { advanceJalaliDate } from '../utils/baselineBuilder';
import { formatNum, formatPct, formatSignedHours, formatSignedPct, toPersianDigits } from '../utils/format';
import { translateWeatherText, useI18n } from '../utils/i18n';

interface DataSheetEditorProps {
  rows: DailyDataSheetRow[];
  onChangeRows: (rows: DailyDataSheetRow[]) => void;
  onResetToAttachedExcel: () => void;
}

type ColumnGroupView = 'all' | 'actual_hrs' | 'actual_pct' | 'plan_hrs' | 'weather';

const VIEW_TABS: { id: ColumnGroupView; label: string; labelEn: string }[] = [
  { id: 'actual_hrs', label: 'نفر-ساعت واقعی', labelEn: 'Actual Man-Hrs' },
  { id: 'actual_pct', label: 'درصدهای پیشرفت و برنامه', labelEn: 'Actual & Plan %' },
  { id: 'plan_hrs', label: 'نفر-ساعت برنامه‌ای', labelEn: 'Planned Man-Hrs' },
  { id: 'weather', label: 'شرایط جوی و دما', labelEn: 'Weather & Temp' },
  { id: 'all', label: 'نمای کامل ۲۹ ستون', labelEn: 'Full 29-Col View' },
];

type NumericNullableKey =
  | 'overhaulActualHrs'
  | 'mechanicalActualHrs'
  | 'electricalActualHrs'
  | 'instrumentationActualHrs'
  | 'refractoryActualHrs'
  | 'coreActualHrs'
  | 'mhuActualHrs'
  | 'utilityActualHrs'
  | 'overhaulActualPct'
  | 'mechanicalActualPct'
  | 'electricalActualPct'
  | 'instrumentationActualPct'
  | 'refractoryActualPct'
  | 'coreActualPct'
  | 'mhuActualPct'
  | 'utilityActualPct'
  | 'minTemp'
  | 'maxTemp';

type NumericRequiredKey =
  | 'overhaulPlanHrs'
  | 'mechanicalPlanHrs'
  | 'electricalPlanHrs'
  | 'instrumentationPlanHrs'
  | 'refractoryPlanHrs'
  | 'corePlanHrs'
  | 'mhuPlanHrs'
  | 'utilityPlanHrs'
  | 'overhaulPlanPct'
  | 'overhaulPlanFixPct';

function parseCellNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[,،%\s]/g, '')
    .trim();
  if (!s || s === '-' || s === '—') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseExcelPct(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str) return null;
  const hasPercent = str.includes('%') || str.includes('٪');
  const num = parseCellNumber(str);
  if (num === null) return null;
  // Excel sometimes stores 92% as 0.92
  if (!hasPercent && num > 0 && num <= 1) {
    return Math.round(num * 100);
  }
  return Math.round(num * 10) / 10;
}

export const DataSheetEditor: React.FC<DataSheetEditorProps> = ({
  rows,
  onChangeRows,
  onResetToAttachedExcel,
}) => {
  const { lang, isEn, tr } = useI18n();
  const [activeView, setActiveView] = useState<ColumnGroupView>('actual_hrs');
  const [autoSumOverhaul, setAutoSumOverhaul] = useState(true);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const snapshot = useMemo(() => computeDataSheetSnapshot(rows, undefined, lang), [rows, lang]);

  const updateNullableField = (day: number, field: NumericNullableKey, rawValue: string) => {
    let val = parseCellNumber(rawValue);
    if (val !== null) {
      if (field.endsWith('Pct')) {
        val = Math.max(0, Math.min(100, val));
      } else if (field !== 'minTemp' && field !== 'maxTemp') {
        val = Math.max(0, val);
      }
    }
    const updated = rows.map((row) => {
      if (row.day !== day) return row;
      const next: DailyDataSheetRow = { ...row, [field]: val };
      if (
        autoSumOverhaul &&
        (field === 'mechanicalActualHrs' ||
          field === 'electricalActualHrs' ||
          field === 'instrumentationActualHrs' ||
          field === 'refractoryActualHrs')
      ) {
        const parts = [
          next.mechanicalActualHrs,
          next.electricalActualHrs,
          next.instrumentationActualHrs,
          next.refractoryActualHrs,
        ];
        if (parts.some((p) => p !== null)) {
          next.overhaulActualHrs = parts.reduce<number>((sum, p) => sum + (p ?? 0), 0);
        }
      }
      return next;
    });
    onChangeRows(updated);
  };

  const updateRequiredField = (day: number, field: NumericRequiredKey, rawValue: string) => {
    let val = parseCellNumber(rawValue) ?? 0;
    val = field.endsWith('Pct') ? Math.max(0, Math.min(100, val)) : Math.max(0, val);
    const updated = rows.map((row) => {
      if (row.day !== day) return row;
      const next: DailyDataSheetRow = { ...row, [field]: val };
      if (
        autoSumOverhaul &&
        (field === 'mechanicalPlanHrs' ||
          field === 'electricalPlanHrs' ||
          field === 'instrumentationPlanHrs' ||
          field === 'refractoryPlanHrs')
      ) {
        next.overhaulPlanHrs =
          next.mechanicalPlanHrs +
          next.electricalPlanHrs +
          next.instrumentationPlanHrs +
          next.refractoryPlanHrs;
      }
      return next;
    });
    onChangeRows(updated);
  };

  const updateTextField = (day: number, field: 'dateJalali' | 'weather', value: string) => {
    onChangeRows(rows.map((r) => (r.day === day ? { ...r, [field]: value } : r)));
  };

  const handleAddDay = () => {
    const last = rows[rows.length - 1];
    const nextDay = (last?.day ?? 0) + 1;
    const nextDateJalali = last?.dateJalali ? advanceJalaliDate(last.dateJalali, 1) : '1405/09/18';
    const newRow: DailyDataSheetRow = {
      day: nextDay,
      dateJalali: nextDateJalali,
      overhaulActualHrs: null,
      mechanicalActualHrs: null,
      electricalActualHrs: null,
      instrumentationActualHrs: null,
      refractoryActualHrs: null,
      coreActualHrs: null,
      mhuActualHrs: null,
      utilityActualHrs: null,
      overhaulActualPct: null,
      mechanicalActualPct: null,
      electricalActualPct: null,
      instrumentationActualPct: null,
      refractoryActualPct: null,
      coreActualPct: null,
      mhuActualPct: null,
      utilityActualPct: null,
      overhaulPlanHrs: last?.overhaulPlanHrs ?? 30296,
      mechanicalPlanHrs: last?.mechanicalPlanHrs ?? 22960,
      electricalPlanHrs: last?.electricalPlanHrs ?? 2487,
      instrumentationPlanHrs: last?.instrumentationPlanHrs ?? 1895,
      refractoryPlanHrs: last?.refractoryPlanHrs ?? 2954,
      corePlanHrs: last?.corePlanHrs ?? 17140,
      mhuPlanHrs: last?.mhuPlanHrs ?? 5504,
      utilityPlanHrs: last?.utilityPlanHrs ?? 7652,
      overhaulPlanPct: 100,
      overhaulPlanFixPct: 100,
      minTemp: 0,
      maxTemp: 12,
      weather: 'آفتابی',
    };
    onChangeRows([...rows, newRow]);
  };

  const handleDeleteDay = (day: number) => {
    if (rows.length <= 1) return;
    onChangeRows(rows.filter((r) => r.day !== day));
  };

  const handleExportCsv = () => {
    const headers = [
      'Day',
      'Date',
      'Overhaul Actual',
      'Mechanical Actual',
      'Electrical Actual',
      'Instrumentation Actual',
      'Refractory Actual',
      'Core Actual',
      'MHU Actual',
      'Utility Actual',
      'Overhaul %',
      'Mechanical %',
      'Electrical %',
      'Instrumentation %',
      'Refractory %',
      'Core %',
      'MHU %',
      'Utility %',
      'Overhaul Plan',
      'Mechanical Plan',
      'Electrical Plan',
      'Instrumentation Plan',
      'Refractory Plan',
      'Core Plan',
      'MHU Plan',
      'Utility Plan',
      'Overhaul Plan %',
      'Overhaul Plan FIX %',
      'Min Temp',
      'Max Temp',
      'Weather',
    ];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [
          r.day,
          r.dateJalali,
          r.overhaulActualHrs ?? '',
          r.mechanicalActualHrs ?? '',
          r.electricalActualHrs ?? '',
          r.instrumentationActualHrs ?? '',
          r.refractoryActualHrs ?? '',
          r.coreActualHrs ?? '',
          r.mhuActualHrs ?? '',
          r.utilityActualHrs ?? '',
          r.overhaulActualPct !== null ? `${r.overhaulActualPct}%` : '',
          r.mechanicalActualPct !== null ? `${r.mechanicalActualPct}%` : '',
          r.electricalActualPct !== null ? `${r.electricalActualPct}%` : '',
          r.instrumentationActualPct !== null ? `${r.instrumentationActualPct}%` : '',
          r.refractoryActualPct !== null ? `${r.refractoryActualPct}%` : '',
          r.coreActualPct !== null ? `${r.coreActualPct}%` : '',
          r.mhuActualPct !== null ? `${r.mhuActualPct}%` : '',
          r.utilityActualPct !== null ? `${r.utilityActualPct}%` : '',
          r.overhaulPlanHrs,
          r.mechanicalPlanHrs,
          r.electricalPlanHrs,
          r.instrumentationPlanHrs,
          r.refractoryPlanHrs,
          r.corePlanHrs,
          r.mhuPlanHrs,
          r.utilityPlanHrs,
          `${r.overhaulPlanPct}%`,
          `${r.overhaulPlanFixPct}%`,
          r.minTemp ?? '',
          r.maxTemp ?? '',
          `"${r.weather.replace(/"/g, '""')}"`,
        ].join(',')
      );
    }
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `NGHSCO_Data_Sheet_Day${snapshot.activeDay}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName =
        wb.SheetNames.find((n) => n.toLowerCase() === 'data') ?? wb.SheetNames[0];
      const sheet = wb.Sheets[sheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

      // Find header row containing 'Date' or 'Overhaul'
      let startIdx = 0;
      for (let i = 0; i < Math.min(10, matrix.length); i++) {
        const rowStr = (matrix[i] ?? []).map((c) => String(c).toLowerCase()).join(' ');
        if (rowStr.includes('date') && (rowStr.includes('overhaul') || rowStr.includes('mechanical'))) {
          startIdx = i + 1;
          break;
        }
      }

      const parsedRows: DailyDataSheetRow[] = [];
      for (let i = startIdx; i < matrix.length; i++) {
        const r = matrix[i] ?? [];
        const dateVal = String(r[1] ?? r[0] ?? '').trim();
        if (!dateVal || (!dateVal.includes('/') && !dateVal.includes('-'))) continue;
        // Detect if col 0 is blank/index and col 1 is date (attached Excel layout)
        const offset = String(r[1] ?? '').includes('/') ? 1 : 0;
        const planHrs = parseCellNumber(r[offset + 17]) ?? 0;
        if (planHrs <= 0 && parseCellNumber(r[offset + 1]) === null) continue;

        parsedRows.push({
          day: parsedRows.length + 1,
          dateJalali: String(r[offset] ?? '').trim(),
          overhaulActualHrs: parseCellNumber(r[offset + 1]),
          mechanicalActualHrs: parseCellNumber(r[offset + 2]),
          electricalActualHrs: parseCellNumber(r[offset + 3]),
          instrumentationActualHrs: parseCellNumber(r[offset + 4]),
          refractoryActualHrs: parseCellNumber(r[offset + 5]),
          coreActualHrs: parseCellNumber(r[offset + 6]),
          mhuActualHrs: parseCellNumber(r[offset + 7]),
          utilityActualHrs: parseCellNumber(r[offset + 8]),
          overhaulActualPct: parseExcelPct(r[offset + 9]),
          mechanicalActualPct: parseExcelPct(r[offset + 10]),
          electricalActualPct: parseExcelPct(r[offset + 11]),
          instrumentationActualPct: parseExcelPct(r[offset + 12]),
          refractoryActualPct: parseExcelPct(r[offset + 13]),
          coreActualPct: parseExcelPct(r[offset + 14]),
          mhuActualPct: parseExcelPct(r[offset + 15]),
          utilityActualPct: parseExcelPct(r[offset + 16]),
          overhaulPlanHrs: planHrs,
          mechanicalPlanHrs: parseCellNumber(r[offset + 18]) ?? 0,
          electricalPlanHrs: parseCellNumber(r[offset + 19]) ?? 0,
          instrumentationPlanHrs: parseCellNumber(r[offset + 20]) ?? 0,
          refractoryPlanHrs: parseCellNumber(r[offset + 21]) ?? 0,
          corePlanHrs: parseCellNumber(r[offset + 22]) ?? 0,
          mhuPlanHrs: parseCellNumber(r[offset + 23]) ?? 0,
          utilityPlanHrs: parseCellNumber(r[offset + 24]) ?? 0,
          overhaulPlanPct: parseExcelPct(r[offset + 25]) ?? 0,
          overhaulPlanFixPct: parseExcelPct(r[offset + 26]) ?? parseExcelPct(r[offset + 25]) ?? 0,
          minTemp: parseCellNumber(r[offset + 27]),
          maxTemp: parseCellNumber(r[offset + 28]),
          weather: String(r[offset + 29] ?? 'آفتابی').trim() || 'آفتابی',
        });
      }

      if (parsedRows.length === 0) {
        setImportFeedback(
          tr(
            'سطر معتبری با ساختار شیت Data در فایل یافت نشد.',
            'No valid rows matching the Data sheet layout were found.'
          )
        );
      } else {
        onChangeRows(parsedRows);
        setImportFeedback(
          tr(
            `تعداد ${formatNum(parsedRows.length)} روز از شیت "${sheetName}" با موفقیت بارگذاری و جایگزین شد.`,
            `Loaded ${formatNum(parsedRows.length)} days from sheet "${sheetName}" successfully.`
          )
        );
      }
    } catch (err) {
      setImportFeedback(
        err instanceof Error
          ? err.message
          : tr('خطا در خواندن فایل شیت Data', 'Failed to parse Data sheet file.')
      );
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const showActualHrs = activeView === 'all' || activeView === 'actual_hrs';
  const showActualPct = activeView === 'all' || activeView === 'actual_pct';
  const showPlanHrs = activeView === 'all' || activeView === 'plan_hrs';
  const showWeather = activeView === 'all' || activeView === 'weather';

  const cellInputCls =
    'w-20 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1.5 py-1 text-center text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40';
  const pctInputCls =
    'w-14 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1 py-1 text-center text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40';

  return (
    <div className="space-y-6">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('آخرین روز ثبت‌شده (شیت Data)', 'Latest Logged Day (Data Sheet)')}
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {tr(`روز ${formatNum(snapshot.activeDay)}`, `Day ${formatNum(snapshot.activeDay)}`)}
            <span className={`${isEn ? 'ml-2' : 'mr-2'} text-xs font-medium text-slate-500`}>
              {toPersianDigits(snapshot.activeDateJalali)}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tr(
              `پیشرفت کل: ${formatPct(snapshot.overhaulActualPct, 0)} واقعی · ${formatPct(snapshot.overhaulPlanPct, 0)} برنامه`,
              `Overall Progress: ${formatPct(snapshot.overhaulActualPct, 0)} Actual · ${formatPct(snapshot.overhaulPlanPct, 0)} Plan`
            )}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('نفر-ساعت تجمعی واقعی / برنامه', 'Cumulative Actual / Plan Man-Hours')}
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {formatNum(snapshot.overhaulActualHrs)}
            <span className="mx-1 text-slate-400 font-normal">/</span>
            <span className="text-base text-slate-600 dark:text-slate-300">
              {formatNum(snapshot.overhaulPlanHrs)}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {tr(
              `کل برنامه ${formatNum(snapshot.totalDays)} روزه: ${formatNum(snapshot.totalBaselinePlanHrs)} نفر-ساعت`,
              `${formatNum(snapshot.totalDays)}-Day Baseline: ${formatNum(snapshot.totalBaselinePlanHrs)} man-hrs`
            )}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('انحراف و شاخص زمانی (شیت Data)', 'Schedule Variance & SPI (Data Sheet)')}
          </p>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              snapshot.variancePct < 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatSignedPct(snapshot.variancePct, 1)}
            <span className={`${isEn ? 'ml-2' : 'mr-2'} text-xs font-semibold text-slate-600 dark:text-slate-300`}>
              SPI {formatNum(snapshot.spi, 2)}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {tr('انحراف نفر-ساعت:', 'Man-Hour Variance:')} {formatSignedHours(snapshot.varianceHrs)} {tr('ساعت', 'hrs')}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('شرایط جوی روز گزارش', 'Report Day Weather')}
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-50">
            {translateWeatherText(snapshot.weather, lang)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {tr('دمای کمینه', 'Min Temp')}{' '}
            {snapshot.minTemp !== null ? formatNum(snapshot.minTemp) : '—'}°C · {tr('بیشینه', 'Max')}{' '}
            {snapshot.maxTemp !== null ? formatNum(snapshot.maxTemp) : '—'}°C
          </p>
        </div>
      </div>

      {/* Main Editable Spreadsheet Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                {tr(
                  'ثبت و ویرایش دستی کامل شیت Data (گزارش روزانه اکسل ۱۴۰۵)',
                  'Full Manual Data Sheet Editor (Daily Overhaul Workbook)'
                )}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {tr(
                'ویرایش مستقیم تمام ۲۹ ستون نفر-ساعت و درصد پیشرفت برنامه‌ریزی‌شده و واقعی — تغییرات بلافاصله در نمودارهای دونات، رادار، S-Curve و خروجی PDF/اکسل اعمال می‌شود.',
                'Edit all 29 daily man-hour, progress %, and weather columns directly — changes propagate immediately to Donuts, Radar, S-Curve, and PDF/Excel exports.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className={`inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer ${isEn ? 'mr-2' : 'ml-2'}`}>
              <input
                type="checkbox"
                checked={autoSumOverhaul}
                onChange={(e) => setAutoSumOverhaul(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              {tr('جمع خودکار کل اورهال از ۴ گرایش', 'Auto-sum Total Overhaul from 4 Disciplines')}
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleImportFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {tr('ورود شیت Data (اکسل/CSV)', 'Import Data Sheet (XLSX/CSV)')}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {tr('خروجی CSV', 'Export CSV')}
            </button>
            <button
              type="button"
              onClick={onResetToAttachedExcel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {tr('بازنشانی داده‌های فایل مرجع', 'Reset to Reference Seed')}
            </button>
            <button
              type="button"
              onClick={handleAddDay}
              className="btn-accent inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {tr('افزودن روز جدید', 'Add New Day')}
            </button>
          </div>
        </div>

        {importFeedback && (
          <div className="px-4 py-2.5 bg-blue-50 dark:bg-blue-950/40 border-b border-blue-200 dark:border-blue-900 text-xs text-blue-800 dark:text-blue-200 flex items-center justify-between">
            <span>{importFeedback}</span>
            <button
              type="button"
              onClick={() => setImportFeedback(null)}
              className="text-blue-600 dark:text-blue-300 font-semibold hover:underline cursor-pointer"
            >
              {tr('بستن', 'Dismiss')}
            </button>
          </div>
        )}

        {/* Column Group Switcher */}
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
          {VIEW_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                activeView === tab.id
                  ? 'nav-accent-active'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
            >
              {isEn ? tab.labelEn : tab.label}
            </button>
          ))}
        </div>

        {/* Editable Table */}
        <div className="overflow-x-auto">
          <table className={`w-full ${isEn ? 'text-left' : 'text-right'} border-collapse`}>
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-950 text-[11px] font-semibold text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th
                  className={`sticky ${
                    isEn ? 'left-0 border-r' : 'right-0 border-l'
                  } z-10 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 border-slate-200 dark:border-slate-800 whitespace-nowrap`}
                >
                  {tr('روز / تاریخ', 'Day / Date')}
                </th>
                {showActualHrs && (
                  <>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap text-blue-700 dark:text-blue-300">
                      {tr('کل واقعی (ساعت)', 'Total Actual (hrs)')}
                    </th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('مکانیک', 'Mechanical')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('برق', 'Electrical')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('ابزاردقیق', 'Instrumentation')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('نسوز', 'Refractory')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Core</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">MHU</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Utility</th>
                  </>
                )}
                {showActualPct && (
                  <>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap text-emerald-700 dark:text-emerald-300">
                      {tr('کل ٪', 'Total %')}
                    </th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('برنامه ٪', 'Plan %')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('اصلاحی ٪', 'Revised %')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('مکانیک ٪', 'Mech %')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('برق ٪', 'Elec %')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('ابزاردقیق ٪', 'Inst %')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('نسوز ٪', 'Refr %')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Core %</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">MHU %</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">Utility %</th>
                  </>
                )}
                {showPlanHrs && (
                  <>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap text-indigo-700 dark:text-indigo-300">
                      {tr('کل برنامه (ساعت)', 'Total Plan (hrs)')}
                    </th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('مکانیک (برنامه)', 'Mech (Plan)')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('برق (برنامه)', 'Elec (Plan)')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('ابزاردقیق (برنامه)', 'Inst (Plan)')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('نسوز (برنامه)', 'Refr (Plan)')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('Core (برنامه)', 'Core (Plan)')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('MHU (برنامه)', 'MHU (Plan)')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('Utility (برنامه)', 'Utility (Plan)')}</th>
                  </>
                )}
                {showWeather && (
                  <>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('کمینه (°C)', 'Min (°C)')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('بیشینه (°C)', 'Max (°C)')}</th>
                    <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('وضعیت جوی', 'Weather')}</th>
                  </>
                )}
                <th className="px-2 py-2.5 text-center whitespace-nowrap">{tr('حذف', 'Del')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
              {rows.map((row) => {
                const isLatestActual = row.day === snapshot.activeDay;
                return (
                  <tr
                    key={row.day}
                    className={`transition-colors ${
                      isLatestActual
                        ? 'bg-blue-50/50 dark:bg-blue-950/20'
                        : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                    }`}
                  >
                    <td
                      className={`sticky ${
                        isEn ? 'left-0 border-r' : 'right-0 border-l'
                      } z-10 bg-white dark:bg-slate-900 px-3 py-2 border-slate-200 dark:border-slate-800 whitespace-nowrap`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-bold tabular-nums text-slate-800 dark:text-slate-100 w-12">
                          {tr(`روز ${formatNum(row.day)}`, `Day ${formatNum(row.day)}`)}
                        </span>
                        <input
                          type="text"
                          value={row.dateJalali}
                          onChange={(e) => updateTextField(row.day, 'dateJalali', e.target.value)}
                          aria-label={tr(`تاریخ روز ${row.day}`, `Date for Day ${row.day}`)}
                          className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-transparent px-1.5 py-0.5 text-xs tabular-nums text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                      </div>
                    </td>

                    {showActualHrs && (
                      <>
                        <td className="px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            value={row.overhaulActualHrs ?? ''}
                            placeholder="—"
                            aria-label={`کل نفر-ساعت واقعی روز ${row.day}`}
                            onChange={(e) =>
                              updateNullableField(row.day, 'overhaulActualHrs', e.target.value)
                            }
                            className={`${cellInputCls} font-semibold`}
                          />
                        </td>
                        {(
                          [
                            'mechanicalActualHrs',
                            'electricalActualHrs',
                            'instrumentationActualHrs',
                            'refractoryActualHrs',
                            'coreActualHrs',
                            'mhuActualHrs',
                            'utilityActualHrs',
                          ] as NumericNullableKey[]
                        ).map((field) => (
                          <td key={field} className="px-1.5 py-1.5 text-center">
                            <input
                              type="number"
                              value={row[field] ?? ''}
                              placeholder="—"
                              aria-label={`${field} روز ${row.day}`}
                              onChange={(e) => updateNullableField(row.day, field, e.target.value)}
                              className={cellInputCls}
                            />
                          </td>
                        ))}
                      </>
                    )}

                    {showActualPct && (
                      <>
                        <td className="px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={row.overhaulActualPct ?? ''}
                            placeholder="—"
                            aria-label={`درصد پیشرفت کل واقعی روز ${row.day}`}
                            onChange={(e) =>
                              updateNullableField(row.day, 'overhaulActualPct', e.target.value)
                            }
                            className={`${pctInputCls} font-semibold`}
                          />
                        </td>
                        <td className="px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={row.overhaulPlanPct}
                            aria-label={`درصد برنامه مبنا روز ${row.day}`}
                            onChange={(e) =>
                              updateRequiredField(row.day, 'overhaulPlanPct', e.target.value)
                            }
                            className={pctInputCls}
                          />
                        </td>
                        <td className="px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={row.overhaulPlanFixPct}
                            aria-label={`درصد برنامه اصلاحی روز ${row.day}`}
                            onChange={(e) =>
                              updateRequiredField(row.day, 'overhaulPlanFixPct', e.target.value)
                            }
                            className={pctInputCls}
                          />
                        </td>
                        {(
                          [
                            'mechanicalActualPct',
                            'electricalActualPct',
                            'instrumentationActualPct',
                            'refractoryActualPct',
                            'coreActualPct',
                            'mhuActualPct',
                            'utilityActualPct',
                          ] as NumericNullableKey[]
                        ).map((field) => (
                          <td key={field} className="px-1.5 py-1.5 text-center">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={row[field] ?? ''}
                              placeholder="—"
                              aria-label={`${field} روز ${row.day}`}
                              onChange={(e) => updateNullableField(row.day, field, e.target.value)}
                              className={pctInputCls}
                            />
                          </td>
                        ))}
                      </>
                    )}

                    {showPlanHrs && (
                      <>
                        {(
                          [
                            'overhaulPlanHrs',
                            'mechanicalPlanHrs',
                            'electricalPlanHrs',
                            'instrumentationPlanHrs',
                            'refractoryPlanHrs',
                            'corePlanHrs',
                            'mhuPlanHrs',
                            'utilityPlanHrs',
                          ] as NumericRequiredKey[]
                        ).map((field) => (
                          <td key={field} className="px-1.5 py-1.5 text-center">
                            <input
                              type="number"
                              value={row[field]}
                              aria-label={`${field} روز ${row.day}`}
                              onChange={(e) => updateRequiredField(row.day, field, e.target.value)}
                              className={
                                field === 'overhaulPlanHrs'
                                  ? `${cellInputCls} font-semibold`
                                  : cellInputCls
                              }
                            />
                          </td>
                        ))}
                      </>
                    )}

                    {showWeather && (
                      <>
                        <td className="px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            value={row.minTemp ?? ''}
                            placeholder="—"
                            aria-label={`دمای کمینه روز ${row.day}`}
                            onChange={(e) => updateNullableField(row.day, 'minTemp', e.target.value)}
                            className={pctInputCls}
                          />
                        </td>
                        <td className="px-1.5 py-1.5 text-center">
                          <input
                            type="number"
                            value={row.maxTemp ?? ''}
                            placeholder="—"
                            aria-label={`دمای بیشینه روز ${row.day}`}
                            onChange={(e) => updateNullableField(row.day, 'maxTemp', e.target.value)}
                            className={pctInputCls}
                          />
                        </td>
                        <td className="px-1.5 py-1.5 text-center">
                          <input
                            type="text"
                            value={row.weather}
                            aria-label={`شرایط جوی روز ${row.day}`}
                            onChange={(e) => updateTextField(row.day, 'weather', e.target.value)}
                            className="w-28 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                          />
                        </td>
                      </>
                    )}

                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteDay(row.day)}
                        disabled={rows.length <= 1}
                        title={tr('حذف سطر', 'Delete Row')}
                        aria-label={tr(`حذف سطر روز ${row.day}`, `Delete Day ${row.day}`)}
                        className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-30 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
