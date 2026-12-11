import ExcelJS from 'exceljs';
import * as XLSX from 'xlsx';
import type { GlobalFilters, OverhaulProjectState } from '../types/overhaul';
import {
  computeAreaBreakdown,
  computeDataSheetSnapshot,
  computeDisciplineBreakdown,
  computeExecutiveKpis,
  computeHeatmapMatrix,
  computeManpowerProductivity,
  computeParetoAnalysis,
  computeSCurveSeries,
} from './analytics';
import { renderExcelDashboardCharts } from './chartCanvasRenderer';
import { AREA_LIST, DISCIPLINE_LABELS, DISCIPLINE_LIST, STATUS_LABELS } from './format';
import { MSP_EXPORT_MAP_FIELDS } from './mspParser';

/**
 * Triggers a browser download for a Blob.
 */
function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates and downloads the complete 3-Layer Formula-Driven RTL Excel Dashboard (.xlsx)
 * matching all specifications in Section 5 of the NGHSCO Overhaul Master Prompt.
 */
export async function generateThreeLayerExcelDashboard(
  state: OverhaulProjectState,
  filters: GlobalFilters
): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'NGHSCO Overhaul Command Center';
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.calcProperties.fullCalcOnLoad = true;

  const fontPrimary = { name: 'Tahoma', size: 10 };
  const fontHeader = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  const fontTitle = { name: 'Tahoma', size: 14, bold: true, color: { argb: 'FF0F172A' } };
  const fontSub = { name: 'Tahoma', size: 10, bold: true, color: { argb: 'FF1E3A8A' } };

  const fillNavy: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  const fillSlate: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  const fillBlueInput: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
  const fillSoftGray: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  const fillGood: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
  const fillWarn: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  const fillBad: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  const styleHeaderRow = (row: ExcelJS.Row, colCount: number, fill = fillNavy) => {
    row.height = 26;
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      cell.font = fontHeader;
      cell.fill = fill;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = thinBorder;
    }
  };

  // ============================================================================
  // LAYER 3 (FIRST TAB FOR EXECUTIVES): داشبورد_مدیریتی (A4 Landscape Ready)
  // ============================================================================
  const wsDash = workbook.addWorksheet('داشبورد_مدیریتی', {
    views: [{ rightToLeft: true, showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 2,
      margins: { left: 0.3, right: 0.3, top: 0.35, bottom: 0.35, header: 0.2, footer: 0.2 },
    },
  });

  // ============================================================================
  // LAYER 1 (INPUT SHEETS): MSP_Import_Raw, ورودی_روزانه, فعالیت‌های_بحرانی, حضور_نفرات, مشکلات_و_ریسک‌ها
  // ============================================================================
  const wsMsp = workbook.addWorksheet('MSP_Import_Raw', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });

  wsMsp.mergeCells('A1:N1');
  wsMsp.getCell('A1').value =
    'لایه ورودی ۱ — جدول خام خروجی MS Project (ستون‌های استاندارد Export Map — داده‌ها را مستقیماً از MSP در ردیف ۳ به بعد Paste کنید)';
  wsMsp.getCell('A1').font = fontSub;
  wsMsp.getCell('A1').fill = fillSoftGray;
  wsMsp.getCell('A1').alignment = { horizontal: 'right', vertical: 'middle' };
  wsMsp.getRow(1).height = 24;

  const mspHeaders = [
    'WBS',
    'Task Name',
    'Discipline',
    'Area',
    'Baseline Work (hrs)',
    'Actual Work (hrs)',
    'Planned % (Day 10)',
    'Actual % Complete',
    'Weighted Plan Hours',
    'Earned Value Hours',
    'Start',
    'Finish',
    'Critical',
    'Resource Names',
  ];
  const mspHeaderRow = wsMsp.getRow(2);
  mspHeaders.forEach((h, idx) => (mspHeaderRow.getCell(idx + 1).value = h));
  styleHeaderRow(mspHeaderRow, mspHeaders.length);

  const taskStartRow = 3;
  state.tasks.forEach((t, idx) => {
    const r = taskStartRow + idx;
    const row = wsMsp.getRow(r);
    row.getCell(1).value = t.wbs;
    row.getCell(2).value = t.taskName;
    row.getCell(3).value = t.discipline;
    row.getCell(4).value = t.area;
    row.getCell(5).value = t.baselineWork;
    row.getCell(6).value = t.actualWork;
    row.getCell(7).value = t.plannedPercentAtDay10 / 100;
    row.getCell(8).value = t.percentComplete / 100;
    // Live formula columns for weighted Plan & Earned Value (zero hardcoded totals)
    row.getCell(9).value = { formula: `IFERROR(E${r}*G${r},0)` };
    row.getCell(10).value = { formula: `IFERROR(E${r}*H${r},0)` };
    row.getCell(11).value = t.startDateStr;
    row.getCell(12).value = t.finishDateStr;
    row.getCell(13).value = t.critical ? 'Yes' : 'No';
    row.getCell(14).value = t.resourceNames;

    row.height = 21;
    for (let c = 1; c <= 14; c++) {
      const cell = row.getCell(c);
      cell.font = fontPrimary;
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: c === 2 || c === 14 ? 'right' : 'center',
        vertical: 'middle',
      };
      if (c === 5 || c === 6 || c === 9 || c === 10) cell.numFmt = '#,##0';
      if (c === 7 || c === 8) cell.numFmt = '0.0%';
    }
    // Data validation dropdowns for Discipline & Area
    row.getCell(3).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Mechanical,Electrical,Instrumentation,Refractory"'],
    };
    row.getCell(4).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Core,MHU,Utility"'],
    };
    row.getCell(13).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"Yes,No"'],
    };
  });

  const taskEndRow = taskStartRow + state.tasks.length - 1;
  const mspTotalRow = wsMsp.getRow(taskEndRow + 1);
  mspTotalRow.getCell(1).value = 'جمع کل';
  mspTotalRow.getCell(2).value = `تعداد فعالیت‌ها: ${state.tasks.length}`;
  mspTotalRow.getCell(5).value = { formula: `SUM(E${taskStartRow}:E${taskEndRow})` };
  mspTotalRow.getCell(6).value = { formula: `SUM(F${taskStartRow}:F${taskEndRow})` };
  mspTotalRow.getCell(7).value = {
    formula: `IFERROR(SUM(I${taskStartRow}:I${taskEndRow})/SUM(E${taskStartRow}:E${taskEndRow}),0)`,
  };
  mspTotalRow.getCell(8).value = {
    formula: `IFERROR(SUM(J${taskStartRow}:J${taskEndRow})/SUM(E${taskStartRow}:E${taskEndRow}),0)`,
  };
  mspTotalRow.getCell(9).value = { formula: `SUM(I${taskStartRow}:I${taskEndRow})` };
  mspTotalRow.getCell(10).value = { formula: `SUM(J${taskStartRow}:J${taskEndRow})` };
  styleHeaderRow(mspTotalRow, 14, fillSlate);
  mspTotalRow.getCell(5).numFmt = '#,##0';
  mspTotalRow.getCell(6).numFmt = '#,##0';
  mspTotalRow.getCell(7).numFmt = '0.0%';
  mspTotalRow.getCell(8).numFmt = '0.0%';
  mspTotalRow.getCell(9).numFmt = '#,##0';
  mspTotalRow.getCell(10).numFmt = '#,##0';

  wsMsp.columns = [
    { width: 10 },
    { width: 46 },
    { width: 16 },
    { width: 12 },
    { width: 16 },
    { width: 16 },
    { width: 15 },
    { width: 15 },
    { width: 16 },
    { width: 16 },
    { width: 13 },
    { width: 13 },
    { width: 10 },
    { width: 32 },
  ];

  // --- Sheet: ورودی_روزانه (Blue editable input cells) ---
  const wsDaily = workbook.addWorksheet('ورودی_روزانه', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsDaily.mergeCells('A1:L1');
  wsDaily.getCell('A1').value =
    'لایه ورودی ۲ — ثبت روزانه پیشرفت، شرایط جوی و ایمنی HSE (سلول‌های آبی‌رنگ قابل ویرایش دستی هستند)';
  wsDaily.getCell('A1').font = fontSub;
  wsDaily.getCell('A1').fill = fillSoftGray;
  wsDaily.getRow(1).height = 24;

  const dailyHeaders = [
    'روز',
    'تاریخ شمسی',
    'برنامه مبنا تجمعی (%)',
    'برنامه بازنگری‌شده (%)',
    'پیشرفت واقعی تجمعی (%)',
    'نفر-ساعت برنامه‌ای روزانه',
    'نفر-ساعت واقعی روزانه',
    'وضعیت جوی',
    'دمای حداقل (°C)',
    'دمای حداکثر (°C)',
    'حادثه / شبه‌حادثه',
    'پرمیت‌های فعال',
  ];
  const dailyHRow = wsDaily.getRow(2);
  dailyHeaders.forEach((h, i) => (dailyHRow.getCell(i + 1).value = h));
  styleHeaderRow(dailyHRow, dailyHeaders.length);

  const activePermitsSum = (state.permitCategories ?? []).reduce((a, p) => a + (p.activeCount || 0), 0);
  state.dailyProgress.forEach((d, idx) => {
    const r = 3 + idx;
    const row = wsDaily.getRow(r);
    row.getCell(1).value = d.day;
    row.getCell(2).value = d.dateJalali;
    row.getCell(3).value = d.baselineCumPct / 100;
    row.getCell(4).value = d.revisedCumPct / 100;
    row.getCell(5).value = d.actualCumPct !== null ? d.actualCumPct / 100 : null;
    row.getCell(6).value = d.dailyPlannedHours;
    row.getCell(7).value = d.dailyActualHours;
    row.getCell(8).value = d.weatherCondition;
    row.getCell(9).value = d.tempMin;
    row.getCell(10).value = d.tempMax;
    row.getCell(11).value = d.incidents + d.nearMisses;
    row.getCell(12).value = activePermitsSum;

    row.height = 20;
    for (let c = 1; c <= 12; c++) {
      const cell = row.getCell(c);
      cell.font = c >= 3 && c <= 12 ? { ...fontPrimary, color: { argb: 'FF1E3A8A' } } : fontPrimary;
      if (c >= 3 && c <= 12) cell.fill = fillBlueInput;
      cell.border = thinBorder;
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      if (c >= 3 && c <= 5) cell.numFmt = '0.0%';
      if (c === 6 || c === 7) cell.numFmt = '#,##0';
    }
  });
  wsDaily.columns = [
    { width: 8 },
    { width: 14 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 22 },
    { width: 13 },
    { width: 13 },
    { width: 14 },
    { width: 16 },
  ];

  // --- Sheet: فعالیت‌های_بحرانی ---
  const wsCrit = workbook.addWorksheet('فعالیت‌های_بحرانی', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsCrit.mergeCells('A1:K1');
  wsCrit.getCell('A1').value =
    'لایه ورودی ۳ — پایش مسیر بحرانی، انحرافات و اقدامات جبرانی (دارای منوهای کشویی Data Validation)';
  wsCrit.getCell('A1').font = fontSub;
  wsCrit.getCell('A1').fill = fillSoftGray;
  wsCrit.getRow(1).height = 24;

  const critHeaders = [
    'WBS',
    'شرح فعالیت کلیدی',
    'گرایش',
    'ناحیه',
    'وزن (نفر-ساعت)',
    'برنامه (%)',
    'واقعی (%)',
    'انحراف (%)',
    'وضعیت',
    'مسئول پیگیری',
    'دلیل تاخیر / اقدام جبرانی',
  ];
  const critHRow = wsCrit.getRow(2);
  critHeaders.forEach((h, i) => (critHRow.getCell(i + 1).value = h));
  styleHeaderRow(critHRow, critHeaders.length);

  state.tasks.forEach((t, idx) => {
    const r = 3 + idx;
    const row = wsCrit.getRow(r);
    row.getCell(1).value = t.wbs;
    row.getCell(2).value = t.taskName;
    row.getCell(3).value = DISCIPLINE_LABELS[t.discipline];
    row.getCell(4).value = t.area;
    row.getCell(5).value = t.baselineWork;
    row.getCell(6).value = t.plannedPercentAtDay10 / 100;
    row.getCell(7).value = t.percentComplete / 100;
    row.getCell(8).value = { formula: `IFERROR(G${r}-F${r},0)` };
    row.getCell(9).value = STATUS_LABELS[t.status];
    row.getCell(10).value = t.responsible;
    row.getCell(11).value =
      t.delayReason && t.delayReason !== '—'
        ? `${t.delayReason} | اقدام: ${t.correctiveAction}`
        : t.correctiveAction;

    row.height = 22;
    for (let c = 1; c <= 11; c++) {
      const cell = row.getCell(c);
      cell.font = fontPrimary;
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: c === 2 || c === 11 ? 'right' : 'center',
        vertical: 'middle',
        wrapText: true,
      };
      if (c === 5) cell.numFmt = '#,##0';
      if (c >= 6 && c <= 8) cell.numFmt = '0.0%';
    }
    row.getCell(9).dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"تکمیل‌شده,در مسیر,نیازمند توجه,دارای تاخیر,متوقف"'],
    };
  });
  wsCrit.columns = [
    { width: 10 },
    { width: 42 },
    { width: 13 },
    { width: 11 },
    { width: 15 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 14 },
    { width: 22 },
    { width: 45 },
  ];

  // --- Sheet: حضور_نفرات ---
  const wsMan = workbook.addWorksheet('حضور_نفرات', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsMan.mergeCells('A1:H1');
  wsMan.getCell('A1').value =
    'لایه ورودی ۴ — آمار حضور روزانه نیروی انسانی پیمانکاران و واحدهای سازمانی NGHSCO';
  wsMan.getCell('A1').font = fontSub;
  wsMan.getCell('A1').fill = fillSoftGray;
  wsMan.getRow(1).height = 24;

  const manHeaders = [
    'روز',
    'تاریخ',
    'نام پیمانکار / واحد',
    'نوع نیرو',
    'گرایش',
    'نفرات برنامه‌ای',
    'نفرات حاضر واقعی',
    'نفر-ساعت ثبت‌شده',
  ];
  const manHRow = wsMan.getRow(2);
  manHeaders.forEach((h, i) => (manHRow.getCell(i + 1).value = h));
  styleHeaderRow(manHRow, manHeaders.length);

  let manRowCursor = 3;
  state.manpowerLogs.forEach((log) => {
    log.entries.forEach((e) => {
      const row = wsMan.getRow(manRowCursor);
      row.getCell(1).value = log.day;
      row.getCell(2).value = log.dateJalali;
      row.getCell(3).value = e.name;
      row.getCell(4).value = e.type === 'contractor' ? 'پیمانکاری' : 'سازمانی';
      row.getCell(5).value = e.discipline === 'General' ? 'عمومی' : DISCIPLINE_LABELS[e.discipline];
      row.getCell(6).value = e.plannedHeadcount;
      row.getCell(7).value = e.actualHeadcount;
      row.getCell(8).value = e.loggedManHours;
      row.height = 19;
      for (let c = 1; c <= 8; c++) {
        const cell = row.getCell(c);
        cell.font = fontPrimary;
        cell.border = thinBorder;
        cell.alignment = { horizontal: c === 3 ? 'right' : 'center', vertical: 'middle' };
        if (c >= 6) cell.numFmt = '#,##0';
      }
      manRowCursor++;
    });
  });
  const manEndRow = manRowCursor - 1;
  wsMan.columns = [
    { width: 8 },
    { width: 13 },
    { width: 38 },
    { width: 13 },
    { width: 14 },
    { width: 15 },
    { width: 15 },
    { width: 16 },
  ];

  // --- Sheet: مشکلات_و_ریسک‌ها ---
  const wsIssues = workbook.addWorksheet('مشکلات_و_ریسک‌ها', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsIssues.mergeCells('A1:I1');
  wsIssues.getCell('A1').value =
    'لایه ورودی ۵ — ثبت علل تاخیر، ریسک‌های اجرایی و اقدامات جبرانی (منبع تغذیه نمودار پارتو)';
  wsIssues.getCell('A1').font = fontSub;
  wsIssues.getCell('A1').fill = fillSoftGray;
  wsIssues.getRow(1).height = 24;

  const issHeaders = [
    'کد',
    'دسته علت تاخیر (Pareto)',
    'شرح مشکل',
    'گرایش',
    'ناحیه',
    'تاثیر تاخیر (نفر-ساعت)',
    'شدت',
    'مسئول',
    'برنامه جبرانی',
  ];
  const issHRow = wsIssues.getRow(2);
  issHeaders.forEach((h, i) => (issHRow.getCell(i + 1).value = h));
  styleHeaderRow(issHRow, issHeaders.length);

  state.issues.forEach((iss, idx) => {
    const r = 3 + idx;
    const row = wsIssues.getRow(r);
    row.getCell(1).value = iss.id;
    row.getCell(2).value = iss.category;
    row.getCell(3).value = iss.title;
    row.getCell(4).value = DISCIPLINE_LABELS[iss.discipline];
    row.getCell(5).value = iss.area;
    row.getCell(6).value = iss.impactHours;
    row.getCell(7).value =
      iss.severity === 'critical' ? 'بحرانی' : iss.severity === 'high' ? 'بالا' : 'متوسط';
    row.getCell(8).value = iss.owner;
    row.getCell(9).value = iss.mitigationPlan;
    row.height = 22;
    for (let c = 1; c <= 9; c++) {
      const cell = row.getCell(c);
      cell.font = fontPrimary;
      cell.border = thinBorder;
      cell.alignment = {
        horizontal: c === 2 || c === 3 || c === 9 ? 'right' : 'center',
        vertical: 'middle',
        wrapText: true,
      };
      if (c === 6) cell.numFmt = '#,##0';
    }
  });
  const issEndRow = 3 + state.issues.length - 1;
  wsIssues.columns = [
    { width: 10 },
    { width: 28 },
    { width: 42 },
    { width: 13 },
    { width: 11 },
    { width: 18 },
    { width: 11 },
    { width: 20 },
    { width: 42 },
  ];

  // --- Sheet: Data_Sheet_1405 (Live mirror of editable Excel `Data` sheet) ---
  const wsDataSheet = workbook.addWorksheet('Data_Sheet_1405', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsDataSheet.mergeCells('A1:AE1');
  wsDataSheet.getCell('A1').value =
    'شیت کامل داده‌های روزانه اورهال ۱۴۰۵ (نفر-ساعت و درصد پیشرفت واقعی و برنامه‌ای — همگام با ویرایشگر Data Sheet وب‌اپ)';
  wsDataSheet.getCell('A1').font = fontSub;
  wsDataSheet.getCell('A1').fill = fillSoftGray;
  wsDataSheet.getRow(1).height = 24;

  const dsHeaders = [
    'Day', 'Date',
    'Overhaul Act', 'Mech Act', 'Elec Act', 'Inst Act', 'Refr Act', 'Core Act', 'MHU Act', 'Util Act',
    'Overhaul %', 'Mech %', 'Elec %', 'Inst %', 'Refr %', 'Core %', 'MHU %', 'Util %',
    'Overhaul Plan', 'Mech Plan', 'Elec Plan', 'Inst Plan', 'Refr Plan', 'Core Plan', 'MHU Plan', 'Util Plan',
    'Plan %', 'Plan FIX %', 'Min C', 'Max C', 'Weather',
  ];
  const dsHRow = wsDataSheet.getRow(2);
  dsHeaders.forEach((h, i) => (dsHRow.getCell(i + 1).value = h));
  styleHeaderRow(dsHRow, dsHeaders.length);

  state.dataSheetRows.forEach((dr, idx) => {
    const r = 3 + idx;
    const row = wsDataSheet.getRow(r);
    const vals: Array<string | number | null> = [
      dr.day, dr.dateJalali,
      dr.overhaulActualHrs, dr.mechanicalActualHrs, dr.electricalActualHrs, dr.instrumentationActualHrs, dr.refractoryActualHrs,
      dr.coreActualHrs, dr.mhuActualHrs, dr.utilityActualHrs,
      dr.overhaulActualPct !== null ? dr.overhaulActualPct / 100 : null,
      dr.mechanicalActualPct !== null ? dr.mechanicalActualPct / 100 : null,
      dr.electricalActualPct !== null ? dr.electricalActualPct / 100 : null,
      dr.instrumentationActualPct !== null ? dr.instrumentationActualPct / 100 : null,
      dr.refractoryActualPct !== null ? dr.refractoryActualPct / 100 : null,
      dr.coreActualPct !== null ? dr.coreActualPct / 100 : null,
      dr.mhuActualPct !== null ? dr.mhuActualPct / 100 : null,
      dr.utilityActualPct !== null ? dr.utilityActualPct / 100 : null,
      dr.overhaulPlanHrs, dr.mechanicalPlanHrs, dr.electricalPlanHrs, dr.instrumentationPlanHrs, dr.refractoryPlanHrs,
      dr.corePlanHrs, dr.mhuPlanHrs, dr.utilityPlanHrs,
      dr.overhaulPlanPct / 100, dr.overhaulPlanFixPct / 100,
      dr.minTemp, dr.maxTemp, dr.weather,
    ];
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = fontPrimary;
      cell.border = thinBorder;
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      if ((cIdx >= 2 && cIdx <= 9) || (cIdx >= 18 && cIdx <= 25)) cell.numFmt = '#,##0';
      if ((cIdx >= 10 && cIdx <= 17) || cIdx === 26 || cIdx === 27) cell.numFmt = '0%';
      if (cIdx >= 2 && cIdx <= 17) cell.fill = fillBlueInput;
    });
    row.height = 20;
  });
  wsDataSheet.columns = dsHeaders.map((_, idx) => ({ width: idx === 1 ? 13 : idx === 30 ? 14 : 11 }));

  // ============================================================================
  // LAYER 2 (CALCULATION ENGINE): موتور_محاسباتی (100% Live Excel Formulas with IFERROR)
  // ============================================================================
  const wsCalc = workbook.addWorksheet('موتور_محاسباتی', {
    views: [{ rightToLeft: true }],
  });
  wsCalc.mergeCells('A1:H1');
  wsCalc.getCell('A1').value =
    'لایه ۲ — موتور محاسباتی خودکار (تمام سلول‌ها با فرمول‌های SUMIFS و IFERROR بدون خطای #DIV/0! محاسبه می‌شوند)';
  wsCalc.getCell('A1').font = fontSub;
  wsCalc.getCell('A1').fill = fillSoftGray;
  wsCalc.getRow(1).height = 24;

  // Section A: Executive KPI Engine (Rows 3..12)
  const kpiH = wsCalc.getRow(3);
  kpiH.getCell(1).value = 'شاخص کلیدی عملکرد (KPI)';
  kpiH.getCell(2).value = 'مقدار محاسبه‌شده';
  kpiH.getCell(3).value = 'واحد / توضیح';
  styleHeaderRow(kpiH, 3);

  const calcKpiRows: Array<{ label: string; formula: string; numFmt: string; note: string }> = [
    {
      label: 'کل نفر-ساعت برنامه‌ریزی‌شده (Baseline)',
      formula: `SUM(MSP_Import_Raw!E${taskStartRow}:E${taskEndRow})`,
      numFmt: '#,##0',
      note: 'نفر-ساعت کل اورهال',
    },
    {
      label: 'نفر-ساعت واقعی تجمعی (Actual)',
      formula: `SUM(MSP_Import_Raw!F${taskStartRow}:F${taskEndRow})`,
      numFmt: '#,##0',
      note: 'نفر-ساعت مصرف‌شده تا روز گزارش',
    },
    {
      label: 'نفر-ساعت باقیمانده (Remaining)',
      formula: `MAX(0, B4-B5)`,
      numFmt: '#,##0',
      note: 'حجم کار باقیمانده',
    },
    {
      label: 'پیشرفت برنامه‌ای وزنی کل (%)',
      formula: `IFERROR(SUM(MSP_Import_Raw!I${taskStartRow}:I${taskEndRow})/B4, 0)`,
      numFmt: '0.0%',
      note: 'مبنای ارزیابی',
    },
    {
      label: 'پیشرفت واقعی وزنی کل (%)',
      formula: `IFERROR(SUM(MSP_Import_Raw!J${taskStartRow}:J${taskEndRow})/B4, 0)`,
      numFmt: '0.0%',
      note: 'پیشرفت فیزیکی تحقق‌یافته',
    },
    {
      label: 'انحراف برنامه (Schedule Variance %)',
      formula: `IFERROR(B8-B7, 0)`,
      numFmt: '+0.0%;-0.0%;0.0%',
      note: 'مثبت = جلوتر از برنامه',
    },
    {
      label: 'شاخص عملکرد زمانی (SPI)',
      formula: `IFERROR(B8/B7, 1)`,
      numFmt: '0.00',
      note: 'SPI >= 0.96 مطلوب',
    },
    {
      label: 'نیاز مصرف روزانه تا پایان (ساعت/روز)',
      formula: `IFERROR(B6/${Math.max(1, state.totalDurationDays - state.currentReportDay)}, B6)`,
      numFmt: '#,##0',
      note: `تراز حجم باقیمانده در ${Math.max(0, state.totalDurationDays - state.currentReportDay)} روز باقی‌مانده`,
    },
    {
      label: 'حاضرین سایت روز گزارش (نفر)',
      formula: `SUMIFS(حضور_نفرات!G3:G${manEndRow}, حضور_نفرات!A3:A${manEndRow}, ${state.currentReportDay})`,
      numFmt: '#,##0',
      note: 'پیمانکاری + سازمانی',
    },
  ];

  calcKpiRows.forEach((item, idx) => {
    const r = 4 + idx;
    const row = wsCalc.getRow(r);
    row.getCell(1).value = item.label;
    row.getCell(2).value = { formula: item.formula };
    row.getCell(3).value = item.note;
    row.height = 20;
    for (let c = 1; c <= 3; c++) {
      const cell = row.getCell(c);
      cell.font = c === 2 ? { ...fontPrimary, bold: true } : fontPrimary;
      cell.border = thinBorder;
      cell.alignment = { horizontal: c === 2 ? 'center' : 'right', vertical: 'middle' };
    }
    row.getCell(2).numFmt = item.numFmt;
  });

  // Section B: Discipline Summary Table (Rows 15..19)
  const discHeaderRow = wsCalc.getRow(15);
  ['گرایش (کد MSP)', 'عنوان فارسی', 'نفر-ساعت مبنا', 'برنامه (%)', 'واقعی (%)', 'انحراف (%)', 'SPI'].forEach(
    (h, i) => (discHeaderRow.getCell(i + 1).value = h)
  );
  styleHeaderRow(discHeaderRow, 7);

  DISCIPLINE_LIST.forEach((disc, idx) => {
    const r = 16 + idx;
    const row = wsCalc.getRow(r);
    row.getCell(1).value = disc;
    row.getCell(2).value = DISCIPLINE_LABELS[disc];
    row.getCell(3).value = {
      formula: `SUMIFS(MSP_Import_Raw!$E$${taskStartRow}:$E$${taskEndRow}, MSP_Import_Raw!$C$${taskStartRow}:$C$${taskEndRow}, A${r})`,
    };
    row.getCell(4).value = {
      formula: `IFERROR(SUMIFS(MSP_Import_Raw!$I$${taskStartRow}:$I$${taskEndRow}, MSP_Import_Raw!$C$${taskStartRow}:$C$${taskEndRow}, A${r})/C${r}, 0)`,
    };
    row.getCell(5).value = {
      formula: `IFERROR(SUMIFS(MSP_Import_Raw!$J$${taskStartRow}:$J$${taskEndRow}, MSP_Import_Raw!$C$${taskStartRow}:$C$${taskEndRow}, A${r})/C${r}, 0)`,
    };
    row.getCell(6).value = { formula: `IFERROR(E${r}-D${r}, 0)` };
    row.getCell(7).value = { formula: `IFERROR(E${r}/D${r}, 1)` };
    for (let c = 1; c <= 7; c++) {
      row.getCell(c).font = fontPrimary;
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' };
    }
    row.getCell(3).numFmt = '#,##0';
    row.getCell(4).numFmt = '0.0%';
    row.getCell(5).numFmt = '0.0%';
    row.getCell(6).numFmt = '+0.0%;-0.0%;0.0%';
    row.getCell(7).numFmt = '0.00';
  });

  // Section C: Area Summary Table (Rows 22..25)
  const areaHeaderRow = wsCalc.getRow(22);
  ['ناحیه (Area)', 'نفر-ساعت مبنا', 'برنامه (%)', 'واقعی (%)', 'انحراف (%)', 'SPI'].forEach(
    (h, i) => (areaHeaderRow.getCell(i + 1).value = h)
  );
  styleHeaderRow(areaHeaderRow, 6);

  AREA_LIST.forEach((area, idx) => {
    const r = 23 + idx;
    const row = wsCalc.getRow(r);
    row.getCell(1).value = area;
    row.getCell(2).value = {
      formula: `SUMIFS(MSP_Import_Raw!$E$${taskStartRow}:$E$${taskEndRow}, MSP_Import_Raw!$D$${taskStartRow}:$D$${taskEndRow}, A${r})`,
    };
    row.getCell(3).value = {
      formula: `IFERROR(SUMIFS(MSP_Import_Raw!$I$${taskStartRow}:$I$${taskEndRow}, MSP_Import_Raw!$D$${taskStartRow}:$D$${taskEndRow}, A${r})/B${r}, 0)`,
    };
    row.getCell(4).value = {
      formula: `IFERROR(SUMIFS(MSP_Import_Raw!$J$${taskStartRow}:$J$${taskEndRow}, MSP_Import_Raw!$D$${taskStartRow}:$D$${taskEndRow}, A${r})/B${r}, 0)`,
    };
    row.getCell(5).value = { formula: `IFERROR(D${r}-C${r}, 0)` };
    row.getCell(6).value = { formula: `IFERROR(D${r}/C${r}, 1)` };
    for (let c = 1; c <= 6; c++) {
      row.getCell(c).font = fontPrimary;
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' };
    }
    row.getCell(2).numFmt = '#,##0';
    row.getCell(3).numFmt = '0.0%';
    row.getCell(4).numFmt = '0.0%';
    row.getCell(5).numFmt = '+0.0%;-0.0%;0.0%';
    row.getCell(6).numFmt = '0.00';
  });

  // Section D: Pareto Engine (Rows 28..36)
  const paretoData = computeParetoAnalysis(state.issues, { discipline: 'ALL', area: 'ALL' });
  const parHeaderRow = wsCalc.getRow(28);
  ['علت تاخیر (Pareto Category)', 'ساعات تاخیر (فرمول SUMIFS)', 'سهم (%)', 'درصد تجمعی پارتو (%)'].forEach(
    (h, i) => (parHeaderRow.getCell(i + 1).value = h)
  );
  styleHeaderRow(parHeaderRow, 4);

  const parStart = 29;
  const parEnd = parStart + paretoData.length - 1;
  paretoData.forEach((p, idx) => {
    const r = parStart + idx;
    const row = wsCalc.getRow(r);
    row.getCell(1).value = p.category;
    row.getCell(2).value = {
      formula: `SUMIFS(مشکلات_و_ریسک‌ها!$F$3:$F$${issEndRow}, مشکلات_و_ریسک‌ها!$B$3:$B$${issEndRow}, A${r})`,
    };
    row.getCell(3).value = { formula: `IFERROR(B${r}/SUM($B$${parStart}:$B$${parEnd}), 0)` };
    row.getCell(4).value = {
      formula: idx === 0 ? `C${r}` : `IFERROR(D${r - 1}+C${r}, 0)`,
    };
    for (let c = 1; c <= 4; c++) {
      row.getCell(c).font = fontPrimary;
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { horizontal: c === 1 ? 'right' : 'center', vertical: 'middle' };
    }
    row.getCell(2).numFmt = '#,##0';
    row.getCell(3).numFmt = '0.0%';
    row.getCell(4).numFmt = '0.0%';
  });

  wsCalc.columns = [
    { width: 34 },
    { width: 20 },
    { width: 22 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 14 },
  ];

  // ============================================================================
  // POPULATE LAYER 3 DASHBOARD SHEET (داشبورد_مدیریتی — Formula-Linked A4 Landscape)
  // ============================================================================
  const kpis = computeExecutiveKpis(state, filters);
  const discMetrics = computeDisciplineBreakdown(state, filters);
  const areaMetrics = computeAreaBreakdown(state, filters);
  const heatmap = computeHeatmapMatrix(state, filters);
  const prod = computeManpowerProductivity(state.manpowerLogs, 'ALL');

  wsDash.mergeCells('A1:L1');
  wsDash.getCell('A1').value = `داشبورد مدیریتی اورهال واحد احیای مستقیم (PERED) — مجتمع فولاد غدیر نی‌ریز (NGHSCO) | روز گزارش: ${state.currentReportDay} (${state.dailyProgress[state.currentReportDay - 1]?.dateJalali ?? ''})`;
  wsDash.getCell('A1').font = fontTitle;
  wsDash.getCell('A1').fill = fillSoftGray;
  wsDash.getCell('A1').alignment = { horizontal: 'right', vertical: 'middle' };
  wsDash.getRow(1).height = 30;

  // Row 3-4: 6 Executive KPI Cards linked via live formulas to موتور_محاسباتی
  const dashKpis = [
    { cols: 'A3:B3', valCols: 'A4:B4', title: 'پیشرفت واقعی کل', formula: 'موتور_محاسباتی!B8', fmt: '0.0%', fill: kpis.variancePct >= -2 ? fillGood : fillWarn },
    { cols: 'C3:D3', valCols: 'C4:D4', title: 'برنامه مبنا کل', formula: 'موتور_محاسباتی!B7', fmt: '0.0%', fill: fillSoftGray },
    { cols: 'E3:F3', valCols: 'E4:F4', title: 'انحراف برنامه (SV)', formula: 'موتور_محاسباتی!B9', fmt: '+0.0%;-0.0%;0.0%', fill: kpis.variancePct >= -2 ? fillGood : kpis.variancePct >= -6 ? fillWarn : fillBad },
    { cols: 'G3:H3', valCols: 'G4:H4', title: 'شاخص عملکرد زمانی (SPI)', formula: 'موتور_محاسباتی!B10', fmt: '0.00', fill: kpis.spi >= 0.96 ? fillGood : kpis.spi >= 0.88 ? fillWarn : fillBad },
    { cols: 'I3:J3', valCols: 'I4:J4', title: 'نیاز مصرف روزانه (ساعت/روز)', formula: 'موتور_محاسباتی!B11', fmt: '#,##0', fill: fillSoftGray },
    { cols: 'K3:L3', valCols: 'K4:L4', title: 'حاضرین سایت امروز (نفر)', formula: 'موتور_محاسباتی!B12', fmt: '#,##0', fill: fillSoftGray },
  ];

  wsDash.getRow(3).height = 20;
  wsDash.getRow(4).height = 28;
  dashKpis.forEach((k) => {
    wsDash.mergeCells(k.cols);
    wsDash.mergeCells(k.valCols);
    const topCell = wsDash.getCell(k.cols.split(':')[0]);
    const valCell = wsDash.getCell(k.valCols.split(':')[0]);
    topCell.value = k.title;
    topCell.font = { name: 'Tahoma', size: 9, bold: true, color: { argb: 'FF475569' } };
    topCell.fill = fillSoftGray;
    topCell.alignment = { horizontal: 'center', vertical: 'middle' };
    topCell.border = thinBorder;

    valCell.value = { formula: k.formula };
    valCell.numFmt = k.fmt;
    valCell.font = { name: 'Tahoma', size: 14, bold: true, color: { argb: 'FF0F172A' } };
    valCell.fill = k.fill;
    valCell.alignment = { horizontal: 'center', vertical: 'middle' };
    valCell.border = thinBorder;
  });

  // Discipline Table (Left/Right side of Dashboard: Rows 6..11, Cols A..F)
  wsDash.mergeCells('A6:F6');
  wsDash.getCell('A6').value = 'عملکرد به تفکیک گرایش تخصصی (فرمول‌دار متصل به موتور محاسباتی)';
  wsDash.getCell('A6').font = fontHeader;
  wsDash.getCell('A6').fill = fillNavy;
  wsDash.getCell('A6').alignment = { horizontal: 'center', vertical: 'middle' };

  wsDash.mergeCells('G6:L6');
  wsDash.getCell('G6').value = 'عملکرد به تفکیک نواحی کارخانه + ماتریس انحراف (Heatmap)';
  wsDash.getCell('G6').font = fontHeader;
  wsDash.getCell('G6').fill = fillNavy;
  wsDash.getCell('G6').alignment = { horizontal: 'center', vertical: 'middle' };
  wsDash.getRow(6).height = 22;

  const dSubH = ['گرایش', 'نفر-ساعت مبنا', 'برنامه %', 'واقعی %', 'انحراف %', 'SPI'];
  dSubH.forEach((h, i) => {
    const c = wsDash.getRow(7).getCell(i + 1);
    c.value = h;
    c.font = { ...fontPrimary, bold: true };
    c.fill = fillSoftGray;
    c.border = thinBorder;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const aSubH = ['ناحیه', 'نفر-ساعت مبنا', 'برنامه %', 'واقعی %', 'انحراف %', 'SPI'];
  aSubH.forEach((h, i) => {
    const c = wsDash.getRow(7).getCell(7 + i);
    c.value = h;
    c.font = { ...fontPrimary, bold: true };
    c.fill = fillSoftGray;
    c.border = thinBorder;
    c.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  wsDash.getRow(7).height = 20;

  discMetrics.forEach((dm, idx) => {
    const r = 8 + idx;
    const calcR = 16 + idx;
    const row = wsDash.getRow(r);
    row.getCell(1).value = { formula: `موتور_محاسباتی!B${calcR}` };
    row.getCell(2).value = { formula: `موتور_محاسباتی!C${calcR}` };
    row.getCell(3).value = { formula: `موتور_محاسباتی!D${calcR}` };
    row.getCell(4).value = { formula: `موتور_محاسباتی!E${calcR}` };
    row.getCell(5).value = { formula: `موتور_محاسباتی!F${calcR}` };
    row.getCell(6).value = { formula: `موتور_محاسباتی!G${calcR}` };
    row.getCell(2).numFmt = '#,##0';
    row.getCell(3).numFmt = '0.0%';
    row.getCell(4).numFmt = '0.0%';
    row.getCell(5).numFmt = '+0.0%;-0.0%;0.0%';
    row.getCell(6).numFmt = '0.00';
    for (let c = 1; c <= 6; c++) {
      row.getCell(c).font = fontPrimary;
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' };
    }
    row.getCell(5).fill = dm.variancePct >= -2 ? fillGood : dm.variancePct >= -6 ? fillWarn : fillBad;
  });

  areaMetrics.forEach((am, idx) => {
    const r = 8 + idx;
    const calcR = 23 + idx;
    const row = wsDash.getRow(r);
    row.getCell(7).value = { formula: `موتور_محاسباتی!A${calcR}` };
    row.getCell(8).value = { formula: `موتور_محاسباتی!B${calcR}` };
    row.getCell(9).value = { formula: `موتور_محاسباتی!C${calcR}` };
    row.getCell(10).value = { formula: `موتور_محاسباتی!D${calcR}` };
    row.getCell(11).value = { formula: `موتور_محاسباتی!E${calcR}` };
    row.getCell(12).value = { formula: `موتور_محاسباتی!F${calcR}` };
    row.getCell(8).numFmt = '#,##0';
    row.getCell(9).numFmt = '0.0%';
    row.getCell(10).numFmt = '0.0%';
    row.getCell(11).numFmt = '+0.0%;-0.0%;0.0%';
    row.getCell(12).numFmt = '0.00';
    for (let c = 7; c <= 12; c++) {
      row.getCell(c).font = fontPrimary;
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { horizontal: 'center', vertical: 'middle' };
    }
    row.getCell(11).fill = am.variancePct >= -2 ? fillGood : am.variancePct >= -6 ? fillWarn : fillBad;
  });

  // Row 13-19: Top 5 Critical Activities (Cols A..G) + Pareto Top Delays (Cols H..L)
  wsDash.mergeCells('A13:G13');
  wsDash.getCell('A13').value = '۵ فعالیت بحرانی و اولویت‌دار برتر (مسیر بحرانی)';
  wsDash.getCell('A13').font = fontHeader;
  wsDash.getCell('A13').fill = fillNavy;
  wsDash.getCell('A13').alignment = { horizontal: 'center', vertical: 'middle' };

  wsDash.mergeCells('H13:L13');
  wsDash.getCell('H13').value = 'پارتو علل تاخیر (متصل به موتور محاسباتی)';
  wsDash.getCell('H13').font = fontHeader;
  wsDash.getCell('H13').fill = fillNavy;
  wsDash.getCell('H13').alignment = { horizontal: 'center', vertical: 'middle' };
  wsDash.getRow(13).height = 22;

  ['WBS', 'شرح فعالیت', 'ناحیه', 'برنامه %', 'واقعی %', 'انحراف %', 'وضعیت'].forEach((h, i) => {
    const cell = wsDash.getRow(14).getCell(1 + i);
    cell.value = h;
    cell.font = { ...fontPrimary, bold: true };
    cell.fill = fillSoftGray;
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });
  ['علت تاخیر', 'ساعات تاخیر', 'سهم %', 'تجمعی %', 'بهره‌وری روز'].forEach((h, i) => {
    const cell = wsDash.getRow(14).getCell(8 + i);
    cell.value = h;
    cell.font = { ...fontPrimary, bold: true };
    cell.fill = fillSoftGray;
    cell.border = thinBorder;
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
  });

  const topCritical = [...state.tasks]
    .filter((t) => t.critical)
    .sort((a, b) => a.percentComplete - a.plannedPercentAtDay10 - (b.percentComplete - b.plannedPercentAtDay10))
    .slice(0, 5);

  topCritical.forEach((t, idx) => {
    const r = 15 + idx;
    const row = wsDash.getRow(r);
    row.getCell(1).value = t.wbs;
    row.getCell(2).value = t.taskName;
    row.getCell(3).value = t.area;
    row.getCell(4).value = t.plannedPercentAtDay10 / 100;
    row.getCell(5).value = t.percentComplete / 100;
    row.getCell(6).value = { formula: `IFERROR(E${r}-D${r}, 0)` };
    row.getCell(7).value = STATUS_LABELS[t.status];
    row.getCell(4).numFmt = '0.0%';
    row.getCell(5).numFmt = '0.0%';
    row.getCell(6).numFmt = '+0.0%;-0.0%;0.0%';
    for (let c = 1; c <= 7; c++) {
      row.getCell(c).font = fontPrimary;
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { horizontal: c === 2 ? 'right' : 'center', vertical: 'middle' };
    }
  });

  paretoData.slice(0, 5).forEach((_, idx) => {
    const r = 15 + idx;
    const calcR = parStart + idx;
    const row = wsDash.getRow(r);
    const dayProd = prod[prod.length - 1 - idx];
    row.getCell(8).value = { formula: `موتور_محاسباتی!A${calcR}` };
    row.getCell(9).value = { formula: `موتور_محاسباتی!B${calcR}` };
    row.getCell(10).value = { formula: `موتور_محاسباتی!C${calcR}` };
    row.getCell(11).value = { formula: `موتور_محاسباتی!D${calcR}` };
    row.getCell(12).value = dayProd ? `${dayProd.hoursPerPersonDay} h/d (روز ${dayProd.day})` : '—';
    row.getCell(9).numFmt = '#,##0';
    row.getCell(10).numFmt = '0.0%';
    row.getCell(11).numFmt = '0.0%';
    for (let c = 8; c <= 12; c++) {
      row.getCell(c).font = fontPrimary;
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { horizontal: c === 8 ? 'right' : 'center', vertical: 'middle' };
    }
  });

  // Row 21-22: Executive Note & Heatmap Summary
  wsDash.mergeCells('A21:L21');
  wsDash.getCell('A21').value = 'خلاصه مدیریتی و مصوبات نیازمند تصمیم مدیرعامل';
  wsDash.getCell('A21').font = fontHeader;
  wsDash.getCell('A21').fill = fillSlate;
  wsDash.getCell('A21').alignment = { horizontal: 'right', vertical: 'middle' };

  wsDash.mergeCells('A22:L23');
  const worstCell = [...heatmap].sort((a, b) => a.variancePct - b.variancePct)[0];
  wsDash.getCell('A22').value = `${state.executiveSummaryNote}${
    worstCell
      ? ` | گلوگاه اصلی ماتریس: ${DISCIPLINE_LABELS[worstCell.discipline]} در ناحیه ${worstCell.area} (انحراف ${worstCell.variancePct}%).`
      : ''
  }`;
  wsDash.getCell('A22').font = fontPrimary;
  wsDash.getCell('A22').alignment = { horizontal: 'right', vertical: 'top', wrapText: true };
  wsDash.getCell('A22').border = thinBorder;
  wsDash.getRow(22).height = 26;
  wsDash.getRow(23).height = 26;

  // Embedded Visual Executive Charts Gallery (Rows 25..55 inside داشبورد_مدیریتی)
  const sCurveData = computeSCurveSeries(state, filters);
  const dsSnap = computeDataSheetSnapshot(state.dataSheetRows);
  const chartImages = renderExcelDashboardCharts(sCurveData, dsSnap, discMetrics, paretoData);
  if (chartImages) {
    wsDash.mergeCells('A25:L25');
    wsDash.getCell('A25').value =
      'بخش بصری داشبورد مدیریتی — ۴ نمودار کلیدی اورهال (منحنی S، دونات ۴ گرایش، پای‌چارت نواحی و پارتو تاخیرات)';
    wsDash.getCell('A25').font = fontHeader;
    wsDash.getCell('A25').fill = fillNavy;
    wsDash.getCell('A25').alignment = { horizontal: 'center', vertical: 'middle' };
    wsDash.getRow(25).height = 24;

    for (let r = 26; r <= 56; r++) {
      wsDash.getRow(r).height = 18;
    }

    const sCurveImgId = workbook.addImage({
      base64: chartImages.sCurveBase64,
      extension: 'png',
    });
    const donutsImgId = workbook.addImage({
      base64: chartImages.disciplineDonutsBase64,
      extension: 'png',
    });
    const pieImgId = workbook.addImage({
      base64: chartImages.areaSharePieBase64,
      extension: 'png',
    });
    const paretoImgId = workbook.addImage({
      base64: chartImages.varianceParetoBase64,
      extension: 'png',
    });

    wsDash.addImage(sCurveImgId, {
      tl: { col: 0.1, row: 25.4 },
      ext: { width: 545, height: 248 },
    });
    wsDash.addImage(donutsImgId, {
      tl: { col: 6.1, row: 25.4 },
      ext: { width: 545, height: 248 },
    });
    wsDash.addImage(pieImgId, {
      tl: { col: 0.1, row: 40.2 },
      ext: { width: 545, height: 248 },
    });
    wsDash.addImage(paretoImgId, {
      tl: { col: 6.1, row: 40.2 },
      ext: { width: 545, height: 248 },
    });
  }

  wsDash.columns = [
    { width: 12 },
    { width: 32 },
    { width: 11 },
    { width: 11 },
    { width: 11 },
    { width: 11 },
    { width: 14 },
    { width: 24 },
    { width: 12 },
    { width: 11 },
    { width: 11 },
    { width: 16 },
  ];

  // ============================================================================
  // SHEET: ناظران_و_تیم_اجرایی (Executive Supervisors & Field Inspectors Roster)
  // ============================================================================
  const wsSup = workbook.addWorksheet('ناظران_و_تیم_اجرایی', {
    views: [{ rightToLeft: true, state: 'frozen', ySplit: 2 }],
  });
  wsSup.mergeCells('A1:H1');
  wsSup.getCell('A1').value =
    `فهرست ناظران اجرایی، مسئولین گرایش‌ها و ستاد اورهال | مدیر اورهال: ${state.overhaulManager}`;
  wsSup.getCell('A1').font = fontSub;
  wsSup.getCell('A1').fill = fillSoftGray;
  wsSup.getRow(1).height = 24;

  const supH = wsSup.getRow(2);
  ['کد', 'نام و نام خانوادگی', 'سمت / حوزه نظارت', 'گرایش', 'ناحیه', 'شیفت', 'تماس', 'توضیحات'].forEach(
    (h, i) => (supH.getCell(i + 1).value = h)
  );
  styleHeaderRow(supH, 8);

  (state.supervisors ?? []).forEach((sup, idx) => {
    const r = 3 + idx;
    const row = wsSup.getRow(r);
    row.height = 21;
    [sup.code, sup.fullName, sup.roleTitle, sup.discipline, sup.area, sup.shift, sup.phone, sup.notes].forEach(
      (v, cIdx) => {
        const cell = row.getCell(cIdx + 1);
        cell.value = v;
        cell.font = fontPrimary;
        cell.border = thinBorder;
        cell.alignment = {
          horizontal: cIdx === 1 || cIdx === 2 || cIdx === 7 ? 'right' : 'center',
          vertical: 'middle',
        };
      }
    );
  });
  wsSup.columns = [
    { width: 11 },
    { width: 24 },
    { width: 34 },
    { width: 16 },
    { width: 11 },
    { width: 15 },
    { width: 17 },
    { width: 34 },
  ];

  // ============================================================================
  // SHEET: راهنمای_خروجی_MSP (Step-by-Step MS Project Export Map Guide)
  // ============================================================================
  const wsGuide = workbook.addWorksheet('راهنمای_خروجی_MSP', {
    views: [{ rightToLeft: true }],
  });
  wsGuide.mergeCells('A1:E1');
  wsGuide.getCell('A1').value =
    'راهنمای استاندارد تهیه خروجی از MS Project (Export Map) برای تغذیه بدون خطای وب‌اپ و اکسل داشبورد NGHSCO';
  wsGuide.getCell('A1').font = fontTitle;
  wsGuide.getCell('A1').fill = fillSoftGray;
  wsGuide.getRow(1).height = 30;

  const guideSteps = [
    '۱. در نرم‌افزار MS Project، ابتدا فیلد سفارشی Text1 را به نام Discipline (مقادیر مجاز: Mechanical, Electrical, Instrumentation, Refractory) و Text2 را به نام Area (مقادیر مجاز: Core, MHU, Utility) تکمیل کنید.',
    '۲. از منوی File گزینه Save As را انتخاب کرده و فرمت خروجی را Excel Workbook (*.xlsx) یا CSV (UTF-8) و یا MS Project XML (*.xml) تعیین کنید.',
    '۳. در پنجره Export Wizard گزینه Selected Data و سپس New Map را انتخاب نمایید و نام آن را NGHSCO_Overhaul_Map بگذارید.',
    '۴. تیک گزینه Tasks و Export includes headers را فعال کنید و نگاشت ستون‌ها را دقیقاً مطابق جدول زیر تنظیم نمایید:',
    '۵. فایل خروجی را در پوشه Google Drive: NGHSCO / Overhaul_Management / 01_MSP_Schedules_and_Inputs ذخیره کرده و مستقیماً در وب‌اپ بارگذاری یا در شیت MSP_Import_Raw کپی کنید.',
  ];
  guideSteps.forEach((step, idx) => {
    const r = 3 + idx;
    wsGuide.mergeCells(`A${r}:E${r}`);
    wsGuide.getCell(`A${r}`).value = step;
    wsGuide.getCell(`A${r}`).font = fontPrimary;
    wsGuide.getCell(`A${r}`).alignment = { horizontal: 'right', vertical: 'middle', wrapText: true };
    wsGuide.getRow(r).height = 22;
  });

  const gH = wsGuide.getRow(9);
  ['ردیف', 'نام ستون در MSP (From)', 'نام ستون استاندارد در خروجی (To)', 'الزامی', 'نمونه مقدار معتبر'].forEach(
    (h, i) => (gH.getCell(i + 1).value = h)
  );
  styleHeaderRow(gH, 5);

  MSP_EXPORT_MAP_FIELDS.forEach((f, idx) => {
    const r = 10 + idx;
    const row = wsGuide.getRow(r);
    row.getCell(1).value = idx + 1;
    row.getCell(2).value = f.mspSourceField;
    row.getCell(3).value = f.labelFa;
    row.getCell(4).value = f.required ? 'الزامی' : 'اختیاری';
    row.getCell(5).value = f.example;
    row.height = 21;
    for (let c = 1; c <= 5; c++) {
      row.getCell(c).font = fontPrimary;
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { horizontal: c === 3 ? 'right' : 'center', vertical: 'middle' };
    }
  });

  wsGuide.columns = [
    { width: 8 },
    { width: 24 },
    { width: 32 },
    { width: 12 },
    { width: 28 },
  ];

  // Write workbook to ArrayBuffer & trigger browser download
  const buffer = await workbook.xlsx.writeBuffer();
  const fileName = `NGHSCO_Overhaul_Dashboard_Day${state.currentReportDay}_1405.xlsx`;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, fileName);
  return fileName;
}

/**
 * Exports clean task table (with manual overrides applied) to UTF-8 CSV (with BOM for Persian Excel).
 */
export function exportCleanTasksCsv(state: OverhaulProjectState): string {
  const headers = [
    'WBS',
    'Task Name',
    'Discipline',
    'Area',
    'Baseline Work (hrs)',
    'Actual Work (hrs)',
    'Planned %',
    'Actual % Complete',
    'Variance %',
    'Status',
    'Critical',
    'Responsible',
    'Resource Names',
    'Delay Reason',
    'Corrective Action',
    'Manual Override',
  ];

  const escapeCsv = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const lines = [
    headers.map(escapeCsv).join(','),
    ...state.tasks.map((t) =>
      [
        t.wbs,
        t.taskName,
        t.discipline,
        t.area,
        t.baselineWork,
        t.actualWork,
        t.plannedPercentAtDay10,
        t.percentComplete,
        Math.round((t.percentComplete - t.plannedPercentAtDay10) * 10) / 10,
        STATUS_LABELS[t.status],
        t.critical ? 'Yes' : 'No',
        t.responsible,
        t.resourceNames,
        t.delayReason,
        t.correctiveAction,
        t.isManualOverride ? 'ویرایش دستی' : 'داده MSP',
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const fileName = `NGHSCO_Clean_Tasks_Day${state.currentReportDay}.csv`;
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  downloadBlob(blob, fileName);
  return fileName;
}

/**
 * Exports clean tasks & issues to a lightweight SheetJS .xlsx workbook.
 */
export function exportCleanTasksXlsx(state: OverhaulProjectState): string {
  const rows = state.tasks.map((t) => ({
    WBS: t.wbs,
    'نام فعالیت': t.taskName,
    'گرایش': DISCIPLINE_LABELS[t.discipline],
    'ناحیه': t.area,
    'نفر-ساعت مبنا': t.baselineWork,
    'نفر-ساعت واقعی': t.actualWork,
    'برنامه (%)': t.plannedPercentAtDay10,
    'واقعی (%)': t.percentComplete,
    'انحراف (%)': Math.round((t.percentComplete - t.plannedPercentAtDay10) * 10) / 10,
    'وضعیت': STATUS_LABELS[t.status],
    'مسیر بحرانی': t.critical ? 'بله' : 'خیر',
    'مسئول': t.responsible,
    'دلیل تاخیر': t.delayReason,
    'اقدام جبرانی': t.correctiveAction,
    'منبع داده': t.isManualOverride ? 'ویرایش دستی' : 'MS Project',
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Clean_Overhaul_Data');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const fileName = `NGHSCO_Clean_Data_Day${state.currentReportDay}.xlsx`;
  downloadBlob(
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    fileName
  );
  return fileName;
}
